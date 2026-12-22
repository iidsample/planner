import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' so the same build loads from file:// (Mac app), https://localhost (Android) and any web host.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist', target: 'es2021', chunkSizeWarningLimit: 1200 },
});
