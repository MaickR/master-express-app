import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Boxes, MapPin, Package, Plus, ScrollText, Shirt, TriangleAlert } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { CampoCantidad } from '@/shared/components/campo-numerico';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { nombrePrenda, tallaEnFrase } from './armar-pedido';
import { esquemas, paginaDe, tiposMovimiento } from './bodega-piezas';
import { CANTIDAD_MAXIMA } from './cliente-taller';
import { contratos, FalloAlGuardar, useAdminTaller, useGuardar, Vacio } from './cliente-pedidos';
import { TablaMovimientos } from './historial-taller';
import { Lugares } from './lugares-taller';
import { AvisoConsulta, control, ErrorCampo, etiqueta, OpcionesClaras, primario, secundario } from './piezas-taller';

const VISTAS = [
  { id: '', nombre: 'Prendas', icono: Shirt }, { id: 'paquetes', nombre: 'En los paquetes', icono: Package },
  { id: 'lugares', nombre: 'Lugares', icono: MapPin }, { id: 'movimientos', nombre: 'Entradas y salidas', icono: ScrollText },
];
const AYUDAS = { '': 'bodega-admin-taller', paquetes: 'prendas-de-paquetes', lugares: 'lugares-admin-taller', movimientos: 'movimientos-admin-taller' };

export default function BodegaAdminTaller({ actorId }) {
  const [parametros, fijar] = useSearchParams();
  const vista = VISTAS.some(({ id }) => id === parametros.get('vista')) ? parametros.get('vista') : '';
  const elegir = id => { const nuevos = new URLSearchParams(parametros); if (id) nuevos.set('vista', id); else nuevos.delete('vista'); fijar(nuevos); };
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Bodega" icono={Boxes} ayuda={<AyudaModulo id={AYUDAS[vista]} />} descripcion="Cuántas prendas hay, cuáles están pedidas y cuáles faltan por volver." />
    <SelectorVistas modo="vista" etiqueta="Secciones de la bodega" opciones={VISTAS} actual={vista} alElegir={elegir} />
    {vista === '' && <Prendas actorId={actorId} irALugares={() => elegir('lugares')} />}
    {vista === 'paquetes' && <PrendasDePaquetes actorId={actorId} />}
    {vista === 'lugares' && <Lugares actorId={actorId} />}
    {vista === 'movimientos' && <Movimientos actorId={actorId} />}
  </section>;
}

const manejo = prenda => prenda.material ? 'Material' : prenda.hace ? 'Se hace y se entrega' : prenda.vuelve ? 'Se presta y vuelve' : 'Llega hecha y se entrega';
const plano = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');

