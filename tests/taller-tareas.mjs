// Tareas, nombres y direcciones de las pantallas de Taller: node --test tests/taller-tareas.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comoVa, contar, contarPrenda, enPlural, pantallaDe, porPrenda, queSigue, tareasDe, textoAviso } from '../apps/web/src/features/taller/tareas-taller.js';

let renglon = 0;
const prenda = (nombre, extra = {}) => ({ renglon_id: ++renglon, revision: 1, articulo_id: renglon, familia: nombre, nombre, talla: null, hace: false, vuelve: true, pedidas: 0, listas: 0, faltan: 0, salieron: 0,
  entregables: 0, por_volver: 0, volvieron: 0, danadas: 0, perdidas: 0, contada: true, libres_en_bodega: 0, por_dia: null, ...extra });
const estola = extra => prenda('Estola azul', { hace: true, vuelve: false, ...extra });
const ceremonia = (prendas, extra = {}) => ({ ceremonia_id: ++renglon, situacion: 'proxima', urgencia: 'pronto', aviso: null, prendas, ...extra });

test('el plural dice la prenda y su color', () => {
  for (const [nombre, plural] of [['Estola azul', 'estolas azules'], ['Toga negra', 'togas negras'], ['Toga vino tinto', 'togas vino tinto'], ['Birrete', 'birretes'], ['Estola gris', 'estolas grises'],
    ['Estola azul rey', 'estolas azul rey'], ['Cordón dorado', 'cordones dorados'], ['Estola UNAL', 'estolas UNAL'], ['Estola de honor', 'estolas de honor']]) assert.equal(enPlural(nombre), plural);
  assert.equal(contar(1, 'Estola azul'), '1 estola azul');
  assert.equal(contarPrenda(5, { nombre: 'Toga negra', talla: 'Talla M' }), '5 togas negras, talla M');
});

test('cada tarea sale en su lista, con su cifra y una sola acción', () => {
  const tareas = tareasDe([ceremonia([
    estola({ pedidas: 9, listas: 4, faltan: 5, entregables: 4 }),
    prenda('Toga negra', { talla: 'Talla S', pedidas: 2, listas: 2, entregables: 2 }), prenda('Toga negra', { talla: 'Talla M', pedidas: 3, listas: 3, entregables: 3 }),
    prenda('Birrete', { pedidas: 5, listas: 1, faltan: 4, entregables: 1 }),
  ])]);
  assert.deepEqual(tareas.hacer.map(una => [una.titulo, una.detalle]), [['Hacer 5 estolas azules', 'Ya hay 4 de 9 terminadas.']]);
  // Las estolas y los birretes incompletos no se anuncian como listos.
  assert.deepEqual(tareas.entregar.map(una => [una.titulo, una.detalle]), [['Entregar 5 togas negras', 'Ya se pueden entregar. Lo demás todavía no está listo.']]);
  assert.deepEqual(tareas.revisar.map(una => [una.titulo, una.boton]), [['Faltan 4 birretes', 'Resolver']]);
  assert.deepEqual(tareas.recibir, []);
});

test('lo prestado se recibe aunque la ceremonia se haya cancelado, y antes de la ceremonia no corre prisa', () => {
  const fuera = { pedidas: 14, listas: 14, salieron: 14, por_volver: 11, volvieron: 2, danadas: 1 };
  for (const [situacion, urgencia] of [['pasada', 'atrasado'], ['cancelada', 'atrasado'], ['proxima', 'con_tiempo']]) {
    const tareas = tareasDe([ceremonia([prenda('Toga negra', fuera)], { situacion, urgencia: 'atrasado' })]);
    assert.deepEqual(tareas.recibir.map(una => [una.titulo, una.detalle, una.urgencia]), [['Recibir 11 togas negras', 'Se prestaron 14 y ya volvieron 3.', urgencia]]);
    assert.deepEqual([tareas.hacer, tareas.entregar, tareas.revisar], [[], [], []]);
  }
});

