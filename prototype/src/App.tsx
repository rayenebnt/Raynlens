import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppProvider, SALE_HREF, useApp, useRoute } from './lib/app';
import { CAR_BY_ID } from './lib/data';
import { BottomNav, Footer, TopBar, ToastView } from './components/chrome';
import { Proposals } from './components/Proposals';
import { SaleList, START_UI, type ListUi } from './screens/SaleList';
import { CarPage } from './screens/CarPage';

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  const route = useRoute();
  const { t, vs, setV } = useApp();
  const [ui, setUi] = useState<ListUi>(START_UI);
  const listY = useRef(0);
  const first = useRef(true);
  const page = route.name === 'lot' ? `lot-${route.id}` : 'sale';

  // Remember where the list was scrolled, to come back to the same car.
  useLayoutEffect(() => {
    if (route.name !== 'sale') return;
    const keep = () => {
      listY.current = window.scrollY;
    };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, [route.name]);

  // New page: restore or reset the scroll, then move focus to its title (not on first load).
  useLayoutEffect(() => {
    window.scrollTo(0, route.name === 'sale' ? listY.current : 0);
    if (first.current) {
      first.current = false;
      return;
    }
    document.getElementById('page-title')?.focus({ preventScroll: true });
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  // A letter in the address (#sale-b, #lot-1042-c) picks the proposal to show.
  useEffect(() => {
    if (route.v) setV(route.name === 'lot' ? 'lot' : 'list', route.v);
  }, [route, setV]);

  useEffect(() => {
    const name = route.name === 'lot' ? `${CAR_BY_ID.get(route.id)?.name} · ${t('car.lot', { id: route.id })}` : t('sale.name');
    document.title = `${name} · Raynlens`;
  }, [route, t]);

  const onQuery = (q: string) => {
    setUi({ ...ui, q });
    if (route.name !== 'sale') window.location.hash = SALE_HREF;
  };

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => {
        e.preventDefault();
        document.getElementById('page-title')?.focus();
      }}>
        {t('skip')}
      </a>
      <Proposals route={route} />
      <TopBar page={route.name} query={ui.q} onQuery={onQuery} />
      {route.name === 'lot' ? (
        <CarPage key={route.id} id={route.id} v={vs.lot} />
      ) : (
        <SaleList ui={ui} setUi={setUi} v={vs.list} />
      )}
      <Footer />
      {route.name === 'sale' && <BottomNav />}
      <ToastView />
    </>
  );
}
