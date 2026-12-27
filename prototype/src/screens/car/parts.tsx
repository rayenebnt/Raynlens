import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  adviceOf,
  afterSale,
  bidUnread,
  hallOver,
  basisOf,
  byListAlone,
  checks,
  DATA_AT,
  depositAt,
  depositPrice,
  expectsNow,
  GONE,
  heavyOf,
  isEarly,
  isOpen,
  isOpening,
  isRough,
  isPastUsual,
  isUsual,
  isUsualEarly,
  isValued,
  declares,
  hasEnd,
  kmWhyOf,
  maxBidOf,
  onSite,
  repairGroups,
  TENDER_DAYS,
  SAID_ABOVE,
  judgedIn,
  sayOf,
  stopAt,
  turnOf,
  usOverKey,
  watchOuts,
  winKeyOf,
  type Car,
  type CarDetails,
  type Comp,
  type HallTurn,
  type Usual,
  type Valued,
  type Watch,
} from '../../lib/data';
import { TARGET_MARGIN, costLines, outlayAt, usdOf, type CostKey } from '../../lib/money';
import { useDetails, usePageOf } from '../../lib/details';
import { siteWord, untranslated } from '../../lib/ea';
import { cx, isPro, METHOD_HREF, SALE_HREF, useApp } from '../../lib/app';
import { useLive } from '../../lib/live';
import type { Fmt, Lang, T } from '../../lib/i18n';
import type { RepairLine } from '../../lib/snapshot';
import { approx, BandChip, BandIcon, BidAmount, CarTime, Countdown, HouseMark, Icon, OutcomeIcon, SpecsTag, WayTags } from '../../components/bits';
import { HallLight } from '../HallLight';
import { pauseShort, resumeText } from '../HallPause';
import { PriceAmount } from '../list/model';
import { everyOf, hallNow, pauseNow, placeOf, resultNow, useHalls } from '../../lib/halls';
import { carsOfSale, dayIdOf, saleOn } from '../../lib/sales';
import { useEvery, useNow } from '../../lib/time';
import { CarPhoto } from '../../components/CarPhoto';
import { JoinHall } from '../../components/JoinHall';
import { Hide, Tpl, useLocked } from '../../components/lock';
import { RollHide, useFx } from '../../components/fx';
import { AVERAGE_CREDIT, CREDIT_KEYS } from '../../components/average';
import { Unlock } from './Unlock';
import {
  againText,
  bandName,
  branchText,
  byPages,
  endRead,
  hallPriceOf,
  houseName,
  houseShort,
  inHall,
  listOnly,
  lotText,
  noBidKey,
  ownFee,
  OUTCOME_BAND,
  pastEndText,
  priceKey,
  saleLabel,
  whenRead,
  whyText,
  type HallPrice,
} from '../../lib/house';
import { AQ_RULES, CP_RULES, PL_RULES } from '../../lib/guide';
import { fcFrom, fcKm, forecastYears, sitesOf } from '../../lib/forecast';
import { RESALE_NAMES, type AverageUsed, type ForecastUsed } from '../../lib/snapshot';
import { sameAs } from '../../lib/same';

// The pieces of the car analysis (screen 4), from the lot page at its auction house and the identical cars for sale on the
// resale sites (lib/lot.ts ResaleSource), or the closest ones (ok.com's too).
// Inside <Locked on>, the paid figures blur and the advice gives way to the free analysis and the offers (screen 5).
// A car without a resale value has no analysis to lock, unless its max bid comes from other auctions (UsualVerdict): its
// page shows the lot's facts, fees and deposit.

/** Back to the sale, lot number and share: a sticky bar on a phone, a thin bar on a computer. */
export function CarBars({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <>
      <div className="dhead m-only">
        <a className="ib" href={SALE_HREF} aria-label={t('car.back')}>
          <Icon name="left" />
        </a>
        <span className="dhead__lot lbl num">{lotText(car, t)}</span>
        <ShareButton iconOnly />
      </div>
      <div className="subbar d-only">
        <div className="wrap subbar__in">
          <a className="back" href={SALE_HREF}>
            <Icon name="left" size={16} />
            <span className="sr">{t('car.back')}: </span>
            {t('sale.nameAll')}
          </a>
          <span className="lbl num">{lotText(car, t)}</span>
          <ShareButton />
        </div>
      </div>
    </>
  );
}

/**
 * Where the car is sold, under its name: the house's marker and name, how bids are made (online; or in person in the
 * hall, and online), when and where, and the listing on the house's own site.
 */
export function HouseStrip({ car }: { car: Car }) {
  const { t, f } = useApp();
  const page = usePageOf(car);
  const h = car.hall;
  const parts: string[] = [];
  if (h) {
    const where = car.yard && /\boman\b/i.test(car.yard) ? t('h.oman') : branchText(h.branch, t);
    if (where) parts.push(where);
    parts.push(t('h.dayTime', { day: f.day(h.at), time: f.time(h.at) }));
    if (h.run) parts.push(t('h.run', { n: h.run }));
    if (h.passes.length) parts.push(againText(h.passes.length + 1, t));
  } else if (car.tender) {
    // Online, the bids closing at a time. At PLC Auction, the house that sells the car: it bids there for its buyers.
    if (hasEnd(car)) parts.push(t('t.closesOn', { day: f.day(car.endsAt), time: f.time(car.endsAt) }));
    if (car.city) parts.push(t(`city.${car.city}`));
    if (car.from) parts.push(t('pl.soldBy', { house: car.from }));
    if (car.tender.government) parts.push(t('t.gov'));
  } else {
    parts.push(t('h.eaWhat'));
    if (car.city) parts.push(t(`city.${car.city}`));
  }
  const said = parts.join(' · ');
  return (
    <div className="hstrip">
      <HouseMark house={car.house} said={false} className="hs--lg" />
      <p className="hstrip__t">
        <b>{houseName(car.house, t)}</b>
        <WayTags hall={!!h} />
        <span className="hstrip__d">{said.charAt(0).toLocaleUpperCase() + said.slice(1)}</span>
      </p>
      <a
        className="hstrip__a"
        href={page}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t(listOnly(car) ? 'h.listOn' : 'h.seeOn', { house: houseName(car.house, t) })}
      >
        {t(listOnly(car) ? 'h.list' : 'h.see')}
        <Icon name="ext" size={14} />
      </a>
    </div>
  );
}

/** A link that opens on the other site, in a new tab. Without its address yet (lib/details.ts usePageOf), it is no link. */
export function Out({ href, className, children }: { href: string | undefined; className?: string; children: ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <Icon name="ext" size={14} />
    </a>
  );
}

// ---------------------------------------------------------------- photo

