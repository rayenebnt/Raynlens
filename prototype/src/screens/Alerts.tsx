import { useEffect, useState } from 'react';
import { CAR_BY_ID, isValued, type Car } from '../lib/data';
import { cx, isPro, lotHref, messageHref, PRICING_HREF, useApp } from '../lib/app';
import { BEFORE, CHANNELS, DEFAULT_ALERTS, feedOf, matchesOf, type AlertRule, type Channel, type FeedItem } from '../lib/alerts';
import { foundersLeft, PRICE } from '../lib/plans';
import { useEvery } from '../lib/time';
import type { Fmt, T } from '../lib/i18n';
import { BandIcon, HouseMark, Icon, type IconName } from '../components/bits';
import { bandName, lotText, priceKey } from '../lib/house';

// Alerts (Pro): the latest messages, the saved searches, and the reminders on followed cars.
// Other plans see what Pro adds, with the sample searches of a Pro account as a preview.

export function Alerts() {
  const { t, account, alerts, watched } = useApp();
  const pro = isPro(account.plan);
  const active = alerts.rules.filter((r) => r.on);
  const found = new Set(active.flatMap((r) => matchesOf(r).map((c) => c.id))).size;

  return (
    <main id="main" className="al">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="protag">{t('tag.pro')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('al.title')}
            </h1>
            <p className="cal__lead">{t('al.lead')}</p>
          </div>
          {pro && (
            <dl className="stats">
              <div>
                <dt className="lbl">{t('al.active')}</dt>
                <dd className="num">{active.length}</dd>
              </div>
              <div>
                <dt className="lbl">{t('al.matchesStat')}</dt>
                <dd className="num">{found}</dd>
              </div>
              <div>
                <dt className="lbl">{t('al.followedStat')}</dt>
                <dd className="num">{watched.size}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>
      {pro ? <ProAlerts /> : <LockedAlerts />}
    </main>
  );
}

// ---------------------------------------------------------------- Pro

function ProAlerts() {
  const { t, alerts, watched, alertsSeen, markAlertsSeen, open } = useApp();
  const now = useEvery(60_000);
  // Read before marking them seen, so this visit still shows which ones are new.
  const [seenAt] = useState(alertsSeen);
  useEffect(() => markAlertsSeen(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const feed = feedOf(alerts, watched, now);

  return (
    <div className="wrap albody">
      <div className="almain">
        <section className="alsec" aria-labelledby="al-recent">
          <h2 className="alsec__t" id="al-recent">
            {t('al.recent')}
          </h2>
          {feed.length ? (
            <ul className="feed">
              {feed.map((item) => (
                <FeedRow key={item.id} item={item} now={now} isNew={item.at > seenAt} />
              ))}
            </ul>
          ) : (
            <p className="alsec__none">{t('al.recentNone')}</p>
          )}
        </section>

        <section className="alsec" aria-labelledby="al-searches">
          <header className="alsec__head">
            <div>
              <h2 className="alsec__t" id="al-searches">
                {t('al.searches')}
              </h2>
              <p className="alsec__sub">{t('al.searchesSub')}</p>
            </div>
            <button type="button" className="btn btn--pri btn--sm" onClick={() => open({ kind: 'rule' })}>
              <Icon name="plus" size={18} />
              {t('al.add')}
            </button>
          </header>
          {alerts.rules.length ? (
            <ul className="rules">
              {alerts.rules.map((r) => (
                <RuleCard key={r.id} rule={r} />
              ))}
            </ul>
          ) : (
            <p className="alsec__none">{t('al.none')}</p>
          )}
        </section>
      </div>

      <aside className="alside">
        <RemindersCard />
        <CarAlertsCard />
      </aside>
    </div>
  );
}

const FEED_ICON: Record<FeedItem['kind'], IconName> = { close: 'clock', near: 'gauge', over: 'gavel', match: 'search' };

function FeedRow({ item, now, isNew }: { item: FeedItem; now: number; isNew: boolean }) {
  const { t, f } = useApp();
  const c = item.car;
  const v = isValued(c) ? c : null;
  const vars = {
    name: c.name,
    id: c.num,
    lot: lotText(c, t),
    price: c.hall ? t(priceKey(c)) : '',
    year: c.year ?? '',
    bid: f.aed(c.bid),
    max: v ? f.aed(v.maxBid) : '—',
    pct: v ? f.share(c.bid / Math.max(1, v.maxBid)) : '—',
    band: bandName(c, t),
    score: c.score ?? '—',
    n: Math.round((c.endsAt - item.at) / 60_000),
    rule: item.rule ? ruleName(item.rule, t) : '',
  };
  // A car of a live sale does not close: the reminder is for the start of its sale.
  const kind = item.kind === 'close' && c.hall ? 'hall' : item.kind;
  return (
    <li className={cx('feed__i', `is-${item.kind}`, isNew && 'is-new')}>
      <span className="feed__ic" aria-hidden="true">
        <Icon name={FEED_ICON[item.kind]} size={18} />
      </span>
      <div className="feed__body">
        <p className="feed__t">
          <a className="stretch" href={lotHref(c.id)}>
            {t(`fd.${kind}.t`, vars)}
          </a>
          {isNew && <span className="feed__new">{t('al.new')}</span>}
        </p>
        <p className="feed__d">{t(`fd.${kind}.d`, vars)}</p>
      </div>
      <time className="feed__at num" dateTime={new Date(item.at).toISOString()}>
        {ago(item.at, now, t, f)}
      </time>
    </li>
  );
}

function ago(at: number, now: number, t: T, f: Fmt): string {
  const m = Math.round((now - at) / 60_000);
  if (m < 1) return t('ago.now');
  if (m < 60) return t('ago.min', { n: m });
  if (m < 24 * 60) return t('ago.h', { n: Math.floor(m / 60) });
  return t('ago.day', { day: f.day(at), time: f.time(at) });
}

export function ruleName(r: AlertRule, t: T): string {
  if (!r.make) return t('al.anyMake');
  return r.model ? `${r.make} ${r.model}` : t('al.allModels', { make: r.make });
}

function criteriaOf(r: AlertRule, t: T, f: Fmt): string[] {
  const out: string[] = [];
  if (r.yearFrom) out.push(t('al.c.year', { y: r.yearFrom }));
  if (r.kmMax) out.push(t('al.c.km', { km: f.km(r.kmMax) }));
  if (r.budget) out.push(t('al.c.budget', { aed: f.aed(r.budget) }));
  if (r.gccOnly) out.push(t('al.c.gcc'));
  if (r.band === 'good') out.push(t('al.c.good'));
  if (r.band === 'fair') out.push(t('al.c.fair'));
  return out;
}

export function channelList(cs: Channel[], t: T): string {
  const names = CHANNELS.filter((c) => cs.includes(c)).map((c) => t(`ch.${c}`));
  if (names.length < 2) return names.join('');
  return t('ch.list', { a: names.slice(0, -1).join(t('ch.sep')), b: names[names.length - 1] });
}

function RuleCard({ rule, preview = false }: { rule: AlertRule; preview?: boolean }) {
  const { t, f, toggleRule, deleteRule, open } = useApp();
  const name = ruleName(rule, t);
  const found = matchesOf(rule);
  return (
    <li className={cx('rule', !rule.on && 'is-off')}>
      <header className="rule__head">
        <h3 className="rule__t">{name}</h3>
        <label className="switch">
          <span className="switch__t">{rule.on ? t('al.on') : t('al.off')}</span>
          <input type="checkbox" role="switch" checked={rule.on} onChange={() => toggleRule(rule.id)} aria-label={t('al.switch', { name })} />
        </label>
      </header>
      <ul className="rule__crit">
        {criteriaOf(rule, t, f).map((c) => (
          <li key={c} className="rtag num">
            {c}
          </li>
        ))}
      </ul>
      <p className="rule__by">
        <Icon name="bell" size={14} />
        {t('al.sendBy', { list: channelList(rule.channels, t) })}
      </p>
      <div className="rule__found">
        <p className="rule__n num">
          {found.length === 0 ? t('al.match0') : found.length === 1 ? t('al.match1') : t('al.matchN', { n: found.length })}
        </p>
        {found.length > 0 && (
          <ul className="rule__cars">
            {found.slice(0, 3).map((c) => (
              <MatchRow key={c.id} car={c} />
            ))}
          </ul>
        )}
      </div>
      {!preview && (
        <div className="rule__acts">
          <button type="button" className="btn btn--text btn--sm" aria-label={t('al.editAria', { name })} onClick={() => open({ kind: 'rule', rule })}>
            {t('al.edit')}
          </button>
          <button type="button" className="btn btn--text btn--sm rule__del" aria-label={t('al.deleteAria', { name })} onClick={() => deleteRule(rule.id)}>
            {t('al.delete')}
          </button>
        </div>
      )}
    </li>
  );
}

function MatchRow({ car }: { car: Car }) {
  const { t, f } = useApp();
  return (
    <li className="mrow">
      <a className="mrow__name" href={lotHref(car.id)}>
        <HouseMark house={car.house} />
        {car.name} {car.year}
      </a>
      <span className="mrow__lot num">{lotText(car, t)}</span>
      <span className="mrow__likely num">
        <span className="sr">{t('v.maxBid')}: </span>
        {isValued(car) ? f.aedK(car.maxBid) : '—'}
      </span>
      <span className={cx('mrow__score num', `is-${car.band}`)}>
        <BandIcon band={car.band} size={9} />
        {car.score ?? '–'}
        <span className="sr">{bandName(car, t)}</span>
      </span>
    </li>
  );
}

function RemindersCard() {
  const { t, alerts, setReminders } = useApp();
  const r = alerts.reminders;
  return (
    <section className="alcard" aria-labelledby="al-rem">
      <header>
        <h2 className="alcard__t" id="al-rem">
          {t('al.rem')}
        </h2>
        <p className="alcard__sub">{t('al.remSub')}</p>
      </header>
      <div className="alrow">
        <span className="alrow__l" id="al-before">
          {t('al.before')}
        </span>
        <div className="seg seg--fit" role="group" aria-labelledby="al-before">
          {BEFORE.map((b) => (
            <button key={b} type="button" aria-pressed={r.before === b} onClick={() => setReminders({ ...r, before: b })}>
              {b === 0 ? t('al.beforeOff') : b === 60 ? t('al.before60') : t('al.beforeN', { n: b })}
            </button>
          ))}
        </div>
      </div>
      <ul className="switches">
        {(['near', 'over', 'final'] as const).map((k) => (
          <li key={k}>
            <label className="switch switch--row">
              <span className="switch__t">{t(`al.${k}`)}</span>
              <input type="checkbox" role="switch" checked={r[k]} onChange={() => setReminders({ ...r, [k]: !r[k] })} />
            </label>
          </li>
        ))}
      </ul>
      <fieldset className="alby">
        <legend className="lbl">{t('al.remBy')}</legend>
        <ul className="checks checks--row">
          {CHANNELS.map((c) => (
            <li key={c}>
              <label>
                <input
                  type="checkbox"
                  checked={r.channels.includes(c)}
                  onChange={() => setReminders({ ...r, channels: r.channels.includes(c) ? r.channels.filter((x) => x !== c) : CHANNELS.filter((x) => x === c || r.channels.includes(x)) })}
                />
                <span>{t(`ch.${c}`)}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <a className="link alcard__more" href={messageHref('app')}>
        {t('ms.seeLink')}
      </a>
    </section>
  );
}

function CarAlertsCard() {
  const { t, f, alerts, toggleCarAlert } = useApp();
  const cars = alerts.cars.map((id) => CAR_BY_ID.get(id)).filter((c): c is Car => !!c);
  return (
    <section className="alcard" aria-labelledby="al-cars">
      <h2 className="alcard__t" id="al-cars">
        {t('al.cars')}
      </h2>
      {cars.length ? (
        <ul className="calerts">
          {cars.map((c) => (
            <li key={c.id}>
              <a className="calerts__name" href={lotHref(c.id)}>
                {c.name}
              </a>
              <span className="calerts__at num">{!isValued(c) || c.bid >= c.maxBid ? t('al.carFinal') : t('al.carAt', { aed: f.aedK(c.maxBid) })}</span>
              <button type="button" className="ib" aria-label={t('al.carRemove', { name: c.name })} onClick={() => toggleCarAlert(c.id)}>
                <Icon name="close" size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="alcard__none">{t('al.carsNone')}</p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- other plans: what Pro adds

function LockedAlerts() {
  const { t, f, account, open } = useApp();
  const founder = foundersLeft(account) > 0;
  return (
    <div className="wrap albody albody--lock">
      <section className="prolock" aria-labelledby="al-lock">
        <span className="prolock__ic" aria-hidden="true">
          <Icon name="bell" size={22} />
        </span>
        <div className="prolock__body">
          <h2 className="prolock__t" id="al-lock">
            {t('al.lockT')}
          </h2>
          <p className="prolock__d">{t('al.lockD')}</p>
          <ul className="ticks">
            {(['al.lock1', 'al.lock2', 'al.lock3'] as const).map((k) => (
              <li key={k}>
                <Icon name="check" size={18} />
                {t(k)}
              </li>
            ))}
          </ul>
          <div className="prolock__acts">
            <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'checkout', offer: { plan: 'pro', billing: 'month' } })}>
              {founder ? t('pro.founder', { aed: f.aed(PRICE.founder) }) : t('pro.choose', { aed: f.aed(PRICE.pro) })}
            </button>
            <a className="btn btn--line" href={PRICING_HREF}>
              {t('pro.plans')}
            </a>
          </div>
        </div>
      </section>

      <section className="alsec alpreview" aria-labelledby="al-prev">
        <div>
          <h2 className="alsec__t" id="al-prev">
            {t('al.preview')}
          </h2>
          <p className="alsec__sub">{t('al.previewD')}</p>
        </div>
        <div className="alpreview__in" inert>
          <ul className="rules">
            {DEFAULT_ALERTS.rules.map((r) => (
              <RuleCard key={r.id} rule={r} preview />
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
