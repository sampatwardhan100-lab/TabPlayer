import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Source lives in app/. The build writes the finished site to the repo root,
// because GitHub Pages in this repo publishes the main branch's root folder.
export default defineConfig({
  root: 'app',
  base: './',
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: '..',
    emptyOutDir: false,
  },
});
