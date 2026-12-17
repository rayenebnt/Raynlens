// Draws the extension's icons from the logo (src/lib/glyphs.ts), with a Playwright installed on the machine:
// the logo on a dark tile, so it reads on a light toolbar as on a dark one. Run once after the logo changes:
//   node scripts/extension-icons.mjs
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';

// Playwright is not a dependency of the prototype: it is taken where the machine has it (NODE_PATH, global modules).
const { chromium } = createRequire(import.meta.url)('playwright');

const glyphs = await readFile(new URL('../src/lib/glyphs.ts', import.meta.url), 'utf8');
// The logo's markup, as glyphs.ts writes it: the quoted pieces joined.
const logo = [...glyphs.slice(glyphs.indexOf('LOGO_SVG')).matchAll(/'(<[^']*)'/g)].map((m) => m[1]).join('');
// [icon size, tile size]: the store's 128 px icon keeps a transparent margin; the toolbar's fill their box.
const SIZES = [
  [16, 16],
  [32, 32],
  [48, 44],
  [128, 112],
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [size, tile] of SIZES) {
  const pad = (size - tile) / 2;
  const radius = Math.round(tile * 0.22);
  const art = Math.round(tile * 0.84);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">
      <div style="position:absolute;left:${pad}px;top:${pad}px;width:${tile}px;height:${tile}px;border-radius:${radius}px;background:#0a0f16;
        box-shadow:inset 0 0 0 ${size >= 48 ? 1 : 0}px #263246;display:grid;place-items:center">
        <div style="width:${art}px;height:${art}px">${logo.replace('class="logo"', `width="${art}" height="${art}"`)}</div>
      </div></body></html>`,
  );
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await writeFile(new URL(`../src/extension/static/icons/${size}.png`, import.meta.url), png);
  console.log(`icons/${size}.png`, png.length, 'bytes');
}
await browser.close();
