import { useEffect, useState } from 'react';
import { CAR_BY_ID, isOpen, maxBidOf, type Car } from '../lib/data';
import { cx, isPro, lotHref, messageHref, PRICING_HREF, useApp } from '../lib/app';
import { BEFORE, CHANNELS, DEFAULT_ALERTS, feedOf, matchesOf, type AlertRule, type Channel, type FeedItem } from '../lib/alerts';
import { hasCriteria, type Criteria } from '../lib/criteria';
import { foundersLeft, PRICE } from '../lib/plans';
import { useEvery } from '../lib/time';
import type { Fmt, T } from '../lib/i18n';
import { HouseMark, Icon, More, VerdictTag, type IconName } from '../components/bits';
import { Locked } from '../components/lock';
import { bandName, houseShort, inHall, lotText, priceKey } from '../lib/house';

// Alerts (Pro): the latest messages, the saved searches, and the reminders on followed cars. The alert on « Mes critères »
// comes first among the searches; with criteria saved and no such alert yet, a card offers it.
// Other plans see what Pro adds, with the sample searches of a Pro account as a preview, their figures hidden.

/** The latest alerts in view; the older ones behind « Voir ». */
const FEED_SHOWN = 3;

export function Alerts() {
  const { t, account } = useApp();
  const pro = isPro(account.plan);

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
        </div>
      </section>
      {pro ? <ProAlerts /> : <LockedAlerts />}
    </main>
  );
}

// ---------------------------------------------------------------- Pro

