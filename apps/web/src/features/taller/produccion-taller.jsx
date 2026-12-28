import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, Factory, Shirt } from 'lucide-react';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo, GrupoEtiquetas } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { datosAutorizados, useTaller } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { filtrosConCantidad } from './filtros-produccion';
import { accionDe, avance, AvisoConsulta, Barra, CifrasPrendas, control, nombreArticulo, nombreCampo, primario, primarioTarjeta, secundario, secundarioTarjeta } from './piezas-taller';
import { useRegreso } from './regreso-taller';

const camposPrenda = ['color', 'talla', 'medida_prenda', 'bordado', 'texto'];

/** Situación de un trabajo en una palabra. La comparte la supervisión de Administración. */
export function SituacionTrabajo({ trabajo }) {
  const { pendientes, confirmadas } = trabajo.saldos;
  if (trabajo.situacion === 'cancelada') return <EstadoOperativo tono="error">Ceremonia cancelada</EstadoOperativo>;
  if (trabajo.situacion === 'realizada') return <EstadoOperativo>Ya pasó</EstadoOperativo>;
  return <EstadoOperativo tono={pendientes > 0 ? 'info' : 'exito'}>{pendientes > 0 ? `${pendientes === 1 ? 'Falta' : 'Faltan'} ${pendientes} de ${confirmadas}` : 'Todo terminado'}</EstadoOperativo>;
}

export function AvisosTrabajo({ trabajo }) {
  const vigente = trabajo.situacion === 'vigente';
  const pendiente = vigente && trabajo.saldos.pendientes > 0;
  return <GrupoEtiquetas className="mt-4">
    {pendiente && trabajo.plazo_estado === 'vencido' && <EstadoOperativo tono="aviso">Ya pasó la fecha</EstadoOperativo>}
    {pendiente && trabajo.estimacion.riesgo_jornadas > 0 && <EstadoOperativo tono="aviso">Puede no alcanzar el tiempo</EstadoOperativo>}
    {vigente && trabajo.cambios.length > 0 && <EstadoOperativo tono="aviso">Algo cambió</EstadoOperativo>}
    {pendiente && trabajo.estimacion.estado !== 'calculada' && <EstadoOperativo>Falta calcular el tiempo</EstadoOperativo>}
  </GrupoEtiquetas>;
}

export function ColaProduccion({ actorId, filtros, alAbrir, alFiltrar, alPaginar, titulo, volvioDe }) {
  const consulta = useTaller(actorId, 'produccion', filtros, true);
  const datos = datosAutorizados(consulta);
  const opciones = filtrosConCantidad(datos?.conteos);
  const elegido = opciones.find(({ id }) => id === (filtros.vista || '')) ?? opciones[0];
  useRegreso(volvioDe && 'abrir-trabajo-' + volvioDe, Boolean(datos));
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Producción" icono={Factory} ayuda={<AyudaModulo id="produccion-taller" />}
      descripcion="Todas las prendas que se preparan. Primero lo que falta terminar y es para antes." acciones={<button type="button" className={secundario} onClick={() => alFiltrar({ vista: 'articulos', trabajo: '', q: '', pagina: '' })}>Artículos</button>} />
    <CifrasPrendas datos={datos?.prendas} ambito={filtros.q ? `en lo que buscaste («${filtros.q}»)` : 'para tus ceremonias de hoy y las que vienen'} />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); alFiltrar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' }); }}>
      <label className="!text-base" htmlFor="buscar-produccion">Institución, ceremonia o prenda
        <input id="buscar-produccion" name="q" type="search" placeholder="Ejemplo: toga, Colegio San José" defaultValue={filtros.q || ''} className={control} autoComplete="off" />
      </label>
      <button type="submit" className={primario}>Buscar</button>
    </form>
    <div className="grid gap-3">
      <SelectorVistas etiqueta="Qué trabajos ver" opciones={opciones} actual={elegido.id} alElegir={vista => alFiltrar({ vista, pagina: '' })} />
      <p key={elegido.id} role="status" className="aparece text-base text-muted-foreground">{elegido.explica}</p>
    </div>
    <AvisoConsulta consulta={consulta} />
    {datos?.total === 0 && <p className="rounded-xl border bg-card p-4 text-base">No hay trabajos en este grupo.</p>}
    <div key={elegido.id + datos?.current_page} className="aparece grid gap-3 lg:grid-cols-2">{datos?.data.map(trabajo => {
      const prisa = trabajo.situacion === 'vigente' && trabajo.saldos.pendientes > 0 && (trabajo.estimacion.riesgo_jornadas > 0 || trabajo.plazo_estado === 'vencido');
      const accion = accionDe(trabajo);
      return <article key={trabajo.id} className={'flex flex-col rounded-xl border bg-card p-4 text-base ' + (prisa ? 'border-aviso' : '')}>
        <EncabezadoTarjeta estado={<SituacionTrabajo trabajo={trabajo} />}>
          <h2 className="font-heading text-xl font-semibold">{nombreArticulo(trabajo)}</h2>
          {trabajo.articulo && <p className="text-muted-foreground">{trabajo.finalidad}</p>}
        </EncabezadoTarjeta>
        <p className="mt-2 break-words">{trabajo.ceremonia} · {trabajo.institucion}</p>
        <p className="mt-1 font-semibold">{trabajo.plazo ? `Para el ${fechaColombiana(trabajo.plazo)}` : `La ceremonia es el ${fechaColombiana(trabajo.fecha_ceremonia)}`}</p>
        <div className="mt-3 grid gap-2">
          <Barra listas={trabajo.saldos.listas} total={trabajo.saldos.confirmadas ?? 0} />
          <p>{avance(trabajo.saldos)}</p>
        </div>
        <AvisosTrabajo trabajo={trabajo} />
        {trabajo.avisos.map(aviso => <p key={aviso.id} className="mt-3 flex items-start gap-2"><AlertTriangle className="mt-1 size-4 shrink-0" aria-hidden="true" />Falta material: {aviso.texto}</p>)}
        <div className="mt-auto pt-4"><button type="button" id={'abrir-trabajo-' + trabajo.id} className={primarioTarjeta} aria-label={accion + ' · ' + trabajo.finalidad + ' · ' + trabajo.ceremonia} onClick={() => alAbrir(trabajo.id)}>{accion}</button></div>
      </article>;
    })}</div>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de producción" cambiar={alPaginar} />}
  </>;
}

