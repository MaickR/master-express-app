import { useEffect, useId, useRef, useState } from 'react';
import { CheckCheck, CircleAlert } from 'lucide-react';
import { z } from 'zod';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { CANTIDAD_MAXIMA, validarCantidad } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { Contador, control, enFrase, ErrorCampo, etiqueta, Guardado, Plegable, prendas, primarioTarjeta, secundario, secundarioTarjeta, seHizo } from './piezas-taller';

// ---------------------------------------------------------------- Contratos

const n = z.number().int().nonnegative();
const libre = z.any();
const meta = z.object({ current_page: n, last_page: n, total: n, per_page: n });
const ubicacion = z.object({ id: n.positive(), nombre: z.string(), descripcion: z.string().nullable() });
const existencia = z.object({
  articulo_id: n.positive(), articulo: z.string(), referencia: z.string(), unidad: z.string(), admite_inventario: z.boolean(),
  modalidad: z.string(), retornable: z.boolean(), activo: z.boolean(), contada: z.boolean(), conteo_inicial_en: z.string().nullable(),
  revision: n.nullable(), aptas: n.nullable(), apartadas: n.nullable(), disponibles: z.number().int().nullable(), danadas: n.nullable(),
  por_inspeccionar: n.nullable(), prestadas: n.nullable(),
});
export const movimientoInventario = z.object({
  id: n.positive(), referencia: z.string(), tipo: z.string(), fecha: z.string(), actor: z.string(), articulo: z.string(),
  ubicacion: z.string(), cantidad: n, unidad: z.string(), condicion: z.string().nullable(), motivo: z.string(),
  ceremonia: z.string().nullable(), necesidad: z.string().nullable(), persona: z.string().nullable(),
  especificacion: libre, detalle: libre, saldo: libre,
});
export const custodiaInventario = z.object({
  id: n.positive(), revision: n.positive(), ceremonia: z.string(), ceremonia_id: n.positive(), necesidad: z.string(), articulo: z.string(),
  ubicacion: z.string(), ubicacion_id: n.positive(), persona: z.string().nullable(), prestadas: n, devueltas: n, pendientes: n, desde: z.string(),
});
export const incidenciaInventario = z.object({
  id: n.positive(), referencia: z.string(), tipo: z.enum(['dano', 'diferencia', 'ajuste', 'arreglo', 'baja', 'perdida']), articulo: z.string(), ubicacion: z.string(),
  cantidad: n, descripcion: z.string(), actor: z.string(), fecha: z.string(),
});
const renglonFisico = z.object({
  id: n.positive(), revision: n.positive(), finalidad: z.string(), articulo: z.string(), articulo_id: n.positive(), articulo_activo: z.boolean(),
  modalidad: z.string(), retornable: z.boolean(), salida: z.enum(['prestamo', 'entrega']), unidad: z.string(), admite_inventario: z.boolean(),
  especificacion: libre, produccion: z.boolean(), de_bodega: z.boolean(), confirmadas: n, listas: n, ingresadas: n, por_ingresar: n, apartadas: n, entregadas: n,
  prestadas: n, devueltas: n, pendientes_devolucion: n, por_cubrir: n, disponibles: z.number().int().nullable(), faltantes: n.nullable(),
  sin_contar: n, listas_sin_salida: n, por_salir: n, entregables: n,
  ubicaciones: z.array(z.object({
    ubicacion_id: n.positive(), ubicacion: z.string(), contada: z.boolean(), separadas: n, separadas_otras: n, danadas: n, por_revisar: n, alcanzan: n, disponibles: z.number().int().nullable(),
    libres: z.number().int().nullable(), restriccion: z.enum(['dano', 'otro_trabajo']).nullable(), revision: n.nullable(),
  })),
  apartados: z.array(z.object({
    id: n.positive(), revision: n.positive(), ubicacion_id: n.positive(), ubicacion: z.string(), autorizada: z.boolean(),
    cantidad: n, pendientes: n, entregadas: n, prestadas: n, liberadas: n,
  })),
  personas: z.array(z.object({ registro_id: n.positive(), nombre: z.string(), programa: z.string().nullable(), listas: n, salidas: n, distinguible: z.boolean() })),
  custodias: z.array(custodiaInventario),
  cancelada: z.boolean(),
});
export const esquemas = {
  ubicaciones: z.object({ generado_en: z.string(), data: z.array(ubicacion) }),
  existencias: z.object({ generado_en: z.string(), ubicacion: z.object({ id: n.positive(), nombre: z.string() }).nullable(), data: z.array(existencia), meta }),
  movimientos: z.object({ generado_en: z.string(), data: z.array(movimientoInventario), meta }),
  movimiento: z.object({ generado_en: z.string(), data: movimientoInventario }),
  custodias: z.object({ generado_en: z.string(), data: z.array(custodiaInventario) }),
  incidencias: z.object({ generado_en: z.string(), data: z.array(incidenciaInventario) }),
  ceremonia: z.object({ generado_en: z.string(), cancelada: z.boolean(), data: z.array(renglonFisico), incidencias: z.array(incidenciaInventario) }),
};

