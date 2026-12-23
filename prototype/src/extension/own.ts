/// <reference types="chrome" />
// What the extension's scripts draw on a site's pages: in shadow roots, so the site's styles and Raynlens's never meet, and
// marked as the extension's, with the copy of the script that drew it.

/** Every element a script adds carries it, with the copy's own token. */
export const OWNER = 'data-raynlens';
export const token = Math.random().toString(36).slice(2);

/** After the extension is reloaded or updated, the copy already in the page can no longer reach it. */
export const alive = () => {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
};

/** A shadow root on `host`, with these styles and an empty element to draw in. */
export function shadowOf(host: HTMLElement, css: string): ShadowRoot {
  const root = host.attachShadow({ mode: 'open' });
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.append(Object.assign(document.createElement('style'), { textContent: css }));
  }
  root.append(document.createElement('div'));
  return root;
}
