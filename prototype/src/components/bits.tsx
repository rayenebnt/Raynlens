import { useRef, type ReactNode } from 'react';
import type { Band, Car, Hall, House, Specs } from '../lib/data';
import { cx, useApp } from '../lib/app';
import { clock, useNow } from '../lib/time';
import { freshBid } from '../lib/live';
import { LANGS, looseAed, type Lang } from '../lib/i18n';
import { BAND_PATH } from '../lib/glyphs';
import { hallOver, isAbout, isNoBid, isRough, isSold, maxBidOf, repairsAlone, resultOf, type Outcome } from '../lib/car';
import { hallNow, isShut, isToStart, pauseNow, placeOf, SOON_CARS, useHalls } from '../lib/halls';
import { bandName, HOUSE_MARK, houseName, inHall, OUTCOME_BAND, pastEndText } from '../lib/house';
import { Hide, Tpl, useLocked } from './lock';

export const LANG_NAME: Record<Lang, string> = { en: 'English', fr: 'Français', ar: 'العربية' };

// ---------------------------------------------------------------- line icons, 1.5 px

const ICONS = {
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4 4" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  bell: (
    <>
      <path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c1.2-3.5 3.8-5 7-5s5.8 1.5 7 5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="1" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  down: <path d="M6 9l6 6 6-6" />,
  arrowUp: <path d="M12 19V5M6.5 10.5L12 5l5.5 5.5" />,
  arrowDown: <path d="M12 5v14M6.5 13.5L12 19l5.5-5.5" />,
  sort: <path d="M8 19V5M4.5 8.5L8 5l3.5 3.5M16 5v14M12.5 15.5L16 19l3.5-3.5" />,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  pause: <path d="M9 5.5v13M15 5.5v13" />,
  play: <path d="M8 5.5v13l10-6.5z" />,
  share: (
    <>
      <path d="M12 4v11M7.5 8.5L12 4l4.5 4.5" />
      <path d="M5 13v6h14v-6" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
  ext: (
    <>
      <path d="M14 5h5v5M19 5l-8 8" />
      <path d="M17 13v6H5V7h6" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  tag: (
    <>
      <path d="M4 4h7l9 9-7 7-9-9z" />
      <circle cx="8.5" cy="8.5" r="1.3" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
      <path d="M12 14.2v2.3" />
    </>
  ),
  home: (
    <>
      <path d="M4 10.5L12 4l8 6.5" />
      <path d="M6 9v11h12V9" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  gauge: (
    <>
      <path d="M4.5 17a8 8 0 1 1 15 0" />
      <path d="M12 13l4-3.5" />
      <circle cx="12" cy="13" r="1.2" />
    </>
  ),
  card: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="1.5" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="1.5" />
      <path d="M11 17.5h2" />
    </>
  ),
  // Bids made online, from a screen; and in person, at a place.
  online: (
    <>
      <rect x="3" y="4.5" width="18" height="12" rx="1" />
      <path d="M12 16.5v4M8.5 20.5h7" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  gavel: (
    <>
      <path d="M13.5 4.5l6 6M11 7l6 6M12.2 5.8l-3.4 3.4M18.2 11.8l-3.4 3.4" />
      <path d="M10.5 12.5L4 19" />
      <path d="M4 21h9" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8.5" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <path d="M15.5 5.8a3 3 0 0 1 0 5.4M17 14a5.5 5.5 0 0 1 3.5 5" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" />
      <path d="M5 19.5h14" />
    </>
  ),
  doc: (
    <>
      <path d="M7 3.5h7l4 4v13H7z" />
      <path d="M14 3.5v4h4M10 12h5M10 15.5h5" />
    </>
  ),
  out: (
    <>
      <path d="M14 4.5H6.5v15H14" />
      <path d="M10.5 12H20M16.5 8.5L20 12l-3.5 3.5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M7 16.5v-5M12 16.5V7M17 16.5v-8" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5.5M12 7.6v.4" />
    </>
  ),
  shield: <path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.1z" />,
  chat: (
    <>
      <path d="M4.5 5.5h15v10.5h-8l-4.5 3.5V16H4.5z" />
      <path d="M8.5 9.5h7M8.5 12.5h4.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="1" />
      <path d="M4 6.5l8 6.2 8-6.2" />
    </>
  ),
  clip: <path d="M15.5 7.5l-6 6a1.8 1.8 0 0 0 2.5 2.5l6.5-6.5a3.5 3.5 0 0 0-5-5L7 11a5.2 5.2 0 0 0 7.4 7.4l5.1-5.1" />,
  /** A browser extension: a puzzle piece. */
  puzzle: <path d="M4.5 7.5h4a2.2 2.2 0 1 1 4 0h4v4a2.2 2.2 0 1 1 0 4v4h-12z" />,
  /** Cars side by side: « Comparer ». */
  compare: (
    <>
      <rect x="3.5" y="5" width="7" height="14" rx="1.5" />
      <rect x="13.5" y="5" width="7" height="14" rx="1.5" />
    </>
  ),
  /** A won deal: a trophy. */
  trophy: (
    <>
      <path d="M8 4.5h8v5a4 4 0 0 1-8 0z" />
      <path d="M8 6.5H5.5a2.5 2.5 0 0 0 2.6 3.4M16 6.5h2.5a2.5 2.5 0 0 1-2.6 3.4" />
      <path d="M12 13.5v3.5M8.5 19.5h7l-.8-2.5H9.3z" />
    </>
  ),
  /** Money kept by not paying too much. */
  saved: (
    <>
      <path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.6-7 9-4.1-1.4-7-4.7-7-9V6.1z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  /** Above the max bid: stop. */
  stop: (
    <>
      <path d="M8.3 3.5h7.4l5.3 5.3v7.4l-5.3 5.3H8.3L3 16.2V8.8z" />
      <path d="M8.5 12h7" />
    </>
  ),
} as const;

export type IconName = keyof typeof ICONS;

/**
 * An icon. Given `filled`, the icon can fill: its fill rises from the bottom when it turns on, like a liquid, and drains
 * when it turns off (styles/motion.css; at once without the effects).
 */
export function Icon({ name, size = 20, filled, className }: { name: IconName; size?: number; filled?: boolean; className?: string }) {
  const fills = filled !== undefined;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cx('ic', (name === 'left' || name === 'right' || name === 'out') && 'flip', filled && 'is-full', className)}
    >
      {fills && (
        <g className="ic__fill" fill="currentColor" stroke="none">
          {ICONS[name]}
        </g>
      )}
      {ICONS[name]}
    </svg>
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

// ---------------------------------------------------------------- verdict shapes: ▲ good, ◆ fair, ▼ risky, – no value

export function BandIcon({ band, size = 8 }: { band: Band; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" className="bandicon">
      <path d={BAND_PATH[band]} fill="currentColor" />
    </svg>
  );
}

/** Before a max bid that is one more or less (lib/car.ts isAbout), in the lists: « max ≈ 12,000 ». */
export const approx = (car: Pick<Car, 'forecast' | 'house' | 'repairs'>) => (isAbout(car) ? '\u2248\u00a0' : '');

/**
 * A car's verdict in a list: its word, and under it the max bid, blurred while the analysis is locked and red once the bid has gone
 * past it; « ≈ » before a forecast. With no price to judge yet, the max bid comes first, by its name, and the missing bid is said under
 * it: a word like « no price yet » in the verdict's place looked like a car without a forecast. A car whose max bid comes from other
 * auctions says that its profit is unknown. A car without a reliable resale value has no max to give: what its repairs cost
 * comes in its place. Once its turn in the hall, its lot or its bids are over, what became of the car comes in place of the verdict,
 * as soon as something tells it (lib/outcome.ts); `end`: when the row knows it by itself. `max`: false for the word alone.
 */
export function VerdictTag({ car, max = true, end = null, className }: { car: Car; max?: boolean; end?: Outcome | null; className?: string }) {
  const { t, f } = useApp();
  const locked = useLocked();
  const amount = maxBidOf(car) ?? 0;
  const over = !locked && amount > 0 && car.bid > amount;
  const is = end ?? resultOf(car, Date.now())?.is;
  const band = is ? OUTCOME_BAND[is] : car.band;
  const aed = <Hide>{approx(car) + f.aed(amount)}</Hide>;
  if (!is && band === 'none' && isNoBid(car)) {
    const why = bandName(car, t);
    return max && amount > 0 ? (
      <span className={cx('vt is-max', className)}>
        <span className="vt__w num">
          <span>
            {t(car.fixed ? 'pl.max' : 'v.maxBid')} <b>{aed}</b>
          </span>
        </span>
        <span className="vt__m is-why">{why}</span>
      </span>
    ) : (
      <span className={cx('vt is-none', className)}>
        <span className="vt__w">{why}</span>
      </span>
    );
  }
  return (
    <span className={cx('vt', `is-${band}`, className)}>
      <span className="vt__w">
        {is ? <OutcomeIcon is={is} /> : <BandIcon band={band} />}
        {is ? t(`oc.${is}`) : bandName(car, t)}
      </span>
      {max && amount > 0 && (
        <span className={cx('vt__m num', over && 'is-over')}>
          <Tpl text={t('vt.max')} parts={{ aed }} />
        </span>
      )}
      {max && <RepairsAlone car={car} className="vt__m is-rep" />}
    </span>
  );
}

/** The sign of what became of a car (lib/outcome.ts): a tick once sold, a clock while its seller has yet to say, a cross when it was
 *  not; never the shapes of a verdict. */
export function OutcomeIcon({ is, size = 13 }: { is: Outcome; size?: number }) {
  return <Icon name={isSold(is) ? 'check' : is === 'waiting' ? 'clock' : 'close'} size={size} className="ocic" />;
}

/** What became of a car, where the large card of a live board has its verdict. */
export function OutcomeChip({ is }: { is: Outcome }) {
  const { t } = useApp();
  return (
    <span className={cx('bchip num', `is-${OUTCOME_BAND[is]}`)}>
      <OutcomeIcon is={is} />
      {t(`oc.${is}`)}
    </span>
  );
}

/** « Réparations 6 000 AED »: of a car without a forecast, in place of its max bid (lib/car.ts repairsAlone); « ≈ » when they are
 *  those usual for a car like it. « Autres réparations » when it only has some it can pass the vehicle test without. */
export function RepairsAlone({ car, className }: { car: Car; className?: string }) {
  const { t, f } = useApp();
  const r = repairsAlone(car);
  if (!r) return null;
  const others = r.cost === 0 && r.other ? r.other : null;
  return (
    <span className={cx('num', className)}>
      <Tpl
        text={t(others !== null ? 'vt.repOthers' : 'vt.rep')}
        parts={{ aed: <Hide>{(isRough(r) ? '\u2248\u00a0' : '') + f.aed(others ?? r.cost)}</Hide> }}
      />
    </span>
  );
}

/**
 * « Voir le détail »: what a page keeps out of sight until asked for, closed at first. `label` in place of the words
 * "See the detail", `hide` in place of "Hide the detail".
 */
export function More({ label, hide, children, className }: { label?: string; hide?: string; children: ReactNode; className?: string }) {
  const { t } = useApp();
  return (
    <details className={cx('more', className)}>
      <summary className="more__btn">
        <span className="more__show">{label ?? t('more.show')}</span>
        <span className="more__hide">{hide ?? t('more.hide')}</span>
        <Icon name="down" size={16} />
      </summary>
      <div className="more__body">{children}</div>
    </details>
  );
}

/** "▲ Good deal" chip of the verdict; `label` in place of the band's name. */
export function BandChip({ band, label }: { band: Band; label?: string }) {
  const { t } = useApp();
  return (
    <span className={cx('bchip num', `is-${band}`)}>
      <BandIcon band={band} />
      {label ?? t(`band.${band}`)}
    </span>
  );
}

/** GCC, US or import; nothing when the site does not say. */
export function SpecsTag({ specs }: { specs: Specs }) {
  const { t } = useApp();
  if (specs === 'NA') return null;
  if (specs === 'GCC') return <span className="spec">{t('specs.GCC')}</span>;
  return <span className="spec spec--imp">{t(`specs.${specs}`)}</span>;
}

export function Countdown({ endsAt, className }: { endsAt: number; className?: string }) {
  const now = useNow();
  const { t } = useApp();
  const left = endsAt - now;
  const hours = Math.floor(left / 3_600_000);
  // Over a day: days and hours, the closing date and time say the rest.
  const text = hours >= 24 ? t('cd.days', { d: Math.floor(hours / 24), h: hours % 24 }) : clock(left);
  if (!text) return <span className={cx('cd cd--closed', className)}>{t('list.closed')}</span>;
  const tone = left < 10 * 60_000 ? 'cd--urgent' : left < 60 * 60_000 ? 'cd--soon' : '';
  return (
    <time className={cx('cd num', tone, className)} dateTime={`PT${Math.floor(left / 1000)}S`}>
      {text}
    </time>
  );
}

/**
 * When a car can be bought: the time left before its lot closes (online); for a car of a live sale, the day and time
 * the sale starts, then where it stands in it when its hall is followed (HallPlace), else that the sale is under way (the
 * cars come up one by one), "past its planned end" while it may run on, then "sale over".
 */
export function CarTime({ car, className }: { car: Pick<Car, 'id' | 'house' | 'hall' | 'endsAt' | 'tender'>; className?: string }) {
  if (car.hall) return <HallPlace car={car} hall={car.hall} className={className} />;
  return car.tender ? <TenderTime endsAt={car.endsAt} className={className} /> : <Countdown endsAt={car.endsAt} className={className} />;
}

/** Al Wataneya: the time left before the bids close, then "closed". */
function TenderTime({ endsAt, className }: { endsAt: number; className?: string }) {
  const now = useNow();
  const { t } = useApp();
  if (now >= endsAt) return <span className={cx('cd cd--closed', className)}>{t('t.closedShort')}</span>;
  return <Countdown endsAt={endsAt} className={className} />;
}

/** A car of a live sale at its place in the hall, when it is followed (lib/halls.ts): selling now, so many cars before it, or
 *  its turn over, or that it had none. Else as its sale (HallTime). */
function HallPlace({ car, hall, className }: { car: Pick<Car, 'id' | 'house' | 'hall'>; hall: Hall; className?: string }) {
  const { t, f } = useApp();
  const now = useNow();
  const halls = useHalls();
  const place = placeOf(car, halls);
  if (!place || now >= hallOver(hall)) return <HallTime house={car.house} hall={hall} className={className} />;
  const on = place.is === 'now' ? hallNow(car, halls) : null;
  if (on && pauseNow(on, now)) return <span className={cx('cd cd--soon', className)}>{t('hb.paused')}</span>;
  if (on && isToStart(on, halls)) return <span className={cx('cd cd--soon', className)}>{t('hb.first')}</span>;
  if (place.is === 'now') return <span className={cx('cd cd--now', className)}>{t('hb.now')}</span>;
  if (place.is === 'next') return <span className={cx('cd num', place.n <= SOON_CARS && 'cd--soon', className)}>{t('hb.in', { n: place.n })}</span>;
  const passed = place.at !== null ? t('hb.at', { time: f.time(place.at) }) : t(hall.withdrawn ? 'hb.off' : 'hb.gone');
  return <span className={cx('cd cd--closed num', className)}>{passed}</span>;
}

/** A sale in the hall: when it starts, that it is under way, or over; or that its house has not opened its room, though its hour has come. */
export function HallTime({ house, hall, className }: { house: House; hall: Hall; className?: string }) {
  const now = useNow();
  const { t, f } = useApp();
  // A car of Al Qaryah read on its card, which gives no date.
  if (hall.undated) return null;
  if (now >= hallOver(hall)) return <span className={cx('cd cd--closed', className)}>{t('h.over')}</span>;
  if (now >= hall.at && isShut(house, hall.id)) return <span className={cx('cd cd--soon', className)}>{t('h.shut')}</span>;
  if (now >= hall.endsAt)
    return (
      <span className={cx('cd cd--soon', className)} title={pastEndText(hall, t, f)}>
        {t(hall.endSaid ? 'h.runsOn' : 'h.mayEnd')}
      </span>
    );
  if (now >= hall.at) return <span className={cx('cd cd--now', className)}>{t('h.now')}</span>;
  const tone = hall.at - now < 60 * 60_000 ? 'cd--soon' : '';
  return (
    <time className={cx('cd num', tone, className)} dateTime={new Date(hall.at).toISOString()}>
      {f.wdTime(hall.at)}
    </time>
  );
}

/** How the car's house sells it: online, or in the hall and online at once (`short`: for a narrow column). */
export function SaleWay({ car, short = false }: { car: Pick<Car, 'house'>; short?: boolean }) {
  const { t } = useApp();
  return <>{t(inHall(car.house) ? (short ? 'h.hallShort' : 'h.hall') : 'h.online')}</>;
}

/**
 * How bids are made, said plainly, with a word and an icon: online, from a phone or a computer (Emirates Auction and
 * Al Wataneya); or in person, in the hall, where Marhaba also takes bids online.
 */
export function WayTags({ hall, className }: { hall: boolean; className?: string }) {
  const { t } = useApp();
  return (
    <span className={cx('ways', className)}>
      {hall && (
        <span className="way way--hall">
          <Icon name="pin" size={14} />
          {t('way.hall')}
        </span>
      )}
      <span className="way way--online">
        <Icon name="online" size={14} />
        {t(hall ? 'way.alsoOnline' : 'way.online')}
      </span>
    </span>
  );
}

/**
 * The house's marker: two neutral letters, the same in every language. Screen readers hear the house's name instead
 * (`said`), or nothing when the name is written beside it.
 */
export function HouseMark({ house, said = true, className }: { house: House; said?: boolean; className?: string }) {
  const { t } = useApp();
  return (
    <>
      <span className={cx('hs', className)} aria-hidden="true" translate="no">
        {HOUSE_MARK[house]}
      </span>
      {said && <span className="sr">{houseName(house, t)}, </span>}
    </>
  );
}

/** A car's current bid. When a live bid moves it, the new amount lights up a moment (lib/live.ts). `loose`: in a narrow
 *  column, the currency may go under the figure. */
export function BidAmount({ car, as: As = 'b', className, loose }: { car: Car; as?: 'b' | 'span'; className?: string; loose?: boolean }) {
  const { f } = useApp();
  // A new element at each new price, so that the light starts again.
  return (
    <As key={car.bid} className={cx(className, freshBid(car.id) && 'fresh')}>
      {loose ? looseAed(f.aed(car.bid)) : f.aed(car.bid)}
    </As>
  );
}

/**
 * The bid on the car on the block of a hall: lit a moment each time it moves, with how much the last one added, as on the
 * board of an online sale (screens/Run.tsx). One per car: give it the car's key.
 */
export function BidNow({ amount }: { amount: number }) {
  const { f } = useApp();
  const seen = useRef<{ amount: number; before: number | null }>({ amount, before: null });
  if (seen.current.amount !== amount) seen.current = { amount, before: seen.current.amount };
  const { before } = seen.current;
  // New elements at each new amount, so that the light starts again.
  return (
    <>
      <b key={amount} className={cx('num', before !== null && 'fresh')}>
        {f.aed(amount)}
      </b>
      {before !== null && amount > before && (
        <span key={`+${amount}`} className="rup num">
          {f.signed(amount - before)}
        </span>
      )}
    </>
  );
}

/** EN · FR · AR: three buttons on a computer, a compact list on a phone (the top bar has no room for three). */
export function LangToggle() {
  const { lang, setLang, t } = useApp();
  return (
    <>
      <div className="lang d-only" role="group" aria-label={t('lang.label')}>
        {LANGS.map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} lang={l} onClick={() => setLang(l)}>
            <span aria-hidden="true">{l.toUpperCase()}</span>
            <span className="sr">{LANG_NAME[l]}</span>
          </button>
        ))}
      </div>
      <label className="langsel m-only">
        <span className="langsel__v" aria-hidden="true">
          {lang.toUpperCase()}
        </span>
        <Icon name="down" size={14} />
        <select value={lang} aria-label={t('lang.label')} onChange={(e) => setLang(e.target.value as Lang)}>
          {LANGS.map((l) => (
            <option key={l} value={l} lang={l}>
              {LANG_NAME[l]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Label in small capitals. */
export function Lbl({ children, as: As = 'span', id }: { children: ReactNode; as?: 'span' | 'h2' | 'h3' | 'dt' | 'p'; id?: string }) {
  return (
    <As className="lbl" id={id}>
      {children}
    </As>
  );
}
