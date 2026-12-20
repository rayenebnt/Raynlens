// The small motions of the site and the side panel, on elements that are already there: the mark of a choice slides
// from the old choice to the new one, the big buttons lean toward the mouse, the podium's cards tilt with the mouse's
// speed. Only with the effects on (data-fx on the root), and nothing moves for a person who asked their system for less
// motion. The styles are in styles/motion.css.

import { isStill } from './fx';

const fxOn = () => document.documentElement.dataset.fx === 'on';
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// ---------------------------------------------------------------- the sliding mark of a choice

/** Groups of choices whose chosen one is marked: segmented buttons, the languages, the tabs, the main menu. */
const GROUPS = '.seg, .lang, .demo__seg, .mstabs, .top__nav';
/** The groups whose mark is a line under the choice, not a block behind it. */
const LINES = '.mstabs, .top__nav';
const CHOSEN = ':scope > [aria-pressed="true"], :scope > [aria-current="page"], :scope > [aria-selected="true"]';

function pills(): () => void {
  const known = new Set<HTMLElement>();
  let raf = 0;

  /** Puts the mark under the chosen one; none chosen (or the group hidden): the mark fades where it was. */
  const place = (g: HTMLElement) => {
    const c = g.querySelector<HTMLElement>(CHOSEN);
    if (!c || !c.offsetWidth || !g.offsetWidth) {
      g.classList.add('mo-none');
      return;
    }
    const s = g.style;
    s.setProperty('--pill-x', `${c.offsetLeft}px`);
    s.setProperty('--pill-y', `${c.offsetTop}px`);
    s.setProperty('--pill-w', `${c.offsetWidth}px`);
    s.setProperty('--pill-h', `${c.offsetHeight}px`);
    // Out of « none », the mark shows at once where it goes: it only slides from a choice to another.
    if (g.classList.contains('mo-none')) {
      g.classList.add('mo-snap');
      g.classList.remove('mo-none');
      requestAnimationFrame(() => requestAnimationFrame(() => g.classList.remove('mo-snap')));
    }
  };

  const sizes = new ResizeObserver((seen) => {
    const groups = new Set<HTMLElement>();
    for (const e of seen) {
      const el = e.target as HTMLElement;
      const g = known.has(el) ? el : el.parentElement;
      if (g && known.has(g)) groups.add(g);
    }
    groups.forEach(place);
  });

  const forget = (g: HTMLElement) => {
    known.delete(g);
    sizes.unobserve(g);
    for (const c of g.children) sizes.unobserve(c);
    g.classList.remove('mo-pill', 'mo-line', 'mo-none', 'mo-snap');
    for (const p of ['--pill-x', '--pill-y', '--pill-w', '--pill-h']) g.style.removeProperty(p);
  };

  const scan = () => {
    raf = 0;
    if (!fxOn()) {
      [...known].forEach(forget);
      return;
    }
    const found = new Set(document.querySelectorAll<HTMLElement>(GROUPS));
    for (const g of [...known]) if (!found.has(g) || !g.isConnected) forget(g);
    for (const g of found) {
      if (!known.has(g)) {
        known.add(g);
        // The first place, without sliding.
        g.classList.add('mo-pill', 'mo-snap', 'mo-none');
        if (g.matches(LINES)) g.classList.add('mo-line');
        sizes.observe(g);
      }
      for (const c of g.children) sizes.observe(c);
      place(g);
    }
  };
  const later = () => {
    if (!raf) raf = requestAnimationFrame(scan);
  };

  const changes = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes' && r.target === document.documentElement) return later();
      if (r.type === 'childList') return later();
      const g = (r.target as HTMLElement).parentElement;
      if (g && known.has(g)) place(g);
    }
  });
  changes.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current', 'aria-selected'] });
  changes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fx', 'lang'] });
  later();
  return () => {
    changes.disconnect();
    sizes.disconnect();
    cancelAnimationFrame(raf);
    [...known].forEach(forget);
  };
}

// ---------------------------------------------------------------- the big buttons lean toward the mouse

/** The main call of a page: the home's, the first steps', the extension's and the plans' buttons. */
const MAGNETS = '.btn--lg, .pcard__cta .btn--pri';
/** How near the mouse draws a button, past its edges (px). */
const REACH = 28;

