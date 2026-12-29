import { useEffect, useState } from 'react';
import { ArrowLeft, Boxes, PackageCheck, ScrollText, Shirt, Undo2 } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica } from '@/shared/components/metrica';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { Avisos, comoEstan, ContarAqui, cuantas, enLista, esquemas, FormularioCantidades, irA, ListaCustodias, Lugar, paginaDe, piezas } from './bodega-piezas';
import { CatalogoPrendas } from './catalogo-taller';
import { datosAutorizados, useTaller } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { DetalleMovimiento, HistorialBodega } from './historial-taller';
import { AvisoConsulta, conPunto, control, enFrase, etiqueta, Guardado, Plegable, prendas, primario, primarioTarjeta, seHace, secundario, secundarioTarjeta } from './piezas-taller';
import { useLlegada } from './regreso-taller';

const vistas = [
  { id: 'existencias', nombre: 'Existencias', icono: Boxes, descripcion: 'Cuántas prendas y materiales hay guardados.' },
  { id: 'historial', nombre: 'Historial', icono: ScrollText, descripcion: 'Qué entró, qué salió, cuándo y quién lo anotó.' },
  { id: 'prendas', nombre: 'Prendas', icono: Shirt, descripcion: 'La lista de prendas y materiales que usa el Taller.' },
];

