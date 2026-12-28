// Draws the extension's icons from the logo (src/lib/glyphs.ts), with a Playwright installed on the machine: the R in white on
// its blue tile, as the site's own icons (public/). Run once after the logo changes:
//   node scripts/extension-icons.mjs
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { R_PATH, SMALL_R_PATH } from '../src/lib/glyphs.ts';

// Playwright is not a dependency of the prototype: it is taken where the machine has it (NODE_PATH, global modules).
const { chromium } = createRequire(import.meta.url)('playwright');

const tile = (box, corner, r) => `<rect width="${box}" height="${box}" rx="${corner}" fill="#1746FF"/>${r}`;
// The small ones fill their box, on the grid of 16 their three bars are drawn for. The store's 128 px icon keeps a transparent
// margin, and has the five bars of the large logo.
const SMALL = { box: '0 0 16 16', art: tile(16, 3.5, `<path fill="#fff" d="${SMALL_R_PATH}"/>`) };
const LARGE = { box: '-12 -12 192 192', art: tile(168, 36, `<path fill="#fff" transform="translate(37 34)" d="${R_PATH}"/>`) };

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const size of [16, 32, 48, 128]) {
  const { box, art } = size < 128 ? SMALL : LARGE;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent"><svg style="display:block" width="${size}" height="${size}" viewBox="${box}">${art}</svg></body></html>`,
  );
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await writeFile(new URL(`../src/extension/static/icons/${size}.png`, import.meta.url), png);
  console.log(`icons/${size}.png`, png.length, 'bytes');
}
await browser.close();
