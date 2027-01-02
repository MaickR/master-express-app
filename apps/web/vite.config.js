import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const web = fileURLToPath(new URL('.', import.meta.url));
const repositorio = fileURLToPath(new URL('../../', import.meta.url));

/**
 * La página compilada declara qué puede cargar: solo lo propio, los archivos de R2 y ninguna otra dirección.
 * Un código inyectado no se ejecuta aunque llegue a la pantalla. El de `index.html` se autoriza por su huella.
 */
function politicaDeContenido() {
  return {
    name: 'politica-de-contenido', apply: 'build',
    transformIndexHtml: { order: 'post', handler(html) {
      const huellas = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, codigo]) => `'sha256-${createHash('sha256').update(codigo).digest('base64')}'`);
      const r2 = 'https://*.r2.cloudflarestorage.com';
      const politica = [
        "default-src 'self'", `script-src 'self' ${huellas.join(' ')}`, "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob: ${r2}`,
        `connect-src 'self' ${r2}`, "font-src 'self'", "worker-src 'self' blob:", "object-src 'self' blob:", "frame-src 'none'", "base-uri 'none'", "form-action 'self'",
      ].join('; ');
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${politica}" />`);
    } },
  };
}

/**
 * La vista previa no deja guardar la página: la siguiente visita pide la compilación vigente.
 * ! `/sin-conexion.html` queda fuera: el Service Worker rechaza lo que trae `no-store` y no llegaría a instalarse.
 */
function paginaSinCopia() {
  return {
    name: 'pagina-sin-copia',
    configurePreviewServer({ middlewares }) {
      middlewares.use((peticion, respuesta, seguir) => {
        const guardable = peticion.url.startsWith('/sin-conexion.html');
        const escribir = respuesta.writeHead;
        respuesta.writeHead = (...partes) => {
          if (!guardable && /^text\/html/.test(respuesta.getHeader('Content-Type') ?? '')) respuesta.setHeader('Cache-Control', 'no-store');
          return escribir.apply(respuesta, partes);
        };
        seguir();
      });
    },
  };
}

// * Las que solo valen como cabecera. Quien sirva la web en producción debe enviar las mismas: véase docs/engineering/SEGURIDAD.md.
const cabeceras = {
  'X-Frame-Options': 'DENY', 'Content-Security-Policy': "frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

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
    headers: cabeceras,
    proxy: {
      '/api': 'http://127.0.0.1:8011',
      '/login': 'http://127.0.0.1:8011',
      '/logout': 'http://127.0.0.1:8011',
      '/sanctum': 'http://127.0.0.1:8011',
      '/forgot-password': 'http://127.0.0.1:8011',
      '/reset-password': 'http://127.0.0.1:8011',
    },
  },
  plugins: [react(), politicaDeContenido(), paginaSinCopia()],
});
