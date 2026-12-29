/** Lee un listado tal como lo tenga la institución. Aquí no se decide si una fila sirve: eso lo dice Laravel. */

export const LIMITE_BYTES = 2 * 1024 * 1024;
export const LIMITE_FILAS = 2000;

export const campos = ['nombres', 'apellidos', 'nombre', 'tipo_documento', 'numero_documento', 'programa', 'grupo', 'correo', 'telefono'] as const;
export type CampoListado = (typeof campos)[number] | '';
export type FilaArchivo = { posicion: number; celdas: string[] };
export type FilaListado = {
  posicion: number; nombres?: string; apellidos?: string; nombre?: string; tipo_documento?: string; numero_documento?: string;
  programa?: string; correo?: string; telefono?: string; decision?: 'corregir' | 'otra' | 'mover' | 'dos';
};
export type Tabla = { encabezados: string[]; filas: FilaArchivo[] };
export type Similares = { clave: string; nombres: { nombre: string; filas: number }[]; sugerido: string };

/** Varias columnas pueden formar un mismo dato: primer y segundo apellido, o grado y grupo. */
const unibles: readonly CampoListado[] = ['nombres', 'apellidos', 'nombre', 'programa'];

export const plegar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export type Formato = 'xls' | 'xlsx' | 'texto';
/** Se mira el contenido, no la extensión: un .xls renombrado sigue siendo .xls. */
export function formatoDe(bytes: Uint8Array): Formato {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'xls';
  return bytes[0] === 0x50 && bytes[1] === 0x4b ? 'xlsx' : 'texto';
}

