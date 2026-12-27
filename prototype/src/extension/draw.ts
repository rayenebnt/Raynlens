// In the page's own world, on the pages the extension opens by itself (opener.ts), in a tab nobody looks at. A browser draws nothing
// there: it never calls back a page that waits for its next frame, and Marhaba's shows its cars at the first one only. While the tab is
// out of sight, that call comes from a clock instead, slowly; as soon as somebody looks at it, from the browser again. The page is told
// nothing else: it still knows that it is hidden.

const frame = window.requestAnimationFrame.bind(window);
const cancel = window.cancelAnimationFrame.bind(window);
const LATER_MS = 50;

// The numbers of the clock's calls are given negative, for none to be taken for one of the browser's.
window.requestAnimationFrame = (draw) => (document.hidden ? -window.setTimeout(() => draw(performance.now()), LATER_MS) : frame(draw));
window.cancelAnimationFrame = (id) => (id < 0 ? window.clearTimeout(-id) : cancel(id));

export {};
