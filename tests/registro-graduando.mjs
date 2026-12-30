// Requiere los servicios de QA temporal descritos en docs/historial/ME-REG1B.md.
// Para probar la compilación servida: ME_QA_WEB (y ME_QA_API si la API responde en otro puerto) y ME_QA_BANDEJA (buzón de prueba).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { crearDirectorioQA } from './directorio-qa.mjs';
import { join } from 'node:path';
import { setTimeout as dormir } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const [ejecutable] = process.argv.slice(2);
assert(ejecutable, 'Indica la ruta de Chrome.');
const web = process.env.ME_QA_WEB || 'http://127.0.0.1:5173';
const apiNormal = process.env.ME_QA_API || process.env.ME_QA_WEB || 'http://127.0.0.1:8000';
const api = process.env.ME_REG1C_API || apiNormal;
assert.match(api, /^http:\/\/127\.0\.0\.1:\d+$/);
const bandeja = (process.env.ME_QA_BANDEJA || 'http://127.0.0.1:8026') + '/mensajes';
const carpetaApi = fileURLToPath(new URL('../apps/api', import.meta.url));
const base = '/api/registro-graduando/';
const sufijo = randomBytes(5).toString('hex');
const correoInicial = 'primero-' + sufijo + '@example.invalid';
const correoFinal = 'graduando-' + sufijo + '@example.invalid';
const claveInicial = randomBytes(15).toString('hex');
const claveIntermedia = randomBytes(15).toString('hex');
const claveNueva = randomBytes(15).toString('hex');
const nombreLargo = 'María' + 'ñ'.repeat(130);

function baseQa(accion, email = correoFinal) {
  const php = String.raw`
    require 'vendor/autoload.php';
    $app = require 'bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $db = $app['db']->connection();
    $servidor = $db->selectOne('SELECT DATABASE() nombre, @@port puerto, @@datadir ruta');
    $temporal = getenv('ME_REGISTRO_MYSQL_TEMPORAL');
    if (!$app->environment('testing') || $db->getName() !== 'mysql_pruebas'
        || $servidor->nombre !== 'masterexpress_control_test' || (int) $servidor->puerto === 3306
        || !$temporal || !realpath($temporal) || realpath($temporal) !== realpath($servidor->ruta)) {
        exit(2);
    }
    [$accion, $email] = json_decode(stream_get_contents(STDIN), true, flags: JSON_THROW_ON_ERROR);
    if (!preg_match('/\A(?:primero|graduando)-[0-9a-f]{10}@example\.invalid\z/', $email)) {
        exit(3);
    }
    if ($accion === 'conteos') {
        $metricas = [];
        foreach (['graduandos', 'registros', 'eventos', 'ceremonias', 'instituciones', 'ventas', 'pagos'] as $tabla) {
            $metricas[$tabla] = $db->getSchemaBuilder()->hasTable($tabla) ? $db->table($tabla)->count() : null;
        }
        echo json_encode($metricas, JSON_THROW_ON_ERROR);
    } elseif ($accion === 'cuenta') {
        $usuarios = App\Models\User::query()->where('email', $email)->get();
        echo json_encode([
            'cantidad' => $usuarios->count(),
            'roles' => $usuarios->first()?->roles()->pluck('codigo')->all(),
            'verificado' => $usuarios->first()?->email_verified_at !== null,
        ], JSON_THROW_ON_ERROR);
    } elseif ($accion === 'vencer-sesion') {
        $id = App\Models\User::query()->where('email', $email)->sole()->id;
        echo json_encode($db->table('sessions')->where('user_id', $id)
            ->update(['last_activity' => now()->subDays(2)->timestamp]) > 0);
    } else {
        $huella = hash_hmac('sha256', "registro-graduando\0correo\0".$email, $app['encrypter']->getKey());
        $fila = $db->table('desafios_de_registro')->where('clave', $huella);
        $cambios = match ($accion) {
            'vencer' => $fila->update(['vence_en' => now()->timestamp - 1]),
            'habilitar-reenvio' => $fila->update(['reenviar_desde' => now()->timestamp - 1]),
            default => 0,
        };
        if ($cambios !== 1) exit(4);
        echo 'true';
    }
  `;
  const salida = spawnSync('php', ['-r', php], {
    cwd: carpetaApi, input: JSON.stringify([accion, email]), encoding: 'utf8', windowsHide: true, timeout: 12000,
  });
  assert.equal(salida.status, 0, 'No se pudo verificar la base temporal de QA.');
  return JSON.parse(salida.stdout);
}

