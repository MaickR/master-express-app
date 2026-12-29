import assert from 'node:assert/strict';
import { test } from 'node:test';
import Papa from 'papaparse';
import { readSheet } from 'read-excel-file/node';
import XLSX from 'xlsx';
import { claveDePrograma, columnasConDuda, comoTabla, construir, formatoDe, parecidos, porPreguntar, problemaDeColumnas, proponer, textoDe, tipoDocumento, unir } from '../apps/web/src/features/institucion/listado-archivo.ts';

const leerCsv = bytes => comoTabla(Papa.parse(textoDe(bytes), { skipEmptyLines: false, delimitersToGuess: [';', ',', '\t', '|'] }).data);

test('un libro real con títulos arriba, columnas de más y número con formato se entiende', async () => {
  const hoja = XLSX.utils.aoa_to_sheet([
    ['COLEGIO SAN TELMO NORTE'], [], ['Listado de graduandos 2027'],
    ['N°', 'Primer Apellido', 'Segundo Apellido', 'Nombres', 'Tipo Doc.', 'Nro. Documento', 'Grado', 'Grupo', 'Celular acudiente', 'E-mail'],
    [1, 'Peña', 'Ñáñez', 'Ana María', 'T.I.', 1040000001, 11, 'A', '3001112233', 'ana@example.invalid'],
    [2, 'Ruiz', '', 'Luis', '', '1.040.000.002', 11, 'B'], [], ['Total', 2],
  ]);
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, 'Hoja1');
  const bytes = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' });
  assert.equal(formatoDe(bytes), 'xlsx');
  const tabla = comoTabla(await readSheet(bytes));
  const columnas = proponer(tabla);
  assert.deepEqual(columnas, ['', 'apellidos', 'apellidos', 'nombres', 'tipo_documento', 'numero_documento', 'programa', 'grupo', '', 'correo']);
  assert.equal(problemaDeColumnas(columnas, 'el grado'), '');
  assert.deepEqual(construir(tabla, columnas, 'TI'), [
    { posicion: 5, nombres: 'Ana María', apellidos: 'Peña Ñáñez', correo: 'ana@example.invalid', programa: '11 A', numero_documento: '1040000001', tipo_documento: 'TI' },
    { posicion: 6, nombres: 'Luis', apellidos: 'Ruiz', programa: '11 B', numero_documento: '1.040.000.002', tipo_documento: 'TI' },
  ]);
  assert.equal(formatoDe(XLSX.write(libro, { type: 'buffer', bookType: 'biff8' })), 'xls');
});

test('el CSV se lee con coma o punto y coma, en UTF-8 o Windows-1252', () => {
  const texto = 'Estudiante;Identificación;Programa\r\nJosé Peña;CC 1.002;Enfermería\r\n"Ñandú; Eva";;Derecho\r\n';
  const esperado = [
    { posicion: 2, nombre: 'José Peña', programa: 'Enfermería', numero_documento: '1.002', tipo_documento: 'CC' },
    { posicion: 3, nombre: 'Ñandú; Eva', programa: 'Derecho' },
  ];
  for (const bytes of [new TextEncoder().encode(texto), new TextEncoder().encode('\ufeff' + texto), Uint8Array.from(Buffer.from(texto, 'latin1'))]) {
    const tabla = leerCsv(bytes);
    assert.deepEqual(construir(tabla, proponer(tabla), 'TI'), esperado);
  }
  const conComa = leerCsv(new TextEncoder().encode('NOMBRE,DOCUMENTO,CARRERA\nAna Ruiz,1001,Derecho\n'));
  assert.deepEqual(proponer(conComa), ['nombre', 'numero_documento', 'programa']);
});

test('sin títulos o con títulos raros no se inventa: se propone por contenido y se pide lo que falta', () => {
  const tabla = comoTabla([['Ana Ruiz', 'TI', 1001234567], ['Luis Peña', 'CC', 1001234568]]);
  assert.deepEqual(tabla.encabezados, ['Columna A', 'Columna B', 'Columna C']);
  assert.deepEqual(proponer(tabla), ['', 'tipo_documento', 'numero_documento']);
  assert.match(problemaDeColumnas(proponer(tabla), 'el grado'), /nombre/);
  assert.match(problemaDeColumnas(['nombre'], 'el grado'), /el grado/);
  assert.match(problemaDeColumnas(['nombre', 'programa', 'correo', 'correo'], 'el grado'), /dos columnas/);
  assert.deepEqual(comoTabla([]), { encabezados: [], filas: [] });
});

