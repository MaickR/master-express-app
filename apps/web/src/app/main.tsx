import { createRoot } from 'react-dom/client'
import App from '@/app/App'
import ProveedorTema from '@/shared/components/proveedor-tema'
import '@/app/index.css'

const raiz = document.getElementById('root')
if (!raiz) {
  throw new Error('Falta el elemento raíz de MasterExpress Control.')
}

createRoot(raiz).render(<ProveedorTema><App /></ProveedorTema>)

if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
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



