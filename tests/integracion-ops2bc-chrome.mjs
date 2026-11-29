// Recorrido combinado focalizado; no ejecuta migraciones ni modifica cuentas previas.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
const aceptacion = process.argv.includes('--aceptacion');
assert.equal(process.env.ME_MYSQL_TEST_PORT, aceptacion ? '3328' : '3338');
assert.equal(process.env.ME_QA_WEB_PORT, aceptacion ? '5188' : '5189');
assert.equal(process.env.ME_QA_API_PORT, aceptacion ? '8008' : '8018');
assert.equal(aceptacion ? process.env.ME_QA_INTEGRACION_APROBADA : process.env.ME_QA_AUTOMATIZADO, 'true');
let entrada = ''; for await (const parte of process.stdin) entrada += parte;
const { clave } = JSON.parse(entrada); entrada = '';
const sufijo = randomBytes(6).toString('hex');
const carpeta = process.argv[2];
const fixture = await new Promise((resolve, reject) => {
  const hijo = spawn('php', ['../../tests/soporte-integracion-ops2bc.php'], { cwd: 'apps/api', env: process.env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  let salida = ''; hijo.stdout.on('data', dato => { salida += dato; }); hijo.stderr.on('data', () => {});
  hijo.on('error', reject); hijo.on('close', codigo => { if (codigo !== 0) return reject(new Error('No se prepararon las sesiones sintéticas.')); try { resolve(JSON.parse(salida)); } catch { writeFile(join(carpeta, 'diagnostico-fixture-privado.txt'), salida).finally(() => reject(new Error('Respuesta inválida de preparación; consultar diagnóstico privado.'))); } });
  hijo.stdin.end(JSON.stringify({ clave, sufijo }));
});
await mkdir(carpeta, { recursive: true });
await writeFile(join(carpeta, 'fixture-' + sufijo + '.json'), JSON.stringify(fixture));
const capturas = join(carpeta, 'chrome');
const perfil = join(carpeta, 'perfil-chrome-' + randomBytes(4).toString('hex'));
await mkdir(capturas, { recursive: true });
const web = 'http://127.0.0.1:' + process.env.ME_QA_WEB_PORT;
const api = 'http://127.0.0.1:' + process.env.ME_QA_API_PORT;
const navegador = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless', '--disable-background-networking', '--no-first-run', '--remote-debugging-port=0',
  `--user-data-dir=${perfil}`, '--window-size=1440,1000', 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
let conexion;
let cerrarNavegador;
let cdpCapturaError;
async function hasta(fn, mensaje) {
  for (let intento = 0; intento < 100; intento++) { if (await fn()) return; await esperar(200); }
  throw new Error(mensaje);
}
try {
  let depuracion;
  await hasta(async () => {
    const texto = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(() => '');
    const [puerto, ruta] = texto.trim().split(/\r?\n/);
    if (Number(puerto) && ruta) depuracion = { puerto, ruta };
    return depuracion;
  }, 'Chrome no abrió depuración.');
  conexion = new WebSocket(`ws://127.0.0.1:${depuracion.puerto}${depuracion.ruta}`);
  await new Promise(resolve => conexion.addEventListener('open', resolve, { once: true }));
  let numero = 0, sesion;
  const pendientes = new Map();
  const errores = [];
  conexion.addEventListener('message', ({ data }) => {
    const mensaje = JSON.parse(data);
    if (mensaje.method === 'Runtime.exceptionThrown') errores.push(mensaje.params.exceptionDetails.text);
    if (mensaje.method === 'Page.javascriptDialogOpening') void cdp('Page.handleJavaScriptDialog', { accept: true });
    const llamada = pendientes.get(mensaje.id);
    if (!llamada) return;
    pendientes.delete(mensaje.id);
    clearTimeout(llamada.temporizador);
    if (mensaje.error) llamada.reject(new Error(`CDP ${llamada.metodo}`));
    else llamada.resolve(mensaje.result);
  });
  function cdp(metodo, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++numero;
      const temporizador = setTimeout(() => reject(new Error(`Tiempo agotado: ${metodo}`)), 18000);
      pendientes.set(id, { resolve, reject, temporizador, metodo });
      conexion.send(JSON.stringify({ id, method: metodo, params, sessionId: metodo.startsWith('Target.') || metodo.startsWith('Browser.') ? undefined : sesion }));
    });
  }
  cerrarNavegador = () => cdp('Browser.close');
  cdpCapturaError = () => cdp('Page.captureScreenshot', { format: 'png' });
  async function leer(fn, dato) {
    const resultado = await cdp('Runtime.evaluate', { expression: `(${fn.toString()})(${JSON.stringify(dato ?? null)})`, returnByValue: true, awaitPromise: true });
    if (resultado.exceptionDetails) throw new Error('Falló una comprobación del navegador.');
    return resultado.result.value;
  }
  const { targetInfos } = await cdp('Target.getTargets');
  sesion = (await cdp('Target.attachToTarget', { targetId: targetInfos.find(objeto => objeto.type === 'page').targetId, flatten: true })).sessionId;
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  const navegar = ruta => cdp('Page.navigate', { url: web + ruta });
  const texto = valor => leer(textoBuscado => (document.body?.textContent.includes(textoBuscado) ?? false), valor);
  async function clicSelector(selector) {
    await esperar(350);
    const punto = await leer(valor => {
      const elemento = document.querySelector(valor);
      elemento.scrollIntoView({ block: 'center' });
      const rect = elemento.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }, selector);
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...punto });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...punto });
  }
  async function clic(etiqueta) {
    if (etiqueta === 'Cerrar diálogo') await hasta(() => leer(() => document.querySelector('[role=dialog]')?.getAttribute('aria-busy') !== 'true'), 'La operación no terminó.');
    let selector;
    await hasta(async () => {
      selector = await leer(valor => {
        const elementos = [...document.querySelectorAll('button,a,[role="menuitem"],[role="menuitemradio"]')];
        const indice = elementos.findIndex(elemento => elemento.textContent.trim() === valor && elemento.getClientRects().length && (valor !== 'Registrar graduando' || elemento.tagName === 'BUTTON'));
        if (indice < 0) return null;
        elementos[indice].setAttribute('data-qa-control', 'seleccionado');
        return '[data-qa-control="seleccionado"]';
      }, etiqueta);
      return selector;
    }, 'No apareció control: ' + etiqueta);
    await clicSelector(selector);
    await leer(() => document.querySelector('[data-qa-control]')?.removeAttribute('data-qa-control'));
    if (etiqueta === 'Cerrar diálogo') await hasta(() => leer(() => !document.querySelector('[role=dialog]')), 'El diálogo no cerró.');
    if (etiqueta === 'Registrar graduando') await hasta(() => leer(() => !!document.querySelector('[role=dialog] input')), 'No abrió formulario.');
  }
  const campo = (selector, valor) => leer(([selectorCampo, valorCampo]) => {
    const elemento = document.querySelector(selectorCampo);
    const setter = Object.getOwnPropertyDescriptor(elemento.tagName === 'SELECT' ? HTMLSelectElement.prototype : elemento.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
    setter.call(elemento, valorCampo);
    elemento.dispatchEvent(new Event(elemento.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }, [selector, valor]);
  const enviar = selector => leer(valor => document.querySelector(valor).requestSubmit(), selector);

  const dimensiones = (width, height = 1000) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const solicitud = (ruta, cuerpo) => leer(async ([origen, rutaApi, datos]) => {
    const headers = { Accept: 'application/json' };
    if (datos) {
      const cookie = document.cookie.split('; ').find(valor => valor.startsWith('XSRF-TOKEN='));
      headers['Content-Type'] = 'application/json'; headers['X-XSRF-TOKEN'] = decodeURIComponent(cookie.slice(11));
    }
    const respuesta = await fetch(origen + rutaApi, { method: datos ? 'POST' : 'GET', credentials: 'include', headers, body: datos ? JSON.stringify(datos) : undefined });
    return { estado: respuesta.status, datos: await respuesta.json().catch(() => null) };
  }, [api, ruta, cuerpo]);
  async function ingresar(correo) {
    await navegar('/');
    await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'No apareció ingreso.');
    await campo('#correo', correo); await campo('#contrasena', clave); await enviar('form');
    await hasta(() => leer(() => !document.querySelector('#correo') && Boolean(document.querySelector('main'))), 'No abrió sesión.');
  }
  async function salir() { await solicitud('/logout', {}); await navegar('/'); }
  async function campoEtiqueta(etiqueta, valor) {
    const selector = await leer(texto => {
      const etiqueta = [...document.querySelectorAll('[role="dialog"] label')].find(el => el.textContent.trim().startsWith(texto));
      const control = etiqueta?.querySelector('input,select');
      if (!control) throw new Error('Falta campo');
      control.setAttribute('data-qa-campo', 'actual'); return '[data-qa-campo="actual"]';
    }, etiqueta);
    await campo(selector, valor);
    await leer(() => document.querySelector('[data-qa-campo]')?.removeAttribute('data-qa-campo'));
  }
  const captura = async nombre => { const imagen = await cdp('Page.captureScreenshot', { format: 'png' }); await writeFile(join(capturas, nombre + '.png'), Buffer.from(imagen.data, 'base64')); };
  await dimensiones(1440);
  await ingresar(fixture.cuentas.administrador.correo);
  const estados = {};
  for (const ruta of ['/api/administracion/paquetes','/api/graduandos','/api/eventos','/api/administracion/cuentas']) {
    const r = await solicitud(ruta); estados[ruta] = r.estado; assert.equal(r.estado, 200, ruta);
  }
  await clic('Paquetes'); await hasta(() => texto('Nuevo paquete'), 'Paquetes no está disponible.');
  const paquete = await solicitud('/api/administracion/paquetes', { referencia: 'QA-' + sufijo, nombre: 'QA no comercial ' + sufijo, precio: 0, descripcion: 'Registro sintético de aceptación. No usar en ventas.', componentes: [] });
  assert.equal(paquete.estado, 201);
  const paqueteId = paquete.datos.data.id;
  assert.equal((await solicitud('/api/administracion/paquetes/' + paqueteId, { nombre: 'QA no comercial editado ' + sufijo, precio: 0, descripcion: 'Registro sintético no comercial.', componentes: [], revision: 1 })).estado, 200);
  await clic('Registros de Graduandos'); await hasta(() => texto('Graduandos e inscripciones'), 'No abre Graduandos.');
  await clic('Registrar graduando');
  await campoEtiqueta('Nombre completo', 'QA Graduando ' + sufijo);
  await campoEtiqueta('Tipo de documento', 'CC');
  const documento = '0000' + String(Math.floor(Math.random()*90000000)+10000000);
  await campoEtiqueta('Número de documento', documento);
  await clicSelector('[role=dialog] input[type=checkbox]'); await clic('Guardar perfil');
  await hasta(() => texto('El perfil quedó guardado.'), 'No guardó el perfil.');
  const graduando = (await solicitud('/api/graduandos?buscar=' + documento)).datos.data[0];
  assert.equal(graduando.numero_documento, documento);
  await campo('#gestion-buscar-graduando', documento); await hasta(() => texto('QA Graduando ' + sufijo), 'No funciona búsqueda.');
  await clic('Editar perfil'); await campoEtiqueta('Nombre completo', 'QA Graduando editado ' + sufijo);
  await clicSelector('[role=dialog] input[type=checkbox]'); await clic('Guardar perfil');
  await hasta(() => texto('El perfil quedó guardado.'), 'No guardó edición.');
  await hasta(() => leer(() => !document.querySelector('[role=dialog]')), 'No cerró edición.');
  await clic('Ver detalle'); await hasta(() => leer(() => document.querySelector('[role=dialog] select')?.options.length > 1), 'No carga programación.');
  await campoEtiqueta('Evento disponible', fixture.evento_id); await campoEtiqueta('Ceremonia', fixture.ceremonia_id);
  await campoEtiqueta('Programa académico', 'Programa sintético QA');
  await clicSelector('[role=dialog] input[type=checkbox]'); await clic('Confirmar inscripción');
  await hasta(() => texto('La inscripción quedó confirmada.'), 'No confirmó inscripción.'); await clic('Cerrar diálogo');
  assert.equal((await solicitud('/api/registros?graduando_id=' + graduando.id)).datos.data.length, 1);
  const vinculacion = await solicitud('/api/administracion/vinculos-graduandos', { graduando_id: graduando.id, cuenta_id: fixture.cuentas.graduando.id });
  assert.equal(vinculacion.estado, 201);
  assert.equal((await solicitud('/api/graduandos?institucion_id='+fixture.institucion_id+'&sede_id='+fixture.sede_id+'&evento_id='+fixture.evento_id+'&ceremonia_id='+fixture.ceremonia_id)).datos.data.some(fila=>fila.id===graduando.id), true);
  assert.equal((await solicitud('/api/graduandos?buscar='+documento+'&page=2')).datos.data.length, 0);
  assert.equal(await leer(() => [...document.querySelectorAll('main button')].find(el=>el.textContent.trim()==='Siguiente')?.disabled), true);
  await navegar('/'); await hasta(() => texto('Panel de administración'), 'No recuperó sesión.');
  const total = (await solicitud('/api/graduandos')).datos.total;
  await hasta(() => leer(numero => [...document.querySelectorAll('.panel-indicador')].some(el=>el.textContent.includes('Graduandos')&&el.textContent.includes(String(numero))), total), 'El indicador no coincide con Laravel.');
  if (process.env.ME_ADMIN_FINAL === 'true') {
    for (const titulo of ['Colaboradores', 'Eventos', 'Pagos', 'Ingresos', 'Gastos', 'Pendientes de atención']) {
      assert.equal(await texto(titulo), true, 'Falta en el panel: ' + titulo);
    }
    await leer(() => document.querySelector('.panel-indicador')?.click());
    await hasta(() => leer(() => !!document.querySelector('[role="dialog"]')), 'El indicador no abre el detalle.');
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'Escape no cerró el detalle.');
    await clic('Gastos'); await hasta(() => texto('Nuevo gasto'), 'No abre Gastos.');
    await clic('Resumen Financiero'); await hasta(() => texto('Resultado de caja'), 'No abre el resumen financiero.');
    await clic('Reportes'); await hasta(() => texto('Resumen operativo'), 'No abre reportes.');
    await clic('Comunicaciones'); await hasta(() => texto('Avisos transaccionales'), 'No abre comunicaciones.');
    await clic('Panel Principal'); await hasta(() => texto('Indicadores de la operación'), 'No volvió al panel.');
    for (const ancho of [425, 1024, 1280, 1920]) {
      await dimensiones(ancho, ancho >= 1280 ? 900 : 800);
      const desborde = await leer(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(desborde <= 1, 'Desborde horizontal en ' + ancho);
    }
    await dimensiones(1440);
  }
  await clic('Registros de Graduandos'); await hasta(() => texto('Graduandos e inscripciones'), 'No abre listado.');
  await campo('#gestion-buscar-graduando', documento); await hasta(() => texto('QA Graduando editado ' + sufijo), 'No persistió tras recargar.');
  const responsive = [];
  async function seleccionarPanel(nombre, ancho) {
    if (ancho < 1024) {
      await clicSelector('button[aria-label="Abrir menú del panel"]');
      await hasta(() => leer(() => !!document.querySelector('.panel-menu-movil[data-state="open"]')), 'No abrió menú móvil.');
    }
    await clic(nombre);
    await hasta(() => leer(() => !document.querySelector('.panel-menu-movil[data-state="open"]')), 'No cerró navegación móvil.');
  }
  for (const modo of ['Claro','Oscuro']) {
    await leer(() => document.querySelector('[aria-label^="Tema visual:"]').focus());
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
    await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
    await hasta(() => leer(() => !!document.querySelector('[role=menu][aria-label="Tema visual"]')), 'No abre tema.'); await clic(modo);
    for (const ancho of [320,390,768]) {
      await dimensiones(ancho); await esperar(300);
      for (const vista of ['Paquetes','Registros de Graduandos']) {
        await seleccionarPanel(vista,ancho);
        await hasta(() => texto(vista === 'Paquetes' ? 'Nuevo paquete' : 'Graduandos e inscripciones'), 'No abre módulo desde menú móvil.');
        responsive.push(await leer(([ancho,vista,modo]) => ({ ancho,vista,modo,desbordamiento:document.documentElement.scrollWidth-innerWidth }), [ancho,vista,modo]));
      }
    }
  }
  assert.equal(responsive.some(fila=>fila.desbordamiento>0), false);
  await dimensiones(1440);
  await solicitud('/api/administracion/paquetes/'+paqueteId+'/estado', { activo:false, revision:2 });
  await salir(); await ingresar(fixture.cuentas.colaborador.correo);
  assert.equal((await solicitud('/api/graduandos/' + graduando.id)).estado,404);
  assert.equal((await solicitud('/api/administracion/paquetes')).estado,200);
  const propio = await solicitud('/api/graduandos', { nombre_completo:'QA captura colaborador '+sufijo, operation_id:randomUUID() });
  assert.equal(propio.estado,201);
  assert.equal((await solicitud('/api/ceremonias/'+fixture.ceremonia_id+'/registros',{graduando_id:propio.datos.data.id,evento_id:fixture.evento_id,operation_id:randomUUID()})).estado,201);
  await salir(); await ingresar(fixture.cuentas.institucion.correo);
  const institucional = await solicitud('/api/graduandos?evento_id='+fixture.evento_id);
  assert.equal(institucional.estado,200); assert.equal(institucional.datos.data.length,2);
  assert.equal((await solicitud('/api/graduandos?institucion_id=999999999')).datos.data.length,0);
  assert.equal((await solicitud('/api/graduandos/'+graduando.id,{nombre_completo:'No permitido',revision:2})).estado,403);
  await salir(); await ingresar(fixture.cuentas.graduando.correo);
  const personal = await solicitud('/api/graduandos'); assert.equal(personal.estado,200); assert.equal(personal.datos.data.length,1); assert.equal(personal.datos.data[0].id,graduando.id);
  await salir(); await ingresar(fixture.cuentas.administrador.correo);
  assert.equal((await solicitud('/api/eventos/'+fixture.evento_id+'/cancelacion',{})).estado,200);
  assert.equal((await solicitud('/api/administracion/paquetes')).estado,200);
  assert.equal((await solicitud('/api/graduandos')).estado,200);
  assert.deepEqual(errores,[]);
  await writeFile(join(capturas,'resultado-integracion.json'),JSON.stringify({ resultado:'PASS',aceptacion,navegador:(await cdp('Browser.getVersion')).product,estados,responsive,cuentas_sinteticas:Object.values(fixture.cuentas).map(c=>c.id),graduando_id:graduando.id,paquete_id:paqueteId,evento_id:fixture.evento_id },null,2));
  console.log('PASS Integración combinada: HTTP 200 de Paquetes/Graduandos/Eventos/Cuentas, captura, edición, inscripción, vínculo, persistencia, filtros, paginación, indicador, cuatro roles y móvil focalizado.');
  console.log('Evidencia: '+capturas);
} catch (error) {
  const fallo = await cdpCapturaError?.().catch(() => {});
  if (fallo) await writeFile(join(capturas, 'fallo.png'), Buffer.from(fallo.data, 'base64'));
  console.log('Evidencia: ' + capturas);
  throw error;
} finally {
  await cerrarNavegador?.().catch(() => {});
  conexion?.close(); navegador.kill();
}