// ---------------------------------------------------------------- Artículos

function FilaArticulo({ actorId, articulo }) {
  const estado = useEscritura(actorId, 'articulo-' + articulo.id, 'estado', articulo.activo ? 'Desactivar un artículo' : 'Activar un artículo');
  return <div className="flex h-full flex-col rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={articulo.activo ? 'exito' : 'neutro'}>{articulo.activo ? 'Activo' : 'Inactivo'}</EstadoOperativo>}>
      <p className="font-semibold">{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</p>
      <p className="text-base">Referencia {articulo.referencia} · {articulo.unidad}</p>
    </EncabezadoTarjeta>
    <p className="text-base">{articulo.campos.map(campo => nombreCampo(campo)).join(', ') || 'Sin datos adicionales'}</p>
    <div className="mt-auto pt-4"><button type="button" className={secundarioTarjeta} disabled={estado.ocupada} onClick={() => void estado.enviar.mutate({ ruta: '/api/taller/articulos/' + articulo.id + '/estado', cuerpo: { revision: articulo.revision, activo: !articulo.activo }, contexto: resumirContexto(articulo.nombre, articulo.referencia) })}>{articulo.activo ? 'Desactivar' : 'Activar'}</button></div>
    <Recuperacion escritura={estado} />
  </div>;
}

const modalidades = {
  personalizado: ['Personalizado', 'Se elabora para una persona, con bordado o medida propios.'],
  elaborado: ['Elaborado', 'Se fabrica en Taller y sirve para cualquiera.'],
  reutilizable: ['Reutilizable', 'Se presta y vuelve después de la ceremonia.'],
  consumible: ['Consumible', 'Material que se gasta al trabajar.'],
  terminado: ['Terminado', 'Llega listo y se entrega.'],
};

export function ArticulosPreparacion({ actorId, titulo, alVolver }) {
  const [busqueda, fijarBusqueda] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useTaller(actorId, 'articulos', { q: busqueda, estado: 'todos', page: String(pagina) }, true);
  const [creando, fijarCreando] = useState(false);
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className={secundario} onClick={alVolver}><ArrowLeft aria-hidden="true" />Volver a Producción</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Artículos" icono={Shirt} ayuda={<AyudaModulo id="articulos-taller" />}
      descripcion="La referencia identifica la prenda. Un artículo inactivo conserva el trabajo ya hecho."
      acciones={<button type="button" className={primario} aria-expanded={creando} onClick={() => fijarCreando(valor => !valor)}>Nuevo artículo</button>} />
    <NuevoArticulo actorId={actorId} abierto={creando} alGuardar={() => fijarCreando(false)} />
    <form className="panel-busqueda" onSubmit={evento => { evento.preventDefault(); fijarBusqueda(String(new FormData(evento.currentTarget).get('q') ?? '').trim()); fijarPagina(1); }}>
      <label htmlFor="buscar-articulo">Nombre o referencia<input id="buscar-articulo" name="q" type="search" placeholder="Ejemplo: toga azul" className={control} /></label>
      <button type="submit" className={secundario}>Buscar</button>
    </form>
    <AvisoConsulta consulta={consulta} />
    <ul className="grid gap-2 lg:grid-cols-2">{datos?.data.map(articulo => <li key={articulo.id}><FilaArticulo actorId={actorId} articulo={articulo} /></li>)}</ul>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de artículos" cambiar={fijarPagina} />}
  </>;
}

function NuevoArticulo({ actorId, abierto, alGuardar }) {
  const escritura = useEscritura(actorId, 'catalogo', 'crear', 'Crear un artículo');
  const [modalidad, fijarModalidad] = useState('');
  const [error, fijarError] = useState('');
  const formularioRef = useRef(null);
  useEffect(() => { if (abierto) formularioRef.current?.querySelector('input')?.focus(); }, [abierto]);
  useEffect(() => { if (escritura.recibo) { formularioRef.current?.reset(); fijarModalidad(''); fijarError(''); alGuardar(); } }, [escritura.recibo]);
  // * Cerrado se oculta sin desmontarse: lo escrito y la recuperación de un envío dudoso se conservan.
  return <form ref={formularioRef} hidden={!abierto && !escritura.incierta} className="grid gap-5 rounded-xl border-2 border-primary/40 bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    if (!modalidad) { fijarError('Elige cómo se maneja.'); return; }
    const formulario = new FormData(evento.currentTarget);
    const campos = camposPrenda.filter(campo => formulario.get(campo) === 'on');
    const nombre = String(formulario.get('nombre') ?? '');
    const referencia = String(formulario.get('referencia') ?? '');
    void escritura.enviar.mutate({ ruta: '/api/taller/articulos', cuerpo: {
      nombre, referencia, variante: String(formulario.get('variante') ?? ''), unidad_base: String(formulario.get('unidad') ?? 'pieza'),
      modalidad, campos,
    }, contexto: resumirContexto(nombre, referencia) });
  }}>
    <h2 className="font-heading text-lg font-semibold">Nuevo artículo</h2>
    <label className="grid gap-2 text-base font-semibold" htmlFor="nombre-articulo">Nombre<input id="nombre-articulo" placeholder="Ejemplo: Toga" name="nombre" className={control} required /></label>
    <label className="grid gap-2 text-base font-semibold" htmlFor="referencia-articulo">Referencia<input id="referencia-articulo" placeholder="Ejemplo: TOG-AZU" name="referencia" className={control} required /></label>
    <label className="grid gap-2 text-base font-semibold" htmlFor="variante-articulo">Variante<input id="variante-articulo" placeholder="Ejemplo: azul, talla M" name="variante" className={control} /></label>
    <label className="grid gap-2 text-base font-semibold" htmlFor="unidad-articulo">Unidad<input id="unidad-articulo" placeholder="Ejemplo: pieza" name="unidad" className={control} defaultValue="pieza" required /></label>
    <label className="grid gap-2 text-base font-semibold" htmlFor="modalidad-articulo">Cómo se maneja
      <select id="modalidad-articulo" className={control} value={modalidad} aria-invalid={Boolean(error)} aria-describedby="ayuda-modalidad"
        onChange={evento => { fijarModalidad(evento.target.value); fijarError(''); }}>
        <option value="">Elige cómo se maneja</option>
        {Object.entries(modalidades).map(([valor, [etiqueta]]) => <option key={valor} value={valor}>{etiqueta}</option>)}
      </select>
      <span id="ayuda-modalidad" className={error ? 'text-error' : 'font-normal text-muted-foreground'}>{error || modalidades[modalidad]?.[1] || 'Define cómo entra, sale y vuelve del inventario.'}</span>
    </label>
    <fieldset className="flex flex-wrap gap-3"><legend className="mb-2 text-base font-semibold">Qué datos lleva</legend>
      {camposPrenda.map(campo => <label key={campo} className="flex min-h-11 items-center gap-2"><input type="checkbox" name={campo} className="size-6" />{nombreCampo(campo)}</label>)}
    </fieldset>
    <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Registrando…' : 'Crear artículo'}</button>
    <Recuperacion escritura={escritura} />
  </form>;
}
