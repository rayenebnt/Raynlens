/// <reference types="chrome" />
// On dubizzle and YallaMotor, for the team only (dev.ts): what the ads of the page its visitor has open say of their cars
// (ads.ts) goes to the Raynlens server through the worker, which compares the auctions' cars with them; a note says how many were
// added, then goes by itself. Pages that show no used cars are left alone; and without the team's code, so is every page: nothing
// is read there, nor sent.
//
// It only reads: nothing is clicked, and nothing is looked at of the visitor, nor of who sells. The side panel turns it off.
// The pages come from the visitor, or from the worker once they asked for the ads in one click (gatherer.ts), which this
// script tells when the page is read, and when the site did not give it.

import css from './ads-page.css?inline';
import { adKey, adSiteOf, type AdSeen, type AdsPage, type AdsTaken } from './ads';
import { adsNow, emptyNow, hereNow, noSuchPage, SETTLE_MS, turnedDown } from './ads-read';
import { ADS_OFF_KEY, devIn, readDev, readLang } from './keep';
import { isMessage, type Message } from './messages';
import { alive, OWNER, shadowOf, token } from './own';
import { AR_AD } from '../lib/i18n-ar-ads';
import { EN_AD } from '../lib/i18n-ads';
import { FR_AD } from '../lib/i18n-fr-ads';
import { filler, frenchText } from '../lib/lang';
import { MARK_SVG } from '../lib/glyphs';
import { EXTENSION_SERVER } from '../lib/snapshot';

const SITE = adSiteOf(location.href);

// ---------------------------------------------------------------- telling the server

/** Ads told at once, at most, as the server takes them (../../../collector/src/ads.ts ADS_MAX). */
const MOST = 60;
/** A server that does not answer is asked again after this long, then twice as long each time, up to REST_MAX_MS. */
const REST_MS = 30_000;
const REST_MAX_MS = 10 * 60_000;

/** The ads the server has, as they were seen (adKey), since the site was loaded. */
const told = new Set<string>();
/** What it said of the ads of each page, by its address: those it takes, and how many were new in all. A page is told once,
 *  then again when it shows others. */
const said = new Map<string, AdsTaken>();
let off = false;
/** The server is being told; it did not answer, and is left alone until then. */
let telling = false;
let rest = REST_MS;
let restUntil = 0;

async function tell(ads: AdSeen[]) {
  const from = hereNow();
  const ask: Message = { type: 'rl:ads', ads };
  telling = true;
  const answer = (await chrome.runtime.sendMessage(ask).catch(() => null)) as AdsTaken | null | undefined;
  telling = false;
  if (!alive()) return stop();
  if (!answer) {
    restUntil = Date.now() + rest;
    window.setTimeout(look, rest);
    rest = Math.min(rest * 2, REST_MAX_MS);
    return look();
  }
  rest = REST_MS;
  for (const ad of ads) told.add(adKey(ad));
  const fresh = (said.get(from)?.fresh ?? 0) + answer.fresh;
  said.set(from, { taken: answer.taken, fresh });
  if (answer.fresh && from === hereNow()) void note(fresh);
  look();
}

// ---------------------------------------------------------------- the note

const NOTE = 'raynlens-note';
const NOTE_MS = 6_000;
let noteOver = 0;

/** At the foot of the page: how many of its ads are new to Raynlens. */
async function note(n: number) {
  const lang = await readLang().catch(() => 'en' as const);
  if (!alive()) return;
  const text = filler(lang)(lang === 'fr' ? frenchText(FR_AD['ad.note']) : (lang === 'ar' ? AR_AD : EN_AD)['ad.note'], { n });
  let host = document.querySelector<HTMLElement>(`${NOTE}[${OWNER}="${token}"]`);
  if (!host) {
    host = document.createElement(NOTE);
    host.setAttribute(OWNER, token);
    const root = shadowOf(host, css).lastElementChild!;
    root.innerHTML = `<p class="note" role="status">${MARK_SVG}<span></span></p>`;
    document.documentElement.append(host);
  }
  const p = host.shadowRoot!.querySelector<HTMLElement>('.note')!;
  p.lang = lang;
  p.dir = lang === 'ar' ? 'rtl' : 'ltr';
  p.lastElementChild!.textContent = text;
  // Laid out once unseen, for it to come in.
  void p.offsetWidth;
  p.classList.add('is-on');
  window.clearTimeout(noteOver);
  noteOver = window.setTimeout(() => {
    p.classList.remove('is-on');
    noteOver = window.setTimeout(() => host.remove(), 400);
  }, NOTE_MS);
}

