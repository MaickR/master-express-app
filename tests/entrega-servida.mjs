/**
 * Comprueba el HTML y el JavaScript que responde el entorno indicado.
 * No sustituye el recorrido en el navegador. Uso: ME_WEB_QA=http://127.0.0.1:5267 node tests/entrega-servida.mjs
 */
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
const prohibido = ['Pesos colombianos', '{"aria-hidden":!0}),"Actualizar"', 'Mis pagos registrados', 'Folio de venta', 'data-ayuda'];
if (js.includes(prohibido[0]) || js.includes(prohibido[1])) throw new Error('El bundle servido conserva la interfaz anterior.');
for (const esperado of prohibido.slice(2)) if (!js.includes(esperado)) throw new Error('Falta en el bundle: ' + esperado);
const viejo = await fetch(origen + '/assets/index-Din3zPiE.js', { cache: 'no-store' });
const cuerpoViejo = await viejo.text();
if (cuerpoViejo.includes('Pesos colombianos') || !cuerpoViejo.includes('compilacion')) {
  throw new Error('Un bundle anterior sigue siendo ejecutable.');
}
const worker = await fetch(origen + '/sw.js', { cache: 'no-store' });
const sw = await worker.text();
if (!sw.includes("prefijo + '6'") || !sw.includes("cache: 'reload'")) throw new Error('El Service Worker servido no obliga a releer el documento.');
console.log(JSON.stringify({ html: src, cache: htmlRespuesta.headers.get('cache-control'), worker: "masterexpress-publico-6" }));
