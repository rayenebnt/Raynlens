import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Band } from '../lib/data';
import { cx } from '../lib/app';

// Small helpers shared by the charts of the proposals. Charts are drawn at the width of their box.

/** The width of an element, kept up to date. */
export function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Rough width of a short label in Rubik, for placing it before it is drawn. */
export const textW = (s: string, px = 12) => s.length * px * 0.58;

/**
 * Left edges for labels centred on their marks, pushed apart so they never touch,
 * and kept inside 0..width when there is room.
 */
export function spread(items: { c: number; w: number }[], width: number, gap = 10): number[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].c - items[b].c);
  const x = new Array<number>(items.length).fill(0);
  let end = -Infinity;
  for (const i of order) {
    const { c, w } = items[i];
    x[i] = Math.max(Math.max(0, Math.min(width - w, c - w / 2)), end + gap);
    end = x[i] + w;
  }
  let start = Infinity;
  for (let k = order.length - 1; k >= 0; k--) {
    const i = order[k];
    x[i] = Math.min(x[i], width - items[i].w, start - gap - items[i].w);
    start = x[i];
  }
  for (const i of order) {
    if (x[i] >= 0) break;
    x[i] = 0;
  }
  return x;
}

/** Round tick values covering lo..hi. */
export function niceTicks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

/** The verdict shapes ▲ ◆ ▼ as chart markers, centred on x, y. */
export function shapePath(band: Band, x: number, y: number, s: number): string {
  const f = (n: number) => n.toFixed(1);
  if (band === 'good') return `M${f(x)} ${f(y - s)}L${f(x + s)} ${f(y + s * 0.75)}L${f(x - s)} ${f(y + s * 0.75)}Z`;
  if (band === 'risky') return `M${f(x)} ${f(y + s)}L${f(x + s)} ${f(y - s * 0.75)}L${f(x - s)} ${f(y - s * 0.75)}Z`;
  return `M${f(x)} ${f(y - s)}L${f(x + s)} ${f(y)}L${f(x)} ${f(y + s)}L${f(x - s)} ${f(y)}Z`;
}

/** A hover card beside a point, flipped to the other side near the right edge. */
export function Tip({ x, y, width, children, w = 232 }: { x: number; y: number; width: number; children: ReactNode; w?: number }) {
  const left = x + 18 + w > width ? Math.max(0, x - 18 - w) : x + 18;
  return (
    <div className="tip" style={{ left, top: Math.max(0, y - 24), width: w }} aria-hidden="true">
      {children}
    </div>
  );
}

/** "10%", "−5%", "10 %" in French. */
export function pctTick(v: number, lang: 'en' | 'fr'): string {
  const n = Math.round(Math.abs(v) * 100);
  return `${v < 0 && n ? '−' : ''}${n}${lang === 'fr' ? ' %' : '%'}`;
}

/**
 * A row of HTML labels, each centred on its mark (0..1 along the row), measured once drawn
 * and pushed apart so none touch. `sig` changes whenever a label's text or place does.
 */
export function MarkRow({ items, sig, className }: { items: { k: string; at: number; node: ReactNode; cls?: string }[]; sig: string; className?: string }) {
  const [box, w] = useWidth<HTMLDivElement>();
  const refs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [lefts, setLefts] = useState<Record<string, number> | null>(null);
  useLayoutEffect(() => {
    if (!w) return;
    const xs = spread(
      items.map((it) => ({ c: it.at * w, w: refs.current[it.k]?.offsetWidth ?? 0 })),
      w,
      12,
    );
    setLefts(Object.fromEntries(items.map((it, i) => [it.k, xs[i]])));
  }, [w, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cx('mrow', className)} ref={box}>
      {items.map((it) => (
        <span
          key={it.k}
          ref={(el) => {
            refs.current[it.k] = el;
          }}
          className={cx('mrow__i', it.cls)}
          style={{ insetInlineStart: lefts?.[it.k] ?? 0, visibility: lefts ? undefined : 'hidden' }}
        >
          {it.node}
        </span>
      ))}
    </div>
  );
}
