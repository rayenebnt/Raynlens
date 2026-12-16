import { useState, type FormEvent } from 'react';
import { CAR_BY_ID, CARS, type Car } from '../lib/data';
import { SALES, type Sale } from '../lib/sales';
import { historyOf } from '../lib/history';
import { ACCOUNT_HREF, cx, emailOf, load, messageHref, PRICING_HREF, save, useApp } from '../lib/app';
import { PRICE } from '../lib/plans';
import { useEvery } from '../lib/time';
import type { Fmt, Key } from '../lib/i18n';
import { Icon } from '../components/bits';

// The Merchant space: a team of three accounts and the data export.
// Other plans see what Merchant adds, with the first rows of an export as a preview.

type What = 'sale' | 'watch' | 'hist';
type Format = 'csv' | 'xlsx';
interface Member { id: string; name: string; email: string; state: 'active' | 'invited'; at: number }
interface Done { id: string; what: What; format: Format; rows: number; at: number; by: string }

const DAY = 86_400_000;
const SEATS = 3;
const FORMAT: Record<Format, string> = { csv: 'CSV', xlsx: 'Excel' };
const WHATS: What[] = ['sale', 'watch', 'hist'];
const FILE: Record<What, string> = { sale: 'sale', watch: 'watchlist', hist: 'price-history' };

/** Every column of each file; the preview shows the first ones. */
const COLS: Record<What, Key[]> = {
  sale: ['col.lot', 'col.car', 'col.year', 'col.likely', 'col.max', 'col.profit', 'col.score', 'col.km', 'col.specs', 'col.bid', 'col.resale', 'col.costs', 'col.margin', 'col.band', 'col.conf', 'col.closes'],
  watch: ['col.lot', 'col.car', 'col.bid', 'col.max', 'col.room', 'col.closes', 'col.year', 'col.score'],
  hist: ['col.model', 'col.month', 'col.resale', 'col.hammer', 'col.sales'],
};
const SHOWN: Record<What, number> = { sale: 7, watch: 6, hist: 5 };

/** The sales whose catalogue is out: only those can be exported. */
const OPEN_SALES = SALES.filter((s) => s.catalogue <= 0);
const BY_LOT = [...CARS].sort((a, b) => a.id.localeCompare(b.id));

/** The first cars of a sale's file. Today's sale has its own cars; the next ones reuse sample cars under other lots. */
function saleRows(sale: Sale): Car[] {
  if (sale.live) return BY_LOT.slice(0, 3);
  const from = (sale.day * 17) % (BY_LOT.length - 3);
  return BY_LOT.slice(from, from + 3).map((c, i) => ({ ...c, id: String(2000 + sale.day * 100 + i * 7 + 3).slice(-4) }));
}

function sampleTeam(now: number): Member[] {
  return [{ id: 'm1', name: 'Omar Haddad', email: 'omar@example.com', state: 'active', at: now - 41 * DAY }];
}
function sampleDone(now: number): Done[] {
  return [
    { id: 'x1', what: 'sale', format: 'xlsx', rows: SALES[0].cars, at: now - 3 * 3_600_000, by: 'me' },
    { id: 'x2', what: 'watch', format: 'csv', rows: 5, at: now - 26 * 3_600_000, by: 'Omar Haddad' },
    { id: 'x3', what: 'sale', format: 'csv', rows: 118, at: now - 4 * DAY, by: 'me' },
  ];
}

export function MerchantPage() {
  const { t, account } = useApp();
  const merchant = account.plan === 'merchant';
  const now = useEvery(60_000);
  const [team, setTeamState] = useState<Member[]>(() => load('raynlens.team', sampleTeam(Date.now())));
  const [done, setDoneState] = useState<Done[]>(() => load('raynlens.exports', sampleDone(Date.now())));
  const setTeam = (m: Member[]) => {
    setTeamState(m);
    save('raynlens.team', m);
  };
  const setDone = (d: Done[]) => {
    setDoneState(d);
    save('raynlens.exports', d);
  };
  const month = new Date(now).getMonth();
  const thisMonth = done.filter((d) => new Date(d.at).getMonth() === month && now - d.at < 32 * DAY).length;

  return (
    <main id="main" className="mcp">
      <section className="shead" aria-labelledby="page-title">
        <div className="wrap shead__in">
          <div className="shead__title">
            <p className="kicker">
              <span className="protag">{t('plan.merchant')}</span>
            </p>
            <h1 id="page-title" tabIndex={-1}>
              {t('mc.title')}
            </h1>
            <p className="cal__lead">{t('mc.lead')}</p>
          </div>
          {merchant && (
            <dl className="stats">
              <div>
                <dt className="lbl">{t('mc.seats')}</dt>
                <dd className="num">
                  {/* "2/3" reads left to right in every language */}
                  <bdi dir="ltr">
                    {1 + team.length}
                    <small>/{SEATS}</small>
                  </bdi>
                </dd>
              </div>
              <div>
                <dt className="lbl">{t('mc.exportsN')}</dt>
                <dd className="num">{thisMonth}</dd>
              </div>
            </dl>
          )}
        </div>
      </section>
      {merchant ? (
        <div className="wrap albody">
          <div className="almain">
            <Exporter onDone={(d) => setDone([d, ...done])} />
          </div>
          <aside className="alside">
            <TeamCard team={team} setTeam={setTeam} />
            <RecentCard done={done} />
            <AutoCard />
            <section className="alcard" aria-label={t('mc.billing')}>
              <a className="arow" href={ACCOUNT_HREF}>
                <Icon name="card" size={18} />
                <span>{t('mc.billing')}</span>
                <Icon name="right" size={16} />
              </a>
            </section>
          </aside>
        </div>
      ) : (
        <LockedMerchant />
      )}
    </main>
  );
}

