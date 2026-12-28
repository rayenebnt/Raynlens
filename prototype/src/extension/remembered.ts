// « Développeur » (dev.ts), as the Raynlens site remembers it in the browser of its team: the code, and what was turned on with it. An
// extension put in the place of one that was removed starts without any memory: it fed the site nothing more, and nobody saw it. The
// rules alone, which the site's pages follow (raynlens-page.ts). The copy is in the site's own storage, in this browser: its server is
// not told of it, and no other site can read it.

/** Where that copy is, in the site's own storage. The iPhone's script (../phone), which has no panel, finds the code there. */
export const COPY_KEY = 'raynlens.dev';

export interface Category {
  /** The team's code; '' without one. */
  code: string;
  /** The live rooms open in this browser do not feed the site. */
  hallsOff: boolean;
  /** Those that open by themselves (opening.ts autoOf). */
  auto: unknown;
}

/** What a page of the site is to do of its copy: write it, give it to the extension, forget it, or nothing. */
export type Step = { write: Category } | { give: Category } | 'forget' | null;

/** `closed`: the category was closed in the panel, or its code refused. */
export function stepOf(now: Category, closed: boolean, copy: unknown): Step {
  const { code, hallsOff, auto } = (copy ?? {}) as Partial<Record<keyof Category, unknown>>;
  if (now.code) return JSON.stringify([now.code, now.hallsOff, now.auto]) === JSON.stringify([code, hallsOff, auto]) ? null : { write: now };
  if (typeof code === 'string' && code && !closed) return { give: { code, hallsOff: hallsOff === true, auto } };
  return copy == null ? null : 'forget';
}