async function hasta(consultar, descripcion) {
  for (let intento = 0; intento < 100; intento++) {
    const resultado = await consultar();
    if (resultado) return resultado;
    await dormir(100);
  }
  throw new Error(descripcion);
}

async function mensaje(destinatario, propiedad, distinto = '') {
  return hasta(async () => {
    const respuesta = await fetch(bandeja, { headers: { Accept: 'application/json' } });
    assert.equal(respuesta.status, 200);
    const mensajes = await respuesta.json();
    return mensajes.find(item => item.destinatario === destinatario && item[propiedad] && item[propiedad] !== distinto)?.[propiedad];
  }, 'La bandeja no recibió el mensaje esperado.');
}

const perfil = await crearDirectorioQA('me-reg1b-chrome-');
const chrome = spawn(ejecutable, [
  '--headless', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--user-data-dir=' + perfil, 'about:blank',
], { windowsHide: true, stdio: 'ignore' });
let conexion;
let fase = 'inicio de Chrome';
const respuestas = new Map();
try {
  const puerto = await hasta(async () => {
    const datos = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(() => '');
    return Number(datos.split(/\r?\n/)[0]);
  }, 'Chrome no abrió DevTools.');
  const [{ webSocketDebuggerUrl }] = (await (await fetch('http://127.0.0.1:' + puerto + '/json/list')).json()).filter(pagina => pagina.type === 'page');
  conexion = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolver, rechazar) => {
    conexion.addEventListener('open', resolver, { once: true });
    conexion.addEventListener('error', rechazar, { once: true });
  });

  let secuencia = 0, simular = null, envios = 0, solicitudesCodigo = 0;
  const pendientes = new Map();
  const solicitudes = new Map();
  const erroresConsola = [];
  const cdp = (method, params = {}) => new Promise((resolver, rechazar) => {
    const id = ++secuencia;
    const limite = setTimeout(() => {
      pendientes.delete(id);
      rechazar(new Error('Tiempo agotado en ' + method));
    }, 15000);
    pendientes.set(id, { resolver, rechazar, limite, method });
    conexion.send(JSON.stringify({ id, method, params }));
  });
  conexion.addEventListener('message', ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (method === 'Runtime.exceptionThrown') erroresConsola.push(true);
    if (method === 'Network.requestWillBeSent' && params.request.url.startsWith(api)) {
      const ruta = new URL(params.request.url).pathname;
      if (ruta === base + 'cuenta' && params.request.method === 'POST') envios++;
      if (ruta === base + 'codigo' && params.request.method === 'POST') solicitudesCodigo++;
      if (params.request.method !== 'OPTIONS') solicitudes.set(params.requestId, ruta);
    }
    if (method === 'Network.responseReceived' && solicitudes.has(params.requestId)) {
      const ruta = solicitudes.get(params.requestId);
      respuestas.set(ruta, params.response.status);
      solicitudes.delete(params.requestId);
    }
    if (method === 'Fetch.requestPaused') {
      const { requestId, request } = params;
      const estado = request.method === 'POST' ? simular : null;
      if (estado) simular = null;
      if (estado) {
        void cdp('Fetch.fulfillRequest', {
          requestId, responseCode: estado,
          responsePhrase: estado === 419 ? 'Page Expired' : 'Service Unavailable',
          responseHeaders: [
            { name: 'Access-Control-Allow-Origin', value: web },
            { name: 'Access-Control-Allow-Credentials', value: 'true' },
            { name: 'Content-Type', value: 'application/json' },
          ],
          body: Buffer.from(JSON.stringify({ message: 'Detalle interno ficticio de QA' })).toString('base64'),
        });
      } else {
        void cdp('Fetch.continueRequest', { requestId });
      }
    }
    const llamada = pendientes.get(id);
    if (!llamada) return;
    pendientes.delete(id);
    clearTimeout(llamada.limite);
    if (error) llamada.rechazar(new Error('Falló ' + llamada.method));
    else llamada.resolver(result);
  });

  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Runtime.enable');
  if (api !== apiNormal) {
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
      const fetchOriginal = window.fetch.bind(window);
      window.fetch = (entrada, opciones) => fetchOriginal(
        typeof entrada === 'string' && entrada.startsWith(${JSON.stringify(apiNormal + '/')})
          ? ${JSON.stringify(api)} + entrada.slice(${apiNormal.length}) : entrada,
        opciones,
      );
    ` });
  }
  const evaluar = async (fn, datos = null) => {
    const resultado = await cdp('Runtime.evaluate', {
      expression: '(' + fn.toString() + ')(' + JSON.stringify(datos) + ')', returnByValue: true, awaitPromise: true,
    });
    if (resultado.exceptionDetails) throw new Error('Falló una comprobación en la página.');
    return resultado.result.value;
  };
  const navegar = destino => cdp('Page.navigate', { url: destino.startsWith('http') ? destino : web + destino });
  const texto = valor => hasta(() => evaluar(dato => document.querySelector('main')?.textContent.includes(dato), valor), 'Faltó: ' + valor);
  const ruta = valor => hasta(() => evaluar(dato => location.pathname === dato, valor), 'No abrió ' + valor);
  const pulsarSiPuede = nombre => evaluar(dato => {
    const boton = [...document.querySelectorAll('main button, main a, [role="dialog"] button')].find(elemento =>
      elemento.textContent.trim() === dato || elemento.getAttribute('aria-label') === dato);
    if (!boton || boton.disabled) return false;
    boton.click();
    return true;
  }, nombre);
  const pulsar = nombre => pulsarSiPuede(nombre).then(hecho => assert.equal(hecho, true, 'Acción no disponible: ' + nombre));
  const enviarDialogo = nombre => hasta(() => evaluar(dato => {
    const boton = [...document.querySelectorAll('[role="dialog"] button[type="submit"]')].find(el => el.textContent.trim() === dato && !el.disabled);
    boton?.click();
    return Boolean(boton);
  }, nombre), 'No se pudo enviar: ' + nombre);
  const escribir = (selector, valor) => evaluar(([ruta, texto]) => {
    const campo = document.querySelector(ruta);
    if (!campo) return false;
    const tipo = campo instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(tipo.prototype, 'value').set.call(campo, texto);
    campo.dispatchEvent(new Event(tipo === HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    return true;
  }, [selector, valor]).then(hecho => assert.equal(hecho, true, 'Campo no disponible: ' + selector));
  const tecla = async (key, windowsVirtualKeyCode) => {
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode });
  };
  const abrirMenu = async etiqueta => {
    await evaluar(nombre => document.querySelector('button[aria-label="' + nombre + '"]').focus(), etiqueta);
    await tecla('Enter', 13);
  };
  const elegirCuenta = async opcion => {
    await abrirMenu('Menú de cuenta');
    await hasta(() => evaluar(nombre => {
      const item = [...document.querySelectorAll('[role="menuitem"]')].find(el => el.textContent.trim() === nombre);
      if (!item) return false;
      item.click();
      return true;
    }, opcion), 'No abrió la opción de cuenta.');
  };
  const consultar = path => evaluar(async url => (await fetch(url, { credentials: 'include', cache: 'no-store' })).status, api + path);
  const moverReloj = () => evaluar(() => {
    const ahora = Date.now;
    Date.now = () => ahora() + 61000;
  });

  async function verificarLayout(nombre) {
    for (const ancho of [320, 390, 768, 1024, 1440]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: ancho, height: 900, deviceScaleFactor: 1, mobile: false });
      for (const [tema, oscuro] of [['Claro', false], ['Oscuro', true], ['Sistema', true]]) {
        await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
        await evaluar(() => document.querySelector('button[aria-label^="Tema visual"]').focus());
        await tecla('Enter', 13);
        await hasta(() => evaluar(valor => {
          const opcion = [...document.querySelectorAll('[role="menuitemradio"]')].find(elemento => elemento.textContent.trim() === valor);
          if (!opcion) return false;
          opcion.click();
          return true;
        }, tema), 'No abrió el selector de tema con teclado.');
        await hasta(() => evaluar(([deseado, clase]) => document.documentElement.classList.contains('dark') === clase
          && Boolean(document.querySelector('button[aria-label="Tema visual: ' + deseado + '"]')), [tema, oscuro]), 'No cambió el tema.');
        const forma = await evaluar(() => {
          const panel = document.querySelector('.acceso__contenido, #contenido-panel');
          const limites = panel.getBoundingClientRect();
          const controles = [...panel.querySelectorAll('button:not([aria-controls]), input, select, a, dd, [role="alert"]')];
          const cajas = controles.map(el => ({ nombre: (el.id || el.textContent.trim() || el.tagName).slice(0, 30), r: el.getBoundingClientRect() })).filter(({ r }) => r.width && r.height);
          if (document.documentElement.scrollWidth > innerWidth + 1) return 'la página se desplaza de lado por ' + [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(el => el.tagName + '.' + String(el.className).slice(0, 60)).join(', ');
          const fuera = cajas.find(({ r }) => r.left < limites.left - 1 || r.right > limites.right + 1);
          if (fuera) return 'se sale «' + fuera.nombre + '»';
          for (const [i, { nombre: uno, r }] of cajas.entries()) {
            const otra = cajas.slice(i + 1).find(({ r: s }) => Math.min(r.right, s.right) - Math.max(r.left, s.left) > 1 && Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top) > 1);
            if (otra) return '«' + uno + '» se monta sobre «' + otra.nombre + '»';
          }
          return '';
        });
        assert.equal(forma, '', 'Desbordamiento o solapamiento en ' + nombre + ', ' + ancho + ' px, ' + tema);
      }
    }
    console.log('PASS 15 combinaciones de ancho y tema en ' + nombre + '.');
  }

  fase = 'datos y contraseña';
  const inicial = baseQa('conteos');
  await navegar('/portal/graduando');
  await ruta('/');
  await navegar('/registro/graduando');
  await texto('Tus datos');
  assert.equal(await consultar('/api/mi-sesion'), 401);
  await pulsar('Continuar');
  assert.equal(await evaluar(() => document.activeElement.id), 'nombres');
  await escribir('#nombres', nombreLargo);
  await escribir('#apellidos', 'D’Ávila');
  await escribir('#tipoDocumento', 'Tarjeta de identidad');
  await escribir('#numeroDocumento', '000421');
  await pulsar('No, soy menor');
  await texto('Nombre de tu acudiente');
  await pulsar('Continuar');
  await texto('Marca la autorización para continuar.');
  await texto('Completa «Nombre de tu acudiente» para continuar.');
  await pulsar('Sí');
  await pulsar('Continuar');
  await texto('Marca la autorización para continuar.');
  assert.equal(await evaluar(() => Boolean(document.querySelector('#acudienteNombre'))), false);
  await evaluar(() => document.querySelector('#autoriza').click());
  await verificarLayout('datos');
  await pulsar('Continuar');
  await texto('Tu propio correo');
  await escribir('#correo', correoInicial);
  await escribir('#telefono', '3100001234');
  await escribir('#contrasena', claveInicial);
  await escribir('#confirmacion', 'confirmación ficticia distinta');
  await texto('Confirma la contraseña con el mismo valor.');
  assert.equal(await evaluar(() => document.querySelector('#contrasena').autocomplete), 'new-password');
  await pulsar('Mostrar contraseña');
  assert.equal(await evaluar(() => document.querySelector('#contrasena').type), 'text');
  await pulsar('Ocultar contraseña');
  await escribir('#confirmacion', claveInicial);
  await verificarLayout('cuenta');

  fase = 'errores HTTP y código inicial';
  await cdp('Fetch.enable', { patterns: [{ urlPattern: api + base + 'codigo', requestStage: 'Request' }] });
  simular = 503;
  await evaluar(() => {
    const boton = [...document.querySelectorAll('main button')].find(el => el.textContent.trim() === 'Enviarme el código');
    boton.click();
    boton.click();
  });
  await texto('No pudimos completar el envío.');
  assert.equal(solicitudesCodigo, 1);
  assert.equal(await evaluar(correo => document.querySelector('main').textContent.includes(correo), correoInicial), false);
  assert.equal(await evaluar(() => document.body.textContent.includes('Detalle interno ficticio')), false);
  simular = 419;
  await pulsar('Reintentar envío');
  await texto('La protección de la sesión venció.');
  await cdp('Fetch.disable');
  // Desde el mismo origen, Laravel acepta la solicitud por su procedencia y no exige el token.
  if (api !== web) assert.equal(await evaluar(async ([url, email]) => (await fetch(url, {
    method: 'POST', credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })).status, [api + base + 'codigo', correoInicial]), 419);
  await pulsar('Reintentar envío');
  await texto('Revisa tu correo: ahí llega un código de seis números.');
  const primero = await mensaje(correoInicial, 'codigo');
  assert.equal(respuestas.get(base + 'codigo'), 202);
  await hasta(() => evaluar(() => document.activeElement.id === 'codigo-registro'), 'El foco no llegó al código.');
  const antesDeRetroceder = solicitudesCodigo;
  await pulsar('Cambiar correo');
  await texto('Tu propio correo');
  await pulsar('Enviarme el código');
  await texto('Revisa tu correo');
  assert.equal(solicitudesCodigo, antesDeRetroceder);
  const incorrecto = primero === '000000' ? '000001' : '000000';
  await escribir('#codigo-registro', incorrecto);
  await pulsar('Crear mi cuenta');
  await texto('El código no es válido o venció.');
  assert.equal(respuestas.get(base + 'confirmacion'), 422);
  await hasta(() => evaluar(() => document.activeElement.id === 'codigo-registro'), 'El foco no regresó al código.');
  await verificarLayout('verificación con error');

  fase = 'vencimiento y reenvío';
  baseQa('vencer', correoInicial);
  await escribir('#codigo-registro', primero);
  await pulsar('Crear mi cuenta');
  await texto('El código no es válido o venció.');
  await moverReloj();
  await escribir('#codigo-registro', '');
  await hasta(() => pulsarSiPuede('No me llegó. Enviar otro'), 'No se pudo pedir otro código.');
  await texto('Demasiados intentos.');
  assert.equal(respuestas.get(base + 'codigo'), 429);
  baseQa('habilitar-reenvio', correoInicial);
  await moverReloj();
  await hasta(() => pulsarSiPuede('No me llegó. Enviar otro'), 'No se pudo pedir otro código.');
  const segundo = await mensaje(correoInicial, 'codigo', primero);
  console.log('PASS código incorrecto, vencido, reenvío, 429 real. 503 y 419 simulados por Chrome.');

  fase = 'cambio de correo y alta';
  await pulsar('Cambiar correo');
  await escribir('#correo', correoFinal);
  const antesDeCambiarCorreo = solicitudesCodigo;
  await pulsar('Enviarme el código');
  await texto('Revisa tu correo');
  const ultimo = await mensaje(correoFinal, 'codigo');
  assert.equal(solicitudesCodigo, antesDeCambiarCorreo + 1);
  await escribir('#codigo-registro', segundo === ultimo ? incorrecto === ultimo ? '999999' : incorrecto : segundo);
  await pulsar('Crear mi cuenta');
  await texto('El código no es válido o venció.');
  assert.deepEqual(baseQa('cuenta'), { cantidad: 0, roles: null, verificado: false });
  await escribir('#codigo-registro', ultimo);
  const visible = await evaluar(() => document.querySelector('main').textContent);
  assert.equal(visible.includes(claveInicial) || visible.includes(ultimo) || visible.includes('000421'), false);
  await evaluar(() => {
    const boton = [...document.querySelectorAll('button')].find(control => control.textContent.trim() === 'Crear mi cuenta');
    boton.click();
    boton.click();
  });
  await texto('Tu cuenta está creada');
  assert.equal(envios, 1);
  assert.deepEqual(baseQa('cuenta'), { cantidad: 1, roles: ['graduando'], verificado: true });
  assert.deepEqual(baseQa('cuenta', correoInicial), { cantidad: 0, roles: null, verificado: false });
  assert.deepEqual(baseQa('conteos'), inicial);
  console.log('PASS cambio de correo, doble clic, alta real y cero efectos operativos.');

  fase = 'sesión del Graduando';
  const ingresar = async clave => {
    await texto('Iniciar sesión');
    await escribir('#correo', correoFinal);
    await escribir('#contrasena', clave);
    await pulsar('Iniciar sesión');
  };
  await pulsar('Entrar');
  await ingresar(claveInicial);
  await ruta('/portal/graduando');
  assert.equal(await consultar('/api/mi-sesion'), 200);
  await hasta(() => evaluar(() => document.querySelector('[role="dialog"]')?.textContent.includes('Hola')), 'No salió la bienvenida.');
  await pulsar('Comenzar');
  await hasta(() => evaluar(() => !document.querySelector('[role="dialog"]')), 'La bienvenida no se cerró.');
  for (const destino of ['/api/administracion/cuentas', '/api/instituciones', '/api/eventos']) {
    assert.equal(await consultar(destino), 403);
  }
  // Solo se ven las inscripciones propias, y esta cuenta todavía no tiene.
  assert.deepEqual(await evaluar(async url => (await (await fetch(url, { credentials: 'include' })).json()).data, api + '/api/registros'), []);
  for (const destino of ['/AdminDashboard', '/ColaboradorDashboard', '/RegistroGraduando']) {
    await navegar(destino);
    await ruta('/portal/graduando');
  }
  await verificarLayout('portal con nombre largo');
  await navegar('/portal/graduando?seccion=cuenta');
  await texto('Correo y contraseña');
  await texto(correoFinal);
  await verificarLayout('correo y contraseña');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: false });
  await evaluar(() => {
    const activador = [...document.querySelectorAll('.panel-abajo button')].find(boton => boton.textContent.includes('Mis paquetes'));
    activador.focus();
    activador.click();
  });
  await hasta(() => evaluar(() => document.querySelector('[role="dialog"]')?.textContent.includes('Ver paquetes')), 'La hoja de la barra no abrió.');
  await tecla('Escape', 27);
  await hasta(() => evaluar(() => document.activeElement.textContent.includes('Mis paquetes')), 'La hoja no devolvió el foco.');

  fase = 'contraseña con código';
  await navegar('/portal/graduando?seccion=cuenta');
  await texto(correoFinal);
  await pulsar('Cambiar contraseña');
  await hasta(() => pulsarSiPuede('Enviar código'), 'No abrió el cambio de contraseña.');
  const deClave = await mensaje(correoFinal, 'codigo', ultimo);
  await hasta(() => evaluar(() => Boolean(document.querySelector('#clave-password'))), 'No pidió la contraseña nueva.');
  assert.equal(await evaluar(() => Boolean(document.querySelector('[autocomplete="current-password"]'))), false, 'Pidió la contraseña actual.');
  await escribir('[autocomplete="one-time-code"]', deClave === '000000' ? '000001' : '000000');
  await escribir('#clave-password', claveIntermedia);
  await escribir('#clave-password_confirmation', claveIntermedia);
  await enviarDialogo('Cambiar contraseña');
  await hasta(() => evaluar(() => Boolean(document.querySelector('[role="dialog"] [aria-invalid="true"]'))), 'El código equivocado no se rechazó.');
  await escribir('[autocomplete="one-time-code"]', deClave);
  await enviarDialogo('Cambiar contraseña');
  await hasta(() => evaluar(() => !document.querySelector('[role="dialog"]')), 'La contraseña no se cambió.');
  assert.equal(await consultar('/api/mi-sesion'), 200, 'La sesión propia debía seguir.');
  console.log('PASS cambio de contraseña con código, sin la actual, y código equivocado rechazado.');

  fase = 'cierre';
  await elegirCuenta('Cerrar sesión');
  await texto('Iniciar sesión');
  // La pantalla se cierra de inmediato. Se espera también a que Laravel cierre la sesión.
  await hasta(async () => await consultar('/api/mi-sesion') === 401, 'Laravel no cerró la sesión.');
  console.log('PASS ingreso, portal, aislamiento de rutas y APIs, cierre, 401 y 403.');

  fase = 'recuperación';
  await pulsar('¿Olvidaste tu contraseña?');
  await texto('Recupera tu contraseña');
  await escribir('input[type="email"]', correoFinal);
  await pulsar('Solicitar enlace');
  const enlace = await mensaje(correoFinal, 'enlace');
  await navegar(enlace);
  await texto('Guardar nueva contraseña');
  const campos = await evaluar(() => [...document.querySelectorAll('input[type="password"]')].map(campo => '#' + campo.id));
  assert.equal(campos.length, 2);
  await escribir(campos[0], claveNueva);
  await escribir(campos[1], claveNueva);
  await pulsar('Guardar nueva contraseña');
  await texto('Contraseña actualizada');
  assert.equal(await evaluar(() => location.hash), '');
  await navegar(enlace);
  await texto('Guardar nueva contraseña');
  await escribir(campos[0], claveInicial);
  await escribir(campos[1], claveInicial);
  await pulsar('Guardar nueva contraseña');
  await texto('El enlace no es válido o venció.');
  assert.deepEqual(baseQa('cuenta'), { cantidad: 1, roles: ['graduando'], verificado: true });
  await navegar('/');
  await ingresar(claveIntermedia);
  await texto('El correo o la contraseña no permiten iniciar sesión.');
  await ingresar(claveNueva);
  await ruta('/portal/graduando');
  assert.equal(baseQa('vencer-sesion'), true);
  await navegar('/portal/graduando');
  await ruta('/');
  assert.equal(await consultar('/api/mi-sesion'), 401);
  const almacen = await evaluar(() => JSON.stringify({ local: { ...localStorage }, sesion: { ...sessionStorage }, url: location.href }));
  assert.equal([claveInicial, claveIntermedia, claveNueva, primero, segundo, ultimo].some(secreto => almacen.includes(secreto)), false);
  assert.equal(erroresConsola.length, 0, 'Chrome capturó excepciones de ejecución.');
  fase = 'ya tienes cuenta';
  baseQa('habilitar-reenvio');
  await navegar('/registro/graduando');
  await texto('Tus datos');
  for (const [campo, valor] of [['#nombres', 'Otra'], ['#apellidos', 'Persona'], ['#tipoDocumento', 'Tarjeta de identidad'], ['#numeroDocumento', '000422']]) await escribir(campo, valor);
  await pulsar('Sí');
  await evaluar(() => document.querySelector('#autoriza').click());
  await pulsar('Continuar');
  await texto('Tu propio correo');
  for (const [campo, valor] of [['#correo', correoFinal], ['#telefono', '3100001235'], ['#contrasena', claveNueva], ['#confirmacion', claveNueva]]) await escribir(campo, valor);
  await pulsar('Enviarme el código');
  await texto('Si ya tenías una cuenta, te llega un enlace para entrar.');
  await hasta(async () => {
    const [ultimoMensaje] = (await (await fetch(bandeja, { headers: { Accept: 'application/json' } })).json()).filter(item => item.destinatario === correoFinal);
    return /cuenta/i.test(ultimoMensaje.asunto) && !ultimoMensaje.codigo;
  }, 'No llegó el aviso de que ya tenía cuenta.');
  assert.deepEqual(baseQa('cuenta'), { cantidad: 1, roles: ['graduando'], verificado: true });
  console.log('PASS aviso «ya tienes cuenta», recuperación por correo local, enlace de un uso, clave anterior rechazada y expiración de sesión.');
} catch (error) {
  console.error('FAIL ' + fase + '. ' + error.message);
  console.error('Últimos estados HTTP: ' + [...respuestas].map(([ruta, estado]) => ruta + ' ' + estado).join(', '));
  process.exitCode = 1;
} finally {
  conexion?.close();
  chrome.kill();
}
