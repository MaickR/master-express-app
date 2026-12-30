// Con Vite local y Laravel en testing: node tests/autenticacion.mjs "chrome.exe" "carpeta de capturas"
// Para probar la compilación servida: ME_QA_WEB, y ME_QA_API si la API responde en otro puerto. Sin otro trabajador de cola abierto.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { crearDirectorioQA, limpiarDirectorioQA } from './directorio-qa.mjs';
import { join } from 'node:path';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const [ejecutable, capturas] = process.argv.slice(2);
assert(ejecutable && capturas, 'Indica el ejecutable del navegador y la carpeta de capturas.');

const web = process.env.ME_QA_WEB || 'http://127.0.0.1:5173';
const api = process.env.ME_QA_API || process.env.ME_QA_WEB || 'http://127.0.0.1:8000';
const carpetaApi = fileURLToPath(new URL('../apps/api', import.meta.url));
const perfil = await crearDirectorioQA('me-auth1b-');
const sufijo = randomBytes(10).toString('hex');
const correo = rol => 'qa-' + rol + '-' + sufijo + '@example.invalid';
const cuentas = [
  { email: correo('admin'), nombre: 'Laura Moreno', roles: ['administrador'] },
  { email: correo('colab'), nombre: 'Camila Ruiz', roles: ['colaborador'] },
  { email: correo('doble'), nombre: 'Daniel Ortiz', roles: ['administrador', 'colaborador'] },
];
const clave = randomBytes(18).toString('hex');
const script = join(perfil, 'cuentas.php');

// Aprovisiona datos ficticios en la base autorizada sin registrar credenciales.
await writeFile(script, String.raw`<?php
require 'vendor/autoload.php';

try {
    $entrada = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
    $app = require 'bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $db = Illuminate\Support\Facades\DB::connection();
    $servidor = $db->selectOne('SELECT DATABASE() AS nombre, @@port AS puerto');
    if (!$app->environment('testing') || $db->getName() !== 'mysql_pruebas'
        || $db->getConfig('host') !== '127.0.0.1'
        || $servidor->nombre !== 'masterexpress_control_test' || (int) $servidor->puerto === 3328
        || $db->table('information_schema.SCHEMATA')->where('SCHEMA_NAME', 'masterexpress_control_dev')->exists()) {
        exit(2);
    }
    $db->transaction(function () use ($entrada, $db) {
        if ($entrada['accion'] === 'vencer-enlace') {
            $correo = $entrada['cuentas'][0]['email'];
            $cambios = $db->table('password_reset_tokens')->where('email', $correo)
                ->update(['created_at' => now()->subMinutes(config('auth.passwords.users.expire') + 1)]);
            if ($cambios !== 1) {
                throw new RuntimeException('No se encontró el enlace ficticio que se va a vencer.');
            }
            return;
        }
        if ($entrada['accion'] === 'limpiar') {
            $ids = App\Models\User::query()->whereIn('email', array_column($entrada['cuentas'], 'email'))->pluck('id');
            $db->table('eventos_de_cuenta')->whereIn('actor_id', $ids)->whereIn('cuenta_id', $ids)->delete();
        }
        foreach ($entrada['cuentas'] as $cuenta) {
            $usuarios = App\Models\User::query()->where('email', $cuenta['email'])->where('name', $cuenta['nombre']);
            if ($entrada['accion'] === 'limpiar') {
                $db->table('sessions')->whereIn('user_id', $usuarios->pluck('id'))->delete();
                $db->table('password_reset_tokens')->where('email', $cuenta['email'])->delete();
                $db->table('guias_rol')->whereIn('user_id', $usuarios->pluck('id'))->delete();
                $usuarios->delete();
            } elseif ($entrada['accion'] === 'revocar' && $cuenta['roles'] === ['colaborador']) {
                $usuarios->sole()->roles()->detach();
            } elseif ($entrada['accion'] === 'crear') {
                $roles = App\Models\Rol::query()->whereIn('codigo', $cuenta['roles'])->pluck('id');
                if ($roles->count() !== count($cuenta['roles'])) {
                    throw new RuntimeException('Catálogo de roles incompleto');
                }
                $persona = App\Models\User::create([
                    'email' => $cuenta['email'], 'name' => $cuenta['nombre'], 'password' => $entrada['clave'],
                ]);
                $persona->roles()->attach($roles);
                // La guía de bienvenida ya se vio: aquí solo se prueba el acceso.
                $db->table('guias_rol')->insert(array_map(fn ($rol) => ['user_id' => $persona->id, 'rol' => $rol, 'vista_en' => now()], $cuenta['roles']));
            }
        }
    });
} catch (Throwable $error) {
    fwrite(STDERR, "No se pudo gestionar la cuenta ficticia.\n");
    exit(1);
}
`);

