/**
 * Comprueba el HTML y el JavaScript que responde el entorno indicado.
 * No sustituye el recorrido en el navegador. Uso: ME_WEB_QA=http://127.0.0.1:5267 node tests/entrega-servida.mjs
 */
import { readFileSync } from 'node:fs';

const base = process.env.ME_WEB_QA;
if (!base) {
  console.error('Define ME_WEB_QA con la URL del entorno servido.');
  process.exit(1);
}

const origen = base.replace(/\/$/, '');
const htmlRespuesta = await fetch(origen + '/comercial/finanzas', { cache: 'no-store' });
if (!htmlRespuesta.ok) throw new Error('HTML ' + htmlRespuesta.status);
if (!/no-store/i.test(htmlRespuesta.headers.get('cache-control') || '')) throw new Error('El HTML permite caché.');
const html = await htmlRespuesta.text();
const src = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
if (!src) throw new Error('El HTML no publica un bundle de aplicación.');
const jsRespuesta = await fetch(origen + src, { cache: 'no-store' });
if (!jsRespuesta.ok) throw new Error('Bundle ' + jsRespuesta.status);
const js = await jsRespuesta.text();
// Textos de interfaces retiradas: si aparecen, se está sirviendo una compilación vieja.
for (const retirado of ['Pesos colombianos', '{"aria-hidden":!0}),"Actualizar"', 'Folio de venta']) if (js.includes(retirado)) throw new Error('El bundle servido conserva la interfaz anterior: ' + retirado);
for (const esperado of ['Mis pagos registrados', 'Número de venta', 'data-ayuda', 'Lo que tienes que hacer', '¿Quién las recibe?']) if (!js.includes(esperado)) throw new Error('Falta en el bundle: ' + esperado);
// Un archivo de una compilación anterior no puede ejecutarse: o no existe, o responde la página vigente, que tampoco se guarda.
const viejo = await fetch(origen + '/assets/index-Din3zPiE.js', { cache: 'no-store' });
const cuerpoViejo = await viejo.text();
if (cuerpoViejo.includes('Pesos colombianos') || /javascript/i.test(viejo.headers.get('content-type') || '')
  || (viejo.ok && (cuerpoViejo !== html || !/no-store/i.test(viejo.headers.get('cache-control') || '')))) {
  throw new Error('Un bundle anterior sigue siendo ejecutable.');
}
const worker = await fetch(origen + '/sw.js', { cache: 'no-store' });
const sw = await worker.text();
// Se compara con el del repositorio: así la versión no queda escrita en dos sitios.
const propio = readFileSync(new URL('../apps/web/public/sw.js', import.meta.url), 'utf8');
if (!worker.ok || sw.replaceAll('\r\n', '\n') !== propio.replaceAll('\r\n', '\n')) throw new Error('El Service Worker servido no es el del repositorio.');
const version = sw.match(/prefijo \+ '(\d+)'/)?.[1];
if (!version || !sw.includes("cache: 'reload'")) throw new Error('El Service Worker servido no obliga a releer el documento.');
// Lo que guarda para abrir sin conexión no puede traer no-store: él mismo lo rechazaría y no se instalaría.
for (const recurso of JSON.parse(sw.match(/const recursos = (\[.*?\]);/)[1].replaceAll("'", '"'))) {
  const respuesta = await fetch(origen + recurso, { cache: 'no-store' });
  await respuesta.arrayBuffer();
  if (!respuesta.ok || /private|no-store/i.test(respuesta.headers.get('cache-control') || '')) throw new Error('El Service Worker no podría guardar ' + recurso);
}
console.log(JSON.stringify({ html: src, cache: htmlRespuesta.headers.get('cache-control'), worker: 'masterexpress-publico-' + version }));