function ProAlerts() {
  const { t, alerts, watched, alertsSeen, markAlertsSeen, open, criteria } = useApp();
  const now = useEvery(60_000);
  // Read before marking them seen, so this visit still shows which ones are new.
  const [seenAt] = useState(alertsSeen);
  useEffect(() => markAlertsSeen(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const feed = feedOf(alerts, watched, now, criteria);
  const rules = [...alerts.rules].sort((a, b) => Number(b.mine) - Number(a.mine));
  const offer = hasCriteria(criteria) && !alerts.rules.some((r) => r.mine);

  return (
    <div className="wrap albody">
      <div className="almain">
        <section className="alsec" aria-labelledby="al-recent">
          <h2 className="alsec__t" id="al-recent">
            {t('al.recent')}
          </h2>
          {feed.length ? (
            <>
              <ul className="feed">
                {feed.slice(0, FEED_SHOWN).map((item) => (
                  <FeedRow key={item.id} item={item} now={now} isNew={item.at > seenAt} />
                ))}
              </ul>
              {feed.length > FEED_SHOWN && (
                <More label={t('al.moreN', { n: feed.length - FEED_SHOWN })}>
                  <ul className="feed">
                    {feed.slice(FEED_SHOWN).map((item) => (
                      <FeedRow key={item.id} item={item} now={now} isNew={item.at > seenAt} />
                    ))}
                  </ul>
                </More>
              )}
            </>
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
          {offer && <MineOffer />}
          {rules.length ? (
            <ul className="rules">
              {rules.map((r) => (
                <RuleCard key={r.id} rule={r} />
              ))}
            </ul>
          ) : (
            !offer && <p className="alsec__none">{t('al.none')}</p>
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
  // With no price yet too: its max bid is known, its bid is not.
  const max = maxBidOf(c);
  const vars = {
    name: c.name,
    id: c.num,
    lot: lotText(c, t),
    house: houseShort(c.house, t),
    price: c.hall ? t(priceKey(c)) : '',
    year: c.year ?? '',
    bid: c.bid > 0 ? f.aed(c.bid) : '—',
    max: max !== null && max > 0 ? f.aed(max) : '—',
    pct: max !== null ? f.share(c.bid / Math.max(1, max)) : '—',
    band: bandName(c, t),
    n: Math.round((c.endsAt - item.at) / 60_000),
    rule: item.rule ? ruleName(item.rule, t) : '',
  };
  // A car of a live sale does not close: the reminder is for the start of its sale. A car that leaves no profit at any
  // bid says so, rather than naming a max bid of nothing.
  const kind = item.kind === 'close' && c.hall ? (inHall(c.house) ? 'hall' : 'turn') : item.kind === 'over' && max !== null && max <= 0 ? 'overNone' : item.kind;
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
  if (r.mine) return t('mine.title');
  if (!r.make) return t('al.anyMake');
  return r.model ? `${r.make} ${r.model}` : t('al.allModels', { make: r.make });
}

/** « Dubai or Sharjah »: the places of a search, in a line. */
const orList = (names: string[], t: T) =>
  names.length < 2 ? names.join('') : t('al.or', { a: names.slice(0, -1).join(t('ch.sep')), b: names[names.length - 1] });

function criteriaOf(r: AlertRule, t: T, f: Fmt): string[] {
  const out: string[] = [];
  if (r.yearFrom) out.push(t('al.c.year', { y: r.yearFrom }));
  if (r.kmMax) out.push(t('al.c.km', { km: f.km(r.kmMax) }));
  if (r.budget) out.push(t('al.c.budget', { aed: f.aed(r.budget) }));
  if (r.cities.length) out.push(t('al.c.place', { list: orList(r.cities.map((c) => t(`city.${c}`)), t) }));
  if (r.gccOnly) out.push(t('al.c.gcc'));
  return [...out, ...bandOf(r, t)];
}

const bandOf = (r: AlertRule, t: T): string[] => (r.band === 'good' ? [t('al.c.good')] : r.band === 'fair' ? [t('al.c.fair')] : []);

/** The saved criteria as the tags of a search: makes first, then the budget (the bid of the moment) and the place. */
function mineTags(c: Criteria, t: T, f: Fmt): string[] {
  const out: string[] = [];
  if (c.makes.length) out.push(c.makes.length > 3 ? `${c.makes.slice(0, 3).join(t('ch.sep'))} ${t('al.c.more', { n: c.makes.length - 3 })}` : c.makes.join(t('ch.sep')));
  if (c.budgetMax != null) out.push(t('al.c.bid', { aed: f.aed(c.budgetMax) }));
  if (c.cities.length) out.push(t('al.c.place', { list: orList(c.cities.map((x) => t(`city.${x}`)), t) }));
  if (c.houses.length) out.push(c.houses.map((h) => houseShort(h, t)).join(t('ch.sep')));
  if (c.yearMin != null) out.push(t('al.c.year', { y: c.yearMin }));
  if (c.kmMax != null) out.push(t('al.c.km', { km: f.km(c.kmMax) }));
  if (c.gccOnly) out.push(t('al.c.gcc'));
  return out;
}

/** With criteria saved and no alert on them yet: the alert in one click. */
function MineOffer() {
  const { t, f, criteria, alertMine } = useApp();
  return (
    <div className="mineoffer">
      <span className="mineoffer__ic" aria-hidden="true">
        <Icon name="bell" size={20} />
      </span>
      <div className="mineoffer__body">
        <h3 className="rule__t">{t('mine.alertT')}</h3>
        <p className="mineoffer__d">{t('mine.alertD')}</p>
        <ul className="rule__crit">
          {mineTags(criteria, t, f).map((c) => (
            <li key={c} className="rtag num">
              {c}
            </li>
          ))}
        </ul>
      </div>
      <button type="button" className="btn btn--pri btn--sm" onClick={alertMine}>
        <Icon name="bell" size={16} />
        {t('mine.alert')}
      </button>
    </div>
  );
}

export function channelList(cs: Channel[], t: T): string {
  const names = CHANNELS.filter((c) => cs.includes(c)).map((c) => t(`ch.${c}`));
  if (names.length < 2) return names.join('');
  return t('ch.list', { a: names.slice(0, -1).join(t('ch.sep')), b: names[names.length - 1] });
}

function RuleCard({ rule, preview = false }: { rule: AlertRule; preview?: boolean }) {
  const { t, f, toggleRule, deleteRule, open, criteria } = useApp();
  const name = ruleName(rule, t);
  const found = matchesOf(rule, criteria);
  const tags = rule.mine ? [...mineTags(criteria, t, f), ...bandOf(rule, t)] : criteriaOf(rule, t, f);
  return (
    <li className={cx('rule', rule.mine && 'rule--mine', !rule.on && 'is-off')}>
      <header className="rule__head">
        <h3 className="rule__t">
          {rule.mine && <Icon name="sliders" size={16} />}
          {name}
        </h3>
        <label className="switch">
          <span className="switch__t">{rule.on ? t('al.on') : t('al.off')}</span>
          <input type="checkbox" role="switch" checked={rule.on} onChange={() => toggleRule(rule.id)} aria-label={t('al.switch', { name })} />
        </label>
      </header>
      {tags.length > 0 && (
        <ul className="rule__crit">
          {tags.map((c) => (
            <li key={c} className="rtag num">
              {c}
            </li>
          ))}
        </ul>
      )}
      {rule.mine && !hasCriteria(criteria) && (
        <p className="rule__empty">
          {t('mine.alertEmpty')}{' '}
          <button type="button" className="link" onClick={() => open({ kind: 'mine' })}>
            {t('mine.choose')}
          </button>
        </p>
      )}
      <p className="rule__by">
        <Icon name="bell" size={14} />
        {t('al.sendBy', { list: channelList(rule.channels, t) })}
      </p>
      <div className="rule__found">
        <p className="rule__n num">
          {found.length === 0 ? t('al.match0') : found.length === 1 ? t('al.match1') : t('al.matchN', { n: f.num(found.length) })}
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

/** A car a search found: its name, and its verdict with the max bid. */
function MatchRow({ car }: { car: Car }) {
  return (
    <li className="mrow">
      <a className="mrow__name" href={lotHref(car.id)}>
        <HouseMark house={car.house} />
        {car.name} {car.year}
      </a>
      <VerdictTag car={car} />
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
        {(['passing', 'near', 'over', 'final'] as const).map((k) => (
          <li key={k}>
            <label className="switch switch--row">
              <span className="switch__t">
                {t(`al.${k}`)}
                {k === 'passing' && <small>{t('al.passingD')}</small>}
              </span>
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
  const now = useEvery(15_000);
  const cars = alerts.cars.map((id) => CAR_BY_ID.get(id)).filter((c): c is Car => !!c);
  const at = (c: Car) => {
    const max = maxBidOf(c) ?? 0;
    return !isOpen(c, now) ? t('list.closed') : c.bid >= max ? t('al.carFinal') : t('al.carAt', { aed: f.aed(max) });
  };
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
              <span className="calerts__at num">{at(c)}</span>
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
          <Locked on>
            <ul className="rules">
              {DEFAULT_ALERTS.rules.map((r) => (
                <RuleCard key={r.id} rule={r} preview />
              ))}
            </ul>
          </Locked>
        </div>
      </section>
    </div>
  );
}
