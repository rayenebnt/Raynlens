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
  /** RETRY_MS: the first wait after a request that failed; the next ones are longer (http.ts). */
  retryMs: num('RETRY_MS', 2000),
  /** Smaller gaps for hosts made to serve many files: the site's photo server (EA_CDN_GAP_MS). */
  /** Marhaba's pages and its sales' run lists, two seconds apart (MH_GAP_MS), and its photo server (MH_PHOTO_GAP_MS). */
  /** Al Wataneya's pages and lists, and its file server (photos and reports), two seconds apart (AW_GAP_MS). */
  /**
   * CarSwitch's search pages, twenty-five seconds apart (CS_GAP_MS): read two seconds apart, the site answered a robot
   * check in place of its cars after some twenty-five to thirty pages in a few minutes, and the reading stopped there.
   * ok.com's pages, ten seconds apart (OK_GAP_MS).
   */
  /** Al Qaryah's photo server (AQ_PHOTO_GAP_MS). */
  /** Gulf Cars Auction's service, two seconds apart (GC_GAP_MS), and the server of its photos (GC_PHOTO_GAP_MS). */
  gapByHost: {
    'cdn.emiratesauction.com': num('EA_CDN_GAP_MS', 250),
    'marhabaauctions.com': num('MH_GAP_MS', 2000),
    'cdn.marhabaauctions.com': num('MH_GAP_MS', 2000),
    'api.marhabaauctions.com': num('MH_PHOTO_GAP_MS', 500),
    'alwataneya.ae': num('AW_GAP_MS', 2000),
    'prod-hcltx.et.ae': num('AW_GAP_MS', 2000),
    'carswitch.com': num('CS_GAP_MS', 25_000),
    'ae.ok.com': num('OK_GAP_MS', 10_000),
    'd38ysq0a2r9nxs.cloudfront.net': num('AQ_PHOTO_GAP_MS', 500),
    'backend.gulfcarauction.com': num('GC_GAP_MS', 2000),
    'gca-storage.s3.ap-south-1.amazonaws.com': num('GC_PHOTO_GAP_MS', 500),
  } as Record<string, number>,
  /** PROTOTYPE_DIR: the prototype that `npm run snapshot` feeds with the collected data. */
  prototypeDir: process.env.PROTOTYPE_DIR ?? fileURLToPath(new URL('../../prototype', import.meta.url)),
  /** RESALE_EVERY_S: how often the resale sites are looked at, and Cars24 read again (prices there move slowly). */
  resaleEverySec: num('RESALE_EVERY_S', 3600),
  /** CS_EVERY_S: how often CarSwitch is read again in full: at its slow pace, a reading takes about fifty minutes. */
  csEverySec: num('CS_EVERY_S', 4 * 3600),
  /** OK_EVERY_S: how often the cars that lack cars for sale to compare with are looked at, and ok.com's ads read for them. */
  okEverySec: num('OK_EVERY_S', 1800),
  /** OK_MAP_EVERY_H: how often ok.com's map, which names all its ads, is read again. */
  okMapEverySec: num('OK_MAP_EVERY_H', 24) * 3600,
  /** AVG_EVERY_H: how often the average prices by model are read again: one file, refreshed by hand every so often. */
  averagesEverySec: num('AVG_EVERY_H', 7 * 24) * 3600,
  /** EA_DETAIL_MAX_AGE_H: a lot's full details are read again after this many hours, even if nothing seems to change. */
  detailMaxAgeH: num('EA_DETAIL_MAX_AGE_H', 24),
  /** MH_EVERY_S: how often Marhaba's sales, and the pages of its cars to come that are new or changed, are read. */
  mhEverySec: num('MH_EVERY_S', 1800),
  /** MH_LIST_EVERY_H: how often Marhaba's car lists (/vehicles, about 75 pages) are read: the cars on offer, and their sale day.
   *  More often around each sale in the hall (marhaba.ts listsDue). */
  mhListEveryH: num('MH_LIST_EVERY_H', 2),
  /** MH_LIST_MAX_PAGES: list pages read at most in one reading. */
  mhListMaxPages: num('MH_LIST_MAX_PAGES', 150),
  /** MH_MAX_AGE_H: the page of a Marhaba car still to be sold is read again after this many hours. */
  mhMaxAgeH: num('MH_MAX_AGE_H', 6),
  /** AW_EVERY_S: how often Al Wataneya's lists, and the data of its vehicles new, changed or due, are read. */
  awEverySec: num('AW_EVERY_S', 1800),
  /** AW_MAX_AGE_H: the data of a vehicle whose offers are not open yet are read again after this many hours (new photos, a report). */
  awMaxAgeH: num('AW_MAX_AGE_H', 24),
  /** AW_BID_EVERY_MIN: the data of a vehicle on offer, and so its highest bid, are read again after this many minutes; more often in its last three hours (wataneya.ts awBidDue). */
  awBidEveryMin: num('AW_BID_EVERY_MIN', 60),
  /** GC_EVERY_S: how often Gulf Cars Auction's calendar is read, and the cars of the sales it announces when there are more or fewer of them. */
  gcEverySec: num('GC_EVERY_S', 600),
  /** GC_HALL_S: while one of its sales runs, how often whether the car on the block is still in it is asked. */
  gcHallSec: num('GC_HALL_S', 10),
  /** EA_DB: the SQLite database file. */
  dbPath: process.env.EA_DB ?? fileURLToPath(new URL('../data/emirates-auction.db', import.meta.url)),
  /** EA_USER_AGENT: how the collector introduces itself to the site. */
  userAgent: process.env.EA_USER_AGENT ?? 'Mozilla/5.0 (compatible; auction-data-collector/0.1)',
};