// ---------------------------------------------------------------- Lenguaje de la bodega

export const tiposMovimiento = {
  conteo_inicial: 'Primer conteo',
  entrada_material: 'Llegó material',
  entrada_prendas: 'Llegaron prendas',
  entrada_produccion: 'Se guardaron terminadas',
  apartado: 'Se separaron',
  liberacion: 'Dejaron de estar separadas',
  entrega: 'Se entregaron',
  prestamo: 'Se prestaron',
  devolucion: 'Volvieron',
  consumo: 'Se usó material',
  dano: 'Se dañaron',
  inspeccion: 'Se revisaron',
  ajuste: 'Se corrigió el conteo',
  arreglo: 'Se arreglaron',
  baja: 'Se dieron de baja',
  perdida: 'Se perdieron',
};

// * El historial guardado no se reescribe: las frases anteriores se muestran con las palabras de hoy.
const antes = [
  [/^Conteo inicial$/, 'Primer conteo'], [/^Inspección$/, 'Revisión de prendas'], [/^Apartado para /, 'Separadas para '],
  [/^Prendas listas de /, 'Prendas terminadas de '], [/^Devolución de /, 'Vuelven de '], [/^Devueltas con daño de /, 'Volvieron dañadas de '],
];
export const motivoClaro = motivo => antes.reduce((texto, [viejo, nuevo]) => texto.replace(viejo, nuevo), motivo ?? '');

export const piezas = valor => valor === 1 ? '1 pieza' : `${valor} piezas`;
export const cuantas = (valor, una, varias) => `${valor} ${valor === 1 ? una : varias}`;
const lista = new Intl.ListFormat('es-CO', { type: 'conjunction' });
export const enLista = partes => lista.format(partes.filter(Boolean));

export function comoEstan(detalle) {
  if (!detalle || typeof detalle !== 'object') return '';
  return enLista([
    detalle.aptas > 0 && `${detalle.aptas} bien`,
    detalle.danadas > 0 && cuantas(detalle.danadas, 'dañada', 'dañadas'),
    detalle.por_inspeccionar > 0 && `${detalle.por_inspeccionar} por revisar`,
  ]);
}

export function paginaDe(meta) {
  const desde = meta.total === 0 ? null : (meta.current_page - 1) * meta.per_page + 1;
  return { desde, hasta: desde === null ? null : Math.min(meta.total, meta.current_page * meta.per_page) };
}

// ---------------------------------------------------------------- Piezas compartidas

/** Panel que se abre junto a la fila tocada: se lleva a la vista, recibe el foco y se puede cerrar. */
export function Desplegado({ id, titulo, subtitulo, alCerrar, children }) {
  const marco = useRef(null);
  useEffect(() => {
    const elemento = marco.current;
    if (!elemento) return;
    const corto = elemento.getBoundingClientRect().height < window.innerHeight * 0.7;
    elemento.focus({ preventScroll: true });
    elemento.scrollIntoView({ block: corto ? 'center' : 'start' });
  }, []);
  return <div id={id} ref={marco} tabIndex={-1} role="group" aria-labelledby={id + '-titulo'} className="aparece grid scroll-mt-20 gap-4 rounded-xl border-2 border-primary/40 bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 id={id + '-titulo'} className="font-heading text-xl font-semibold">{titulo}</h3>
        {subtitulo && <p className="text-base text-muted-foreground">{subtitulo}</p>}
      </div>
      <button type="button" className={secundario} onClick={alCerrar}>Cerrar</button>
    </div>
    {children}
  </div>;
}

