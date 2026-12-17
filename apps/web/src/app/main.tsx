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

function operacionEnCurso() {
  if (document.body.dataset.operacion === 'activa' || document.body.dataset.recuperacion === 'pendiente') return true;
  if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return true;
  for (const campo of Array.from(document.querySelectorAll('input, textarea, select'))) {
    if (campo instanceof HTMLSelectElement) {
      if (Array.from(campo.options).some(opcion => opcion.selected !== opcion.defaultSelected)) return true;
      continue;
    }
    if (campo instanceof HTMLInputElement && (campo.type === 'checkbox' || campo.type === 'radio')) {
      if (campo.checked !== campo.defaultChecked) return true;
      continue;
    }
    if (!(campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement)) continue;
    if (campo.type === 'hidden' || campo.disabled) continue;
    if (campo.value !== campo.defaultValue) return true;
  }
  return false;
}

/** Recarga el documento si el servidor ya publicó otro bundle. Espera a que no haya una captura en curso. */
function vigilarCompilacion() {
  const actual = document.querySelector('script[src*="/assets/index-"]')?.getAttribute('src');
  if (!actual) return;
  const url = new URL(location.href);
  if (url.searchParams.has('compilacion')) {
    url.searchParams.delete('compilacion');
    history.replaceState(history.state, '', url);
  }
  let avisada = false;
  const revisar = async () => {
    if (!navigator.onLine) return;
    try {
      const respuesta = await fetch(location.pathname + location.search, { cache: 'reload', headers: { Accept: 'text/html' } });
      if (!respuesta.ok) return;
      const publicado = compilacionPublicada(await respuesta.text());
      if (!publicado || publicado === actual) {
        avisada = false;
        return;
      }
      if (operacionEnCurso()) {
        avisada = true;
        return;
      }
      avisada = false;
      const destino = new URL(location.href);
      destino.searchParams.set('compilacion', String(Date.now()));
      location.replace(destino);
    } catch {
      // La pantalla abierta sigue usable si la comprobación no responde.
    }
  };
  const reintentar = () => { if (avisada) void revisar(); };
  window.addEventListener('focus', () => { void revisar(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void revisar();
  });
  document.addEventListener('focusout', reintentar);
  document.addEventListener('change', reintentar);
  window.setInterval(() => { void revisar(); }, 60_000);
  navigator.serviceWorker?.addEventListener('message', evento => {
    if (evento.data?.tipo === 'compilacion-nueva') void revisar();
  });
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



