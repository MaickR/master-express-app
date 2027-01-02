// Entorno para que el propietario pruebe MasterExpress en su equipo. Lo abre «Probar MasterExpress.cmd».
//
//   node scripts/probar.mjs                enciende MySQL propio, API, web, buzón y correo, y abre el navegador
//   node scripts/probar.mjs --correo       cambia el correo real de prueba y su clave de Resend, y termina
//   node scripts/probar.mjs --desde-cero   pide confirmación, borra solo esta base de prueba y vuelve a abrir
//
// Todo vive en %LOCALAPPDATA%\MasterExpress-Pruebas, fuera del repositorio. No usa la instancia de aceptación.
// Opcionales: ME_MYSQL_BIN (carpeta de mysqld) y --sin-navegador.
import { spawn } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { ALIAS, conAlias, guardado, preguntar } from './correo-de-pruebas.mjs';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const API = join(RAIZ, 'apps', 'api');
const ENV = join(API, '.env');
const MARCA_ENV = '# Creado por «Probar MasterExpress.cmd». Contiene claves: no lo comparta ni lo agregue a Git.';
const ESQUEMA = 'masterexpress_control_dev'; // Nombre que exige auth:crear-cuenta-prueba. Vive en la instancia propia.
const PUERTO = 3399;
const PUERTOS_DE_LA_APLICACION = [8000, 5173, 8026, 2526];
const EQUIPO = '@equipo.masterexpress.com.co';
const PERSONAS = '@personas.masterexpress.com.co';
const CUENTAS = [
  { rol: 'administrador', titulo: 'Administrador', nombres: 'Adriana', apellidos: 'Restrepo Vélez', correo: 'adriana.restrepo' + EQUIPO, para: 'decide solicitudes, programa eventos y ve toda la operación' },
  { rol: 'vendedor', titulo: 'Vendedor', nombres: 'Carlos Mario', apellidos: 'Pineda', correo: 'carlos.pineda' + EQUIPO, para: 'vende paquetes y registra recibos en las ceremonias que le asignaron' },
  { rol: 'finanzas', titulo: 'Finanzas', nombres: 'Paola', apellidos: 'Cifuentes Rojas', correo: 'paola.cifuentes' + EQUIPO, para: 'confirma recibos, paga gastos y mira la cartera' },
  { rol: 'inventario', titulo: 'Taller', nombres: 'Gloria', apellidos: 'Marulanda Ortiz', correo: 'gloria.marulanda' + EQUIPO, para: 'prepara, presta y recibe prendas' },
];
// Al subir este número, una base cargada antes deja de recibir datos: se avisa que hay que empezar desde cero.
const VERSION_DEL_EJEMPLO = 7;
// Las crea datos:cargar-ejemplo junto con sus datos. Sus nombres y correos están en CargarDatosDePrueba y sus dos partes.
const CUENTAS_DE_EJEMPLO = [
  { rol: 'colegio', titulo: 'Institución · colegio', nombre: 'Marta Lucía Gómez', correo: 'marta.gomez' + PERSONAS, para: 'pide graduaciones y sube el listado del Colegio Monteclaro del Norte' },
  { rol: 'universidad', titulo: 'Institución · universidad', nombre: 'Julián Peña Arrieta', correo: 'julian.pena' + PERSONAS, para: 'representante principal de la Fundación Universitaria Brisas del Caribe, con dos sedes' },
  { rol: 'apoyo', titulo: 'Institución · apoyo de una sede', nombre: 'Rosa Medina Polo', correo: 'rosa.medina' + PERSONAS, para: 'ayuda en la Sede Centro de la fundación y solo ve esa sede' },
  { rol: 'graduando', titulo: 'Graduando · primera entrada', nombre: 'Tomás Ortiz Vega', correo: 'tomas.ortiz' + PERSONAS, para: 'al entrar autoriza el uso de sus datos y luego ve su ceremonia y su compra' },
  ...[
    ['sin-unir', 'Sara Lozano Barrera', 'sara.lozano', 'sin unir', 'todavía no encuentra su graduación. Para verla unirse sola, registra en Administración a Sara Lozano Barrera con la TI 1988214307 y este correo'],
    ['en-revision', 'Mateo Barrios Consuegra', 'mateo.barrios', 'en revisión', 'ya buscó su graduación. En «Graduandos por unir», Administración la compara: el listado tiene otro correo'],
    ['por-venir', 'Valentina Soto Mercado', 'valentina.soto', 'por venir, con saldo', 'ceremonia en tres semanas y un paquete pagado hasta la mitad: el siguiente pago es el saldo completo'],
    ['cambio-hora', 'Samuel Ibarra Cantillo', 'samuel.ibarra', 'con cambio de hora', 'aviso con la hora de antes y la de ahora, hasta tocar «Entendido»'],
    ['realizada', 'Luciana Pardo Escorcia', 'luciana.pardo', 'realizada y pagada', 'ya se graduó y no debe nada. Puede comprar un paquete de fotos'],
    ['cancelada', 'Tomás Vélez Orozco', 'tomas.velez', 'cancelada', 'ceremonia cancelada con una compra abonada. No se le ofrece pagar'],
    ['en-verificacion', 'Mariana Duque Ariza', 'mariana.duque', 'pago en verificación', 'avisó un pago que Finanzas todavía no responde en «Pagos por verificar»'],
    ['falta-dato', 'Simón Cárdenas Pacheco', 'simon.cardenas', 'falta un dato', 'Finanzas le pidió corregir el número del comprobante'],
    ['pedido-abierto', 'Juliana Marín Insignares', 'juliana.marin', 'pedido abierto', 'pidió un paquete en el portal y todavía no lo paga: el primer pago va de la mitad al total'],
    ['fotos-preparacion', 'Isabela Correa Llanos', 'isabela.correa', 'fotos en preparación', 'pagó y todavía no tiene fotos publicadas. En «Fotos», Administración tiene ocho por publicar de las diez que compró'],
    ['fotos-saldo', 'Martín Osorio Barros', 'martin.osorio', 'fotos esperando pago', 've la muestra con marca de agua: la descarga se abre cuando complete el pago. Escribió «Esta foto no es mía»'],
    ['fotos-listas', 'Gabriela Nieto Fontalvo', 'gabriela.nieto', 'fotos listas', 'ya las vio, puede descargarlas y todavía no dice a dónde enviar las impresas. Tiene una respuesta sin leer en Ayuda'],
    ['fotos-nuevas', 'Nicolás Prada Villalobos', 'nicolas.prada', 'fotos nuevas y envío en camino', 'tiene tres fotos nuevas y las impresas ya salieron, con transportadora y guía'],
    ['envio-preparando', 'Antonia Rueda Cervantes', 'antonia.rueda', 'envío en preparación', 'escribió su dirección y todavía puede corregirla'],
    ['envio-entregado', 'Jerónimo Salas Blanco', 'jeronimo.salas', 'envío entregado', 'sus fotos impresas ya llegaron'],
    ['envio-devuelto', 'Salomé Vargas Movilla', 'salome.vargas', 'envío devuelto', 'la transportadora no encontró la dirección: tiene que corregirla'],
    ['falta-mitad', 'Emilio Rincón Donado', 'emilio.rincon', 'llegó menos de la mitad', 'avisó un pago y al banco llegó menos: el siguiente parte de lo que falta para la mitad'],
  ].map(([rol, nombre, correo, momento, para]) => ({ rol, titulo: 'Graduando · ' + momento, nombre, correo: correo + PERSONAS, para })),
  { rol: 'colaborador', titulo: 'Colaborador', nombre: 'Camilo Herrera Zapata', correo: 'camilo.herrera' + EQUIPO, para: 'registra graduandos y ve solo los que registró' },
];
/** Encabezan el archivo de claves: una por rol, en el orden en que se muestra la aplicación. */
const UNA_POR_ROL = ['administrador', 'colegio', 'vendedor', 'finanzas', 'inventario', 'por-venir', 'colaborador'];

