// Builds the browser extension (Chrome, Edge, Brave, Opera) into dist-extension/, and packs it as dist-extension.zip:
//   npm run build:ext
// Three builds share the site's code: the side panel (a React page), the content script (one classic script, its
// styles inside) and the service worker. The collected data and Rubik come along; nothing is fetched from elsewhere.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { cp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = path.join(root, 'src/extension');
const out = path.join(root, 'dist-extension');
const zip = path.join(root, 'dist-extension.zip');
const data = path.join(root, 'public/data/lots.json');

try {
  await stat(data);
} catch {
  console.error('public/data/lots.json is missing: run the collector first (npm run snapshot in ../collector).');
  process.exit(1);
}

await rm(out, { recursive: true, force: true });
await rm(zip, { force: true });

const shared = {
  configFile: false,
  logLevel: 'warn',
  define: { 'process.env.NODE_ENV': '"production"' },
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

// The content script: Chrome runs it as a classic script, so everything goes in one file.
await build({
  ...shared,
  root,
  publicDir: false,
  build: {
    outDir: out,
    emptyOutDir: false,
    lib: { entry: path.join(src, 'content.ts'), formats: ['iife'], name: 'raynlens', fileName: () => 'content.js' },
  },
});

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

// The data the analysis rests on, and the fonts of the marks drawn on Emirates Auction.
await mkdir(path.join(out, 'data'), { recursive: true });
await cp(data, path.join(out, 'data/lots.json'));
await mkdir(path.join(out, 'fonts'), { recursive: true });
for (const subset of ['latin', 'arabic']) {
  for (const weight of [400, 500, 600]) {
    const file = `rubik-${subset}-${weight}-normal.woff2`;
    await cp(path.join(root, 'node_modules/@fontsource/rubik/files', file), path.join(out, 'fonts', file));
  }
}

// What the manifest names must be there.
const manifest = JSON.parse(await readFile(path.join(out, 'manifest.json'), 'utf8'));
const named = [
  manifest.background.service_worker,
  manifest.side_panel.default_path,
  ...manifest.content_scripts.flatMap((c) => c.js),
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
];
for (const file of named) await stat(path.join(out, file));

execFileSync('zip', ['-q', '-r', '-X', zip, '.'], { cwd: out });
const { size } = await stat(zip);
console.log(`dist-extension/ and dist-extension.zip (${(size / 1e6).toFixed(1)} MB), version ${manifest.version}`);
