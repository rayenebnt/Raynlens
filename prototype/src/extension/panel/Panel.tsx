/// <reference types="chrome" />
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppProvider, BOUGHT_HREF, COMPARE_HREF, cx, emailOf, isPro, saleDayHref, SAMPLE_LOT, useApp } from '../../lib/app';
import { ACCOUNTS_ON } from '../../lib/account';
import { EXTENSION_SERVER, raynlensAt } from '../../lib/snapshot';
import { fitsCriteria, hasCriteria, missedOf } from '../../lib/criteria';
import { ALL_CARS, atMaxBid, byEarly, CAR_BY_ID, carAt, DATA_AT, figuresOut, hasAnalysis, isEarly, isNoBid, isOpen, isUsual, isValued, maxBidOf, mostOf, onSite, SOURCES, VALUED, type Band, type Car } from '../../lib/data';
import { keptLang } from '../../lib/lang';
import { isLate } from '../../lib/late';
import { useEvery, useNow } from '../../lib/time';
import { startLive, useLive } from '../../lib/live';
import { useHalls } from '../../lib/halls';
import { startMotion } from '../../lib/motion';
import { Countdown, Icon, LangToggle, VerdictTag } from '../../components/bits';
import { Logo, Mark } from '../../components/Logo';
import { Locked, LockSr, useLocked } from '../../components/lock';
import { DemoBar, Dialogs } from '../../components/account';
import { ToastView } from '../../components/chrome';
import { CarMeta, priceLabel } from '../../screens/list/model';
import { AlertButton, Breakdown, Costs, Details, LiveBox, NoValue, NoBidVerdict, UsualVerdict, Verdict, WatchOuts, WhenWon } from '../../screens/car/parts';
import { hasSum, Sum } from '../../screens/car/sum';
import { UnlockAs } from '../../screens/car/Unlock';
import { MineAlert } from '../../screens/list/Mine';
import { BuyBox, wonDialog } from '../../screens/Bought';
import { byPages, houseName, inTurn, listOnly, lotText } from '../../lib/house';
import { dayIdOf, saleOn } from '../../lib/sales';
import type { House } from '../../lib/snapshot';
import { EA_MOTORS, lotUrl } from '../ea';
import { MH_CARS, type MhSite } from '../mh';
import { AW_CARS } from '../aw';
import { AQ_CALENDAR, AQ_CARS, aqPageOf, isAqKey } from '../aq';
import { isPlKey, PL_CARS } from '../pl';
import { calendarOn } from '../calendars';
import { CP_CARS, cpListOf, cpListsOf, isCpJoin, isCpKey } from '../cp';
import { GC_CARS } from '../gc';
import { CP_LISTS_KEY } from '../cp-store';
import { carPageOf } from '../site';
import { writeState } from '../state';
import { askOf, ASK_KEY, type CalendarPage } from '../messages';
import { PageCars, useCarBy, usePageCars } from './pageCars';
import { usePage, type Here } from './usePage';
import { FollowSale, LiveAlone, roomViews, SaleEntry, SaleView, useFollowed, type Sees } from './SaleView';
import { BackLink, BoughtView, BuysButton } from './Bought';
import { CompareButton, CompareView } from '../../screens/Compare';
import { RunBoard } from '../../screens/Run';
import { Reminder } from './Reminder';
import { Passing } from './Passing';
import { AdsView, AdsWay } from './AdsView';
import { Developer } from './Developer';
import { useDev, useKept } from './kept';
import { GatherLine } from './Gather';

// The side panel beside the auction houses' sites: on a car's page, the full analysis at the price the page
// shows now; on a list, its cars by verdict; elsewhere on the site, the best deals of that house; on another site, the way to
// them all. While an Emirates Auction sale is under way, the site's board of the closes leads the lists (screens/Run). The lists
// open with the reader's criteria (« Mes critères »), as the site's do; a car's page says whether it meets them. Beside a live sale,
// what sells there now (SaleView.tsx). « Mes achats »,
// from its head or from a lot's box: the cars won, each with its next deadline. At its foot, the reminder of the sales in the
// hall, the alert of the cars followed about to come up there, and « Développeur » (Developer.tsx): what feeds the site, for its
// team alone. With it open, the panel says on dubizzle and YallaMotor what their ads bring, and on the other pages that they are
// being gathered.

/**
 * What the panel shows: the page beside it; « Mes achats »; the cars side by side (« Comparer »); or, from one of these
 * two, one car (a car won's page may be gone).
 */
type Mode = { kind: 'page' } | { kind: 'bought' } | { kind: 'compare' } | { kind: 'car'; id: string; from: 'bought' | 'compare' };
const PAGE: Mode = { kind: 'page' };
const BOUGHT: Mode = { kind: 'bought' };
const COMPARE: Mode = { kind: 'compare' };
/** A box's ask older than this (the panel did not open then) is let go. */
const ASK_MS = 2 * 60_000;

export function PanelApp() {
  // With a Raynlens server, the panel's lots follow the sale as the site's do (lib/live.ts).
  useEffect(() => startLive(), []);
  useEffect(() => startMotion(), []);
  return (
    <AppProvider lang={keptLang()}>
      <PageCars.Provider value={usePageCars()}>
        <Panel />
      </PageCars.Provider>
    </AppProvider>
  );
}

