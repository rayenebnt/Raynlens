import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx, FONTS_HREF, SALE_HREF, useApp } from '../lib/app';
import { fontOf, FONTS } from '../lib/fonts';
import { Icon, LangToggle, Logo } from './bits';

// ---------------------------------------------------------------- top bar

export function TopBar({ page, query, onQuery }: { page: 'sale' | 'lot' | 'fonts'; query: string; onQuery(q: string): void }) {
  const { t, soon } = useApp();
  const [open, setOpen] = useState(false);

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

  return (
    <header className={cx('top', page === 'lot' && 'top--hm')}>
      <div className="wrap top__in">
        <a className="brand" href={SALE_HREF} aria-label="Raynlens">
          <Logo size={28} />
          <span className="brand__word" aria-hidden="true">
            RAYNLENS
          </span>
        </a>
        <nav className="top__nav" aria-label={t('nav.main')}>
          <a href={SALE_HREF} className={page === 'fonts' ? undefined : 'is-on'} aria-current={page === 'sale' ? 'page' : undefined}>
            {t('nav.sales')}
          </a>
          <button type="button" onClick={soon}>
            {t('nav.watchlist')}
          </button>
          <button type="button" onClick={soon}>
            {t('nav.alerts')}
          </button>
          <button type="button" onClick={soon}>
            {t('nav.pricing')}
          </button>
        </nav>
        <div className="top__end">
          <div className="d-only">{field('q-desk')}</div>
          <LangToggle />
          <button
            type="button"
            className="ib m-only"
            aria-expanded={open}
            aria-controls="msearch"
            aria-label={open ? t('search.close') : t('search.open')}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? 'close' : 'search'} />
          </button>
          <button type="button" className="acct d-only" onClick={soon} aria-label={t('plan.label')}>
            <Icon name="user" />
            <span className="plan num">{t('plan.pro')}</span>
          </button>
        </div>
      </div>
      {open && (
        <div className="msearch m-only" id="msearch">
          <div className="wrap">{field('q-mob', true)}</div>
        </div>
      )}
    </header>
  );
}

// ---------------------------------------------------------------- typeface picker (prototype review tool)

export function FontPicker() {
  const { t, font, setFont } = useApp();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const cur = fontOf(font);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      btn.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div className="fpick" ref={box}>
      {open && (
        <div className="fpick__menu" id="fpick-menu" role="group" aria-labelledby="fpick-t">
          <p className="lbl" id="fpick-t">
            {t('fp.title')}
          </p>
          {FONTS.map((o) => (
            <button
              key={o.id}
              type="button"
              className="fpick__opt"
              data-font={o.id}
              aria-pressed={o.id === font}
              onClick={() => setFont(o.id)}
            >
              <span className="fpick__l" aria-hidden="true">
                {o.letter}
              </span>
              <span className="fpick__n">
                <b>
                  <span className="sr">{o.letter} · </span>
                  {t(`fo.${o.id}.name`)}
                </b>
                <small>{[...new Set([o.title, o.text, o.num])].join(' · ')}</small>
              </span>
              {o.id === font && <Icon name="check" size={18} />}
            </button>
          ))}
          <a className="fpick__all" href={FONTS_HREF} onClick={() => setOpen(false)}>
            {t('fp.compare')}
            <Icon name="right" size={18} className="flip" />
          </a>
        </div>
      )}
      <button
        ref={btn}
        type="button"
        className="fpick__btn"
        aria-expanded={open}
        aria-controls={open ? 'fpick-menu' : undefined}
        onClick={() => setOpen(!open)}
      >
        <span className="fpick__aa" aria-hidden="true">
          Aa
        </span>
        <span className="sr">{t('fp.title')}, </span>
        <span>{cur.letter}</span>
        <span className="sr"> · {t(`fo.${cur.id}.name`)}</span>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- mobile tab bar

export function BottomNav() {
  const { t, soon } = useApp();
  return (
    <nav className="bnav m-only" aria-label={t('nav.main')}>
      <div className="bnav__in">
        <a href={SALE_HREF} className="is-on" aria-current="page">
          <Icon name="calendar" size={22} />
          {t('nav.sales')}
        </a>
        <button type="button" onClick={soon}>
          <Icon name="star" size={22} />
          {t('nav.watchlist')}
        </button>
        <button type="button" onClick={soon}>
          <Icon name="bell" size={22} />
          {t('nav.alerts')}
        </button>
        <button type="button" onClick={soon}>
          <Icon name="user" size={22} />
          {t('nav.account')}
        </button>
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------- footer and toast

export function Footer() {
  const { t } = useApp();
  return (
    <footer className="foot">
      <div className="wrap foot__in">
        <p className="foot__brand">
          <b>RAYNLENS</b> · {t('foot.tag')}
        </p>
        <p>{t('foot.legal')}</p>
        <p>{t('foot.proto')}</p>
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

export function Sheet({
  id,
  title,
  onClose,
  children,
  footer,
}: {
  id: string;
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useApp();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.documentElement.classList.add('locked');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !box.current) return;
      const items = box.current.querySelectorAll<HTMLElement>('button, select, input, a[href], [tabindex="0"]');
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
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} ref={box} tabIndex={-1}>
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
