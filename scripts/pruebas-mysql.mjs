// Corre cada clase de apps/api/tests/MySql sobre una base recién sembrada, en instancias MySQL
// propias y desechables. No usa ni necesita ninguna instancia que ya exista en el equipo.
//
//   npm run test:mysql                 todas las clases
//   npm run test:mysql -- Taller       solo las clases cuyo nombre contiene «Taller»
//
// Opcionales: ME_MYSQL_BIN (carpeta de mysqld) y ME_PRUEBAS_CARRILES (instancias a la vez).
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { availableParallelism, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = resolve(fileURLToPath(new URL('../apps/api', import.meta.url)));
const PRUEBAS = join(API, 'tests', 'MySql');
const ESQUEMA = 'masterexpress_control_test';
const RESERVADOS = [3306, 3328, 3391];
const MINUTOS_POR_CLASE = 15;
const EXE = process.platform === 'win32' ? '.exe' : '';
/** Laravel lee apps/api/.env también en las pruebas. Lo que ese archivo encienda en el equipo no cambia el punto de partida. */
const SIN_ENV_LOCAL = {
  ME_EVENTOS_HABILITADOS: 'false', ME_GRADUANDOS_HABILITADOS: 'false', ME_CATALOGO_PAQUETES_HABILITADO: 'false',
  ME_COMERCIAL_HABILITADO: 'false', ME_GASTOS_HABILITADOS: 'false', ME_TALLER_HABILITADO: 'true', ME_CORREO_REAL_LOCAL: 'false', MAIL_MAILER: 'array',
};

const filtros = process.argv.slice(2).map((texto) => texto.toLowerCase());
const clases = readdirSync(PRUEBAS)
  .filter((nombre) => nombre.endsWith('Test.php'))
  .filter((nombre) => !filtros.length || filtros.some((filtro) => nombre.toLowerCase().includes(filtro)))
  .sort((a, b) => statSync(join(PRUEBAS, b)).size - statSync(join(PRUEBAS, a)).size);
if (!clases.length) terminar('Ninguna clase coincide con lo que pidió.');

const carriles = Math.min(clases.length, Math.max(1, Number.parseInt(process.env.ME_PRUEBAS_CARRILES, 10)
  || Math.min(4, Math.floor(availableParallelism() / 2))));
const binarios = carpetaMysql();
const raiz = realpathSync.native(mkdtempSync(join(tmpdir(), 'me-pruebas-mysql-')));
const claves = { root: randomBytes(18).toString('hex'), pruebas: randomBytes(18).toString('hex') };
const activos = new Set();
let limpiando = false;

for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, async () => { await limpiar(); process.exit(130); });

let codigo = 1;
try {
  codigo = await principal();
} catch (error) {
  console.error(`\nNo se pudo completar: ${error.message}`);
} finally {
  await limpiar();
}
process.exit(codigo);

async function principal() {
  const inicio = Date.now();
  console.log(`${clases.length} clases, ${carriles} ${carriles === 1 ? 'instancia temporal' : 'instancias temporales'} en ${raiz}`);
  const semilla = await prepararSemilla();
  const pendientes = [...clases];
  const resultados = [];
  await Promise.all(Array.from({ length: carriles }, async (_, numero) => {
    const instancia = await levantar(join(raiz, `mysql-pruebas-${numero + 1}`), semilla.datos);
    while (pendientes.length && !limpiando) {
      const clase = pendientes.shift();
      await restaurar(instancia, semilla.volcado);
      const resultado = await correr(clase, instancia);
      resultados.push(resultado);
      console.log(`${resultado.paso ? 'PASS' : 'FAIL'}  ${clase.replace('.php', '').padEnd(44)} ${resultado.resumen}  (${resultado.segundos} s)`);
      if (!resultado.paso) console.log(resultado.salida);
    }
    await detener(instancia);
  }));

  const fallos = resultados.filter((resultado) => !resultado.paso);
  const suma = (campo) => resultados.reduce((total, resultado) => total + resultado[campo], 0);
  console.log(`\n${resultados.length} de ${clases.length} clases, ${suma('pruebas')} pruebas, ${suma('omitidas')} omitidas, ${fallos.length} clases con fallos, ${Math.round((Date.now() - inicio) / 1000)} s.`);
  if (fallos.length) console.log(`Con fallos: ${fallos.map((fallo) => fallo.clase).join(', ')}`);
  return fallos.length || resultados.length !== clases.length ? 1 : 0;
}