test('una ceremonia cancelada no se hace ni se entrega, y avisa', () => {
  const aviso = { tipo: 'cambio', cambios: ['cancelada'], antes: { cancelada: false }, visto: 'x' };
  const tareas = tareasDe([ceremonia([estola({ pedidas: 4, listas: 1, faltan: 0 })], { situacion: 'cancelada', aviso })]);
  assert.deepEqual([tareas.hacer, tareas.entregar, tareas.recibir], [[], [], []]);
  assert.deepEqual(tareas.revisar.map(una => [una.titulo, una.boton]), [['Se canceló la ceremonia', 'Ver pedido']]);
  assert.equal(textoAviso({ tipo: 'cambio', cambios: ['prendas', 'hora'], antes: {} }).detalle, 'Cambió qué prendas lleva y la hora.');
  assert.equal(textoAviso({ tipo: 'cambio', cambios: ['cancelada'], antes: { cancelada: true } }).titulo, 'La ceremonia vuelve a hacerse');
});

test('lo más urgente sale primero y, con la misma urgencia, la fecha más cercana', () => {
  const con = (urgencia, id) => ceremonia([estola({ pedidas: 1, faltan: 1 })], { urgencia, ceremonia_id: id });
  assert.deepEqual(tareasDe([con('con_tiempo', 1), con('pronto', 2), con('urgente', 3), con('pronto', 4)]).hacer.map(una => una.ceremonia.ceremonia_id), [3, 2, 4, 1]);
});

test('cada prenda dice cómo va y qué sigue', () => {
  const mirar = (extra, situacion = 'proxima') => { const [una] = porPrenda(ceremonia([prenda('Toga negra', extra)])); return [comoVa(una, situacion).texto, queSigue(una, situacion)]; };
  assert.deepEqual(mirar({ pedidas: 9, listas: 4, faltan: 5 }), ['Faltan 5 de 9', 'falta']);
  assert.deepEqual(mirar({ pedidas: 9, listas: 9, entregables: 9 }), ['9 listas', 'entregar']);
  assert.deepEqual(mirar({ pedidas: 9, listas: 9 }), ['9 listas', 'esperar']);
  assert.deepEqual(mirar({ pedidas: 9, listas: 9, salieron: 9, por_volver: 2 }, 'pasada'), ['Faltan 2 por volver', 'recibir']);
  assert.deepEqual(mirar({ pedidas: 9, listas: 9, salieron: 9, volvieron: 7, danadas: 1, perdidas: 1 }, 'pasada'), ['Ya volvieron, 1 dañada, 1 perdida', 'terminado']);
  assert.deepEqual(mirar({ pedidas: 9, listas: 4 }, 'pasada'), ['No se entregaron', 'terminado']);
});

test('las direcciones guardadas de antes siguen abriendo', () => {
  const abrir = direccion => { const datos = new URLSearchParams(direccion); return pantallaDe(clave => datos.get(clave) ?? ''); };
  for (const [direccion, pantalla] of [
    ['', { seccion: '', vista: '' }], ['seccion=panel', { seccion: '', vista: '' }], ['cifra=listas', { seccion: '', vista: '' }],
    ['seccion=ceremonias&ceremonia=7&parte=prendas&abrir=3', { seccion: 'ceremonias', vista: '', ceremonia: '7' }], ['seccion=ceremonias&programacion=historica', { seccion: 'ceremonias', vista: 'pasadas' }],
    ['seccion=produccion&trabajo=12&desde=hoy', { seccion: 'produccion', vista: '', trabajo: '12' }], ['seccion=produccion&vista=listas', { seccion: 'produccion', vista: 'terminadas' }],
    ['seccion=produccion&vista=articulos', { seccion: 'bodega', vista: 'lista' }], ['seccion=inventario', { seccion: 'bodega', vista: '' }], ['seccion=inventario&articulo=4&ubicacion=1', { seccion: 'bodega', vista: '' }],
    ['seccion=inventario&vista=historial', { seccion: 'bodega', vista: 'movimientos', movimiento: '' }], ['seccion=inventario&vista=movimientos&movimiento=9', { seccion: 'bodega', vista: 'movimientos', movimiento: '9' }],
    ['seccion=inventario&vista=prendas', { seccion: 'bodega', vista: 'lista' }], ['seccion=inventario&vista=ubicaciones', { seccion: 'bodega', vista: '' }], ['seccion=inventario&recibir=5', { seccion: 'entregas', vista: 'por-recibir' }],
    ['seccion=ceremonias&ceremonia=7x', { seccion: 'ceremonias', vista: '' }], ['seccion=otra', { seccion: '', vista: '' }],
  ]) assert.deepEqual(abrir(direccion), pantalla, direccion);
});