test('los tipos de documento se reconocen y lo desconocido queda para corregir', () => {
  for (const [texto, tipo] of [['Tarjeta de Identidad', 'TI'], ['c.c.', 'CC'], ['Cédula de extranjería', 'CE'], ['Pasaporte', 'PA'], ['PPT', 'PT'], ['Registro civil', 'REGISTRO CIVIL']]) assert.equal(tipoDocumento(texto), tipo);
});

test('los programas parecidos se juntan con un solo nombre y los distintos no', () => {
  assert.equal(claveDePrograma('Ing. Sistemas'), claveDePrograma('INGENIERÍA DE SISTEMAS'));
  for (const nombre of ['11A', '11-A', '11° A', 'Grado 11 a', 'Once A']) assert.equal(claveDePrograma(nombre), '11a');
  assert.notEqual(claveDePrograma('11 A'), claveDePrograma('11 B'));
  const filas = ['Ing. Sistemas', 'INGENIERÍA DE SISTEMAS', 'INGENIERÍA DE SISTEMAS', 'Derecho'].map((programa, posicion) => ({ posicion, programa }));
  const [grupo, ...resto] = parecidos(filas);
  assert.equal(resto.length, 0);
  assert.equal(grupo.sugerido, 'INGENIERÍA DE SISTEMAS');
  assert.deepEqual(new Set(unir(filas, [grupo], {}).map(fila => fila.programa)), new Set(['INGENIERÍA DE SISTEMAS', 'Derecho']));
  assert.deepEqual(unir(filas, [grupo], { [grupo.clave]: '' }), filas);
  assert.equal(parecidos([{ posicion: 1, programa: '11A' }], ['11 A'])[0].sugerido, '11 A');
  assert.deepEqual(parecidos([{ posicion: 1, programa: '11 A' }], ['11 A', '11 B']), []);
  // El grado bien escrito gana aunque sea el menos usado; lo guardado en la ceremonia manda sobre todo.
  const grados = nombres => nombres.map((programa, posicion) => ({ posicion, programa }));
  for (const nombres of [['11-a', '11 A'], ['11 A', '11-a'], ['11-a', '11-a', '11A', '11 A']]) assert.equal(parecidos(grados(nombres))[0].sugerido, '11 A');
  assert.equal(parecidos(grados(['11 a', '11 A']), ['11 a'])[0].sugerido, '11 a');
  assert.equal(parecidos(grados(['11-a', '11-a', '11A']))[0].sugerido, '11-a');
});

test('solo se pregunta la columna que deja duda', () => {
  const dudas = (...hoja) => { const tabla = comoTabla(hoja); return columnasConDuda(tabla, proponer(tabla), 'el grado').map(columna => tabla.encabezados[columna]); };
  assert.deepEqual(dudas(['Nombre completo', 'Documento', 'Grado', 'Observaciones', 'Ruta'], ['Ana Ruiz', '1040000001', '11 A', 'Zurda', '7']), []);
  assert.deepEqual(dudas(['Nombre completo', 'Grado', 'Referencia'], ['Ana Ruiz', '11 A', '1040000001']), ['Referencia']);
  assert.deepEqual(dudas(['Nombre completo', 'Documento', 'Cédula', 'Grado'], ['Ana Ruiz', '1040000001', '1040000002', '11 A']), ['Cédula']);
  assert.deepEqual(dudas(['Nombre completo', 'Documento', 'Nivel'], ['Ana Ruiz', '1040000001', 'once A']), ['Nivel']);
});

test('el grado escrito distinto se une solo; un programa parecido se pregunta', () => {
  const grupos = parecidos(['11a', '11-A', 'Ing. Sistemas', 'Ingeniería de Sistemas'].map((programa, posicion) => ({ posicion, programa })));
  assert.deepEqual(porPreguntar(grupos).map(grupo => grupo.clave), ['ingenieria sistemas']);
});