const administrarCuentas = accion => {
  const resultado = spawnSync('php', [script], {
    cwd: carpetaApi, input: JSON.stringify({ accion, cuentas, clave: accion === 'crear' ? clave : undefined }),
    encoding: 'utf8', windowsHide: true, timeout: 10000, env: { ...process.env, APP_ENV: 'testing' },
  });
  assert.equal(resultado.status, 0, 'No se pudo ' + accion + ' las cuentas ficticias en MySQL aislado.');
};

// Sumidero SMTP de bucle local. Los mensajes ficticios permanecen en memoria.
const mensajes = [];
const correoLocal = createServer(socket => {
  socket.setEncoding('utf8');
  let pendiente = '', cuerpo = null;
  socket.write('220 localhost QA\r\n');
  socket.on('data', datos => {
    pendiente += datos;
    while (pendiente.includes('\r\n')) {
      const corte = pendiente.indexOf('\r\n');
      const linea = pendiente.slice(0, corte);
      pendiente = pendiente.slice(corte + 2);
      if (cuerpo !== null) {
        if (linea === '.') {
          mensajes.push(cuerpo);
          cuerpo = null;
          socket.write('250 recibido\r\n');
        } else {
          cuerpo += linea + '\r\n';
        }
      } else if (linea === 'DATA') {
        cuerpo = '';
        socket.write('354 enviar datos\r\n');
      } else if (linea === 'QUIT') {
        socket.end('221 listo\r\n');
      } else {
        socket.write('250 OK\r\n');
      }
    }
  });
});

async function procesarCorreo() {
  const trabajador = spawn('php', ['artisan', 'queue:work', 'database', '--once', '--queue=recuperacion', '--env=testing'], {
    cwd: carpetaApi, windowsHide: true, timeout: 15000, stdio: 'ignore',
    env: { ...process.env, APP_ENV: 'testing', MAIL_MAILER: 'smtp',
      MAIL_URL: 'smtp://127.0.0.1:' + correoLocal.address().port, MAIL_USERNAME: '', MAIL_PASSWORD: '' },
  });
  const estado = await new Promise((resolver, rechazar) => {
    trabajador.once('error', rechazar);
    trabajador.once('exit', resolver);
  });
  assert.equal(estado, 0, 'Falló el trabajador de correo de QA.');
}

async function hasta(consulta, mensaje) {
  for (let intento = 0; intento < 100; intento++) {
    const resultado = await consulta();
    if (resultado) return resultado;
    await esperar(120);
  }
  throw new Error(mensaje);
}