function Prendas({ actorId, irALugares }) {
  const consulta = useAdminTaller(actorId, 'bodega', contratos.bodega);
  const [q, buscar] = useState('');
  const [contando, contar] = useState(null);
  const [agregando, agregar] = useState(false);
  const { datos } = consulta;
  const filas = (datos?.data ?? []).filter(prenda => plano(nombrePrenda(prenda)).includes(plano(q.trim())));
  const { visibles, ...paginas } = usePaginas(filas, 10);
  const prenda = datos?.data.find(una => una.articulo_id === contando);
  return <>
    <div className="grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <label className={etiqueta} htmlFor="buscar-prenda">Prenda
        <input id="buscar-prenda" type="search" autoComplete="off" placeholder="Busca por nombre" className={control} value={q} onChange={evento => { buscar(evento.target.value); paginas.cambiar(1); }} /></label>
      <button type="button" className={primario} disabled={!datos} onClick={() => datos.lugares.length ? agregar(true) : irALugares()}><Plus aria-hidden="true" />{datos && !datos.lugares.length ? 'Crear primero un lugar' : 'Agregar prenda'}</button>
    </div>
    <AvisoConsulta consulta={consulta} />
    {datos && filas.length === 0 && <Vacio>{q ? 'No hay prendas con ese nombre.' : 'Todavía no hay prendas. Agrega la primera.'}</Vacio>}
    {visibles.length > 0 && <TablaAdaptable amplia etiqueta="Prendas de la bodega" columnas={[['Prenda'], ['Guardadas', true], ['Ya pedidas', true], ['Prestadas', true], ['Dañadas', true], ['']]}
      filas={visibles.map(fila => ({ ...fila, clave: fila.articulo_id }))} presentar={fila => [
        <div key="p"><strong className="block">{nombrePrenda(fila)}</strong><span className="font-normal text-muted-foreground">{manejo(fila)}{!fila.activa && ' · Ya no se usa'}</span>
          {!fila.contada && <span className="mt-1 block"><EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta contar</EstadoOperativo></span>}</div>,
        fila.contada ? fila.guardadas : '—', fila.pedidas, fila.prestadas, <span key="d">{fila.danadas}{fila.por_revisar > 0 && <span className="block text-sm font-normal text-muted-foreground">y {fila.por_revisar} por revisar</span>}</span>,
        <button key="b" type="button" className={secundario + ' w-full'} aria-label={`Corregir conteo de ${nombrePrenda(fila)}`} disabled={!fila.activa || fila.lugares.length === 0} onClick={() => contar(fila.articulo_id)}>Corregir conteo</button>,
      ]} />}
    {datos && <Paginador {...paginas} etiqueta="Páginas de prendas" />}
    {prenda && <Conteo key={prenda.articulo_id} actorId={actorId} prenda={prenda} cerrar={() => contar(null)} />}
    {agregando && <AgregarPrenda actorId={actorId} lugares={datos.lugares} cerrar={() => agregar(false)} />}
  </>;
}

