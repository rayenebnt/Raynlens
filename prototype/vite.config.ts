import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the built files work from any folder or host.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
