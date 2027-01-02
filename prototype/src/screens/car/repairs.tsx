// What a car needs repaired, by part of the car: on its page (RepairsBlock), in the sum of the extension's side panel (sum.tsx)
// and in the live card (screens/Run.tsx). A part of the car gives what its repairs come to and names the dearest; it opens on
// each of them.

import { Fragment, type ReactNode } from 'react';
import { useApp } from '../../lib/app';
import { heavyOf, heavySay, ifHardHit, isRough, wholeOf, type Car, type CarDetails } from '../../lib/data';
import { usePageOf } from '../../lib/details';
import { houseShort, listOnly } from '../../lib/house';
import type { Fmt } from '../../lib/fmt';
import type { T } from '../../lib/i18n';
import { byFamily, isRepairOp, usualParts, type RepairFamily, type RepairOp } from '../../lib/repair-ops';
import type { RepairLine, Repairs, Said as SaidOf, Seen, SeenHit, UsualRepair } from '../../lib/snapshot';
import { Icon, Out } from '../../components/bits';
import { Hide, Tpl } from '../../components/lock';
import { heavyWords, SiteWord } from './words';

const ABOUT = '≈\u00a0';

/** A repair in the reader's language; one this version does not know is another repair. */
export const repairName = (t: T, op: RepairOp) => t(isRepairOp(op) ? `rp.op.${op}` : 'rp.op.other');
/** Its short name: what stands before the colon of the whole one ("New bumper: painted and fitted"). */
const shortName = (t: T, op: RepairOp) => repairName(t, op).split(/\s*:/)[0]!;

/** How many: ×4, ×1–3; nothing for one. */
const unitsOf = ([lo, hi]: [number, number]) => (hi <= 1 ? '' : lo > 0 && lo < hi ? `×${lo}–${hi}` : `×${hi}`);
/** A repair, and how many when that is sure: "Tyres ×4", the number left to right in Arabic too. */
const inShort = (t: T, l: RepairLine) => {
  const units = l.odds === undefined && l.qty[0] === l.qty[1] ? unitsOf(l.qty) : '';
  return shortName(t, l.op) + (units && `\u00a0\u2066${units}\u2069`);
};

/** The dearest repairs a part of the car names before it is opened, the others being a number; and the parts the rarer ones are of. */
const NAMED = 3;
const inBrief = (names: string[]) => [...names.slice(0, NAMED), ...(names.length > NAMED ? [`+${names.length - NAMED}`] : [])].join(' · ');

/** The places a hit its photos show is told for: a newer server may tell of another one. */
const PLACES: readonly string[] = ['front', 'rear', 'side', 'roof'];
/** A hit its photos show: "hard hit at the front". */
const hitText = (t: T, { place, force, n = 1 }: SeenHit) => t(`ph.${place === 'side' && n > 1 ? 'sides' : place}.${force}`);
/** All they show of a hit, the hard ones first; or that they show none. */
export function seenText(s: Seen, t: T, f: Fmt): string {
  const hits = s.hits.filter((h) => PLACES.includes(h.place)).sort((a, b) => Number(b.force === 'hard') - Number(a.force === 'hard'));
  const all = [...hits.map((h) => hitText(t, h)), ...(s.airbags ? [t('ph.airbags')] : [])];
  return all.length ? f.list(all) : t(s.marks ? 'ph.marks' : 'ph.none');
}

/** What the photos of a car show, and how many were looked at, in a line. Nothing for a car whose photos were not. */
export function SeenIn({ r }: { r: Pick<Repairs, 'seen'> }) {
  const { t, f } = useApp();
  return r.seen ? (
    <p className="seen">
      <Tpl text={t('ph.line', { n: r.seen.photos, what: '{what}' })} parts={{ what: <b>{seenText(r.seen, t, f)}</b> }} />
    </p>
  ) : null;
}

/** Why its photos call for a repair: its part is seen damaged, or the hit it goes with. */
function seenWhy(t: T, see = ''): string {
  const [place = '', force] = see.split(':');
  return force && PLACES.includes(place) ? t('ph.goes', { hit: hitText(t, { place, force } as SeenHit) }) : t(see === 'airbags' ? 'ph.bags' : 'ph.part');
}

/** What the report or the house says, that calls for a repair or not: an inspector's words in English as written, after the item they
 *  are about; a house's in the reader's language, after our label. */
function Said({ code, item, words }: SaidOf) {
  const { t, lang } = useApp();
  if (code === 'keys') return <span className="said">{t('rp.said.keys')}</span>;
  if (!words) return null;
  if (code === 'damage' || code === 'state' || code === 'usual')
    return (
      <span className="said">
        <b>{t(`rp.said.${code}`)}</b> <SiteWord lang={lang} value={words} />
      </span>
    );
  return (
    <span className="said" lang="en" dir="ltr">
      {item && <b>{item}</b>} {words}
    </span>
  );
}

