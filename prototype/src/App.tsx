import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppProvider, SALE_HREF, useApp, useRoute } from './lib/app';
import { CAR_BY_ID } from './lib/data';
import { lotText } from './lib/house';
import { startLive, useLive } from './lib/live';
import { BottomNav, Footer, TopBar, ToastView } from './components/chrome';
import { DemoBar, Dialogs } from './components/account';
import { Home } from './screens/Home';
import { Calendar } from './screens/Calendar';
import { SaleList, START_UI, type ListUi } from './screens/SaleList';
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

export function App() {
  // With the Raynlens server, the bids and the lots follow the sale (lib/live.ts).
  useEffect(() => startLive(), []);
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  // The whole page draws again when new data come: every screen reads them as it draws.
  useLive();
  const route = useRoute();
  const { t, open } = useApp();
  const lotOf = (id: string) => {
    const car = CAR_BY_ID.get(id);
    return car ? lotText(car, t) : '';
  };
  const [ui, setUi] = useState<ListUi>(START_UI);
  const listY = useRef(0);
  const first = useRef(true);
  const page = route.name === 'lot' ? `lot-${route.id}` : route.name;

  // Remember where the list was scrolled, to come back to the same car.
  useLayoutEffect(() => {
    if (route.name !== 'sale') return;
    const keep = () => {
      listY.current = window.scrollY;
    };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, [route.name]);

  // New page: close any dialog, restore or reset the scroll, then move focus to its title (not on first load).
  useLayoutEffect(() => {
    open(null);
    window.scrollTo(0, route.name === 'sale' ? listY.current : 0);
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById('page-title')?.focus({ preventScroll: true });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const name =
      route.name === 'lot'
        ? `${CAR_BY_ID.get(route.id)?.name} · ${lotOf(route.id)}`
        : route.name === 'sale'
          ? t(route.house === 'mh' ? 'sale.nameMh' : route.house === 'aw' ? 'sale.nameAw' : route.house === 'ea' ? 'sale.name' : 'sale.nameAll')
          : route.name === 'calendar'
            ? t('cal.title')
            : route.name === 'pricing'
              ? t('pr.title')
              : route.name === 'watchlist'
                ? t('wl.title')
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
                              : t('foot.tag');
    document.title = `${name} · Raynlens`;
  }, [route, t]);

  // #sale-<day>, or #sale-<house>-<day>, from the calendar: the cars closing that day, of one house.
  const day = route.name === 'sale' ? route.day : undefined;
  const house = route.name === 'sale' ? route.house : undefined;
  useEffect(() => {
    if (day) setUi((u) => ({ ...u, filters: { ...u.filters, day, houses: house ? [house] : u.filters.houses } }));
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
      {route.name === 'home' && <Home />}
      {route.name === 'calendar' && <Calendar />}
      {route.name === 'sale' && <SaleList ui={ui} setUi={setUi} />}
      {route.name === 'lot' && <CarPage key={route.id} id={route.id} />}
      {route.name === 'pricing' && <Pricing />}
      {route.name === 'watchlist' && <Watchlist />}
      {route.name === 'alerts' && <Alerts />}
      {route.name === 'account' && <AccountPage />}
      {route.name === 'merchant' && <MerchantPage />}
      {route.name === 'method' && <MethodPage />}
      {route.name === 'welcome' && <WelcomePage />}
      {route.name === 'messages' && <MessagesPage key={route.msg ?? ''} msg={route.msg} />}
      {route.name === 'extension' && <ExtensionPage />}
      <Footer />
      {route.name !== 'lot' && <BottomNav route={route} />}
      <Dialogs />
      <ToastView />
    </>
  );
}