function magnets(): () => void {
  let x = 0;
  let y = 0;
  let raf = 0;
  let held: HTMLElement | null = null;

  const let_go = () => {
    if (!held) return;
    held.classList.remove('mo-mag');
    held.style.removeProperty('--mag-x');
    held.style.removeProperty('--mag-y');
    held = null;
  };
  const frame = () => {
    raf = 0;
    let best: HTMLElement | null = null;
    if (fxOn() && !isStill()) {
      for (const el of document.querySelectorAll<HTMLElement>(MAGNETS)) {
        const r = el.getBoundingClientRect();
        if (!r.width || x < r.left - REACH || x > r.right + REACH || y < r.top - REACH || y > r.bottom + REACH) continue;
        // Toward the mouse, a few pixels at most: the button follows without leaving its place.
        const dx = x - (r.left + r.width / 2);
        const dy = y - (r.top + r.height / 2);
        el.style.setProperty('--mag-x', `${clamp(dx * 0.1, -5, 5).toFixed(2)}px`);
        el.style.setProperty('--mag-y', `${clamp(dy * 0.16, -4, 4).toFixed(2)}px`);
        el.classList.add('mo-mag');
        best = el;
        break;
      }
    }
    if (held !== best) let_go();
    held = best;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX;
    y = e.clientY;
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const root = document.documentElement;
  document.addEventListener('pointermove', move, { passive: true });
  root.addEventListener('pointerleave', let_go);
  window.addEventListener('blur', let_go);
  return () => {
    document.removeEventListener('pointermove', move);
    root.removeEventListener('pointerleave', let_go);
    window.removeEventListener('blur', let_go);
    cancelAnimationFrame(raf);
    let_go();
  };
}

// ---------------------------------------------------------------- the podium's cards tilt with the mouse's speed

const TILTS = '.pod';
/** Degrees per pixel a millisecond, and the most a card leans. */
const LEAN = 7;
const MAX_Y = 5;
const MAX_X = 4;

function tilts(): () => void {
  let card: HTMLElement | null = null;
  let last: { x: number; y: number; t: number } | null = null;
  // Where the card leans now, and where it goes: the aim falls back to flat when the mouse slows or stops.
  let now = { x: 0, y: 0 };
  let aim = { x: 0, y: 0 };
  let raf = 0;

  const flat = (el: HTMLElement) => {
    el.classList.remove('mo-tilt');
    el.style.removeProperty('--tilt-x');
    el.style.removeProperty('--tilt-y');
  };
  const frame = () => {
    raf = 0;
    if (!card) return;
    now = { x: now.x + (aim.x - now.x) * 0.18, y: now.y + (aim.y - now.y) * 0.18 };
    aim = { x: aim.x * 0.86, y: aim.y * 0.86 };
    if (Math.abs(now.x) < 0.03 && Math.abs(now.y) < 0.03 && Math.abs(aim.x) < 0.03 && Math.abs(aim.y) < 0.03) {
      flat(card);
      if (!card.matches(':hover')) card = null;
      now = { x: 0, y: 0 };
      return;
    }
    card.classList.add('mo-tilt');
    card.style.setProperty('--tilt-x', `${now.x.toFixed(2)}deg`);
    card.style.setProperty('--tilt-y', `${now.y.toFixed(2)}deg`);
    raf = requestAnimationFrame(frame);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !fxOn() || isStill()) return;
    const over = (e.target as Element | null)?.closest?.<HTMLElement>(TILTS) ?? null;
    const t = e.timeStamp;
    if (over !== card) {
      if (card) flat(card);
      card = over;
      now = { x: 0, y: 0 };
      aim = { x: 0, y: 0 };
      last = null;
    }
    if (!card) return;
    if (last && t > last.t) {
      const dt = Math.max(8, t - last.t);
      const vx = (e.clientX - last.x) / dt;
      const vy = (e.clientY - last.y) / dt;
      // Moving right turns the card's face a little toward the right, moving down tips its top back.
      aim = { x: clamp(-vy * LEAN, -MAX_X, MAX_X), y: clamp(vx * LEAN, -MAX_Y, MAX_Y) };
    }
    last = { x: e.clientX, y: e.clientY, t };
    if (!raf) raf = requestAnimationFrame(frame);
  };
  document.addEventListener('pointermove', move, { passive: true });
  return () => {
    document.removeEventListener('pointermove', move);
    cancelAnimationFrame(raf);
    if (card) flat(card);
  };
}

// ----------------------------------------------------------------

/** Starts the motions for the page; the returned function stops them. */
export function startMotion(): () => void {
  if (typeof window === 'undefined' || !('MutationObserver' in window) || !('ResizeObserver' in window)) return () => {};
  const stops = [pills(), magnets(), tilts()];
  return () => stops.forEach((stop) => stop());
}