/** No se cierra mientras no se sepa si quedó guardado. */
function Ventana({ titulo, descripcion, guardar, cerrar, children }) {
  return <Dialog open onOpenChange={abierta => { if (!abierta && !guardar.bloqueado) cerrar(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-auto rounded-lg [overflow-wrap:anywhere]">
      <DialogHeader className="text-left"><DialogTitle className="text-xl">{titulo}</DialogTitle><DialogDescription className="text-base text-foreground">{descripcion}</DialogDescription></DialogHeader>
      {children}
    </DialogContent>
  </Dialog>;
}

function Conteo({ actorId, prenda, cerrar }) {
  const base = useId();
  const [lugarId, elegirLugar] = useState(() => (prenda.lugares.find(lugar => lugar.contada) ?? prenda.lugares[0]).id);
  const [escrita, escribir] = useState('');
  const [error, fijarError] = useState('');
  const guardar = useGuardar(actorId, cerrar);
  const lugar = prenda.lugares.find(uno => uno.id === lugarId) ?? prenda.lugares[0];
  return <Ventana titulo="Contar de nuevo" guardar={guardar} cerrar={cerrar} descripcion={lugar.contada ? `Aquí dice ${lugar.guardadas}. Escribe las que hay de verdad.` : 'Todavía no se ha contado. Escribe cuántas hay.'}>
    <form noValidate className="grid gap-4 text-base" onSubmit={evento => {
      evento.preventDefault();
      if (escrita === '') { fijarError('Escribe cuántas hay. Si no hay ninguna, escribe 0.'); return; }
      if (Number(escrita) < lugar.separadas) { fijarError(`Hay ${lugar.separadas} separadas para una ceremonia. El conteo no puede ser menor.`); return; }
      guardar.enviar('bodega/conteos', { articulo_id: prenda.articulo_id, ubicacion_id: lugar.id, cantidad: Number(escrita), revision: lugar.revision });
    }}>
      {prenda.lugares.length > 1 && <label className={etiqueta} htmlFor={base + 'l'}>Lugar
        <select id={base + 'l'} className={control} value={lugar.id} disabled={guardar.bloqueado} onChange={evento => { elegirLugar(Number(evento.target.value)); fijarError(''); }}>{prenda.lugares.map(uno => <option key={uno.id} value={uno.id}>{uno.nombre}</option>)}</select></label>}
      <label className={etiqueta} htmlFor={base + 'c'}>{nombrePrenda(prenda)}
        <CampoCantidad id={base + 'c'} maximo={CANTIDAD_MAXIMA} placeholder="Escribe cuántas hay" className={control} value={escrita} disabled={guardar.bloqueado} aria-invalid={Boolean(error)} aria-describedby={error ? base + 'e' : undefined}
          onChange={evento => { escribir(evento.target.value); fijarError(''); guardar.olvidar(); }} /><ErrorCampo id={base + 'e'} texto={error} /></label>
      <FalloAlGuardar guardar={guardar} />
      <div className="acciones"><button type="button" className={secundario} disabled={guardar.bloqueado} onClick={cerrar}>Cancelar</button>
        <button type="submit" className={primario} disabled={guardar.bloqueado}>{guardar.ocupado ? 'Guardando…' : 'Guardar conteo'}</button></div>
    </form>
  </Ventana>;
}

const CLASES = [['presta', 'Se presta y vuelve', 'Como una toga o un birrete.'], ['hace', 'La hace Taller', 'Como una estola. Se queda con ella el graduando.'], ['llega', 'Llega hecha', 'Se compra lista y se queda con ella el graduando.']];
const TALLAS = ['S', 'M', 'L', 'XL'];

function AgregarPrenda({ actorId, lugares, cerrar }) {
  const base = useId();
  const [nombre, fijarNombre] = useState('');
  const [clase, fijarClase] = useState('');
  const [lugar, fijarLugar] = useState(lugares.length === 1 ? String(lugares[0].id) : '');
  const [conTallas, fijarConTallas] = useState(false);
  const [unica, fijarUnica] = useState('');
  const [tallas, fijarTallas] = useState(() => TALLAS.map((talla, clave) => ({ clave, talla, cantidad: '' })));
  const [errores, fijarErrores] = useState({});
  const guardar = useGuardar(actorId, cerrar);
  const cambiar = (clave, cambio) => { fijarTallas(antes => antes.map(una => una.clave === clave ? { ...una, ...cambio } : una)); fijarErrores({}); guardar.olvidar(); };
  function enviar(evento) {
    evento.preventDefault();
    const faltan = {};
    if (!nombre.trim()) faltan.nombre = 'Escribe el nombre de la prenda.';
    if (!clase) faltan.clase = 'Elige cómo se maneja.';
    if (!lugar) faltan.lugar = 'Elige dónde se guarda.';
    if (!conTallas && unica === '') faltan.unica = 'Escribe cuántas hay. Si no hay ninguna, escribe 0.';
    if (conTallas) for (const una of tallas) {
      if (!una.talla.trim()) faltan['t' + una.clave] = 'Escribe la talla o quítala.';
      else if (una.cantidad === '') faltan['t' + una.clave] = `Escribe cuántas hay de talla ${una.talla.trim()}, o 0 si no hay.`;
    }
    fijarErrores(faltan);
    if (Object.keys(faltan).length) return;
    guardar.enviar('prendas', { nombre: nombre.trim(), clase, ubicacion_id: Number(lugar), tallas: conTallas
      ? tallas.map(una => ({ talla: /^talla /i.test(una.talla.trim()) ? una.talla.trim() : 'Talla ' + una.talla.trim(), cantidad: Number(una.cantidad) })) : [{ talla: null, cantidad: Number(unica) }] });
  }
  const quieto = guardar.bloqueado;
  return <Ventana titulo="Agregar una prenda" descripcion="Quedará en la bodega y se podrá pedir para una ceremonia." guardar={guardar} cerrar={cerrar}>
    <form noValidate className="grid gap-5 text-base" onSubmit={enviar}>
      <label className={etiqueta} htmlFor={base + 'n'}>Nombre
        <input id={base + 'n'} className={control} maxLength={120} autoComplete="off" placeholder="Escribe el nombre y el color" value={nombre} disabled={quieto} aria-invalid={Boolean(errores.nombre)} aria-describedby={errores.nombre ? base + 'ne' : undefined}
          onChange={evento => { fijarNombre(evento.target.value); fijarErrores({}); guardar.olvidar(); }} /><ErrorCampo id={base + 'ne'} texto={errores.nombre} /></label>
      <OpcionesClaras id={base + 'clase'} nombre={base + 'clase'} titulo="¿Cómo se maneja?" opciones={CLASES} valor={clase} alCambiar={valor => { fijarClase(valor); fijarErrores({}); }} error={errores.clase} className="" />
      {lugares.length > 1 && <label className={etiqueta} htmlFor={base + 'l'}>¿Dónde se guarda?
        <select id={base + 'l'} className={control} value={lugar} disabled={quieto} aria-invalid={Boolean(errores.lugar)} onChange={evento => { fijarLugar(evento.target.value); fijarErrores({}); }}>
          <option value="">Elige un lugar</option>{lugares.map(uno => <option key={uno.id} value={uno.id}>{uno.nombre}</option>)}</select><ErrorCampo id={base + 'le'} texto={errores.lugar} /></label>}
      <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border p-3 font-semibold has-[:checked]:border-primary has-[:checked]:bg-muted">
        <input type="checkbox" className="size-6 shrink-0 accent-primary" checked={conTallas} disabled={quieto} onChange={evento => { fijarConTallas(evento.target.checked); fijarErrores({}); }} />Viene por tallas</label>
      {conTallas ? <fieldset className="grid gap-3"><legend className="mb-2 font-semibold">¿Cuántas hay de cada talla?</legend>
        {tallas.map(una => <div key={una.clave} className="grid gap-2">
          <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-end gap-2">
            <label className={etiqueta}>Talla<input className={control} maxLength={70} autoComplete="off" placeholder="Escribe la talla" value={una.talla} disabled={quieto} onChange={evento => cambiar(una.clave, { talla: evento.target.value })} /></label>
            <label className={etiqueta}>Cuántas hay<CampoCantidad maximo={CANTIDAD_MAXIMA} className={control} placeholder="Cantidad" value={una.cantidad} disabled={quieto} aria-label={'Cuántas hay de talla ' + una.talla} aria-invalid={Boolean(errores['t' + una.clave])}
              onChange={evento => cambiar(una.clave, { cantidad: evento.target.value })} /></label>
            <button type="button" className={secundario + ' !min-h-11 px-3'} disabled={quieto || tallas.length === 1} aria-label={'Quitar la talla ' + tallaEnFrase(una.talla)} onClick={() => { fijarTallas(antes => antes.filter(otra => otra.clave !== una.clave)); fijarErrores({}); }}>Quitar</button></div>
          <ErrorCampo texto={errores['t' + una.clave]} />
        </div>)}
        <button type="button" className={secundario} disabled={quieto || tallas.length >= 30} onClick={() => fijarTallas(antes => [...antes, { clave: Math.max(...antes.map(una => una.clave)) + 1, talla: '', cantidad: '' }])}><Plus aria-hidden="true" />Agregar otra talla</button></fieldset>
        : <label className={etiqueta} htmlFor={base + 'u'}>¿Cuántas hay?
          <CampoCantidad id={base + 'u'} maximo={CANTIDAD_MAXIMA} className={control} placeholder="Escribe cuántas hay" value={unica} disabled={quieto} aria-invalid={Boolean(errores.unica)} onChange={evento => { fijarUnica(evento.target.value); fijarErrores({}); guardar.olvidar(); }} />
          <ErrorCampo texto={errores.unica} /></label>}
      {Object.keys(errores).length > 0 && <p role="alert">Falta un dato. Está marcado arriba.</p>}
      <FalloAlGuardar guardar={guardar} />
      <div className="acciones"><button type="button" className={secundario} disabled={quieto} onClick={cerrar}>Cancelar</button>
        <button type="submit" className={primario} disabled={quieto}>{guardar.ocupado ? 'Guardando…' : 'Agregar prenda'}</button></div>
    </form>
  </Ventana>;
}

/** Qué prenda es cada producto de un paquete. Con eso se sabe quién la compró. */
function PrendasDePaquetes({ actorId }) {
  const consulta = useAdminTaller(actorId, 'componentes', contratos.componentes);
  const guardar = useGuardar(actorId);
  const [soloFaltan, fijarSoloFaltan] = useState(false);
  const { datos } = consulta;
  const faltan = datos?.data.filter(uno => !uno.definida).length ?? 0;
  const { visibles, ...paginas } = usePaginas((datos?.data ?? []).filter(uno => !soloFaltan || !uno.definida), 10);
  return <>
    <p className="rounded-xl border bg-card p-4 text-base">Di qué productos de los paquetes son prendas. Al armar un pedido sabrás quién las compró y podrás marcarlas de una vez.</p>
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <Vacio>Todavía no hay paquetes con productos.</Vacio>}
    {datos?.data.length > 0 && <SelectorVistas etiqueta="Qué productos ver" actual={soloFaltan ? 'faltan' : ''} alElegir={id => { fijarSoloFaltan(id === 'faltan'); paginas.cambiar(1); }}
      opciones={[{ id: '', nombre: 'Todos', icono: Package, cantidad: datos.data.length }, { id: 'faltan', nombre: 'Por decir', icono: Shirt, cantidad: faltan }]} />}
    <FalloAlGuardar guardar={guardar} />
    {soloFaltan && faltan === 0 && datos && <Vacio>Ya dijiste qué es cada producto.</Vacio>}
    {visibles.length > 0 && <ul className="divide-y rounded-xl border bg-card text-base">{visibles.map(uno => <li key={uno.clave} className="grid items-center gap-3 p-4 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0"><h2 className="font-semibold">{uno.componente}</h2><p className="text-muted-foreground">Paquete {uno.paquete}{!uno.activo && ' · Ya no se vende'}</p>
        {!uno.definida && <span className="mt-1 block"><EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta decir qué es</EstadoOperativo></span>}</div>
      <select className={control} aria-label={`Qué es ${uno.componente} del paquete ${uno.paquete}`} disabled={guardar.bloqueado} value={!uno.definida ? '' : uno.familia ?? 'no'}
        onChange={evento => guardar.enviar('componentes', { paquete_id: uno.paquete_id, componente: uno.componente, familia: evento.target.value === 'no' ? null : evento.target.value }, 'Puedes cambiarlo cuando quieras.')}>
        {!uno.definida && <option value="">Elige qué es</option>}<option value="no">No es una prenda</option>
        {datos.prendas.map(prenda => <option key={prenda.familia} value={prenda.familia}>{prenda.nombre}</option>)}
        {uno.familia && !datos.prendas.some(prenda => prenda.familia === uno.familia) && <option value={uno.familia}>Una prenda que ya no se usa</option>}</select>
    </li>)}</ul>}
    {datos && <Paginador {...paginas} etiqueta="Páginas de productos" />}
  </>;
}

function Movimientos({ actorId }) {
  const [filtros, fijar] = useState({ tipo: '', page: 1 });
  const consulta = useAdminTaller(actorId, 'inventario/movimientos', esquemas.movimientos, filtros);
  const { datos } = consulta;
  const rango = datos ? paginaDe(datos.meta) : null;
  return <>
    <label className={etiqueta + ' max-w-sm'} htmlFor="tipo-supervision">Qué pasó
      <select id="tipo-supervision" className={control} value={filtros.tipo} onChange={evento => fijar({ tipo: evento.target.value, page: 1 })}>
        <option value="">Todo</option>{Object.entries(tiposMovimiento).map(([valor, nombre]) => <option key={valor} value={valor}>{nombre}</option>)}</select></label>
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <Vacio>{filtros.tipo ? 'No hay nada con ese filtro.' : 'Todavía no hay nada anotado.'}</Vacio>}
    {datos?.data.length > 0 && <TablaMovimientos filas={datos.data} />}
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} total={datos.meta.total} desde={rango.desde} hasta={rango.hasta} etiqueta="Páginas de entradas y salidas" cambiar={page => fijar({ ...filtros, page })} />}
  </>;
}