let chrome, conexion, preparadas = false;
try {
  assert.equal((await fetch(web)).status, 200, 'Vite debe escuchar en 127.0.0.1:5173.');
  assert.equal((await fetch(api + '/api/salud')).status, 200, 'Laravel debe escuchar en 127.0.0.1:8000.');
  await mkdir(capturas, { recursive: true });
  administrarCuentas('crear');
  preparadas = true;
  await new Promise(resolver => correoLocal.listen(0, '127.0.0.1', resolver));

  chrome = spawn(ejecutable, [
    '--headless', '--disable-background-networking', '--no-first-run', '--remote-debugging-port=0',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--user-data-dir=' + perfil,
    'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  const depuracion = await hasta(async () => {
    const datos = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8').catch(() => '');
    const [puerto, ruta] = datos.trim().split(/\r?\n/);
    return Number(puerto) && ruta ? { puerto, ruta } : null;
  }, 'El navegador no abrió el puerto de depuración.');
  conexion = new WebSocket('ws://127.0.0.1:' + depuracion.puerto + depuracion.ruta);
  await new Promise((resolver, rechazar) => {
    conexion.addEventListener('open', resolver, { once: true });
    conexion.addEventListener('error', rechazar, { once: true });
  });

  let numero = 0, envios = 0, cierres = 0;
  let objetivo;
  const respuestasLogin = [];
  const consola = [];
  const solicitudesLogin = new Set();
  const respuestasSesion = [];
  const pendientes = new Map();
  conexion.addEventListener('message', ({ data }) => {
    const evento = JSON.parse(data);
    if (['Runtime.consoleAPICalled', 'Runtime.exceptionThrown'].includes(evento.method)) {
      consola.push(JSON.stringify(evento.params));
    }
    if (evento.method === 'Network.requestWillBeSent' && evento.params.request.url === api + '/login'
      && evento.params.request.method === 'POST') {
      envios++;
      solicitudesLogin.add(evento.params.requestId);
    }
    if (evento.method === 'Network.responseReceived' && solicitudesLogin.delete(evento.params.requestId)) {
      respuestasLogin.push(evento.params.response.status);
    }
    if (evento.method === 'Network.responseReceived' && evento.params.response.url === api + '/api/mi-sesion') {
      respuestasSesion.push(evento.params.response.status);
    }
    if (evento.method === 'Network.responseReceived' && evento.params.type !== 'Preflight'
      && evento.params.response.url === api + '/logout') cierres++;
    const llamada = pendientes.get(evento.id);
    if (!llamada) return;
    pendientes.delete(evento.id);
    clearTimeout(llamada.temporizador);
    if (evento.error) llamada.rechazar(new Error('Falló ' + llamada.metodo));
    else llamada.resolver(evento.result);
  });

  const cdp = (metodo, params = {}) => new Promise((resolver, rechazar) => {
    const id = ++numero;
    const temporizador = setTimeout(() => {
      pendientes.delete(id);
      rechazar(new Error('Tiempo agotado en ' + metodo));
    }, 18000);
    pendientes.set(id, { resolver, rechazar, temporizador, metodo });
    conexion.send(JSON.stringify({
      id, method: metodo, params, sessionId: metodo.startsWith('Target.') ? undefined : objetivo,
    }));
  });

  const seleccionarPestana = async targetId => {
    const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
    objetivo = sessionId;
    await cdp('Page.enable');
    await cdp('Network.enable');
    await cdp('Runtime.enable');
  };

  const abrirContextoLimpio = async () => {
    const { browserContextId } = await cdp('Target.createBrowserContext', { disposeOnDetach: true });
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
    await seleccionarPestana(targetId);
  };

  const leer = async (fn, dato) => {
    const expression = '(' + fn.toString() + ')(' + JSON.stringify(dato ?? null) + ')';
    const resultado = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (resultado.exceptionDetails) throw new Error('Falló una comprobación en el navegador.');
    return resultado.result.value;
  };

  const navegar = ruta => cdp('Page.navigate', { url: web + ruta });
  const redimensionar = (width, height = 900) => cdp('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: false,
  });
  const pantalla = async nombre => {
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    await writeFile(join(capturas, nombre + '.png'), Buffer.from(data, 'base64'));
  };
  const texto = esperada => leer(valor => document.body?.textContent.includes(valor) ?? false, esperada);
  const seleccionar = selector => leer(valor => Boolean(document.querySelector(valor)), selector);
  const clic = selector => leer(valor => document.querySelector(valor).click(), selector);
  const mensaje = () => leer(() => document.querySelector('[role="alert"]')?.textContent.trim());
  const loginVisible = () => hasta(() => seleccionar('#correo'), 'No apareció el formulario de ingreso.');
  const panel = (ruta, encabezado) => hasta(
    () => leer(([path, titulo]) => location.pathname === path && [...document.querySelectorAll('main :is(h1, h2)')].some(item => item.textContent.includes(titulo)), [ruta, encabezado]),
    'No abrió el panel autorizado ' + ruta,
  );
  const inicioColaborador = 'Graduandos e inscripciones';
  const digitar = (email, password, veces = 1, recordar = false) => leer(datos => {
    document.querySelector('#correo').value = datos.email;
    document.querySelector('#contrasena').value = datos.password;
    document.querySelector('input[name="remember"]').checked = datos.recordar;
    for (let i = 0; i < datos.veces; i++) document.querySelector('form').requestSubmit();
  }, { email, password, veces, recordar });

  const tecla = async (key, code, virtual) => {
    const datos = { key, code, windowsVirtualKeyCode: virtual, nativeVirtualKeyCode: virtual };
    await cdp('Input.dispatchKeyEvent', key === 'Enter'
      ? { ...datos, type: 'keyDown', text: '\r', unmodifiedText: '\r' }
      : { ...datos, type: 'rawKeyDown' });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: virtual });
  };

  const elegirDelMenu = async opcion => {
    await hasta(() => seleccionar('button[aria-label="Menú de cuenta"]'), 'No apareció el menú de cuenta.');
    await leer(() => document.querySelector('button[aria-label="Menú de cuenta"]').focus());
    await tecla('Enter', 'Enter', 13);
    await hasta(() => leer(nombre => {
      const item = [...document.querySelectorAll('[role="menuitem"]')].find(elemento => elemento.textContent.trim() === nombre);
      item?.click();
      return Boolean(item);
    }, opcion), 'No apareció la opción ' + opcion);
  };
  // La pantalla se cierra de inmediato. Se espera también la respuesta de Laravel.
  const cerrarSesion = async () => {
    const anteriores = cierres;
    await elegirDelMenu('Cerrar sesión');
    await hasta(() => cierres > anteriores, 'Laravel no confirmó el cierre de sesión.');
  };

  const { targetInfos } = await cdp('Target.getTargets');
  await seleccionarPestana(targetInfos.find(pagina => pagina.type === 'page').targetId);
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: '(' + (() => {
      localStorage.setItem('admin_id', 'usuario-legado-ficticio');
      localStorage.setItem('admin_rol', 'presidente');
      localStorage.setItem('colaborador_id', 'id-inventado');
    }).toString() + ')()',
  });

  await redimensionar(1440);
  await navegar('/AdminDashboard');
  await loginVisible();
  assert.equal(await leer(() => location.pathname), '/');
  await hasta(() => leer(() => document.querySelector('header img')?.naturalWidth > 0), 'No cargó el logotipo.');
  await pantalla('01-login-1440');
  for (const ancho of [320, 390, 768, 1440]) {
    await redimensionar(ancho, 900);
    assert(await leer(width => innerWidth === width && document.documentElement.scrollWidth <= width
      && document.querySelector('button[type="submit"]').getBoundingClientRect().bottom < innerHeight, ancho));
    if (ancho === 390) await pantalla('02-login-390');
  }
  console.log('PASS A/F/Q Login anónimo, URL privada bloqueada incluso con localStorage legado y cuatro anchos.');

  await tecla('Tab', 'Tab', 9);
  assert.match(await leer(() => document.activeElement.getAttribute('aria-label')), /^Tema visual:/);
  await tecla('Tab', 'Tab', 9);
  assert.equal(await leer(() => document.activeElement.id), 'correo');
  await tecla('Tab', 'Tab', 9);
  assert.equal(await leer(() => document.activeElement.id), 'contrasena');
  await tecla('Tab', 'Tab', 9);
  assert.equal(await leer(() => document.activeElement.getAttribute('aria-label')), 'Mostrar contraseña');
  await tecla(' ', 'Space', 32);
  assert.equal(await leer(() => document.querySelector('#contrasena').type), 'text');
  await tecla(' ', 'Space', 32);
  assert.equal(await leer(() => document.querySelector('#contrasena').type), 'password');
  await tecla('Tab', 'Tab', 9);
  assert.equal(await leer(() => document.activeElement.textContent.trim()), '¿Olvidaste tu contraseña?');
  await tecla('Tab', 'Tab', 9);
  assert.equal(await leer(() => document.activeElement.name), 'remember');
  assert.equal(await leer(() => document.activeElement.checked), false);
  await tecla(' ', 'Space', 32);
  assert.equal(await leer(() => document.activeElement.checked), true);
  await tecla(' ', 'Space', 32);
  await tecla('Tab', 'Tab', 9);
  await tecla('Enter', 'Enter', 13);
  await hasta(() => leer(() => document.activeElement.id === 'correo'), 'La validación no enfocó el correo.');
  console.log('PASS P Navegación, validación y visibilidad de contraseña por teclado.');

  await digitar(cuentas[0].email, 'incorrecta');
  const rechazo = await hasta(mensaje, 'No apareció el error de contraseña.');
  assert.match(rechazo, /correo o la contraseña/);
  await digitar(correo('ausente'), clave);
  assert.equal(await hasta(mensaje, 'No apareció el error de cuenta inexistente.'), rechazo);

  // * En el mismo origen el navegador responde por la petición y Laravel no pide el token: se prueba desde fuera.
  const ajena = await fetch(api + '/login', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: cuentas[0].email, password: clave }) });
  assert.equal(ajena.status, 419, 'Laravel aceptó un ingreso sin CSRF.');
  if (new URL(web).origin !== new URL(api).origin) {
  await leer(() => {
    const peticion = window.fetch;
    window.fetch = (url, opciones) => {
      if (url.endsWith('/login') && opciones.method === 'POST') {
        window.fetch = peticion;
        const headers = new Headers(opciones.headers);
        headers.delete('X-XSRF-TOKEN');
        return peticion(url, { ...opciones, headers });
      }
      return peticion(url, opciones);
    };
  });
  await digitar(cuentas[0].email, clave);
  assert.match(await hasta(mensaje, 'No apareció el error de CSRF.'), /protección de la sesión/);
  }
  console.log('PASS H/I/L Mensaje idéntico para credenciales rechazadas y Laravel rechazó la petición sin CSRF.');

  const enviosPrevios = envios;
  await digitar(cuentas[0].email, clave, 2);
  await panel('/AdminDashboard', 'Panel de administración');
  assert.equal(envios - enviosPrevios, 1);
  await leer(() => document.querySelector('button[aria-label^="Tema visual:"]').focus());
  await tecla('Enter', 'Enter', 13);
  await hasta(() => leer(() => Boolean(document.querySelector('[role="menuitemradio"]'))), 'No abrió el selector de tema.');
  await leer(() => [...document.querySelectorAll('[role="menuitemradio"]')]
    .find(item => item.textContent.trim() === 'Oscuro').click());
  await hasta(() => leer(() => document.documentElement.classList.contains('dark')), 'No se aplicó el tema oscuro.');
  await panel('/AdminDashboard', 'Panel de administración');
  assert.equal(envios - enviosPrevios, 1);
  console.log('PASS Cambio de tema conserva la sesión real de Laravel y el panel.');
  await pantalla('03-panel-administrador-1440');
  await hasta(() => leer(() => {
    const boton = [...document.querySelectorAll('button')].find(item => item.textContent.trim() === 'Cuentas internas');
    if (!boton) return false;
    boton.click();
    return true;
  }), 'No apareció el acceso a Cuentas internas.');
  const enFila = (correo, fn) => '(' + fn.toString() + ')([...document.querySelectorAll(\'section[aria-label="Gestión de cuentas internas"] li\')]'
    + '.find(fila => fila.textContent.includes(' + JSON.stringify(correo) + ')))';
  const evaluar = async expression => (await cdp('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  const estadoCuenta = async (correo, estado) => (await evaluar(enFila(correo, fila => fila?.querySelector('header')?.lastElementChild.textContent))) === estado;
  const pulsarBoton = (contenedor, nombre) => hasta(() => leer(([ambito, etiqueta]) => {
    const boton = [...document.querySelectorAll(ambito + ' button')].find(item => item.textContent.trim() === etiqueta);
    if (!boton || boton.disabled) return false;
    boton.click();
    return true;
  }, [contenedor, nombre]), 'No estuvo disponible el botón ' + nombre);
  // Hoy la acción vive en «Administrar acceso» y pide confirmación.
  const pulsarAccion = async (correo, accion) => {
    await hasta(() => evaluar(enFila(correo, fila => {
      const boton = fila?.querySelector('button[aria-label^="Administrar acceso"]');
      if (!boton || boton.disabled) return false;
      boton.click();
      return true;
    })), 'No se pudo administrar el acceso de la cuenta.');
    await pulsarBoton('[role="dialog"]', accion);
    await pulsarBoton('[role="alertdialog"]', 'Confirmar');
    await hasta(() => leer(() => !document.querySelector('[role="dialog"], [role="alertdialog"]')), 'No se cerró la administración de acceso.');
  };

  await hasta(() => estadoCuenta(cuentas[2].email, 'Activa'), 'No se listó la cuenta interna.');
  await pulsarAccion(cuentas[2].email, 'Suspender');
  await hasta(() => estadoCuenta(cuentas[2].email, 'Suspendida'), 'La lista no reflejó la suspensión.');
  await pulsarAccion(cuentas[0].email, 'Suspender');
  await hasta(() => texto('Debe quedar al menos un administrador activo.'), 'No se mostró la protección del último administrador.');
  await pulsarAccion(cuentas[2].email, 'Reactivar');
  await hasta(() => estadoCuenta(cuentas[2].email, 'Activa'), 'La lista no reflejó la reactivación.');
  await pulsarAccion(cuentas[2].email, 'Revocar sesiones');
  await hasta(() => texto('Sesiones cerradas.'), 'No se confirmó la revocación desde el panel.');
  console.log('PASS ME-SEC1A Administración refleja suspensión, reactivación, revocación y protección del último administrador.');

  await navegar('/AdminDashboard');
  await panel('/AdminDashboard', 'Panel de administración');
  await navegar('/ColaboradorDashboard');
  await panel('/AdminDashboard', 'Panel de administración');
  await navegar('/RegistroGraduando');
  await panel('/AdminDashboard', 'Panel de administración');
  await cerrarSesion();
  await loginVisible();
  await navegar('/AdminDashboard');
  await loginVisible();
  console.log('PASS B/D/E/G/K/O Administrador, recarga, rol ajeno rechazado, logout y un solo envío.');

  await digitar(cuentas[1].email, clave);
  await panel('/ColaboradorDashboard', inicioColaborador);
  await pantalla('04-panel-colaborador-1440');
  await navegar('/RegistroGraduando');
  await panel('/RegistroGraduando', inicioColaborador);
  await navegar('/AdminDashboard');
  await panel('/ColaboradorDashboard', inicioColaborador);
  administrarCuentas('revocar');
  await leer(() => window.dispatchEvent(new Event('focus')));
  await loginVisible();
  assert.match(await mensaje(), /no tiene acceso/);
  console.log('PASS C/D/G/J Colaborador, registro protegido, panel ajeno bloqueado y revocación de sesión.');

  // Crea la sesión antes de que el proveedor la haya observado, para recibir 409 al usar el formulario.
  assert.equal(await leer(async ({ base, email, password }) => {
    await fetch(base + '/sanctum/csrf-cookie', { credentials: 'include' });
    const token = document.cookie.split('; ').find(valor => valor.startsWith('XSRF-TOKEN='));
    const respuesta = await fetch(base + '/login', {
      method: 'POST', credentials: 'include',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token.slice(11)) },
      body: JSON.stringify({ email, password }),
    });
    return respuesta.status;
  }, { base: api, email: cuentas[2].email, password: clave }), 204);
  await digitar(cuentas[2].email, clave);
  await hasta(() => texto('Selecciona un panel'), 'No se reconcilió la sesión activa.');
  await clic('a[href="/ColaboradorDashboard"]');
  await panel('/ColaboradorDashboard', inicioColaborador);
  await elegirDelMenu('Cambiar de panel');
  await hasta(() => texto('Selecciona un panel'), 'No abrió el selector.');
  await clic('a[href="/AdminDashboard"]');
  await panel('/AdminDashboard', 'Panel de administración');
  await cerrarSesion();
  await loginVisible();
  console.log('PASS 409 y selector limitado a los dos roles de la cuenta.');

  await cdp('Network.setBlockedURLs', { urls: ['/api/*', '/login', '/sanctum/*'].map(ruta => api + ruta) });
  await navegar('/');
  await hasta(() => texto('No pudimos conectar con el servicio'), 'No apareció el error de conexión.');
  await loginVisible();
  await cdp('Network.setBlockedURLs', { urls: [] });
  await leer(() => {
    const peticion = window.fetch;
    window.fetch = (url, opciones) => {
      if (url.endsWith('/login') && opciones.method === 'POST') {
        window.fetch = peticion;
        return Promise.resolve(new Response('Detalle interno de prueba', { status: 503 }));
      }
      return peticion(url, opciones);
    };
  });
  await digitar(cuentas[0].email, clave);
  await hasta(async () => /servicio de acceso no pudo completar/.test(await mensaje()), 'No se mostró la recuperación para un fallo del servidor.');
  assert(!(await texto('Detalle interno de prueba')));
  assert(await leer(() => document.querySelector('#correo').value.length > 0));
  // Usa un correo nuevo para que las comprobaciones anteriores no consuman la ventana del limitador.
  for (let intento = 0; intento < 6; intento++) {
    const anteriores = respuestasLogin.length;
    await digitar(correo('limite'), clave);
    await hasta(() => respuestasLogin.length > anteriores, 'No respondió el limitador de Laravel.');
    assert.equal(respuestasLogin[anteriores], intento === 5 ? 429 : 422);
    if (intento < 5) {
      await hasta(() => leer(() => !document.querySelector('button[type="submit"]').disabled), 'El formulario siguió ocupado.');
    }
  }
  assert.match(await hasta(mensaje, 'No se mostró el mensaje del limitador.'), /Demasiados intentos/);
  assert(await leer(() => document.querySelector('button[type="submit"]').disabled));
  console.log('PASS M/N Limitación real 429 y recuperación tras error de conexión.');

  await clic('a[href="/recuperar-contrasena"]');
  await hasta(() => texto('Recupera tu contraseña'), 'No se abrió la recuperación.');
  assert.equal(await leer(() => document.activeElement.tagName), 'H1');
  await clic('button[type="submit"]');
  await hasta(() => mensaje(), 'No se mostró la validación de correo.');
  assert(await leer(() => document.querySelector('#email').getAttribute('aria-describedby') === 'email-error'));
  for (const tema of ['Claro', 'Oscuro', 'Sistema']) {
    await leer(() => document.querySelector('button[aria-label^="Tema visual:"]').focus());
    await tecla('Enter', 'Enter', 13);
    await hasta(() => seleccionar('[role="menuitemradio"]'), 'No abrió el selector de tema.');
    await leer(opcion => [...document.querySelectorAll('[role="menuitemradio"]')]
      .find(item => item.textContent.trim() === opcion).click(), tema);
    await hasta(() => leer(valor => localStorage.getItem('theme') === valor, { Claro: 'light', Oscuro: 'dark', Sistema: 'system' }[tema]),
      'El tema de recuperación no se aplicó.');
  }
  await redimensionar(320);
  assert(await leer(() => document.documentElement.scrollWidth <= innerWidth));
  await pantalla('05-recuperacion-320');
  await redimensionar(1440);

  const solicitarEnlace = email => leer(dato => {
    document.querySelector('#email').value = dato;
    document.querySelector('form').requestSubmit();
  }, email);
  const recibirEnlace = async () => {
    await procesarCorreo();
    assert.equal(mensajes.length, 1, 'No se recibió el correo de QA.');
    const [correoLocal] = mensajes.splice(0, 1);
    const enlace = correoLocal.replace(/=\r\n/g, '').replaceAll('=3D', '=').replaceAll('&amp;', '&')
      .match(/http:\/\/127\.0\.0\.1:\d+\/restablecer-contrasena#token=[a-f0-9]{64}&email=[^\s"<]+/)?.[0];
    assert(Boolean(enlace), 'No se encontró el enlace en el correo local.');
    return enlace;
  };
  await solicitarEnlace(cuentas[0].email);
  await hasta(() => texto('Revisa tu correo'), 'No se confirmó la solicitud.');
  const avisoNeutral = await leer(() => document.querySelector('main [role="status"]').textContent);
  const enlace = await recibirEnlace();
  await navegar('/recuperar-contrasena');
  await hasta(() => seleccionar('#email'), 'No regresó el formulario.');
  await solicitarEnlace(correo('recuperacion-ausente'));
  await hasta(() => texto('Revisa tu correo'), 'No se confirmó la solicitud neutral.');
  assert.equal(await leer(() => document.querySelector('main [role="status"]').textContent), avisoNeutral);
  await procesarCorreo();
  assert.equal(mensajes.length, 0);

  await cdp('Page.navigate', { url: enlace });
  await hasta(() => seleccionar('#password'), 'El enlace no abrió el formulario de restablecimiento.');
  assert.equal(await leer(() => location.hash + location.search), '');
  for (const id of ['password', 'password_confirmation']) {
    const campoOculto = () => leer(campo => document.getElementById(campo).type, id);
    const alternar = () => leer(campo => document.querySelector('button[aria-controls="' + campo + '"]').click(), id);
    assert.equal(await campoOculto(), 'password');
    await alternar();
    assert.equal(await campoOculto(), 'text');
    await alternar();
    assert.equal(await campoOculto(), 'password');
  }
  const claveNueva = randomBytes(18).toString('hex');
  const restablecer = confirmacion => leer(datos => {
    document.querySelector('#password').value = datos.claveNueva;
    document.querySelector('#password_confirmation').value = datos.confirmacion;
    document.querySelector('form').requestSubmit();
  }, { claveNueva, confirmacion });
  await restablecer('confirmación distinta');
  await hasta(() => texto('Confirma la contraseña con el mismo valor.'), 'No apareció el error de confirmación.');
  await pantalla('06-restablecimiento-1440');
  await restablecer(claveNueva);
  await hasta(() => texto('Contraseña actualizada'), 'No se confirmó el restablecimiento.');
  await cdp('Page.navigate', { url: enlace });
  await hasta(() => seleccionar('#password'), 'No abrió el enlace usado.');
  await restablecer(claveNueva);
  await hasta(() => texto('El enlace no es válido o venció'), 'La interfaz no informó del token consumido.');

  await clic('a[href="/recuperar-contrasena"]');
  await hasta(() => seleccionar('#email'), 'No abrió la solicitud de un enlace nuevo.');
  await solicitarEnlace(cuentas[0].email);
  await hasta(() => texto('Revisa tu correo'), 'No se confirmó la solicitud de un enlace nuevo.');
  const enlaceVencido = await recibirEnlace();
  administrarCuentas('vencer-enlace');
  await cdp('Page.navigate', { url: enlaceVencido });
  await hasta(() => seleccionar('#password'), 'No abrió el formulario del enlace vencido.');
  await restablecer(claveNueva);
  await hasta(() => texto('El enlace no es válido o venció'), 'La interfaz no informó del token vencido.');
  await clic('a[href="/"]');
  await loginVisible();
  await digitar(cuentas[0].email, clave);
  await hasta(async () => /correo o la contraseña/.test(await mensaje()), 'La contraseña anterior siguió funcionando.');
  console.log('PASS N–Q Restablecimiento desde correo local, validación, confirmación, tokens usado y vencido, y temas.');

  const cookies = async () => (await cdp('Network.getCookies', { urls: [web, api] })).cookies;
  await digitar(cuentas[0].email, claveNueva);
  await panel('/AdminDashboard', 'Panel de administración');
  const ordinarias = await cookies();
  assert(ordinarias.some(cookie => cookie.httpOnly && cookie.session));
  assert(!ordinarias.some(cookie => cookie.name.startsWith('remember_web_')));
  await abrirContextoLimpio();
  assert.equal((await cookies()).length, 0);
  const consultasPrevias = respuestasSesion.length;
  await navegar('/AdminDashboard');
  await loginVisible();
  assert(respuestasSesion.slice(consultasPrevias).includes(401));

  await digitar(cuentas[0].email, claveNueva, 1, true);
  await panel('/AdminDashboard', 'Panel de administración');
  const persistente = (await cookies()).find(cookie => cookie.name.startsWith('remember_web_'));
  assert(Boolean(persistente?.httpOnly && !persistente.session && persistente.sameSite === 'Lax'));
  assert(persistente.expires > Date.now() / 1000 && persistente.expires <= Date.now() / 1000 + 86400);
  await abrirContextoLimpio();
  // Una nueva visita solo dispone de la cookie persistente que emitió Laravel.
  const { name, value, path, secure, httpOnly, sameSite, expires } = persistente;
  const conservada = await cdp('Network.setCookie', { url: api, name, value, path, secure, httpOnly, sameSite, expires });
  assert(conservada.success);
  assert.equal((await cookies()).length, 1);
  await navegar('/AdminDashboard');
  await panel('/AdminDashboard', 'Panel de administración');
  await cerrarSesion();
  await loginVisible();
  assert(!(await cookies()).some(cookie => cookie.name.startsWith('remember_web_')));
  const token = new URLSearchParams(new URL(enlace).hash.slice(1)).get('token');
  const tokenVencido = new URLSearchParams(new URL(enlaceVencido).hash.slice(1)).get('token');
  assert(!consola.some(linea => [clave, claveNueva, token, tokenVencido].some(secreto => linea.includes(secreto))),
    'La consola contiene datos sensibles.');
  console.log('PASS R–X Cookies reales, pérdida de la cookie ordinaria, restauración recordada, logout y consola sin datos sensibles.');
} finally {
  correoLocal.close();
  conexion?.close();
  chrome?.kill();
  try {
    if (preparadas) administrarCuentas('limpiar');
  } finally {
    await limpiarDirectorioQA(perfil).catch(() => {});
  }
}
