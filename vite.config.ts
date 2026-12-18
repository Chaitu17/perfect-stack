import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

// Relative base so the built site works on any host (incl. GitHub Pages custom domain).
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2020',
    cssMinify: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        // Keep the core small; split rarely-used systems for lazy loading later.
        manualChunks: undefined,
      },
    },
  },
});
