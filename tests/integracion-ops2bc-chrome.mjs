// Recorrido combinado focalizado; no ejecuta migraciones ni modifica cuentas previas.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
const aceptacion = process.argv.includes('--aceptacion');
const soloComercio = process.argv.includes('--solo-comercio');
const cierre = process.argv.includes('--cierre-admin');
if (cierre) assert.ok(soloComercio && !aceptacion);
if (soloComercio) assert.ok(!aceptacion && process.env.ME_ADMIN_FINAL === 'true');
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
async function hasta(fn, mensaje, intentos = 100) {
  for (let intento = 0; intento < intentos; intento++) { if (await fn()) return; await esperar(200); }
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
      const temporizador = setTimeout(() => reject(new Error(`Tiempo agotado: ${metodo}`)), metodo === 'Page.navigate' ? 45000 : 18000);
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
  async function navegar(ruta) {
    const destino = web + ruta;
    try {
      const respuesta = await cdp('Page.navigate', { url: destino });
      if (respuesta.errorText) throw new Error(respuesta.errorText);
    } catch (error) {
      // Chrome puede terminar de renderizar aunque se pierda la respuesta del comando CDP.
      const visible = await leer(url => location.href === url && document.readyState !== 'loading', destino).catch(() => false);
      if (!visible) throw error;
    }
  }
  const texto = valor => leer(textoBuscado => (document.body?.textContent.includes(textoBuscado) ?? false), valor);
  async function recargarPagina() {
    const origen = await leer(() => performance.timeOrigin);
    await cdp('Page.reload');
    await hasta(() => leer(anterior => performance.timeOrigin !== anterior && document.readyState !== 'loading', origen).catch(() => false),
      'No terminó de cargar el documento nuevo.', 300);
  }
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
  async function clic(etiqueta, ambito = 'button,a,[role="menuitem"],[role="menuitemradio"]') {
    if (etiqueta === 'Cerrar diálogo') await hasta(() => leer(() => document.querySelector('[role=dialog]')?.getAttribute('aria-busy') !== 'true'), 'La operación no terminó.');
    let selector;
    await hasta(async () => {
      selector = await leer(([valor, alcance]) => {
        const elementos = [...document.querySelectorAll(alcance)];
        const indice = elementos.findIndex(elemento => elemento.textContent.trim() === valor && elemento.getClientRects().length && (valor !== 'Registrar graduando' || elemento.tagName === 'BUTTON'));
        if (indice < 0) return null;
        elementos[indice].setAttribute('data-qa-control', 'seleccionado');
        return '[data-qa-control="seleccionado"]';
      }, [etiqueta, ambito]);
      return selector;
    }, 'No apareció control: ' + etiqueta);
    await clicSelector(selector);
    await leer(() => document.querySelector('[data-qa-control]')?.removeAttribute('data-qa-control'));
    if (etiqueta === 'Cerrar diálogo') await hasta(() => leer(() => !document.querySelector('[role=dialog]')), 'El diálogo no cerró.');
    if (etiqueta === 'Registrar graduando') await hasta(() => leer(() => !!document.querySelector('[role=dialog] input')), 'No abrió formulario.');
  }
  async function clicDentro(etiqueta, referencia) {
    await hasta(() => leer(([nombre, texto]) => {
      const boton = [...document.querySelectorAll('main button')].find(el => el.textContent.trim() === nombre
        && el.closest('article')?.textContent.includes(texto));
      boton?.setAttribute('data-qa-control-contextual', '');
      return Boolean(boton);
    }, [etiqueta, referencia]), 'No apareció el control ' + etiqueta + ' para ' + referencia);
    await clicSelector('[data-qa-control-contextual]');
    await leer(() => document.querySelector('[data-qa-control-contextual]')?.removeAttribute('data-qa-control-contextual'));
  }
  async function abrirVenta(nombre) {
    await hasta(() => leer(texto => {
      const boton = [...document.querySelectorAll('main button.panel-acceso')].find(el => el.textContent.includes(texto));
      boton?.setAttribute('data-qa-venta', '');
      return Boolean(boton);
    }, nombre), 'No apareció la venta esperada.');
    await clicSelector('[data-qa-venta]');
    await leer(() => document.querySelector('[data-qa-venta]')?.removeAttribute('data-qa-venta'));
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
    if (!await leer(() => Boolean(document.querySelector('#correo'))).catch(() => false)) await navegar('/');
    await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'No apareció ingreso.', 300);
    await campo('#correo', correo); await campo('#contrasena', clave); await enviar('form');
    await hasta(() => leer(() => !document.querySelector('#correo') && Boolean(document.querySelector('main'))), 'No abrió sesión.');
  }
  async function salir() {
    assert.equal((await solicitud('/logout', {})).estado, 204);
    await navegar('/');
    await hasta(() => leer(() => Boolean(document.querySelector('#correo'))).catch(() => false), 'No regresó al ingreso.', 300);
  }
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
  const estados = {}, responsive = [], visualFinal = [], visualPrimarias = [];
  const apariencia = [
    ['Claro', 'light', 'light'], ['Oscuro', 'dark', 'dark'],
    ['Sistema claro', 'system', 'light'], ['Sistema oscuro', 'system', 'dark'],
  ];
  let graduandoId, paqueteId;
  if (!soloComercio) {
    await dimensiones(1440);
    await ingresar(fixture.cuentas.administrador.correo);
    for (const ruta of ['/api/administracion/paquetes','/api/graduandos','/api/eventos','/api/administracion/cuentas']) {
      const r = await solicitud(ruta); estados[ruta] = r.estado; assert.equal(r.estado, 200, ruta);
    }
    await clic('Paquetes'); await hasta(() => texto('Nuevo paquete'), 'Paquetes no está disponible.');
    const paquete = await solicitud('/api/administracion/paquetes', { referencia: 'QA-' + sufijo, nombre: 'QA no comercial ' + sufijo, precio: 0, descripcion: 'Registro sintético de aceptación. No usar en ventas.', componentes: [] });
    assert.equal(paquete.estado, 201);
    paqueteId = paquete.datos.data.id;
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
    graduandoId = graduando.id;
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
      await leer(() => document.querySelector('.panel-indicador')?.focus());
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      await hasta(() => leer(() => !!document.querySelector('[role="dialog"]')), 'El indicador no abre el detalle.');
      const contraste = await leer(() => {
        const dialogo = document.querySelector('[role="dialog"]');
        const descripcion = dialogo.querySelector('p');
        const luminancia = color => {
          const canales = color.match(/[0-9.]+/g).slice(0, 3).map(canal => Number(canal)/255);
          const lineales = canales.map(n => n <= 0.04045 ? n/12.92 : ((n+0.055)/1.055)**2.4);
          return lineales[0]*0.2126 + lineales[1]*0.7152 + lineales[2]*0.0722;
        };
        const niveles = [luminancia(getComputedStyle(dialogo).backgroundColor), luminancia(getComputedStyle(descripcion).color)].sort((a,b) => a-b);
        return (niveles[1]+0.05)/(niveles[0]+0.05);
      });
      assert.ok(contraste >= 4.5, 'El contraste del detalle es ' + contraste);
      visualFinal.push({ modulo: 'Detalle de indicador', contraste, teclado: true });
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await hasta(() => leer(() => !document.querySelector('[role="dialog"]') && document.activeElement.matches('.panel-indicador')), 'Escape no cerró el detalle y devolvió el foco.');
      await clic('Gastos'); await hasta(() => texto('Nuevo gasto'), 'No abre Gastos.');
      await clic('Resumen Financiero'); await hasta(() => texto('Resultado de caja'), 'No abre el resumen financiero.');
      await clic('Reportes'); await hasta(() => texto('Resumen operativo'), 'No abre reportes.');
      await clic('Comunicaciones'); await hasta(() => texto('Avisos transaccionales'), 'No abre comunicaciones.');
      await clic('Panel Principal'); await hasta(() => texto('Indicadores de la operación'), 'No volvió al panel.');
      for (const ancho of [425, 1024, 1280, 1920]) {
        await dimensiones(ancho, ancho >= 1280 ? 900 : 800);
        const desborde = await leer(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(desborde <= 1, 'Desborde horizontal en ' + ancho);
        visualFinal.push({ modulo: 'Panel Principal', ancho, desborde });
      }
      await dimensiones(1440);
      const panel = await cdpCapturaError();
      await writeFile(join(capturas, 'panel-administrador-qa.png'), Buffer.from(panel.data, 'base64'));
    }
    await clic('Registros de Graduandos'); await hasta(() => texto('Graduandos e inscripciones'), 'No abre listado.');
    await campo('#gestion-buscar-graduando', documento); await hasta(() => texto('QA Graduando editado ' + sufijo), 'No persistió tras recargar.');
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
  }
  let comercio = null;
  let gastoCierre;
  const modales = [];
  let cierreFinanciero = null;
  const archivosAdmin = [];
  if (cierre) {
    await dimensiones(1440);
    await ingresar(fixture.cuentas.administrador.correo);
    await hasta(() => leer(() => {
      const nombre = document.querySelector('[aria-label^="Conectividad"]')?.getAttribute('aria-label');
      return nombre === 'Conectividad · Conectado';
    }), 'El indicador global no comprobó Laravel.');
    await hasta(() => leer(async () => {
      if (!(await indexedDB.databases()).some(base => base.name === 'masterexpress-operacion')) return false;
      return new Promise(resolver => {
        const apertura = indexedDB.open('masterexpress-operacion');
        apertura.onerror = () => resolver(false);
        apertura.onsuccess = () => {
          const base = apertura.result;
          if (!base.objectStoreNames.contains('consultas')) { base.close(); resolver(false); return; }
          const consulta = base.transaction('consultas', 'readonly').objectStore('consultas').getAll();
          consulta.onerror = () => { base.close(); resolver(false); };
          consulta.onsuccess = () => {
            base.close();
            resolver(consulta.result.some(copia => copia.clave === 'operacion' &&
              copia.agenda.length <= 25 && copia.catalogo.length <= 25 && Object.keys(copia.datos).length === 6));
          };
        };
      });
    }), 'El Administrador no preparó automáticamente la copia acotada en IndexedDB.');
    await hasta(() => leer(() => {
      const control = document.querySelector('[aria-label^="Conectividad"]');
      if (control?.getAttribute('aria-expanded') === 'true') return true;
      control?.click();
      return false;
    }), 'El indicador de conectividad no abrió su información.');
    await hasta(() => texto('Copia disponible'), 'El indicador no muestra la copia ya verificada en IndexedDB.');
    await hasta(() => texto('Última actualización'), 'La copia no muestra la fecha de actualización.');
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    for (let i = 0; i < 6; i++) {
      await hasta(() => leer(() => document.querySelectorAll('.panel-indicadores > button').length === 6), 'El panel debe tener seis indicadores.');
      await clicSelector('.panel-indicadores > button:nth-child(' + (i + 1) + ')');
      await hasta(() => leer(() => Boolean(document.querySelector('[role="dialog"]'))), 'No abrió el indicador.');
      modales.push(await leer(() => document.querySelector('[role="dialog"] h2').textContent));
      await hasta(() => leer(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement)), 'El foco no entró al indicador.');
      await esperar(250);
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'Escape no cerró el indicador.');
    }
    assert.deepEqual(modales, ['Graduandos', 'Colaboradores', 'Eventos', 'Pagos', 'Ingresos', 'Gastos']);
    for (const [tema, preferencia, sistema] of apariencia) {
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: sistema }] });
      await leer(modo => localStorage.setItem('theme', modo), preferencia);
      await recargarPagina();
      await hasta(() => texto('Pendientes de atención'), 'No cargó el panel al cambiar el tema.');
      const oscuro = preferencia === 'dark' || (preferencia === 'system' && sistema === 'dark');
      assert.equal(await leer(() => document.documentElement.classList.contains('dark')), oscuro, 'Tema no aplicado: ' + tema);
      for (const ancho of [320, 390, 425, 768, 1024, 1280, 1440, 1920]) {
        await dimensiones(ancho, 900);
        const desborde = await leer(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(desborde <= 1, 'Desborde del panel en ' + ancho + ' · ' + tema);
        visualFinal.push({ tema, ancho, desborde });
      }
    }
    await dimensiones(390, 850);
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await hasta(() => leer(() => Boolean(document.querySelector('.panel-indicadores > button'))), 'El panel no mostró el indicador táctil.');
    const puntoIndicador = await leer(() => {
      const tarjeta = document.querySelector('.panel-indicadores > button');
      tarjeta.scrollIntoView({ block: 'center' });
      const caja = tarjeta.getBoundingClientRect();
      return { x: caja.x + caja.width / 2, y: caja.y + caja.height / 2 };
    });
    await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [puntoIndicador] });
    await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await hasta(() => leer(() => Boolean(document.querySelector('[role="dialog"]'))), 'El toque no abrió el indicador.');
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await hasta(() => leer(() => document.querySelector('[role="dialog"]')?.contains(document.activeElement)), 'El toque no transfirió el foco.');
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'El diálogo abierto por toque no cerró.');
    await cdp('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await hasta(() => leer(() => Math.abs(visualViewport.scale - 2) < 0.01), 'Chrome no aplicó zoom de página al 200 %.');
    await cdp('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    visualFinal.push({ toqueEmulado: true, zoomDePagina: 200 });
    await dimensiones(1440);
    const panelCierre = await cdpCapturaError();
    await writeFile(join(capturas, 'panel-administrador-cierre.png'), Buffer.from(panelCierre.data, 'base64'));
    const fecha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Bogota' }).format(new Date());
    const casos = [['Gasto de cierre principal ficticio', '40000'], ['Gasto de cierre complementario ficticio', '20000']];
    for (const [concepto, importe_cop] of casos) {
      const gasto = await solicitud('/api/administracion/gastos', { operation_id: randomUUID(), fecha, concepto, categoria: 'Operación', importe_cop });
      assert.equal(gasto.estado, 201);
    }
    gastoCierre = { fecha, casos };
    await clic('Asignaciones de vendedores');
    await hasta(() => texto('Graduando comercial ficticio'), 'No apareció la inscripción de ensayo.');
    await campo('main select[name="vendedor_id"]', String(fixture.cuentas.vendedor.id));
    await clic('Asignar vendedor');
    await clic('Confirmar');
    const asignacionEnPantalla = () => leer(() => [...document.querySelectorAll('article')].some(fila =>
      fila.textContent.includes('Graduando comercial ficticio') && fila.textContent.includes('Retirar asignación')));
    await hasta(asignacionEnPantalla, 'La asignación no quedó vigente.');
    await campo('main select[name="vendedor_id"]', '');
    await hasta(asignacionEnPantalla, 'El vendedor asignado depende del selector.');
    const asignaciones = await solicitud('/api/comercial/asignaciones?programacion=activa');
    assert.equal(asignaciones.estado, 200);
    assert.ok(asignaciones.datos.totales.con_asignacion >= 1);
    assert.equal(asignaciones.datos.totales.inscritos,
      asignaciones.datos.totales.con_asignacion + asignaciones.datos.totales.sin_asignacion);
    assert.ok(asignaciones.datos.inscripciones.data.find(fila => fila.id === fixture.comercial.inscripcion)
      ?.vendedores.some(cuenta => cuenta.id === fixture.cuentas.vendedor.id));
    await salir();
  }
  if (soloComercio) assert.ok(fixture.comercial.inscripcion, 'Falta la inscripción comercial de ensayo.');
  if (fixture.comercial.inscripcion && !aceptacion) {
    if (!soloComercio) await salir();
    await ingresar(fixture.cuentas.vendedor.correo);
    await hasta(() => texto('Panel del vendedor'), 'No abrió el panel del vendedor.');
    assert.equal(await leer(() => document.querySelector('[data-rol="Vendedor"]') !== null), true, 'El panel no identifica al vendedor.');
    assert.equal(await leer(() => Boolean(document.querySelector('button[aria-label^="Conectividad"]'))), true, 'Falta el indicador de conexión.');
    for (const ancho of [390, 768, 1440]) {
      await dimensiones(ancho);
      assert.equal(await leer(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), true, 'Desborde del panel en ' + ancho);
    }
    await dimensiones(1440);
    await clicSelector('button[aria-label^="Tema visual"]');
    await clic('Oscuro');
    assert.equal(await leer(() => document.documentElement.classList.contains('dark')), true, 'El tema oscuro no se aplicó.');
    await clicSelector('button[aria-label^="Tema visual"]');
    await clic('Claro');
    assert.equal(await leer(() => document.documentElement.classList.contains('dark')), false, 'El tema claro no se restauró.');
    await clicSelector('button[aria-label^="Tema visual"]');
    await clic('Sistema');
    assert.equal(await leer(() => document.querySelector('button[aria-label="Tema visual: Sistema"]') !== null), true, 'El tema del sistema no quedó seleccionado.');
    await clic('Mi perfil');
    await hasta(() => texto('Volver al panel'), 'No abrió Mi perfil.');
    await clic('Volver al panel');
    await hasta(() => texto('Panel del vendedor'), 'Mi perfil no regresó al panel del vendedor.');
    await hasta(() => texto('Graduando comercial ficticio'), 'No aparecen inscripciones asignadas.');
    await campo('[name="registro_id"]', String(fixture.comercial.inscripcion));
    await campo('[name="paquete_id"]', String(fixture.comercial.paquete));
    const datosRecibo = { serie: 'QA', referencia_fisica: '00027', medio: 'Efectivo', importe_cop: '50000' };
    if (cierre) {
      await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
      await clic('Guardar borrador');
      await hasta(() => texto('Venta provisional · Borrador'), 'No se guardó la venta provisional en IndexedDB.');
      const prueba = await leer(async actor => {
        const { listarBorradores } = await import('/src/shared/pwa/deposito-indexeddb.js');
        const propias = await listarBorradores(actor);
        return { uuid: propias[0]?.operationId, ajenas: (await listarBorradores(actor + 10000)).length };
      }, fixture.cuentas.vendedor.id);
      assert.match(prueba.uuid, /^[a-f0-9-]{36}$/);
      assert.equal(prueba.ajenas, 0);
      await clic('Agregar abono provisional');
      for (const [nombre, valor] of Object.entries(datosRecibo)) await campo('[name="' + nombre + '"]', valor);
      await clic('Guardar abono provisional');
      await hasta(() => texto('Abono provisional · Borrador'), 'No se guardó el recibo provisional en IndexedDB.');
      for (const tipo of ['Abono provisional', 'Venta provisional']) {
        await leer(titulo => {
          const encabezado = [...document.querySelectorAll('article > h3')].find(el => el.textContent === titulo + ' · Borrador');
          const boton = [...encabezado.parentElement.querySelectorAll('button')].find(el => el.textContent === 'Preparar envío');
          boton.setAttribute('data-qa-preparar', '');
        }, tipo);
        await clicSelector('[data-qa-preparar]');
        await hasta(() => texto(tipo + ' · Pendiente'), 'El borrador no quedó en la cola: ' + tipo);
      }
      await cdp('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await hasta(() => texto('Venta provisional · Sincronizado'), 'No sincronizó la venta al reconectar.');
      await hasta(() => texto('Abono provisional · Sincronizado'), 'No sincronizó el abono después de la venta.');
      const sincronizada = await leer(async actor => {
        const { listarBorradores } = await import('/src/shared/pwa/deposito-indexeddb.js');
        const filas = await listarBorradores(actor);
        const venta = filas.find(fila => fila.tipo === 'venta');
        const abono = filas.find(fila => fila.tipo === 'abono');
        return { id: venta.operationId, ventaId: venta.resultado, abonoId: abono.resultado, dependeDe: abono.dependeDe };
      }, fixture.cuentas.vendedor.id);
      assert.equal(sincronizada.id, prueba.uuid);
      assert.equal(sincronizada.dependeDe, prueba.uuid);
      const detalle = await solicitud('/api/comercial/ventas/' + sincronizada.ventaId);
      assert.equal(detalle.datos.recibos.total, 1);
      assert.equal(detalle.datos.recibos.data[0].id, sincronizada.abonoId);
      assert.equal(detalle.datos.recibos.data[0].referencia_fisica, datosRecibo.referencia_fisica);
      const duplicada = await solicitud('/api/comercial/ventas', {
        operation_id: prueba.uuid, registro_id: String(fixture.comercial.inscripcion), paquete_id: String(fixture.comercial.paquete), revision_paquete: '1',
      });
      assert.equal(duplicada.estado, 201);
      assert.equal(duplicada.datos.venta_id, sincronizada.ventaId);
    } else {
      await clic('Registrar venta');
      await hasta(() => texto('Operación registrada.'), 'No se registró la venta en la interfaz.');
    }
    const { datos: ventas } = await solicitud('/api/comercial/ventas');
    assert.equal(ventas.total, 1);
    await hasta(() => texto('Saldo'), 'No apareció la venta.');
    await abrirVenta('Paquete comercial ficticio');
    await hasta(() => texto('Registrar abono'), 'No apareció el formulario del recibo.');
    if (!cierre) {
      for (const [nombre, valor] of Object.entries(datosRecibo)) await campo('[name="' + nombre + '"]', valor);
      await clic('Registrar abono');
    }
    await hasta(() => texto('Por verificar'), 'No se registró el abono.');
    if (cierre) {
      const alta = await solicitud('/api/comercial/ventas', { operation_id: randomUUID(),
        registro_id: fixture.comercial.inscripcion, paquete_id: fixture.comercial.paqueteComplementario, revision_paquete: 1 });
      assert.equal(alta.estado, 201);
      const abono = await solicitud('/api/comercial/ventas/' + alta.datos.venta_id + '/abonos', {
        ...datosRecibo, operation_id: randomUUID(), referencia_fisica: '00028', importe_cop: '200000',
      });
      assert.equal(abono.estado, 201);
    }
    assert.equal((await solicitud('/api/comercial/resumen')).datos.recaudado_cop, '0');
    assert.equal((await solicitud('/api/comercial/ventas/informe')).estado, 403);
    await salir();
    await ingresar(fixture.cuentas.finanzas.correo);
    await hasta(() => texto('Saldo'), 'Finanzas no ve la venta.');
    const paquetes = cierre ? ['Paquete comercial ficticio', 'Paquete complementario ficticio'] : ['Paquete comercial ficticio'];
    for (const nombre of paquetes) {
      await abrirVenta(nombre);
      await clic('Confirmar recaudo');
      await clic('Confirmar');
      await hasta(() => leer(() => [...document.querySelectorAll('[aria-label="Detalle de venta"] p')]
        .some(fila => fila.textContent.trim().endsWith('· Confirmado'))), 'No se confirmó el abono.');
    }
    if (cierre) {
      for (const [concepto, importe] of gastoCierre.casos) {
        await clicDentro('Confirmar pago de gasto', concepto);
        await campo('[name="fecha_pago"]', gastoCierre.fecha);
        await campo('[name="medio"]', 'Efectivo');
        await campo('[name="referencia"]', importe === '40000' ? '00051' : '00052');
        await clic('Confirmar pago efectivo');
      await clic('Confirmar');
        await hasta(async () => !(await texto(concepto)), 'No se registró el pago efectivo.');
        const parcial = await solicitud('/api/comercial/conciliacion');
        assert.equal(parcial.estado, 200);
        const esperado = importe === '40000' ? '210000' : '190000';
        assert.equal(parcial.datos.resultado_caja_cop, esperado);
        await hasta(() => texto(importe === '40000' ? '210.000' : '190.000'), 'La caja visual no coincidió con Laravel.');
        const sql = await new Promise((resolve, reject) => {
          const proceso = spawn('php', ['../../tests/soporte-integracion-ops2bc.php', '--corte-sql'], {
            cwd: 'apps/api', env: process.env, windowsHide: true, stdio: ['ignore','pipe','ignore'],
          });
          let salida = '';
          proceso.stdout.on('data', dato => { salida += dato; });
          proceso.on('error', reject);
          proceso.on('close', codigo => {
            try {
              if (codigo !== 0) throw new Error();
              resolve(JSON.parse(salida));
            } catch {
              reject(new Error('No se pudo leer el corte SQL aislado.'));
            }
          });
        });
        for (const [campo, valor] of Object.entries(sql)) assert.equal(parcial.datos[campo], valor, campo);
        await writeFile(join(capturas, 'corte-sql-' + importe + '.json'),
          JSON.stringify({ sql, api: Object.fromEntries(Object.keys(sql).map(campo => [campo, parcial.datos[campo]])), interfaz: esperado }, null, 2));
      }
      const corte = await solicitud('/api/comercial/conciliacion');
      assert.equal(corte.estado, 200);
      for (const [campo, esperado] of Object.entries({ vendido_cop: '350000', recaudado_cop: '250000', cartera_cop: '100000',
        gastos_registrados_cop: '60000', gastos_pagados_cop: '60000', gastos_pendientes_cop: '0', resultado_caja_cop: '190000' })) {
        assert.equal(corte.datos[campo], esperado);
      }
      await hasta(() => texto('190.000'), 'El resumen visual no mostró el resultado conciliado.');
      cierreFinanciero = { asignacion: 'PASS', modales, indexedDB: 'PASS', abonoDependiente: 'PASS', gasto_pagado: corte.datos.gastos_pagados_cop,
        sql: 'PASS', caja_parcial_cop: '210000', caja_cop: corte.datos.resultado_caja_cop };
      await writeFile(join(capturas, 'resultado-financiero.json'), JSON.stringify({ ...cierreFinanciero, totales: {
        vendido_cop: corte.datos.vendido_cop, recaudado_cop: corte.datos.recaudado_cop, cartera_cop: corte.datos.cartera_cop,
        gastos_registrados_cop: corte.datos.gastos_registrados_cop,
      } }, null, 2));
    }
    const informe = await solicitud('/api/comercial/ventas/informe');
    assert.equal(informe.estado, 200);
    const recaudoEsperado = cierre ? '250000' : '50000';
    assert.equal(informe.datos.totales.recaudado_cop, recaudoEsperado);
    assert.equal(informe.datos.totales.saldo_cop, '100000');
    await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: capturas });
    await clic('Exportar a Excel', 'main form[aria-label="Filtrar ventas y recaudos"] ~ div button');
    let archivo;
    await hasta(async () => {
      archivo = (await readdir(capturas)).find(nombre => /^ventas-\d{4}-\d{2}-\d{2}\.xlsx$/.test(nombre));
      return archivo;
    }, 'No se descargó el archivo de ventas.');
    const { read, utils } = await import('xlsx');
    const libro = read(await readFile(join(capturas, archivo)), { type: 'buffer' });
    assert.deepEqual(libro.SheetNames, ['Registros', 'Resumen']);
    const ventasExcel = utils.sheet_to_json(libro.Sheets.Registros, { header: 1 }).slice(1);
    const ventaPrincipal = ventasExcel.find(fila => fila[3] === 150000);
    assert.deepEqual(ventaPrincipal.slice(3, 7), [150000, 50000, 50000, 100000]);
    assert.equal(ventasExcel.reduce((total, fila) => total + fila[5], 0), Number(recaudoEsperado));
    comercio = { venta: 'PASS', recibo: 'PASS', confirmacion: 'PASS', exportacion: 'PASS', archivo, recaudado_cop: recaudoEsperado, saldo_cop: '100000' };
    if (!cierre) {
      await salir();
      await ingresar(fixture.cuentas.administrador.correo);
      await hasta(() => texto('Panel de administración'), 'El administrador no conservó su panel.');
      await hasta(() => texto('Asignaciones de vendedores'), 'Falta la navegación de asignaciones.');
      await hasta(() => texto('Eventos'), 'Falta la navegación de eventos.');
    }
    if (cierre) {
      const exportaciones = join(capturas, 'admin-xlsx');
      await mkdir(exportaciones);
      await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: exportaciones });
      await salir();
      await ingresar(fixture.cuentas.administrador.correo);
      await hasta(() => leer(() => [...document.querySelectorAll('.panel-indicadores > button')]
        .some(boton => boton.textContent.includes('Ingresos') && boton.textContent.includes('250.000'))), 'El indicador de ingresos no coincide con el corte.');
      await clic('Exportar a Excel');
      async function archivoAdmin(prefijo, boton, verificar, carpetaDescarga = exportaciones) {
        await clic(boton, 'main button');
        let encontrado;
        await hasta(async () => {
          encontrado = (await readdir(carpetaDescarga)).find(nombre => nombre.startsWith(prefijo + '-') && nombre.endsWith('.xlsx'));
          return encontrado;
        }, 'La exportación no generó el archivo de ' + prefijo);
        const libro = read(await readFile(join(carpetaDescarga, encontrado)), { type: 'buffer' });
        assert.deepEqual(libro.SheetNames, ['Registros', 'Resumen']);
        assert.ok(libro.Sheets.Resumen.A1.v);
        verificar(libro.Sheets.Registros);
        archivosAdmin.push(encontrado);
      }
      await archivoAdmin('resumen-operativo', 'Exportar a Excel', hoja => assert.equal(hoja.A1.v, 'Indicador'));
      await clic('Graduandos', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('graduandos', 'Exportar a Excel', hoja => assert.equal(hoja.B2.v, 'Graduando comercial ficticio'));
      await clic('Gastos por período', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('gastos', 'Exportar a Excel', hoja => assert.equal(hoja.E2.v + hoja.E3.v, 60000));
      await clic('Resumen financiero y cartera', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('conciliacion', 'Exportar a Excel', hoja => {
        const caja = Object.entries(hoja).find(([clave, celda]) => /^A[0-9]+$/.test(clave) && celda.v === 'Resultado de caja');
        assert.equal(hoja['B' + caja[0].slice(1)].v, 190000);
      });
      await clicSelector('main input[type="checkbox"]');
      await archivoAdmin('cartera', 'Exportar a Excel', hoja => assert.equal(hoja.B2.v, 100000));
      await clic('Ventas y recaudos', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('ventas', 'Exportar a Excel', hoja => assert.equal(hoja.F2.v + hoja.F3.v, 250000));
      await clic('Programación por institución y sede', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('programacion', 'Exportar a Excel', hoja => assert.equal(hoja.A1.v, 'Institución'));
      await clic('Recaudos por medio de pago', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('recaudos', 'Exportar a Excel', hoja => assert.equal(hoja.C2.v, 250000));
      await clic('Paquetes por estado', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('paquetes', 'Exportar a Excel', hoja => assert.equal(hoja.A2.v, 'Activo'));
      const categorias = join(capturas, 'admin-categorias-xlsx');
      await mkdir(categorias);
      await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: categorias });
      await clic('Gastos por categoría', 'main [aria-label="Seleccionar informe"] button');
      await archivoAdmin('gastos', 'Exportar a Excel', hoja => {
        assert.equal(hoja.A2.v, 'Operación');
        assert.equal(hoja.C2.v, 60000);
      }, categorias);

      await clic('Comunicaciones');
      await clic('Verificación y acceso', 'main [role="tab"]');
      await hasta(() => texto('Sin eventos registrados.'), 'Laravel no devolvió el estado vacío del historial.');
      await campo('main [role="tabpanel"] select[name="estado"]', 'procesado_local');
      await hasta(() => texto('Sin eventos registrados.'), 'El filtro de Laravel no devolvió el historial vacío.');
      cierreFinanciero.historialLaravel = 'PASS';

      await clic('Cuentas internas');
      await clic('Registro de actividad');
      await campo('form[aria-label="Filtrar actividad"] select[name="modulo"]', 'ventas');
      await hasta(() => leer(() => [...document.querySelectorAll('section[aria-label="Registro de actividad"] li button')]
        .some(control => control.textContent.includes('Registró una venta'))), 'El registro no mostró ventas previamente auditadas.');
      await clicSelector('section[aria-label="Registro de actividad"] li:first-child button');
      await hasta(() => leer(() => Boolean(document.querySelector('[role="dialog"] dt'))), 'La actividad no abrió sus detalles.');
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await hasta(() => leer(() => {
        const listado = document.querySelector('[role="dialog"] section[aria-label="Registro de actividad"]');
        return !document.querySelector('[role="dialog"] dt') && listado?.querySelector('li:first-child button') === document.activeElement;
      }), 'Escape no cerró el detalle y devolvió el foco al registro.');
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'Escape no cerró la actividad.');
      cierreFinanciero.actividad = 'PASS';
      cierreFinanciero.conectividad = 'PASS';


      await clic('Eventos');
      await campo('#eventos-buscar', String(fixture.evento_id));
      await hasta(async () => {
        const lista = await solicitud('/api/eventos?evento_id=' + fixture.evento_id);
        return lista.estado === 200 && lista.datos.meta.total === 1 && await texto('Ver detalles');
      }, 'La búsqueda de eventos no devolvió la programación esperada.');
      await clic('Ver detalles', 'main button');
      await hasta(() => texto('Datos generales del evento'), 'No se abrió el detalle del evento.');
      const seleccionado = await leer(() => document.querySelector('[aria-label="Ceremonias"] [aria-pressed="true"]')?.textContent);
      assert.ok(seleccionado, 'Falta la ceremonia seleccionada en escritorio.');
      assert.equal(await leer(() => {
        const detalle = document.querySelector('[role="dialog"] [aria-live="polite"]');
        const selector = document.querySelector('[aria-label="Ceremonias"]');
        return detalle.getBoundingClientRect().right < selector.getBoundingClientRect().left;
      }), true, 'El selector de ceremonias no está a la derecha.');
      for (const ancho of [390, 768, 1440]) {
        await dimensiones(ancho);
        const compacto = await leer(() => {
          const modal = document.querySelector('[role="dialog"]');
          return [...modal.querySelectorAll('select')].some(el => el.getClientRects().length);
        });
        assert.equal(compacto, ancho === 390, 'Selector de ceremonia incorrecto para ' + ancho);
        if (ancho !== 768) await captura('detalle-ceremonia-' + ancho);
      }
      await clicSelector('button[aria-label="Editar ceremonia"]');
      await hasta(() => leer(id => Boolean(document.querySelector('#lugar-ceremonia-' + id)), fixture.ceremonia_id),
        'No aparecieron los campos particulares para edición individual.');
      await campo('#lugar-ceremonia-' + fixture.ceremonia_id, 'Auditorio sintético de QA');
      await campo('#previstos-ceremonia-' + fixture.ceremonia_id, '73');
      await campo('#responsable-ceremonia-' + fixture.ceremonia_id, 'Responsable sintético de QA');
      await clic('Guardar cambios', '[role="dialog"] button');
      await hasta(() => texto('Ceremonia actualizada'), 'El guardado de la ceremonia no se confirmó.');
      const actualizado = (await solicitud('/api/eventos/' + fixture.evento_id)).datos.data;
      assert.equal(actualizado.ceremonias.find(fila => fila.id === fixture.ceremonia_id).graduandos_previstos, 73);
      assert.equal(actualizado.ceremonias.find(fila => fila.id === fixture.ceremonia_id).lugar, 'Auditorio sintético de QA');
      cierreFinanciero.edicionCeremonia = 'PASS';
      for (const [accion, destino] of [['Gestionar graduandos', 'Graduandos e inscripciones'], ['Gestionar asignaciones', 'Asignaciones de vendedores']]) {
        await clicSelector('button[aria-label="' + accion + '"]');
        await hasta(() => leer(titulo => document.querySelector('main [data-titulo-operativo]')?.textContent === titulo, destino), 'No navegó a ' + destino);
        await hasta(() => leer(ceremonia => [...document.querySelectorAll('main select')].some(el => el.value === String(ceremonia)), fixture.ceremonia_id), 'No conservó el filtro de ceremonia.');
        await clic('Volver al detalle del evento');
        await hasta(() => leer(nombre => document.querySelector('[role="dialog"] [aria-live="polite"] h3')?.textContent === nombre, seleccionado), 'No se restauró la selección de ceremonia.');
      }
      await clicSelector('button[aria-label="Más consultas de la ceremonia"]');
      await clic('Consultar gastos', '[role="menuitem"]');
      await hasta(() => texto('Volver al detalle del evento'), 'No se conservó el retorno desde Gastos.');
      await clic('Volver al detalle del evento');
      await hasta(() => texto('Datos generales del evento'), 'No se restauró el evento desde Gastos.');
      await clicSelector('button[aria-label="Más consultas de la ceremonia"]');
      await clic('Ver informe de gastos', '[role="menuitem"]');
      await hasta(() => texto('Volver al detalle del evento'), 'No se conservó el retorno desde Reportes.');
      await clic('Volver al detalle del evento');
      await hasta(() => texto('Datos generales del evento'), 'No se restauró el evento desde Reportes.');
      await clic('Cerrar diálogo');
      cierreFinanciero.destinosCeremonia = 'PASS';

      await clic('Paquetes');
      const nombrePapelera = 'QA Papelera ' + sufijo;
      const referenciaPapelera = 'PREM' + sufijo.slice(0, 6);
      const altaPapelera = await solicitud('/api/administracion/paquetes', { referencia: referenciaPapelera,
        nombre: nombrePapelera, precio: 1, descripcion: 'Prueba aislada', componentes: [] });
      assert.equal(altaPapelera.estado, 201);
      await campo('#catalogo-buscar', referenciaPapelera);
      await hasta(() => texto(nombrePapelera), 'No apareció el paquete de QA.');
      await clicSelector('button[aria-label="Retirar del catálogo: ' + nombrePapelera + '"]');
      await clic('Retirar', '[role="alertdialog"] button');
      await hasta(() => texto('Paquete retirado. Puedes restaurarlo desde Papelera.'), 'No se confirmó el retiro.');
      await clic('Papelera');
      await campo('main input[name="buscar"]', referenciaPapelera);
      await hasta(() => texto(nombrePapelera), 'La búsqueda de Papelera omitió el paquete.');
      await clic('Restaurar paquete', 'main button');
      await clic('Confirmar restauración', '[role="alertdialog"] button');
      await hasta(async () => {
        const paquete = await solicitud('/api/administracion/paquetes/' + altaPapelera.datos.data.id);
        return paquete.estado === 200 && paquete.datos.data.activo === false && paquete.datos.data.retirado_en === null;
      }, 'El paquete no volvió como inactivo.');
      cierreFinanciero.papelera = 'PASS';

      const pantallas = ['Panel Principal', 'Eventos', 'Paquetes', 'Cuentas internas', 'Solicitudes institucionales',
        'Asignaciones de vendedores', 'Vinculación de cuentas de graduandos', 'Instituciones activas', 'Gastos', 'Resumen Financiero',
        'Registros de Graduandos', 'Reportes', 'Exportar a Excel', 'Comunicaciones', 'Papelera'];
      for (const [tema, preferencia, sistema] of apariencia) {
        await dimensiones(1440);
        await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: sistema }] });
        await leer(modo => localStorage.setItem('theme', modo), preferencia);
        await recargarPagina();
        await hasta(() => texto('Pendientes de atención'), 'No recuperó el panel al preparar la auditoría visual.');
        const oscuro = preferencia === 'dark' || (preferencia === 'system' && sistema === 'dark');
        assert.equal(await leer(() => document.documentElement.classList.contains('dark')), oscuro);
        for (const pantalla of pantallas) {
          await dimensiones(1440, 900);
          if (pantalla !== 'Panel Principal') await clic(pantalla);
          const titulo = pantalla === 'Panel Principal' ? 'Panel de administración' : pantalla;
          await hasta(() => leer(nombre => document.querySelector('main h1')?.textContent.trim() === nombre, titulo),
            'No apareció el destino administrativo ' + pantalla);
          const controles = await leer(() => [...document.querySelectorAll('main button, main a, main input, main select, main textarea')]
            .filter(el => el.getClientRects().length).reduce((conteo, el) => {
              const tipo = el.tagName.toLowerCase();
              conteo[tipo] = (conteo[tipo] ?? 0) + 1;
              return conteo;
            }, {}));
          const anchos = [];
          for (const ancho of [320, 390, 425, 768, 1024, 1280, 1440, 1920]) {
            await dimensiones(ancho, 900);
            const desborde = await leer(() => document.documentElement.scrollWidth - innerWidth);
            assert.ok(desborde <= 1, 'Desborde en ' + pantalla + ' a ' + ancho + ' · ' + tema);
            anchos.push(ancho);
          }
          visualPrimarias.push({ pantalla, tema, anchos, controles });
        }
      }
      await writeFile(join(capturas, 'resultado-visual-primarias.json'),
        JSON.stringify({ resultado: 'PASS', pantallas: visualPrimarias, historialLaravel: cierreFinanciero.historialLaravel }, null, 2));

      // Usar el servidor para cambiar el precio y la asignación. Las operaciones pendientes viven en IndexedDB real.
      const rutaPaquete = '/api/administracion/paquetes/' + fixture.comercial.paquete;
      const paquete = (await solicitud(rutaPaquete)).datos.data;
      const cambio = await solicitud(rutaPaquete, { nombre: paquete.nombre, precio: '160000', revision: paquete.revision });
      assert.equal(cambio.estado, 200);
      const revision = cambio.datos.data.revision;
      assert.equal(revision, paquete.revision + 1);

      const vendedor = fixture.cuentas.vendedor;
      const contenidoVenta = { registro_id: String(fixture.comercial.inscripcion), paquete_id: String(fixture.comercial.paquete) };
      const precioAnterior = randomUUID(), ambitoRevocado = randomUUID();
      const guardarPendiente = (actor, fila) => leer(async ([id, pendiente]) => {
        const { guardarBorrador } = await import('/src/shared/pwa/deposito-indexeddb.js');
        await guardarBorrador(id, { ...pendiente, estado: 'pendiente' });
        window.dispatchEvent(new Event('borrador-comercial'));
      }, [actor, fila]);
      const leerBorrador = (actor, uuid) => leer(async ([id, operationId]) => {
        const { listarBorradores } = await import('/src/shared/pwa/deposito-indexeddb.js');
        return (await listarBorradores(id)).find(fila => fila.operationId === operationId) ?? null;
      }, [actor, uuid]);

      await salir(); await ingresar(vendedor.correo);
      await hasta(() => texto('Borradores comerciales en este dispositivo'), 'No abrió la cola comercial.');
      await guardarPendiente(vendedor.id, { tipo: 'venta', operationId: precioAnterior,
        contenido: { ...contenidoVenta, revision_paquete: String(paquete.revision) } });
      await hasta(() => leer(() => [...document.querySelectorAll('button')]
        .some(boton => boton.textContent === 'Sincronizar ahora' && !boton.disabled)), 'No se habilitó el envío manual.');
      await clic('Sincronizar ahora');
      await hasta(async () => (await leerBorrador(vendedor.id, precioAnterior))?.estado === 'conflicto', 'El precio anterior no produjo un conflicto.');
      const ventasHistoricas = (await solicitud('/api/comercial/ventas')).datos;
      assert.equal(ventasHistoricas.total, 2);
      assert.equal(ventasHistoricas.data.find(venta => venta.nombre_paquete === paquete.nombre).precio_cop, '150000');
      await hasta(() => texto('Revisa el precio, la referencia y la asignación'), 'No se mostró la resolución del conflicto.');
      await leer(() => {
        const conflicto = [...document.querySelectorAll('article > h3')].find(titulo => titulo.textContent.endsWith('· Conflicto'));
        conflicto.parentElement.querySelector('button:last-child').setAttribute('data-qa-retirar-conflicto', '');
      });
      await clicSelector('[data-qa-retirar-conflicto]');
      await hasta(() => leer(() => Boolean(document.querySelector('[role="alertdialog"]'))), 'El retiro no pidió confirmación.');
      assert.equal((await leerBorrador(vendedor.id, precioAnterior))?.estado, 'conflicto');
      await clic('Eliminar borrador');
      await hasta(async () => (await leerBorrador(vendedor.id, precioAnterior)) === null, 'La eliminación confirmada no retiró el conflicto.');

      await guardarPendiente(vendedor.id, { tipo: 'venta', operationId: ambitoRevocado,
        contenido: { ...contenidoVenta, revision_paquete: String(revision) } });
      assert.equal((await solicitud('/logout', {})).estado, 204);
      const rechazoSesion = await leer(async actor => {
        const { sincronizarBorradores } = await import('/src/features/ventas/sincronizar-borradores.js');
        try { await sincronizarBorradores(actor); return null; }
        catch (error) { return error.estado; }
      }, vendedor.id);
      assert.equal(rechazoSesion, 401);
      assert.equal((await leerBorrador(vendedor.id, ambitoRevocado)).estado, 'pendiente');

      await ingresar(fixture.cuentas.administrador.correo);
      assert.equal(await leerBorrador(fixture.cuentas.administrador.id, ambitoRevocado), null);
      const retirar = await solicitud('/api/comercial/asignaciones', {
        registro_id: fixture.comercial.inscripcion, vendedor_id: vendedor.id, asignar: false,
      });
      assert.equal(retirar.estado, 200);
      assert.equal(retirar.datos.asignada, false);
      await salir(); await ingresar(vendedor.correo);
      await hasta(async () => (await leerBorrador(vendedor.id, ambitoRevocado))?.estado === 'conflicto', 'La revocación no bloqueó la operación pendiente.');
      assert.equal((await solicitud('/api/comercial/ventas')).datos.total, 0);
      await salir(); await ingresar(fixture.cuentas.administrador.correo);
      const asignacion = { registro_id: fixture.comercial.inscripcion, vendedor_id: vendedor.id, asignar: true };
      for (let i = 0; i < 2; i++) {
        const reasignar = await solicitud('/api/comercial/asignaciones', asignacion);
        assert.equal(reasignar.estado, 200);
        assert.equal(reasignar.datos.asignada, true);
      }
      await salir(); await ingresar(vendedor.correo);
      assert.equal((await solicitud('/api/comercial/ventas')).datos.total, 2);
      cierreFinanciero.reglasCola = { precio: 'PASS', conflicto: 'PASS', descarteConfirmado: 'PASS',
        sesionInvalidada: 'PASS', otroActor: 'PASS', asignacionRevocada: 'PASS', reasignacion: 'PASS' };
    }
  }
  assert.deepEqual(errores,[]);
  await writeFile(join(capturas,'resultado-integracion.json'),JSON.stringify({ resultado:'PASS',aceptacion,soloComercio,navegador:(await cdp('Browser.getVersion')).product,estados,responsive,visualFinal,visualPrimarias,comercio,cierreFinanciero,archivosAdmin,cuentas_sinteticas:Object.values(fixture.cuentas).map(c=>c.id),graduando_id:graduandoId,paquete_id:paqueteId,evento_id:fixture.evento_id },null,2));
  if (!soloComercio) console.log('PASS Integración combinada: HTTP 200 de Paquetes/Graduandos/Eventos/Cuentas, captura, edición, inscripción, vínculo, persistencia, filtros, paginación, indicador, cuatro roles y móvil focalizado.');
  if (comercio) console.log('PASS Chrome: venta, recibo, confirmación de recaudo, cartera y archivo XLSX leído.');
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
