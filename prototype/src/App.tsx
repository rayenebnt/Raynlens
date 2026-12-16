import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AppProvider, SALE_HREF, useApp, useRoute } from './lib/app';
import { CAR_BY_ID } from './lib/data';
import { BottomNav, Footer, FontPicker, TopBar, ToastView } from './components/chrome';
import { SaleList, START_UI, type ListUi } from './screens/SaleList';
import { CarPage } from './screens/CarPage';
import { FontsPage } from './screens/FontsPage';

export function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}

function Shell() {
  const route = useRoute();
  const { t } = useApp();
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

  // New page: restore or reset the scroll, then move focus to its title (not on first load).
  useLayoutEffect(() => {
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
        ? `${CAR_BY_ID.get(route.id)?.name} · ${t('car.lot', { id: route.id })}`
        : route.name === 'fonts'
          ? t('fonts.title')
          : t('sale.name');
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
      <TopBar page={route.name} query={ui.q} onQuery={onQuery} />
      {route.name === 'lot' ? (
        <CarPage key={route.id} id={route.id} />
      ) : route.name === 'fonts' ? (
        <FontsPage />
      ) : (
        <SaleList ui={ui} setUi={setUi} />
      )}
      <Footer />
      {route.name === 'sale' && <BottomNav />}
      {route.name !== 'fonts' && <FontPicker />}
      <ToastView />
    </>
  );
}
