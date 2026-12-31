// Cuentas de una venta a varias personas. No usa navegador ni servidor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mitadDe, numerosRepetidos, pagoDe, paquetesDe, recibosDe, sumar, totalDe, yaLoTiene } from '../apps/web/src/features/ventas/venta-grupal.ts';

const paquetes = [{ id: 1, nombre: 'Básico', precio: 120001, revision: 1 }, { id: 2, nombre: 'Completo', precio: 240000, revision: 3 }];

test('la mitad se redondea hacia arriba y lo escrito debe caber entre la mitad y el total', () => {
  assert.equal(totalDe(paquetes), '360001');
  assert.equal(mitadDe('120001'), '60001');
  assert.deepEqual(['nada', 'mitad', 'todo'].map(forma => pagoDe('120001', forma)), ['0', '60001', '120001']);
  assert.deepEqual(['', '0', '60000', '60001', '120001', '120002', '1e5', '-5'].map(valor => pagoDe('120001', 'otro', valor)), ['0', '0', null, '60001', '120001', null, null, null]);
});

test('lo que ya compró no se vende otra vez, salvo una copia autorizada', () => {
  const persona = comprado => ({ id: 7, nombre: 'Ana', paquetes_comprados: [{ paquete_id: '1', ...comprado }] });
  assert.ok(yaLoTiene(persona({ estado: 'vendido' }), { id: 1 }));
  assert.ok(yaLoTiene(persona({ estado: 'pago_avisado' }), { id: 1 }));
  assert.equal(yaLoTiene(persona({ estado: 'vendido', copia_autorizada: true }), { id: 1 }), null);
  assert.equal(yaLoTiene(persona({ estado: 'pedido' }), { id: 1 }), null);
  assert.deepEqual(paquetesDe(persona({ estado: 'vendido' }), ['1', '2'], paquetes).map(paquete => paquete.id), [2]);
});

test('un recibo para todos se reparte y la suma da lo que dice el papel', () => {
  const pagos = [{ persona: 'a', importe: '60000', numero: ' 100 ', medio: 'Nequi' }, { persona: 'b', importe: '0', numero: '', medio: '' }, { persona: 'c', importe: '120000', numero: '', medio: '' }];
  const juntos = recibosDe(pagos, ' A ', true);
  assert.deepEqual([...juntos.keys()], ['a', 'c']);
  assert.deepEqual(juntos.get('c'), { serie: 'A', referencia_fisica: '100', medio: 'Nequi', importe_cop: '120000', parte: 2, partes: 2 });
  assert.equal(sumar([...juntos.values()].map(recibo => recibo.importe_cop)), 180000n);
  const aparte = recibosDe([pagos[0], { ...pagos[2], numero: '101', medio: 'Efectivo' }], 'A', false);
  assert.deepEqual([aparte.get('c').referencia_fisica, aparte.get('c').medio], ['101', 'Efectivo']);
  assert.ok([...numerosRepetidos(['100', ' 100', '101'])].length >= 1);
});
