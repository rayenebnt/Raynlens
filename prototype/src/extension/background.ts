/// <reference types="chrome" />
// The extension's service worker. It opens the side panel from the toolbar button, hands the content script the compact
// data of the lots, and writes the open lot's score on the toolbar button. Nothing leaves the browser.

import { EA_PAGES } from './ea';
import { liteOf, markAt, type Lite } from './lite';
import { isMessage, type PageInfo } from './messages';
import type { Band } from '../lib/car';
import type { Snapshot } from '../lib/snapshot';

// The toolbar button opens the panel beside the page.
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

chrome.runtime.onInstalled.addListener(() => {
  // Emirates Auction pages already open get the marks now, without a reload.
  void chrome.tabs.query({ url: EA_PAGES }).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) void chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] }).catch(() => {});
    }
  });
});

let lite: Promise<Lite> | null = null;
/** The data ship with the extension for now; they will come from the Raynlens server once it runs. */
function getLite(): Promise<Lite> {
  lite ??= fetch(chrome.runtime.getURL('data/lots.json'))
    .then((r) => r.json() as Promise<Snapshot>)
    .then(liteOf)
    .catch((err: unknown) => {
      lite = null;
      throw err;
    });
  return lite;
}

chrome.runtime.onMessage.addListener((msg: unknown, sender, reply) => {
  if (!isMessage(msg)) return false;
  const tabId = sender.tab?.id;
  if (msg.type === 'rl:lite') {
    getLite().then(reply, () => reply(null));
    return true;
  }
  if (msg.type === 'rl:open-panel' && tabId !== undefined) {
    // Called at once, while the click that asked for it still counts as the reader's.
    chrome.sidePanel.open({ tabId }).then(
      () => reply(true),
      () => reply(false),
    );
    return true;
  }
  if (msg.type === 'rl:page' && msg.page && tabId !== undefined) void showOnButton(tabId, msg.page);
  return false;
});

const COLOR: Record<Band, string> = { good: '#45e0a0', fair: '#f08c2b', risky: '#e5484d', none: '#8e9bb0' };

/** On a lot's page, its score on the toolbar button; on a list, how many good deals it shows. */
async function showOnButton(tabId: number, page: PageInfo) {
  const data = await getLite().catch(() => null);
  let text = '';
  let band: Band = 'none';
  if (data && page.kind === 'lot') {
    const lot = data.lots[page.id];
    if (lot) {
      const mark = markAt(data, lot, page.bid ?? lot.bid);
      text = mark.band === 'none' ? '–' : String(mark.score);
      band = mark.band;
    }
  } else if (data && page.kind === 'list') {
    const good = page.lots.filter(({ id, bid }) => {
      const lot = data.lots[id];
      return lot && markAt(data, lot, bid ?? lot.bid).band === 'good';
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
