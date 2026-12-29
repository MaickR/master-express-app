import assert from 'node:assert/strict';
import { test } from 'node:test';
import { enOtraCeremonia, fueraDelGrupo } from '../apps/web/src/features/institucion/en-otra-ceremonia.ts';
import { serviciosDistintos } from '../apps/web/src/features/institucion/servicios-distintos.ts';
import { cuantasCeremonias, diasQueFaltan, fechaLarga, hoyEnColombia, lasHoras } from '../apps/web/src/features/institucion/fechas.ts';

test('la fecha civil no cambia de día y una imposible no se inventa', () => {
  assert.equal(fechaLarga('2027-03-20'), '20 de marzo de 2027');
  assert.equal(fechaLarga('2027-02-30'), '');
  assert.equal(fechaLarga(null), '');
});

test('el día operativo es el de Colombia', () => {
  assert.equal(hoyEnColombia(new Date('2027-03-21T03:00:00Z')), '2027-03-20');
  assert.equal(diasQueFaltan('2027-03-20', '2027-02-24'), 24);
  assert.equal(diasQueFaltan('2027-03-20', '2027-03-20'), 0);
});

test('se decide por todas solo lo que se puede mover, y se explica lo que queda fuera', () => {
  const fila = (posicion, en_otra, opciones = ['dos']) => ({ fila: { posicion }, resultado: { en_otra, opciones } });
  const grupo = enOtraCeremonia([fila(1, 'mover', ['mover', 'dos']), fila(2, 'comprometida'), fila(3, 'nombre'), fila(4, 'mover', ['mover', 'dos']), fila(5, null, ['otra']), fila(6, 'comprometida'), fila(7, 'sede'), fila(8, 'mover', [])]);
  assert.deepEqual(grupo, { total: 6, juntas: [1, 4], comprometidas: 2, porNombre: 1, otras: 1 });
  const textos = fueraDelGrupo(grupo);
  assert.match(textos[0], /^2 personas quedan fuera porque ya tienen venta, prendas o cuenta\./);
  assert.match(textos[1], /^Una persona queda fuera porque solo coincide el nombre/);
  assert.equal(textos.length, 3);
  assert.deepEqual(fueraDelGrupo({ comprometidas: 0, porNombre: 0, otras: 0 }), []);
});

test('una ceremonia necesita algo distinto solo si no pide lo mismo del día', () => {
  const dia = { servicios: ['togas', 'otro'], servicio_otro: 'Sonido' };
  assert.equal(serviciosDistintos({ servicios: ['otro', 'togas'], servicio_otro: ' sonido ' }, dia), false);
  assert.equal(serviciosDistintos({ servicios: null }, dia), false);
  assert.equal(serviciosDistintos({ servicios: [] }, { servicios: null }), false);
  assert.equal(serviciosDistintos({ servicios: ['togas', 'otro'], servicio_otro: 'Pantalla' }, dia), true);
  assert.equal(serviciosDistintos({ servicios: [] }, dia), true);
});

test('las horas se leen seguidas y las que faltan no se inventan', () => {
  assert.equal(lasHoras(['09:00', '14:00:00']), '9:00 a. m. y 2:00 p. m.');
  assert.equal(lasHoras([null, '25:00']), '');
  assert.equal(cuantasCeremonias(2), 'Dos ceremonias');
});
