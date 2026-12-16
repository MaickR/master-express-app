import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import ProveedorTema from '@/shared/components/proveedor-tema'
import '@/app/index.css'

const raiz = document.getElementById('root')
if (!raiz) {
  throw new Error('Falta el elemento raíz de MasterExpress Control.')
}

createRoot(raiz).render(<ProveedorTema><App /></ProveedorTema>)

function compilacionPublicada(html: string) {
  return html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
}

/** Recarga el documento si el servidor ya publicó otro bundle. No borra borradores ni la cola. */
function vigilarCompilacion() {
  const actual = document.querySelector('script[src*="/assets/index-"]')?.getAttribute('src');
  if (!actual) return;
  const url = new URL(location.href);
  if (url.searchParams.has('compilacion')) {
    url.searchParams.delete('compilacion');
    history.replaceState(history.state, '', url);
  }
  const revisar = async () => {
    if (!navigator.onLine) return;
    try {
      const respuesta = await fetch(location.pathname + location.search, { cache: 'reload', headers: { Accept: 'text/html' } });
      if (!respuesta.ok) return;
      const publicado = compilacionPublicada(await respuesta.text());
      if (!publicado || publicado === actual) return;
      const destino = new URL(location.href);
      destino.searchParams.set('compilacion', String(Date.now()));
      location.replace(destino);
    } catch {
      // La pantalla abierta sigue usable si la comprobación no responde.
    }
  };
  window.addEventListener('focus', () => { void revisar(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void revisar();
  });
  window.setInterval(() => { void revisar(); }, 60_000);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    vigilarCompilacion();
    void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      console.warn('La apertura sin conexión no está disponible.');
    });
  });
}

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:beforeUpdate' }, '*');
  });
  import.meta.hot.on('vite:afterUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:afterUpdate' }, '*');
  });
}



