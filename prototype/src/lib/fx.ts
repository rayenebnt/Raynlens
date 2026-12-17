// The effects that need no React, for the site and for the content script on Emirates Auction's pages: whether the
// person asked for less motion, a burst of confetti and coins, and the win sound.

export const motion = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** The person asked for less motion: figures show at once, nothing flies. */
export const isStill = () => motion?.matches ?? false;

const COLORS = ['#45e0a0', '#4f9dff', '#f2c94c', '#e6edf7', '#2fbf87', '#ffd76a'];

/**
 * A burst of confetti and coins from an element, over the page, gone in under two seconds. Its canvas carries its own
 * styles (it also goes on Emirates Auction's pages, from the extension) and lets every click through; `mark` tags it.
 */
export function burst(from: Element | null, mark?: (canvas: HTMLCanvasElement) => void, count = 110): void {
  if (!from || isStill()) return;
  const r = from.getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const fixed: Record<string, string> = {
    position: 'fixed',
    top: '0',
    left: '0',
    width: `${w}px`,
    height: `${h}px`,
    margin: '0',
    padding: '0',
    border: '0',
    'pointer-events': 'none',
    'z-index': '2147483000',
  };
  for (const [name, value] of Object.entries(fixed)) canvas.style.setProperty(name, value, 'important');
  mark?.(canvas);
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas.remove();
  ctx.scale(dpr, dpr);
  const x0 = r.left + r.width / 2;
  const y0 = r.top + r.height / 3;
  const bits = Array.from({ length: count }, (_, i) => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
    const v = 7 + Math.random() * 9;
    return {
      x: x0 + (Math.random() - 0.5) * r.width * 0.4,
      y: y0,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 2,
      s: 5 + Math.random() * 5,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      c: COLORS[i % COLORS.length],
      coin: i % 4 === 0,
    };
  });
  const life = 1900;
  const t0 = performance.now();
  let last = t0;
  const frame = (now: number) => {
    const dt = Math.min(3, (now - last) / 16.7);
    last = now;
    const p = (now - t0) / life;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = p < 0.65 ? 1 : Math.max(0, 1 - (p - 0.65) / 0.35);
    for (const b of bits) {
      b.vy += 0.38 * dt;
      b.vx *= 0.985 ** dt;
      b.vy *= 0.985 ** dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.vr * dt;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = b.c;
      if (b.coin) {
        ctx.beginPath();
        ctx.ellipse(0, 0, b.s * 0.8, Math.max(1, b.s * 0.8 * Math.abs(Math.cos(b.rot * 2))), 0, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-b.s / 2, -b.s, b.s, Math.max(1, b.s * 2 * Math.abs(Math.cos(b.rot))));
      ctx.restore();
    }
    if (p < 1) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

let audio: AudioContext | null = null;
/** Three short bell notes, rising: the sound of a good deal. Only after the person turned the sound on. */
export function chime(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => undefined);
    const t = audio.currentTime;
    [1318.5, 1760, 2637].forEach((hz, i) => {
      const at = t + i * 0.085;
      const osc = audio!.createOscillator();
      const gain = audio!.createGain();
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.16, at + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      osc.connect(gain).connect(audio!.destination);
      osc.start(at);
      osc.stop(at + 0.45);
    });
  } catch {
    /* no sound in this browser: the confetti are enough */
  }
}

