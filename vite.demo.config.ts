import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Builds the landing page and the interactive demo as a static site.
const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: 'demo',
  base: './',
  plugins: [react()],
  resolve: { alias: { '@': resolve(root, 'src') } },
  build: {
    outDir: resolve(root, 'demo-dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(root, 'demo/index.html'),
        demo: resolve(root, 'demo/demo.html'),
      },
    },
  },
});
