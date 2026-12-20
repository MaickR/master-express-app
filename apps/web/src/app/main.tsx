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

// * Valor de cada campo al recibir el foco. React sincroniza defaultValue en los campos controlados,
// * así que comparar value con defaultValue no revela una edición sin guardar.
const valorInicial = new WeakMap<Element, string>()
const modificados = new Set<Element>()

function valorDe(campo: Element) {
  if (campo instanceof HTMLInputElement && (campo.type === 'checkbox' || campo.type === 'radio')) return String(campo.checked)
  if (campo instanceof HTMLInputElement || campo instanceof HTMLTextAreaElement || campo instanceof HTMLSelectElement) return campo.value
  return ''
}

function esCampo(objetivo: EventTarget | null): objetivo is Element {
  return objetivo instanceof HTMLInputElement || objetivo instanceof HTMLTextAreaElement || objetivo instanceof HTMLSelectElement
}

function seguirEdiciones() {
  document.addEventListener('focusin', evento => {
    if (esCampo(evento.target) && !valorInicial.has(evento.target)) valorInicial.set(evento.target, valorDe(evento.target))
  })
  const marcar = (evento: Event) => {
    const campo = evento.target
    if (!esCampo(campo)) return
    if (!valorInicial.has(campo)) valorInicial.set(campo, '')
    if (valorDe(campo) === valorInicial.get(campo)) modificados.delete(campo)
    else modificados.add(campo)
  }
  document.addEventListener('input', marcar)
  document.addEventListener('change', marcar)
  // Un formulario enviado o restablecido deja de contar como edición abierta.
  const soltar = (evento: Event) => {
    const formulario = evento.target
    if (!(formulario instanceof HTMLFormElement)) return
    // Se espera al render: si la validación marcó un campo, la edición sigue abierta.
    window.setTimeout(() => {
      if (formulario.querySelector('[aria-invalid="true"]')) return
      for (const campo of Array.from(modificados)) {
        if (formulario.contains(campo)) {
          modificados.delete(campo)
          valorInicial.delete(campo)
        }
      }
    }, 0)
  }
  document.addEventListener('submit', soltar)
  document.addEventListener('reset', soltar)
}

function operacionEnCurso() {
  if (document.body.dataset.operacion === 'activa' || document.body.dataset.recuperacion === 'pendiente') return true
  if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return true
  for (const campo of Array.from(modificados)) {
    if (!campo.isConnected) {
      modificados.delete(campo)
      continue
    }
    if (valorDe(campo) !== valorInicial.get(campo)) return true
    modificados.delete(campo)
  }
  return false
}

const CLAVE_RECARGA = 'me-compilacion-solicitada'

function avisarVersionPendiente(visible: boolean) {
  let aviso = document.getElementById('aviso-compilacion')
  if (!visible) {
    aviso?.remove()
    return
  }
  if (aviso) return
  aviso = document.createElement('p')
  aviso.id = 'aviso-compilacion'
  aviso.setAttribute('role', 'status')
  aviso.className = 'fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-lg border border-aviso bg-aviso-suave px-4 py-3 text-sm shadow-md'
  aviso.textContent = 'Hay una versión nueva de la aplicación. Se abrirá cuando termines lo que estás registrando; tus datos escritos no se pierden.'
  document.body.append(aviso)
}

/**
 * Abre la compilación publicada si el servidor ya sirve otra. Espera a que no haya edición, diálogo
 * ni operación por comprobar, y solo recarga una vez por compilación para no entrar en bucle.
 */
function vigilarCompilacion() {
  const actual = document.querySelector('script[src*="/assets/index-"]')?.getAttribute('src')
  if (!actual) return
  seguirEdiciones()
  const url = new URL(location.href)
  if (url.searchParams.has('compilacion')) {
    url.searchParams.delete('compilacion')
    history.replaceState(history.state, '', url)
  }
  let pendiente = false
  const revisar = async () => {
    if (!navigator.onLine) return
    try {
      const respuesta = await fetch(location.pathname + location.search, { cache: 'reload', headers: { Accept: 'text/html' } })
      if (!respuesta.ok) return
      const publicado = compilacionPublicada(await respuesta.text())
      if (!publicado || publicado === actual) {
        pendiente = false
        sessionStorage.removeItem(CLAVE_RECARGA)
        avisarVersionPendiente(false)
        return
      }
      if (operacionEnCurso()) {
        pendiente = true
        avisarVersionPendiente(true)
        return
      }
      // ! Si ya se pidió esta compilación y el documento sigue siendo el anterior, no se repite la recarga.
      if (sessionStorage.getItem(CLAVE_RECARGA) === publicado) {
        avisarVersionPendiente(true)
        return
      }
      sessionStorage.setItem(CLAVE_RECARGA, publicado)
      pendiente = false
      const destino = new URL(location.href)
      destino.searchParams.set('compilacion', String(Date.now()))
      location.replace(destino)
    } catch {
      // La pantalla abierta sigue usable si la comprobación no responde.
    }
  }
  const reintentar = () => { if (pendiente) window.setTimeout(() => { void revisar() }, 0) }
  window.addEventListener('focus', () => { void revisar() })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void revisar()
  })
  document.addEventListener('focusout', reintentar)
  document.addEventListener('change', reintentar)
  document.addEventListener('submit', reintentar)
  window.setInterval(() => { void revisar() }, 60_000)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', evento => {
      if (evento.data?.tipo === 'compilacion-nueva') void revisar()
    })
  }
}

if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    // * El vigilante no depende del Service Worker: también funciona en contextos sin HTTPS.
    vigilarCompilacion()
    if ('serviceWorker' in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
        console.warn('La apertura sin conexión no está disponible.')
      })
    }
  })
}

if (import.meta.hot) {
  import.meta.hot.on('vite:beforeUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:beforeUpdate' }, '*');
  });
  import.meta.hot.on('vite:afterUpdate', () => {
    window.parent?.postMessage({ type: 'sandbox:afterUpdate' }, '*');
  });
}