/** UTF-8 si lo es de verdad; si no, el formato con el que Excel guarda los CSV en español. */
export function textoDe(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function celda(valor: unknown): string {
  if (valor === null || valor === undefined || typeof valor === 'boolean') return '';
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? '' : valor.toISOString().slice(0, 10);
  if (typeof valor === 'number') return Number.isInteger(valor) ? valor.toLocaleString('fullwide', { useGrouping: false }) : String(valor);
  // eslint-disable-next-line no-control-regex
  return String(valor).replace(/[\s\u0000-\u001f\u00a0\u200b\ufeff]+/g, ' ').trim();
}

const reglas: [CampoListado, RegExp][] = [
  // * Lo que se parece a un dato del graduando pero es de otra persona o de otra cosa.
  ['', /\b(acudiente|padre|madre|responsable|contacto|emergencia|docente|director|institucion|colegio|universidad|sede|jornada|fecha|edad|genero|sexo|direccion|observaci\w*|talla|codigo|expedi\w*)\b/],
  ['correo', /\b(correo|e ?mail|mail)\b/],
  ['telefono', /\b(celular|telefono|movil|whatsapp|tel|cel)\b/],
  ['tipo_documento', /^(tipo|t doc|td|clase)\b.*|\btipo\b.*\b(doc\w*|id\w*)\b/],
  ['numero_documento', /\b(documento|doc|identificacion|identidad|cedula|tarjeta|ti|cc|dni|nuip)\b|^(numero|num|id|n id)$/],
  ['apellidos', /\bapellidos?\b(?!.*\bnombres?\b)(?<!\bnombres?\b.*)/],
  ['nombre', /\bnombres?\b.*\b(completos?|apellidos?)\b|\bapellidos?\b.*\bnombres?\b|^(estudiantes?|graduandos?|alumnos?|graduados?|nombre (del )?(estudiante|graduando|alumno))$/],
  ['nombres', /\bnombres?\b/],
  ['grupo', /^(grupo|seccion|paralelo|letra)$/],
  ['programa', /\b(programa|carrera|grado|curso|grupo|facultad|salon|titulo)\b/],
];

function campoDe(encabezado: string): CampoListado | null {
  const texto = plegar(encabezado);
  if (!texto || texto.length > 60) return null;
  return reglas.find(([, regla]) => regla.test(texto))?.[0] ?? null;
}

const tipos: [string, RegExp][] = [
  ['TI', /^(ti|t i|tarjeta( de)? identidad|tarjeta)$/], ['CC', /^(cc|c c|cedula( de)?( ciudadania)?)$/], ['CE', /^(ce|c e|cedula( de)? extranjeria)$/],
  ['PA', /^(pa|pas|pasaporte)$/], ['PT', /^(pt|ppt|p p t|pep|permiso.*proteccion temporal|proteccion temporal)$/],
];
/** «Tarjeta de identidad», «T.I.» y «ti» son lo mismo. Lo que no se reconoce se deja para corregirlo. */
export function tipoDocumento(texto: string): string {
  const limpio = plegar(texto);
  return tipos.find(([, regla]) => regla.test(limpio))?.[0] ?? texto.trim().toUpperCase().slice(0, 20);
}
const esTipo = (texto: string) => tipos.some(([, regla]) => regla.test(plegar(texto)));

const letra = (indice: number): string => indice < 26 ? String.fromCharCode(65 + indice) : letra(Math.floor(indice / 26) - 1) + letra(indice % 26);

/** Encuentra los títulos aunque haya un logo, el nombre del colegio o filas vacías arriba. */
export function comoTabla(hoja: readonly (readonly unknown[])[]): Tabla {
  const filas = hoja.map((celdas, indice) => ({ posicion: indice + 1, celdas: Array.from(celdas, celda) })).filter(fila => fila.celdas.some(Boolean));
  let mejor = -1;
  let puntos = 0;
  const variasColumnas = filas.some(fila => fila.celdas.filter(Boolean).length > 1);
  filas.slice(0, 30).forEach((fila, indice) => {
    // * Un título de una sola celda no son columnas, y una fila con un documento ya es una persona.
    if ((variasColumnas && fila.celdas.filter(Boolean).length < 2) || fila.celdas.some(texto => texto.replace(/\D/g, '').length > 4)) return;
    const reconocidos = new Set(fila.celdas.map(campoDe).filter(Boolean)).size;
    if (reconocidos > puntos) { mejor = indice; puntos = reconocidos; }
  });
  const datos = filas.slice(mejor + 1);
  const ancho = Math.max(0, ...datos.map(fila => fila.celdas.length), mejor < 0 ? 0 : filas[mejor].celdas.length);
  const titulos = mejor < 0 ? [] : filas[mejor].celdas;
  const usadas = Array.from({ length: ancho }, (_, columna) => columna).filter(columna => titulos[columna] || datos.some(fila => fila.celdas[columna]));
  return {
    encabezados: usadas.map(columna => titulos[columna] || 'Columna ' + letra(columna)),
    // * Las filas de total o de firma no son personas.
    filas: datos.map(fila => ({ posicion: fila.posicion, celdas: usadas.map(columna => fila.celdas[columna] ?? '') }))
      .filter(fila => !(/^(total|totales|firma)\b/.test(plegar(fila.celdas.find(Boolean) ?? '')) && fila.celdas.filter(Boolean).length <= 2)),
  };
}

/** Propone qué es cada columna por su título y, si no alcanza, por lo que trae. */
export function proponer({ encabezados, filas }: Tabla): CampoListado[] {
  const muestra = (columna: number) => filas.slice(0, 200).map(fila => fila.celdas[columna]).filter(Boolean);
  const casi = (valores: string[], prueba: (valor: string) => boolean) => valores.length > 0 && valores.filter(prueba).length >= valores.length * 0.7;
  const propuesta = encabezados.map((encabezado, columna): CampoListado => {
    const campo = campoDe(encabezado);
    const valores = muestra(columna);
    if ((campo === 'numero_documento' || campo === null) && casi(valores, esTipo)) return 'tipo_documento';
    if (campo !== null) return campo;
    if (casi(valores, valor => /^\S+@\S+\.\S+$/.test(valor))) return 'correo';
    return casi(valores, valor => /^[\d.\s-]{6,}$/.test(valor) && valor.replace(/\D/g, '').length >= 6) ? 'numero_documento' : '';
  });
  // * «Nombre» a secas es el nombre completo cuando no hay columna de apellidos.
  const conApellidos = propuesta.includes('apellidos');
  const conPrograma = propuesta.includes('programa');
  const vistos = new Set<CampoListado>();
  return propuesta.map(campo => {
    const final = campo === 'nombres' && !conApellidos ? 'nombre' : campo === 'grupo' && !conPrograma ? 'programa' : campo;
    if (final === '' || unibles.includes(final)) return final;
    if (vistos.has(final)) return '';
    vistos.add(final);
    return final;
  });
}

/** Lo que impide seguir: sin nombre o sin grado no se puede inscribir a nadie. */
export function problemaDeColumnas(columnas: readonly CampoListado[], grupo: string): string {
  if (!columnas.includes('nombre') && !columnas.includes('nombres')) return 'Dinos en qué columna está el nombre.';
  if (!columnas.includes('programa')) return `Dinos en qué columna está ${grupo}.`;
  const repetida = columnas.find((campo, indice) => campo !== '' && !unibles.includes(campo) && columnas.indexOf(campo) !== indice);
  return repetida ? 'Elegiste dos columnas para el mismo dato. Deja solo una.' : '';
}

/** Las columnas que hay que preguntar. Con los títulos claros no se pregunta ninguna. */
export function columnasConDuda({ encabezados, filas }: Tabla, columnas: readonly CampoListado[], grupo: string): number[] {
  const conDatos = (columna: number) => filas.some(fila => fila.celdas[columna]);
  const todas = encabezados.map((_, columna) => columna).filter(conDatos);
  const dudosas = todas.filter(columna => {
    const campo = campoDe(encabezados[columna]);
    // * Un dato repetido, o un número sin título que puede ser documento o teléfono.
    return campo === null ? columnas[columna] === 'numero_documento' : campo !== '' && columnas[columna] === '';
  });
  if (!problemaDeColumnas(columnas, grupo)) return dudosas;
  const sinReconocer = todas.filter(columna => columnas[columna] === '' && campoDe(encabezados[columna]) !== '');
  return sinReconocer.length ? [...new Set([...dudosas, ...sinReconocer])].sort((a, b) => a - b) : todas;
}

export function construir({ filas }: Tabla, columnas: readonly CampoListado[], tipoPorDefecto: string): FilaListado[] {
  return filas.map(({ posicion, celdas }) => {
    const de = (campo: CampoListado) => columnas.flatMap((uno, indice) => uno === campo && celdas[indice] ? [celdas[indice]] : []).join(' ');
    const fila: FilaListado = { posicion };
    for (const campo of ['nombres', 'apellidos', 'nombre', 'correo', 'telefono'] as const) if (de(campo)) fila[campo] = de(campo);
    const programa = [de('programa'), de('grupo')].filter(Boolean).join(' ');
    if (programa) fila.programa = programa;
    // * «TI 1.040.123.456» en una sola celda trae los dos datos.
    const junto = /^([a-z][a-z.\s]*?)[\s.:-]*(\d[\d.\s-]*)$/i.exec(de('numero_documento'));
    const conTipo = junto && esTipo(junto[1]) ? junto : null;
    const numero = (conTipo ? conTipo[2] : de('numero_documento')).trim();
    if (numero) {
      fila.numero_documento = numero;
      fila.tipo_documento = conTipo ? tipoDocumento(conTipo[1]) : de('tipo_documento') ? tipoDocumento(de('tipo_documento')) : tipoPorDefecto;
    }
    return fila;
  }).filter(fila => Object.keys(fila).length > 1);
}

const abreviaturas: Record<string, string> = { ing: 'ingenieria', lic: 'licenciatura', admon: 'administracion', admin: 'administracion', adm: 'administracion', tec: 'tecnica', tecnico: 'tecnica', tecn: 'tecnologia', tgo: 'tecnologia', esp: 'especializacion', cont: 'contaduria', once: '11', undecimo: '11', decimo: '10' };
const vacias = new Set(['de', 'del', 'en', 'la', 'el', 'y', 'e', 'los', 'las', 'grado', 'grupo', 'programa', 'curso']);
/** «Ing. Sistemas» e «INGENIERÍA DE SISTEMAS» dan la misma clave; «11-A», «11°A» y «11 a» también. */
export function claveDePrograma(nombre: string): string {
  const partes = plegar(nombre.replace(/[°ºª]/g, ' ')).split(' ').map(parte => abreviaturas[parte] ?? parte).filter(parte => parte && !vacias.has(parte));
  const junto = partes.join('');
  return /^\d{1,2}[a-z]?\d?$/.test(junto) ? junto : partes.join(' ');
}

/** «11a» se escribe «11 A». Los programas no tienen una forma fija: quedan vacíos. */
const gradoBienEscrito = (clave: string) => /^\d{1,2}[a-z]?\d?$/.test(clave) ? clave.replace(/^(\d{1,2})(?=.)/, '$1 ').toUpperCase() : '';

/** «11a» y «11-A» son el mismo grado sin preguntar. Dos programas parecidos sí se preguntan. */
export const porPreguntar = (grupos: readonly Similares[]) => grupos.filter(grupo => !gradoBienEscrito(grupo.clave));

/** Nombres escritos distinto que parecen el mismo. Se propone el que ya está en la ceremonia, luego el grado bien escrito y luego el más usado. */
export function parecidos(filas: readonly FilaListado[], existentes: readonly string[] = []): Similares[] {
  const grupos = new Map<string, Map<string, number>>();
  const contar = (nombre: string, cuantas: number) => {
    const clave = claveDePrograma(nombre);
    if (!clave) return;
    const nombres = grupos.get(clave) ?? new Map<string, number>();
    grupos.set(clave, nombres.set(nombre, (nombres.get(nombre) ?? 0) + cuantas));
  };
  for (const fila of filas) if (fila.programa) contar(fila.programa, 1);
  const delArchivo = new Set(grupos.keys());
  for (const nombre of existentes) if (delArchivo.has(claveDePrograma(nombre))) contar(nombre, 0);
  return [...grupos].filter(([, nombres]) => nombres.size > 1).map(([clave, nombres]) => {
    const grado = gradoBienEscrito(clave);
    const orden = [...nombres].map(([nombre, cuantas]) => ({ nombre, filas: cuantas }))
      .sort((a, b) => Number(existentes.includes(b.nombre)) - Number(existentes.includes(a.nombre))
        || Number(b.nombre === grado) - Number(a.nombre === grado) || b.filas - a.filas || b.nombre.length - a.nombre.length);
    return { clave, nombres: orden, sugerido: orden[0].nombre };
  });
}

/** `elegidos` guarda el nombre que queda por grupo; una cadena vacía dice que son distintos. */
export function unir(filas: readonly FilaListado[], grupos: readonly Similares[], elegidos: Readonly<Record<string, string>>): FilaListado[] {
  const destino = new Map(grupos.map(grupo => [grupo.clave, elegidos[grupo.clave] ?? grupo.sugerido]));
  return filas.map(fila => {
    const nombre = fila.programa && destino.get(claveDePrograma(fila.programa));
    return nombre ? { ...fila, programa: nombre } : fila;
  });
}

export const nombreDe = (fila: FilaListado) => [fila.nombres, fila.apellidos].filter(Boolean).join(' ') || fila.nombre || '';
