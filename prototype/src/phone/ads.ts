// The iPhone's script on a page of dubizzle or YallaMotor that its reader opened. The used cars for sale it shows go to the Raynlens site with the
// team's code, for the auctions' cars to be compared with them, as the extension does on a computer (../extension/ads-page.ts). Then the bar
// offers the next page worth opening there, by the extension's own rules (../extension/gather.ts): it opens at the reader's tap, never by
// itself, and no sooner than the pace kept with that site. A site that refuses a page is asked for no other for some hours.
//
// Nothing is clicked in the page, and nothing is read of who sells. The pages opened stay in the script's own place, on the phone.

import { adKey, adPageOf, adSiteOf, type AdSeen, type AdsPage, type AdsTaken } from '../extension/ads';
import { adsNow, emptyNow, hereNow, noSuchPage, SETTLE_MS, turnedDown } from '../extension/ads-read';
import { addressOn, lately, listOf, nextOn, paceFor, readOf, restOf, REST_MS, slower, type GatherPage, type ToGather } from '../extension/gather';
import { token } from '../extension/own';
import { createBar, type Says } from './bar';
import { drop, keep, kept } from './gm';
import { code, gone, isLong, letGo, out, readCode, restNow, tell } from './tell';
import { SITE } from './version';
import { words, type Words } from './words';

const AT = adSiteOf(location.href)!;
const NAMES = { dubizzle: 'dubizzle', yallamotor: 'YallaMotor' } as const;

/** Ads told at once, at most, as the server takes them (../../../collector/src/ads.ts ADS_MAX). */
const MOST = 60;
/** The page is looked at a moment after it opened, then after each change, no more often than this. */
const FIRST_MS = 800;
const LOOK_MS = 400;
/** One that never ends to load is read all the same. */
const LOAD_MS = 10_000;
/** A site that asks for a check first may give its page a moment later: it is said to refuse it after this long. */
const REFUSED_MS = 8_000;
/** The page asked for is the one that comes within this long, wherever it leads. */
const ASKED_MS = 2 * 60_000;

/** The ads the site has, as they were seen, since this page was loaded; and what it said of those of each page, by its address. */
const told = new Set<string>();
const said = new Map<string, AdsTaken>();
let url = '';
let since = 0;
/** When the page was asked for, ms. */
let came = performance.timeOrigin;
let telling = false;
let notBefore = 0;
let my: Words;
let bar: ReturnType<typeof createBar>;

// ---------------------------------------------------------------- the ads of the page

async function send(ads: AdSeen[]): Promise<void> {
  const from = hereNow();
  telling = true;
  const answer = await tell<AdsTaken>('listings', { ads });
  telling = false;
  notBefore = Date.now() + restNow();
  if (answer) {
    for (const ad of ads) told.add(adKey(ad));
    said.set(from, { taken: answer.taken, fresh: (said.get(from)?.fresh ?? 0) + answer.fresh });
  }
  soon(0);
}

/** What became of the page's ads, as the extension says it. */
function look(): AdsPage {
  const ads = code ? adsNow() : [];
  const untold = ads.filter((ad) => !told.has(adKey(ad)));
  const done = !untold.length && said.has(url);
  if (ads.length && !done && !telling && out !== 'old') {
    const wait = notBefore - Date.now();
    if (wait > 0) soon(wait);
    // The page whole, for the site to count its ads; those it has not at the front.
    else void send([...untold, ...ads.filter((ad) => told.has(adKey(ad)))].slice(0, MOST));
  }
  const empty = emptyNow(url, since);
  const waits = empty === 'refused' && !turnedDown && Date.now() - since < REFUSED_MS;
  const state = done ? 'done' : ads.length || waits ? 'reading' : empty;
  if (waits) soon(since + REFUSED_MS - Date.now());
  return { kind: 'ads', url, site: AT, state, doc: token, ...(said.get(url) ?? { taken: 0, fresh: 0 }) };
}

// ---------------------------------------------------------------- the next page

/** The page asked for with the bar's button, whose address may lead to another; null for one the reader opened themselves. */
let asked: string | null = null;
/** What there is to open, as the site last said; and the next page, null when there is none. */
let list: ToGather | null = null;
let next: GatherPage | null = null;
/** Once the page is read, or was refused: until when the site is left alone after a refusal, and when its next page may be opened, ms. */
let turn: { left: number | null; from: number } | null = null;
let turning = false;

/** The page is read, or was refused: it is kept so, and the next one is looked for. */
async function afterThis(page: AdsPage): Promise<void> {
  if (turning || turn) return;
  turning = true;
  const now = Date.now();
  const [opened, rests, paces] = await Promise.all([kept('opened'), kept('rests'), kept('paces')]);
  const pages = lately(opened, now);
  const pace = paceFor(paces, AT);
  let left = restOf(rests, AT, now);
  const read = readOf(page, now);
  const at = asked ?? (adPageOf(url) === 'list' ? url : null);
  if (page.state !== 'refused') {
    if (at && read !== null) await keep('opened', { ...pages, [at]: read });
  } else if (asked) {
    // It is offered again later on, and the next ones further apart.
    left = now + REST_MS;
    delete pages[asked];
    await keep('opened', pages);
    await keep('rests', { ...(rests as object | null), [AT]: left });
    await keep('paces', { ...(paces as object | null), [AT]: slower(pace) });
  }
  if (left === null && page.state !== 'refused') {
    list = listOf(await tell<object>('wanted'));
    letGo();
    next = list && nextOn(AT, { ...list, all: true }, at && read !== null ? { ...pages, [at]: read } : pages, now);
    if (!list) {
      // Without an answer, it is asked for again.
      turning = false;
      return soon(restNow());
    }
  }
  turning = false;
  turn = { left, from: came + pace };
  soon(0);
}

