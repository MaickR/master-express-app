import { useState } from 'react';
import { ArrowLeft, ScrollText } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica } from '@/shared/components/metrica';
import { Paginador } from '@/shared/components/paginador';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { comoEstan, cuantas, esquemas, motivoClaro, paginaDe, piezas, tiposMovimiento } from './bodega-piezas';
import { datosAutorizados, useTaller } from './cliente-taller';
import { AvisoConsulta, conPunto, control, enFrase, etiqueta, prendas, secundario, textoEspecificacion } from './piezas-taller';

// * El artículo llega como «Nombre Talla M · REFERENCIA»: en una frase sobra la referencia y la talla va después de una coma.
const nombreDe = articulo => (articulo.includes(' · ') ? articulo.slice(0, articulo.lastIndexOf(' · ')) : articulo).replace(/ Talla (?=\S+$)/, ', talla ');
// * Los pedidos llegan con una finalidad general y con motivos que repiten lo que ya dice la frase.
const GENERAL = 'Para la ceremonia';
const REPETIDOS = ['Llegaron a la bodega', 'Se dieron de baja'];

/** Qué pasó, en una frase: «entregó 27 prendas de estola azul al grupo de «Grado 11»». */
function fraseDe(fila) {
  const cual = enFrase(nombreDe(fila.articulo));
  const unas = `${prendas(fila.cantidad)} de ${cual}`;
  const material = `${piezas(fila.cantidad)} de ${cual}`;
  const motivo = motivoClaro(fila.motivo);
  const para = fila.persona ?? (fila.necesidad && fila.necesidad !== GENERAL ? `el grupo de «${fila.necesidad}»` : 'la ceremonia');
  const aQuien = para === 'la ceremonia' ? 'para la ceremonia' : ('a ' + para).replace(/^a el /, 'al ');
  const deDonde = REPETIDOS.includes(motivo) ? '' : ` De dónde: ${conPunto(motivo)}`;
  const como = comoEstan(fila.detalle);
  switch (fila.tipo) {
    case 'conteo_inicial': return fila.cantidad === 0 ? `contó por primera vez ${cual}: no había ninguna.` : `contó por primera vez ${cual}: ${como || fila.cantidad}.`;
    case 'entrada_material': return `anotó que llegaron ${material}.${deDonde}`;
    case 'entrada_prendas': return `anotó que llegaron ${unas}.${deDonde}`;
    case 'entrada_produccion': return `guardó en la bodega ${unas}, recién ${fila.cantidad === 1 ? 'terminada' : 'terminadas'}.`;
    case 'consumo': return `usó ${material}. Para qué: ${conPunto(motivo)}`;
    case 'apartado': return `separó ${unas} para ${para}.`;
    case 'liberacion': return `dejó de separar ${unas}. Motivo: ${conPunto(motivo)}`;
    case 'entrega': return `entregó ${unas} ${aQuien}.`;
    case 'prestamo': return `prestó ${unas} ${aQuien}.`;
    case 'devolucion': return `recibió ${unas} que ${fila.cantidad === 1 ? 'estaba prestada' : 'estaban prestadas'}${como ? `: ${como}` : ''}.`;
    case 'dano': return `puso aparte ${material} por daño: ${conPunto(motivo)}`;
    case 'inspeccion': return `revisó ${unas}${como ? `: ${como}` : ''}.`;
    case 'ajuste': return `corrigió la cuenta de ${cual}. ${conPunto(motivo)}`;
    case 'arreglo': return `devolvió a la cuenta para usar ${unas} que ya se ${fila.cantidad === 1 ? 'arregló' : 'arreglaron'}.`;
    case 'baja': return `dio de baja ${unas}.${REPETIDOS.includes(motivo) ? '' : ' ' + conPunto(motivo)}`;
    case 'perdida': return `anotó que se ${fila.cantidad === 1 ? 'perdió' : 'perdieron'} ${unas}.`;
    default: return `anotó un cambio en ${unas}.`;
  }
}

const cuando = fecha => `${fechaColombiana(fecha.slice(0, 10))}, ${horaColombiana(fecha.slice(11, 19))}`;

