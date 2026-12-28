import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const web = fileURLToPath(new URL('.', import.meta.url));
const repositorio = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  root: web,
  logLevel: 'error',
  cacheDir: process.env.ME_QA_VITE_CACHE_DIR,
  envDir: repositorio,
  // * Solo esta variable del entorno llega al navegador.
  envPrefix: ['VITE_API_LOCAL_PORT'],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { fs: { allow: [repositorio, process.env.ME_QA_VITE_CACHE_DIR].filter(Boolean) } },
  build: {
    outDir: fileURLToPath(new URL('../../dist', import.meta.url)),
    emptyOutDir: true,
  },
  preview: {
    proxy: {
      '/api': 'http://127.0.0.1:8011',
      '/login': 'http://127.0.0.1:8011',
      '/logout': 'http://127.0.0.1:8011',
      '/sanctum': 'http://127.0.0.1:8011',
      '/forgot-password': 'http://127.0.0.1:8011',
      '/reset-password': 'http://127.0.0.1:8011',
    },
  },
  plugins: [react()],
});