/** Why a repair is there. The damage a house declares is said once, above all it calls for; so is what its photos show of several parts. */
function Why({ line }: { line: RepairLine }) {
  const { t } = useApp();
  if (!line.said.length) return <span className="said">{t(line.op === 'diagnosis' ? 'rp.diagWhy' : 'rp.with')}</span>;
  const seen = [...new Set(line.said.filter((x) => x.code === 'photo').map((x) => seenWhy(t, x.see)))];
  return (
    <>
      {line.said.map((x, i) => x.code !== 'damage' && x.code !== 'photo' && <Said key={`${x.code}-${i}`} {...x} />)}
      {seen.map((words) => (
        <span className="said" key={words}>
          {words}
        </span>
      ))}
    </>
  );
}

/** A part of the car: its name, its dearest repairs, what they come to; it opens on each of them. */
function Part({ name, brief, cost, about, children }: { name: string; brief: string; cost: number; about: string; children: ReactNode }) {
  const { f } = useApp();
  return (
    <details className="rpart">
      <summary>
        <Icon name="down" size={16} />
        <span className="rpart__n">
          <b>{name}</b>
          <small>{brief}</small>
        </span>
        <b className="rpart__v num">
          <Hide>{about + f.aed(cost)}</Hide>
        </b>
      </summary>
      <ul className="rpart__all">{children}</ul>
    </details>
  );
}

/** Repairs known of this very car, one by one. `full`: with why each is there, and its range. */
function Lines({ lines, about, full }: { lines: RepairLine[]; about: string; full: boolean }) {
  const { t, f } = useApp();
  return (
    <>
      {lines.map((l) => (
        <li key={`${l.op}-${l.kind}`}>
          <span className="rpart__n">
            {repairName(t, l.op)}{' '}
            {unitsOf(l.qty) && (
              <span className="num muted" dir="ltr">
                {unitsOf(l.qty)}
              </span>
            )}
            {full && <Why line={l} />}
            {l.odds !== undefined && (
              <small>
                <Tpl text={t('rp.unsure', { pct: f.share(l.odds), aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(l.full ?? l.high)}</Hide> }} />
              </small>
            )}
          </span>
          <span className="rpart__v num">
            <Hide>{about + f.aed(l.cost)}</Hide>
            {full && l.odds === undefined && l.low < l.high && (
              <small>
                <Hide>{f.num(l.low)}</Hide> – <Hide>{f.num(l.high)}</Hide>
              </small>
            )}
          </span>
        </li>
      ))}
    </>
  );
}

/** Repairs cars like it usually need: what each counts for, its price times how often it is needed; then all the rarer ones, so that
 *  the lines come to the `total` they are under, with the parts of the car those are of (`rarer`). Without a total (half of the value of
 *  a car sold as a total loss), the first alone. */
function Usual({ of, total, rarer }: { of: UsualRepair[]; total: number | null; rarer: RepairFamily[] }) {
  const { t, f } = useApp();
  const { rows, rest } = usualParts(of, total ?? Infinity);
  return (
    <>
      {rows.map((u) => (
        <li key={u.op}>
          <span className="rpart__n">
            {repairName(t, u.op)}
            <small>
              <Tpl text={t('run.usualOf', { n: u.inTen, aed: '{aed}' })} parts={{ aed: <Hide>{f.aed(u.cost)}</Hide> }} />
            </small>
          </span>
          <span className="rpart__v num">
            <Hide>{ABOUT + f.aed(u.adds)}</Hide>
          </span>
        </li>
      ))}
      {total !== null && rest > 0 && (
        <li>
          <span className="rpart__n">
            {t('run.usualRest')}
            {rarer.length > 0 && <small>{rarer.map((x) => t(`rp.fam.${x}`)).join(' · ')}</small>}
          </span>
          <span className="rpart__v num">
            <Hide>{ABOUT + f.aed(rest)}</Hide>
          </span>
        </li>
      )}
    </>
  );
}

/** What its repairs that are not counted come to: of a car whose damage is not known yet, those known all the same. */
export const othersOf = (r: Repairs): number => (r.unread ? (r.parts?.own.other ?? 0) : (r.other?.cost ?? 0));

/**
 * A car whose damage is not known yet: what is counted for it meanwhile, in one line, and the way to its page at its house, which says what
 * is wrong with it. It is counted as an average car: what such a car needs is not what this one does, so nothing of it is listed.
 */
