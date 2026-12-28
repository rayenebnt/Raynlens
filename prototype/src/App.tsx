import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppProvider, SALE_HREF, useApp, useRoute } from './lib/app';
import type { Lang } from './lib/lang';
import { CAR_BY_ID } from './lib/data';
import { inHall, lotText } from './lib/house';
import { noonOf } from './lib/sales';
import { startLive, useLive } from './lib/live';
import { BottomNav, Footer, TopBar, ToastView } from './components/chrome';
import { DemoBar, Dialogs } from './components/account';
import { PassStrip } from './components/PassStrip';
import { Home } from './screens/Home';
import { Calendar } from './screens/Calendar';
import { SaleList, START_UI, type ListUi, type SaleScope } from './screens/SaleList';
import { withCriteria } from './screens/list/model';
import { CarPage } from './screens/CarPage';
import { Pricing } from './screens/Pricing';
import { Watchlist } from './screens/Watchlist';
import { Alerts } from './screens/Alerts';
import { AccountPage } from './screens/Account';
import { MerchantPage } from './screens/Merchant';
import { MethodPage } from './screens/Method';
import { WelcomePage } from './screens/Welcome';
import { MessagesPage } from './screens/Messages';
import { ExtensionPage } from './screens/Extension';
import { PhonePage } from './screens/Phone';
import { GuidePage } from './screens/Guide';
import { ComparePage } from './screens/Compare';
import { RunBand } from './screens/Run';
import { startMotion } from './lib/motion';

/** `lang`: the language it opens in, whose texts are there (start.tsx). */
export function App({ lang }: { lang: Lang }) {
  // With the Raynlens server, the bids and the lots follow the sale (lib/live.ts).
  useEffect(() => startLive(), []);
  // The small motions on what is already there (lib/motion.ts).
  useEffect(() => startMotion(), []);
  return (
    <AppProvider lang={lang}>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  // The whole page draws again when new data come: every screen reads them as it draws.
  useLive();
  const route = useRoute();
  const { t, f, lang, open, criteria } = useApp();
  const lotOf = (id: string) => {
    const car = CAR_BY_ID.get(id);
    return car ? lotText(car, t) : '';
  };
  // The lists open with the person's criteria, and take them up again when they are saved, or when the person logs in or
  // out (an account's criteria are none without it).
  const [ui, setUi] = useState<ListUi>(() => ({ ...START_UI, filters: withCriteria(START_UI.filters, criteria) }));
  const mine = JSON.stringify(criteria);
  const lastMine = useRef(mine);
  useEffect(() => {
    if (lastMine.current === mine) return;
    lastMine.current = mine;
    setUi((u) => ({ ...u, filters: withCriteria(u.filters, criteria) }));
  }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  // #sale-<house>-<day>, from the sales page: one sale, only its cars (SaleList). #sale: every car.
  const day = route.name === 'sale' ? route.day : undefined;
  const house = route.name === 'sale' ? route.house : undefined;
  const sale = useMemo<SaleScope | null>(() => (house && day ? { house, day } : null), [house, day]);
  // Each list, each sale apart: a sale opens at its top, and the list comes back where it was, at the same car.
  const list = route.name === 'sale' ? `sale-${house ?? ''}-${day ?? ''}` : '';
  const listY = useRef({ list: '', y: 0 });
  const first = useRef(true);
  const page = route.name === 'lot' ? `lot-${route.id}` : route.name === 'sale' ? list : route.name;

  // Remember where the list was scrolled, to come back to the same car.
  useLayoutEffect(() => {
    if (!list) return;
    const keep = () => {
      listY.current = { list, y: window.scrollY };
    };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, [list]);

  // New page: close any dialog, restore or reset the scroll, then move focus to its title (not on first load). Typing in
  // the header search opens the car list: the focus stays in the field, or the next letters would be lost.
  useLayoutEffect(() => {
    open(null);
    window.scrollTo(0, list && listY.current.list === list ? listY.current.y : 0);
    if (first.current) {
      first.current = false;
      return;
    }
    const typing = document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'search';
    if (!typing) document.getElementById('page-title')?.focus({ preventScroll: true });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const name =
      route.name === 'lot'
        ? `${CAR_BY_ID.get(route.id)?.name} · ${lotOf(route.id)}`
        : route.name === 'sale'
          ? t(!route.house ? 'sale.nameAll' : inHall(route.house) ? 'sale.nameMh' : route.house === 'ea' ? 'sale.name' : 'sale.nameAw') +
            (route.house && route.day ? `${lang === 'ar' ? '، ' : ', '}${f.day(noonOf(route.day))}` : '')
          : route.name === 'calendar'
            ? t('cal.title')
            : route.name === 'pricing'
              ? t('pr.title')
              : route.name === 'watchlist'
                ? t(route.tab === 'bought' ? 'by.title' : 'wl.title')
                : route.name === 'alerts'
                  ? t('al.title')
                  : route.name === 'account'
                    ? t('acc.sheet')
                    : route.name === 'merchant'
                      ? t('mc.title')
                      : route.name === 'method'
                        ? t('me.link')
                        : route.name === 'welcome'
                          ? t('wc.title')
                          : route.name === 'messages'
                            ? t('ms.title')
                            : route.name === 'extension'
                              ? t('xs.link')
                              : route.name === 'phone'
                                ? t('ip.t')
                                : route.name === 'guide'
                                  ? t('gd.link')
                                  : route.name === 'compare'
                                    ? t('cmp.title')
                                    : t('foot.tag');
    document.title = `${name} · Raynlens`;
  }, [route, t, f, lang]);

  // #sale-<day>, an older address: every house's cars closing that day, as a filter of the whole list. A sale's house and
  // day are not written into the filters (SaleList), so the whole list keeps its own.
  useEffect(() => {
    if (day && !house) setUi((u) => ({ ...u, filters: { ...u.filters, day } }));
  }, [day, house]);

  const onQuery = (q: string) => {
    setUi({ ...ui, q });
    if (route.name !== 'sale') window.location.hash = SALE_HREF;
  };

  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById('page-title')?.focus();
        }}
      >
        {t('skip')}
      </a>
      <DemoBar />
      <TopBar route={route} query={ui.q} onQuery={onQuery} />
      <RunBand route={route} />
      {route.name === 'home' && <Home />}
      {route.name === 'calendar' && <Calendar way={route.way} house={route.house} />}
      {route.name === 'sale' && <SaleList ui={ui} setUi={setUi} sale={sale} />}
      {route.name === 'lot' && <CarPage key={route.id} id={route.id} />}
      {route.name === 'pricing' && <Pricing />}
      {route.name === 'watchlist' && <Watchlist tab={route.tab} />}
      {route.name === 'alerts' && <Alerts />}
      {route.name === 'account' && <AccountPage />}
      {route.name === 'merchant' && <MerchantPage />}
      {route.name === 'method' && <MethodPage />}
      {route.name === 'welcome' && <WelcomePage />}
      {route.name === 'messages' && <MessagesPage key={route.msg ?? ''} msg={route.msg} />}
      {route.name === 'extension' && <ExtensionPage />}
      {route.name === 'phone' && <PhonePage />}
      {route.name === 'guide' && <GuidePage key={route.house ?? ''} house={route.house} />}
      {route.name === 'compare' && <ComparePage />}
      <Footer />
      {route.name !== 'lot' && <BottomNav route={route} />}
      <PassStrip route={route} />
      <Dialogs />
      <ToastView />
    </>
  );
}
