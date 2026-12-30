// Builds the iPhone's script (src/phone) into the site's folder, once the site itself is built (npm run build): dist/raynlens.user.js.
// One file that « Userscripts », a free app for Safari, runs on the pages its header names. The address of the site in it stands for the one
// the server gives it out at (server/src/web.ts phoneScript): the same build serves any of them.
import { build, createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const shared = {
  configFile: false,
  logLevel: 'warn',
  root,
  publicDir: false,
  // It reads the Raynlens server's address from src/phone/version.ts, and has no access code.
  define: { 'process.env.NODE_ENV': '"production"', __RAYNLENS_SERVER__: '""', __RAYNLENS_KEY__: '""' },
};

/** The pages, names and words the code gives itself. */
async function named() {
  const vite = await createServer({ ...shared, appType: 'custom', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const load = (file) => vite.ssrLoadModule(`/src/${file}.ts`);
    const [phone, aq, cp, pl, mh, gc, ads] = await Promise.all(['phone/version', ...['aq', 'cp', 'pl', 'mh', 'gc', 'ads'].map((f) => `extension/${f}`)].map(load));
    const [en, fr, ar] = await Promise.all(['lib/i18n-phone', 'lib/i18n-fr-phone', 'lib/i18n-ar-phone'].map(load));
    const how = { fr: fr.FR_IP['ip.how'], en: en.EN_IP['ip.how'], ar: ar.AR_IP['ip.how'] };
    return { ...phone, how, pages: [...cp.CP_PAGES, cp.CP_LIVE_PAGES, ...aq.AQ_PAGES, ...pl.PL_PAGES, ...mh.MH_PAGES, ...gc.GC_PAGES, ...ads.AD_PAGES] };
  } finally {
    await vite.close();
  }
}

const { PHONE_SCRIPT, PHONE_VERSION, SITE, how, pages } = await named();
const header = {
  name: 'Raynlens',
  // In Safari, the script's page is nothing but this file: its first lines say how to install it. The app shows the first of the three.
  description: how.fr,
  'description:en': how.en,
  'description:ar': how.ar,
  namespace: SITE,
  version: PHONE_VERSION,
  match: [`${SITE}*`, ...pages],
  'run-at': 'document-idle',
  // In frames too: Copart's live sales stand in one. The script leaves any other alone (src/phone/script.ts).
  'inject-into': 'content',
  grant: ['GM.getValue', 'GM.setValue', 'GM.deleteValue', 'GM.xmlHttpRequest'],
  // The site, and the two houses' servers of photos.
  connect: [new URL(SITE).hostname, 'cs.copart.com', 'img.plc.auction'],
  updateURL: `${SITE}${PHONE_SCRIPT}`,
  downloadURL: `${SITE}${PHONE_SCRIPT}`,
};
const lines = Object.entries(header).flatMap(([name, values]) => [values].flat().map((v) => `// @${name.padEnd(16)}${v}`.trimEnd()));

const made = await build({
  ...shared,
  build: {
    write: false,
    target: 'safari16.4',
    lib: { entry: path.join(root, 'src/phone/script.ts'), formats: ['iife'], name: 'raynlens', fileName: () => PHONE_SCRIPT },
  },
});
const code = made[0].output.find((o) => o.type === 'chunk').code.trim();
const what = '// What the pages opened in Safari show goes to the Raynlens site, for its team: cars for sale, live sales, ads (src/phone).';
const text = ['// ==UserScript==', ...lines, '// ==/UserScript==', '', what, code, ''].join('\n');
await writeFile(path.join(root, 'dist', PHONE_SCRIPT), text);
console.log(`dist/${PHONE_SCRIPT} (${(text.length / 1000).toFixed(0)} kB), version ${PHONE_VERSION}`);
