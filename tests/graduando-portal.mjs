import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { TEXTO_AUTORIZACION, VERSION_AUTORIZACION } from '../apps/web/src/features/acceso/autorizacion-datos.ts';
import { archivoDeCalendario, comoLlegar } from '../apps/web/src/features/graduandos/calendario.ts';

const ceremonia = { id: 7, nombre: 'Promoción 2027', institucion: 'Colegio Los Robles', sede: null, ciudad: 'Barranquilla', fecha: '2027-03-20', hora: '09:00', lugar: 'Auditorio; Central' };

test('la autorización de la web es la misma que comprueba Laravel', async () => {
  const servidor = await readFile(new URL('../apps/api/app/Servicios/AutorizacionDeDatos.php', import.meta.url), 'utf8');
  assert.ok(servidor.includes(`VERSION = '${VERSION_AUTORIZACION}'`));
  assert.ok(servidor.includes(`'${VERSION_AUTORIZACION}' => '${TEXTO_AUTORIZACION}'`));
});

test('el calendario guarda la hora de Colombia y protege los signos', () => {
  const archivo = archivoDeCalendario(ceremonia, new Date('2027-01-01T00:00:00Z'));
  assert.match(archivo, /^BEGIN:VCALENDAR\r\n/);
  assert.match(archivo, /\r\nDTSTART:20270320T140000Z\r\n/);
  assert.match(archivo, /LOCATION:Auditorio\\; Central\\, Barranquilla/);
  assert.ok(archivo.split('\r\n').every(linea => Buffer.byteLength(linea) <= 75));
});

test('sin hora ocupa el día y no inventa una', () => {
  const archivo = archivoDeCalendario({ ...ceremonia, hora: null, lugar: null, ciudad: null, nombre: 'Ñ'.repeat(90) });
  assert.match(archivo, /DTSTART;VALUE=DATE:20270320/);
  assert.doesNotMatch(archivo, /LOCATION/);
  assert.ok(archivo.split('\r\n').every(linea => Buffer.byteLength(linea) <= 75));
});

test('cómo llegar abre el mapa con el lugar y la ciudad', () => {
  assert.equal(new URL(comoLlegar(ceremonia)).searchParams.get('query'), 'Auditorio; Central, Barranquilla, Colombia');
});
