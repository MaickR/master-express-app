// Chrome real, sin dependencias adicionales. Credencial sintética únicamente por stdin.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';

const ordenDesbloqueo = await readFile(join(process.argv[2], 'desbloqueo-ernesto-orden'), 'utf8').catch(() => '');
if (['diagnostico', 'preparar', 'aceptacion', 'persistir'].includes(ordenDesbloqueo.trim())) {
  process.stdin.resume();
  await (await import('./desbloqueo-ernesto-qa.mjs')).ejecutarDesbloqueo(process.argv[2], ordenDesbloqueo.trim());
  process.exit(0);
}

assert.equal(process.env.ME_QA_AUTOMATIZADO, 'true', 'El ensayo automatizado no se ejecuta sobre aceptación humana.');
assert.notEqual(process.env.ME_MYSQL_TEST_PORT, '3328');
let entrada = '';
for await (const parte of process.stdin) entrada += parte;
const { clave } = JSON.parse(entrada);
entrada = '';
const carpeta = process.argv[2];
const capturas = join(carpeta, 'chrome');
const perfil = join(carpeta, 'perfil-chrome-' + randomBytes(4).toString('hex'));
await mkdir(capturas, { recursive: true });
const web = 'http://127.0.0.1:' + (process.env.ME_QA_WEB_PORT || '5189');
const api = 'http://127.0.0.1:' + (process.env.ME_QA_API_PORT || '8018');
const correo = 'persona.qa.' + randomBytes(4).toString('hex') + '@example.invalid';
const navegador = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
  '--headless', '--disable-background-networking', '--no-first-run', '--remote-debugging-port=0',
  `--user-data-dir=${perfil}`, '--window-size=1440,1000', 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