export function NotKnown({ car, r }: { car: Car; r: Repairs }) {
  const { t, f } = useApp();
  const page = usePageOf(car);
  const house = houseShort(car.house, t);
  return (
    <div className="guess">
      <p>
        <Tpl
          text={t(r.unread === 'house' ? 'rp.unread' : 'rp.unreadAge', { house, aed: '{aed}' })}
          parts={{
            aed: (
              <b className="num">
                <Hide>{ABOUT + f.aed(r.parts?.usual.cost ?? r.cost)}</Hide>
              </b>
            ),
          }}
        />
      </p>
      {page && !listOnly(car) && (
        <Out className="link" href={page}>
          {t('rp.seePage', { house })}
        </Out>
      )}
    </div>
  );
}

/**
 * Its house says where the car was hit, not how hard: that a light hit is counted, what a hard one would take, and the most to bid then.
 * Its photos tell which it is; once they were looked at, where they are not enough to. Nothing for a car without such a doubt.
 */
export function HitForce({ car, className }: { car: Car; className?: string }) {
  const { t, f } = useApp();
  const hard = ifHardHit(car);
  if (!hard) return null;
  const { repairs, maxBid } = hard;
  const end = maxBid === null ? 'none' : maxBid > 0 ? 'd' : 'no';
  const seen = car.repairs?.seen;
  // Hit under the car, where no photo shows it, when none of its ends and sides is left to see.
  const places = seen && f.list(seen.unseen?.length ? seen.unseen.map((p) => t(`ph.the.${p}`)) : [t('ph.the.under')]);
  const figure = (words: string) => (
    <b className="num">
      <Hide>{words}</Hide>
    </b>
  );
  return (
    <p className={className}>
      <Tpl
        text={t(places ? `ph.hit.${end}` : `w.hit.${end}`, { house: houseShort(car.house, t), places: places ?? '', aed: '{aed}', max: '{max}' })}
        parts={{ aed: figure(ABOUT + f.aed(repairs)), max: figure(f.aed(maxBid ?? 0)) }}
      />
    </p>
  );
}

/**
 * The repairs of a car: those the vehicle test asks for, which its costs count, or the `others`. By part of the car, the dearest
 * first; then, for a car without a report, what is usual at its age: alone when nothing else is known, its repairs are shown at once.
 * Those of a car sold as a total loss, or hit all over, make one group. Of a car whose damage is not known yet, only what is known all
 * the same (NotKnown says the rest).
 */
export function RepairParts({ r, others = false, full = false }: { r: Repairs; others?: boolean; full?: boolean }) {
  const { t } = useApp();
  const about = isRough(r) ? ABOUT : '';
  const here = (x: { other?: true }) => !!r.totalled || !!x.other === others;
  const lines = r.lines.filter(here);
  const usual = r.unread ? [] : (r.usual ?? []).filter(here);
  const { counted = [], others: apart = [] } = r.rarer ?? {};
  const rarer = (r.totalled ? [...new Set([...counted, ...apart])] : others ? apart : counted).slice(0, NAMED);
  if (!lines.length) {
    return usual.length > 0 ? (
      <ul className="rparts rpart__all">
        <Usual of={usual} total={r.totalled === 'half' ? null : others ? (r.other?.cost ?? 0) : r.cost} rarer={rarer} />
      </ul>
    ) : null;
  }
  const more = r.parts?.usual;
  const adds = !more ? 0 : r.totalled ? more.cost + more.other : others ? more.other : more.cost;
  return (
    <div className="rparts">
      {byFamily(lines).map((p) => (
        <Part key={p.family} name={t(`rp.fam.${p.family}`)} brief={inBrief(p.lines.map((l) => inShort(t, l)))} cost={p.cost} about={about}>
          <Lines lines={p.lines} about={about} full={full} />
        </Part>
      ))}
      {adds > 0 && usual.length > 0 && (
        <Part name={t('rp.usualAge')} brief={inBrief(usual.map((u) => shortName(t, u.op)))} cost={adds} about={about}>
          <Usual of={usual} total={adds} rarer={rarer} />
        </Part>
      )}
    </div>
  );
}

/**
 * What the car needs repaired, on its page: what the whole of it comes to, and where that comes from; then the repairs the vehicle
 * test asks for, which its costs count, and the others, told and not counted; last, the remarks that call for no repair. Damage no
 * price covers is said in place of an amount. Of a car sold as a total loss or hit all over: what is counted (collector's repairs.ts
 * totalLoss), then what its declared damage takes. Of a car whose damage is not known yet: what is counted, and why, alone.
 */
