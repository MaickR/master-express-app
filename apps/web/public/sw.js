// Se precarga únicamente la pantalla pública de desconexión y sus iconos.
const prefijo = 'masterexpress-publico-';
const version = prefijo + '6';
const recursos = ['/sin-conexion.html', '/icono-192.png', '/icono-512.png', '/manifest.webmanifest'];
const entradas = new Set(['/', '/Home', '/MiPerfil', '/AdminDashboard', '/ColaboradorDashboard', '/comercial/ventas', '/comercial/finanzas', '/portal/graduando', '/portal/institucion']);
let sustituye = false;
self.addEventListener('install', evento => {
  evento.waitUntil((async () => {
    sustituye = Boolean(self.registration.active);
    const cache = await caches.open(version);
    await Promise.all(recursos.map(async ruta => {
      const respuesta = await fetch(new Request(ruta, { credentials: 'omit', cache: 'reload', redirect: 'error' }));
      if (!respuesta.ok || /private|no-store/i.test(respuesta.headers.get('Cache-Control') || '')) throw new Error('Recurso público no disponible');
      await cache.put(ruta, respuesta);
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', evento => {
  evento.waitUntil((async () => {
    for (const clave of await caches.keys()) if (clave.startsWith(prefijo) && clave !== version) await caches.delete(clave);
    await self.clients.claim();
    // Solo una actualización sustituye el documento abierto. La primera instalación no recarga.
    if (!sustituye) return;
    const clientes = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    await Promise.all(clientes.map(cliente => cliente.navigate(cliente.url).catch(() => undefined)));
  })());
});
self.addEventListener('fetch', evento => {
  const r = evento.request;
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.search && recursos.includes(url.pathname)) {
    evento.respondWith(caches.open(version).then(async cache => (await cache.match(url.pathname)) || fetch(r)));
  } else if (r.mode === 'navigate' && entradas.has(url.pathname)) {
    evento.respondWith(fetch(url.pathname + url.search, { cache: 'reload', credentials: 'same-origin' })
      .catch(async () => (await (await caches.open(version)).match('/sin-conexion.html')) || Response.error()));
  }
});