/** Devuelve el foco al botón que abrió el panel, cuando ya se retiró. */
export function volverA(id) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

/** Lleva a un apartado de la misma pantalla y deja el foco en su título. */
export function irA(id) {
  const destino = document.getElementById(id);
  if (!destino) return;
  destino.setAttribute('tabindex', '-1');
  destino.focus({ preventScroll: true });
  destino.scrollIntoView({ block: 'start' });
}

/** De qué lugar salen o a cuál llegan. Con uno solo no se pregunta. */
export function Lugar({ id, nombre, opciones, valor, alCambiar, detalle }) {
  if (opciones.length <= 1) return null;
  return <label className={etiqueta} htmlFor={id}>{nombre}
    <select id={id} className={control} value={valor} onChange={evento => alCambiar(evento.target.value)}>
      {opciones.map(opcion => <option key={opcion.id} value={opcion.id}>{opcion.nombre}{detalle ? ` · ${detalle(opcion)}` : ''}</option>)}
    </select>
  </label>;
}

/**
 * Formulario de la bodega: una o varias cantidades, a veces una explicación corta y un solo botón a todo el ancho.
 * La cantidad propuesta sigue a los datos hasta que la persona la cambia. confirmar arma la pregunta final, si hace falta, y recibe
 * cuáles cantidades se dejaron vacías.
 */
export function FormularioCantidades({ escritura, contadores, tope = CANTIDAD_MAXIMA, excede, ninguna = false, texto, boton, principal = false, confirmar, alEnviar, children, pie }) {
  const [valores, fijarValores] = useState({});
  const [nota, fijarNota] = useState('');
  const [errores, fijarErrores] = useState({});
  const [porConfirmar, fijarPorConfirmar] = useState(null);
  const base = useId();
  const varias = contadores.length > 1;
  const valorDe = ({ campo, propuesta }) => valores[campo] ?? (propuesta ? String(propuesta) : '');
  const errorDe = campo => errores[campo] || (escritura.campos?.[campo] ?? '');
  useEffect(() => { if (escritura.recibo && !escritura.incierta) { fijarValores({}); fijarNota(''); fijarErrores({}); } }, [escritura.recibo]);
  const leidas = contadores.map(contador => validarCantidad(valorDe(contador), { requerida: !varias, cero: varias || contador.cero }));
  const total = leidas.reduce((suma, { valor }) => suma + (valor ?? 0), 0);
  const conocida = leidas.some(({ valor }) => valor !== null) && leidas.every(({ error }) => !error);
  function enviar(evento) {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const nuevos = {};
    contadores.forEach(({ campo }, i) => { if (leidas[i].error) nuevos[campo] = leidas[i].error; });
    if (Object.keys(nuevos).length === 0) {
      if (varias && total === 0 && !(ninguna && conocida)) nuevos[contadores[0].campo] = ninguna ? 'Escribe cuántas hay. Si no hay ninguna, escribe 0.' : 'Escribe cuántas.';
      else if (total > tope) nuevos[contadores[0].campo] = excede;
    }
    if (texto && !nota.trim()) nuevos[texto.campo] = texto.falta;
    fijarErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const cuerpo = Object.fromEntries(contadores.map(({ campo }, i) => [campo, leidas[i].valor ?? 0]));
    if (texto) cuerpo[texto.campo] = nota.trim();
    if (confirmar) fijarPorConfirmar({ cuerpo, total, pregunta: confirmar(cuerpo, total, contadores.filter((_, i) => leidas[i].valor === null).map(({ campo }) => campo)) });
    else alEnviar(cuerpo, total);
  }
  return <form className="grid gap-5" noValidate aria-busy={escritura.ocupada} onSubmit={enviar}>
    {children}
    <div className={'grid gap-5' + (varias ? ' lg:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]' : '')}>
      {contadores.map(contador => <Contador key={contador.campo} id={base + contador.campo} nombre={contador.nombre} valor={valorDe(contador)} maximo={contador.maximo} cero={varias || contador.cero}
        error={errorDe(contador.campo)} ayuda={contador.ayuda} alCambiar={valor => {
          fijarValores(actual => ({ ...actual, [contador.campo]: valor }));
          fijarErrores(actual => ({ ...actual, ...Object.fromEntries(contadores.map(({ campo }) => [campo, ''])) }));
          escritura.olvidar();
        }} />)}
    </div>
    {texto && <label className={etiqueta} htmlFor={base + 'nota'}>{texto.nombre}
      <input id={base + 'nota'} className={control} value={nota} maxLength={texto.maximo ?? 180} placeholder={texto.indicacion} autoComplete="off" aria-invalid={Boolean(errorDe(texto.campo))} aria-describedby={base + 'nota-error'}
        onChange={evento => { fijarNota(evento.target.value); fijarErrores(actual => ({ ...actual, [texto.campo]: '' })); escritura.olvidar(); }} />
      <ErrorCampo id={base + 'nota-error'} texto={errorDe(texto.campo)} />
    </label>}
    {pie && <p role="status" className="text-base">{pie(total, conocida)}</p>}
    <button type="submit" className={principal ? primarioTarjeta : secundarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : boton(conocida && total <= tope ? total : null)}</button>
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} marcados={[...contadores.map(({ campo }) => campo), texto?.campo]} />
    <ConfirmacionAccion amplia abierta={porConfirmar !== null} cambiar={abierta => { if (!abierta) fijarPorConfirmar(null); }} titulo={porConfirmar?.pregunta.titulo ?? ''} descripcion={porConfirmar?.pregunta.descripcion ?? ''}
      detalle={porConfirmar?.pregunta.detalle} accion={porConfirmar?.pregunta.accion ?? ''} confirmar={() => { const { cuerpo, total: cantidad } = porConfirmar; fijarPorConfirmar(null); alEnviar(cuerpo, cantidad); }} />
  </form>;
}