export function BodegaTaller({ actorId, titulo, filtros, actualizar }) {
  const vista = vistas.find(({ id }) => id === filtros.vista) ?? vistas[0];
  const consulta = useTaller(actorId, 'inventario/ubicaciones', {}, true, esquemas.ubicaciones);
  const lugares = datosAutorizados(consulta)?.data;
  const conLugares = vista.id !== 'prendas';
  const abierto = (vista.id === 'existencias' && filtros.articulo) || (vista.id === 'historial' && filtros.movimiento);
  return <>
    {!abierto && <>
      <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Bodega" icono={Boxes} ayuda={<AyudaModulo id={vista.id + '-taller'} />} descripcion={vista.descripcion} />
      <SelectorVistas modo="vista" etiqueta="Secciones de la bodega" opciones={vistas} actual={vista.id}
        alElegir={id => actualizar({ vista: id === 'existencias' ? '' : id, articulo: '', movimiento: '', q: '', tipo: '', pagina: '', de: '' })} />
    </>}
    {!abierto && conLugares && <AvisoConsulta consulta={consulta} />}
    {conLugares && lugares?.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">Todavía no tienes permiso para ningún lugar de la bodega. Pídeselo a Administración.</p>}
    <div key={vista.id} className="aparece grid gap-4">
      {vista.id === 'prendas' && <CatalogoPrendas actorId={actorId} filtros={filtros} actualizar={actualizar} />}
      {conLugares && lugares?.length > 0 && <>
        {vista.id === 'existencias' && !filtros.articulo && <Existencias actorId={actorId} lugares={lugares} filtros={filtros} actualizar={actualizar} />}
        {vista.id === 'existencias' && filtros.articulo && <PrendaEnBodega actorId={actorId} titulo={titulo} lugares={lugares} filtros={filtros} actualizar={actualizar} />}
        {vista.id === 'historial' && !filtros.movimiento && <HistorialBodega actorId={actorId} ubicaciones={lugares} filtros={filtros} actualizar={actualizar} />}
        {vista.id === 'historial' && filtros.movimiento && <DetalleMovimiento actorId={actorId} titulo={titulo} id={filtros.movimiento} alVolver={() => actualizar({ movimiento: '' })} />}
      </>}
    </div>
  </>;
}

// ---------------------------------------------------------------- Existencias

const lugarElegido = (lugares, pedido) => lugares.find(({ id }) => String(id) === pedido) ?? lugares[0];

/** Lo que no es normal: solo se nombra cuando existe. */
const otrasCifras = fila => enLista([
  fila.apartadas > 0 && cuantas(fila.apartadas, 'separada', 'separadas'), fila.danadas > 0 && cuantas(fila.danadas, 'dañada', 'dañadas'),
  fila.por_inspeccionar > 0 && `${fila.por_inspeccionar} por revisar`,
]);

function SituacionPrenda({ fila }) {
  if (!fila.admite_inventario) return <EstadoOperativo>Se mide en {fila.unidad}</EstadoOperativo>;
  if (!fila.contada) return <EstadoOperativo tono="aviso">Falta contar</EstadoOperativo>;
  return fila.activo ? null : <EstadoOperativo>Ya no se usa</EstadoOperativo>;
}

// * La misma medida en que TablaAdaptable pasa de tarjetas a tabla.
const soloTabla = 'hidden min-[922px]:[@container(min-width:45rem)]:block';
const soloTarjetas = 'grid gap-3 sm:grid-cols-2 min-[922px]:[@container(min-width:45rem)]:hidden';

function Existencias({ actorId, lugares, filtros, actualizar }) {
  const lugar = lugarElegido(lugares, filtros.ubicacion);
  const consulta = useTaller(actorId, 'inventario/existencias', { ubicacion: String(lugar.id), q: filtros.q, page: filtros.pagina || '1' }, true, esquemas.existencias);
  const custodias = useTaller(actorId, 'inventario/custodias', { ubicacion: String(lugar.id) }, true, esquemas.custodias);
  const avisos = useTaller(actorId, 'inventario/incidencias', { ubicacion: String(lugar.id) }, true, esquemas.incidencias);
  const datos = datosAutorizados(consulta);
  const prestadas = datosAutorizados(custodias)?.data ?? null;
  const pedida = prestadas?.some(fila => String(fila.id) === filtros.recibir) ?? false;
  // * Al recibir la última prenda la fila desaparece: eso es un éxito, no una dirección equivocada.
  const [encontrada, fijarEncontrada] = useState(false);
  useEffect(() => { if (pedida) fijarEncontrada(true); }, [pedida]);
  useLlegada(filtros.recibir && 'recibir', filtros.recibir);
  const rango = datos ? paginaDe(datos.meta) : null;
  const porRecibir = prestadas?.reduce((suma, fila) => suma + fila.pendientes, 0) ?? 0;
  const boton = fila => <button type="button" className={fila.contada || !fila.admite_inventario ? secundarioTarjeta : primarioTarjeta} aria-label={(fila.contada || !fila.admite_inventario ? 'Ver ' : 'Contar ') + fila.articulo}
    onClick={() => actualizar({ articulo: fila.articulo_id, ubicacion: lugares.length > 1 ? lugar.id : '' })}>{fila.contada || !fila.admite_inventario ? 'Ver' : 'Contar'}</button>;
  const cifra = (fila, campo) => fila.contada ? fila[campo] : <span className="text-base font-normal text-muted-foreground">Sin contar</span>;
  return <>
    {filtros.recibir && prestadas && !pedida && !encontrada && <p role="alert" className="rounded-lg border border-error p-4 text-base">Esa prenda prestada ya se recibió o no tienes permiso para verla.</p>}
    <form className={'grid items-end gap-4 rounded-xl border bg-card p-4 ' + (lugares.length > 1 ? 'lg:grid-cols-[1fr_2fr_auto]' : 'sm:grid-cols-[1fr_auto]')} onSubmit={evento => {
      evento.preventDefault();
      actualizar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' });
    }}>
      <Lugar id="lugar-existencias" nombre="Dónde" opciones={lugares} valor={String(lugar.id)} alCambiar={valor => actualizar({ ubicacion: valor, pagina: '' })} />
      <label className={etiqueta} htmlFor="buscar-existencias">Prenda o material
        <input id="buscar-existencias" name="q" type="search" placeholder="Busca por nombre" defaultValue={filtros.q} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario + ' max-sm:w-full'}>Buscar</button>
    </form>
    {porRecibir > 0 && <button type="button" className={secundario + ' !h-auto max-sm:w-full sm:justify-self-start'} onClick={() => irA('titulo-prestadas')}><Undo2 aria-hidden="true" />{porRecibir === 1 ? 'Falta 1 prestada por recibir' : `Faltan ${porRecibir} prestadas por recibir`}</button>}
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">{filtros.q ? 'No hay prendas ni materiales con ese nombre.' : 'Todavía no hay nada en la lista. Agrégalo en la pestaña «Prendas».'}</p>}
    {datos?.data.length > 0 && <div className="[container-type:inline-size]">
      <ul className={soloTarjetas} aria-label={'Existencias en ' + lugar.nombre}>{datos.data.map(fila => <li key={fila.articulo_id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <EncabezadoTarjeta estado={<SituacionPrenda fila={fila} />}>
          <h2 className="break-words font-heading text-lg font-semibold">{fila.articulo}</h2>
          <p className="break-words text-base text-muted-foreground">{fila.referencia}</p>
        </EncabezadoTarjeta>
        {fila.contada && <div className="grid grid-cols-2 gap-3"><Metrica etiqueta="Para usar" valor={fila.disponibles} /><Metrica etiqueta="Prestadas" valor={fila.prestadas} /></div>}
        {fila.contada && otrasCifras(fila) && <p className="text-base">También hay {otrasCifras(fila)}.</p>}
        {!fila.contada && fila.admite_inventario && <p className="text-base">Todavía no se sabe cuántas hay.</p>}
        <div className="mt-auto">{boton(fila)}</div>
      </li>)}</ul>
      <div className={soloTabla}><TablaAdaptable amplia etiqueta={'Existencias en ' + lugar.nombre}
        columnas={[['Prenda'], ['Para usar', true], ['Separadas', true], ['Prestadas', true], ['Dañadas', true], ['Por revisar', true], ['']]}
        filas={datos.data.map(fila => ({ ...fila, clave: fila.articulo_id }))}
        presentar={fila => [
          <div key="a" className="grid justify-items-center gap-1 text-base"><strong>{fila.articulo}</strong><span className="text-muted-foreground">{fila.referencia}</span><SituacionPrenda fila={fila} /></div>,
          <strong key="u" className="text-lg">{cifra(fila, 'disponibles')}</strong>, cifra(fila, 'apartadas'), cifra(fila, 'prestadas'), cifra(fila, 'danadas'), cifra(fila, 'por_inspeccionar'), boton(fila),
        ]} /></div>
    </div>}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta}
      ocupado={consulta.isFetching} etiqueta="Páginas de existencias" cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
    <section className="grid gap-3 pt-2" aria-labelledby="titulo-prestadas">
      <h2 id="titulo-prestadas" className="scroll-mt-20 font-heading text-xl font-semibold">Prestadas por recibir</h2>
      <AvisoConsulta consulta={custodias} />
      {prestadas?.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">No falta nada por recibir.</p>}
      {prestadas?.length > 0 && <ListaCustodias actorId={actorId} custodias={prestadas} abrirId={filtros.recibir} />}
    </section>
    <Avisos filas={datosAutorizados(avisos)?.data} />
  </>;
}

// ---------------------------------------------------------------- Una prenda en la bodega

function PrendaEnBodega({ actorId, titulo, lugares, filtros, actualizar }) {
  const sitio = lugarElegido(lugares, filtros.ubicacion);
  // * La fila sale de la misma consulta de existencias: no hay un recurso aparte que pueda contradecirla.
  const consulta = useTaller(actorId, 'inventario/existencias', { ubicacion: String(sitio.id), articulo: String(filtros.articulo) }, true, esquemas.existencias);
  const fila = datosAutorizados(consulta)?.data.find(item => String(item.articulo_id) === String(filtros.articulo));
  const material = fila?.modalidad === 'consumible';
  const comunes = { actorId, fila, sitio };
  return <>
    <button type="button" className={secundario + ' justify-self-start'} onClick={() => actualizar({ articulo: '' })}><ArrowLeft aria-hidden="true" />Volver a Existencias</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={fila?.articulo ?? 'Prenda'} icono={PackageCheck} ayuda={<AyudaModulo id="existencias-taller" />}
      descripcion={fila ? [fila.referencia, lugares.length > 1 && sitio.nombre].filter(Boolean).join(' · ') : 'Cuántas hay guardadas.'} />
    {lugares.length > 1 && <div className="rounded-xl border bg-card p-4"><Lugar id="lugar-prenda" nombre="Dónde" opciones={lugares} valor={String(sitio.id)} alCambiar={valor => actualizar({ ubicacion: valor })} /></div>}
    <AvisoConsulta consulta={consulta} />
    {consulta.data && !fila && <p role="alert" className="rounded-xl border bg-card p-4 text-base">Esa prenda no aparece en este lugar. Vuelve a Existencias y búscala por su nombre.</p>}
    {fila && !fila.admite_inventario && <p role="status" className="rounded-xl border bg-card p-4 text-base">Se mide en {fila.unidad}. La bodega solo lleva la cuenta de lo que se cuenta en piezas enteras.</p>}
    {fila?.admite_inventario && !fila.contada && <div className="rounded-xl border-2 border-primary/40 bg-card p-4 sm:p-5"><ContarAqui key={sitio.id} actorId={actorId} articuloId={fila.articulo_id} articulo={fila.articulo} sitio={sitio} seHace={['elaborado', 'personalizado'].includes(fila.modalidad)} /></div>}
    {fila?.contada && <div key={sitio.id} className="grid gap-4">
      <section aria-label="Cuántas hay" className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 lg:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
          <Metrica etiqueta="Para usar" valor={fila.disponibles} /><Metrica etiqueta="Prestadas" valor={fila.prestadas} />
          {fila.apartadas > 0 && <Metrica etiqueta="Separadas" valor={fila.apartadas} />}
          {fila.danadas > 0 && <Metrica etiqueta="Dañadas" valor={fila.danadas} alerta />}
          {fila.por_inspeccionar > 0 && <Metrica etiqueta="Por revisar" valor={fila.por_inspeccionar} alerta />}
        </div>
        <p className="text-base text-muted-foreground">«Para usar» son las que están buenas y no se han separado para una ceremonia. Se contaron por primera vez el {fechaColombiana(fila.conteo_inicial_en.slice(0, 10))}.</p>
      </section>
      {!fila.activo && <p role="status" className="rounded-xl border bg-card p-4 text-base">Esta {material ? 'referencia' : 'prenda'} ya no se usa: no se le pueden sumar ni separar más. Para volver a usarla, actívala en la pestaña «Prendas».</p>}
      {fila.activo && (seHace(fila)
        ? <p className="rounded-xl border bg-card p-4 text-base">Esta prenda se hace en el Taller. Se suma sola a la bodega cuando la guardas o la entregas desde su trabajo.</p>
        : <Llego {...comunes} material={material} />)}
      {fila.por_inspeccionar > 0 && <Plegable titulo={`Revisar (${fila.por_inspeccionar})`} abierto><Revisar {...comunes} /></Plegable>}
      {fila.activo && material && <Plegable titulo="Anotar material usado"><Usar {...comunes} /></Plegable>}
      <Plegable titulo="Poner aparte las dañadas"><Danadas {...comunes} /></Plegable>
      <Plegable titulo="No cuadran las cuentas"><NoCuadran {...comunes} /></Plegable>
      <button type="button" className={secundario + ' max-sm:w-full sm:justify-self-start'} onClick={() => actualizar({ vista: 'historial', articulo: '', de: fila.articulo_id, q: '', tipo: '', pagina: '' })}><ScrollText aria-hidden="true" />Ver su historial</button>
    </div>}
  </>;
}

/** Todas las escrituras de la ficha hablan de la misma prenda en el mismo lugar. */
function useBodega({ actorId, fila, sitio }, nombre, descripcion, contar) {
  const escritura = useEscritura(actorId, `inv-${sitio.id}-${fila.articulo_id}`, nombre, descripcion);
  const enviar = (ruta, cuerpo, total) => void escritura.enviar.mutate({ ruta: '/api/taller/inventario/' + ruta, cuerpo: { articulo_id: fila.articulo_id, ubicacion_id: sitio.id, ...cuerpo },
    contexto: resumirContexto(fila.articulo, piezas(total), sitio.nombre), ...contar(cuerpo, total, `${(fila.modalidad === 'consumible' ? piezas : prendas)(total)} de ${enFrase(fila.articulo)}`, sitio.nombre) });
  return { escritura, enviar };
}

function Llego({ material, ...datos }) {
  const { escritura, enviar } = useBodega(datos, 'entrada-' + (material ? 'material' : 'prendas'), material ? 'Anotar material que llegó' : 'Anotar prendas que llegaron',
    (cuerpo, total, cuantasSon, lugar) => ({ titulo: `${total === 1 ? 'Se sumó' : 'Se sumaron'} ${cuantasSon}`, detalle: `En ${lugar}. De dónde llegaron: ${conPunto(cuerpo.motivo)}` }));
  return <section className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="titulo-llego">
    <h2 id="titulo-llego" className="font-heading text-xl font-semibold">Llegaron más</h2>
    <p className="text-base">{material ? 'Suma el material que acaba de llegar.' : 'Suma las que llegaron nuevas y buenas. Las prestadas que vuelven se anotan en «Recibir».'}</p>
    <FormularioCantidades escritura={escritura} principal contadores={[{ campo: 'cantidad', nombre: '¿Cuántas llegaron?' }]}
      texto={{ campo: 'motivo', nombre: '¿De dónde llegaron?', indicacion: 'Escribe de dónde llegaron', falta: 'Escribe de dónde llegaron.' }}
      boton={total => total ? `Sumar ${total}` : 'Sumar a la bodega'} alEnviar={(cuerpo, total) => enviar('entradas', { tipo: material ? 'material' : 'prendas', ...cuerpo }, total)} />
  </section>;
}

function SinNinguna({ escritura, children }) {
  return <div className="grid gap-3"><p className="text-base">{children}</p><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></div>;
}

function Usar(datos) {
  const { escritura, enviar } = useBodega(datos, 'consumo', 'Anotar material usado',
    (cuerpo, total, cuantasSon, lugar) => ({ titulo: `${total === 1 ? 'Se usó' : 'Se usaron'} ${cuantasSon}`, detalle: `Salieron de ${lugar}. Para qué: ${conPunto(cuerpo.motivo)}` }));
  const { revision, disponibles } = datos.fila;
  if (disponibles <= 0) return <SinNinguna escritura={escritura}>No queda para usar.</SinNinguna>;
  return <FormularioCantidades escritura={escritura} tope={disponibles} excede={`Solo hay ${disponibles} para usar.`}
    contadores={[{ campo: 'cantidad', nombre: '¿Cuánto se usó?', maximo: disponibles, ayuda: `Hay ${disponibles} para usar.` }]}
    texto={{ campo: 'motivo', nombre: '¿Para qué se usó?', indicacion: 'Escribe para qué se usó', falta: 'Escribe para qué se usó.' }}
    boton={total => total ? `Anotar ${total} de material usado` : 'Anotar material usado'} alEnviar={(cuerpo, total) => enviar('consumos', { revision, ...cuerpo }, total)} />;
}

function Danadas(datos) {
  const { escritura, enviar } = useBodega(datos, 'dano', 'Poner aparte prendas dañadas',
    (cuerpo, total, cuantasSon, lugar) => ({ titulo: `${total === 1 ? 'Se puso aparte' : 'Se pusieron aparte'} ${cuantasSon} por daño`, detalle: `En ${lugar}. Qué les pasó: ${conPunto(cuerpo.motivo)}` }));
  const { revision, disponibles, apartadas } = datos.fila;
  if (disponibles <= 0) return <SinNinguna escritura={escritura}>No hay ninguna libre para poner aparte.{apartadas > 0 && ' Si la dañada está separada para una ceremonia, ábrela en Ceremonias y toca «Dejar de separar».'}</SinNinguna>;
  return <FormularioCantidades escritura={escritura} tope={disponibles} excede={`Solo hay ${disponibles} para usar.`}
    contadores={[{ campo: 'cantidad', nombre: '¿Cuántas están dañadas?', maximo: disponibles }]}
    texto={{ campo: 'motivo', nombre: '¿Qué les pasó?', indicacion: 'Escribe qué les pasó', falta: 'Escribe qué les pasó.' }}
    boton={total => total ? `Poner aparte ${total}` : 'Poner aparte'} alEnviar={(cuerpo, total) => enviar('danos', { revision, ...cuerpo }, total)}>
    <p className="text-base">Dejan de contar como «Para usar», pero siguen anotadas en la bodega.{apartadas > 0 && ' Si la dañada está separada para una ceremonia, primero toca «Dejar de separar» en esa ceremonia.'}</p>
  </FormularioCantidades>;
}

function Revisar(datos) {
  const { escritura, enviar } = useBodega(datos, 'inspeccion', 'Anotar prendas revisadas',
    (cuerpo, total, cuantasSon, lugar) => ({ titulo: `${total === 1 ? 'Se revisó' : 'Se revisaron'} ${cuantasSon}`, detalle: `En ${lugar}: ${comoEstan(cuerpo)}.` }));
  const { revision, por_inspeccionar: faltan } = datos.fila;
  return <FormularioCantidades escritura={escritura} principal tope={faltan} excede={faltan === 1 ? 'Solo hay 1 por revisar.' : `Solo hay ${faltan} por revisar.`}
    contadores={[{ campo: 'aptas', nombre: 'Están bien', maximo: faltan }, { campo: 'danadas', nombre: 'Están dañadas', maximo: faltan }]}
    boton={total => total ? `Anotar ${cuantas(total, 'revisada', 'revisadas')}` : 'Anotar las revisadas'} alEnviar={(cuerpo, total) => enviar('inspecciones', { revision, ...cuerpo }, total)}>
    <p className="text-base">{faltan === 1 ? 'Hay 1' : `Hay ${faltan}`} de {enFrase(datos.fila.articulo)} sin revisar. ¿Cómo están?</p>
  </FormularioCantidades>;
}

function NoCuadran(datos) {
  const { escritura, enviar } = useBodega(datos, 'diferencia', 'Avisar que no cuadran las cuentas',
    (cuerpo, _, cuantasSon, lugar) => ({ titulo: `Se avisó a Administración una diferencia de ${cuantasSon}`, detalle: `En ${lugar}: ${conPunto(cuerpo.descripcion)}` }));
  return <FormularioCantidades escritura={escritura} contadores={[{ campo: 'cantidad', nombre: '¿Cuántas de diferencia?' }]}
    texto={{ campo: 'descripcion', nombre: '¿Qué encontraste?', indicacion: 'Escribe qué encontraste', falta: 'Escribe qué encontraste.', maximo: 240 }}
    boton={() => 'Avisar a Administración'} alEnviar={(cuerpo, total) => enviar('diferencias', cuerpo, total)}>
    <p className="text-base">Si cuentas y no da lo mismo que aquí, déjalo anotado. Las cifras no cambian: Administración decide la corrección.</p>
  </FormularioCantidades>;
}
