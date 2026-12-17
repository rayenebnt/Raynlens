import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cx, useApp, type Fx } from '../lib/app';
import { Hide, useLocked } from './lock';
import { burst, chime, isStill, motion } from '../lib/fx';

export { burst, chime, isStill };

// The reward effects: figures that roll to their value and flash when they move, a stamp, confetti and a sound for a
// good deal. They only ever show real figures, once known; a value resting on few comparables is never celebrated, and
// nothing moves for a person who asked their system for less motion.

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

/** The effects that play now: none when they are off or the system asks for less motion. */
export function useFx(): { level: Fx; moving: boolean; jackpot: boolean } {
  const { fx } = useApp();
  const still = useStill();
  const moving = fx !== 'off' && !still;
  return { level: fx, moving, jackpot: moving && fx === 'jackpot' };
}

// ---------------------------------------------------------------- figures that roll

const DURATION: Record<Fx, number> = { off: 0, terminal: 750, jackpot: 1300 };
const easeOut = (p: number) => 1 - (1 - p) ** 3;

/**
 * A figure that rolls to its value: from `from` the first time it is seen, then from its last value when it changes,
 * with a green or red flash. Screen readers hear the final value only. Without effects, the value at once.
 */
export function Roll({ value, format, from = 0, className }: { value: number; format: (n: number) => string; from?: number; className?: string }) {
  const { level, moving } = useFx();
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
        lit = window.setTimeout(() => setFlash(null), 1200);
      }
      const t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - t0) / DURATION[level]);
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
  }, [value, moving, level]);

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

/** Celebrates a good deal at the festive level: confetti from the element, and the sound if the person turned it on. */
export function useCelebrate(): (from: Element | null) => void {
  const { sound } = useApp();
  const { jackpot } = useFx();
  return useCallback(
    (from: Element | null) => {
      if (!jackpot) return;
      burst(from);
      if (sound) chime();
    },
    [jackpot, sound],
  );
}

// ---------------------------------------------------------------- the scratch card (festive level)

/** The cards scratched since the page opened: they stay uncovered when the person comes back to them. */
const scratched = new Set<string>();

/**
 * A scratch card over figures that anyone may see (the example analysis): the person scratches with a finger or the
 * mouse, or uses the button, and the figures show. Only at the festive level, and never for less motion.
 */
export function Scratch({ id, label, onReveal, children }: { id: string; label: string; onReveal?(): void; children: ReactNode }) {
  const { t } = useApp();
  const { jackpot } = useFx();
  const [open, setOpen] = useState(() => scratched.has(id));
  const [going, setGoing] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const covered = jackpot && !open;

  const reveal = useCallback(() => {
    scratched.add(id);
    setGoing(true);
    window.setTimeout(() => {
      setOpen(true);
      setGoing(false);
      onReveal?.();
    }, 350);
  }, [id, onReveal]);

  // The foil: a brushed gold sheet the size of the card, drawn again when the card changes size.
  useEffect(() => {
    if (!covered) return;
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const paint = () => {
      const { width, height } = el.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.max(1, width * dpr);
      cv.height = Math.max(1, height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = ctx.createLinearGradient(0, 0, width, height);
      g.addColorStop(0, '#6b5a2a');
      g.addColorStop(0.35, '#c9a54a');
      g.addColorStop(0.5, '#f3dc8a');
      g.addColorStop(0.65, '#c9a54a');
      g.addColorStop(1, '#6b5a2a');
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#000';
      for (let y = 0; y < height; y += 3) ctx.fillRect(0, y, width, 1);
      ctx.globalAlpha = 1;
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(el);

    let down = false;
    let strokes = 0;
    const scratch = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(e.clientX - r.left, e.clientY - r.top, Math.max(18, r.width / 16), 0, Math.PI * 2);
      ctx.fill();
      if (++strokes % 8) return;
      // How much is cleared: a sample of the foil's pixels.
      const data = ctx.getImageData(0, 0, cv.width, cv.height).data;
      let clear = 0;
      let all = 0;
      for (let i = 3; i < data.length; i += 4 * 97) {
        all++;
        if (data[i] < 40) clear++;
      }
      if (clear / all > 0.42) reveal();
    };
    const onDown = (e: PointerEvent) => {
      down = true;
      el.classList.add('is-scratching');
      cv.setPointerCapture(e.pointerId);
      scratch(e);
    };
    const onMove = (e: PointerEvent) => down && scratch(e);
    const onUp = () => (down = false);
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    return () => {
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
    };
  }, [covered, reveal]);

  return (
    <div ref={box} className={cx('scratch', covered && 'is-covered', going && 'is-going')}>
      <div className="scratch__under" aria-hidden={covered || undefined}>
        {children}
      </div>
      {covered && (
        <>
          <canvas ref={canvas} className="scratch__foil" aria-hidden="true" />
          <div className="scratch__say" aria-hidden="true">
            <span className="scratch__coin">AED</span>
            <b>{label}</b>
          </div>
          <button type="button" className="scratch__btn" onClick={reveal}>
            {t('fx.reveal')}
          </button>
        </>
      )}
    </div>
  );
}