/** Todo lo que entró, salió, se separó o volvió. Lo último primero. */
export function HistorialBodega({ actorId, ubicaciones, filtros, actualizar }) {
  const consulta = useTaller(actorId, 'inventario/movimientos', {
    ubicacion: filtros.ubicacion, tipo: filtros.tipo, q: filtros.q, articulo: filtros.de, page: filtros.pagina || '1',
  }, esquemas.movimientos);
  const datos = datosAutorizados(consulta);
  const rango = datos ? paginaDe(datos.meta) : null;
  const [masFiltros, fijarMasFiltros] = useState(false);
  const varios = ubicaciones.length > 1;
  const activos = [filtros.tipo, varios ? filtros.ubicacion : ''].filter(Boolean).length;
  const aplicar = ({ q = '', tipo = '', ubicacion = '' }) => actualizar({ q, tipo, ubicacion, pagina: '' });
  const { formulario } = useFiltrosAutomaticos(aplicar);
  const plegable = etiqueta + (masFiltros ? ' aparece' : ' max-lg:!hidden');
  return <>
    {filtros.de && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-primary/40 bg-card p-4">
      <p className="text-base font-semibold">Solo lo que pasó con {datos?.data[0] ? enFrase(nombreDe(datos.data[0].articulo)) : 'la prenda elegida'}</p>
      <button type="button" className={secundario + ' max-sm:w-full'} onClick={() => actualizar({ de: '', pagina: '' })}>Ver todo</button>
    </div>}
    <form className={'grid items-end gap-4 rounded-xl border bg-card p-4 ' + (varios ? 'lg:grid-cols-[2fr_1fr_1fr]' : 'lg:grid-cols-[2fr_1fr]')} {...formulario}>
      <label className={etiqueta} htmlFor="buscar-movimientos">Prenda o persona que lo anotó
        <input id="buscar-movimientos" name="q" type="search" placeholder="Busca por prenda o persona" defaultValue={filtros.q} className={control} autoComplete="off" />
      </label>
      <button type="button" className={secundario + ' sm:w-full lg:hidden'} aria-expanded={masFiltros} onClick={() => fijarMasFiltros(valor => !valor)}>{masFiltros ? 'Ocultar filtros' : 'Más filtros' + (activos ? ` (${activos})` : '')}</button>
      <label className={plegable} htmlFor="tipo-movimientos">Qué pasó
        <select id="tipo-movimientos" name="tipo" className={control} defaultValue={filtros.tipo}>
          <option value="">Todo</option>
          {Object.entries(tiposMovimiento).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}
        </select>
      </label>
      {varios && <label className={plegable} htmlFor="ubicacion-movimientos">Dónde
        <select id="ubicacion-movimientos" name="ubicacion" className={control} defaultValue={filtros.ubicacion}>
          <option value="">En todos los lugares</option>
          {ubicaciones.map(item => <option key={item.id} value={item.id}>{item.nombre}</option>)}
        </select>
      </label>}
      {(filtros.q || filtros.tipo || filtros.ubicacion) && <button type="button" className={secundario + ' sm:w-full lg:col-span-full lg:w-auto lg:justify-self-start'} onClick={evento => {
        for (const campo of evento.currentTarget.form.elements) if (campo.name) campo.value = '';
        aplicar({});
      }}>Limpiar filtros</button>}
    </form>
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">{filtros.q || filtros.tipo || filtros.ubicacion ? 'No hay nada con esos datos.' : 'Todavía no hay nada anotado.'}</p>}
    <ul key={[filtros.tipo, filtros.q, filtros.pagina, filtros.ubicacion].join()} className="aparece grid gap-3">{datos?.data.map(fila => <li key={fila.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-base">
      <div className="grid min-w-[min(100%,16rem)] flex-1 gap-1">
        <span className="text-muted-foreground">{cuando(fila.fecha)}{varios ? ` · ${fila.ubicacion}` : ''}</span>
        <span className="break-words"><strong>{fila.actor}</strong> {fraseDe(fila)}</span>
        {fila.ceremonia && <span className="break-words text-muted-foreground">{fila.ceremonia}</span>}
      </div>
      <button type="button" className={secundario + ' max-sm:w-full'} aria-label={`Ver más de: ${tiposMovimiento[fila.tipo] ?? 'cambio'}, ${fila.articulo}, ${cuando(fila.fecha)}`} onClick={() => actualizar({ movimiento: fila.id })}>Ver más</button>
    </li>)}</ul>
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de entradas y salidas" cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
    <p className="text-base text-muted-foreground">Lo anotado no se borra. Si una cantidad quedó mal, ve a Prendas guardadas, toca «Cambiar» y elige «Contar de nuevo».</p>
  </>;
}

export function DetalleMovimiento({ actorId, titulo, id, alVolver }) {
  const consulta = useTaller(actorId, 'inventario/movimientos/' + id, {}, esquemas.movimiento);
  const fila = datosAutorizados(consulta)?.data;
  const saldo = fila?.saldo;
  return <>
    <button type="button" className={secundario} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a Entradas y salidas</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila ? tiposMovimiento[fila.tipo] ?? 'Cambio' : 'Entradas y salidas'} icono={ScrollText} ayuda={<AyudaModulo id="movimientos-taller" />}
      descripcion={fila ? cuando(fila.fecha) : 'Qué pasó.'} />
    <AvisoConsulta consulta={consulta} noExiste="Eso no existe o no tienes permiso para verlo." />
    {fila && <p className="rounded-xl border bg-card p-4 text-lg"><strong>{fila.actor}</strong> {fraseDe(fila)}</p>}
    {fila && <dl className="grid gap-4 rounded-xl border bg-card p-4 text-base sm:grid-cols-2">
      {[
        ['Prenda', fila.articulo], ['Cuántas', cuantas(fila.cantidad, fila.unidad, fila.unidad === 'pieza' ? 'piezas' : fila.unidad)], ['Dónde', fila.ubicacion],
        ['Ceremonia', fila.ceremonia], ['Para qué', fila.necesidad !== GENERAL && fila.necesidad], ['Para quién', fila.persona], ['Cómo es', textoEspecificacion(fila.especificacion)],
        ['Lo que se anotó', motivoClaro(fila.motivo)], ['Comprobante', fila.referencia],
      ].filter(([, valor]) => valor).map(([nombre, valor]) => <div key={nombre}><dt className="text-muted-foreground">{nombre}</dt><dd className="break-words font-semibold">{valor}</dd></div>)}
    </dl>}
    {saldo && typeof saldo === 'object' && <section aria-labelledby="titulo-saldo" className="grid gap-3">
      <h2 id="titulo-saldo" className="font-heading text-xl font-semibold">Cómo quedó la bodega</h2>
      <div className="grid grid-cols-2 gap-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-5">
        {[['Para usar', 'disponibles'], ['Separadas', 'apartadas'], ['Prestadas', 'prestadas'], ['Dañadas', 'danadas'], ['Por revisar', 'por_inspeccionar']]
          .map(([nombre, campo]) => <Metrica key={campo} etiqueta={nombre} valor={saldo[campo] ?? null} sinDato="Sin dato" />)}
      </div>
    </section>}
  </>;
}

/** La supervisión de Administración lee los mismos datos en tabla. */
export function TablaMovimientos({ filas }) {
  return <TablaAdaptable etiqueta="Movimientos" columnas={[['Comprobante'], ['Fecha'], ['Qué pasó'], ['Prenda'], ['Cantidad', true], ['Detalle'], ['Quién lo anotó']]}
    filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
    presentar={fila => [
      fila.referencia, fechaColombiana(fila.fecha), tiposMovimiento[fila.tipo] ?? 'Cambio', fila.articulo + ' · ' + fila.ubicacion, fila.cantidad,
      [motivoClaro(fila.motivo), fila.ceremonia, fila.persona && !fila.motivo.endsWith(fila.persona) ? fila.persona : null, comoEstan(fila.detalle)].filter(Boolean).join(' · '), fila.actor,
    ]} />;
}
