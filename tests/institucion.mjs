import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuantasCeremonias, diasQueFaltan, fechaLarga, hoyEnColombia, lasHoras } from '../apps/web/src/features/institucion/fechas.ts';

test('la fecha civil no cambia de día y una imposible no se inventa', () => {
  assert.equal(fechaLarga('2027-03-20'), 'Sábado 20 de marzo de 2027');
  assert.equal(fechaLarga('2027-02-30'), '');
  assert.equal(fechaLarga(null), '');
});

test('el día operativo es el de Colombia', () => {
  assert.equal(hoyEnColombia(new Date('2027-03-21T03:00:00Z')), '2027-03-20');
  assert.equal(diasQueFaltan('2027-03-20', '2027-02-24'), 24);
  assert.equal(diasQueFaltan('2027-03-20', '2027-03-20'), 0);
});

test('las horas se leen seguidas y las que faltan no se inventan', () => {
  assert.equal(lasHoras(['09:00', '14:00:00']), '9:00 a. m. y 2:00 p. m.');
  assert.equal(lasHoras([null, '25:00']), '');
  assert.equal(cuantasCeremonias(2), 'Dos ceremonias');
});
