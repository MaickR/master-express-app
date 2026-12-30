import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { argumentosPhp, variablesGuardadas } from './correo-de-pruebas.mjs';
import { revisarPhp } from './extensiones-php.mjs';

const perfilAceptacion = process.env.LOCALAPPDATA && existsSync(join(process.env.LOCALAPPDATA, 'MasterExpress', 'aceptacion-local.dpapi'));
if (process.argv.includes('--aceptacion') || (perfilAceptacion && !process.argv.includes('--desarrollo'))) {
  const script = fileURLToPath(new URL('./aceptacion-local.ps1', import.meta.url));
  const args = ['-NoProfile', '-File', script];
  if (process.argv.includes('--reiniciar')) args.push('-ReiniciarWebApi');
  if (process.argv.includes('--correo-sandbox')) args.push('-CorreoSandbox');
  const hijo = spawn('powershell.exe', args, { windowsHide: true, stdio: 'inherit' });
  const codigo = await new Promise((resolve, reject) => { hijo.on('error', reject); hijo.on('close', resolve); });
  process.exit(codigo ?? 1);
}

const host = '127.0.0.1';
const urlWeb = `http://${host}:5173/`;
const abrirNavegador = process.platform === 'win32' && process.argv.includes('--abrir-navegador');
const raiz = fileURLToPath(new URL('../', import.meta.url));
const vite = fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url));
const api = fileURLToPath(new URL('../apps/api/public/', import.meta.url));
const buzon = fileURLToPath(new URL('../tests/correo-registro-local.mjs', import.meta.url));
const puertoBuzon = 8026;
const puertoSmtp = 2526;
const urlBuzon = `http://${host}:${puertoBuzon}/`;
const colas = 'registro-institucion,registro-graduando,cambio-correo,recuperacion';
// Con «Probar MasterExpress» y su clave de Resend, los correos del propietario salen de verdad. Lo demás sigue en el buzón.
const correoReal = process.argv.includes('--correo-de-pruebas') ? await variablesGuardadas().catch(error => {
  console.error(`Sin correo real: ${error.message} Vuelve a escribirla con «Cambiar correo de pruebas.cmd».`);
}) : undefined;
const certificados = correoReal ? argumentosPhp() : [];
// Los correos de desarrollo se quedan en el equipo, aunque apps/api/.env tenga otro proveedor.
const correoLocal = {
  MAIL_MAILER: 'smtp', MAIL_SCHEME: 'smtp', MAIL_URL: 'null', MAIL_HOST: host, MAIL_PORT: String(puertoSmtp),
  MAIL_USERNAME: 'null', MAIL_PASSWORD: 'null', MAIL_FROM_ADDRESS: 'no-reply@example.invalid',
  ME_CORREO_REAL_LOCAL: 'false', ME_CORREO_AVISOS_ADMIN: 'avisos.admin@example.invalid', ...correoReal,
};
const enrutador = '../vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php';
const servicios = [
  { nombre: 'Laravel', puerto: 8000, ruta: '/api/salud', ejecutable: 'php',
    comprobar: contenido => contenido.servicio === 'masterexpress-api' && contenido.estado === 'correcto',
    argumentos: [...certificados, '-S', host + ':8000', enrutador], cwd: api, silencioso: true, entorno: correoLocal },
  { nombre: 'Vite', puerto: 5173, ruta: '/', ejecutable: process.execPath,
    comprobar: contenido => contenido.includes('<title>MasterExpress Control</title>'),
    argumentos: [vite, '--config', 'apps/web/vite.config.js', '--host', host, '--port', '5173', '--strictPort'],
    cwd: raiz },
  { nombre: 'Buzón de prueba', puerto: puertoBuzon, ruta: '/', ejecutable: process.execPath,
    comprobar: contenido => contenido.includes('Correo de pruebas MasterExpress'), argumentos: [buzon], cwd: raiz,
    silencioso: true, entorno: { ME_QA_SMTP_PUERTO: String(puertoSmtp), ME_QA_CORREO_PUERTO: String(puertoBuzon) } },
];
// Sin base de datos las colas terminan solas: se avisa y el resto sigue abierto.
const enSegundoPlano = { ejecutable: 'php', cwd: fileURLToPath(new URL('../apps/api/', import.meta.url)), silencioso: true, entorno: correoLocal, prescindible: true };
const trabajadores = [
  { ...enSegundoPlano, nombre: 'El envío de correos', sinEl: 'los códigos y los avisos no llegarán al buzón',
    argumentos: [...certificados, 'artisan', 'queue:work', 'database', `--queue=${colas}`, '--sleep=1', '--tries=1', '--timeout=30', '--no-ansi'] },
  // Una foto de 25 MB se abre completa en memoria: necesita más memoria y más tiempo que un correo, y su propia cola para no frenarlos.
  { ...enSegundoPlano, nombre: 'La preparación de fotos', sinEl: 'las fotos se quedarán en «Preparando la foto…»', deFotos: true,
    argumentos: ['-d', 'memory_limit=1024M', ...certificados, 'artisan', 'queue:work', 'fotos', '--queue=fotos', '--sleep=1', '--tries=2', '--timeout=600', '--memory=1024', '--no-ansi'] },
  { ...enSegundoPlano, nombre: 'La agenda', sinEl: 'no se limpiarán las subidas a medias ni saldrán los avisos que quedaron en espera',
    argumentos: [...certificados, 'artisan', 'schedule:work', '--no-ansi'] },
];

