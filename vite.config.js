import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    host: true,
    port: 5173,
    strictPort: false,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 3500, // Rapier WASM compat bundle is ~2.5 MB
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat'],
  },
});
