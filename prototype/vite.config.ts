import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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

// Relative base so the built files work from any folder or host.
export default defineConfig({
  base: './',
  plugins: [react(), appInPage],
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