/** At the reader's tap. */
async function openNext(page: GatherPage): Promise<void> {
  const to = addressOn(AT, page);
  const now = Date.now();
  await keep('opened', { ...lately(await kept('opened'), now), [to]: now });
  await keep('asked', { to, at: now });
  location.assign(to);
}

// ---------------------------------------------------------------- the bar

const nameOf = ({ make, model, year }: GatherPage): string => `${make} ${model} ${year}`;

function saysNow(page: AdsPage): Says | null {
  const { say } = my;
  const site = NAMES[AT];
  const onRaynlens = { text: say('ip.open'), to: `${SITE}#iphone` };
  const kind = adPageOf(url);
  if (kind === 'other' && !asked) return null;
  if (out === 'old') return { text: say('ip.old'), more: say('ip.oldD'), go: onRaynlens };
  if (!code) return { text: say(gone ? 'ip.gone' : 'ip.noCode'), more: say(gone ? 'ip.goneD' : 'ip.noCodeD'), go: onRaynlens };
  if (out) return { text: say(out === 'wait' ? 'ip.wait' : 'ip.down'), more: say(isLong() ? 'ip.allow' : 'ip.again') };
  if (page.state === 'reading' && !said.has(url)) return telling ? { text: say('ip.send') } : null;

  const left = turn?.left ?? null;
  const later = left === null ? '' : say('ip.adsLeft', { site, n: Math.max(1, Math.ceil((left - Date.now()) / 3_600_000)) });
  if (page.state === 'refused') return { text: say('ip.adsNo', { site }), more: later || say('ip.adsNoD') };
  const text =
    page.state === 'missing' ? say('ip.adsGone', { site }) : page.taken ? (page.fresh ? say('ip.adsNew', { n: page.fresh }) : say('ip.adsHad')) : say('ip.adsNone');
  // The page of one car that says nothing of use: nothing to say either.
  if (kind === 'car' && !page.taken) return null;
  const good = page.taken > 0;
  const read = good ? say('ip.adsRead', { n: page.taken }) : '';
  const lines = (...all: string[]) => all.filter(Boolean).join('\n');
  if (!turn || later) return { text, good, more: lines(read, later) };
  if (!next) return { text, good, more: lines(read, say('ip.adsOver', { site })) };
  const wait = Math.ceil((turn.from - Date.now()) / 1_000);
  if (wait > 0) return { text, good, more: lines(read, say('ip.adsWait', { n: wait })) };
  const to = next;
  return { text, good, more: lines(read, say('ip.adsThen', { car: nameOf(to) })), go: { text: say('ip.adsNext'), to: () => void openNext(to) } };
}

// ---------------------------------------------------------------- following the page

let timer = 0;
let due = Infinity;
/** The page is looked at again in so long, or before. */
function soon(ms: number): void {
  const at = Date.now() + ms;
  if (at >= due) return;
  window.clearTimeout(timer);
  due = at;
  timer = window.setTimeout(() => {
    due = Infinity;
    pass();
  }, ms);
}

function pass(): void {
  if (document.hidden) return;
  if (url !== hereNow()) {
    // Both sites go from page to page without reloading: another one is the reader's own.
    if (url) [asked, list, next, turn, came] = [null, null, null, null, Date.now()];
    url = hereNow();
    since = Date.now();
    bar.again();
    soon(SETTLE_MS);
  }
  const page = look();
  if (code && !out && page.state !== 'reading' && (adPageOf(url) !== 'other' || asked)) void afterThis(page);
  bar.says(saysNow(page));
  if (turn && next && turn.from > Date.now()) soon(1_000);
}

export async function onAds(): Promise<void> {
  my = await words();
  bar = createBar(my.lang, my.say('ip.hide'));
  await readCode();
  const last = (await kept('asked')) as { to?: unknown; at?: unknown } | null;
  if (typeof last?.to === 'string' && typeof last.at === 'number' && adSiteOf(last.to) === AT && Date.now() - last.at < ASKED_MS) {
    asked = last.to;
    await drop('asked');
  }
  let begun = false;
  const begin = () => {
    if (begun) return;
    begun = true;
    new MutationObserver(() => soon(LOOK_MS)).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    window.setInterval(() => hereNow() !== url && soon(0), 700);
    const back = () => {
      if (!document.hidden) void readCode().then(() => soon(0));
    };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    soon(0);
  };
  if (turnedDown || noSuchPage) return begin();
  if (document.readyState === 'complete') return void window.setTimeout(begin, FIRST_MS);
  window.addEventListener('load', () => window.setTimeout(begin, FIRST_MS), { once: true });
  window.setTimeout(begin, LOAD_MS);
}
