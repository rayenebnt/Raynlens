// The bar the iPhone's script lays at the foot of a house's page: how many of its cars the Raynlens site has, what is under way, and a button
// when there is something to do. A cross puts it away until the next page. Drawn in a shadow root, as all the extension draws there.

import { OWNER, shadowOf } from '../extension/own';
import { MARK_SVG } from '../lib/glyphs';
import type { Lang } from '../lib/lang';
import css from './phone.css?inline';

export interface Says {
  text: string;
  /** Under it, smaller. */
  more?: string;
  /** All of it is done. */
  good?: boolean;
  /** Its button: what it does, or the address it opens. */
  go?: { text: string; to: string | (() => void) };
}

const HOST = 'raynlens-phone';
/** Should Safari leave the styles of a shadow root out, on a page that allows none but its own: the bar is plain, at the foot of the screen. */
const PLAIN = { position: 'fixed', inset: 'auto 10px 10px', 'z-index': '2147483000', padding: '10px 14px', background: '#111823', color: '#e6edf7' };
const CHECK = '<svg viewBox="0 0 20 20" width="1.2em" height="1.2em" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.6 3.6 7.4-8.2"/></svg>';
const CROSS = '<svg viewBox="0 0 20 20" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>';

export function createBar(lang: Lang, hideText: string) {
  let away = false;
  let host: HTMLElement | null = null;
  let go: Says['go'];

  /** Safari shows a page made for a computer whole, very small, and the reader zooms in: the bar keeps its size on the screen, and its place
   *  at the foot of the part of the page in sight. */
  function place() {
    const bar = host?.shadowRoot!.querySelector<HTMLElement>('.bar');
    const view = window.visualViewport;
    if (!bar || !view) return;
    const page = host!.getBoundingClientRect();
    // The whole width in sight: the foot of the page's frame is that of the screen, wherever Safari has its own bar.
    const zoomed = view.width < page.width * 0.98;
    const at = { k: Math.max(0.25, Math.min(4, 1 / view.scale)), w: view.width, x: view.offsetLeft - page.left, y: zoomed ? view.offsetTop + view.height - page.bottom : 0 };
    for (const [name, v] of Object.entries(at)) bar.style.setProperty(`--${name}`, name === 'k' ? String(v) : `${v}px`);
  }

  function draw(): ShadowRoot {
    host = document.createElement(HOST);
    host.setAttribute(OWNER, HOST);
    const root = shadowOf(host, css);
    root.lastElementChild!.innerHTML =
      `<section class="bar" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" aria-label="Raynlens"><span class="bar__m">${MARK_SVG}</span>` +
      `<div class="bar__in"><div class="bar__say"><p class="bar__t" role="status"><span class="bar__ok" hidden>${CHECK}</span><span class="bar__w"></span></p><p class="bar__d"></p></div>` +
      `<button class="bar__go" type="button"></button><a class="bar__go" target="_blank" rel="noopener noreferrer"></a></div>` +
      `<button class="bar__x" type="button">${CROSS}</button></section>`;
    root.querySelector('.bar__x')!.setAttribute('aria-label', hideText);
    root.addEventListener('click', (e) => {
      const button = (e.target as Element).closest('button');
      if (button?.className === 'bar__x') {
        away = true;
        host?.remove();
      } else if (button && typeof go?.to === 'function') go.to();
    });
    document.documentElement.append(host);
    if (getComputedStyle(host).position !== 'fixed') for (const [name, v] of Object.entries(PLAIN)) host.style.setProperty(name, v);
    return root;
  }

  window.visualViewport?.addEventListener('resize', place);
  window.visualViewport?.addEventListener('scroll', place);

  return {
    /** What it says now; nothing: it goes. Written in place: a button drawn anew under a finger would miss its tap. */
    says(what: Says | null): void {
      if (!what || away) return void host?.remove();
      if (host && !host.isConnected) document.documentElement.append(host);
      const root = host?.shadowRoot ?? draw();
      const at = (name: string) => root.querySelector<HTMLElement>(name)!;
      const write = (e: HTMLElement, text: string) => {
        if (e.textContent !== text) e.textContent = text;
        e.hidden = !text;
      };
      go = what.go;
      write(at('.bar__w'), what.text);
      write(at('.bar__d'), what.more ?? '');
      at('.bar__ok').hidden = !what.good;
      write(at('button.bar__go'), typeof go?.to === 'function' ? go.text : '');
      write(at('a.bar__go'), typeof go?.to === 'string' ? go.text : '');
      if (typeof go?.to === 'string') at('a.bar__go').setAttribute('href', go.to);
      place();
    },
    /** Another page: put away, it comes back. */
    again(): void {
      away = false;
    },
    /** Whether an event of the page is one of the bar's. */
    owns: (target: EventTarget | null): boolean => host !== null && target === host,
  };
}