// ---------------------------------------------------------------- export

function rowsOf(what: What, sale: Sale, watched: ReadonlySet<string>): number {
  if (what === 'sale') return sale.cars;
  const cars = [...watched].map((id) => CAR_BY_ID.get(id)).filter((c): c is Car => !!c);
  if (what === 'watch') return cars.length;
  return new Set(cars.map((c) => `${c.make} ${c.model}`)).size * 12;
}

function Exporter({ onDone }: { onDone(d: Done): void }) {
  const { t, f, watched, say } = useApp();
  const [what, setWhat] = useState<What>('sale');
  const [saleId, setSaleId] = useState(OPEN_SALES[0].id);
  const [format, setFormat] = useState<Format>('xlsx');
  const sale = OPEN_SALES.find((s) => s.id === saleId) ?? OPEN_SALES[0];
  const rows = rowsOf(what, sale, watched);

  const go = () => {
    const day = new Date().toISOString().slice(0, 10);
    const file = `raynlens-${FILE[what]}-${day}.${format}`;
    onDone({ id: `x${Date.now()}`, what, format, rows, at: Date.now(), by: 'me' });
    say(t('mc.done', { file }));
  };

  return (
    <section className="alsec" aria-labelledby="mc-x">
      <div>
        <h2 className="alsec__t" id="mc-x">
          {t('mc.xT')}
        </h2>
        <p className="alsec__sub">{t('mc.xSub')}</p>
      </div>
      <div className="acard xp">
        <fieldset className="xp__what">
          <legend className="lbl">{t('mc.what')}</legend>
          {WHATS.map((w) => (
            <label key={w} className={cx('xopt', what === w && 'is-on')}>
              <input type="radio" name="xp-what" value={w} checked={what === w} onChange={() => setWhat(w)} />
              <span className="xopt__t">{t(`mc.w.${w}`)}</span>
              <span className="xopt__d">{w === 'watch' ? t('mc.w.watchD', { n: watched.size }) : t(`mc.w.${w}D`)}</span>
            </label>
          ))}
        </fieldset>

        <div className="xp__opts">
          {what === 'sale' && (
            <div className="field xp__sale">
              <label className="field__l" htmlFor="xp-sale">
                {t('mc.sale')}
              </label>
              <span className="sel">
                <select id="xp-sale" value={sale.id} onChange={(e) => setSaleId(e.target.value)}>
                  {OPEN_SALES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {t('mc.saleOpt', { day: s.live ? t('cal.today') : saleDay(s, f), kind: t(`kind.${s.kind}`), n: f.num(s.cars) })}
                    </option>
                  ))}
                </select>
                <Icon name="down" size={16} />
              </span>
              <small className="field__h">{t('mc.saleNote')}</small>
            </div>
          )}
          <div className="field">
            <span className="field__l" id="xp-format">
              {t('mc.format')}
            </span>
            <div className="seg seg--fit" role="group" aria-labelledby="xp-format">
              {(['xlsx', 'csv'] as const).map((x) => (
                <button key={x} type="button" aria-pressed={format === x} onClick={() => setFormat(x)}>
                  {FORMAT[x]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Preview what={what} sale={sale} rows={rows} />

        <div className="xp__go">
          <button type="button" className="btn btn--pri" disabled={!rows} onClick={go}>
            <Icon name="download" size={18} />
            {t('mc.go', { n: f.num(rows), format: FORMAT[format] })}
          </button>
          <p className="dlg__note">{t('mc.proto')}</p>
        </div>
      </div>
    </section>
  );
}

/** Today · Thu 17 Dec */
function saleDay(s: Sale, f: Fmt): string {
  return f.day(Date.now() + s.day * DAY);
}

function Preview({ what, sale, rows }: { what: What; sale: Sale; rows: number }) {
  const { t, f, watched } = useApp();
  const now = useEvery(60_000);
  const cols = COLS[what].slice(0, SHOWN[what]);
  let body: string[][] = [];
  if (what === 'sale') {
    body = saleRows(sale).map((c) => [c.id, c.name, String(c.year), f.num(c.likely), f.num(c.maxBid), f.signed(c.profit), String(c.score)]);
  } else {
    const cars = [...watched]
      .map((id) => CAR_BY_ID.get(id))
      .filter((c): c is Car => !!c)
      .sort((a, b) => a.endsAt - b.endsAt);
    if (what === 'watch') {
      body = cars.slice(0, 3).map((c) => [c.id, c.name, f.num(c.bid), f.num(c.maxBid), f.signed(c.maxBid - c.bid), f.time(c.endsAt)]);
    } else if (cars[0]) {
      const car = cars[0];
      body = historyOf(car, now)
        .slice(-3)
        .reverse()
        .map((m) => [`${car.make} ${car.model}`, f.monthYear(m.ms), f.num(m.resale), f.num(m.hammer), String(m.sales)]);
    }
  }
  const numeric = (k: Key) => !['col.lot', 'col.car', 'col.model', 'col.month'].includes(k);
  const all = COLS[what].map((k) => t(k)).join(t('ch.sep'));

  return (
    <div className="xprev">
      <p className="lbl">{t('mc.prev', { n: f.num(rows) })}</p>
      <div className="xprev__scroll" tabIndex={0} role="region" aria-label={t('mc.prev', { n: f.num(rows) })}>
        <table className="xprev__tbl">
          <thead>
            <tr>
              {cols.map((k) => (
                <th key={k} scope="col" className={cx(numeric(k) && 'is-num')}>
                  {t(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j} className={cx(numeric(cols[j]) && 'is-num num', cols[j] === 'col.car' && 'is-car')}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="xprev__cols">
        {t('mc.cols', { n: COLS[what].length, list: all })} {t('mc.aed')}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- the side column

function initials(s: string): string {
  const parts = s.split(/[\s@.]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (s.includes('@') ? '' : (parts[1]?.[0] ?? ''))).toUpperCase();
}

function TeamCard({ team, setTeam }: { team: Member[]; setTeam(m: Member[]): void }) {
  const { t, f, account, say } = useApp();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<Key | null>(null);
  const used = 1 + team.length;
  const own = emailOf(account).toLowerCase();

  const invite = (e: FormEvent) => {
    e.preventDefault();
    const v = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setError('mc.bad');
    if (v === own || team.some((m) => m.email === v)) return setError('mc.dup');
    setTeam([...team, { id: `m${Date.now()}`, name: '', email: v, state: 'invited', at: Date.now() }]);
    setEmail('');
    setError(null);
    say(t('mc.invited', { email: v }));
  };

  return (
    <section className="alcard" aria-labelledby="mc-team">
      <header>
        <h2 className="alcard__t" id="mc-team">
          {t('mc.teamT')}
        </h2>
        <p className="alcard__sub">{t('mc.teamSub', { n: used })}</p>
      </header>
      <div className="seats" aria-hidden="true">
        {Array.from({ length: SEATS }, (_, i) => (
          <i key={i} className={cx(i < used && 'is-on')} />
        ))}
      </div>
      <ul className="team">
        <li>
          <span className="team__av is-me" aria-hidden="true">
            <Icon name="user" size={18} />
          </span>
          <span className="team__who">
            <b>{t('mc.you')}</b>
            <small>{emailOf(account)}</small>
          </span>
          <span className="team__role">{t('mc.owner')}</span>
        </li>
        {team.map((m) => (
          <li key={m.id}>
            <span className={cx('team__av', m.state === 'invited' && 'is-invited')} aria-hidden="true">
              {initials(m.name || m.email)}
            </span>
            <span className="team__who">
              <b>{m.name || m.email}</b>
              <small>{m.state === 'active' ? t('mc.member', { date: f.long(m.at) }) : t('mc.invitedOn', { date: f.long(m.at) })}</small>
            </span>
            <span className="team__acts">
              {m.state === 'invited' && (
                <button type="button" className="btn btn--text btn--sm" aria-label={t('mc.resendAria', { email: m.email })} onClick={() => say(t('mc.resent', { email: m.email }))}>
                  {t('mc.resend')}
                </button>
              )}
              <button
                type="button"
                className="btn btn--text btn--sm btn--quiet"
                aria-label={m.state === 'active' ? t('mc.removeAria', { name: m.name }) : t('mc.cancelInvAria', { email: m.email })}
                onClick={() => {
                  setTeam(team.filter((x) => x.id !== m.id));
                  say(m.state === 'active' ? t('mc.removed', { name: m.name }) : t('mc.invCancelled'));
                }}
              >
                {m.state === 'active' ? t('mc.remove') : t('mc.cancelInv')}
              </button>
            </span>
          </li>
        ))}
      </ul>
      {used < SEATS ? (
        <form className="team__inv" onSubmit={invite} noValidate>
          <label className="field" htmlFor="mc-email">
            <span className="field__l">{t('mc.invite')}</span>
            <input
              id="mc-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder={t('mc.invitePh')}
              value={email}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'mc-err' : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
            />
          </label>
          <button type="submit" className="btn btn--line">
            {t('mc.inviteBtn')}
          </button>
          {error && (
            <p className="fielderr" id="mc-err" role="alert">
              {t(error)}
            </p>
          )}
        </form>
      ) : (
        <p className="alcard__none">{t('mc.full')}</p>
      )}
      <p className="dlg__note">{t('mc.teamNote')}</p>
      <a className="link alcard__more" href={messageHref('invite')}>
        {t('ms.seeMail')}
      </a>
    </section>
  );
}

function RecentCard({ done }: { done: Done[] }) {
  const { t, f, say } = useApp();
  return (
    <section className="alcard" aria-labelledby="mc-recent">
      <h2 className="alcard__t" id="mc-recent">
        {t('mc.recent')}
      </h2>
      {done.length ? (
        <ul className="xrecent">
          {done.slice(0, 5).map((d) => (
            <li key={d.id}>
              <span className="xrecent__ic" aria-hidden="true">
                <Icon name="doc" size={18} />
              </span>
              <span className="xrecent__t">
                <b>{t(`mc.w.${d.what}`)}</b>
                <small>
                  {t('mc.recentRow', { rows: f.num(d.rows), format: FORMAT[d.format] })} · {d.by === 'me' ? t('mc.you') : d.by} · {f.day(d.at)}
                </small>
              </span>
              <button
                type="button"
                className="ib"
                aria-label={t('mc.againAria', { what: t(`mc.w.${d.what}`), day: f.day(d.at) })}
                onClick={() => say(t('mc.againToast'))}
              >
                <Icon name="download" size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="alcard__none">{t('mc.recentNone')}</p>
      )}
    </section>
  );
}

function AutoCard() {
  const { t, say } = useApp();
  const [on, setOn] = useState(() => load('raynlens.autoExport', false));
  return (
    <section className="alcard" aria-labelledby="mc-auto">
      <h2 className="alcard__t" id="mc-auto">
        {t('mc.autoT')}
      </h2>
      <ul className="switches">
        <li>
          <label className="switch switch--row">
            <span className="switch__t">
              {t('mc.auto')}
              <small>{t('mc.autoD')}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={on}
              onChange={() => {
                setOn(!on);
                save('raynlens.autoExport', !on);
                say(t(on ? 'mc.autoOff' : 'mc.autoOn'));
              }}
            />
          </label>
        </li>
      </ul>
      <a className="link alcard__more" href={messageHref('export')}>
        {t('ms.seeMail')}
      </a>
    </section>
  );
}

// ---------------------------------------------------------------- other plans: what Merchant adds

function LockedMerchant() {
  const { t, f, open } = useApp();
  return (
    <div className="wrap albody albody--lock">
      <section className="prolock" aria-labelledby="mc-lock">
        <span className="prolock__ic" aria-hidden="true">
          <Icon name="users" size={22} />
        </span>
        <div className="prolock__body">
          <h2 className="prolock__t" id="mc-lock">
            {t('mc.lockT')}
          </h2>
          <p className="prolock__d">{t('mc.lockD')}</p>
          <ul className="ticks">
            {(['pl.merchant.f2', 'pl.merchant.f3', 'pl.merchant.f1'] as const).map((k) => (
              <li key={k}>
                <Icon name="check" size={18} />
                {t(k)}
              </li>
            ))}
          </ul>
          <div className="prolock__acts">
            <button type="button" className="btn btn--pri" onClick={() => open({ kind: 'checkout', offer: { plan: 'merchant', billing: 'month' } })}>
              {t('mc.lockGo', { aed: f.aed(PRICE.merchant) })}
            </button>
            <a className="btn btn--line" href={PRICING_HREF}>
              {t('pro.plans')}
            </a>
          </div>
        </div>
      </section>
      <section className="alsec" aria-labelledby="mc-prev">
        <div>
          <h2 className="alsec__t" id="mc-prev">
            {t('mc.preview')}
          </h2>
          <p className="alsec__sub">{t('mc.previewD')}</p>
        </div>
        <div className="acard" inert>
          <Preview what="sale" sale={SALES[0]} rows={SALES[0].cars} />
        </div>
      </section>
    </div>
  );
}

