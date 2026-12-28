import assert from 'node:assert/strict';
import test from 'node:test';
import { avisoNit, digitoNit, leerNit, mostrarNit } from '../apps/web/src/features/institucion/nit.ts';
import { documentoValido, escribirDocumento, tiposDocumentoIdentidad } from '../apps/web/src/shared/utils/documento-identidad.ts';

test('cualquier forma de escribir el NIT llega al mismo número', () => {
  for (const forma of ['900.123.456-8', '900123456-8', '9001234568', '900123456', ' 900 123 456 ', '900123456-']) {
    assert.equal(leerNit(forma).numero, '900123456', forma);
  }
  assert.equal(mostrarNit('900123456'), '900.123.456-8');
  assert.equal(digitoNit('900123456'), 8);
});

test('avisa el dígito que no corresponde, las letras y los números de más', () => {
  assert.equal(leerNit('900123456-7').error, 'El último número no corresponde. Debería ser 8.');
  assert.equal(leerNit('9001234567').error, 'El último número no corresponde. Debería ser 8.');
  assert.equal(leerNit('90012345A').error, 'El NIT solo lleva números.');
  assert.match(leerNit('900123456-88').error, /números de más/);
  assert.match(leerNit('90012345678').error, /números de más/);
  assert.match(leerNit('9001').error, /Le faltan números/);
});

test('mientras se escribe no acusa un error por un número incompleto', () => {
  assert.equal(avisoNit('').tono, 'normal');
  assert.equal(avisoNit('9001').tono, 'normal');
  assert.deepEqual(avisoNit('900.123.456-8'), { tono: 'correcto', texto: 'Se guarda como 900.123.456-8' });
  assert.equal(avisoNit('900123456-7').tono, 'error');
});

test('admite cinco documentos y solo el pasaporte lleva letras', () => {
  assert.deepEqual(tiposDocumentoIdentidad.map(tipo => tipo.codigo), ['CC', 'TI', 'CE', 'PA', 'PT']);
  assert.equal(documentoValido('PA', escribirDocumento('PA', 'ab 12345')), true);
  assert.equal(documentoValido('CC', 'AB12345'), false);
  assert.equal(escribirDocumento('TI', '001.234'), '001234');
});