/** Migra y siembra una sola vez. Cada clase parte de este volcado. */
async function prepararSemilla() {
  const datos = join(raiz, 'semilla');
  mkdirSync(datos);
  await ejecutar(mysql('mysqld'), ['--no-defaults', '--initialize-insecure', `--datadir=${datos}`, '--innodb-redo-log-capacity=16M'], { etiqueta: 'crear la base temporal' });
  const cuentas = join(raiz, 'cuentas.sql');
  writeFileSync(cuentas, [
    `ALTER USER 'root'@'localhost' IDENTIFIED BY '${claves.root}';`,
    `CREATE DATABASE ${ESQUEMA} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`,
    `CREATE USER 'me_pruebas'@'localhost' IDENTIFIED BY '${claves.pruebas}';`,
    `GRANT ALL PRIVILEGES ON ${ESQUEMA}.* TO 'me_pruebas'@'localhost';`,
    '',
  ].join('\n'));
  const instancia = await levantar(datos, null, [`--init-file=${cuentas}`]);
  await ejecutar('php', ['artisan', 'config:clear'], { cwd: API, env: entorno(instancia), etiqueta: 'limpiar la configuración en caché' });
  await ejecutar('php', ['artisan', 'migrate', '--database=mysql_pruebas', '--env=testing', '--seed', '--force'],
    { cwd: API, env: entorno(instancia), etiqueta: 'migrar y sembrar' });
  const volcado = join(raiz, 'semilla.sql');
  await ejecutar(mysql('mysqldump'), ['--no-defaults', ...conexion(instancia), '--no-tablespaces', '--routines', `--result-file=${volcado}`, ESQUEMA],
    { env: { ...process.env, MYSQL_PWD: claves.root }, etiqueta: 'guardar la semilla' });
  await detener(instancia, true);
  return { datos, volcado };
}

async function levantar(datos, copiarDe, extra = []) {
  if (copiarDe) {
    cpSync(copiarDe, datos, { recursive: true });
    rmSync(join(datos, 'auto.cnf'), { force: true });
  }
  const puerto = await puertoLibre();
  const registro = openSync(`${datos}.log`, 'a');
  const proceso = spawn(mysql('mysqld'), ['--no-defaults', ...(EXE ? ['--no-monitor'] : []), `--datadir=${datos}`, `--port=${puerto}`,
    '--bind-address=127.0.0.1', '--mysqlx=0', '--skip-log-bin', '--innodb-flush-log-at-trx-commit=0', '--innodb-doublewrite=0',
    '--innodb-buffer-pool-size=128M', '--innodb-redo-log-capacity=16M', '--performance-schema=0', ...(EXE ? [] : [`--socket=${datos}.sock`]), ...extra],
  { stdio: ['ignore', registro, registro], windowsHide: true });
  closeSync(registro);
  activos.add(proceso);
  proceso.once('exit', () => activos.delete(proceso));
  const instancia = { proceso, puerto, datos };
  // Responder no basta: hay que comprobar que quien responde es la instancia propia.
  for (let intento = 0; intento < 240 && proceso.exitCode === null && !limpiando; intento++) {
    const ruta = await consultar(instancia, 'SELECT @@datadir').catch(() => '');
    if (ruta && resolve(ruta) === resolve(datos)) return instancia;
    if (ruta) throw new Error(`en el puerto ${puerto} respondió otra instancia; no se tocó.`);
    await new Promise((listo) => setTimeout(listo, 250));
  }
  throw new Error(`MySQL temporal no abrió.\n${readFileSync(`${datos}.log`, 'utf8').slice(-1500)}`);
}