let conexion;
let cerrarNavegador;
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
      const temporizador = setTimeout(() => reject(new Error(`Tiempo agotado: ${metodo}`)), 18000);
      pendientes.set(id, { resolve, reject, temporizador, metodo });
      conexion.send(JSON.stringify({ id, method: metodo, params, sessionId: metodo.startsWith('Target.') || metodo.startsWith('Browser.') ? undefined : sesion }));
    });
  }
  cerrarNavegador = () => cdp('Browser.close');
  async function leer(fn, dato) {
    const resultado = await cdp('Runtime.evaluate', { expression: `(${fn.toString()})(${JSON.stringify(dato ?? null)})`, returnByValue: true, awaitPromise: true });
    if (resultado.exceptionDetails) throw new Error('Falló una comprobación del navegador.');
    return resultado.result.value;
  }
  const { targetInfos } = await cdp('Target.getTargets');
  sesion = (await cdp('Target.attachToTarget', { targetId: targetInfos.find(objeto => objeto.type === 'page').targetId, flatten: true })).sessionId;
  await cdp('Page.enable'); await cdp('Runtime.enable');
  const navegar = ruta => cdp('Page.navigate', { url: web + ruta });
  const texto = valor => leer(textoBuscado => (document.body?.textContent.includes(textoBuscado) ?? false), valor);
  async function clicSelector(selector) {
    const punto = await leer(valor => {
      const elemento = document.querySelector(valor);
      elemento.scrollIntoView({ block: 'center', behavior: 'instant' });
      const rect = elemento.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }, selector);
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...punto });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...punto });
  }
  async function clic(etiqueta) {
    let selector;
    await hasta(async () => {
      selector = await leer(valor => {
        const elementos = [...document.querySelectorAll('button,a,[role="menuitem"]')];
        const indice = elementos.findIndex(elemento => elemento.textContent.trim() === valor && elemento.getClientRects().length);
        if (indice < 0) return null;
        elementos[indice].setAttribute('data-qa-control', 'seleccionado');
        return '[data-qa-control="seleccionado"]';
      }, etiqueta);
      return selector;
    }, 'No apareció control: ' + etiqueta);
    await clicSelector(selector);
    await leer(() => document.querySelector('[data-qa-control]')?.removeAttribute('data-qa-control'));
  }
  const campo = (selector, valor) => leer(([selectorCampo, valorCampo]) => {
    const elemento = document.querySelector(selectorCampo);
    const setter = Object.getOwnPropertyDescriptor(elemento.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype, 'value').set;
    setter.call(elemento, valorCampo);
    elemento.dispatchEvent(new Event(elemento.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  }, [selector, valor]);
  const enviar = selector => leer(valor => document.querySelector(valor).requestSubmit(), selector);
  const captura = async nombre => {
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(capturas, nombre + '.png'), Buffer.from(data, 'base64'));
  };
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
  async function ingresar(correo, password) {
    await navegar('/');
    try {
      await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'No apareció ingreso.', 260);
    } catch (error) {
      const estado = await leer(() => ({
        ruta: location.pathname, titulo: document.title, encabezado: document.querySelector('h1')?.textContent,
        errorVite: Boolean(document.querySelector('vite-error-overlay')),
      }));
      throw new Error(error.message + ' ' + JSON.stringify(estado));
    }
    await campo('#correo', correo); await campo('#contrasena', password); await enviar('form');
    await hasta(() => texto('Panel de administración'), 'No abrió Administración.');
  }
  await dimensiones(1440);
  await ingresar('administracion-automatizada@example.invalid', clave);
  const identidadInicial = (await solicitud('/api/mi-sesion')).datos.data;
  assert.equal(identidadInicial.roles[0], 'administrador');
  await clic('Cuentas internas');
  await clic('Crear cuenta');
  await campo('#crear-nombre', 'Persona de aceptación');
  await campo('#crear-correo', correo);
  await campo('#crear-rol', 'administrador');
  await enviar('[role="dialog"] form');
  await hasta(() => leer(() => Boolean(document.querySelector('[aria-label="Mostrar contraseña temporal"]'))), 'No apareció entrega única.');
  assert.equal(await leer(() => Boolean(document.querySelector('[role="dialog"] code'))), false);
  await clicSelector('[aria-label="Mostrar contraseña temporal"]');
  const temporal = await leer(() => document.querySelector('[role="dialog"] code').textContent);
  await clicSelector('[aria-label="Ocultar contraseña temporal"]');
  assert(temporal.length >= 12, 'La entrega temporal no cumple el mínimo.');
  await clic('Finalizar');
  await campo('input[type="search"]', correo);
  await hasta(() => leer(valor => [...document.querySelectorAll('main li')].some(fila => fila.textContent.includes(valor)), correo), 'No apareció la cuenta filtrada.');
  await hasta(() => leer(() => !document.querySelector('main li')?.textContent.includes('Administrador automatizado')), 'La búsqueda no filtró.');
  const listado = await solicitud('/api/administracion/cuentas?q=' + encodeURIComponent(correo));
  assert.equal(listado.estado, 200);
  assert.equal(listado.datos.data.length, 1);
  assert.equal(listado.datos.data[0].cambio_clave_pendiente, true);
  const idCreada = listado.datos.data[0].id;
  assert.equal((await solicitud('/api/administracion/cuentas', { nombre: 'Persona duplicada', correo, rol: 'administrador' })).estado, 422);

  const contraste = [];
  for (const tema of ['light', 'dark']) {
    await leer(modo => document.documentElement.classList.toggle('dark', modo === 'dark'), tema);
    for (const ancho of [390, 768, 1440]) {
      await dimensiones(ancho);
      await esperar(100);
      const medidas = await leer(() => {
        const boton = document.querySelector('main [aria-label^="Editar cuenta"]');
        const estilo = getComputedStyle(boton);
        let fondo = estilo.backgroundColor;
        let padre = boton.parentElement;
        while (fondo === 'rgba(0, 0, 0, 0)' && padre) {
          fondo = getComputedStyle(padre).backgroundColor;
          padre = padre.parentElement;
        }
        const luminosidad = valor => valor.match(/[0-9.]+/g).slice(0, 3).map(Number).map(byte => {
          const canal = byte / 255;
          return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
        }).reduce((suma, canal, indice) => suma + canal * [0.2126, 0.7152, 0.0722][indice], 0);
        const niveles = [luminosidad(estilo.color), luminosidad(fondo)].sort((a, b) => a - b);
        return { sinDesborde: document.documentElement.scrollWidth <= innerWidth, alto: boton.getBoundingClientRect().height, ratio: (niveles[1] + 0.05) / (niveles[0] + 0.05) };
      });
      assert(medidas.sinDesborde && medidas.alto >= 44, 'La pantalla desborda o el objetivo táctil es pequeño.');
      assert(medidas.ratio >= 4.5, 'El contraste del botón de acciones no alcanza 4.5:1.');
      contraste.push({ tema, ancho, ...medidas });
      if (tema === 'dark' && ancho === 768) await captura('cuentas-oscuro-768');
    }
  }

  async function salir() {
    await clicSelector('[aria-label="Menú de cuenta"]');
    await clic('Cerrar sesión');
    await hasta(() => texto('Cerraste sesión'), 'No apareció el aviso de cierre.');
    assert.equal(await leer(() => [...document.querySelectorAll('[data-state="open"]')].filter(nodo => nodo.textContent.trim() === 'Cerraste sesión').length), 1);
  }

  await salir();
  await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'El cierre no volvió al ingreso.');
  await leer(() => document.querySelector('button[aria-label="Cerrar notificación"]').focus());
  assert.equal(await leer(() => document.activeElement.getAttribute('aria-label')), 'Cerrar notificación');
  await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', text: ' ', windowsVirtualKeyCode: 32 });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await hasta(async () => !(await texto('Cerraste sesión')), 'Cerrar el aviso con teclado no funcionó.');
  await campo('#correo', correo);
  await campo('#contrasena', temporal);
  await enviar('form');
  await hasta(() => texto('Cambia tu contraseña temporal'), 'No se exigió el cambio inicial.');
  assert.equal((await solicitud('/api/administracion/cuentas')).estado, 403);
  assert.equal((await solicitud('/api/mi-sesion')).datos.data.id, idCreada);
  const definitiva = randomBytes(24).toString('hex');
  await campo('#current_password', temporal);
  await campo('#password', definitiva);
  await campo('#password_confirmation', definitiva);
  await enviar('main form');
  await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'El cambio inicial no volvió al ingreso.');
  await ingresar(correo, definitiva);
  assert.equal((await solicitud('/api/mi-sesion')).datos.data.id, idCreada);
  assert.equal((await solicitud('/api/administracion/cuentas/' + identidadInicial.id, { accion: 'restablecer-clave' })).estado, 403);
  await salir();
  await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'El cierre táctil no volvió al ingreso.');
  await dimensiones(390);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await esperar(350);
  const botonCerrar = await leer(() => {
    const rect = document.querySelector('button[aria-label="Cerrar notificación"]').getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [botonCerrar] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  await hasta(async () => !(await texto('Cerraste sesión')), 'Cerrar el aviso mediante toque no funcionó.');
  await dimensiones(1440);
  await ingresar(correo, definitiva);
  await salir();
  await esperar(4800);
  assert.equal(await texto('Cerraste sesión'), false, 'El aviso quedó visible después del plazo.');
  await ingresar(correo, definitiva);
  assert.equal(await texto('Cerraste sesión'), false, 'El aviso reapareció al ingresar.');
  await navegar('/MiPerfil');
  await hasta(() => texto('Seguridad de acceso'), 'No abrió Mi perfil.');
  await clicSelector('button[role="tab"][id$="-trigger-seguridad"]');
  await hasta(() => leer(() => Boolean(document.querySelector('#perfil-password'))), 'No abrió Seguridad de acceso.');
  assert.equal(await leer(() => document.querySelector('#perfil-current_password')), null);
  function medirControles(perfil) {
    return leer(textos => {
      const canales = css => (css.match(/[\d.]+/g) ?? []).map(Number);
      const pintar = (base, frente) => {
        const alfa = frente[3] ?? 1;
        return base.map((canal, i) => frente[i] * alfa + canal * (1 - alfa));
      };
      const luminancia = color => color.slice(0, 3).reduce((suma, valor, i) => {
        const normal = valor / 255;
        return suma + [0.2126, 0.7152, 0.0722][i] * (normal <= 0.04045 ? normal / 12.92 : ((normal + 0.055) / 1.055) ** 2.4);
      }, 0);
      return Object.fromEntries(textos.map(texto => {
        const control = [...document.querySelectorAll('button,a,[role=tab]')]
          .find(el => el.getClientRects().length && el.textContent.trim() === texto);
        if (!control) return [texto, null];
        const capas = [];
        for (let actual = control; actual; actual = actual.parentElement) {
          capas.unshift(canales(getComputedStyle(actual).backgroundColor));
        }
        const fondo = capas.reduce(pintar, [255, 255, 255]);
        const estilo = getComputedStyle(control);
        const tinta = pintar(fondo, canales(estilo.color));
        const [menor, mayor] = [luminancia(fondo), luminancia(tinta)].sort((a, b) => a - b);
        return [texto, { contraste: (mayor + 0.05) / (menor + 0.05),
          alto: control.getBoundingClientRect().height, foco: estilo.outlineWidth }];
      }));
    }, perfil);
  }
  const vistasPerfil = [];
  for (const tema of ['light','dark','system']) {
    const resuelto = tema === 'light' ? 'light' : 'dark';
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: resuelto }] });
    await leer(valor => {
      const anterior = localStorage.getItem('theme');
      localStorage.setItem('theme', valor);
      window.dispatchEvent(new StorageEvent('storage', { key: 'theme', oldValue: anterior, newValue: valor }));
    }, tema);
    await hasta(() => leer(valor => document.documentElement.classList.contains(valor), resuelto), 'No se aplicó el tema de perfil.');
    for (const ancho of [390, 768, 1440]) {
      await dimensiones(ancho);
      assert.ok(await leer(() => document.documentElement.scrollWidth <= innerWidth));
      await clicSelector('button[role="tab"][id$="-trigger-personal"]');
      await hasta(() => leer(() => [...document.querySelectorAll('[role="tabpanel"] button')]
        .some(boton => boton.getClientRects().length && boton.textContent.trim() === 'Cambiar correo')), 'La pestaña personal no quedó visible.');
      const personal = await medirControles(['Cambiar correo', 'Información personal']);
      if (ancho < 1024) {
        await clicSelector('[aria-label="Abrir menú del panel"]');
        await hasta(() => leer(() => Boolean(document.querySelector('[role="dialog"][data-state="open"] .panel-navegacion__destino'))),
          'El menú móvil no mostró el retorno al panel.');
        await esperar(320);
      }
      const navegacion = await medirControles(['Volver al panel']);
      if (ancho < 1024) {
        await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'El menú móvil no se cerró.');
      }
      await clicSelector('button[role="tab"][id$="-trigger-seguridad"]');
      await hasta(() => leer(() => Boolean(document.querySelector('#perfil-password')?.getClientRects().length)),
        'La pestaña de seguridad no quedó visible.');
      const seguridad = await medirControles(['Recuperar mi contraseña', 'Seguridad de acceso']);
      await campo('#perfil-password', 'clave sintética exclusiva de contraste');
      await campo('#perfil-password_confirmation', 'clave sintética exclusiva de contraste');
      await enviar('form:has(#perfil-password)');
      await hasta(() => texto('Confirma tu identidad'), 'No abrió el modal de perfil para medir contraste.');
      await esperar(240);
      const confirmacion = await medirControles(['Cancelar', 'Confirmar cambio']);
      const controles = { ...personal, ...navegacion, ...seguridad, ...confirmacion };
      for (const [etiqueta, medida] of Object.entries(controles)) {
        assert.ok(medida?.contraste >= 4.5, etiqueta + ' en ' + tema + ' a ' + ancho + ': ' + medida?.contraste);
      }
      await clic('Cancelar');
      await hasta(() => leer(() => !document.querySelector('[role="dialog"]')), 'El diálogo de reautenticación no se cerró.');
      await campo('#perfil-password', '');
      await campo('#perfil-password_confirmation', '');
      vistasPerfil.push({ tema, ancho, resuelto, controles });
    }
  }
  await writeFile(join(capturas, 'contraste-perfil.json'), JSON.stringify(vistasPerfil, null, 2));
  await dimensiones(390);
  await campo('#perfil-password', 'corta');
  await hasta(() => texto('Usa al menos 12 caracteres.'), 'Falta el mínimo de contraseña.');
  await campo('#perfil-password', definitiva);
  await campo('#perfil-password_confirmation', definitiva);
  assert.equal(await texto('Elige una contraseña diferente.'), false);
  await enviar('form:has(#perfil-password)');
  await hasta(() => texto('Confirma tu identidad'), 'No abrió la reautenticación.');
  await hasta(() => leer(() => document.activeElement?.id === 'perfil-current_password'), 'El modal no enfocó la credencial.');
  await esperar(240);
  await captura('perfil-confirmacion-sistema-390');
  await campo('#perfil-current_password', 'clave ficticia incorrecta');
  await enviar('[role="dialog"] form');
  await hasta(() => texto('Verifica tu contraseña actual.'), 'Laravel no rechazó la credencial vigente incorrecta.');
  assert.equal((await solicitud('/api/mi-sesion')).estado, 200);
  await campo('#perfil-current_password', definitiva);
  await enviar('[role="dialog"] form');
  await hasta(() => texto('Elige una contraseña diferente.'), 'Laravel no rechazó reutilizar la contraseña vigente.');
  await hasta(() => leer(() => document.activeElement?.id === 'perfil-password'), 'El foco no volvió a la contraseña nueva.');
  const siguiente = randomBytes(24).toString('hex');
  await campo('#perfil-password', siguiente);
  await campo('#perfil-password_confirmation', definitiva);
  await hasta(() => texto('Las contraseñas deben coincidir.'), 'Falta la validación inmediata de confirmación.');
  await campo('#perfil-password_confirmation', siguiente);
  await enviar('form:has(#perfil-password)');
  await hasta(() => texto('Confirma tu identidad'), 'No volvió a abrir la reautenticación.');
  await clic('Cancelar');
  await hasta(() => leer(() => document.activeElement?.id === 'actualizar-contrasena'), 'Cancelar no restauró el foco.');
  await enviar('form:has(#perfil-password)');
  await hasta(() => texto('Confirma tu identidad'), 'No abrió la reautenticación final.');
  assert.equal(await leer(() => document.querySelector('#perfil-current_password').value), '');
  const sesionActual = sesion;
  const { browserContextId } = await cdp('Target.createBrowserContext');
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
  sesion = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
  const otraSesion = sesion;
  await ingresar(correo, definitiva);
  assert.equal((await solicitud('/api/mi-sesion')).datos.data.id, idCreada);

  sesion = sesionActual;
  const cookieCsrf = () => leer(() => document.cookie.split('; ').find(cookie => cookie.startsWith('XSRF-TOKEN=')));
  const csrfAnterior = await cookieCsrf();
  await campo('#perfil-current_password', definitiva);
  await enviar('[role="dialog"] form');
  await hasta(() => texto('Contraseña actualizada correctamente. Tu sesión permanece activa.'), 'No informó el cambio de contraseña.');
  assert.equal(await leer(() => location.pathname), '/MiPerfil');
  const csrfNuevo = await cookieCsrf();
  assert.ok(csrfAnterior && csrfNuevo && csrfNuevo !== csrfAnterior, 'Laravel debe renovar CSRF.');
  const guardarConCsrf = token => leer(async ([servidor, cookie]) => {
    const respuesta = await fetch(servidor + '/api/mi-perfil', {
      method: 'POST', credentials: 'include', headers: {
        Accept: 'application/json', 'Content-Type': 'application/json',
        'X-XSRF-TOKEN': decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)),
      },
      body: JSON.stringify({ nombre: 'Persona de aceptación' }),
    });
    return respuesta.status;
  }, [api, token]);
  assert.equal((await solicitud('/api/mi-sesion')).datos.data.id, idCreada, 'La sesión renovada debe seguir autorizada.');
  assert.equal(await guardarConCsrf(await cookieCsrf()), 204, 'El CSRF vigente debe autorizar la edición.');
  assert.equal(await guardarConCsrf(csrfAnterior), 419, 'El CSRF de la sesión anterior debe ser rechazado.');
  assert.equal(await guardarConCsrf(await cookieCsrf()), 204, 'El rechazo no debe afectar a la nueva sesión.');
  await navegar('/MiPerfil');
  await hasta(() => texto('Información personal'), 'La sesión actual no sobrevivió a una recarga.');

  sesion = otraSesion;
  assert.equal((await solicitud('/api/mi-sesion')).estado, 401);
  await navegar('/');
  await hasta(() => leer(() => Boolean(document.querySelector('#correo'))), 'La segunda sesión no regresó al acceso.');
  assert.equal((await solicitud('/login', { email: correo, password: definitiva })).estado, 422);
  await ingresar(correo, siguiente);
  assert.equal((await solicitud('/api/mi-sesion')).datos.data.id, idCreada);
  sesion = sesionActual;
  await cdp('Target.disposeBrowserContext', { browserContextId });
  assert.deepEqual(errores, []);
  await writeFile(join(capturas, 'resultado.json'), JSON.stringify({
    estado: 'PASS', navegador: (await cdp('Browser.getVersion')).product, vistas: contraste, vistasPerfil, reautenticacion: true, actualIncorrectaRechazada: true, igualdadRechazadaPorLaravel: true,
    altaDirecta: true, duplicado422: true, cambioInicial: true, cambioOrdinario: true, accesoPendiente403: true,
    principal403: true, notificacionManualTeclado: true, notificacionManualTactil: true, notificacionAutomatica: true, sinAvisoResidual: true,
  }, null, 2));
  console.log('PASS Chrome alta directa, búsqueda, cambio inicial, login definitivo, protección y avisos de cierre.');
  console.log('Evidencia: ' + capturas);

} finally {
  await cerrarNavegador?.().catch(() => {});
  conexion?.close(); navegador.kill();
}