if (process.platform !== 'win32' || !process.env.LOCALAPPDATA) salir('Este lanzador es para Windows.');
const CARPETA = join(process.env.LOCALAPPDATA, 'MasterExpress-Pruebas');
const DATOS = join(CARPETA, 'mysql');
const REGISTRO = join(CARPETA, 'mysql.log');
const CONFIGURACION = join(CARPETA, 'entorno.json');
const CLAVES = join(CARPETA, 'CLAVES DE PRUEBA.txt');
const binarios = carpetaMysql();

let mysqld;
let aplicacion;
let cerrando = false;
// Ctrl+C y el cierre de la ventana también llegan a los hijos. Aquí solo se espera para apagar MySQL en orden.
for (const senal of ['SIGINT', 'SIGBREAK', 'SIGTERM', 'SIGHUP']) process.on(senal, () => { cerrando = true; });

let codigo = 0;
let configuracion;
try {
  await reservar();
  mkdirSync(CARPETA, { recursive: true });
  configuracion = leerConfiguracion();
  if (process.argv.includes('--correo')) {
    await preguntar();
    console.log('\nSe usa la próxima vez que abras «Probar MasterExpress.cmd».');
  } else if (process.argv.includes('--desde-cero') && !await empezarDeCero()) codigo = 2; // La ventana espera para que se lea el aviso.
  else {
    // Una sola vez. Después se cambia con «Cambiar correo de pruebas.cmd».
    if (process.stdin.isTTY && guardado() === undefined) await preguntar();
    await preparar();
    codigo = await abrir();
  }
} catch (error) {
  codigo = 1;
  console.error(`\nNo se pudo abrir: ${error.message}`);
} finally {
  await apagar();
}
process.exit(codigo);

