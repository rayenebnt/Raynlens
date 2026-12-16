import { useEffect, useState, useSyncExternalStore } from 'react';

// One clock for the whole page: every countdown reads it, so they all tick together.
let now = Date.now();
const listeners = new Set<() => void>();
let timer: number | undefined;

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (timer === undefined) {
    timer = window.setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size && timer !== undefined) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

export function useNow(): number {
  return useSyncExternalStore(subscribe, () => now, () => now);
}

export const nowMs = () => now;

/** A slower clock, for things that change by the minute (what closes within the hour, the time axis). */
export function useEvery(ms: number): number {
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setAt(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return at;
}

/** 02:14:36, or null once the lot has closed. */
export function clock(ms: number): string | null {
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
