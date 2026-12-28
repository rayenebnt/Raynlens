import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ACCOUNT_HREF, ALERTS_HREF, BOUGHT_HREF, CALENDAR_HREF, cx, EXTENSION_HREF, GUIDE_HREF, HOME_HREF, isPaid, MESSAGES_HREF, METHOD_HREF, PHONE_HREF, PRICING_HREF, useApp, WATCHLIST_HREF, type Route } from '../lib/app';
import { DATA_AT } from '../lib/data';
import { ACCOUNTS_ON } from '../lib/account';
import { useLive } from '../lib/live';
import { teamCode } from '../lib/team';
import { useDue, useUnread } from '../lib/unread';
import { AVERAGE_CREDIT, CREDIT_KEYS } from './average';
import { Icon, LangToggle } from './bits';
import { Logo } from './Logo';
import { Tpl } from './lock';

// ---------------------------------------------------------------- top bar

const SALES_PAGES: Route['name'][] = ['calendar', 'sale', 'lot'];

export function TopBar({ route, query, onQuery }: { route: Route; query: string; onQuery(q: string): void }) {
  const { t, account, open } = useApp();
  const unread = useUnread();
  const due = useDue();
  const [searching, setSearching] = useState(false);
  const onSales = SALES_PAGES.includes(route.name);
  const member = account.plan !== 'visitor';
  const planName = t(`plan.${account.plan}`);

  const field = (id: string, autoFocus = false) => (
    <label className="search" htmlFor={id}>
      <Icon name="search" size={18} />
      <span className="sr">{t('search.label')}</span>
      <input
        id={id}
        type="search"
        value={query}
        placeholder={t('search.ph')}
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        onChange={(e) => onQuery(e.target.value)}
      />
    </label>
  );
  const here = (on: boolean) => (on ? { className: 'is-on', 'aria-current': 'page' as const } : {});

  return (
    <header className={cx('top', route.name === 'lot' && 'top--hm')}>
      <div className="wrap top__in">
        <a className="brand" href={HOME_HREF} aria-label={t('nav.home')}>
          <Logo size={22} named />
        </a>
        <nav className="top__nav" aria-label={t('nav.main')}>
          <a href={CALENDAR_HREF} {...here(onSales)}>
            {t('nav.sales')}
          </a>
          {/* A deadline of « Mes achats » within a day, or late: the link counts it and opens the cars bought. */}
          <a
            href={due ? BOUGHT_HREF : WATCHLIST_HREF}
            {...here(route.name === 'watchlist')}
            aria-label={due ? t('by.navDue', { label: t('nav.watchlist'), n: due }) : undefined}
          >
            {t('nav.watchlist')}
            {due > 0 && (
              <span className="navbadge is-due num" aria-hidden="true">
                {due}
              </span>
            )}
          </a>
          <a
            href={ALERTS_HREF}
            {...here(route.name === 'alerts')}
            aria-label={unread ? t('nav.alertsNew', { n: unread }) : undefined}
          >
            {t('nav.alerts')}
            {unread > 0 && (
              <span className="navbadge num" aria-hidden="true">
                {unread}
              </span>
            )}
          </a>
          <a href={PRICING_HREF} {...here(route.name === 'pricing')}>
            {t('nav.pricing')}
          </a>
          <a href={GUIDE_HREF} {...here(route.name === 'guide')}>
            {t('gd.nav')}
          </a>
        </nav>
        <div className="top__end">
          {onSales && <div className="d-only top__q">{field('q-desk')}</div>}
          <LangToggle />
          {onSales && (
            <button
              type="button"
              className="ib m-only"
              aria-expanded={searching}
              aria-controls="msearch"
              aria-label={searching ? t('search.close') : t('search.open')}
              onClick={() => setSearching(!searching)}
            >
              <Icon name={searching ? 'close' : 'search'} />
            </button>
          )}
          {member ? (
            <a
              className={cx('acct', isPaid(account.plan) && 'is-paid', route.name === 'account' && 'is-on')}
              href={ACCOUNT_HREF}
              aria-current={route.name === 'account' ? 'page' : undefined}
              aria-label={t('plan.label', { plan: planName })}
            >
              <Icon name="user" />
              <span className="plan num d-only">{planName}</span>
            </a>
          ) : (
            <>
              <button type="button" className="btn btn--text btn--sm top__login d-only" onClick={() => open({ kind: 'login' })}>
                {t('nav.login')}
              </button>
              <button type="button" className="btn btn--pri btn--sm top__signup d-only" onClick={() => open({ kind: 'signup' })}>
                {t('nav.signup')}
              </button>
              <button type="button" className="acct m-only" aria-label={t('nav.signup')} onClick={() => open({ kind: 'signup' })}>
                <Icon name="user" />
              </button>
            </>
          )}
        </div>
      </div>
      {searching && onSales && (
        <div className="msearch m-only" id="msearch">
          <div className="wrap">{field('q-mob', true)}</div>
        </div>
      )}
    </header>
  );
}

// ---------------------------------------------------------------- mobile tab bar