async function restaurar(instancia, volcado) {
  await consultar(instancia, `DROP DATABASE IF EXISTS ${ESQUEMA}; CREATE DATABASE ${ESQUEMA} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
  const entrada = openSync(volcado, 'r');
  try {
    await ejecutar(mysql('mysql'), ['--no-defaults', ...conexion(instancia), ESQUEMA],
      { env: { ...process.env, MYSQL_PWD: claves.root }, entrada, etiqueta: 'restaurar la semilla' });
  } finally {
    closeSync(entrada);
  }
}

async function correr(clase, instancia) {
  const inicio = Date.now();
  const { estado, salida } = await proceso('php', ['vendor/bin/phpunit', '--configuration', 'phpunit.xml', '--colors=never', `tests/MySql/${clase}`],
    { cwd: API, env: entorno(instancia), limite: MINUTOS_POR_CLASE * 60_000 });
  const numero = (patron) => Number(salida.match(patron)?.[1] ?? 0);
  const pruebas = numero(/OK \((\d+) test/) || numero(/Tests: (\d+)/);
  const omitidas = numero(/Skipped: (\d+)/);
  return {
    clase, salida, pruebas, omitidas, paso: estado === 0 && pruebas > 0,
    resumen: `${pruebas} pruebas${omitidas ? `, ${omitidas} omitidas` : ''}`,
    segundos: Math.round((Date.now() - inicio) / 1000),
  };
}

/** Entorno de la prueba: nada heredado de otra base, y todo apuntando a la instancia temporal. */
function entorno({ puerto, datos }) {
  const limpio = Object.fromEntries(Object.entries(process.env).filter(([nombre]) => !/^(ME|DB|APP|MAIL|SESSION|CACHE|QUEUE|LOG)_/i.test(nombre)));
  return {
    ...limpio, ...SIN_ENV_LOCAL,
    APP_ENV: 'testing', APP_KEY: `base64:${randomBytes(32).toString('base64')}`, LOG_CHANNEL: 'null',
    DB_CONNECTION: 'mysql_pruebas', ME_MYSQL_TEST_PORT: String(puerto), ME_MYSQL_TEST_DATABASE: ESQUEMA,
    ME_MYSQL_TEST_USERNAME: 'me_pruebas', ME_MYSQL_TEST_PASSWORD: claves.pruebas, ME_REGISTRO_MYSQL_TEMPORAL: datos,
  };
}

function conexion({ puerto }) {
  return ['--host=127.0.0.1', `--port=${puerto}`, '--user=root', '--default-character-set=utf8mb4'];
}

async function consultar(instancia, sql) {
  const { salida } = await ejecutar(mysql('mysql'), ['--no-defaults', ...conexion(instancia), '--connect-timeout=2', '--batch', '--raw', '--skip-column-names', '-e', sql],
    { env: { ...process.env, MYSQL_PWD: claves.root }, etiqueta: 'consultar la base temporal' });
  return salida.trim();
}

async function detener(instancia, ordenado = false) {
  if (instancia.proceso.exitCode !== null) return;
  const cerrado = new Promise((listo) => instancia.proceso.once('exit', listo));
  // La semilla se cierra en orden porque se copia; los carriles se desechan.
  if (ordenado) await consultar(instancia, 'SHUTDOWN');
  else instancia.proceso.kill();
  await cerrado;
}

async function limpiar() {
  if (limpiando) return;
  limpiando = true;
  await Promise.all([...activos].map((activo) => new Promise((listo) => {
    if (activo.exitCode !== null) return listo();
    activo.once('exit', listo);
    activo.kill();
  })));
  try {
    rmSync(raiz, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    console.log('Bases temporales borradas.');
  } catch {
    console.error(`Quedó sin borrar la carpeta temporal ${raiz}`);
  }
}

async function ejecutar(programa, argumentos, opciones) {
  const resultado = await proceso(programa, argumentos, opciones);
  if (resultado.estado !== 0) throw new Error(`falló «${opciones.etiqueta}».\n${resultado.salida.slice(-1500)}`);
  return resultado;
}

function proceso(programa, argumentos, { cwd, env = process.env, entrada = 'ignore', limite } = {}) {
  return new Promise((listo, fallar) => {
    const hijo = spawn(programa, argumentos, { cwd, env, stdio: [entrada, 'pipe', 'pipe'], windowsHide: true, timeout: limite });
    let salida = '';
    activos.add(hijo);
    hijo.stdout.on('data', (parte) => { salida += parte; });
    hijo.stderr.on('data', (parte) => { salida += parte; });
    hijo.once('error', (error) => { activos.delete(hijo); fallar(new Error(`no se pudo abrir ${programa}: ${error.message}`)); });
    hijo.once('close', (estado) => { activos.delete(hijo); listo({ estado, salida }); });
  });
}

function puertoLibre() {
  return new Promise((listo, fallar) => {
    const servidor = createServer();
    servidor.once('error', fallar);
    servidor.listen(0, '127.0.0.1', () => {
      const { port } = servidor.address();
      servidor.close(() => (RESERVADOS.includes(port) ? puertoLibre().then(listo, fallar) : listo(port)));
    });
  });
}

function carpetaMysql() {
  const candidatas = [process.env.ME_MYSQL_BIN].filter(Boolean);
  const instalado = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'MySQL');
  if (!candidatas.length && EXE && existsSync(instalado)) {
    candidatas.push(...readdirSync(instalado).filter((nombre) => nombre.startsWith('MySQL Server')).sort().reverse().map((nombre) => join(instalado, nombre, 'bin')));
  }
  const encontrada = candidatas.find((carpeta) => existsSync(join(carpeta, `mysqld${EXE}`)));
  if (encontrada) return encontrada;
  if (!process.env.ME_MYSQL_BIN && spawnSync('mysqld', ['--version']).status === 0) return '';
  return terminar('No se encontró mysqld. Indique su carpeta en ME_MYSQL_BIN.');
}

function mysql(nombre) {
  return binarios ? join(binarios, `${nombre}${EXE}`) : nombre;
}

function terminar(mensaje) {
  console.error(mensaje);
  process.exit(1);
}