// ---------------------------------------------------------------- Contar por primera vez

const estadosContados = [['aptas', 'Buenas'], ['danadas', 'Dañadas'], ['por_inspeccionar', 'Por revisar']];

/** Cuenta en el mismo lugar donde hacía falta. Nunca se supone un cero: lo dice quien cuenta. */
export function ContarAqui({ actorId, articuloId, articulo, sitio, seHace, recien = 0 }) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${articuloId}`, 'conteo', 'Contar por primera vez');
  const nombre = enFrase(articulo);
  const aparte = recien > 0 ? `${recien === 1 ? 'la que acabas' : `las ${recien} que acabas`} de terminar` : seHace ? 'las que siguen en Producción' : '';
  const resto = recien > 0 ? `aparte hay ${cuantas(recien, 'recién terminada', 'recién terminadas')}` : '';
  return <section data-paso="contar" className="grid gap-4" aria-label={'Contar en ' + sitio.nombre}>
    <p className="rounded-lg bg-info-suave p-3 text-base text-info">Todavía no se ha contado {nombre} en {sitio.nombre}. Cuenta solo lo que ya está guardado allí{aparte && `: no cuentes ${aparte}`}.</p>
    <FormularioCantidades escritura={escritura} principal
      contadores={[{ campo: 'aptas', nombre: '¿Cuántas hay buenas?' }, { campo: 'danadas', nombre: '¿Cuántas hay dañadas?' }, { campo: 'por_inspeccionar', nombre: '¿Cuántas faltan por revisar?', ayuda: 'Las que no sabes si sirven.' }]} ninguna
      pie={(total, conocida) => conocida ? `Anotarás ${cuantas(total, 'guardada', 'guardadas')}${resto && `; ${resto}`}.` : 'Si no hay ninguna, escribe 0.'}
      boton={total => total === null ? 'Guardar el conteo' : total === 0 ? 'Anotar que no hay ninguna' : `Anotar ${cuantas(total, 'guardada', 'guardadas')}`}
      confirmar={(cuerpo, total, vacios) => ({
        titulo: total === 0 ? `¿Anotar que no hay ${nombre}?` : `¿Anotar ${cuantas(total, 'guardada', 'guardadas')}?`,
        descripcion: `Anotarás ${cuantas(total, 'guardada', 'guardadas')} en ${sitio.nombre}${resto && `; ${resto}`}. ${recien > 0 ? 'Si contaste las recién terminadas, cancela y corrige: se sumarían dos veces.' : 'Este conteo se hace una sola vez.'}`,
        detalle: <dl className="grid gap-2 rounded-lg border p-3 text-base">{estadosContados.map(([campo, titulo]) => <div key={campo} className="flex flex-wrap justify-between gap-x-4">
          <dt>{titulo}</dt><dd className="font-semibold">{vacios.includes(campo) ? 'Lo dejaste vacío: se anota que no hay' : cuerpo[campo] || 'Ninguna'}</dd></div>)}</dl>,
        accion: total === 0 ? 'Sí, no hay ninguna' : `Sí, anotar ${total}`,
      })}
      alEnviar={(cuerpo, total) => void escritura.enviar.mutate({ ruta: '/api/taller/inventario/conteos', cuerpo: { articulo_id: articuloId, ubicacion_id: sitio.id, ...cuerpo }, contexto: resumirContexto(articulo, piezas(total), sitio.nombre),
        titulo: total === 0 ? `Se anotó que no hay ${nombre}` : `${total === 1 ? 'Se anotó' : 'Se anotaron'} ${cuantas(total, 'guardada', 'guardadas')} de ${nombre}`,
        detalle: total === 0 ? `En ${sitio.nombre}.` : `En ${sitio.nombre}: ${comoEstan(cuerpo)}.` })} />
  </section>;
}

// ---------------------------------------------------------------- Recibir lo prestado

const comoLlegaron = [
  { id: 'bien', nombre: 'Todas llegaron bien', icono: CheckCheck },
  { id: 'problema', nombre: 'Alguna tiene un problema', icono: CircleAlert },
];

export const paraQuien = custodia => custodia.persona ?? `Grupo de «${custodia.necesidad}»`;

// * Separar antes de prestar parte el préstamo en varias filas, cada una con su propia cuenta.
const mismoPrestamo = custodia => [custodia.ceremonia_id, custodia.necesidad, custodia.articulo, custodia.persona].join('|');

function Recibir({ actorId, custodia, enOtraFila }) {
  const escritura = useEscritura(actorId, 'custodia-' + custodia.id, 'devolucion', 'Recibir prendas prestadas');
  const [forma, fijarForma] = useState('bien');
  const { pendientes } = custodia;
  const bien = forma === 'bien';
  return <div data-paso="recibir" className="grid gap-5">
    {enOtraFila > 0 && <p className="rounded-lg bg-info-suave p-3 text-base text-info">Se prestaron en varias partes. Aquí {pendientes === 1 ? 'se recibe 1' : `se reciben ${pendientes}`}; {enOtraFila === 1 ? 'la otra tiene su propia fila' : `las otras ${enOtraFila} tienen su propia fila`} en esta lista.</p>}
    <div className="grid gap-2">
      <p className="text-base font-semibold" id={'forma-' + custodia.id}>¿Cómo llegaron?</p>
      <SelectorVistas etiqueta="¿Cómo llegaron?" opciones={comoLlegaron} actual={forma} alElegir={fijarForma} className="sm:!w-full [&>button]:min-h-14 [&>button]:flex-1" />
    </div>
    <div key={forma} className="aparece"><FormularioCantidades escritura={escritura} principal tope={pendientes}
      excede={pendientes === 1 ? 'Solo falta 1 por recibir.' : `Solo faltan ${pendientes} por recibir.`}
      contadores={bien ? [{ campo: 'aptas', nombre: '¿Cuántas llegaron?', maximo: pendientes, propuesta: pendientes }] : [
        { campo: 'aptas', nombre: 'Llegaron bien', maximo: pendientes }, { campo: 'danadas', nombre: 'Llegaron dañadas', maximo: pendientes },
        { campo: 'por_inspeccionar', nombre: 'No sé cómo están', maximo: pendientes, ayuda: 'Quedan por revisar.' },
      ]}
      pie={(total, conocida) => !conocida || total > pendientes ? `${pendientes === 1 ? 'Falta 1' : `Faltan ${pendientes}`} por recibir.` : total === pendientes ? 'Con estas ya vuelven todas.' : `${pendientes - total === 1 ? 'Seguirá 1 prestada' : `Seguirán ${pendientes - total} prestadas`}.`}
      boton={total => total ? `Recibir ${total}` : 'Recibir'}
      alEnviar={(cuerpo, total) => void escritura.enviar.mutate({ ruta: '/api/taller/custodias/' + custodia.id + '/devoluciones', cuerpo: { revision: custodia.revision, aptas: 0, danadas: 0, por_inspeccionar: 0, ...cuerpo },
        contexto: resumirContexto(custodia.articulo, prendas(total), custodia.ceremonia, paraQuien(custodia)),
        titulo: seHizo(total, 'Se recibió', 'Se recibieron', custodia.articulo),
        detalle: `${total === 1 ? 'La' : 'Las'} tenía ${custodia.persona ?? `el grupo de «${custodia.necesidad}»`}, en «${custodia.ceremonia}».${bien ? '' : ` Llegaron: ${comoEstan(cuerpo)}.`}` })} /></div>
  </div>;
}

/** Prestadas que faltan por volver, con «Recibir» junto a su fila. */
export function ListaCustodias({ actorId, custodias, soloLectura = false, abrirId = '' }) {
  const [abierta, fijarAbierta] = useState(() => Number(abrirId) || null);
  const base = useId();
  return <TablaAdaptable amplia={!soloLectura} etiqueta="Prestadas por recibir" columnas={[['Prenda'], ['Ceremonia'], ['Para quién'], ['Se prestaron', true], ['Ya volvieron', true], ['Por recibir', true], ['Desde'], ...(soloLectura ? [] : [['']])]}
    filas={custodias.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [
      <strong key="a" className="text-base">{fila.articulo}</strong>, fila.ceremonia, paraQuien(fila), fila.prestadas, fila.devueltas,
      <strong key="p" className="text-base">{fila.pendientes}</strong>, fechaColombiana(fila.desde.slice(0, 10)),
      ...(soloLectura ? [] : [abierta === fila.id ? null : <button key="b" id={base + fila.id} type="button" className={primarioTarjeta} aria-expanded={false}
        aria-label={'Recibir ' + fila.articulo + ' · ' + paraQuien(fila) + ' · ' + fila.ceremonia} onClick={() => fijarAbierta(fila.id)}>Recibir</button>]),
    ]}
    detalle={soloLectura ? undefined : fila => fila.id === abierta && <Desplegado id={base + 'panel' + fila.id} titulo={'Recibir ' + enFrase(fila.articulo)}
      subtitulo={resumirContexto(fila.ceremonia, paraQuien(fila))} alCerrar={() => { fijarAbierta(null); volverA(base + fila.id); }}>
      <Recibir actorId={actorId} custodia={fila} enOtraFila={custodias.filter(otra => otra.id !== fila.id && mismoPrestamo(otra) === mismoPrestamo(fila)).reduce((suma, otra) => suma + otra.pendientes, 0)} />
    </Desplegado>} />;
}

/** Daños y cuentas que no cuadran. */
export function TablaIncidencias({ filas }) {
  return <TablaAdaptable etiqueta="Avisos de daños y diferencias" columnas={[['Aviso'], ['Prenda'], ['Cantidad', true], ['Qué pasó'], ['Lugar'], ['Fecha'], ['Quién avisó']]}
    filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [<strong key="t">{fila.tipo === 'diferencia' ? 'No cuadran las cuentas' : fila.tipo === 'dano' ? 'Daño' : tiposMovimiento[fila.tipo]}</strong>, fila.articulo, fila.cantidad, motivoClaro(fila.descripcion), fila.ubicacion, fechaColombiana(fila.fecha), fila.actor]} />;
}

/** Los avisos no son lo primero que se busca: van plegados. */
export function Avisos({ filas, id }) {
  if (!filas?.length) return null;
  return <Plegable id={id} titulo={`Daños y diferencias (${filas.length >= 50 ? 'los 50 últimos' : filas.length})`}><TablaIncidencias filas={filas} /></Plegable>;
}