function Panel() {
  const { t, f, lang, account, fx, criteria, buys, open } = useApp();
  const { state } = useLive();
  const sees = useSees();
  const here = usePage();
  const hereRef = useRef(here);
  hereRef.current = here;
  const [mode, setMode] = useState<Mode>(PAGE);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const visitorRef = useRef(account.plan === 'visitor');
  visitorRef.current = account.plan === 'visitor';
  // Changed by the reader: the panel shows its top, and the title takes the focus.
  const moved = useRef(false);
  const show = (m: Mode) => {
    moved.current = true;
    setMode(m);
  };
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    window.scrollTo({ top: 0 });
    document.getElementById('page-title')?.focus();
  }, [mode]);
  // The reader goes on to another page: the panel follows it again.
  const url = here.page?.url ?? null;
  const lastUrl = useRef<string | null>(null);
  useEffect(() => {
    if (url === null) return;
    if (lastUrl.current !== null && lastUrl.current !== url) setMode(PAGE);
    lastUrl.current = url;
  }, [url]);
  // A live sale followed from any page: it stays in the panel until it is closed, another room is open beside it, or the sale
  // is over.
  const [followed, follow] = useFollowed();
  // A house's live room open beside the panel: its sale is followed on its own, in place of another one (two houses can sell at
  // the same time: the panel goes with the room in front), unless the reader closed it there.
  const closed = useRef<number | null>(null);
  const halls = useHalls();
  // Not when its sale only starts in a while: it then shows beside its room alone (View).
  const roomSale = here.page?.kind === 'room' && here.house ? (roomViews(here.house, here.page, Date.now(), halls).find((r) => !r.ahead)?.sale ?? null) : null;
  useEffect(() => {
    if (roomSale === null || roomSale === followed || closed.current === roomSale) return;
    closed.current = null;
    follow(roomSale);
  }, [roomSale, followed]); // eslint-disable-line react-hooks/exhaustive-deps
  const unfollow = () => {
    closed.current = followed;
    follow(null);
  };
  // The criteria in force in the panel's lists, or set aside until the reader puts them back; saved anew, in force.
  const mineOn = useState(true);
  const setMineOn = mineOn[1];
  useEffect(() => setMineOn(true), [criteria, setMineOn]);

  // The marks on the auction houses' pages follow the panel's language, plan, effects, criteria and cars won.
  useEffect(() => {
    void writeState({ lang, plan: account.plan, freeCar: account.freeCar, fx, criteria, buys });
  }, [lang, account.plan, account.freeCar, fx, criteria, buys]);

  // A click in a lot's box opened the panel on something (messages.ts): the form of the car won, or « Mes achats ». Taken
  // once, fresh only.
  useEffect(() => {
    let taken = 0;
    const take = (v: unknown) => {
      const ask = askOf(v);
      if (!ask || ask.at === taken || Math.abs(Date.now() - ask.at) > ASK_MS) return;
      taken = ask.at;
      void chrome.storage.session.remove(ASK_KEY).catch(() => {});
      if (ask.kind === 'bought') return show(BOUGHT);
      if (!CAR_BY_ID.has(ask.car)) return;
      setMode(PAGE);
      open(wonDialog(ask.car, visitorRef.current));
    };
    void chrome.storage.session.get(ASK_KEY).then(
      (got) => take(got[ASK_KEY]),
      () => {},
    );
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && ASK_KEY in changes) take(changes[ASK_KEY].newValue);
    };
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The analysis links to the site's pages (#…): « Mes achats » and the comparison show here; another car opens in the
  // tab beside (from « Mes achats » or the comparison, here: a lot's page goes once it closes), the rest on the Raynlens
  // site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href^="#"]');
      if (!link) return;
      e.preventDefault();
      const href = link.getAttribute('href') ?? '#';
      if (href === BOUGHT_HREF) return show(BOUGHT);
      if (href === COMPARE_HREF) return show(COMPARE);
      const key = /^#lot-((?:mh-|aw-|aq-|pl-|cp-|gc-)?\d+)$/.exec(href)?.[1];
      const car = key ? CAR_BY_ID.get(key) : undefined;
      const from = modeRef.current.kind;
      if (car && (from === 'bought' || from === 'compare')) show({ kind: 'car', id: car.id, from });
      else if (car) hereRef.current.go(carPageOf(car, hereRef.current.arabic));
      else if (key && /^\d+$/.test(key)) hereRef.current.go(lotUrl(key, hereRef.current.arabic));
      else hereRef.current.open(raynlensAt(href.length > 1 ? href : ''));
    };
    // A page set by the app itself (the first steps after signing up): the panel stays on the car.
    const onHash = () => {
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('hashchange', onHash);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('hashchange', onHash);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const inBought = mode.kind === 'bought' || (mode.kind === 'car' && mode.from === 'bought');
  const inCompare = mode.kind === 'compare' || (mode.kind === 'car' && mode.from === 'compare');
  // The ads being gathered have their card there, and in the category « Développeur », once open.
  const inAds = mode.kind === 'page' && followed === null && here.page?.kind === 'ads';
  const [devOpen, setDevOpen] = useState(false);
  return (
    <div className="xp">
      <header className="xp-top">
        <Logo size={19} />
        <span className="xp-top__end">
          <CompareHead on={inCompare} onClick={() => show(inCompare ? PAGE : COMPARE)} />
          <BuysButton on={inBought} onClick={() => show(inBought ? PAGE : BOUGHT)} />
          <LangToggle />
        </span>
      </header>
      <DemoBar />
      <main id="main" className="xp-main">
        <LateNote />
        {mode.kind !== 'bought' && mode.kind !== 'compare' && <Access />}
        <UnlockAs.Provider value={lockNote}>
          <LockSr.Provider value="x.lockSr">
            <FollowSale.Provider value={follow}>
              <MineOn.Provider value={mineOn}>
                {mode.kind === 'bought' ? (
                  <BoughtView onBack={() => show(PAGE)} />
                ) : mode.kind === 'compare' ? (
                  <section className="xb" aria-labelledby="page-title">
                    <BackLink onBack={() => show(PAGE)}>{t('xb.back')}</BackLink>
                    <h1 className="xp-h" id="page-title" tabIndex={-1}>
                      {t('cmp.title')}
                    </h1>
                    <CompareView panel sees={sees} />
                  </section>
                ) : mode.kind === 'car' ? (
                  <>
                    <BackLink onBack={() => show(mode.from === 'compare' ? COMPARE : BOUGHT)}>
                      {t(mode.from === 'compare' ? 'cmp.title' : 'by.title')}
                    </BackLink>
                    <LotView here={here} id={mode.id} bid={null} bids={null} />
                  </>
                ) : (
                  <View here={here} followed={followed} onUnfollow={unfollow} />
                )}
              </MineOn.Provider>
            </FollowSale.Provider>
          </LockSr.Provider>
        </UnlockAs.Provider>
      </main>
      {here.team && !inAds && !devOpen && <GatherLine />}
      <Reminder />
      <Passing />
      <footer className="xp-foot">
        <p className="num">{state === 'live' ? t('x.dataLive') : t('x.dataAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })}</p>
        <p>{t(here.page?.kind === 'ads' ? 'ad.legal' : 'x.legal')}</p>
        <Who />
      </footer>
      <Developer here={here} inAds={inAds} open={devOpen} onOpen={setDevOpen} />
      <Dialogs />
      <ToastView />
    </div>
  );
}

/** The server not answering for this long: its last lots no longer follow the sales. */
const SILENT_MS = 20_000;

/** While the Raynlens server does not answer: it does not, and when what the panel shows is from; at once when that is old. */
function LateNote() {
  const { t, f } = useApp();
  const { state, lastBidAt } = useLive();
  const out = state === 'connecting' || state === 'lost';
  const now = useEvery(3_000);
  const [since, setSince] = useState(now);
  useEffect(() => setSince(Date.now()), [out]);
  const at = Math.max(DATA_AT, lastBidAt ?? 0);
  if (!out || now - since < (isLate(at, now) ? 2_000 : SILENT_MS)) return null;
  return (
    <p className="xp-late num" role="status">
      {t('x.late', { date: f.day(at), time: f.time(at) })}
    </p>
  );
}

/** With the real accounts: who is logged in, and the way out (the rest of the account is on the site). */
function Who() {
  const { t, account, logOut } = useApp();
  if (!ACCOUNTS_ON || account.plan === 'visitor') return null;
  return (
    <p className="xp-who">
      <span dir="auto">{t('rx.who', { email: emailOf(account) })}</span>
      <button type="button" className="link" onClick={logOut}>
        {t('acc.logout')}
      </button>
    </p>
  );
}

// ---------------------------------------------------------------- what the plan opens

/** The figures show in the extension with a subscription (Pro or Merchant), and for the example and the free analysis's car.
 *  The passes open the analyses on the site, not here. A car the server sent without its figures stays closed, as on the
 *  site (lib/app.tsx canSee). */
function useSees(): Sees {
  const { account } = useApp();
  const carBy = useCarBy();
  return (id: string) => {
    const car = carBy(id);
    return (isPro(account.plan) || id === SAMPLE_LOT || id === account.freeCar) && !(car && figuresOut(car));
  };
}

/** Without a subscription: the verdicts show; the figures come with Pro and Merchant, through the site. */
function Access() {
  const { t, account, open } = useApp();
  if (isPro(account.plan)) return null;
  const visitor = account.plan === 'visitor';
  return (
    <section className="xp-acc" aria-labelledby="xp-acc-t">
      <span className="xp-acc__ic">
        <Icon name="lock" size={18} />
      </span>
      <div className="xp-acc__body">
        <h2 className="xp-acc__t" id="xp-acc-t">
          {t(visitor ? 'x.connT' : 'x.subT')}
        </h2>
        <p className="xp-acc__d">{t(visitor ? 'x.connD' : account.plan === 'free' ? 'x.subFree' : 'x.subPass')}</p>
        <div className="xp-acc__do">
          {visitor ? (
            <>
              <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'login' })}>
                {t('nav.login')}
              </button>
              <a className="btn btn--line btn--sm" href="#pricing">
                {t('pro.plans')}
              </a>
            </>
          ) : (
            <a className="btn btn--pri btn--sm" href="#pricing">
              {t('x.subBtn')}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/** In a closed analysis, in place of the site's offers: what opens it (the card above says how). */
function LockNote() {
  const { t } = useApp();
  return <p className="advice">{t('x.lockLead')}</p>;
}
const lockNote = () => <LockNote />;

function View({ here, followed, onUnfollow }: { here: Here; followed: number | null; onUnfollow(): void }) {
  const { t } = useApp();
  const sees = useSees();
  const carBy = useCarBy();
  const p = here.page;
  // A house's live room: each sale it shows, the car on its block and the amount bid.
  const halls = useHalls();
  const rooms = p?.kind === 'room' && here.house ? roomViews(here.house, p, Date.now(), halls) : [];
  // A sale's page or its live room, or a sale followed from another page: the sale in its run order, the car selling
  // marked. The room in front goes first, though its sale only starts in a while.
  const sale = rooms.find((r) => !r.ahead)?.sale ?? rooms[0]?.sale;
  if (followed !== null && !(rooms.length && rooms.every((r) => r.ahead))) {
    const block = p?.kind === 'sale' && p.sale === followed ? p.block : null;
    return <SaleView key={followed} sale={followed} block={block} rooms={rooms.filter((r) => r.sale === followed)} asking={!p} sees={sees} onClose={onUnfollow} />;
  }
  if (!p) return <p className="xp-wait">{t('x.wait')}</p>;
  if (p.kind === 'ads') return <AdsView key={p.site} here={here} page={p} />;
  if (p.kind === 'calendar') return <CalendarView here={here} page={p} />;
  if (!here.house) return <OffSite here={here} />;
  // Marhaba's sales in Oman are in rials: their cars are not on Raynlens, nor is their room followed.
  const abroad =
    p.kind === 'room'
      ? !rooms.length && p.rooms.some((r) => r.aed === false)
      : p.kind === 'lot'
        ? p.abroad && !carBy(p.id)
        : p.kind === 'sale' && p.abroad && !ALL_CARS.some((c) => c.hall?.id === p.sale);
  if (abroad)
    return (
      <>
        <HouseNote house={here.house}>{t('mh.oman')}</HouseNote>
        <BestView here={here} />
      </>
    );
  const onIt = here.team && 'site' in p && p.site ? <MhOnSite here={here} site={p.site} /> : null;
  if (p.kind === 'sale')
    return (
      <>
        {onIt}
        <SaleView key={p.sale} sale={p.sale} block={p.block} sees={sees} />
      </>
    );
  if (p.kind === 'room') {
    if (sale !== undefined)
      return (
        <>
          {onIt}
          <SaleView key={sale} sale={sale} rooms={rooms.filter((r) => r.sale === sale)} sees={sees} />
        </>
      );
    // None of its sales Raynlens has: a car is on the block all the same, or none.
    if (here.house === 'cp' && p.rooms.length && !p.translated) return <LiveAlone house={here.house} rooms={p.rooms} sees={sees} />;
    return (
      <>
        <HouseNote house={here.house}>{t(p.translated ? 'x.sTranslated' : p.rooms.length ? 'x.sNone' : 'x.sRoomNone')}</HouseNote>
        {onIt}
        {here.house === 'aq' && <AqWays here={here} />}
      </>
    );
  }
  if (p.kind === 'lot') return <LotView here={here} id={p.id} bid={p.bid} bids={p.bids} />;
  // While an Emirates Auction sale is under way, the lot closing now comes first, as on the site; the house's cars under it.
  const board = here.house === 'ea' && <RunBoard panel={{ sees, go: (c) => here.go(carPageOf(c, here.arabic)) }} />;
  return (
    <>
      {board}
      {p.kind === 'list' && p.lots.length > 0 ? <ListView here={here} lots={p.lots} onSiteNote={onIt} /> : <BestView here={here} onSiteNote={onIt} />}
    </>
  );
}

// ---------------------------------------------------------------- a lot's page

/**
 * Al Wataneya: a bid read on the vehicle's page, even none, is known from now. The page gives no count of its bids: the
 * one collected holds only for the same bid. Copart: it is the best one placed online before the sale, as its page has it now. Gulf Cars
 * Auction: the same, once it is above the starting price, which its page shows until then.
 */
const readOn = (base: Car, c: Car, onPage: number | null | undefined): Car =>
  onPage === null || onPage === undefined
    ? c
    : c.tender
      ? { ...c, bids: onPage === base.bid ? c.bids : 0, tender: { ...c.tender, bidAt: Date.now() } }
      : c.hall && c.hall.bid === null && (c.house === 'cp' || (c.house === 'gc' && onPage > (c.hall.start ?? Infinity)))
        ? { ...c, hall: { ...c.hall, prebid: onPage || null, prebidAt: null } }
        : c;

/** The house of a car whose page is read in the reader's own browser: the server is asked what it is worth (pageCars.ts). */
const askedOf = (id: string): House | null => (isAqKey(id) ? 'aq' : isPlKey(id) ? 'pl' : isCpKey(id) ? 'cp' : null);

function LotView({ here, id, bid, bids }: { here: Here; id: string; bid: number | null; bids: number | null }) {
  const { t } = useApp();
  const sees = useSees();
  const base = useCarBy()(id);
  if (!base) {
    const asked = askedOf(id);
    if (asked) return <PageWait key={id} house={asked} />;
    return (
      <>
        {here.house === 'gc' ? <HouseNote house="gc">{t('gc.unknown')}</HouseNote> : <Unknown />}
        <BestView here={here} />
      </>
    );
  }
  // A car of a live sale (Marhaba, Al Qaryah, Copart, Gulf Cars Auction): its bid in the hall once one was seen; before the sale, the starting price
  // on its page or the online pre-bid.
  const price = base.hall ? (base.hall.bid ?? Math.max(bid ?? base.hall.start ?? 0, base.hall.prebid ?? 0)) : (bid ?? base.bid);
  const car = readOn(base, carAt(base, price, bids ?? base.bids), bid);
  const valued = isValued(car);
  // No price yet: the verdict is the highest bid to make, and the costs are counted at it; « risky » when no bid would leave a margin.
  const atMax = isNoBid(car) ? atMaxBid(car) : null;
  const judged = valued ? car : atMax?.band === 'risky' ? atMax : null;
  const locked = hasAnalysis(car) && !sees(id);
  // The verdict and its three figures, as on the site; then the sum, line by line, from the resale value to the profit,
  // where there is one to make (not without a resale value, nor for a car of a live sale with no price yet).
  const summed = valued && hasSum(car);
  return (
    <>
      {car.hall && inTurn(car.house) && <SaleEntry house={car.house} car={car} />}
      <Locked on={locked}>
        <article className={cx('car xp-car', locked && 'car--locked')} aria-labelledby="page-title">
          <header className="ctitle">
            <h1 id="page-title" tabIndex={-1}>
              {car.name}
            </h1>
            <p className="ctitle__meta num">
              <CarMeta car={car} />
              <span aria-hidden="true">·</span>
              <span>{lotText(car, t)}</span>
            </p>
            <CritFit car={car} />
            {/* PLC Auction bids at another house for this car: Raynlens has it under that house. */}
            {car.same && (
              <button type="button" className="link" onClick={() => here.open(raynlensAt(`#lot-${car.same}`))}>
                {t('pl.sameAs', { house: car.from ?? '' })}
                <Icon name="ext" size={14} />
              </button>
            )}
          </header>
          {car.hall || car.tender || car.fixed ? (
            <LiveBox car={car} />
          ) : (
            <>
              <LiveNow car={car} live={bid !== null} />
              <WhenWon car={car} />
            </>
          )}
          <BuyBox car={car} />
          {judged ? <Verdict car={judged} sum={summed} /> : atMax ? <NoBidVerdict car={atMax} /> : isUsual(car) ? <UsualVerdict car={car} /> : <NoValue car={car} />}
          {summed && <Sum car={car} />}
          {/* A car of Al Qaryah or Copart whose sale is not known, one of PLC Auction that the site leaves out, or one the team never
              read (pageCars.ts) is not among the cars of the site: nothing to be told of it later, nor to compare. */}
          {onSite(car) && <Acts car={car} />}
          <AdsWay here={here} car={car} />
          <WatchOuts car={car} />
          {valued ? <Breakdown car={car} math={!summed} /> : atMax ? <Breakdown car={atMax} /> : <Costs car={car} />}
          <Details car={car} />
        </article>
      </Locked>
    </>
  );
}

/** The bid as the page shows it now, and the time left; once closed, the last one. */
function LiveNow({ car, live }: { car: Car; live: boolean }) {
  const { t, f } = useApp();
  const { state } = useLive();
  const over = !isOpen(car, useNow());
  return (
    <dl className="livebox">
      <div>
        <dt className="lbl">{t(over ? 't.last' : 'car.currentBid')}</dt>
        <dd>
          <b className="num">{f.aed(car.bid)}</b>
          {!over && (
            <small className="num">
              {live ? (
                <span className="xp-live">
                  <i className="xp-dot" aria-hidden="true" />
                  {t('x.livePage')}
                </span>
              ) : state === 'live' ? (
                t('car.seenLive')
              ) : (
                t('car.seenAt', { date: f.day(DATA_AT), time: f.time(DATA_AT) })
              )}
            </small>
          )}
          <small className="num">{over ? t('list.bids', { n: car.bids }) : t('car.bidSteps', { n: car.bids, aed: f.aed(car.step) })}</small>
        </dd>
      </div>
      <div>
        <dt className="lbl">{t(over ? 't.overLbl' : 'car.endsIn')}</dt>
        <dd>
          {over ? <span className="cd cd--closed livebox__cd">{t('t.over')}</span> : <Countdown endsAt={car.endsAt} className="livebox__cd" />}
          <small className="num">{t(over ? 't.closedOn' : 'car.endsAt', { day: f.day(car.endsAt), time: f.time(car.endsAt) })}</small>
        </dd>
      </div>
    </dl>
  );
}

/** The bid alert of this car, for an open analysis, until its sale is over (Pro sets it; other plans see it comes with Pro);
 *  then « Comparer ». */
function Acts({ car }: { car: Car }) {
  const locked = useLocked();
  const now = useEvery(15_000);
  const max = locked || !isOpen(car, now) ? null : maxBidOf(car);
  return (
    <div className="xp-acts">
      {max !== null && <AlertButton car={car} max={max} />}
      <CompareButton car={car} />
    </div>
  );
}

/** In the head, once a car is in the comparison: the way to it, with how many cars it holds. */
function CompareHead({ on, onClick }: { on: boolean; onClick(): void }) {
  const { t, compare } = useApp();
  if (!compare.length) return null;
  return (
    <button
      type="button"
      className={cx('xp-buys xp-cmp', on && 'is-on')}
      aria-pressed={on}
      aria-label={t('cmp.see', { n: compare.length })}
      onClick={onClick}
    >
      <Icon name="compare" size={16} />
      <span className="num" aria-hidden="true">
        {compare.length}
      </span>
    </button>
  );
}

function Unknown() {
  const { t, f } = useApp();
  const { state } = useLive();
  return (
    <section className="xp-note">
      <h1 className="xp-h">{t('x.unknownTitle')}</h1>
      <p>{state === 'file' ? t('x.unknown', { date: f.day(DATA_AT), time: f.time(DATA_AT) }) : t('x.unknownLive')}</p>
    </section>
  );
}

/** On Al Qaryah, PLC Auction and Copart: the server is estimating the cars of the page; past a few seconds, there is no estimate
 *  to show. */
function PageWait({ house }: { house: House }) {
  const { t } = useApp();
  const { state } = useLive();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const h = window.setTimeout(() => setLate(true), 5_000);
    return () => window.clearTimeout(h);
  }, []);
  return late ? <HouseNote house={house}>{t(state === 'lost' ? 'x.down' : 'aq.none')}</HouseNote> : <p className="xp-wait">{t('x.wait')}</p>;
}

function HouseNote({ house, children }: { house: House; children: string }) {
  const { t } = useApp();
  return (
    <section className="xp-note">
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {houseName(house, t)}
      </h1>
      <p>{children}</p>
    </section>
  );
}

// ---------------------------------------------------------------- the calendars of Al Qaryah and Copart, and the sale of each car of the first

/** On a calendar: what became of it (content.ts lookCalendar), and the way to its sales on the Raynlens site. */
function CalendarView({ here, page }: { here: Here; page: CalendarPage }) {
  const { t, f } = useApp();
  const house = calendarOn(page.url) ?? 'aq';
  if (page.state === 'reading') return <p className="xp-wait">{t('x.wait')}</p>;
  return (
    <section className="xp-note">
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {t('aq.cal.t')}
      </h1>
      {page.state === 'kept' && page.until ? (
        <>
          <p role="status">{t('aq.cal.kept', { n: page.sales, date: f.day(page.until) })}</p>
          <p>{t(`${house}.cal.cars`, { house: houseName(house, t) })}</p>
          <button type="button" className="btn btn--pri btn--sm" onClick={() => here.open(raynlensAt(`#calendar-${house}`))}>
            {t('aq.cal.see')}
          </button>
        </>
      ) : (
        <p role="status">{t(page.state === 'down' ? 'x.down' : page.state === 'key' ? 'x.outdated' : 'aq.cal.unread')}</p>
      )}
    </section>
  );
}

/** The last sales its calendar announced are this close: the way to the next ones. */
const RUNS_OUT_MS = 3 * 86_400_000;

/** On a page of its site, to the team, whose pages feed the site. A list of its cars does not say when each is sold: the page of one
 *  does, for its whole sale. And once the sales Raynlens knows run out, its calendar gives the next ones. */
function AqWays({ here, cars = [] }: { here: Here; cars?: Car[] }) {
  const { t } = useApp();
  const now = useEvery(60_000);
  const undated = cars.filter((c) => c.hall?.undated);
  const last = Math.max(0, ...(SOURCES.alqaryah?.sales ?? []).map((s) => Date.parse(s.at)));
  if (!here.team) return null;
  return (
    <>
      {undated.length > 0 && (
        <section className="xs-go">
          <p>{t('aq.undated', { n: undated.length })}</p>
          <button type="button" className="btn btn--pri btn--sm" onClick={() => here.openCard(undated[0].id)}>
            {t('aq.undatedGo')}
          </button>
        </section>
      )}
      {EXTENSION_SERVER && last < now + RUNS_OUT_MS && (
        <section className="xs-go">
          <p>{t('aq.cal.next')}</p>
          <button type="button" className="btn btn--line btn--sm" onClick={() => here.go(AQ_CALENDAR)}>
            {t('aq.cal.go')}
          </button>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Copart: the list of a sale, a page at a time

const CP_LISTS_KEYS = [CP_LISTS_KEY];
const readCpLists = (kept: Record<string, unknown>) => cpListsOf(kept[CP_LISTS_KEY]);

/** To the team, whose pages feed the site, beside the list of one of Copart's sales: how many lots it counts, how many of them were read in
 *  this browser, and the sale as the Raynlens site has it. Null on any other page. */
function useCpSale({ page, team }: Here) {
  const lists = useKept(CP_LISTS_KEYS, readCpLists);
  const list = page?.kind === 'list' ? cpListOf(page.url) : null;
  if (!team || page?.kind !== 'list' || !page.total || !list || !lists) return null;
  return { all: page.total, read: Math.min(page.total, lists[list]?.length ?? 0), sale: saleOn('cp', list.slice(0, 10)) };
}

/** How far the reading of that list went, how to read the rest of it, and the way to the sale's cars on the site. */
function CpSale({ here, of: { all, read, sale } }: { here: Here; of: NonNullable<ReturnType<typeof useCpSale>> }) {
  const { t, f } = useApp();
  const whole = read === all;
  return (
    <section className={cx('xs-go', whole && 'is-whole')} aria-labelledby="cp-read-t">
      <h2 className="xs-go__t" id="cp-read-t" aria-live="polite">
        {whole && <Icon name="check" size={16} />}
        {whole ? t('cp.whole', { n: all }) : t('cp.read', { n: f.num(read), all: f.num(all) })}
      </h2>
      <div className="xp-part" aria-hidden="true">
        <i style={{ inlineSize: `${(100 * read) / all}%` }} />
      </div>
      <p>{t(whole ? 'cp.wholeD' : 'cp.readD')}</p>
      {!whole && (
        <button type="button" className="btn btn--pri btn--sm" onClick={here.showFoot}>
          {t('cp.foot')}
        </button>
      )}
      {sale && (
        <button type="button" className={cx('btn btn--sm', whole ? 'btn--pri' : 'btn--line')} onClick={() => here.open(raynlensAt(saleDayHref(sale.id, 'cp')))}>
          {t('cp.see', { n: sale.cars })}
        </button>
      )}
    </section>
  );
}

/** The site reads Marhaba every ten minutes at least: past this long without it, it cannot. */
const MH_DOWN_MS = 45 * 60_000;

/** To the team, beside a page of Marhaba, which the site reads by itself: how many of the page's cars it has, which of them it is about to
 *  read, the way there to the sales the page announces, and when it last read that house. */
function MhOnSite({ here, site: { all, on, fresh, sales, freshSales, reading, readAt } }: { here: Here; site: MhSite }) {
  const { t, f } = useApp();
  const now = useEvery(30_000);
  if (!all && !sales.length && !freshSales) return null;
  const down = readAt !== null && now - readAt > MH_DOWN_MS;
  const calm = !fresh && !freshSales && !down;
  const newSales = freshSales > 0 && t(reading ? 'dv.mhNewSale' : 'dv.mhNewSaleSoon', { n: freshSales });
  return (
    <section className={cx('xs-go', calm && 'is-whole')} aria-labelledby="mh-site-t">
      <h2 className="xs-go__t" id="mh-site-t">
        {calm && <Icon name="check" size={16} />}
        {all ? t('dv.onSite', { n: on, all }) : sales.length ? t('dv.mhSales', { n: sales.length }) : newSales}
      </h2>
      {newSales && (all > 0 || sales.length > 0) && <p>{newSales}</p>}
      {fresh > 0 && <p>{t(reading ? 'dv.mhNew' : 'dv.mhNewSoon', { n: fresh })}</p>}
      {!fresh && all > on && <p>{t('dv.mhRest', { n: all - on })}</p>}
      {sales.slice(0, 3).map((s) => (
        <button key={s.at} type="button" className="btn btn--line btn--sm" onClick={() => here.open(raynlensAt(saleDayHref(dayIdOf(s.at), 'mh')))}>
          {t(s.total > s.cars ? 'dv.mhSaleOf' : 'dv.mhSale', { day: f.day(s.at), time: f.time(s.at), n: s.cars, all: s.total })}
        </button>
      ))}
      {readAt !== null && <p>{down ? t('dv.mhDown', { time: f.time(readAt) }) : t('dv.mhAuto', { n: Math.max(0, Math.round((now - readAt) / 60_000)) })}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- « Mes critères »

/** The criteria in force in the panel's lists (true), or set aside: one switch for every list, kept while the panel is
 *  open. */
const MineOn = createContext<[boolean, (on: boolean) => void]>([true, () => undefined]);

interface Mine {
  /** No account, no criteria saved, criteria in force, or set aside. */
  state: 'visitor' | 'none' | 'on' | 'off';
  set(on: boolean): void;
  /** The car is shown: the criteria are not in force, or it meets them. */
  shows(car: Car): boolean;
}

function useMine(): Mine {
  const { account, criteria } = useApp();
  const [on, set] = useContext(MineOn);
  const state = account.plan === 'visitor' ? 'visitor' : !hasCriteria(criteria) ? 'none' : on ? 'on' : 'off';
  return { state, set, shows: (car) => state !== 'on' || fitsCriteria(car, criteria) };
}

/** Above a list, as on the site's lists (screens/list/Mine.tsx, MineLine): the criteria in force, with the way to every
 *  car and to change them; set aside, the way back; none, the way to choose them. The alert on them for Pro. */
function MineBar({ mine }: { mine: Mine }) {
  const { t, open, account } = useApp();
  if (mine.state === 'visitor') return null;
  const on = mine.state === 'on';
  return (
    <div className={cx('mine xp-mine', on && 'is-on')}>
      <span className="mine__ic" aria-hidden="true">
        <Icon name={on ? 'check' : 'sliders'} size={16} />
      </span>
      <p className="mine__t" aria-live="polite">
        {on ? <b>{t('mine.on')}</b> : mine.state === 'off' ? <b>{t('mine.off')}</b> : t('mine.none')}
      </p>
      <div className="mine__acts">
        {mine.state === 'none' && (
          <button type="button" className="btn btn--line btn--sm" onClick={() => open({ kind: 'mine' })}>
            {t('mine.choose')}
          </button>
        )}
        {on && isPro(account.plan) && <MineAlert />}
        {mine.state === 'off' && (
          <button type="button" className="btn btn--line btn--sm" onClick={() => mine.set(true)}>
            {t('mine.apply')}
          </button>
        )}
        {mine.state !== 'none' && (
          <button type="button" className="link" onClick={() => open({ kind: 'mine' })}>
            {t('mine.edit')}
          </button>
        )}
        {on && (
          <button type="button" className="link" onClick={() => mine.set(false)}>
            {t('mine.all')}
          </button>
        )}
      </div>
    </div>
  );
}

/** On a car's analysis, with criteria: it meets them, or which of them it misses (the box on the page says the same). */
function CritFit({ car }: { car: Car }) {
  const { t, criteria } = useApp();
  if (!hasCriteria(criteria)) return null;
  const miss = missedOf(car, criteria, mostOf(car));
  return (
    <p className={cx('xp-crit', !miss.length && 'is-fit')}>
      <Icon name={miss.length ? 'sliders' : 'check'} size={16} />
      <span>{miss.length ? t('xc.misses', { list: miss.map((k) => t(`xc.m.${k}`)).join(t('ch.sep')) }) : t('xc.fits')}</span>
    </p>
  );
}

// ---------------------------------------------------------------- lists of cars

const RANK: Record<Band, number> = { good: 0, fair: 1, risky: 2, none: 3 };
/** By verdict; within one, the cars whose bid has already climbed, then the highest score. */
const byVerdict = (a: Car, b: Car) => RANK[a.band] - RANK[b.band] || byEarly(a, b) || (b.score ?? -1) - (a.score ?? -1);

function ListView({ here, lots, onSiteNote }: { here: Here; lots: { id: string; bid: number | null }[]; onSiteNote: ReactNode }) {
  const { t } = useApp();
  const dev = useDev();
  const mine = useMine();
  const carBy = useCarBy();
  const all = lots
    .flatMap(({ id, bid }) => {
      const c = carBy(id);
      return c ? [readOn(c, carAt(c, bid ?? c.bid), bid)] : [];
    })
    .sort(byVerdict);
  const cars = all.filter(mine.shows);
  const good = cars.filter((c) => c.band === 'good').length;
  const cpSale = useCpSale(here);
  if (here.house && byPages(here.house) && !all.length) return <PageWait house={here.house} />;
  return (
    <>
      {here.house && inTurn(here.house) && <SaleEntry house={here.house} />}
      {here.house === 'aq' && <AqWays here={here} cars={all} />}
      {cpSale && <CpSale here={here} of={cpSale} />}
      {onSiteNote}
      <section className="xp-sec" aria-labelledby="page-title">
        <h1 className="xp-h" id="page-title" tabIndex={-1}>
          {t('x.listTitle')}
        </h1>
        {all.length > 0 && <MineBar mine={mine} />}
        <p className="xp-sub">{!all.length ? t('x.listNone') : cars.length ? t('x.listSub', { n: cars.length, good }) : t('xc.listNone')}</p>
        {/* The team's own pages feed the site: whether these cars got there. */}
        {dev?.code && here.house && byPages(here.house) && !cpSale && <p className="xp-sub">{t('dv.onSite', { n: all.filter(onSite).length, all: all.length })}</p>}
        {cars.length > 0 && <Rows here={here} cars={cars} />}
      </section>
    </>
  );
}

/** Elsewhere on a house's site: its good deals still to be had, soonest first. */
function BestView({ here, onSiteNote }: { here: Here; onSiteNote?: ReactNode }) {
  const { t } = useApp();
  const now = useNow();
  const mine = useMine();
  const house = here.house ?? 'ea';
  // PLC Auction has cars of many countries, Copart of three: Raynlens leaves the others alone.
  if (here.page?.kind === 'other' && here.page.abroad) return <HouseNote house={house}>{t('pl.abroad')}</HouseNote>;
  if (here.page?.kind === 'other' && here.page.unread) return <HouseNote house={house}>{t('cp.english', { house: houseName(house, t) })}</HouseNote>;
  // Copart's page of its sales under way, before one is picked there.
  const pick = house === 'cp' && isCpJoin(here.page?.url);
  // Raynlens only has the cars of the pages opened there with the extension.
  if (byPages(house) && !ALL_CARS.some((c) => c.house === house))
    return (
      <>
        <HouseNote house={house}>{t(pick ? 'cp.join' : house === 'pl' ? 'pl.open' : house === 'cp' ? 'cp.open' : 'aq.open', { house: houseName(house, t) })}</HouseNote>
        {house === 'aq' && <AqWays here={here} />}
      </>
    );
  const best = VALUED.filter((c) => c.house === house && c.band === 'good' && !isEarly(c) && c.endsAt > now && mine.shows(c))
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 12);
  return (
    <>
      {here.page?.kind === 'list' && house === 'gc' && <HouseNote house={house}>{t('gc.listNone')}</HouseNote>}
      {pick ? <HouseNote house={house}>{t('cp.join')}</HouseNote> : inTurn(house) && <SaleEntry house={house} />}
      {house === 'gc' && !ALL_CARS.some((c) => c.house === house && c.endsAt > now) && <p className="xp-sub">{t('cal.gcUsual')}</p>}
      {onSiteNote}
      {house === 'aq' && <AqWays here={here} />}
      <section className="xp-sec" aria-labelledby="best-title">
        <h2 className="xp-h" id="best-title">
          {t('pk.top')}
        </h2>
        <MineBar mine={mine} />
        <p className="xp-sub">{best.length ? t('x.bestSub', { house: houseName(house, t) }) : t('pk.topNone')}</p>
        {best.length > 0 && <Rows here={here} cars={best} />}
      </section>
    </>
  );
}

function Rows({ here, cars }: { here: Here; cars: Car[] }) {
  // A car of Al Qaryah or PLC Auction whose page has no known address: its card on the page opens it; elsewhere, the site's
  // list has it. One of Copart the page shows: its row leads there without loading the site again.
  const shown = here.page?.kind === 'list' ? here.page.lots : null;
  const byCard = (c: Car) => (c.house === 'aq' ? !aqPageOf(c.url) : c.house === 'cp' ? !!shown?.some((l) => l.id === c.id) : c.house === 'pl' && listOnly(c));
  const open = (c: Car) => (shown && byCard(c) ? here.openCard(c.id) : here.go(carPageOf(c, here.arabic)));
  return (
    <ul className="xrows">
      {cars.map((c) => (
        <Row key={c.id} car={c} onOpen={() => open(c)} />
      ))}
    </ul>
  );
}

function Row({ car, onOpen }: { car: Car; onOpen(): void }) {
  const { t, f } = useApp();
  const sees = useSees();
  return (
    <li>
      <Locked on={hasAnalysis(car) && !sees(car.id)}>
        <button type="button" className="xrow" onClick={onOpen}>
          <span className="xrow__main">
            <b className="xrow__name">{car.name}</b>
            <span className="xrow__meta num">
              <CarMeta car={car} />
            </span>
            <span className="xrow__bid num">
              {priceLabel(car, t)} <b>{(car.hall || car.tender || car.fixed) && !car.bid ? '—' : f.aed(car.bid)}</b>
            </span>
          </span>
          <VerdictTag car={car} />
        </button>
      </Locked>
    </li>
  );
}

// ---------------------------------------------------------------- another site

function OffSite({ here }: { here: Here }) {
  const { t } = useApp();
  return (
    <section className="xp-off" aria-labelledby="page-title">
      <Mark size={44} />
      <h1 className="xp-h" id="page-title" tabIndex={-1}>
        {t('x.offTitle')}
      </h1>
      <p>{t('x.offText')}</p>
      <button type="button" className="btn btn--pri" onClick={() => here.open(EA_MOTORS)}>
        {t('x.offGo')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(MH_CARS)}>
        {t('x.offGoMh')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(AW_CARS)}>
        {t('t.offGoAw')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(AQ_CARS)}>
        {t('aq.go')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(PL_CARS)}>
        {t('pl.go')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(CP_CARS)}>
        {t('cp.go')}
      </button>
      <button type="button" className="btn" onClick={() => here.open(GC_CARS)}>
        {t('gc.go')}
      </button>
    </section>
  );
}