export function RepairsBlock({ car, d }: { car: Car; d: CarDetails }) {
  const { t, f, lang } = useApp();
  const house = houseShort(car.house, t);
  const heavy = heavyOf(car).length > 0;
  const r = heavy ? null : d.repairs;
  const about = isRough(r) ? ABOUT : '';
  const others = r ? othersOf(r) : 0;
  const damage = [...new Set([...(r?.seen?.declared ?? []), ...(r?.lines ?? []).flatMap((l) => l.said.filter((x) => x.code === 'damage').map((x) => x.words))])];
  return (
    <div className="blk rep" id="repairs">
      <div className="blk__head">
        <h3 className="lbl" id="rp-title" tabIndex={-1}>
          {t('rp.title')}
        </h3>
        <b className="blk__v num">{r ? <Hide>{about + f.aed(r.unread ? r.cost : wholeOf(r).cost)}</Hide> : '—'}</b>
      </div>
      {r?.unread ? (
        <NotKnown car={car} r={r} />
      ) : (
        <p className="blk__how">
          {heavy ? t(heavySay('from', heavyOf(car)), { words: heavyWords(car, lang), house }) : r ? <How car={car} r={r} /> : t('rp.unknown')}
        </p>
      )}
      {r && <SeenIn r={r} />}
      {damage.length > 0 && (
        <p className="said">
          <b>{t('rp.said.damage')}</b>{' '}
          {damage.map((words, i) => (
            <Fragment key={words}>
              {i > 0 && ' · '}
              <SiteWord lang={lang} value={words} />
            </Fragment>
          ))}
        </p>
      )}
      {r && r.risks.some((k) => k !== 'no_engine') && (
        <ul className="vnotes">
          {r.risks
            .filter((k) => k !== 'no_engine')
            .map((k) => (
              <li key={k}>{t(`rp.risk.${k}`)}</li>
            ))}
        </ul>
      )}
      {r?.totalled ? (
        <section aria-labelledby="rp-test">
          <h4 className="lbl rep__sub" id="rp-test">
            {t('rp.declared', { house })}
          </h4>
          <RepairParts r={r} full />
        </section>
      ) : r?.unread ? (
        <RepairParts r={r} full />
      ) : (
        r &&
        (r.cost > 0 || r.other) && (
          <section aria-labelledby="rp-test">
            <div className="blk__head rep__sub">
              <h4 className="lbl" id="rp-test">
                {t('rp.test')} <small>{t('rp.counted')}</small>
              </h4>
              <b className="blk__v num">
                <Hide>{(r.cost > 0 ? about : '') + f.aed(r.cost)}</Hide>
              </b>
            </div>
            <RepairParts r={r} full />
          </section>
        )
      )}
      {r && others > 0 && (
        <section className="rep__others" aria-labelledby="rp-others">
          <div className="blk__head">
            <h4 className="lbl" id="rp-others">
              {t('rp.others')}
            </h4>
            <b className="blk__v num">
              <Hide>{about + f.aed(others)}</Hide>
            </b>
          </div>
          <p className="blk__how">{t('rp.othersD')}</p>
          <RepairParts r={r} others full />
        </section>
      )}
      {r && r.noted.length > 0 && (
        <details className="rep__noted">
          <summary>{r.noted.length === 1 ? t('rp.notedOne') : t('rp.noted', { n: r.noted.length })}</summary>
          <ul>
            {r.noted.map((n, i) => (
              <li key={`${n.code}-${i}`}>
                <Said {...n} /> <small className="muted">· {t(`rp.why.${n.why}`)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {!r?.unread && (
        <p className="blk__src muted">
          {r && `${t('rp.class', { class: t(`rp.class.${r.class}`) })} `}
          {t('rp.src')}{' '}
          {d.report && (
            <Out className="link" href={d.report}>
              {t('rp.pdf')}
            </Out>
          )}
        </p>
      )}
    </div>
  );
}

/** Where the figures come from: the inspection of this car; without one, the damage its house declares or its photos show, and what cars of
 *  its age usually need; half of its value, for a car sold as a total loss or hit all over. */
function How({ car, r }: { car: Car; r: Repairs }) {
  const { t, f } = useApp();
  const house = houseShort(car.house, t);
  if (r.totalled) {
    const lost = car.flags.includes('totalled');
    return t(r.totalled === 'half' ? (lost ? 'rp.half' : 'rp.wreckHalf') : lost ? 'rp.least' : 'rp.wreckLeast', { house });
  }
  const date = r.inspectedAt ? f.long(Date.parse(r.inspectedAt)) : '—';
  if (r.basis === 'report' && !r.lines.length) return t('rp.howNone', { date });
  const { low, high } = wholeOf(r);
  const at = { low: '{low}', high: '{high}' };
  const text =
    r.basis === 'report'
      ? t('rp.how', { date, ...at })
      : r.basis === 'damage'
        ? t(r.seen ? 'rp.seen' : 'rp.damage', { house, ...at })
        : t('rp.typical', { n: r.of ?? 0, ...at });
  return <Tpl text={text} parts={{ low: <Hide>{f.aed(low)}</Hide>, high: <Hide>{f.aed(high)}</Hide> }} />;
}