async function preparar() {
  const nueva = !configuracion?.lista;
  if (nueva) {
    // Una preparación que quedó a medias nunca se usó: se rehace.
    await apagarInstanciaAnterior();
    borrarDatos();
    configuracion ??= { app: `base64:${randomBytes(32).toString('base64')}`, root: clave(24), mysql: clave(24), cuentas: Object.fromEntries(CUENTAS.map(({ rol }) => [rol, claveLegible()])) };
    guardarConfiguracion();
  }
  escribirEnv();
  if (nueva) {
    console.log('Primera vez: se prepara la base de prueba. Tarda cerca de un minuto.');
    await crearBase();
  } else await encender();
  await artisan(['config:clear'], 'limpiar la configuración');
  await artisan(['migrate', '--seed', '--force', '--no-interaction'], 'preparar las tablas');
  if (nueva) {
    await artisan(['auth:crear-cuenta-prueba', '--desde-stdin'], 'crear las cuentas de prueba',
      JSON.stringify(CUENTAS.map(({ titulo: _, para: __, ...cuenta }) => ({ ...cuenta, clave: configuracion.cuentas[cuenta.rol] }))));
    configuracion.lista = true;
    configuracion.version = VERSION_DEL_EJEMPLO;
    guardarConfiguracion();
  }
  if (configuracion.version !== VERSION_DEL_EJEMPLO) {
    // Sus cuentas tienen otros correos: ni se mezclan datos ni se cambia el archivo de claves.
    console.log('\nEsta base tiene los datos de ejemplo anteriores. No se agregó nada y sus claves siguen igual.\nPara ver los nuevos, cierra con Enter y abre «Probar MasterExpress desde cero.cmd».\n');
    return;
  }
  await cargarEjemplo();
  escribirClaves();
}

/** Agrega los datos ficticios una sola vez, sin tocar lo que ya hay. Si no se puede, MasterExpress abre igual. */
async function cargarEjemplo() {
  if (configuracion.ejemplo === VERSION_DEL_EJEMPLO) return;
  // Las claves se guardan antes: si la ventana se cierra a mitad, la próxima vez son las mismas.
  for (const { rol } of CUENTAS_DE_EJEMPLO) configuracion.cuentas[rol] ??= claveLegible();
  guardarConfiguracion();
  const claves = Object.fromEntries(CUENTAS_DE_EJEMPLO.map(({ rol }) => [rol, configuracion.cuentas[rol]]));
  console.log('Se agregan datos ficticios para que ningún rol se vea vacío. Tarda cerca de un minuto.');
  try {
    await artisan(['datos:cargar-ejemplo'], 'agregar los datos de ejemplo', JSON.stringify(claves));
    configuracion.ejemplo = VERSION_DEL_EJEMPLO;
    guardarConfiguracion();
  } catch (error) {
    console.error(`No se agregaron los datos de ejemplo. Lo que ya tenías sigue igual.\n${error.message}\n`);
  }
}

async function abrir() {
  if (cerrando) return 0;
  console.log(`Claves para entrar: ${CLAVES}\n`);
  const argumentos = [join(RAIZ, 'scripts', 'dev-local.mjs'), '--desarrollo', '--correo-de-pruebas', ...(process.argv.includes('--sin-navegador') ? [] : ['--abrir-navegador'])];
  aplicacion = spawn(process.execPath, argumentos, { cwd: RAIZ, env: entorno(), stdio: 'inherit' });
  return new Promise((listo, fallar) => {
    aplicacion.once('error', fallar);
    aplicacion.once('close', estado => listo(cerrando ? 0 : estado ?? 1));
  });
}

