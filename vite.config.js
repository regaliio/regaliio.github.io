import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Base './' guarantees seamless deployment on GitHub Pages (project subpath or custom domain)
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