const control = new AbortController();
const procesos = [];
let instancia;
let entrada;
let fallo;

function detener(error) {
  if (control.signal.aborted) return;
  fallo = error;
  control.abort();
  entrada?.close();
  for (const { proceso } of procesos) {
    if (proceso.pid && proceso.exitCode === null && proceso.signalCode === null) proceso.kill();
  }
}

function reservarInstancia() {
  return new Promise((resolver, rechazar) => {
    const canal = createServer(socket => socket.destroy());
    canal.once('error', error => rechazar(new Error(error.code === 'EADDRINUSE'
      ? 'MasterExpress Control ya se está iniciando o está activo. Usa la consola que lo inició.'
      : `No se pudo reservar la instancia local (${error.code}).`)));
    // Windows libera la tubería con el proceso, incluso si se cierra la consola.
    canal.listen('\\\\.\\pipe\\masterexpress-control-dev-local', () => {
      instancia = canal;
      resolver();
    });
  });
}

function comprobarPuerto({ nombre, puerto }) {
  return new Promise((resolver, rechazar) => {
    const socket = createServer();
    socket.once('error', error => rechazar(new Error(
      error.code === 'EADDRINUSE'
        ? `${nombre} requiere el puerto ${host}:${puerto}, que está ocupado. Revisa el programa que lo usa.`
        : `No se pudo comprobar el puerto ${host}:${puerto} (${error.code}).`,
    )));
    socket.listen({ host, port: puerto, exclusive: true }, () => socket.close(resolver));
  });
}

function iniciar({ nombre, ejecutable, argumentos, cwd, silencioso, entorno, prescindible, sinEl }) {
  // Con un solo worker de PHP, cada servidor es hijo directo y se puede cerrar por su PID.
  const env = { ...process.env, ...entorno };
  if (silencioso) delete env.PHP_CLI_SERVER_WORKERS;
  const proceso = spawn(ejecutable, argumentos, {
    cwd, env, windowsHide: true, stdio: silencioso ? 'ignore' : ['ignore', 'inherit', 'inherit'],
  });
  const cierre = new Promise(resolver => {
    proceso.once('error', error => detener(new Error(`No se pudo iniciar ${nombre} (${error.code}).`)));
    proceso.once('close', (codigo, senal) => {
      if (!prescindible) detener(new Error(`${nombre} se detuvo (${codigo ?? senal}).`));
      else if (!control.signal.aborted) {
        console.error(`${nombre} se detuvo (${codigo ?? senal}): ${sinEl}. Revisa la base de datos y vuelve a iniciar.`);
      }
      resolver();
    });
  });
  procesos.push({ proceso, cierre });
}

async function esperarServicio({ nombre, puerto, ruta, comprobar }) {
  const limite = performance.now() + 45_000;
  while (performance.now() < limite) {
    control.signal.throwIfAborted();
    const respuesta = await fetch(`http://${host}:${puerto}${ruta}`, {
      signal: AbortSignal.any([control.signal, AbortSignal.timeout(1500)]),
    }).catch(() => undefined);
    if (respuesta?.ok) {
      const contenido = await (ruta === '/' ? respuesta.text() : respuesta.json()).catch(() => undefined);
      if (contenido && comprobar(contenido)) return;
    } else {
      await respuesta?.body?.cancel();
    }
    await esperar(250, undefined, { signal: control.signal });
  }
  throw new Error(`${nombre} no respondió correctamente en ${host}:${puerto}.`);
}

for (const senal of ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP']) {
  process.on(senal, () => detener());
}

try {
  if (process.platform === 'win32') await reservarInstancia();
  await Promise.all([...servicios, { nombre: 'El correo de prueba', puerto: puertoSmtp }].map(comprobarPuerto));
  control.signal.throwIfAborted();
  servicios.forEach(iniciar);
  await Promise.all(servicios.map(esperarServicio));
  control.signal.throwIfAborted();
  const faltaPhp = await revisarPhp();
  trabajadores.filter(({ deFotos }) => !(deFotos && faltaPhp)).forEach(iniciar);
  console.log(`MasterExpress Control · ${urlWeb}`);
  console.log(`Laravel · http://${host}:8000/api/salud`);
  console.log(`Buzón de prueba · ${urlBuzon} (códigos y enlaces de los correos @example.invalid)`);
  if (faltaPhp) console.error(`\n${faltaPhp}\n`);
  if (correoReal) console.log('Correo real encendido: tu correo de pruebas, sus alias y los correos que agregaste reciben los mensajes en su buzón.');
  if (abrirNavegador) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', urlWeb], { windowsHide: true }, error => {
      if (error) console.error(`No se pudo abrir el navegador. Abre ${urlWeb} manualmente.`);
    });
    entrada = createInterface({ input: process.stdin });
    entrada.once('line', () => detener());
    console.log('Presiona Enter en esta ventana para cerrar todo.');
  } else {
    console.log('Presiona Ctrl+C para cerrar todo.');
  }
} catch (error) {
  detener(error);
}

await Promise.all(procesos.map(({ cierre }) => cierre));
instancia?.close();
// La lectura pendiente del teclado mantendría vivo este proceso, y quien lo abrió espera a que termine.
if (entrada) process.stdin.destroy();
if (fallo) {
  console.error(fallo.message);
  process.exitCode = 1;
}
