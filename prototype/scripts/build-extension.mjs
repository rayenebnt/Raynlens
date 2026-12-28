// Builds the browser extension (Chrome, Edge, Brave, Opera) into dist-extension/, and packs it as dist-extension.zip:
//   npm run build:ext                                        the extension reads the data it carries
//   RAYNLENS_SERVER=https://… npm run build:ext              it reads the Raynlens server's, live (../server), and carries none
//   … RAYNLENS_KEY=… npm run build:ext                       with the server's access code, which it sends
// Seven builds share the site's code: the side panel (a React page), the content script of the auction houses' pages, that of Copart's live
// sales, that of dubizzle's and YallaMotor's, with a server that of the Raynlens site itself and that of the pages the extension opens by
// itself (each one classic script, its styles inside), and the service worker. Rubik comes along; the collected data too, without a server: with one,
// old data would show as if they were today's when it does not answer.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = path.join(root, 'src/extension');
const out = path.join(root, 'dist-extension');
const zip = path.join(root, 'dist-extension.zip');
const data = path.join(root, 'public/data/lots.json');

/** The server's address, as the code reads it (src/env.d.ts): https, or http on this computer for a trial. */
function serverOf(raw) {
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch {
    console.error(`RAYNLENS_SERVER is not an address: ${raw}`);
    process.exit(1);
  }
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (!(url.protocol === 'https:' || (url.protocol === 'http:' && here)) || url.username || url.password || url.search || url.hash) {
    console.error('RAYNLENS_SERVER must be an https address (http only on this computer), without a query or credentials.');
    process.exit(1);
  }
  return url.origin + url.pathname.replace(/\/?$/, '/');
}
const server = serverOf(process.env.RAYNLENS_SERVER);
const key = (process.env.RAYNLENS_KEY ?? '').trim();
if (key && !server) {
  console.error('RAYNLENS_KEY goes with RAYNLENS_SERVER: the code of which server?');
  process.exit(1);
}
if (!server) {
  try {
    await stat(data);
  } catch {
    console.error('public/data/lots.json is missing: run the collector first (npm run snapshot in ../collector).');
    process.exit(1);
  }
}

await rm(out, { recursive: true, force: true });
await rm(zip, { force: true });

const shared = {
  configFile: false,
  logLevel: 'warn',
  define: { 'process.env.NODE_ENV': '"production"', __RAYNLENS_SERVER__: JSON.stringify(server), __RAYNLENS_KEY__: JSON.stringify(key) },
};

// The side panel, with the manifest, the store texts and the icons (static/).
await build({
  ...shared,
  root: src,
  base: './',
  publicDir: path.join(src, 'static'),
  plugins: [react()],
  build: {
    outDir: out,
    emptyOutDir: false,
    assetsInlineLimit: 0,
    rollupOptions: { input: path.join(src, 'sidepanel.html') },
  },
});

// The content scripts: Chrome runs each as a classic script, so everything goes in one file.
for (const script of ['content', 'cp-live', 'ads-page', ...(server ? ['raynlens-page', 'draw'] : [])]) {
  await build({
    ...shared,
    root,
    publicDir: false,
    build: {
      outDir: out,
      emptyOutDir: false,
      lib: { entry: path.join(src, `${script}.ts`), formats: ['iife'], name: 'raynlens', fileName: () => `${script}.js` },
    },
  });
}

// The service worker.
await build({
  ...shared,
  root,
  publicDir: false,
  build: {
    outDir: out,
    emptyOutDir: false,
    lib: { entry: path.join(src, 'background.ts'), formats: ['es'], fileName: () => 'background.js' },
  },
});

// The data the analysis rests on, without a server to read them from, and the fonts of the marks drawn on Emirates Auction.
if (!server) {
  await mkdir(path.join(out, 'data'), { recursive: true });
  await cp(data, path.join(out, 'data/lots.json'));
}
await mkdir(path.join(out, 'fonts'), { recursive: true });
for (const subset of ['latin', 'arabic']) {
  for (const weight of [400, 500, 600]) {
    const file = `rubik-${subset}-${weight}-normal.woff2`;
    await cp(path.join(root, 'node_modules/@fontsource/rubik/files', file), path.join(out, 'fonts', file));
  }
}

// What the manifest names must be there. With a server, the extension may read it (its lots and their changes only), and looks on its
// site for the cars followed there.
const manifest = JSON.parse(await readFile(path.join(out, 'manifest.json'), 'utf8'));
if (server) {
  const site = `${new URL(server).origin}/*`;
  manifest.host_permissions.push(site);
  manifest.content_scripts.push({ matches: [site], js: ['raynlens-page.js'], run_at: 'document_idle' });
  await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}
const named = [
  manifest.background.service_worker,
  manifest.side_panel.default_path,
  ...manifest.content_scripts.flatMap((c) => c.js),
  // The worker names this one itself (opener.ts).
  ...(server ? ['draw.js'] : []),
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
];
for (const file of named) await stat(path.join(out, file));

execFileSync('zip', ['-q', '-r', '-X', zip, '.'], { cwd: out });
const { size } = await stat(zip);
console.log(
  `dist-extension/ and dist-extension.zip (${(size / 1e6).toFixed(1)} MB), version ${manifest.version}, ` +
    (server ? `reads ${server}${key ? ' with its access code' : ''}` : 'reads the data it carries'),
);
