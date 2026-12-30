import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { claveValida, correoValido, DOMINIOS_FICTICIOS, guardado, guardar, guardarAdicionales, leerAdicionales, variables, variablesGuardadas } from '../scripts/correo-de-pruebas.mjs';

const CLAVE = 're_ClaveFicticiaDePrueba_000';
const PUERTO = 18026;
let buzon;

before(async () => {
  buzon = spawn(process.execPath, [fileURLToPath(new URL('./correo-registro-local.mjs', import.meta.url))],
    { env: { ...process.env, ME_QA_SMTP_PUERTO: '12526', ME_QA_CORREO_PUERTO: String(PUERTO) }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((listo, fallar) => { buzon.stdout.once('data', listo); buzon.once('exit', fallar); });
});
after(() => buzon.kill());

const abrir = (path, headers) => new Promise((listo, fallar) => {
  request({ host: '127.0.0.1', port: PUERTO, path, headers }, respuesta => { respuesta.resume(); listo(respuesta.statusCode); }).once('error', fallar).end();
});
const clic = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };

test('el buzón se abre con un clic desde otra página y no entrega sus mensajes a otro sitio', async () => {
  assert.equal(await abrir('/', clic), 200);
  assert.equal(await abrir('/', { ...clic, 'sec-fetch-dest': 'iframe' }), 403);
  assert.equal(await abrir('/', { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }), 403);
  assert.equal(await abrir('/mensajes', { ...clic, accept: 'application/json' }), 403);
  assert.equal(await abrir('/mensajes', { origin: 'https://otro.example', accept: 'application/json' }), 403);
  assert.equal(await abrir('/', { host: 'otro.example' }), 403);
  assert.equal(await abrir('/mensajes', { accept: 'application/json' }), 200);
});

test('un enlace partido justo antes de un punto llega completo', async () => {
  const lineas = ['EHLO local', 'MAIL FROM:<no-reply@example.invalid>', 'RCPT TO:<punto@example.invalid>', 'DATA', 'Subject: Prueba\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nhttp://127.0.0=\r\n..1:5173/activar-institucion#token=3Dabc\r\n\r\n--fin\r\n.', 'QUIT'];
  await new Promise((listo, fallar) => {
    const cliente = connect(12526, '127.0.0.1');
    cliente.on('data', () => { const linea = lineas.shift(); if (linea) cliente.write(linea + '\r\n'); }).once('close', listo).once('error', fallar);
  });
  const mensajes = await (await fetch(`http://127.0.0.1:${PUERTO}/mensajes`, { headers: { accept: 'application/json' } })).json();
  assert.equal(mensajes.find(({ destinatario }) => destinatario === 'punto@example.invalid')?.activacion, 'http://127.0.0.1:5173/activar-institucion#token=abc');
});

test('el buzón recibe los tres dominios ficticios, los mismos de la API, y rechaza uno parecido', async () => {
  const regla = readFileSync(new URL('../apps/api/app/Actions/Autenticacion/CorreoFicticio.php', import.meta.url), 'utf8');
  assert.deepEqual(regla.match(/DOMINIOS = \[(.*)\];/)[1].match(/[a-z.]+/g), DOMINIOS_FICTICIOS);
  const responder = correo => new Promise((listo, fallar) => {
    const cliente = connect(12526, '127.0.0.1');
    let recibido = 0;
    cliente.on('data', parte => {
      if (recibido++ === 0) cliente.write(`RCPT TO:<${correo}>\r\n`);
      else { listo(parte.toString().slice(0, 3)); cliente.destroy(); }
    }).once('error', fallar);
  });
  for (const dominio of DOMINIOS_FICTICIOS) {
    assert.equal(await responder('ana.perez@' + dominio), '250', dominio);
    assert.ok(!correoValido('ana.perez@' + dominio), 'no se puede registrar como correo real');
  }
  for (const correo of ['ana@equipo.masterexpress.com.co.otro.com', 'ana@otro-equipo.masterexpress.com.co', 'ana@masterexpress.com.co']) {
    assert.equal(await responder(correo), '550', correo);
  }
});

test('solo el correo de pruebas y sus cinco alias reciben correo real', () => {
  const valores = variables({ correo: 'Persona@bandeja.co', clave: CLAVE });
  assert.deepEqual(valores.ME_CORREO_DESTINATARIOS.split(','), ['persona@bandeja.co', 'persona+admin@bandeja.co', 'persona+institucion@bandeja.co',
    'persona+rechazo@bandeja.co', 'persona+graduando@bandeja.co', 'persona+colaborador@bandeja.co']);
  assert.equal(valores.ME_CORREO_AVISOS_ADMIN, 'persona+admin@bandeja.co');
  assert.ok(correoValido('persona@bandeja.co') && claveValida(CLAVE));
  for (const malo of ['persona+otro@bandeja.co', 'persona@example.invalid', 'persona@bandeja.co,otra@bandeja.co', 'persona', '']) assert.ok(!correoValido(malo), malo);
  for (const mala of ['', 're_corta', `${CLAVE}\nOTRA=1`]) assert.ok(!claveValida(mala));
});

test('se agregan hasta cinco correos más y nada fuera de la lista', () => {
  const { correos } = leerAdicionales('Ernesto@Buzon.co, ernesto+institucion@buzon.co; persona@bandeja.co persona+admin@bandeja.co', 'persona@bandeja.co');
  assert.deepEqual(correos, ['ernesto@buzon.co', 'ernesto+institucion@buzon.co']);
  const permitidos = variables({ correo: 'persona@bandeja.co', clave: CLAVE, adicionales: correos }).ME_CORREO_DESTINATARIOS.split(',');
  assert.deepEqual(permitidos.slice(6), correos);
  assert.match(leerAdicionales('a@b.co,c@b.co,d@b.co,e@b.co,f@b.co,g@b.co', 'persona@bandeja.co').error, /caben 5/);
  for (const malo of ['persona@example.invalid', 'sin-arroba', '+solo@b.co']) assert.ok(leerAdicionales(malo, 'persona@bandeja.co').error, malo);
  assert.equal(variables({ correo: 'persona@bandeja.co', clave: CLAVE, adicionales: ['malo\nOTRA=1', 'x@example.invalid'] }).ME_CORREO_DESTINATARIOS.split(',').length, 6);
});

test('la clave queda cifrada por Windows y se puede quitar', { skip: process.platform !== 'win32' }, async () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'me-correo-'));
  const archivo = join(carpeta, 'correo.json');
  try {
    assert.equal(guardado(archivo), undefined);
    await guardar({ correo: 'persona@bandeja.co', clave: CLAVE }, archivo);
    assert.ok(!readFileSync(archivo, 'utf8').includes(CLAVE));
    assert.equal((await variablesGuardadas(archivo)).RESEND_API_KEY, CLAVE);
    const cifrada = guardado(archivo).clave;
    guardarAdicionales(['ernesto@buzon.co'], archivo);
    assert.equal(guardado(archivo).clave, cifrada);
    await guardar({ correo: 'persona@bandeja.co', clave: CLAVE }, archivo);
    assert.match((await variablesGuardadas(archivo)).ME_CORREO_DESTINATARIOS, /,ernesto@buzon\.co$/);
    guardarAdicionales([], archivo);
    assert.equal(guardado(archivo).adicionales, undefined);
    await guardar(undefined, archivo);
    assert.deepEqual(guardado(archivo), {});
    assert.equal(await variablesGuardadas(archivo), undefined);
  } finally {
    rmSync(carpeta, { recursive: true, force: true });
  }
});
