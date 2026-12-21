/// <reference types="chrome" />
// The extension's service worker. It opens the side panel from the toolbar button, hands the content script the compact
// data of the lots (Emirates Auction's, Marhaba's and Al Wataneya's), and marks the toolbar button with the open lot's verdict. The data come from the Raynlens server when
// the extension was built for one (RAYNLENS_SERVER), else from those it carries. Nothing about the reader leaves the
// browser: the server is only asked for the lots of the sale.

import { EA_PAGES } from './ea';
import { MH_PAGES } from './mh';
import { AW_PAGES } from './aw';
import { liteOf, markAt, priceOn, type Lite } from './lite';
import { askOf, ASK_KEY, isMessage, type PageInfo } from './messages';
import { keepPlan, readSession, writeSession } from './keep';
import { keyOf, type Band } from '../lib/car';
import type { Plan } from '../lib/app';
import { EXTENSION_SERVER, keyHeaders, type Snapshot, type SnapshotLot } from '../lib/snapshot';

// The toolbar button opens the panel beside the page.
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.runtime.onInstalled.addListener(() => {
  // The auction houses' pages already open get the marks now, without a reload.
  void chrome.tabs.query({ url: [EA_PAGES, ...MH_PAGES, ...AW_PAGES] }).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) void chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }).catch(() => {});
    }
  });
});

/** The server's lots are read again at most this often; the bids of an open page come from the page itself. */
const FRESH_MS = 60_000;

/** The lots, as the server gives them to the account logged in from the side panel (`token`), or to a visitor. */
async function readLots(token: string): Promise<Snapshot> {
  if (EXTENSION_SERVER) {
    try {
      const headers = { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
      // The server says when its lots have not changed (ETag): the browser then keeps its copy.
      const res = await fetch(`${EXTENSION_SERVER}api/lots`, { cache: 'no-cache', credentials: 'omit', headers });
      if (res.ok) {
        const snap = (await res.json()) as Snapshot;
        return token ? await withAccount(snap, headers) : snap;
      }
    } catch {
      // The server does not answer: the data the extension carries, for now.
    }
  }
  const res = await fetch(chrome.runtime.getURL('data/lots.json'));
  return (await res.json()) as Snapshot;
}

/**
 * With an account: the car of its free analysis comes whole, and the marks follow the plan the server knows, should it
 * have changed while the side panel was closed (a payment on the site, a subscription over, the session gone).
 */
async function withAccount(snap: Snapshot, headers: Record<string, string>): Promise<Snapshot> {
  try {
    const res = await fetch(`${EXTENSION_SERVER}api/account`, { cache: 'no-store', credentials: 'omit', headers });
    if (!res.ok) return snap;
    const r = (await res.json()) as { account: { plan: Plan; freeCar: string | null } | null; lot?: SnapshotLot | null };
    if (!r.account) await writeSession('');
    const plan: Plan = r.account?.plan ?? 'visitor';
    await keepPlan(plan, r.account?.freeCar ?? null);
    const open = r.account?.freeCar && r.lot ? r.lot : null;
    return open ? { ...snap, lots: snap.lots.map((l) => (keyOf(l) === keyOf(open) ? open : l)) } : snap;
  } catch {
    return snap;
  }
}

let lite: { at: number; token: string; data: Promise<Lite> } | null = null;
/**
 * The compact data of the lots: from the server when there is one, read again after a minute or for another account;
 * else those carried.
 */
async function getLite(): Promise<Lite> {
  const token = EXTENSION_SERVER ? await readSession().catch(() => '') : '';
  const kept = lite;
  if (kept && kept.token === token && (!EXTENSION_SERVER || Date.now() - kept.at < FRESH_MS)) return kept.data;
  const read = readLots(token).then(liteOf);
  // Nothing read: the last data of the same account stay, if any, and the next question tries again.
  const same = kept?.token === token ? kept : null;
  const data = same ? read.catch(() => same.data) : read;
  lite = { at: Date.now(), token, data };
  read.catch(() => {
    if (lite?.data === data) lite = same ? { at: 0, token, data: same.data } : null;
  });
  return data;
}

chrome.runtime.onMessage.addListener((msg: unknown, sender, reply) => {
  if (!isMessage(msg)) return false;
  const tabId = sender.tab?.id;
  if (msg.type === 'rl:lite') {
    getLite().then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:open-panel' && tabId !== undefined) {
    // What the panel shows as it opens (the form of a car won, « Mes achats »): left in the session, which it reads. Kept
    // a little while should the panel not open now: opened by hand, it shows it then.
    const ask = askOf({ ...msg.ask, at: Date.now() });
    if (ask) void chrome.storage.session.set({ [ASK_KEY]: ask }).catch(() => {});
    // Called at once, while the click that asked for it still counts as the reader's.
    try {
      chrome.sidePanel.open({ tabId }).then(
        () => reply(true),
        () => reply(false),
      );
    } catch {
      reply(false);
    }
    return true;
  }
  if (msg.type === 'rl:page' && msg.page && tabId !== undefined) void showOnButton(tabId, msg.page);
  return false;
});

const COLOR: Record<Band, string> = { good: '#45e0a0', fair: '#f08c2b', risky: '#e5484d', none: '#8e9bb0' };

/** The verdict's shape, as everywhere in Raynlens: ▲ a good deal, ◆ fair, ▼ risky. */
const SHAPE: Record<Exclude<Band, 'none'>, string> = { good: '\u25b2', fair: '\u25c6', risky: '\u25bc' };

/** On a lot's page, its verdict on the toolbar button, by its shape and colour; on a list, a sale's page or its live room,
 *  how many good deals it shows. */
async function showOnButton(tabId: number, page: PageInfo) {
  const data = await getLite().catch(() => null);
  let text = '';
  let band: Band = 'none';
  if (data && page.kind === 'lot') {
    const lot = data.lots[page.id];
    if (lot) {
      const mark = markAt(data, lot, priceOn(lot, page.bid));
      // Sealed offers have no price to judge: the max offer is the verdict, in the panel.
      text = mark.band === 'none' || mark.sealed ? '–' : SHAPE[mark.band];
      band = mark.sealed ? 'none' : mark.band;
    }
  } else if (data && (page.kind === 'list' || page.kind === 'sale' || page.kind === 'room')) {
    const good = page.lots.filter(({ id, bid }) => {
      const lot = data.lots[id];
      const mark = lot ? markAt(data, lot, priceOn(lot, bid)) : null;
      return mark !== null && mark.band === 'good' && !mark.sealed;
    }).length;
    if (good) {
      text = String(good);
      band = 'good';
    }
  }
  await chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  await chrome.action.setBadgeBackgroundColor({ tabId, color: COLOR[band] }).catch(() => {});
  await chrome.action.setBadgeTextColor({ tabId, color: '#0a0f16' }).catch(() => {});
}
