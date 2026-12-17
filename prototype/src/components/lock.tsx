import { createContext, Fragment, useContext, type ReactNode } from 'react';
import { useApp } from '../lib/app';
import type { Key } from '../lib/i18n';

// The paid figures of an analysis. When the analysis is locked, each one shows as blurred look-alike digits:
// the real value is never in the page, and a screen reader hears "hidden" instead.

const LockCtx = createContext(false);

/** Locks the paid figures of everything inside, for one car or one page. */
export function Locked({ on, children }: { on: boolean; children: ReactNode }) {
  return <LockCtx.Provider value={on}>{children}</LockCtx.Provider>;
}

export const useLocked = () => useContext(LockCtx);

/** What a screen reader hears for a hidden figure: on the site, to open the analysis; in the extension, what opens it. */
export const LockSr = createContext<Key>('lock.sr');

/** Same length and shape, made-up digits. */
const lookAlike = (s: string) => s.replace(/\d/g, (_, i: number) => '86429753'[i % 8]);

/** A paid figure: shown when the analysis is open, blurred when it is locked. */
export function Hide({ children }: { children: string }) {
  const locked = useLocked();
  const sr = useContext(LockSr);
  const { t } = useApp();
  if (!locked) return <>{children}</>;
  return (
    <>
      <span className="hid" aria-hidden="true">
        {lookAlike(children)}
      </span>
      <span className="sr">{t(sr)}</span>
    </>
  );
}

/** A translated sentence with parts that are elements: "Bid up to {aed}" with a figure that can be hidden. */
export function Tpl({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return (
    <>
      {text.split(/(\{\w+\})/).map((bit, i) => {
        const key = /^\{(\w+)\}$/.exec(bit)?.[1];
        return <Fragment key={i}>{key && key in parts ? parts[key] : bit}</Fragment>;
      })}
    </>
  );
}