async function empezarDeCero() {
  console.log('Esto borra TODO lo que registraste en la base de prueba: instituciones, eventos, graduandos y ventas.');
  console.log('No toca ninguna otra base ni los archivos del proyecto. Las cuentas y sus claves quedan iguales.\n');
  const lector = createInterface({ input: process.stdin, output: process.stdout });
  const fin = new Promise(listo => lector.once('close', () => listo('')));
  const respuesta = await Promise.race([lector.question('Escribe BORRAR y presiona Enter para continuar. Solo Enter cancela: ').catch(() => ''), fin]);
  lector.close();
  if (respuesta.trim() !== 'BORRAR') {
    console.log('\nNo se borró nada.');
    return false;
  }
  for (const puerto of PUERTOS_DE_LA_APLICACION) {
    if (!await libre(puerto)) throw new Error('MasterExpress está abierto. Ciérralo con Enter en su ventana y vuelve a intentar.');
  }
  await apagarInstanciaAnterior();
  if (configuracion) {
    configuracion.lista = false;
    configuracion.ejemplo = false;
    guardarConfiguracion();
  }
  borrarDatos();
  console.log('\nBase de prueba borrada.');
  return true;
}

/** Borra solo la carpeta de datos propia, y nunca a través de un enlace. */
function borrarDatos() {
  if (!existsSync(DATOS)) return;
  if (lstatSync(CARPETA).isSymbolicLink() || lstatSync(DATOS).isSymbolicLink()) throw new Error(`${DATOS} es un enlace. No se borró.`);
  rmSync(DATOS, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}

async function crearBase() {
  mkdirSync(DATOS);
  await ejecutar(mysql('mysqld'), ['--no-defaults', '--initialize-insecure', `--datadir=${DATOS}`], { etiqueta: 'crear la base de prueba' });
  const inicio = join(CARPETA, 'inicio.sql');
  try {
    writeFileSync(inicio, [
      `ALTER USER 'root'@'localhost' IDENTIFIED BY '${configuracion.root}';`,
      `CREATE DATABASE ${ESQUEMA} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
      `CREATE USER 'me_prueba'@'localhost' IDENTIFIED BY '${configuracion.mysql}';`,
      `GRANT ALL PRIVILEGES ON ${ESQUEMA}.* TO 'me_prueba'@'localhost';`,
      '',
    ].join('\n'));
    await encender([`--init-file=${inicio}`]);
  } finally {
    rmSync(inicio, { force: true });
  }
}

async function encender(extra = []) {
  // Si la ventana se cerró de golpe, la instancia propia puede seguir encendida: se aprovecha.
  if (await esPropia()) return;
  if (!await libre(PUERTO)) throw new Error(`el puerto ${PUERTO} lo usa otro programa. No se tocó.`);
  const registro = openSync(REGISTRO, 'w');
  mysqld = spawn(mysql('mysqld'), ['--no-defaults', '--no-monitor', '--console', `--datadir=${DATOS}`, `--port=${PUERTO}`, '--bind-address=127.0.0.1',
    '--mysqlx=0', '--skip-log-bin', '--innodb-buffer-pool-size=128M', '--performance-schema=0', ...extra],
  { stdio: ['ignore', registro, registro], windowsHide: true, detached: true });
  closeSync(registro);
  let fallo;
  mysqld.once('error', error => { fallo = error; });
  for (let intento = 0; intento < 240 && !fallo && mysqld.exitCode === null; intento++) {
    if (await esPropia()) return;
    await new Promise(listo => setTimeout(listo, 250));
  }
  throw new Error(`MySQL no encendió. El detalle quedó en ${REGISTRO}`);
}

/** Responder no basta: hay que comprobar que quien responde guarda los datos en la carpeta propia. */
async function esPropia() {
  const ruta = await consultar('SELECT @@datadir').catch(() => '');
  return Boolean(ruta) && resolve(ruta).toLowerCase() === resolve(DATOS).toLowerCase();
}

async function apagarInstanciaAnterior() {
  if (configuracion && await esPropia()) await apagar();
  if (!await libre(PUERTO)) throw new Error(`el puerto ${PUERTO} lo usa otro programa. No se tocó.`);
}

async function apagar() {
  if (!configuracion || !await esPropia()) {
    if (mysqld && mysqld.exitCode === null) mysqld.kill();
    return;
  }
  await consultar('SHUTDOWN').catch(() => undefined);
  for (let intento = 0; intento < 120 && !(await libre(PUERTO) && (!mysqld || mysqld.exitCode !== null)); intento++) await new Promise(listo => setTimeout(listo, 250));
  mysqld = undefined;
}

async function consultar(sql) {
  const { salida } = await ejecutar(mysql('mysql'), ['--no-defaults', '--host=127.0.0.1', `--port=${PUERTO}`, '--user=root', '--connect-timeout=2',
    '--batch', '--raw', '--skip-column-names', '-e', sql], { env: { ...process.env, MYSQL_PWD: configuracion.root }, etiqueta: 'consultar la base de prueba' });
  return salida.trim();
}

/** Lo que apunta a la base se fija aquí: aunque alguien edite el .env, este lanzador solo escribe en la suya. */
function entorno() {
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([nombre]) => !/^(ME|DB|APP|MAIL|SESSION|CACHE|QUEUE|LOG|SPA|SANCTUM)_/i.test(nombre)));
  return { ...limpio, ...conexion() };
}

function conexion() {
  return {
    APP_ENV: 'local', DB_CONNECTION: 'mysql', DB_URL: 'null', DB_HOST: '127.0.0.1', DB_PORT: String(PUERTO), DB_DATABASE: ESQUEMA,
    DB_USERNAME: 'me_prueba', DB_PASSWORD: configuracion.mysql,
  };
}

function escribirEnv() {
  if (existsSync(ENV)) {
    if (!readFileSync(ENV, 'utf8').startsWith(MARCA_ENV)) throw new Error('apps/api/.env ya existe y no lo creó este lanzador. No se cambió.');
    if (configuracion.lista) return;
  }
  const { DB_URL: _, ...base } = conexion();
  const valores = {
    APP_NAME: '"MasterExpress Control"', APP_KEY: configuracion.app, APP_DEBUG: 'false', APP_URL: 'http://127.0.0.1:8000', LOG_CHANNEL: 'single', LOG_LEVEL: 'info', ...base,
    SPA_ALLOWED_ORIGINS: 'http://127.0.0.1:5173', SANCTUM_STATEFUL_DOMAINS: '127.0.0.1:5173,127.0.0.1:8000', SESSION_DRIVER: 'database', SESSION_SECURE_COOKIE: 'false',
    CACHE_STORE: 'database', QUEUE_CONNECTION: 'database',
    MAIL_MAILER: 'smtp', MAIL_SCHEME: 'smtp', MAIL_HOST: '127.0.0.1', MAIL_PORT: '2526', MAIL_FROM_NAME: '"MasterExpress Control"', MAIL_FROM_ADDRESS: 'no-reply@example.invalid',
    ME_EVENTOS_HABILITADOS: 'true', ME_GRADUANDOS_HABILITADOS: 'true', ME_CATALOGO_PAQUETES_HABILITADO: 'true', ME_COMERCIAL_HABILITADO: 'true',
    ME_GASTOS_HABILITADOS: 'true', ME_TALLER_HABILITADO: 'true', ME_WHATSAPP_INSTITUCIONES: '',
  };
  writeFileSync(ENV, [MARCA_ENV, ...Object.entries(valores).map(([nombre, valor]) => `${nombre}=${valor}`), ''].join('\n'));
}

function escribirClaves() {
  const todas = [...CUENTAS, ...(configuracion.ejemplo ? CUENTAS_DE_EJEMPLO : [])];
  const primeras = UNA_POR_ROL.map(rol => todas.find(cuenta => cuenta.rol === rol)).filter(Boolean);
  const escribir = ({ rol, titulo, nombre, nombres, apellidos, correo, para }) => [titulo, `  Nombre:     ${nombre ?? `${nombres} ${apellidos}`}`, `  Sirve para: ${para}`, `  Correo:     ${correo}`, `  Contraseña: ${configuracion.cuentas[rol]}`, ''];
  const otras = todas.filter(cuenta => !primeras.includes(cuenta));
  writeFileSync(CLAVES, [
    'CUENTAS DE PRUEBA DE MASTEREXPRESS CONTROL', '',
    'Entra en http://127.0.0.1:5173/ con «Probar MasterExpress.cmd» abierto.',
    'Los correos llegan al buzón de prueba: http://127.0.0.1:8026/', '',
    'PARA LA REUNIÓN: UNA CUENTA POR ROL', '', ...primeras.flatMap(escribir),
    ...(otras.length ? ['LAS DEMÁS CUENTAS', '', ...otras.flatMap(escribir)] : []),
    ...(guardado()?.correo ? ['CORREO REAL DE PRUEBA', '  Con estas direcciones los mensajes llegan a tu buzón, por Resend:',
      ...Object.entries(ALIAS).map(([alias, uso]) => `  ${conAlias(guardado().correo, alias)}  para ${uso}`), ...(guardado().adicionales ?? []).map(correo => `  ${correo}  agregado a la lista`), '  Se cambia con «Cambiar correo de pruebas.cmd».', ''] : []),
    'Son cuentas ficticias: solo sirven en este equipo. Si cambias una contraseña dentro de la aplicación, aquí queda la anterior.', '',
  ].join('\r\n'));
}

function leerConfiguracion() {
  if (!existsSync(CONFIGURACION)) {
    if (existsSync(DATOS)) throw new Error(`falta ${CONFIGURACION}. Sin ese archivo no se puede abrir ni borrar la base de prueba con seguridad.`);
    return undefined;
  }
  return JSON.parse(readFileSync(CONFIGURACION, 'utf8'));
}

function guardarConfiguracion() {
  writeFileSync(`${CONFIGURACION}.nuevo`, JSON.stringify(configuracion, null, 2));
  renameSync(`${CONFIGURACION}.nuevo`, CONFIGURACION);
}

function artisan(argumentos, etiqueta, entrada) {
  return ejecutar('php', ['artisan', ...argumentos], { cwd: API, env: entorno(), etiqueta, entrada });
}

function ejecutar(programa, argumentos, { cwd, env = process.env, entrada, etiqueta }) {
  return new Promise((listo, fallar) => {
    const hijo = spawn(programa, argumentos, { cwd, env, stdio: [entrada === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], windowsHide: true });
    let salida = '';
    hijo.stdout.on('data', parte => { salida += parte; });
    hijo.stderr.on('data', parte => { salida += parte; });
    hijo.once('error', error => fallar(new Error(`no se encontró ${programa} (${error.code}).`)));
    hijo.once('close', estado => (estado === 0 ? listo({ salida }) : fallar(new Error(`falló «${etiqueta}».\n${salida.slice(-1500)}`))));
    hijo.stdin?.end(entrada);
  });
}

/** Dos lanzadores a la vez no pueden preparar ni borrar la misma base. Windows libera la tubería con el proceso. */
function reservar() {
  return new Promise((listo, fallar) => {
    const canal = createServer(socket => socket.destroy());
    canal.once('error', () => fallar(new Error('ya hay una ventana de prueba abierta. Usa esa, o ciérrala con Enter.')));
    canal.listen('\\\\.\\pipe\\masterexpress-control-probar', listo);
    canal.unref();
  });
}

function libre(puerto) {
  return new Promise(listo => {
    const servidor = createServer();
    servidor.once('error', () => listo(false));
    servidor.listen({ host: '127.0.0.1', port: puerto, exclusive: true }, () => servidor.close(() => listo(true)));
  });
}

function carpetaMysql() {
  const instalado = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'MySQL');
  const candidatas = process.env.ME_MYSQL_BIN ? [process.env.ME_MYSQL_BIN] : existsSync(instalado)
    ? readdirSync(instalado).filter(nombre => nombre.startsWith('MySQL Server')).sort().reverse().map(nombre => join(instalado, nombre, 'bin')) : [];
  return candidatas.find(carpeta => existsSync(join(carpeta, 'mysqld.exe'))) ?? salir('No se encontró MySQL 8.4 en este equipo. Indica su carpeta en ME_MYSQL_BIN.');
}

function mysql(nombre) {
  return join(binarios, `${nombre}.exe`);
}

function clave(bytes) {
  return randomBytes(bytes).toString('hex');
}

/** Cinco grupos de cuatro, sin letras ni números que se confundan al copiarlos a mano. */
function claveLegible() {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from({ length: 5 }, () => Array.from({ length: 4 }, () => letras[randomInt(letras.length)]).join('')).join('-');
}

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}