export function BottomNav({ route }: { route: Route }) {
  const { t } = useApp();
  const unread = useUnread();
  const due = useDue();
  const here = (on: boolean) => (on ? { className: 'is-on', 'aria-current': 'page' as const } : {});
  return (
    <nav className="bnav m-only" aria-label={t('nav.main')}>
      <div className="bnav__in">
        <a href={HOME_HREF} {...here(route.name === 'home')}>
          <Icon name="home" size={22} />
          {t('nav.home')}
        </a>
        <a href={CALENDAR_HREF} {...here(SALES_PAGES.includes(route.name))}>
          <Icon name="calendar" size={22} />
          {t('nav.sales')}
        </a>
        <a
          href={due ? BOUGHT_HREF : WATCHLIST_HREF}
          {...here(route.name === 'watchlist')}
          aria-label={due ? t('by.navDue', { label: t('nav.watchlist'), n: due }) : undefined}
        >
          <span className="bnav__ic">
            <Icon name="star" size={22} />
            {due > 0 && (
              <span className="navbadge is-due num" aria-hidden="true">
                {due}
              </span>
            )}
          </span>
          {t('nav.watchlist')}
        </a>
        <a
          href={ALERTS_HREF}
          {...here(route.name === 'alerts')}
          aria-label={unread ? t('nav.alertsNew', { n: unread }) : undefined}
        >
          <span className="bnav__ic">
            <Icon name="bell" size={22} />
            {unread > 0 && (
              <span className="navbadge num" aria-hidden="true">
                {unread}
              </span>
            )}
          </span>
          {t('nav.alerts')}
        </a>
        <a href={PRICING_HREF} {...here(route.name === 'pricing')}>
          <Icon name="tag" size={22} />
          {t('nav.pricing')}
        </a>
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------- footer and toast

export function Footer() {
  const { t, f } = useApp();
  const { state } = useLive();
  return (
    <footer className="foot">
      <div className="wrap foot__in">
        <p className="foot__brand">
          <Logo size={15} />
          <span>{t('foot.tag')}</span>
        </p>
        <nav className="foot__nav" aria-label={t('foot.tag')}>
          <a href={CALENDAR_HREF}>{t('cal.title')}</a>
          <a href={GUIDE_HREF}>{t('gd.link')}</a>
          <a href={PRICING_HREF}>{t('nav.pricing')}</a>
          <a href={METHOD_HREF}>{t('me.link')}</a>
          <a href={EXTENSION_HREF}>{t('xs.link')}</a>
          {teamCode() && <a href={PHONE_HREF}>{t('ip.t')}</a>}
        </nav>
        <p>{t('foot.legal')}</p>
        <p>
          <Tpl text={t('av.foot', CREDIT_KEYS)} parts={AVERAGE_CREDIT} />
        </p>
        {ACCOUNTS_ON ? (
          <p>{t('rx.foot')}</p>
        ) : (
          <p>
            {state === 'file' ? t('foot.proto', { date: f.long(DATA_AT) }) : t('foot.live')}{' '}
            <a className="foot__a" href={MESSAGES_HREF}>
              {t('ms.footLink')}
            </a>
          </p>
        )}
      </div>
    </footer>
  );
}

export function ToastView() {
  const { toast } = useApp();
  return (
    <div className="toasts" aria-live="polite">
      {toast && (
        <p key={toast.id} className="toast">
          {toast.text}
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- bottom sheet (mobile dialogs)

/** A dialog: a bottom sheet on a phone; on a computer, a side drawer or a centred window. */
export function Sheet({
  id,
  title,
  onClose,
  children,
  footer,
  kind,
}: {
  id: string;
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
  kind?: 'drawer' | 'modal';
}) {
  const { t } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  // The window opens from the button that opened it (styles/motion.css): that button still has the focus here.
  useLayoutEffect(() => {
    const from = document.activeElement;
    const el = box.current;
    if (!el || !(from instanceof HTMLElement) || from === document.body || el.contains(from)) return;
    const a = from.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (!a.width || !b.width) return;
    el.style.setProperty('--from-x', `${Math.round(a.left + a.width / 2 - b.left)}px`);
    el.style.setProperty('--from-y', `${Math.round(a.top + a.height / 2 - b.top)}px`);
  }, []);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.documentElement.classList.add('locked');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>('button, select, input, a[href], [tabindex="0"]')].filter(
        (el) => el.getClientRects().length > 0,
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('locked');
      before?.focus?.();
    };
  }, []);

  return (
    <>
      <div className="scrim" onClick={() => close.current()} />
      <div className={cx('sheet', kind && `sheet--${kind}`)} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} ref={box} tabIndex={-1}>
        <div className="sheet__head">
          <h2 id={`${id}-t`} className="sheet__title">
            {title}
          </h2>
          <button type="button" className="ib" aria-label={t('f.close')} onClick={() => close.current()}>
            <Icon name="close" />
          </button>
        </div>
        <div className="sheet__body">{children}</div>
        {footer && <div className="sheet__foot">{footer}</div>}
      </div>
    </>
  );
}
