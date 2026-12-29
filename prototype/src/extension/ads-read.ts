// The used cars for sale on the page of dubizzle or YallaMotor that is open (ads.ts), read from the page itself, and how the site gave that page.
// For the extension's script (ads-page.ts) and the iPhone's (../phone/ads.ts). It only reads: nothing is clicked, and nothing is looked at of
// the visitor, nor of who sells.

import { adPageOf, adSiteOf, dubizzleAds, exportOnly, ldOf, yallaAds, type AdSeen, type AdsPage, type DzCard } from './ads';

const textOf = (root: ParentNode, id: string) => root.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;

/** A card of one of dubizzle's lists: a link to the ad, in one piece. */
const cardOf = (a: HTMLAnchorElement): DzCard => ({
  href: a.href,
  price: textOf(a, 'listing-price'),
  year: textOf(a, 'listing-year'),
  km: textOf(a, 'listing-kms'),
  trim: textOf(a, 'heading-text-3'),
  specs: textOf(a, 'listing-regional specs'),
  steering: textOf(a, 'listing-steering side'),
  fuel: null,
  abroad: a.querySelector('[data-testid="export-only-badge"]') !== null,
});

/** The cards of a list whose parts have no such names, as it may be drawn for a phone: each link to a car's page, once, with what only its card
 *  says: the market the car was made for, without which it is left out (its price would pass for that of a Gulf one), and the ads for export.
 *  The page writes the rest for the search engines (ads.ts). */
function plainCards(): DzCard[] {
  const links = new Map<string, HTMLAnchorElement[]>();
  for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = a.href.split(/[?#]/)[0]!;
    if (adPageOf(href) === 'car') links.set(href, [...(links.get(href) ?? []), a]);
  }
  return [...links].flatMap(([href, own]): DzCard[] => {
    // Up from the link, as long as no other car stands there.
    let card: Element = own[0]!;
    const others = (e: Element) => [...e.querySelectorAll<HTMLAnchorElement>('a[href]')].some((a) => adPageOf(a.href) === 'car' && !own.includes(a));
    while (card.parentElement && card.parentElement !== document.body && !others(card.parentElement)) card = card.parentElement;
    // One text after the other: side by side, two of them would make one word.
    const texts = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    let text = '';
    while (texts.nextNode()) text += ` ${(texts.currentNode as Text).data}`;
    const specs = /\b(?:gcc|american|canadian|european|japanese|korean|chinese|other)\s+specs?\b/i.exec(text)?.[0];
    return specs ? [{ href, price: null, year: null, km: null, trim: null, specs, steering: null, fuel: null, abroad: /\bexport\s+only\b/i.test(text) }] : [];
  });
}

/** The sheet of a car's page there. The cars like it, further down, are left to their own pages. */
const sheetNow = (): DzCard => ({
  href: location.href,
  price: textOf(document, 'listing-price'),
  year: textOf(document, 'listing-year-value'),
  km: textOf(document, 'listing-kilometers-value'),
  trim: textOf(document, 'overview-motors_trim-value'),
  specs: textOf(document, 'listing-regional_specs-value'),
  steering: textOf(document, 'listing-steering_side-value'),
  fuel: textOf(document, 'overview-fuel_type-value'),
  abroad: exportOnly(textOf(document, 'overview-target_market-value')),
});

/** The ads the page shows now. */
export function adsNow(): AdSeen[] {
  const kind = adPageOf(location.href);
  if (kind === 'other') return [];
  const ld = ldOf([...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? ''));
  if (adSiteOf(location.href) === 'yallamotor') return yallaAds(ld);
  if (kind === 'car') return dubizzleAds([sheetNow()], ld, true);
  const cards = [...document.querySelectorAll<HTMLAnchorElement>('a[href][data-testid^="listing-"]')].filter((a) => /^listing-\d+$/.test(a.dataset.testid ?? ''));
  return dubizzleAds(cards.length ? cards.map(cardOf) : plainCards(), ld);
}

// ---------------------------------------------------------------- how the site gave its page

/** Where the visitor is; a page may write its scroll after the #. */
export const hereNow = () => location.href.split('#')[0]!;

/** How the site answered for the page it came with: refused, too often asked, or out of order; or it has no such page. */
const CAME = hereNow();
const { responseStatus: status = 0 } = (performance.getEntriesByType('navigation')[0] ?? {}) as Partial<PerformanceNavigationTiming>;
export const turnedDown = status === 401 || status === 403 || status === 429 || status >= 500;
export const noSuchPage = status === 404 || status === 410;

/** The page says in large that it is not there, whatever its answer was; the browser that translates it leaves the number. */
function says404(): boolean {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const { data, parentElement: of } = texts.currentNode as Text;
    if (/^\s*404\s*$/.test(data) && of && parseFloat(getComputedStyle(of).fontSize) >= 40) return true;
  }
  return false;
}

/** A page that has just come may not show its cars yet: it is said to hold none after this long. */
export const SETTLE_MS = 3_000;

/** What a page that shows no ad is, opened at that address and since then (ms). Its answer says at once that there is no such page, or that it is
 *  refused; what it shows, once it is there: the site did not give its page when it asks for a check first, its own pages of used cars all
 *  leading to others. */
export function emptyNow(url: string, since: number, now = Date.now()): Extract<AdsPage['state'], 'reading' | 'missing' | 'refused' | 'none'> {
  if (adPageOf(url) === 'other') return turnedDown ? 'refused' : 'none';
  const settled = now - since >= SETTLE_MS || turnedDown;
  if ((noSuchPage && url === CAME) || (settled && !turnedDown && says404())) return 'missing';
  if (!settled) return 'reading';
  return turnedDown || (!noSuchPage && !document.querySelector('a[href*="/used-cars"]')) ? 'refused' : 'none';
}