// ---------------------------------------------------------------- following the page

let page: AdsPage | null = null;
let sent = '';
/** The page last looked at, and since when. */
let url = '';
let since = 0;
let pending = 0;
let poll = 0;

/** What the page shows, as the side panel reads it. */
function pageNow(state: AdsPage['state']): AdsPage {
  return { kind: 'ads', url: hereNow(), site: SITE!, state, doc: token, ...(said.get(hereNow()) ?? { taken: 0, fresh: 0 }) };
}

function look() {
  if (!alive()) return stop();
  if (url !== hereNow()) {
    url = hereNow();
    since = Date.now();
    window.setTimeout(schedule, SETTLE_MS);
  }
  const ads = off ? [] : adsNow();
  const isTold = (ad: AdSeen) => told.has(adKey(ad));
  const untold = ads.filter((ad) => !isTold(ad));
  const done = !untold.length && said.has(url);
  const resting = Date.now() < restUntil;
  // The page whole, for the server to count its ads; those it has not at the front.
  if (ads.length && !done && !telling && !resting) void tell([...untold, ...ads.filter(isTold)].slice(0, MOST));
  page = pageNow(off ? 'off' : done ? 'done' : ads.length ? (resting ? 'down' : 'reading') : emptyNow(url, since));
  const now = JSON.stringify(page);
  if (now === sent) return;
  sent = now;
  const news: Message = { type: 'rl:page', page };
  try {
    chrome.runtime.sendMessage(news).catch(() => {});
  } catch {
    // The extension went away between two looks: the next one stops.
  }
}

const schedule = () => {
  if (!pending) {
    pending = window.setTimeout(() => {
      pending = 0;
      look();
    }, 400);
  }
};
/** Both sites go from page to page without reloading, and write the new one's data in its head. */
const observer = new MutationObserver(schedule);

function onStorage(changes: Record<string, chrome.storage.StorageChange>, area: string) {
  if (area !== 'local') return;
  if (ADS_OFF_KEY in changes) off = changes[ADS_OFF_KEY]!.newValue === true;
  const team = devIn(changes);
  if (team === true) read();
  else if (team === false) leave();
  else if (ADS_OFF_KEY in changes && reading) look();
}

function onMessage(msg: unknown, _sender: chrome.runtime.MessageSender, reply: (r: unknown) => void) {
  // The side panel asks what the page shows.
  if (isMessage(msg) && msg.type === 'rl:page' && !msg.page) reply(page ?? pageNow('reading'));
  return false;
}

/** The page is built, so that nothing upsets it while it starts; and it is being read. */
let built = false;
let reading = false;

/** Reads the page from now on, as the team's code is there. */
function read() {
  if (!built || reading) return;
  reading = true;
  sent = '';
  chrome.runtime.onMessage.addListener(onMessage);
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  poll = window.setInterval(() => (hereNow() !== url ? schedule() : undefined), 700);
  look();
}

/** Leaves it alone. */
function leave() {
  reading = false;
  page = null;
  observer.disconnect();
  window.clearInterval(poll);
  window.clearTimeout(pending);
  pending = 0;
  window.clearTimeout(noteOver);
  for (const el of document.querySelectorAll(`[${OWNER}="${token}"]`)) el.remove();
  try {
    chrome.runtime.onMessage.removeListener(onMessage);
  } catch {
    // The extension is gone: nothing to remove.
  }
}

/** The extension is gone, or a newer version of it reads the page. */
function stop() {
  leave();
  built = false;
  try {
    chrome.storage.onChanged.removeListener(onStorage);
  } catch {
    // Nothing to remove either.
  }
}

async function start() {
  // A copy left by an earlier version of the extension steps aside.
  for (const el of document.querySelectorAll(`[${OWNER}]`)) if (el.getAttribute(OWNER) !== token) el.remove();
  chrome.storage.onChanged.addListener(onStorage);
  const [kept, code] = await Promise.all([chrome.storage.local.get(ADS_OFF_KEY), readDev()]);
  if (!alive()) return;
  off = kept[ADS_OFF_KEY] === true;
  built = true;
  if (code) read();
}

if (SITE && EXTENSION_SERVER) {
  // One that never ends to load is read all the same.
  let begun = false;
  const begin = () => {
    if (!begun) void start();
    begun = true;
  };
  const later = () => window.setTimeout(begin, 800);
  if (turnedDown || noSuchPage) begin();
  else if (document.readyState === 'complete') later();
  else {
    window.addEventListener('load', later, { once: true });
    window.setTimeout(begin, 10_000);
  }
}
