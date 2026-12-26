import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { cx, useApp } from '../lib/app';
import { Hide, useLocked } from './lock';
import { isStill, motion, ROLL_MS } from '../lib/fx';

export { isStill };

// The gain effects, kept discreet: a money figure settles to its value the first time it is seen, and tints green or
// red for a moment when it moves. They only ever show real figures, once known, and nothing moves for a person who
// asked their system for less motion.

export function useStill(): boolean {
  return useSyncExternalStore(
    (cb) => {
      motion?.addEventListener('change', cb);
      return () => motion?.removeEventListener('change', cb);
    },
    isStill,
    () => false,
  );
}

/** Whether the effects show (the prototype switch), and whether they may move (not when less motion is asked). */
export function useFx(): { on: boolean; moving: boolean } {
  const { fx } = useApp();
  const still = useStill();
  const on = fx === 'on';
  return { on, moving: on && !still };
}

const easeOut = (p: number) => 1 - (1 - p) ** 3;

/**
 * A figure that rolls to its value: from `from` the first time it is seen, then from its last value when it changes,
 * with a short green or red tint. Screen readers hear the final value only. Without effects, the value at once.
 */
export function Roll({ value, format, from = 0, className }: { value: number; format: (n: number) => string; from?: number; className?: string }) {
  const { moving } = useFx();
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(() => (moving ? from : value));
  const at = useRef(shown);
  const seen = useRef(false);
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);

  useEffect(() => {
    if (!moving) {
      at.current = value;
      setShown(value);
      return;
    }
    let raf = 0;
    let lit = 0;
    let watch: IntersectionObserver | null = null;
    const start = at.current;
    const run = () => {
      const first = !seen.current;
      seen.current = true;
      if (start === value) return;
      if (!first) {
        setFlash(value > start ? 'up' : 'down');
        lit = window.setTimeout(() => setFlash(null), 1000);
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        // The frame's own time can be a little before the start: from 0 on, or a figure would show the wrong sign for an instant.
        const p = Math.min(1, Math.max(0, now - t0) / ROLL_MS);
        const v = p >= 1 ? value : start + (value - start) * easeOut(p);
        at.current = v;
        setShown(v);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    // The first roll waits until the figure is on screen.
    if (!seen.current && ref.current && 'IntersectionObserver' in window) {
      watch = new IntersectionObserver(
        (seenNow) => {
          if (!seenNow.some((e) => e.isIntersecting)) return;
          watch?.disconnect();
          watch = null;
          run();
        },
        { threshold: 0.3 },
      );
      watch.observe(ref.current);
    } else run();
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(lit);
      watch?.disconnect();
    };
  }, [value, moving]);

  const final = format(value);
  if (!moving) return <span className={className}>{final}</span>;
  const now = Math.round(shown) === value ? final : format(Math.round(shown));
  return (
    <span ref={ref} className={cx('roll', flash && `is-${flash}`, now !== final && 'is-rolling', className)}>
      <span className="roll__size" aria-hidden="true">
        {final}
      </span>
      <span className="roll__now" aria-hidden="true">
        {now}
      </span>
      <span className="sr">{final}</span>
    </span>
  );
}

/** A paid figure that rolls: blurred look-alike digits while the analysis is locked, the roll once it opens. */
export function RollHide(props: { value: number; format: (n: number) => string; from?: number; className?: string }) {
  const locked = useLocked();
  if (locked) return <Hide>{props.format(props.value)}</Hide>;
  return <Roll {...props} />;
}
