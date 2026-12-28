import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { LOGO_SVG } from './src/lib/glyphs';

/**
 * Names the app's code in the page: the browser asks for it at once, beside the data it waits for (src/main.ts), instead of
 * once they are there. It does not run it before it is asked to.
 */
const appInPage: Plugin = {
  name: 'raynlens-app-in-page',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle = {} }) {
      const files = new Set<string>();
      const add = (name: string) => {
        const chunk = bundle[name];
        if (chunk?.type !== 'chunk' || files.has(name)) return;
        files.add(name);
        chunk.imports.forEach(add);
      };
      for (const c of Object.values(bundle)) if (c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/start.tsx')) add(c.fileName);
      return [...files]
        .filter((name) => !html.includes(name))
        .map((name) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${name}` }, injectTo: 'head' as const }));
    },
  },
};

/** The logo in the page itself, for the moment before the app: the drawing the app shows (src/lib/glyphs.ts). */
const logoInPage: Plugin = {
  name: 'raynlens-logo-in-page',
  transformIndexHtml: (html) => html.replace('<!-- logo -->', LOGO_SVG.replace('aria-hidden="true"', 'role="img" aria-label="Raynlens"')),
};

// Relative base so the built files work from any folder or host.
export default defineConfig({
  base: './',
  plugins: [react(), appInPage, logoInPage],
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
