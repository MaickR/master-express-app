// Chrome automatizado con dos contextos separados y datos sintéticos.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

assert.equal(process.env.ME_QA_AUTOMATIZADO, 'true');
assert.equal(process.env.ME_MYSQL_TEST_PORT, '3338');
assert.equal(process.env.ME_QA_WEB_PORT, '5189');
assert.equal(process.env.ME_QA_API_PORT, '8018');
const web = 'http://127.0.0.1:5189';
const api = 'http://127.0.0.1:8018';
const ruta = '/api/administracion/paquetes';
const carpeta = process.argv[2];
let entrada = '';
for await (const parte of process.stdin) entrada += parte;
const { clave } = JSON.parse(entrada);
entrada = '';

const perfil = join(carpeta, 'perfil-chrome-paquetes');
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0',
  '--user-data-dir=' + perfil, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });

async function hasta(condicion, mensaje, limite = 20000) {
  const fin = Date.now() + limite;
  while (Date.now() < fin) {
    if (await condicion()) return;
    await esperar(150);
  }
  throw new Error(mensaje);
}

let canal;
let cdp;
let principal;
try {
  let depuracion;
  await hasta(async () => {
    const archivo = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(() => '');
    const [puerto, destino] = archivo.trim().split(/\r?\n/);
    if (Number(puerto) && destino) depuracion = 'ws://127.0.0.1:' + puerto + destino;
    return depuracion;
  }, 'Chrome no abrió depuración.');
  canal = new WebSocket(depuracion);
  await new Promise((resolve, reject) => {
    canal.addEventListener('open', resolve, { once: true });
    canal.addEventListener('error', reject, { once: true });
  });
  const pendientes = new Map();
  const excepciones = [];
  let secuencia = 0;
  canal.addEventListener('message', ({ data }) => {
    const mensaje = JSON.parse(data);
    if (mensaje.method === 'Runtime.exceptionThrown') excepciones.push(mensaje.params.exceptionDetails.text);
    const llamada = pendientes.get(mensaje.id);
    if (!llamada) return;
    pendientes.delete(mensaje.id);
    clearTimeout(llamada.reloj);
    if (mensaje.error) llamada.reject(new Error(llamada.metodo + ' ' + mensaje.error.message));
    else llamada.resolve(mensaje.result);
  });
  cdp = (metodo, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++secuencia;
    const reloj = setTimeout(() => {
      pendientes.delete(id);
      reject(new Error('Chrome no respondió a ' + metodo));
    }, 15000);
    pendientes.set(id, { metodo, resolve, reject, reloj });
    canal.send(JSON.stringify({ id, method: metodo, params, sessionId }));
  });

  async function crearSesion(correo) {
    const { browserContextId } = await cdp('Target.createBrowserContext');
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
    const enviar = (metodo, datos) => cdp(metodo, datos, sessionId);
    const leer = async (funcion, dato = null) => {
      const estado = await enviar('Runtime.evaluate', {
        expression: '(' + funcion.toString() + ')(' + JSON.stringify(dato) + ')', awaitPromise: true, returnByValue: true,
      });
      if (estado.exceptionDetails) throw new Error('Falló una comprobación dentro de Chrome.');
      return estado.result.value;
    };
    const navegar = () => enviar('Page.navigate', { url: web });
    const ancho = width => enviar('Emulation.setDeviceMetricsOverride', { width, height: 940, deviceScaleFactor: 1, mobile: false });
    const texto = esperado => leer(valor => document.body?.textContent.includes(valor), esperado);
    const punto = selector => leer(valor => {
      const elemento = document.querySelector(valor);
      elemento.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = elemento.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }, selector);
    const pulsar = async selector => {
      await hasta(() => leer(valor => Boolean(document.querySelector(valor)?.getClientRects().length), selector), 'No apareció ' + selector);
      let posicion;
      await hasta(async () => {
        posicion = await punto(selector);
        return leer(([valor, { x, y }]) => document.querySelector(valor)?.contains(document.elementFromPoint(x, y)), [selector, posicion]);
      },
        'El control quedó cubierto: ' + selector);
      await enviar('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...posicion });
      await enviar('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...posicion });
    };
    const boton = async (etiqueta, ambito = '') => {
      const selector = '[data-qa-clic]';
      await hasta(() => leer(([texto, prefijo]) => {
        const control = [...document.querySelectorAll(prefijo + ' button, ' + prefijo + ' [role=menuitemradio]')]
          .find(elemento => elemento.textContent.trim() === texto && elemento.getClientRects().length && !elemento.disabled);
        if (control) control.setAttribute('data-qa-clic', '');
        return Boolean(control);
      }, [etiqueta, ambito]), 'No apareció el botón ' + etiqueta);
      await pulsar(selector);
      await leer(() => document.querySelector('[data-qa-clic]')?.removeAttribute('data-qa-clic'));
    };
    const campo = (selector, valor) => leer(([selector, valor]) => {
      const elemento = document.querySelector(selector);
      const prototipo = elemento.tagName === 'SELECT' ? HTMLSelectElement.prototype
        : elemento.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototipo, 'value').set.call(elemento, valor);
      elemento.dispatchEvent(new Event(elemento.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    }, [selector, valor]);
    const tecla = async (key, windowsVirtualKeyCode) => {
      for (const type of ['keyDown', 'keyUp']) {
        await enviar('Input.dispatchKeyEvent', { key, code: key, type, windowsVirtualKeyCode, nativeVirtualKeyCode: windowsVirtualKeyCode });
      }
    };
    const consulta = (subruta = '', datos) => leer(async ([url, contenido]) => {
      const headers = { Accept: 'application/json' };
      if (contenido) {
        const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN='));
        headers['Content-Type'] = 'application/json';
        headers['X-XSRF-TOKEN'] = decodeURIComponent(csrf.slice(11));
      }
      const respuesta = await fetch(url, {
        method: contenido ? 'POST' : 'GET', credentials: 'include', headers, body: contenido ? JSON.stringify(contenido) : undefined,
      });
      return { estado: respuesta.status, datos: await respuesta.json() };
    }, [api + ruta + subruta, datos]);
    await Promise.all(['Page.enable', 'Runtime.enable', 'Network.enable'].map(metodo => enviar(metodo)));
    await ancho(1440);
    await navegar();
    await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'No abrió el inicio de sesión.');
    await campo('#correo', correo);
    await campo('#contrasena', clave);
    await leer(() => document.querySelector('form').requestSubmit());
    await hasta(() => texto('Panel de administración'), 'No abrió el panel de Administrador.');
    await boton('Paquetes');
    return { ancho, boton, campo, consulta, enviar, leer, navegar, pulsar, punto, tecla, texto };
  }

  principal = await crearSesion('administracion-automatizada@example.invalid');
  const { ancho, boton, campo, consulta, enviar, leer, navegar, pulsar, punto, tecla, texto } = principal;
  const producto = 'Paquete fotografía QA';
  const accion = verbo => '[aria-label="' + verbo + ': ' + producto + '"]';
  await hasta(() => texto('Todavía no hay paquetes en el catálogo.'), 'Falta estado vacío.');
  await boton('Nuevo paquete');
  await campo('#paquete-nombre', producto);
  await campo('#paquete-referencia', '0007-QA');
  await campo('#paquete-descripcion', 'Impresiones y entrega digital');
  for (const precio of ['1e3', '-1', '4.25', '4294967296', '10000000000']) {
    await campo('#paquete-precio', precio);
    await boton('Crear paquete', '[role=dialog]');
    assert.equal(await leer(() => document.activeElement.id), 'paquete-precio');
    assert.equal(await texto('Ingresa un entero'), true);
  }
  assert.equal((await consulta()).datos.meta.total, 0);
  await boton('Agregar componente');
  await campo('[aria-label="Nombre del componente 1"]', 'Impresión QA');
  await campo('[aria-label="Cantidad del componente 1"]', '2');
  await campo('#paquete-precio', '0');
  await campo('#paquete-precio', '0222');
  assert.equal(await leer(() => document.querySelector('#paquete-precio').value), '222');
  await campo('#paquete-precio', '0');
  await boton('Crear paquete', '[role=dialog]');
  await hasta(() => leer(nombre => document.querySelector('h3')?.textContent === nombre, producto), 'El paquete no se creó.');
  await pulsar(accion('Editar'));
  await campo('#paquete-precio', '275000');
  await boton('Guardar cambios', '[role=dialog]');
  await hasta(() => leer(() => !document.querySelector('[role=dialog]') && document.querySelector('main ul[aria-label="Paquetes del catálogo"]').textContent.includes('275.000')),
    'No se reflejó el nuevo precio.');
  const registro = (await consulta()).datos.data[0];
  await navegar();
  await hasta(() => texto('Panel de administración'), 'No se recuperó la sesión después de recargar.');
  await boton('Paquetes');
  await hasta(() => texto('275.000'), 'No se conservó el precio después de recargar.');
  await pulsar(accion('Desactivar'));
  assert.equal(await leer(() => document.activeElement.textContent.trim()), 'Cancelar');
  await tecla('Escape', 27);
  await hasta(() => leer(selector => document.activeElement.matches(selector), accion('Desactivar')), 'El foco no volvió al control.');
  await pulsar(accion('Desactivar'));
  await boton('Desactivar', '[role=alertdialog]');
  await hasta(() => leer(() => !document.querySelector('[role=alertdialog]') && document.querySelector('main ul[aria-label="Paquetes del catálogo"]').textContent.includes('Inactivo')),
    'El paquete no quedó inactivo.');
  await campo('#catalogo-estado', 'activo');
  await hasta(() => texto('No hay paquetes en esta página o con estos filtros.'), 'El filtro Activos devolvió un paquete inactivo.');
  await campo('#catalogo-estado', 'inactivo');
  await campo('#catalogo-buscar', '0007');
  await hasta(() => texto(producto), 'El filtro por referencia no encontró el paquete.');
  await pulsar(accion('Activar'));
  await boton('Activar', '[role=alertdialog]');
  await hasta(() => leer(() => !document.querySelector('[role=alertdialog]')), 'La activación no se guardó.');
  await campo('#catalogo-estado', '');
  await campo('#catalogo-buscar', 'fotografía');
  await hasta(() => texto(producto), 'El filtro por nombre no encontró el paquete.');

  const otra = await crearSesion('catalogo-qa@example.invalid');
  await hasta(() => otra.texto('275.000'), 'La segunda sesión no vio el precio inicial.');
  await otra.enviar('Page.bringToFront');
  const inicio = Date.now();
  const antesDeCambiar = await consulta('/' + registro.id);
  const revalorado = await consulta('/' + registro.id, {
    revision: antesDeCambiar.datos.data.revision, nombre: producto, precio: '398000', descripcion: 'Impresiones y entrega digital',
  });
  assert.equal(revalorado.estado, 200);
  await hasta(() => otra.texto('398.000'), 'La segunda sesión no se actualizó en 30 segundos.', 30000);
  const demora = Date.now() - inicio;

  await enviar('Page.bringToFront');
  const condiciones = offline => enviar('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: offline ? 0 : -1, uploadThroughput: offline ? 0 : -1 });
  const contarConsultas = () => leer(ruta => performance.getEntriesByType('resource')
    .filter(({ name }) => new URL(name).pathname === ruta).length, ruta);
  await condiciones(true);
  await hasta(() => texto('Consulta sin conexión'), 'Falta la consulta administrativa sin conexión.');
  assert.equal(await leer(selector => Boolean(document.querySelector(selector)), accion('Editar')), false);
  const antesDeReconectar = await contarConsultas();
  await condiciones(false);
  await hasta(async () => !await texto('Consulta sin conexión') && await contarConsultas() > antesDeReconectar, 'La reconexión no revalidó.');
  const antesDeFoco = await contarConsultas();
  await leer(() => window.dispatchEvent(new Event('visibilitychange')));
  await hasta(async () => await contarConsultas() > antesDeFoco, 'El foco no revalidó.');
  assert.equal(await leer(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  assert.deepEqual(await leer(() => caches.keys()), []);

  await enviar('Network.setBlockedURLs', { urls: [api + ruta + '?*'] });
  await campo('#catalogo-buscar', 'bloqueo-QA');
  await hasta(() => texto('Volver a intentar'), 'No apareció el error recuperable.');
  await enviar('Network.setBlockedURLs', { urls: [] });
  await boton('Volver a intentar');
  await hasta(() => texto('No hay paquetes en esta página o con estos filtros.'), 'El error no se recuperó.');

  for (let indice = 1; indice <= 25; indice++) {
    assert.equal((await otra.consulta('', { nombre: 'Muestra QA ' + indice, referencia: 'QA-' + indice, precio: '500' })).estado, 201);
  }
  await campo('#catalogo-buscar', '');
  await hasta(() => texto('26 paquetes'), 'Borrar la búsqueda no recuperó todos los paquetes.');
  await boton('Siguiente');
  await hasta(() => texto('Página 2'), 'No abrió la segunda página.');
  assert.equal(await leer(() => document.querySelectorAll('[aria-label="Paquetes del catálogo"] li').length), 1);
  await boton('Anterior');
  await hasta(() => texto('Página 1'), 'No volvió a la primera página.');
  await campo('#catalogo-buscar', '0007');
  await hasta(() => texto(producto), 'El paquete principal no se encontró tras paginar.');
  assert.equal((await consulta('/' + registro.id)).datos.data.referencia, '0007-QA');

  const muestras = [];
  async function medir(ancho, modo) {
    const datos = await leer(() => {
      const visible = elemento => elemento.getClientRects().length;
      const color = valor => valor.match(/[\d.]+/g)?.map(Number) ?? [];
      const componer = (rgb, base) => base.map((canal, i) => rgb[i] * (rgb[3] ?? 1) + canal * (1 - (rgb[3] ?? 1)));
      function fondo(elemento) {
        if (!elemento) return [255, 255, 255];
        const rgb = color(getComputedStyle(elemento).backgroundColor);
        return rgb.length === 3 || rgb[3] === 1 ? rgb.slice(0, 3) : componer(rgb, fondo(elemento.parentElement));
      }
      const luma = rgb => rgb.map(canal => canal / 255).map(canal => canal <= 0.04045
        ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4).reduce((suma, valor, i) => suma + valor * [0.2126, 0.7152, 0.0722][i], 0);
      const elementos = [...document.querySelectorAll('section[aria-labelledby=catalogo-titulo] :is(h2,h3,p,label,span,select,button), [role=dialog] :is(h2,p,label,input,button,textarea)')]
        .filter(el => visible(el) && el.clientWidth > 0 && (el.textContent.trim() || el.value || el.hasAttribute('aria-label')) && !el.disabled);
      const contrastes = elementos.map(el => {
        const base = fondo(el);
        const a = luma(base), b = luma(componer(color(getComputedStyle(el).color), base));
        return { muestra: el.textContent.trim() || el.getAttribute('aria-label') || el.id, razon: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      });
      const dialogo = document.querySelector('[role=dialog]');
      const rect = dialogo?.getBoundingClientRect();
      return {
        desborde: document.documentElement.scrollWidth - innerWidth,
        dialogo: rect ? rect.left >= 0 && rect.right <= innerWidth && dialogo.scrollWidth <= dialogo.clientWidth : true,
        minimo: Math.min(...contrastes.map(({ razon }) => razon)),
        fallos: contrastes.filter(({ razon }) => razon < 4.5),
      };
    });
    muestras.push({ ancho, modo, ...datos });
  }
  for (const [tema, medio] of [['Claro', 'light'], ['Oscuro', 'dark'], ['Sistema', 'light'], ['Sistema', 'dark']]) {
    await ancho(1440);
    await enviar('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: medio }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await pulsar('[aria-label^="Tema visual:"]');
    await boton(tema, '[role=menu]');
    await hasta(() => leer(oscuro => document.documentElement.classList.contains('dark') === oscuro, medio === 'dark'), 'El tema no se aplicó.');
    for (const medida of [320, 390, 425, 768, 1024, 1280, 1440, 1920]) {
      await ancho(medida);
      await medir(medida, tema + '-' + medio);
      await pulsar(accion('Editar'));
      await hasta(() => leer(() => Boolean(document.querySelector('#paquete-precio'))), 'No abrió el formulario responsive.');
      await medir(medida, tema + '-' + medio + '-editor');
      await hasta(() => leer(() => document.querySelector('[role=dialog]')?.contains(document.activeElement)), 'El foco no entró al editor.');
      await esperar(250);
      await tecla('Escape', 27);
      await hasta(() => leer(() => !document.querySelector('[role=dialog]')), 'No cerró el editor.');
    }
  }
  await writeFile(join(carpeta, 'contraste-paquetes.json'), JSON.stringify(muestras, null, 2));
  const fallos = muestras.filter(muestra => muestra.fallos.length || muestra.desborde > 0 || !muestra.dialogo);
  assert.deepEqual(fallos, [], 'Contraste o desborde de catálogo.');
  await ancho(390);
  await enviar('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const detalle = accion('Ver detalle');
  assert.equal(await leer(selector => document.querySelector(selector).getBoundingClientRect().height, detalle), 44);
  await enviar('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await punto(detalle)] });
  await enviar('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await hasta(() => texto('Impresiones y entrega digital'), 'El detalle no abrió con toque emulado.');
  const imagen = await enviar('Page.captureScreenshot', { format: 'png' });
  await writeFile(join(carpeta, 'paquetes-detalle-390.png'), Buffer.from(imagen.data, 'base64'));
  assert.deepEqual(excepciones, []);
  const resultado = { chrome: (await cdp('Browser.getVersion')).product, demora_ms: demora, muestras: muestras.length,
    contraste_minimo: Math.min(...muestras.map(muestra => muestra.minimo)).toFixed(2) };
  await writeFile(join(carpeta, 'resultado-paquetes.json'), JSON.stringify(resultado, null, 2));
  console.log('PASS Chrome ' + JSON.stringify(resultado));
} catch (error) {
  if (principal) {
    const imagen = await principal.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
    if (imagen) await writeFile(join(carpeta, 'paquetes-error.png'), Buffer.from(imagen.data, 'base64'));
  }
  throw error;
} finally {
  if (canal?.readyState === WebSocket.OPEN) {
    await cdp('Browser.close').catch(() => {});
    canal.close();
  }
  chrome.kill();
}