/** The lot's main photo; the others are on the auction house's page. */
export function Photo({ car }: { car: Car }) {
  const { t } = useApp();
  const page = usePageOf(car);
  return (
    <div className="gal">
      <div className="gal__stage">
        <div className="gal__slide">
          <CarPhoto car={car} hero label={t('car.photoOf', { name: car.name })} />
        </div>
        {car.specs !== 'NA' && (
          <span className="gal__specs">
            <SpecsTag specs={car.specs} />
          </span>
        )}
      </div>
      {car.photos > 0 && !listOnly(car) && (
        <Out className="link gal__all" href={page}>
          {t('car.allPhotos', { n: car.photos, house: houseName(car.house, t) })}
        </Out>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- bid and countdown

/** "At the current bid of …"; for a live sale, at the bid in the hall, the last one seen there, or the price its house gives
 *  before it: its starting price or an online pre-bid. */
const HALL_COSTS_AT = { bid: 'b.costsAt', last: 'tc.atLast', prebid: 'b.costsAtPrebid', start: 'b.costsAtStart' } as const satisfies Record<HallPrice, string>;
const HALL_WIN_AT = { bid: 'fig.at', last: 'fig.atLast', prebid: 'fig.atPrebid', start: 'fig.atStart' } as const satisfies Record<HallPrice, string>;
const costsAtKey = (car: Car) =>
  car.fixed
    ? 'pl.costsAt'
    : car.hall
      ? HALL_COSTS_AT[hallPriceOf(car)]
      : isOpen(car, Date.now())
        ? 'b.costsAt'
        : 'tc.atLast';

/** When the car is the buyer's, by the rule of its house (lib/car.ts winKeyOf), as long as it can be bid on: a highest bid is
 *  not always enough. On the block, the hall's light says it live. */
export function WhenWon({ car }: { car: Car }) {
  const { t } = useApp();
  const now = useNow();
  const halls = useHalls();
  const key = winKeyOf(car);
  if (!key || !isOpen(car, now)) return null;
  if (car.hall && car.hall.green !== null && placeOf(car, halls)?.is === 'now') return <HallLight house={car.house} green={car.hall.green} at={car.hall.greenBid} />;
  return (
    <section className="hpass" aria-label={t('win.t')}>
      <p className="hpass__t">
        <Icon name="gavel" size={16} />
        <b>{t('win.t')}</b>
      </p>
      <p className="hpass__d num">{t(`win.${key}`, { min: TENDER_DAYS.min, max: TENDER_DAYS.max })}</p>
    </section>
  );
}

/** `join`: with the way to the live room, on the site; the extension's panel has it above the car. */
export function LiveBox({ car, join = false }: { car: Car; join?: boolean }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const now = useNow();
  const gone = GONE.has(car.id);
  if (car.hall)
    return (
      <>
        <HallBox car={car} join={join} />
        <WhenWon car={car} />
        {onSite(car) && <AfterSale car={car} />}
        <HallPasses car={car} />
      </>
    );
  if (car.tender)
    return (
      <>
        <TenderBox car={car} />
        <WhenWon car={car} />
        <AfterSale car={car} />
      </>
    );
  // PLC Auction, in the extension: no auction, so no bid to follow and no end.
  if (car.fixed)
    return (
      <dl className="livebox">
        <div>
          <dt className="lbl">{t('pl.fixed')}</dt>
          <dd>
            <b className="num">{car.bid > 0 ? f.aed(car.bid) : '\u2014'}</b>
            <small>{t(!isOpen(car, Date.now()) ? 'pl.sold' : car.bid > 0 ? 'pl.noBids' : 'pl.noPrice')}</small>
          </dd>
        </div>
      </dl>
    );
  // Closed, its last bid stays: no price of now any more, nor time left.
  const over = !isOpen(car, now);
  return (
    <>
      <dl className="livebox">
        <div>
          <dt className="lbl">{t(over ? 't.last' : 'car.currentBid')}</dt>
          <dd>
            <BidAmount car={car} className="num" />
            <small className="num">
              {over
                ? t('list.bids', { n: car.bids })
                : `${t('car.bidSteps', { n: car.bids, aed: f.aed(car.step) })} · ${state === 'live' ? t('car.seenLive') : t('car.seenAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}`}
            </small>
          </dd>
        </div>
        <div>
          <dt className="lbl">{t(over && !gone ? 't.overLbl' : 'car.endsIn')}</dt>
          <dd>
            {gone ? (
              <span className="cd cd--closed livebox__cd">—</span>
            ) : over ? (
              <span className="cd cd--closed livebox__cd">{t('t.over')}</span>
            ) : (
              <Countdown endsAt={car.endsAt} className="livebox__cd" />
            )}
            <small className="num">
              {gone ? t('car.gone', { house: houseName(car.house, t) }) : t(over ? 't.closedOn' : 'car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}
            </small>
          </dd>
        </div>
      </dl>
      {!gone && <WhenWon car={car} />}
      {!gone && <AfterSale car={car} />}
    </>
  );
}

/**
 * Al Wataneya, PLC Auction: the highest bid, as Raynlens last read it (their bids are not followed live, so when it was
 * read), or none yet; then when the bids close, or when they open for a vehicle still to come. A car of PLC Auction seen in a
 * list that does not say its end (in the extension) has none to give.
 */
function TenderBox({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const s = car.tender!;
  const end = hasEnd(car);
  const opens = s.upcoming && s.opens !== null && s.opens > now ? s.opens : null;
  const over = now >= car.endsAt;
  // How far to trust it: never read; read with none, and when; read, and it may have risen since, up to the close.
  const read = () => {
    if (s.bidAt === null) return t(over ? 't.bidNeverRead' : 't.bidNotRead');
    const when = whenRead(s.bidAt, now, t, f);
    if (!car.bid) return t('t.noBidRead', { when });
    return t(!over ? 't.bidRead' : s.bidAt < car.endsAt ? 't.bidReadOver' : 't.bidReadAfter', { when });
  };
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t(priceKey(car))}</dt>
        <dd>
          {car.bid > 0 ? <BidAmount car={car} className="num" /> : <b className="muted">{s.bidAt === null ? '\u2014' : t(endRead(car) ? 't.noBidNone' : over ? 't.noBidSeen' : 't.noBidBig')}</b>}
          <small className="num">{car.bid > 0 && car.bids > 0 ? `${t('t.nBids', { n: car.bids })} · ${read()}` : read()}</small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t(opens !== null ? 't.opensLbl' : over ? 't.overLbl' : 't.closesLbl')}</dt>
        <dd>
          {opens !== null ? (
            <b className="livebox__cd num">{f.day(opens)}</b>
          ) : over ? (
            <span className="cd cd--closed livebox__cd">{t('t.over')}</span>
          ) : end ? (
            <CarTime car={car} className="livebox__cd" />
          ) : (
            <b className="muted">{'\u2014'}</b>
          )}
          {end ? (
            <small className="num">{t(over ? 't.closedOn' : 'car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}</small>
          ) : (
            !over && <small>{t('pl.noEnd')}</small>
          )}
        </dd>
      </div>
    </dl>
  );
}

/**
 * Once the car's turn in the hall, its lot or its bids are over: what became of it, sold or not, and what says so, as soon as
 * something tells (lib/outcome.ts): no house publishes its results. While the hall's sale goes on, at what time the car came up
 * too, the moment the next one is on the block. Back in a later sale, it shows here with its new date.
 */
function AfterSale({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const halls = useHalls();
  const h = car.hall;
  const after = h && (afterSale(h, now) ?? (placeOf(car, halls)?.is === 'past' ? 'past' : null));
  if (h ? !after : now < car.endsAt) return null;
  const up = after === 'past' && h?.up ? f.time(h.up) : null;
  const r = resultNow(car, now, halls);
  const title = t(r ? `oc.${r.is}` : 'oc.unknown');
  const say = r
    ? [up !== null && t('hb.at', { time: up }), whyText(car, r, t, f)].filter(Boolean).join(' · ')
    : h
      ? up !== null
        ? t('hb.pastAt', { time: up })
        : after === 'past'
          ? t('hb.pastGone')
          : t('h.unknownNote', { day: f.day(h.at) })
      : hasEnd(car) && t('pl.overNote', { day: f.day(car.endsAt) });
  return (
    <section className={cx('hpass', r && `is-${OUTCOME_BAND[r.is]}`)} aria-label={title}>
      <p className="hpass__t">
        {r ? <OutcomeIcon is={r.is} size={16} /> : <Icon name="gavel" size={16} />}
        <b>{title}</b>
      </p>
      {say && <p className="hpass__d num">{say}</p>}
      {(h || car.tender) && onSite(car) && <small>{t(h ? 'h.keptNote' : 't.keptNote')}</small>}
    </section>
  );
}

/**
 * A car of a live sale: its price before the sale (the starting price, or a bid placed online), and when the sale starts:
 * the car comes up at its turn, the cars one after another. While the hall is followed (lib/hall-now.ts), where the car stands
 * in it, on the block or so many cars before it, and its bid as it is called there; then the last one seen. While the sale is
 * under way and the car's turn to come, the way to its live room.
 */
function HallBox({ car, join }: { car: Car; join: boolean }) {
  const { t, f } = useApp();
  const now = useNow();
  const h = car.hall!;
  const key = priceKey(car);
  const none = isOpening(car.house, h.bid, h.start);
  const halls = useHalls();
  const every = everyOf(hallNow(car, halls));
  const note =
    key === 'hb.bid' && !none && every !== null
      ? t('hb.everyNote', { n: every })
      : key === 'hb.bid' || key === 'hb.lastBid' || key === 'h.prebid'
        ? t(
            key === 'hb.bid' ? (none ? 'hb.noBidYet' : 'hb.bidNote') : key === 'hb.lastBid' ? (none ? 'hb.noBidLast' : 'hb.lastNote') : car.bid ? 'h.prebidNote' : 'h.noPrebid',
          )
        : t(key === 'h.noStart' ? 'h.noStartNote' : 'h.startNote', { house: houseShort(car.house, t) });
  const place = now < hallOver(h) ? placeOf(car, halls) : null;
  const at = hallNow(car, halls);
  const pause = place && place.is !== 'past' ? pauseNow(at, now) : null;
  // Under way, and past its announced end while it may run on. Once it is over, or the car's own turn, when it was: the box
  // below says what became of the car.
  const when = pause
    ? (place?.is === 'now' ? resumeText : pauseShort)(pause, now, t, f)
    : place?.is === 'now'
      ? t('hb.boxNow')
      : place?.is === 'next' && at
        ? at.lane
          ? t('hb.boxNextLane', { lane: at.lane.toUpperCase(), n: at.run })
          : t('hb.boxNext', { n: at.run })
        : now < h.at || now >= hallOver(h) || place?.is === 'past'
          ? t('h.saleAt', { day: f.day(h.at), time: f.time(h.at) })
          : now < h.endsAt
            ? t('h.saleNow')
            : pastEndText(h, t, f);
  // A countdown only in the last day before the sale; before that, the day and time.
  const soon = now < h.at && h.at - now < 86_400_000 && !place;
  const box = (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t(key)}</dt>
        <dd>
          <PriceAmount car={car} />
          <small>
            {note}
            {car.bid > 0 && car.stepKnown && key !== 'hb.lastBid' && <span className="num"> · {t('h.step', { aed: f.aed(car.step) })}</span>}
          </small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t(soon ? 'h.startsIn' : saleLabel(car.house))}</dt>
        <dd>
          {h.undated ? (
            <b className="livebox__cd muted">—</b>
          ) : soon ? (
            <Countdown endsAt={h.at} className="livebox__cd" />
          ) : (
            <CarTime car={car} className="livebox__cd" />
          )}
          <small className="num">
            {h.undated ? t(car.detailed ? 'h.noDate' : 'h.undated') : when}
            {h.run && now < hallOver(h) && place?.is !== 'now' && place?.is !== 'past' ? ` · ${t('h.runOf', { n: h.run })}` : ''}
            {h.lane && now < hallOver(h) && place?.is !== 'next' && place?.is !== 'past' ? ` · ${t('hb.lane', { lane: h.lane.toUpperCase() })}` : ''}
          </small>
        </dd>
      </div>
    </dl>
  );
  const sale = join && !h.undated && now >= h.at && now < hallOver(h) && place?.is !== 'past' ? saleOn(car.house, dayIdOf(h.at)) : null;
  if (!sale) return box;
  return (
    <>
      {box}
      <JoinHall house={car.house} sale={h.id} cars={carsOfSale(sale)} car={car} />
    </>
  );
}

/** An earlier sale of a car, in one line: how far the bids went in its hall when somebody saw it there, else the starting price
 *  it was not sold at. */
function passText(house: Car['house'], p: HallTurn, t: T, f: Fmt): string {
  const day = f.day(p.at);
  const is = turnOf(house, p);
  if (is === 'green') return t('ask.dayGreen', { day, aed: f.aed(p.greenBid ?? p.bid!) });
  if (is === 'none') return t('ask.dayNone', { day });
  if (is === 'more') return t(p.green === false ? 'ask.dayRed' : 'ask.dayMore', { day, aed: f.aed(p.bid!) });
  return p.start !== null ? t('h.unsoldAt', { day, aed: f.aed(p.start) }) : t('h.unsoldOn', { day });
}

/**
 * A car back in a sale after earlier ones. First, while it can be bought, what its seller probably expects, as the halls of
 * those sales showed it (lib/car.ts expectsNow), and whether the max bid goes that far; then each of those sales, and without
 * anything seen there, how its starting price moved since: Marhaba does not publish the last bids, nor do Al Qaryah's pages.
 */
function HallPasses({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const locked = useLocked();
  const h = car.hall!;
  const last = h.passes[h.passes.length - 1];
  if (!last) return null;
  const again = againText(h.passes.length + 1, t);
  const asks = expectsNow(car, now);
  const seen = h.passes.some((p) => turnOf(car.house, p));
  const max = maxBidOf(car) ?? 0;
  const enough = asks && (asks.is === 'green' ? max >= asks.aed : max > asks.aed);
  const moved = !seen && last.start !== null && h.start !== null ? h.start - last.start : null;
  return (
    <section className="hpass" aria-label={again}>
      <p className="hpass__t">
        <Icon name="gavel" size={16} />
        <b className="num">{asks ? t(`ask.${asks.is}`, { aed: f.aed(asks.aed) }) : again}</b>
      </p>
      {/* Locked, not said: it would tell how far the max bid goes. */}
      {asks && max > 0 && !locked && (
        <p className={cx('hpass__m hpass__m--max num', enough ? 'is-good' : 'is-fair')}>
          <BandIcon band={enough ? 'good' : 'fair'} />
          {t(enough ? 'ask.over' : 'ask.under', { max: approx(car) + f.aed(max) })}
        </p>
      )}
      {asks && <p className="hpass__d">{again}</p>}
      <ul className="hpass__l num">
        {h.passes.map((p) => (
          <li key={p.at}>{passText(car.house, p, t, f)}</li>
        ))}
      </ul>
      {moved !== null && (
        <p className="hpass__m num">
          {moved < 0 ? t('h.startDown', { aed: f.aed(-moved) }) : moved > 0 ? t('h.startUp', { aed: f.aed(moved) }) : t('h.startSame')}
        </p>
      )}
      <small>{t(seen ? 'ask.note' : car.house === 'aq' ? 'h.beforeNoteAq' : 'h.beforeNote')}</small>
    </section>
  );
}

// ---------------------------------------------------------------- the verdict: one sentence and three figures

/** Brings a folded section into view, opened, its button focused: the detail of the calculation from the verdict. */
const folds = new Map<string, (open: boolean) => void>();
export function openFold(id: string) {
  const set = folds.get(id);
  if (!set) return;
  flushSync(() => set(true));
  const button = document.getElementById(`${id}-t`);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  button?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  button?.focus({ preventScroll: true });
}

/** A section shown by its title, opened by a button: the vehicle's sheet, the detail of the calculation. Closed at first. */
export function Fold({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    folds.set(id, setOpen);
    return () => {
      if (folds.get(id) === setOpen) folds.delete(id);
    };
  }, [id]);
  return (
    <section className={cx('sec fold', open && 'is-open')} aria-labelledby={`${id}-n`}>
      <h2 className="sec__title fold__h">
        <button type="button" className="fold__btn" id={`${id}-t`} aria-expanded={open} aria-controls={`${id}-b`} onClick={() => setOpen(!open)}>
          <span id={`${id}-n`}>{title}</span>
          <span className="fold__act">
            {t(open ? 'fold.hide' : 'fold.show')}
            <Icon name="down" size={16} className={cx(open && 'up')} />
          </span>
        </button>
      </h2>
      <div className="fold__body" id={`${id}-b`} hidden={!open}>
        {open && children}
      </div>
    </section>
  );
}

/** What rests on a car's details (lib/details.ts), drawn once they are there; until then, one quiet line in its place. */
function WithDetails({ car, children }: { car: Car; children: (d: CarDetails) => ReactNode }) {
  const { t } = useApp();
  const { is, d } = useDetails(car);
  if (d) return <>{children(d)}</>;
  return (
    <p className={cx('dwait', is === 'wait' && 'is-soon')} role="status">
      {t(is === 'late' ? 'x.down' : is === 'gone' ? 'dt.gone' : 'dt.wait')}
    </p>
  );
}

/** The heavy damage a house declares, in the reader's language: "All Over, Burn". */
export const heavyWords = (car: Car, lang: Lang) =>
  heavyOf(car)
    .map((w) => siteWord(lang, w))
    .join(', ');

/** The price the total cost and the profit are counted at, and the words that say which it is. */
export function priceOfCost(car: Car) {
  const early = isEarly(car);
  // No price yet: at the max bid, a paid figure, for the car valued there (atMaxBid). A max bid that comes from other
  // auctions: the same while the car is on sale and its bid is far below it.
  const max =
    car.atMax && car.later && car.later.maxBid > 0 ? car.later.maxBid : isUsualEarly(car) && isOpen(car, Date.now()) ? car.usual.maxBid : null;
  // No price yet, and no bid worth making or no value to say it: the costs that do not depend on the price, and the bid to
  // add.
  const none = (!!car.hall || !!car.tender || car.fixed) && !car.bid && max === null;
  const price = max ?? (early && isValued(car) ? car.maxBid : car.bid);
  const at =
    max !== null
      ? car.fixed
        ? 'pl.atMax'
        : 'fig.atMax'
      : GONE.has(car.id)
        ? 'fig.atLast'
        : early
          ? 'fig.atMax'
          : car.fixed
            ? 'pl.at'
            : car.hall
              ? HALL_WIN_AT[hallPriceOf(car)]
              : isOpen(car, Date.now())
                ? 'fig.at'
                : 'fig.atLast';
  return { price, at, none, paid: early || max !== null } as const;
}

/**
 * The second of the three figures, the total cost: what the buyer pays in all if they win the car, at the price the
 * analysis is made at. Under it, its three parts: the price, the fees, the repairs, which the user wanted in view. With
 * `parts` off, where the sum just under it gives them line by line (the extension's side panel).
 */
export function CostFig({ car, parts = true }: { car: Car; parts?: boolean }) {
  const { t, f, lang } = useApp();
  const p = priceOfCost(car);
  const o = outlayAt(basisOf(car), p.price);
  // Heavy damage declared (Marhaba): no repair price covers it, so the total leaves the repairs out and says why.
  const heavy = heavyOf(car).length > 0;
  const r = heavy ? null : car.repairs;
  const about = isRough(r) ? '\u2248\u00a0' : '';
  const fees = o.sale + o.road;
  const priceText = p.none ? t('tc.toAdd') : p.paid ? <Hide>{f.aed(p.price)}</Hide> : f.aed(p.price);
  const note = heavy ? (
    t('tc.repDamageHeavy', { words: heavyWords(car, lang), house: houseShort(car.house, t) })
  ) : !r ? (
    t('tc.noRep')
  ) : r.totalled ? (
    t(r.totalled === 'half' ? 'tc.repHalf' : 'tc.repLeast')
  ) : r.other ? (
    // The repairs the car can pass the vehicle test without are not in that total.
    <Tpl text={t('tc.repOthers', { aed: '{aed}' })} parts={{ aed: <Hide>{about + f.aed(r.other)}</Hide> }} />
  ) : null;
  return (
    <div className="fig fig--cost">
      <dt>
        <span className="fig__k">{t('fig.cost')}</span>
        <small className="fig__h">{p.none ? t('fig.noPrice') : t(p.at)}</small>
      </dt>
      <dd className="fig__v num">
        <Hide>{about + f.aed(o.total)}</Hide>
        {p.none && <small className="fig__plus">{t(car.fixed ? 'pl.plus' : 'tc.plusPrice')}</small>}
      </dd>
      {parts && (
        <dd className="fig__more">
          <ul className="fig__parts">
            <li className="is-price">
              <span>{t('fig.price')}</span>
              <b className="num">{priceText}</b>
            </li>
            <li className="is-fees">
              <span>{t('tc.fees')}</span>
              <b className="num">
                <Hide>{f.aed(fees)}</Hide>
              </b>
            </li>
            <li className="is-repairs">
              <span>{t('fee.repairs')}</span>
              <b className="num">{r ? <Hide>{about + f.aed(o.repairs ?? 0)}</Hide> : '\u2014'}</b>
            </li>
          </ul>
          {note && <p className="fig__note">{note}</p>}
        </dd>
      )}
    </div>
  );
}

/** The name of a car's max bid: a forecast says it is one; for a car sold at a fixed price, the most to pay for it. */
export const maxKey = (c: { fixed?: boolean; forecast?: unknown }) => (c.fixed ? (c.forecast ? 'pl.maxFc' : 'pl.max') : c.forecast ? 'fc.max' : 'v.maxBid');

/** The first figure: how high to bid. It says so when it is a forecast, or comes from other auctions. At PLC Auction, whose
 *  bids are in US dollars, in dollars too. */
export function MaxFig({ car }: { car: Car }) {
  const { t, f } = useApp();
  const max = maxBidOf(car) ?? 0;
  const none = max <= 0;
  return (
    <div className="fig fig--max">
      <dt>
        <span className="fig__k">{t(maxKey(car))}</span>
        {!none && <small className="fig__h">{t(isUsual(car) ? 'us.hint' : 'fig.maxHint')}</small>}
      </dt>
      <dd className="fig__v num">
        {none ? '\u2014' : <Hide>{f.aed(max)}</Hide>}
        {!none && car.house === 'pl' && (
          <small className="fig__usd">
            <Tpl text={t('pl.usd', { usd: '{usd}' })} parts={{ usd: <Hide>{f.num(usdOf(max))}</Hide> }} />
          </small>
        )}
      </dd>
    </div>
  );
}

/** The third figure: the profit at the price of the total cost, and the share of the total cost it makes. */
export function ProfitFig({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const o = outlayAt(basisOf(car), priceOfCost(car).price);
  const profit = car.resale - o.total;
  const rate = profit / Math.max(1, o.total);
  // Green only from the 10 % margin the max bid keeps; below it, orange: a profit too thin to take the risk.
  // The first time, the profit settles to its value; a value of low confidence shows at once.
  const from = car.conf === 'low' ? profit : 0;
  return (
    <div className="fig fig--profit">
      <dt>
        <span className="fig__k">{t('v.profit')}</span>
        <small className="fig__h num">
          <Tpl text={t('fig.margin', { pct: '{pct}' })} parts={{ pct: <Hide>{rate >= 0 ? f.share(rate) : f.spct(rate)}</Hide> }} />
        </small>
      </dt>
      <dd className={cx('fig__v num', !locked && (profit < 0 ? 'is-neg' : rate < TARGET_MARGIN ? 'is-thin' : 'is-pos'))}>
        <RollHide value={profit} format={(v) => f.aed(v, true)} from={from} />
      </dd>
    </div>
  );
}

/** What the value rests on: the identical cars for sale, the average price of the model with its credit, or for a forecast,
 *  the closest cars of the model, and the mileage it counts the car at when its own is not known; for a value of low
 *  confidence, why to take it with care. */
export function ValueFrom({ car, more }: { car: Valued; more: boolean }) {
  const { t, f } = useApp();
  const low = car.conf === 'low';
  const said = car.valueNotes.some((n) => n === 'totalled' || n === 'flood' || n === 'no_start');
  const why = !low
    ? ''
    : !said && car.forecast
      ? fcKm(car.forecast, kmWhyOf(car), houseName(car.house, t), t, f)
      : !said && car.average
        ? t('av.note')
        : !said && car.valueNotes.includes('few')
          ? t('v.fewNote')
          : watchText(car, { key: 'conf', level: 'fair' }, t, f);
  return (
    <div className="vfoot">
      <p className={cx('vfrom', low && 'is-low')}>
        {car.forecast ? (
          <Tpl text={fcFrom(car.forecast, car.compsTotal, !!car.average, t, f)} parts={AVERAGE_CREDIT} />
        ) : car.average ? (
          <Tpl text={t(car.compsTotal ? 'av.from1' : 'av.from', CREDIT_KEYS)} parts={AVERAGE_CREDIT} />
        ) : (
          t('v.from', { n: car.compsTotal })
        )}
        {why && ` ${why}`}
      </p>
      {more && <SeeCalc />}
    </div>
  );
}

/** To the detail of the calculation, folded under the photos. */
function SeeCalc() {
  const { t } = useApp();
  return (
    <button type="button" className="link vmore" onClick={() => openFold('calc')}>
      {t('v.seeCalc')}
      <Icon name="down" size={14} />
    </button>
  );
}

/** The verdict's sentence: what to do now. Above the max bid, a plain red stop. Once the sale is over, that it is. */
export function Say({ car }: { car: Valued }) {
  const { t, f } = useApp();
  const now = useNow();
  const say = sayOf(adviceOf(car), car.bid, car.maxBid, judgedIn(car.hall), car.repairs?.basis ?? null, !isOpen(car, now), car.fixed);
  return (
    <p className={cx('say', say.stop && 'is-stop')}>
      {say.stop && <Icon name="stop" size={20} />}
      <span>{t(say.key, { aed: f.aed(say.aed) })}</span>
    </p>
  );
}

/**
 * The verdict: in words, then the three figures always in the same order, max bid, total cost, profit, and what the
 * value rests on. Locked, the figures blur and the offers take the sentence's place. `sum`: the sum line by line follows
 * it (the extension's side panel), so the total cost does not list its parts and nothing leads to the detail.
 */
export function Verdict({ car, sum = false }: { car: Valued; sum?: boolean }) {
  const { t } = useApp();
  const locked = useLocked();
  // A good deal on a value of some confidence gets a green edge, with the effects on.
  const { on } = useFx();
  const win = car.band === 'good' && car.conf !== 'low' && !isEarly(car);
  return (
    <section className={cx('verdict', `is-${car.band}`, win && !locked && on && 'is-win')} aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band={car.band} />
      </header>
      {!locked && <Say car={car} />}
      <dl className="figs">
        <MaxFig car={car} />
        <CostFig car={car} parts={!sum} />
        <ProfitFig car={car} />
      </dl>
      <ValueFrom car={car} more={!sum} />
      {locked && <Unlock car={car} />}
    </section>
  );
}

/**
 * In place of the verdict, for a car with no price yet, a car of an online sale with no bid or a car of Marhaba without a
 * starting price: no price to judge, so the highest bid to make, what the car costs at it and the profit it leaves if it
 * wins. `car` is the car at that bid (atMaxBid).
 */
export function NoBidVerdict({ car, sum = false }: { car: Valued; sum?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const now = useNow();
  const open = isOpen(car, now);
  const over = car.hall ? 'h.advOver' : 't.advOver';
  const adv = car.fixed ? 'pl.adv' : car.hall ? 'h.adv' : bidUnread(car) ? 't.advUnread' : 't.adv';
  return (
    <section className="verdict is-none verdict--offer" aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t(car.fixed ? 'pl.max' : 't.vTitle')}
        </h2>
        <BandChip band="none" label={t(noBidKey(car))} />
      </header>
      {!locked && <p className="say">{!open ? t(over) : car.maxBid <= 0 ? t('t.advNone') : t(adv, { max: f.aed(car.maxBid) })}</p>}
      <dl className="figs">
        <MaxFig car={car} />
        <CostFig car={car} parts={!sum} />
        <ProfitFig car={car} />
      </dl>
      <ValueFrom car={car} more={!sum} />
      {locked ? (
        <Unlock car={car} />
      ) : car.fixed ? null : !car.hall ? (
        car.house === 'pl' && <p className="verdict__next">{t('pl.rules')}</p>
      ) : (
        open && <p className="verdict__next">{t(inHall(car.house) ? 'h.advNext' : 'h.advNextOnline')}</p>
      )}
    </section>
  );
}

/**
 * In place of the verdict, for a car with no car of its model for sale to know what it resells for, when identical cars or
 * others of its model ended their auction lately (lib/car.ts Usual): the bid not to go above, what the car costs, and that
 * its profit is not known. Above that bid, a red stop, as in a verdict.
 */
export function UsualVerdict({ car, sum = false }: { car: Car & { usual: Usual }; sum?: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const now = useNow();
  const { maxBid, count, near } = car.usual;
  const open = isOpen(car, now);
  const past = open && isPastUsual(car);
  return (
    <section className="verdict is-none" aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band="none" label={t('us.band')} />
      </header>
      {!locked && (
        <p className={cx('say', past && 'is-stop')}>
          {past && <Icon name="stop" size={20} />}
          <span>{past ? t(usOverKey(car.fixed, judgedIn(car.hall)), { aed: f.aed(car.bid - maxBid) }) : t(open ? 'us.say' : 'us.ended', { aed: f.aed(maxBid) })}</span>
        </p>
      )}
      <dl className="figs">
        <MaxFig car={car} />
        <CostFig car={car} parts={!sum} />
      </dl>
      <div className="vfoot">
        <p className="vfrom">
          {t('us.profit')} {t(near ? 'us.fromNear' : 'us.from', { n: count })}
        </p>
        {!sum && <SeeCalc />}
      </div>
      {locked && <Unlock car={car} />}
    </section>
  );
}

/** The reason a car has no resale value, in a sentence: with no car of its model for sale, which ones were looked for. */
export function noValueText(car: Car, t: T, f: Fmt, lang: Lang): string {
  if (car.none === 'not_comparable' && heavyOf(car).length > 0) return t('nv.heavyMh', { words: heavyWords(car, lang), house: houseShort(car.house, t) });
  if (car.none === 'odd_km' && car.year !== null && car.km !== null) return t('nv.odd_km', { km: f.km(car.km), year: car.year });
  if (car.none === 'not_enough' && car.year !== null) return t('nv.not_enough', { name: car.name, ...forecastYears(car.year) });
  return t(`nv.${car.none ?? 'unknown_car'}`);
}

/** In place of the verdict, for a car without a resale value: why, and what it costs in all all the same. */
export function NoValue({ car, sum = false }: { car: Car; sum?: boolean }) {
  const { t, f, lang } = useApp();
  return (
    <section className="verdict is-none" aria-labelledby="v-title">
      <header className="verdict__head">
        <h2 className="lbl" id="v-title">
          {t('v.title')}
        </h2>
        <BandChip band="none" label={bandName(car, t)} />
      </header>
      <p className="say">{noValueText(car, t, f, lang)}</p>
      <dl className="figs">
        <CostFig car={car} parts={!sum} />
      </dl>
      {!sum && (
        <div className="vfoot">
          <SeeCalc />
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- actions

/**
 * The bid alert of this car, for a car still on sale whose bid has a max bid to be held against (`max`, lib/car.ts stopAt):
 * Pro sets it here; other plans see that it comes with Pro. Short in the phone bar.
 */
export function AlertButton({ car, max, short = false }: { car: Car; max: number; short?: boolean }) {
  const { t, f, account, alerts, toggleCarAlert } = useApp();
  const pro = isPro(account.plan);
  const on = pro && alerts.cars.includes(car.id);
  // Once the bid has passed the max bid, the alert gives the final price instead.
  const ended = car.bid >= max;
  const aed = f.aed(max);
  const label = short
    ? t(on ? 'act.alertOnShort' : 'act.alertShort')
    : on
      ? ended
        ? t('act.alertEndOn')
        : t('act.alertOn', { aed })
      : ended
        ? t('act.alertEnd')
        : t('act.alert', { aed });
  return (
    <button
      type="button"
      className={cx('btn', on ? 'btn--line is-on' : 'btn--pri')}
      aria-pressed={pro ? on : undefined}
      onClick={() => toggleCarAlert(car.id)}
    >
      {pro ? <Icon name="bell" size={18} filled={on} /> : <span className="protag">{t('tag.pro')}</span>}
      <span className="btn__t">{label}</span>
    </button>
  );
}

export function Actions({ car }: { car: Car }) {
  const { t, watched, toggleWatch } = useApp();
  const locked = useLocked();
  const now = useEvery(15_000);
  const on = watched.has(car.id);
  const max = locked || !isOpen(car, now) ? null : stopAt(car);
  return (
    <div className="acts d-only">
      <div className={cx('acts__row', max === null && 'acts__row--one')}>
        <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled={on} size={18} />
          {on ? t('car.watching') : t('car.watch')}
        </button>
        {max !== null && <AlertButton car={car} max={max} />}
      </div>
    </div>
  );
}

export function ActionBar({ car }: { car: Car }) {
  const { t, watched, toggleWatch, account, spendFree } = useApp();
  const locked = useLocked();
  const page = usePageOf(car);
  const now = useEvery(15_000);
  const on = watched.has(car.id);
  const max = stopAt(car);
  const freeLeft = !account.freeCar;
  const toOffers = () => {
    const box = document.getElementById('unlock');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    box?.focus({ preventScroll: true });
  };
  return (
    <div className="abar m-only">
      <div className="abar__in">
        <button type="button" className={cx('btn btn--line', on && 'is-on')} aria-pressed={on} onClick={() => toggleWatch(car.id)}>
          <Icon name="star" filled={on} size={18} />
          {on ? t('car.watching') : t('car.watch')}
        </button>
        {max === null || (!locked && !isOpen(car, now)) ? (
          <Out className="btn btn--pri" href={page}>
            {houseName(car.house, t)}
          </Out>
        ) : !locked ? (
          <AlertButton car={car} max={max} short />
        ) : freeLeft ? (
          <button type="button" className="btn btn--pri" onClick={() => spendFree(car.id)}>
            {t('lock.free')}
          </button>
        ) : (
          <button type="button" className="btn btn--pri" onClick={toOffers}>
            <Icon name="lock" size={18} />
            {t('lock.bar')}
          </button>
        )}
      </div>
    </div>
  );
}

export function ShareButton({ iconOnly = false, label }: { iconOnly?: boolean; label?: string }) {
  const { t, say } = useApp();
  const share = () => {
    try {
      navigator.clipboard.writeText(window.location.href).then(
        () => say(t('car.copied')),
        () => say(t('car.copyFail')),
      );
    } catch {
      say(t('car.copyFail'));
    }
  };
  return iconOnly ? (
    <button type="button" className="ib" aria-label={t('car.share')} onClick={share}>
      <Icon name="share" />
    </button>
  ) : (
    <button type="button" className="btn btn--text btn--sm" onClick={share}>
      <Icon name="share" size={16} />
      {label ?? t('car.share')}
    </button>
  );
}

// ---------------------------------------------------------------- watch-outs

/** The sentence that explains one watch-out. */
export function watchText(car: Car, w: Watch, t: T, f: Fmt): string {
  switch (w.key) {
    case 'km':
      return t('w.km.d', { km: car.km !== null ? f.km(car.km) : '' });
    case 'conf':
      // What made the confidence low: a total loss, a forecast, an average price, two identical cars only, its mileage, or the car
      // itself.
      if (car.valueNotes.includes('totalled')) return t('w.conf.totalled');
      return car.valueNotes.includes('flood') || car.valueNotes.includes('no_start')
        ? t(declares(car) ? 'w.conf.declared' : 'w.conf.report', { house: houseShort(car.house, t) })
        : car.forecast
          ? t('vn.closest')
          : car.valueNotes.includes('average')
            ? t('vn.average')
            : car.valueNotes.includes('few')
              ? t('w.conf.d', { c: car.compsTotal })
              : t(car.valueNotes.includes('high_km') ? 'w.conf.km' : 'w.conf.other');
    case 'noReport':
      if (byListAlone(car)) return t('mh.listed', { house: houseShort(car.house, t) });
      if (car.repairs?.basis === 'damage') return t('w.noReport.damage', { house: houseShort(car.house, t) });
      // A car of Al Qaryah, PLC Auction or Copart known by its card only: its own page declares its damage.
      if (byPages(car.house) && !car.detailed) return t('aq.card', { house: houseShort(car.house, t) });
      return car.repairs?.of ? t('w.noReport.d', { n: car.repairs.of }) : t('w.noReport.none');
    case 'asImport':
    case 'repaired':
    case 'totalled':
      return t(`w.${w.key}.d`, { house: houseShort(car.house, t) });
    case 'flood':
      return declares(car) ? t('w.flood.said', { house: houseShort(car.house, t) }) : t('w.flood.d');
    case 'early':
      return t(car.hall ? (judgedIn(car.hall) === 'online' ? 'w.early.online' : 'w.early.hall') : 'w.early.d');
    case 'over':
      return t(car.hall ? (judgedIn(car.hall) === 'online' ? 'w.over.online' : 'w.over.hall') : 'w.over.d');
    default:
      return t(`w.${w.key}.d`);
  }
}

/** The attention points shown before the button that shows the others. */
const FIRST_WATCH = 3;

/**
 * The attention points, most serious first, but not what the page already says above: the verdict (above the max bid, a bid
 * still low, a value of low confidence), and that the seller has yet to accept the highest bid (WhenWon). Three, then the
 * others behind a button. Then what is in the car's favour.
 */
export function WatchOuts({ car }: { car: Car }) {
  const { t, f } = useApp();
  const now = useNow();
  const [all, setAll] = useState(false);
  const above = isOpen(car, now) && winKeyOf(car) !== null;
  const items = watchOuts(car)
    .filter((w) => !SAID_ABOVE.has(w.key) && !(above && w.key === 'approval'))
    .sort((a, b) => Number(b.level === 'risky') - Number(a.level === 'risky'));
  const shown = all ? items : items.slice(0, FIRST_WATCH);
  const ok = checks(car);

  return (
    <section className="sec" aria-labelledby="w-title">
      <h2 className="sec__title" id="w-title">
        {t('w.title')}
        {items.length > 0 && <span className="sec__n num">{items.length}</span>}
      </h2>
      {items.length > 0 ? (
        <ul className="wouts" id="w-list">
          {shown.map((w) => (
            <li key={w.key} className={cx('wout', `is-${w.level}`)}>
              <BandIcon band={w.level} size={10} />
              <div>
                <h3 className="wout__t">{t(`w.${w.key}.t`)}</h3>
                <p className="wout__d">{watchText(car, w, t, f)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{t('w.none')}</p>
      )}
      {items.length > FIRST_WATCH && (
        <button type="button" className="btn btn--text btn--sm more" aria-expanded={all} aria-controls="w-list" onClick={() => setAll(!all)}>
          {all ? t('w.less') : t('w.more', { n: items.length - FIRST_WATCH })}
          <Icon name="down" size={16} className={cx(all && 'up')} />
        </button>
      )}
      {ok.length > 0 && (
        <div className="oks">
          <h3 className="lbl">{t('ok.title')}</h3>
          <ul>
            {ok.map((k) => (
              <li key={k}>
                <Icon name="check" size={16} />
                {t(`ok.${k}`, { house: houseShort(car.house, t) })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- car details

/** The vehicle's sheet as the lot page gives it, folded. */
export function Details({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <Fold id="facts" title={t('d.title')}>
      <WithDetails car={car}>{(d) => <Facts car={car} d={d} />}</WithDetails>
    </Fold>
  );
}

/** A word of the lot page in the reader's language; in its own direction run when it stays in English. */
export function SiteWord({ lang, value }: { lang: Lang; value: string }) {
  const shown = siteWord(lang, value);
  return untranslated(lang, value) ? <bdi lang="en">{shown}</bdi> : <>{shown}</>;
}

/** The car's facts as the lot page gives them, with its notes, defects, features and sale conditions. */
function Facts({ car, d }: { car: Car; d: CarDetails }) {
  const { t, f, lang } = useApp();
  const house = houseShort(car.house, t);
  const na = <span className="muted">{t('d.na')}</span>;
  const word = (v: string | null) => (v ? <SiteWord lang={lang} value={v} /> : na);
  const facts: [string, ReactNode][] = [
    [t('d.year'), car.year ?? na],
    [t('d.km'), car.km !== null ? f.km(car.km) : na],
    [t('d.specs'), t(`specs.${car.specs}`)],
  ];
  // What the site often leaves empty is shown only when it says it.
  const optional: [string, string | null][] = [
    [t('d.body'), d.body],
    [t('d.gearbox'), d.gearbox],
    [t('d.fuel'), d.fuel],
    [t('d.paint'), d.color],
    [t('d.doors'), d.doors],
    [t('d.seatsL'), d.seats],
    [t('d.origin'), d.origin],
  ];
  for (const [k, v] of optional) if (v) facts.push([k, word(v)]);
  // Al Wataneya says whether the vehicle served a government fleet; it gives no keys.
  if (car.tender?.government) facts.push([t('t.govLbl'), t('t.govYes')]);
  if (car.house !== 'aw' || car.keys) facts.push([t('d.keys'), word(car.keys)]);
  facts.push([
    t('d.location'),
    car.yard ? (
      <>
        <bdi>{car.yard}</bdi>
        {car.city && <> · {t(`city.${car.city}`)}</>}
      </>
    ) : (
      na
    ),
  ]);
  const lists: [string, string[]][] = [
    [t('d.declaredDamage'), car.declared?.damage ?? []],
    [t('d.declaredState'), car.declared?.state ?? []],
    [t('d.notes'), car.notes],
    [t('d.defects'), car.defects],
    [t('d.features'), d.features],
    [t('d.conditions'), car.conditions],
  ];

  return (
    <>
      <dl className="facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="lbl">{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {lists.some(([, xs]) => xs.length > 0) && (
        <div className="flists">
          {lists.map(
            ([k, xs]) =>
              xs.length > 0 && (
                <div key={k} className="flist">
                  <h3 className="lbl">{k}</h3>
                  <ul>
                    {xs.map((x) => (
                      <li key={x}>
                        <SiteWord lang={lang} value={x} />
                      </li>
                    ))}
                  </ul>
                </div>
              ),
          )}
        </div>
      )}
      <div className="report">
        <h3 className="lbl">{t('d.report')}</h3>
        {d.report ? (
          <p>
            <Out className="link" href={d.report}>
              {t('d.reportOpen')}
            </Out>
          </p>
        ) : (
          <p>{t(car.house === 'aw' ? 't.reportNone' : declares(car) ? 'd.reportNoneMh' : 'd.reportNone', { house })}</p>
        )}
        <p className="muted">
          {car.detailed
            ? t(car.house === 'aw' ? 't.reportSrc' : declares(car) ? 'd.reportSrcMh' : 'd.reportSrc', { house })
            : t(car.house === 'aw' ? 't.notRead' : byPages(car.house) ? 'aq.card' : byListAlone(car) ? 'mh.listed' : 'd.notRead', { house })}
        </p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- how we got these numbers

const FIRST_ROWS = 5;
/** Rows of the comparables left to see in a locked analysis. */
const LOCKED_ROWS = 3;

export function useMore(total: number, first = FIRST_ROWS) {
  const [all, setAll] = useState(false);
  return { all, rows: all ? total : Math.min(total, first), toggle: () => setAll(!all), extra: total - first };
}

export function MoreButton({ more, controls }: { more: ReturnType<typeof useMore>; controls: string }) {
  const { t } = useApp();
  if (more.extra <= 0) return null;
  return (
    <button type="button" className="btn btn--text btn--sm more" aria-expanded={more.all} aria-controls={controls} onClick={more.toggle}>
      {more.all ? t('b.less') : t('b.more', { n: more.extra })}
      <Icon name="down" size={16} className={cx(more.all && 'up')} />
    </button>
  );
}

/** The range of a car's resale value, hidden in a locked analysis. */
const rangeOf = (d: CarDetails, f: Fmt) => ({ low: <Hide>{f.aed(d.low ?? 0)}</Hide>, high: <Hide>{f.aed(d.high ?? 0)}</Hide> });

/** The average price a value rests on: for which years and mileage it stands, and what it gives for this car; then the one
 *  identical car for sale, if there is one, that counts as much as it does (for a forecast, see ForecastHow). */
function AverageHow({ car, d, average: a }: { car: Valued; d: CarDetails; average: AverageUsed }) {
  const { t, f } = useApp();
  const km = car.forecast?.km ?? car.km ?? a.km;
  const own = a.years.length === 1 && a.years[0] === car.year;
  const years = a.years.length === 2 ? t('av.and', { a: a.years[0], b: a.years[1] }) : String(a.years[0]);
  // An average is no price to the dirham.
  const about = (n: number | null) => f.aed(Math.round((n ?? 0) / 100) * 100);
  return (
    <>
      <p className="blk__how">
        <Tpl
          text={t(own ? 'av.how' : 'av.howNear', {
            name: car.name,
            year: car.year ?? '',
            years,
            km: f.km(a.km),
            to: f.km(km),
            price: '{price}',
            aed: '{aed}',
          })}
          parts={{ price: <Hide>{about(a.price)}</Hide>, aed: <Hide>{about(a.adjusted)}</Hide> }}
        />
      </p>
      {!car.forecast && (
        <p className="blk__how">
          <Tpl
            text={t('av.count', { n: car.compsTotal, low: '{low}', high: '{high}' })}
            parts={rangeOf(d, f)}
          />
        </p>
      )}
    </>
  );
}

/** How a forecast is worked out: the average price it counts, if it does, then the closest cars, brought to the year and
 *  mileage of this one, and what is taken off to be safe. */
function ForecastHow({ car, d, forecast: fc }: { car: Valued; d: CarDetails; forecast: ForecastUsed }) {
  const { t, f } = useApp();
  const n = car.compsTotal;
  const what = t(fc.lower ? 'fc.howLower' : car.average ? (n ? 'fc.howBoth' : 'fc.howAvg') : n > 1 ? 'fc.howCars' : 'fc.howOne', {
    n,
    year: car.year ?? '',
    km: f.km(fc.km ?? car.km ?? 0),
  });
  return (
    <>
      {car.average && <AverageHow car={car} d={d} average={car.average} />}
      <p className="blk__how">
        <Tpl
          text={t('fc.how', { what, pct: f.share(fc.cut), low: '{low}', high: '{high}' })}
          parts={rangeOf(d, f)}
        />
        {fc.old ? ` ${t('fc.howOld', { n: fc.old })}` : ''}
      </p>
    </>
  );
}

/**
 * The detail of the calculation, folded: the resale value and the identical cars it comes from, the repairs, the fees, the
 * sum, and the deposit. Grouped as the verdict groups them: the price, the fees, the repairs.
 */
export function Breakdown({ car, math = true }: { car: Valued; math?: boolean }) {
  const { t } = useApp();
  return (
    <Fold id="calc" title={t('b.title')}>
      <WithDetails car={car}>{(d) => <Calculation car={car} d={d} math={math} />}</WithDetails>
    </Fold>
  );
}

function Calculation({ car, d, math }: { car: Valued; d: CarDetails; math: boolean }) {
  const { t, f } = useApp();
  const locked = useLocked();
  // At an opening bid, the costs and the profit are worked out at the max bid: the price that keeps the target margin.
  // With no price yet, the same: `car` is already at that bid (atMaxBid).
  const noBid = car.atMax === true;
  const early = !noBid && isEarly(car);
  const atMax = early || noBid;
  const price = early ? car.maxBid : car.bid;
  const o = outlayAt(basisOf(car), price);
  const fees = o.sale + o.road;
  const profit = car.resale - o.total;
  const margin = profit / Math.max(1, o.total);
  const sites = sitesOf(d.comps, t, f);
  return (
    <>
      <div className="blk">
        <div className="blk__head">
          <h3 className="lbl">{t('b.resale')}</h3>
          <b className="blk__v num">
            <Hide>{f.aed(car.resale)}</Hide>
          </b>
        </div>
        {car.forecast ? (
          <ForecastHow car={car} d={d} forecast={car.forecast} />
        ) : car.average ? (
          <AverageHow car={car} d={d} average={car.average} />
        ) : (
          <p className="blk__how">
            <Tpl
              text={t('b.resaleHow', { n: car.compsTotal, ...sameAs(car, t, f), sites, low: '{low}', high: '{high}' })}
              parts={rangeOf(d, f)}
            />
          </p>
        )}
        {car.valueNotes.length > 0 && (
          <ul className="vnotes">
            {car.valueNotes.map((n) => (
              <li key={n}>
                {n === 'no_km'
                  ? car.forecast && fcKm(car.forecast, kmWhyOf(car), houseName(car.house, t), t, f)
                  : n === 'imported' && car.specs === 'NA'
                    ? t('vn.asImport')
                    : // The house declares a flood or an engine that does not start: no inspection saw it.
                      t(declares(car) && (n === 'flood' || n === 'no_start') ? `vn.${n}.mh` : `vn.${n}`, { house: houseShort(car.house, t) })}
              </li>
            ))}
          </ul>
        )}
        {car.compsTotal > 0 && <CompsTable car={car} comps={d.comps} />}
        <p className="blk__src muted">
          {car.average ? (
            <Tpl
              text={t('av.src', { ...CREDIT_KEYS, n: car.average.cars, date: f.long(Date.parse(car.average.day)) })}
              parts={AVERAGE_CREDIT}
            />
          ) : (
            t('b.compsSrc', { sites })
          )}
          {importedAmong(car, d.comps) && ` ${t('b.compImpHow')}`}
        </p>
      </div>

      <RepairsBlock car={car} d={d} />

      <div className="blk2">
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('b.costs')}</h3>
            <b className="blk__v num">
              <Hide>{f.aed(fees)}</Hide>
            </b>
          </div>
          <p className="blk__how">
            {noBid && car.hall && price <= 0 ? (
              t('b.costsNoPrice')
            ) : atMax ? (
              <Tpl text={t(noBid ? 't.costsAtMax' : 'b.costsAtMax')} parts={{ aed: <Hide>{f.aed(price)}</Hide> }} />
            ) : (
              t(costsAtKey(car), { aed: f.aed(price) })
            )}
          </p>
          <CostsList car={car} price={price} />
        </div>

        <div className="blk">
          {math && (
            <>
              <div className="blk__head">
                <h3 className="lbl">{t('b.math')}</h3>
              </div>
              <dl className="math num">
                <div>
                  <dt>{t('m.resale')}</dt>
                  <dd>
                    <Hide>{f.aed(car.resale)}</Hide>
                  </dd>
                </div>
                <div>
                  <dt>− {t(car.fixed ? (atMax ? 'pl.max' : 'pl.fixed') : atMax ? 'm.maxBid' : car.hall ? priceKey(car) : isOpen(car, Date.now()) ? 'm.bid' : 't.last')}</dt>
                  <dd>{atMax ? <Hide>{f.aed(-price)}</Hide> : f.aed(-price)}</dd>
                </div>
                <div>
                  <dt>− {t('m.costs')}</dt>
                  <dd>
                    <Hide>{f.aed(-fees)}</Hide>
                  </dd>
                </div>
                {o.repairs !== null && (
                  <div>
                    <dt>− {t('fee.repairs')}</dt>
                    <dd>
                      <Hide>{f.aed(-o.repairs)}</Hide>
                    </dd>
                  </div>
                )}
                <div className={cx('math__res', locked ? 'is-locked' : profit < 0 && 'is-neg')}>
                  <dt>= {t(atMax ? 'm.profitMax' : 'm.profit')}</dt>
                  <dd>
                    <Hide>{f.aed(profit, true)}</Hide>
                    <small>
                      <Hide>{f.pct(margin)}</Hide>
                    </small>
                  </dd>
                </div>
              </dl>
            </>
          )}
          <p className="blk__how">
            <Tpl text={t('m.rule')} parts={{ aed: <Hide>{f.aed(car.maxBid)}</Hide> }} />
          </p>
          <Deposit car={car} />
        </div>
      </div>
      <a className="link fold__link" href={METHOD_HREF}>
        {t('me.carLink')}
        <Icon name="right" size={14} />
      </a>
    </>
  );
}

/**
 * For a car without a resale value, folded: its repairs, the fees on top of its price, and the deposit. When its max bid
 * comes from other auctions, how it is worked out first, and the fees at the price its total cost is counted at.
 */
export function Costs({ car }: { car: Car }) {
  const { t } = useApp();
  return (
    <Fold id="calc" title={t('b.costs')}>
      <WithDetails car={car}>{(d) => <CostsOnly car={car} d={d} />}</WithDetails>
    </Fold>
  );
}

function CostsOnly({ car, d }: { car: Car; d: CarDetails }) {
  const { t, f } = useApp();
  const { price, paid } = priceOfCost(car);
  const fees = costLines(basisOf(car), price).reduce((sum, x) => sum + (x.key === 'repairs' ? 0 : x.amount), 0);
  return (
    <>
      {isUsual(car) && (
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('v.maxBid')}</h3>
            <b className="blk__v num">
              <Hide>{f.aed(car.usual.maxBid)}</Hide>
            </b>
          </div>
          <p className="blk__how">
            {car.usual.near ? t('us.howNear', { n: car.usual.count }) : t('us.how', { n: car.usual.count, ...sameAs(car, t, f) })}
          </p>
        </div>
      )}
      <RepairsBlock car={car} d={d} />
      <div className="blk2">
        <div className="blk">
          <div className="blk__head">
            <h3 className="lbl">{t('tc.fees')}</h3>
            <b className="blk__v num">
              <Hide>{f.aed(fees)}</Hide>
            </b>
          </div>
          <p className="blk__how">
            {paid ? (
              <Tpl text={t('b.costsAtMax')} parts={{ aed: <Hide>{f.aed(price)}</Hide> }} />
            ) : car.hall && !car.bid ? (
              t('b.costsNoPrice')
            ) : (
              t(costsAtKey(car), { aed: f.aed(price) })
            )}
          </p>
          <CostsList car={car} price={price} />
        </div>
        <div className="blk">
          <Deposit car={car} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- repairs

const qtyOf = ([lo, hi]: [number, number]) => (hi <= 1 ? '' : lo === hi ? `×${hi}` : `×${lo}–${hi}`);
/** The worst case each repair to check stands for; the others depend on the cause. */
const WORST: ReadonlySet<string> = new Set(['engine', 'gearbox', 'ac', 'cooling', 'head_gasket', 'brakes']);

/** The inspector's words, in English as the report writes them, after the item they are about. */
function Said({ code, item, words }: { code?: string; item: string; words: string }) {
  const { t, lang } = useApp();
  if (!words) return null;
  // What the house declares (Marhaba), or what its cars usually have when a list does not say: our label in the reader's
  // language, the house's words translated when known.
  if (code === 'damage' || code === 'state' || code === 'usual')
    return (
      <span className="said">
        <b>{t(`rp.said.${code}`)}</b> <SiteWord lang={lang} value={words} />
      </span>
    );
  return (
    <span className="said" lang="en" dir="ltr">
      {item && <b>{item}</b>} {words}
    </span>
  );
}

function SaidAll({ said }: { said: { code: string; item: string; words: string }[] }) {
  return (
    <>
      {said.map((x, i) => (
        <Said key={`${x.code}-${i}`} code={x.code} item={x.item} words={x.words} />
      ))}
    </>
  );
}

/** Repairs in a table, one by one: what the report says of each, its range, and what is counted for it. A point to check has
 *  no price of its own, only how dear it may be. `caption` names the table for a screen reader; `last` heads the prices. */
function RepairRows({ lines, caption, last }: { lines: RepairLine[]; caption: string; last?: string }) {
  const { t, f } = useApp();
  return (
    <table className="tbl tbl--rep">
      <caption className="sr">{caption}</caption>
      {last && (
        <thead>
          <tr>
            <th scope="col">{t('rp.th.repair')}</th>
            <th scope="col">{t('rp.th.report')}</th>
            <th scope="col" className="ta-e">
              {t('rp.th.range')}
            </th>
            <th scope="col" className="ta-e">
              {last}
            </th>
          </tr>
        </thead>
      )}
      <tbody>
        {lines.map((l) => {
          const fix = l.kind === 'fix';
          return (
            <tr key={`${l.op}-${l.kind}`}>
              <td className="r-name">
                <b>{t(`rp.op.${l.op}`)}</b> {fix && qtyOf(l.qty) && <span className="num muted">{qtyOf(l.qty)}</span>}
                {!fix && <small>{WORST.has(l.op) ? t(`rp.worst.${l.op as 'engine'}`) : t('rp.byCause')}</small>}
              </td>
              <td className="r-said">{l.op === 'diagnosis' ? <span className="muted">{t('rp.diagWhy')}</span> : <SaidAll said={l.said} />}</td>
              <td className="r-range num ta-e" data-label={t('rp.th.range')}>
                {fix ? (
                  <>
                    <Hide>{f.aed(l.low)}</Hide> – <Hide>{f.aed(l.high)}</Hide>
                  </>
                ) : l.high > 0 ? (
                  <Tpl text={t('rp.upTo', { aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(l.high)}</Hide> }} />
                ) : (
                  t('rp.byCause')
                )}
              </td>
              <td className={cx('r-cost num ta-e', !fix && 'muted')}>{fix ? <Hide>{f.aed(l.cost)}</Hide> : '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * What the car needs repaired, in two groups. First what it takes to pass the vehicle test, which its costs count: each repair
 * of its inspection report with the inspector's words and its price for its class, then what is to check. Then the others,
 * told and not counted; and the remarks that call for no repair. Without a report: the typical repairs of inspected cars like
 * it. Of a car sold as a total loss: half of its value, or what its declared damage takes when it is more (collector's
 * repairs.ts totalLoss), and that damage.
 */
function RepairsBlock({ car, d }: { car: Car; d: CarDetails }) {
  const { t, f, lang } = useApp();
  const house = houseShort(car.house, t);
  const r = d.repairs;
  // Of a car sold as a total loss, every repair its declared damage takes counts, in one list.
  const { test, others } = r?.totalled ? { test: r.lines, others: [] } : repairGroups(r?.lines ?? []);
  const fixes = test.filter((l) => l.kind === 'fix');
  const toCheck = test.filter((l) => l.kind === 'check');
  const about = isRough(r) ? '≈ ' : '';
  let how: ReactNode;
  if (!r) how = t('rp.unknown');
  else if (r.totalled) how = t(r.totalled === 'half' ? 'rp.half' : 'rp.least', { house });
  else if (r.basis === 'damage') {
    const n = fixes.filter((l) => l.op !== 'diagnosis').length;
    how = heavyOf(car).length ? (
      t('rp.damageHeavy', { words: heavyWords(car, lang), house })
    ) : !test.length ? (
      t(others.length ? 'rp.damageTest0' : 'rp.damageNone', { house })
    ) : (
      <Tpl
        text={t(n === 1 ? 'rp.damageOne' : 'rp.damage', { n, house, low: '{low}', high: '{high}' })}
        parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
      />
    );
  } else if (r.basis === 'typical')
    how = <Tpl text={t('rp.typical', { n: r.of ?? 0, low: '{low}', high: '{high}' })} parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }} />;
  else {
    const date = r.inspectedAt ? f.long(Date.parse(r.inspectedAt)) : '—';
    const n = fixes.filter((l) => l.op !== 'diagnosis').length;
    how = !test.length ? (
      t(others.length ? 'rp.howTest0' : 'rp.howNone', { date })
    ) : (
      <Tpl
        text={t(n === 1 ? 'rp.howOne' : 'rp.how', { date, n, low: '{low}', high: '{high}' })}
        parts={{ low: <Hide>{f.aed(r.low)}</Hide>, high: <Hide>{f.aed(r.high)}</Hide> }}
      />
    );
  }
  return (
    <div className="blk rep" id="repairs">
      <div className="blk__head">
        <h3 className="lbl" id="rp-title" tabIndex={-1}>
          {t(r?.other ? 'run.reps' : 'rp.title')}
        </h3>
        <b className="blk__v num">{r ? <Hide>{about + f.aed(r.cost)}</Hide> : '—'}</b>
      </div>
      <p className="blk__how">{how}</p>
      {r && r.risks.some((k) => k !== 'no_engine') && (
        <ul className="vnotes">
          {r.risks
            .filter((k) => k !== 'no_engine')
            .map((k) => (
              <li key={k}>{t(`rp.risk.${k}`)}</li>
            ))}
        </ul>
      )}
      {fixes.length > 0 && (
        <RepairRows lines={fixes} caption={r?.totalled ? t('rp.declared', { house }) : t('rp.test')} last={t(r?.totalled === 'half' ? 'rp.th.price' : 'rp.th.counted')} />
      )}
      {toCheck.length > 0 && (
        <>
          <h4 className="lbl rep__sub">{t('rp.check')}</h4>
          <p className="blk__how">{t('rp.checkD')}</p>
          <RepairRows lines={toCheck} caption={t('rp.check')} />
        </>
      )}
      {r?.other && !heavyOf(car).length && (
        <section className="rep__others" aria-labelledby="rp-others">
          <div className="blk__head">
            <h4 className="lbl" id="rp-others">
              {t('rp.others')}
            </h4>
            <b className="blk__v num">
              <Hide>{about + f.aed(r.other.cost)}</Hide>
            </b>
          </div>
          <p className="blk__how">
            {r.basis === 'typical' && (
              <>
                <Tpl
                  text={t('rp.othersTyp', { low: '{low}', high: '{high}' })}
                  parts={{ low: <Hide>{f.aed(r.other.low)}</Hide>, high: <Hide>{f.aed(r.other.high)}</Hide> }}
                />{' '}
              </>
            )}
            {t('rp.othersD')}
          </p>
          {others.length > 0 && <RepairRows lines={others} caption={t('rp.others')} last={t('rp.th.price')} />}
        </section>
      )}
      {r && r.noted.length > 0 && (
        <details className="rep__noted">
          <summary>{r.noted.length === 1 ? t('rp.notedOne') : t('rp.noted', { n: r.noted.length })}</summary>
          <ul>
            {r.noted.map((n, i) => (
              <li key={`${n.code}-${i}`}>
                <Said code={n.code} item={n.item} words={n.words} /> <small className="muted">· {t(`rp.why.${n.why}`)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="blk__src muted">
        {r && `${t('rp.class', { class: t(`rp.class.${r.class}`) })} `}
        {t('rp.src')}{' '}
        {d.report && (
          <Out className="link" href={d.report}>
            {t('rp.pdf')}
          </Out>
        )}
      </p>
    </div>
  );
}

export function Deposit({ car }: { car: Car }) {
  const { t, f } = useApp();
  const price = depositPrice(car);
  const r = car.depositRule;
  // Al Qaryah: how much its deposit is, its site says; Raynlens knows what is to pay the day the car is won.
  if (car.house === 'aq')
    return (
      <div className="deposit">
        <div className="blk__head">
          <h3 className="lbl">{t('b.payAqT')}</h3>
          <b className="blk__v num">
            <Hide>{f.aed(Math.round(price * AQ_RULES.downShare))}</Hide>
          </b>
        </div>
        <p className="blk__how">
          {t('b.payAq', { house: houseShort(car.house, t), pct: f.share(AQ_RULES.downShare), days: AQ_RULES.payDays, aed: f.aed(car.fees.latePerDay ?? 0) })}
        </p>
        <p className="blk__how">{t('b.depositAq', { house: houseShort(car.house, t) })}</p>
      </div>
    );
  // PLC Auction: its deposit depends on the car, whose page gives it. None is said for a car sold without an auction.
  if (car.fixed) return null;
  if (car.house === 'pl')
    return (
      <div className="deposit">
        <div className="blk__head">
          <h3 className="lbl">{t('b.deposit')}</h3>
        </div>
        <p className="blk__how">{t('pl.deposit')}</p>
        <p className="blk__how">{t('pl.pay', { d: PL_RULES.payDays })}</p>
      </div>
    );
  // Copart: a year's membership and a deposit, the same up to a bid no car here gets near.
  if (car.house === 'cp')
    return (
      <div className="deposit">
        <div className="blk__head">
          <h3 className="lbl">{t('b.deposit')}</h3>
          <b className="blk__v num">{f.aed(CP_RULES.deposit)}</b>
        </div>
        <p className="blk__how">{t('cp.deposit', { max: f.aed(CP_RULES.bidsTo), fee: f.aed(CP_RULES.membership), dep: f.aed(CP_RULES.deposit) })}</p>
        <p className="blk__how">{t('cp.pay', { d: CP_RULES.payDays, late: f.aed(CP_RULES.late) })}</p>
      </div>
    );
  return (
    <div className="deposit">
      <div className="blk__head">
        <h3 className="lbl">{t('b.deposit')}</h3>
        <b className="blk__v num">
          <Hide>{f.aed(depositAt(car, price))}</Hide>
        </b>
      </div>
      {car.house === 'aw' && r.tiers ? (
        <>
          <p className="blk__how">
            <Tpl
              text={t('t.depositHow', {
                tiers: r.tiers
                  .map((x) => (x.upTo === null ? t('t.tierAbove', { dep: f.aed(x.deposit) }) : t('t.tierUpTo', { dep: f.aed(x.deposit), upTo: f.aed(x.upTo) })))
                  .join(' · '),
                aed: '{aed}',
              })}
              parts={{ aed: <Hide>{f.aed(price)}</Hide> }}
            />
          </p>
          <p className="blk__how">{t('t.pay', { late: f.aed(car.fees.latePerDay ?? 0) })}</p>
        </>
      ) : car.house === 'mh' ? (
        <>
          <p className="blk__how">{t('b.depositMh', { aed: f.aed(r.min) })}</p>
          <p className="blk__how">{t('b.payMh')}</p>
        </>
      ) : (
        <p className="blk__how">
          <Tpl
            text={t('b.depositHow', { pct: f.share(r.percent / 100), min: f.aed(r.min), max: f.aed(r.max), aed: '{aed}' })}
            parts={{ aed: <Hide>{f.aed(price)}</Hide> }}
          />
        </p>
      )}
    </div>
  );
}

/** The listings this value comes from, those of identical cars, or for a forecast the closest ones, closest first; each opens
 *  its page. */
function CompsTable({ car, comps }: { car: Valued; comps: Comp[] }) {
  const { t } = useApp();
  const locked = useLocked();
  const more = useMore(comps.length);
  const id = 't-comps';
  return (
    <>
      <table className="tbl tbl--comps" id={id}>
        <caption className="sr">{t(car.forecast ? 'fc.compsCap' : 'b.compsCap')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('th.listing')}</th>
            <th scope="col">{t('th.year')}</th>
            <th scope="col">{t('th.km')}</th>
            <th scope="col" className="ta-e">
              {t('th.price')}
            </th>
            <th scope="col" className="ta-e">
              {t('th.adjusted')}
            </th>
          </tr>
        </thead>
        <tbody>
          {comps.slice(0, locked ? LOCKED_ROWS : more.rows).map((c) => (
            <CompRow key={`${c.source}-${c.id}`} c={c} />
          ))}
        </tbody>
      </table>
      {locked ? (
        <p className="lockline">
          <Icon name="lock" size={16} />
          {t(car.forecast ? 'fc.lockComps' : 'lock.comps', { n: car.compsTotal })}
        </p>
      ) : (
        <MoreButton more={more} controls={id} />
      )}
    </>
  );
}

const COST_LABEL = {
  admin: 'fee.admin',
  agent: 'fee.agent',
  vat: 'fee.vat',
  loading: 'fee.loading',
  possession: 'fee.possession',
  transfer: 'fee.transfer',
  transport: 'fee.transport',
  repairs: 'fee.repairs',
} as const satisfies Record<CostKey, string>;

/** The fees on top of the price: the lot's own fees and VAT, then the estimates. The repairs have their block above. */
export function CostsList({ car, price }: { car: Car; price: number }) {
  const { t, f } = useApp();
  const lines = costLines(basisOf(car), price).filter((x) => x.key !== 'repairs');
  const hint = (k: CostKey) => {
    if (ownFee(car.house, k)) return t(k === 'admin' ? 'fee.cpAdminHint' : 'fee.cpHint');
    return k === 'admin'
      ? t(car.house === 'aw' ? 't.adminHint' : 'fee.adminHint')
      : k === 'agent'
        ? t('fee.agentHint')
        : k === 'vat'
          ? t('fee.vatHint')
          : k === 'transfer'
            ? t('fee.transferHint')
            : k === 'transport'
              ? car.city === null
                ? t('fee.transportNA')
                : car.city === 'dubai'
                  ? t('fee.transportLocal')
                  : t('fee.transportHint', { city: t(`city.${car.city}`) })
              : t('fee.termsHint');
  };
  return (
    <ul className="costs">
      {lines.map((x) => (
        <li key={x.key}>
          <span>
            {t(ownFee(car.house, x.key) ?? COST_LABEL[x.key])}
            <small>{hint(x.key)}</small>
          </span>
          <b className="num">
            <Hide>{f.aed(x.amount)}</Hide>
          </b>
        </li>
      ))}
      {car.conditions.some((x) => /selling house's own fee applies/i.test(x)) && (
        <li>
          <span>
            {t('fee.sellerFee')}
            <small>{t('fee.sellerFeeNA')}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      {inHall(car.house) && (
        <li>
          <span>
            {t('fee.commission')}
            <small>{t('fee.commissionNA', { house: houseShort(car.house, t) })}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      {car.conditions.some((x) => /buyer fee applies/i.test(x)) && (
        <li>
          <span>
            {t('fee.buyerFee')}
            <small>{t('fee.buyerFeeNA')}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      {car.conditions.some((x) => /document fees apply/i.test(x)) && (
        <li>
          <span>
            {t('fee.docFee')}
            <small>{t('fee.docFeeNA', { house: houseShort(car.house, t) })}</small>
          </span>
          <b className="num muted">—</b>
        </li>
      )}
      <li className="costs__total">
        <span>{t('fee.total')}</span>
        <b className="num">
          <Hide>{f.aed(lines.reduce((s, x) => s + x.amount, 0))}</Hide>
        </b>
      </li>
    </ul>
  );
}

/** An identical car no longer for sale: marked sold by its site, or gone from it. */
const goneText = (c: Comp, t: T) => (c.sold ? t('b.compSold') : c.gone ? t('b.compGone') : null);

/** Some of these compared cars were imported, and the auction's was not: their prices are brought up, which is to be said. An
 *  imported auction car says so itself (its value's notes). */
export const importedAmong = (car: Pick<Car, 'valueNotes'>, comps: Comp[]) => !car.valueNotes.includes('imported') && comps.some((c) => c.imported);

/** Where a compared car is for sale, and what to know of its listing: its site and city, whether the car was imported, the
 *  month of an old ad, the day an ad was last seen, whether it left its site. */
export const listingOf = (c: Comp, t: T, f: Fmt): string[] =>
  [
    RESALE_NAMES[c.source],
    c.city,
    c.imported && t('b.compImported'),
    c.posted && f.monthYear(Date.parse(c.posted)),
    c.seen && t('b.compSeen', { day: f.date(c.seen) }),
    goneText(c, t),
  ].filter((x): x is string => !!x);

/** Short facts on one line, that a narrow column cuts between two of them; each keeps its own direction. */
export const InLine = ({ of }: { of: string[] }) =>
  of.map((x, i) => (
    <Fragment key={i}>
      {i > 0 && ' · '}
      <bdi className="fact">{x}</bdi>
    </Fragment>
  ));

export function CompRow({ c }: { c: Comp }) {
  const { t, f } = useApp();
  // The same car under another name says that name first.
  const name = [c.model, c.variant].filter(Boolean).join(' · ') || RESALE_NAMES[c.source];
  return (
    <tr className={cx(c.gone && 'is-gone')}>
      <td className="c-name">
        <Out className="c-link" href={c.url}>
          <b>
            <bdi>{name}</bdi>
          </b>
        </Out>
        <small>
          <InLine of={listingOf(c, t, f)} />
        </small>
      </td>
      <td className="c-year num">{c.year}</td>
      <td className="c-km num">{f.km(c.km)}</td>
      <td className="c-price num ta-e" data-label={t('th.price')}>
        <Hide>{f.aed(c.price)}</Hide>
      </td>
      <td className="c-adj num ta-e" data-label={t('th.adjusted')}>
        <Hide>{f.aed(c.adjusted)}</Hide>
      </td>
    </tr>
  );
}
