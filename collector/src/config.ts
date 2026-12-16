import { fileURLToPath } from 'node:url';

/** A positive number from the environment, or the default. */
function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** Settings of the collector. Each one can be changed with the environment variable named beside it. */
export const config = {
  siteBase: 'https://www.emiratesauction.com',
  apiBase: 'https://apiv8.emiratesauction.net',
  /** Live channel the site uses to push new bids to visitors (SignalR over WebSockets). */
  bidsHub: 'https://bpapi.emiratesauction.net/bids/public',
  /** The site's id for its "Vehicles & Machinery" auction. */
  vehicles: 4,
  /** EA_LIST_EVERY_S: how often the full list of vehicles is read again, to catch new, changed and removed lots. */
  listEverySec: num('EA_LIST_EVERY_S', 300),
  /** EA_GAP_MS: smallest gap between two requests to the same host. */
  gapMs: num('EA_GAP_MS', 1000),
  /** Smaller gaps for hosts made to serve many files: the site's photo server (EA_CDN_GAP_MS). */
  gapByHost: { 'cdn.emiratesauction.com': num('EA_CDN_GAP_MS', 250) } as Record<string, number>,
  /** PROTOTYPE_DIR: the prototype that `npm run snapshot` feeds with the collected data. */
  prototypeDir: process.env.PROTOTYPE_DIR ?? fileURLToPath(new URL('../../prototype', import.meta.url)),
  /** RESALE_EVERY_S: how often the resale sites are read again (prices there move slowly). */
  resaleEverySec: num('RESALE_EVERY_S', 3600),
  /** EA_DETAIL_MAX_AGE_H: a lot's full details are read again after this many hours, even if nothing seems to change. */
  detailMaxAgeH: num('EA_DETAIL_MAX_AGE_H', 24),
  /** EA_DB: the SQLite database file. */
  dbPath: process.env.EA_DB ?? fileURLToPath(new URL('../data/emirates-auction.db', import.meta.url)),
  /** EA_USER_AGENT: how the collector introduces itself to the site. */
  userAgent: process.env.EA_USER_AGENT ?? 'Mozilla/5.0 (compatible; auction-data-collector/0.1)',
};
