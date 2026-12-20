import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { useFx } from './fx';

// Two motions of a button that does something: it becomes a bar that fills, then says it is done (« Envoyer » →
// « Envoyé »), or it asks to be held down before it deletes. Only with the effects on, and not when the person asked
// for less motion: the button then acts at once, as before. The styles are in styles/motion.css.

export type SendPhase = 'idle' | 'busy' | 'done';

/** How long the bar fills, and how long the button then says it is done. */
const BUSY_MS = 760;
const DONE_MS = 1500;

/**
 * A button that sends something: on `go(work)`, the button becomes a bar that fills, then `work` runs and the button
 * says it is done for a moment; with `then: 'gone'`, `work` takes the person on (a next step) and the button has nothing
 * to say. Give the button `data-send={phase}`.
 */
export function useSend(): { phase: SendPhase; go(work: () => void, then?: 'done' | 'gone'): void } {
  const { moving } = useFx();
  const [phase, setPhase] = useState<SendPhase>('idle');
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((n) => window.clearTimeout(n)), []);
  const go = (work: () => void, then: 'done' | 'gone' = 'done') => {
    if (!moving) return work();
    if (phase !== 'idle') return;
    setPhase('busy');
    timers.current.push(
      window.setTimeout(() => {
        work();
        if (then === 'gone') return setPhase('idle');
        setPhase('done');
        timers.current.push(window.setTimeout(() => setPhase('idle'), DONE_MS));
      }, BUSY_MS),
    );
  };
  return { phase, go };
}

/** How long a delete is held down. */
const HOLD_MS = 1200;

/**
 * A button that deletes once held down: it fills while held, and empties if let go too soon. The keyboard holds Enter
 * or Space; a screen reader's click acts at once (the window around the button already asks). Without the effects, a
 * plain click. Spread `props` on the button and say `holds` in its label.
 */
export function useHold(run: () => void): {
  holds: boolean;
  props: {
    className?: string;
    style?: CSSProperties;
    onClick(e: MouseEvent<HTMLButtonElement>): void;
    onPointerDown?(e: PointerEvent<HTMLButtonElement>): void;
    onPointerUp?(): void;
    onPointerLeave?(): void;
    onPointerCancel?(): void;
    onKeyDown?(e: KeyboardEvent<HTMLButtonElement>): void;
    onKeyUp?(e: KeyboardEvent<HTMLButtonElement>): void;
    onContextMenu?(e: MouseEvent<HTMLButtonElement>): void;
  };
} {
  const { moving } = useFx();
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  const key = useRef(false);
  const done = useRef(false);
  const act = useRef(run);
  act.current = run;
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!moving) return { holds: false, props: { onClick: () => run() } };

  const start = () => {
    if (done.current) return;
    window.clearTimeout(timer.current);
    setHolding(true);
    timer.current = window.setTimeout(() => {
      done.current = true;
      setHolding(false);
      act.current();
    }, HOLD_MS);
  };
  const stop = () => {
    window.clearTimeout(timer.current);
    setHolding(false);
  };
  const isKey = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return {
    holds: true,
    props: {
      className: holding ? 'mo-hold is-holding' : 'mo-hold',
      style: { '--hold-ms': `${HOLD_MS}ms` } as CSSProperties,
      onPointerDown: (e) => {
        if (e.button !== 0) return;
        start();
      },
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
      onKeyDown: (e) => {
        if (!isKey(e)) return;
        e.preventDefault();
        if (e.repeat) return;
        key.current = true;
        start();
      },
      onKeyUp: (e) => {
        if (!isKey(e)) return;
        stop();
        // The click a key may send as it rises is not a screen reader's.
        window.setTimeout(() => (key.current = false), 0);
      },
      // A long press on a phone must not open the system's menu over the button.
      onContextMenu: (e) => e.preventDefault(),
      onClick: (e) => {
        if (e.detail === 0 && !key.current && !done.current) {
          done.current = true;
          act.current();
        }
      },
    },
  };
}
