import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { soloCantidad } from '@/shared/utils/numeros-escritos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { datosAutorizados, useTaller, validarCantidad } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import {
  accionDe, avance, AvisoConsulta, Barra, CamposEspecificacion, CifrasPrendas, cifraValida, comoSale, control, enCifra, enFrase, ErrorCampo, etiqueta,
  Guardado, nombreArticulo, OpcionesClaras, primarioTarjeta, secundario, secundarioTarjeta, seHizo, sumarPrendas, textoEspecificacion,
} from './piezas-taller';
import { useLlegada, useRegreso } from './regreso-taller';

const decisiones = [
  ['confirmado', 'Sí se necesita', 'Suma en las cifras de la ceremonia.'],
  ['por_definir', 'Todavía no sé', 'Queda anotada para decidirla después. No suma.'],
  ['no_requerido', 'No se necesita', 'Queda anotado que esta ceremonia no la lleva.'],
];
const gruposPrendas = [{ estado: 'por_definir', titulo: 'Falta decidir' }, { estado: 'confirmado' }, { estado: 'no_requerido', titulo: 'No se necesitan' }];

function SelectorArticulo({ actorId, id, elegido, alElegir }) {
  const [buscar, fijarBuscar] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const consulta = useTaller(actorId, 'articulos', { estado: 'activos', q: buscar, page: String(pagina) }, true);
  const datos = datosAutorizados(consulta);
  const filas = datos?.data ?? [];
  const visible = elegido?.id && !filas.some(item => item.id === elegido.id) ? [elegido, ...filas] : filas;
  return <div className="grid gap-4">
    <div className="grid gap-5 lg:grid-cols-2">
      <label className={etiqueta + ' content-start'} htmlFor={'buscar-' + id}>Buscar la prenda
        <input id={'buscar-' + id} type="search" placeholder="Busca por nombre" className={control} value={buscar} autoComplete="off" onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
      </label>
      <label className={etiqueta + ' content-start'} htmlFor={id}>¿Cuál prenda?
        <select id={id} name="articulo" className={control} value={elegido?.id ?? ''} onChange={evento => {
          const siguiente = evento.target.value ? Number(evento.target.value) : null;
          alElegir(visible.find(item => item.id === siguiente) ?? null);
        }}>
          <option value="" className="texto-indicacion">Elige la prenda</option>
          {visible.map(articulo => <option key={articulo.id} value={articulo.id}>{articulo.nombre}{articulo.variante ? ` · ${articulo.variante}` : ''}</option>)}
        </select>
      </label>
    </div>
    <p className="text-base text-muted-foreground">Si no aparece, agrégala primero en Bodega, en la pestaña «Prendas».</p>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de prendas para elegir" cambiar={fijarPagina} />}
    <AvisoConsulta consulta={consulta} />
  </div>;
}

function CampoQuien({ id, responsables, ...campo }) {
  return <label className={etiqueta} htmlFor={id}>Quién se encarga
    <select id={id} className={control} {...campo}><option value="">Todavía nadie</option>{responsables.map(persona => <option key={persona.id} value={persona.id}>{persona.nombre}</option>)}</select>
  </label>;
}

/** Qué prendas lleva la ceremonia: cuántas, para cuándo y quién. */
export function PreparacionCeremonia({ actorId, ceremoniaId, ceremonia, cifra, alElegirCifra, abrirId, volvioDe, alAbrirTrabajo }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/necesidades', {}, true);
  const responsables = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/responsables', {}, true);
  const datos = datosAutorizados(consulta);
  const personas = datosAutorizados(responsables)?.data ?? [];
  const cancelada = ceremonia.estado === 'cancelado';
  // * Una sola edición abierta a la vez: lo demás se lee.
  const [abierta, fijarAbierta] = useState(cancelada ? null : Number(abrirId) || null);
  useLlegada(abrirId && 'prenda-' + abrirId);
  useRegreso(volvioDe && 'abrir-trabajo-' + volvioDe, Boolean(datos));
  const filas = datos?.data ?? [];
  const actual = cifraValida(cifra);
  const visibles = cancelada || actual === 'total' ? filas : filas.filter(fila => enCifra(fila, actual));
  const porDecidir = filas.filter(fila => fila.estado_necesidad === 'por_definir').length;
  return <section className="grid gap-4" aria-labelledby="titulo-necesidades">
    <h2 id="titulo-necesidades" className="scroll-mt-20 font-heading text-xl font-semibold">Qué prendas</h2>
    {!cancelada && filas.length > 0 && <CifrasPrendas datos={sumarPrendas(filas)} actual={actual} alElegir={id => alElegirCifra(id === 'total' ? '' : id)} ambito="para esta ceremonia" />}
    <AvisoConsulta consulta={consulta} />
    {!cancelada && <button type="button" className={secundario + ' sm:justify-self-start'} aria-expanded={abierta === 'nueva'} onClick={() => fijarAbierta(previa => previa === 'nueva' ? null : 'nueva')}>
      {abierta !== 'nueva' && <Plus aria-hidden="true" />}{abierta === 'nueva' ? 'Cerrar sin guardar' : 'Agregar una prenda'}</button>}
    {abierta === 'nueva' && <NuevaPrenda actorId={actorId} ceremoniaId={ceremoniaId} ceremonia={ceremonia.nombre} responsables={personas} alGuardar={() => fijarAbierta(null)} />}
    {!cancelada && porDecidir > 0 && actual === 'total' && <p role="status" className="rounded-lg border border-aviso bg-aviso-suave p-3 text-base">{porDecidir === 1 ? 'Falta decidir 1 prenda.' : `Falta decidir ${porDecidir} prendas.`} Mientras no se decida, no suma en las cifras.</p>}
    {datos && abrirId && !filas.some(fila => String(fila.id) === abrirId) && <p role="alert" className="rounded-lg border border-error p-4 text-base">Esa prenda ya no está en esta ceremonia o no tienes permiso para verla.</p>}
    {datos && filas.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">Esta ceremonia todavía no tiene prendas anotadas.{!cancelada && ' Toca «Agregar una prenda» para empezar.'}</p>}
    {filas.length > 0 && visibles.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">No hay prendas en este grupo.</p>}
    <div key={actual} className="aparece grid gap-5">{gruposPrendas.map(({ estado, titulo }) => {
      const grupo = visibles.filter(fila => fila.estado_necesidad === estado);
      return grupo.length > 0 && <div key={estado} className="grid gap-3">
        {titulo && <h3 className="text-lg font-semibold">{titulo}</h3>}
        <ul className="grid gap-3 lg:grid-cols-2">{grupo.map(fila => <li key={fila.id} className={abierta === fila.id ? 'lg:col-span-2' : ''}>
          <Prenda actorId={actorId} fila={fila} responsables={personas} abierta={!cancelada && abierta === fila.id} alAbrirTrabajo={alAbrirTrabajo}
            alAlternar={abrir => fijarAbierta(abrir ? fila.id : null)} />
        </li>)}</ul>
      </div>;
    })}</div>
  </section>;
}

function articuloDe(fila) {
  return fila.articulo_id ? { id: fila.articulo_id, nombre: fila.articulo || 'Prenda', variante: fila.variante, campos: fila.campos } : null;
}

function valoresPrenda(fila) {
  return {
    estado: fila.estado_necesidad, cantidad: fila.saldos.confirmadas === null ? '' : String(fila.saldos.confirmadas),
    plazo: fila.plazo ?? '', responsable: fila.responsable_id === null ? '' : String(fila.responsable_id), causa: '',
    especificacion: fila.especificacion ?? {}, cambiarEspecificacion: false, articulo: articuloDe(fila),
  };
}

const estados = {
  no_requerido: { tono: 'neutro', nombre: 'No se necesita' },
  por_definir: { tono: 'aviso', nombre: 'Falta decidir' },
};

function EstadoPrenda({ fila }) {
  if (fila.estado_necesidad === 'confirmado' && fila.situacion === 'vigente') {
    if (fila.de_bodega) return <EstadoOperativo>Sale de la bodega</EstadoOperativo>;
    const { pendientes } = fila.saldos;
    return <EstadoOperativo tono={pendientes > 0 ? 'info' : 'exito'}>{pendientes === 0 ? 'Terminadas' : pendientes === 1 ? 'Falta 1' : `Faltan ${pendientes}`}</EstadoOperativo>;
  }
  if (fila.estado_necesidad === 'confirmado') return <EstadoOperativo>Se {fila.saldos.confirmadas === 1 ? 'necesitaba' : 'necesitaban'} {fila.saldos.confirmadas}</EstadoOperativo>;
  const { tono, nombre } = estados[fila.estado_necesidad];
  return <EstadoOperativo tono={fila.situacion === 'vigente' ? tono : 'neutro'}>{nombre}</EstadoOperativo>;
}

const nombreElegido = articulo => articulo ? [articulo.nombre, articulo.variante].filter(Boolean).join(' ') : '';

/** Título y detalle del aviso según lo que se decidió. */
function queQuedo(estado, cantidad, articulo, finalidad, ceremonia) {
  const donde = `Para «${finalidad}», en «${ceremonia}».`;
  if (estado === 'cambio') return { titulo: `Se cambió ${enFrase(articulo)}: ahora ${cantidad === 1 ? 'se necesita 1' : `se necesitan ${cantidad}`}`, detalle: donde };
  if (estado === 'confirmado') return { titulo: seHizo(cantidad, 'Se pidió', 'Se pidieron', articulo), detalle: donde };
  if (estado === 'no_requerido') return { titulo: `Se anotó que no se necesita ${articulo ? enFrase(articulo) : `«${finalidad}»`}`, detalle: `En «${ceremonia}».` };
  return { titulo: `Se anotó «${finalidad}» para decidir después`, detalle: `En «${ceremonia}».` };
}

function Dato({ nombre, children }) {
  return <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-t py-2 text-base"><dt className="text-muted-foreground">{nombre}</dt><dd className="font-semibold">{children}</dd></div>;
}

/**
 * Corrige o decide una prenda. La edición abierta no se descarta si otra persona cambia la revisión:
 * se avisa y el guardado se comprueba contra la revisión en que se basó la edición.
 */
function Prenda({ actorId, fila, responsables, abierta, alAlternar, alAbrirTrabajo }) {
  const escritura = useEscritura(actorId, fila.id, 'necesidad', 'Guardar los datos de una prenda');
  const [valores, fijarValores] = useState(() => valoresPrenda(fila));
  const [base, fijarBase] = useState(fila.revision);
  const [editado, fijarEditado] = useState(false);
  const [errores, fijarErrores] = useState({});
  const confirmada = fila.estado_necesidad === 'confirmado';
  const propia = escritura.recibo?.trabajo?.revision === fila.revision;
  const cambioExterno = fila.revision !== base && editado && !propia;
  const cargar = datos => { fijarValores(valoresPrenda(datos)); fijarBase(datos.revision); fijarEditado(false); fijarErrores({}); };
  useEffect(() => {
    if (fila.revision !== base && (!editado || propia)) cargar(fila);
  }, [fila.revision, propia]);
  const cambiar = cambios => {
    // * Una constancia anterior no se muestra junto a una edición nueva.
    escritura.olvidar();
    fijarValores(actual => ({ ...actual, ...cambios }));
    // * El error se retira al corregir ese dato; los demás siguen marcados.
    fijarErrores(actual => ({ ...actual, ...Object.fromEntries(Object.keys(cambios).map(campo => [campo === 'articulo' ? 'articulo_id' : campo, ''])) }));
    fijarEditado(true);
  };
  const piso = fila.saldos.en_elaboracion + fila.saldos.listas + (fila.individual?.por_hacer ?? 0);
  const servidor = escritura.campos ?? {};
  const error = campo => errores[campo] || servidor[campo] || '';
  const responsable = valores.responsable ? Number(valores.responsable) : null;
  function guardar(evento) {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const nuevos = {};
    const cuerpo = { revision: base, causa: valores.causa.trim() };
    if (confirmada || valores.estado === 'confirmado') {
      const { valor, error: problema } = validarCantidad(valores.cantidad);
      if (problema) nuevos.cantidad = problema;
      else if (confirmada && valor < piso) nuevos.cantidad = `No puede ser menor que ${piso}: ${fila.de_bodega ? 'son las que ya tienen nombre' : 'ya hay prendas empezadas, terminadas o con nombre'}.`;
      else cuerpo.cantidad = valor;
    }
    if (confirmada) {
      if (!cuerpo.causa) nuevos.causa = 'Escribe por qué cambia.';
      cuerpo.plazo = valores.plazo || null;
      if (responsable !== fila.responsable_id) cuerpo.responsable_id = responsable;
      if (valores.cambiarEspecificacion) cuerpo.especificacion = valores.especificacion;
    } else {
      cuerpo.estado = valores.estado;
      if (valores.estado === 'confirmado') {
        if (!valores.articulo) nuevos.articulo_id = 'Elige cuál prenda es.';
        cuerpo.articulo_id = valores.articulo?.id ?? null;
        cuerpo.plazo = valores.plazo || null;
        cuerpo.responsable_id = responsable;
        if (valores.articulo?.campos?.length) cuerpo.especificacion = valores.especificacion;
      }
    }
    fijarErrores(nuevos);
    // ! Un valor inválido detiene el guardado completo: no se omite para guardar los demás campos.
    if (Object.keys(nuevos).length) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id, cuerpo, contexto: resumirContexto(nombreArticulo(fila), fila.finalidad, fila.ceremonia),
      ...queQuedo(confirmada ? 'cambio' : valores.estado, cuerpo.cantidad, confirmada ? nombreArticulo(fila) : nombreElegido(valores.articulo), fila.finalidad, fila.ceremonia) }, {
      onSuccess: recibo => {
        if (!recibo?.trabajo) return;
        cargar(recibo.trabajo);
        alAlternar(false);
      },
    });
  }
  const alternar = () => {
    if (abierta) cargar(fila);
    else escritura.olvidar();
    alAlternar(!abierta);
  };
  const nombre = nombreArticulo(fila);
  const accion = fila.estado_necesidad === 'por_definir' ? 'Decidir' : 'Cambiar';
  const conDatos = confirmada || valores.estado === 'confirmado';
  return <article className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4">
    <EncabezadoTarjeta estado={<EstadoPrenda fila={fila} />}>
      <h4 className="font-heading text-lg font-semibold">{nombre}</h4>
      {fila.articulo && fila.finalidad !== nombre && <p className="text-base text-muted-foreground">{fila.finalidad}</p>}
    </EncabezadoTarjeta>
    {confirmada && !abierta && <>
      <dl>
        <Dato nombre="Cuántas">{fila.saldos.confirmadas}</Dato>
        <Dato nombre="Para cuándo">{fila.plazo ? fechaColombiana(fila.plazo) : fila.de_bodega ? 'Para la ceremonia' : 'Falta la fecha'}</Dato>
        <Dato nombre="Quién se encarga">{fila.responsable || 'Todavía nadie'}</Dato>
        {textoEspecificacion(fila.especificacion) && <Dato nombre="Cómo es">{textoEspecificacion(fila.especificacion)}</Dato>}
      </dl>
      {fila.de_bodega ? <p className="text-base">{comoSale(fila)}</p> : <div className="grid gap-2">
        <Barra listas={fila.saldos.listas} total={fila.saldos.confirmadas ?? 0} />
        <p className="text-base">{avance(fila.saldos)}</p>
      </div>}
    </>}
    {/* * Sin formulario a la vista, la tarjeta conserva la confirmación o lo que falte comprobar. */}
    {!abierta && <><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></>}
    <div className="mt-auto grid gap-3 pt-1 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]">
      {confirmada && !abierta && <button type="button" id={'abrir-trabajo-' + fila.id} className={primarioTarjeta} onClick={() => alAbrirTrabajo(fila.id)}>{accionDe(fila)}</button>}
      {!fila.cancelada && <button type="button" className={accion === 'Cambiar' || abierta ? secundarioTarjeta : primarioTarjeta} aria-expanded={abierta} aria-label={(abierta ? 'Cerrar sin guardar ' : accion + ' ') + nombre + ' · ' + fila.finalidad} onClick={alternar}>{abierta ? 'Cerrar sin guardar' : accion}</button>}
    </div>
    {abierta && <>
      {cambioExterno && <div role="status" className="grid gap-3 rounded-lg border border-aviso bg-aviso-suave p-3 text-base">
        <p className="aviso-linea">Otra persona cambió esta prenda mientras la editabas. Lo que escribiste sigue aquí. Al guardar se comprobará si todavía se puede.</p>
        <button type="button" className={secundario} onClick={() => { cargar(fila); escritura.limpiar(); }}>Ver los datos nuevos</button>
      </div>}
      <form className="aparece grid gap-5 border-t pt-4" data-paso={'prenda-' + fila.id} noValidate aria-busy={escritura.ocupada} onSubmit={guardar}>
        {!confirmada && <OpcionesClaras id={'decision-' + fila.id} nombre={'decision-' + fila.id} titulo="¿Se necesita?" opciones={decisiones} valor={valores.estado} alCambiar={estado => cambiar({ estado })} />}
        {!confirmada && valores.estado === 'confirmado' && <div className="grid gap-2">
          <SelectorArticulo actorId={actorId} id={'articulo-' + fila.id} elegido={valores.articulo} alElegir={articulo => cambiar({ articulo })} />
          <ErrorCampo id={'error-articulo-' + fila.id} texto={error('articulo_id')} />
        </div>}
        {conDatos && <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <label className={etiqueta + ' content-start'} htmlFor={'cantidad-' + fila.id}>Cuántas
            <input id={'cantidad-' + fila.id} placeholder="Escribe la cantidad" inputMode="numeric" autoComplete="off" className={control} value={valores.cantidad} onChange={evento => cambiar({ cantidad: soloCantidad(evento.target.value) })}
              aria-invalid={Boolean(error('cantidad'))} aria-describedby={error('cantidad') ? 'error-cantidad-' + fila.id : undefined} />
            <ErrorCampo id={'error-cantidad-' + fila.id} texto={error('cantidad')} />
          </label>
          <label className={etiqueta + ' content-start'} htmlFor={'plazo-' + fila.id}>Para cuándo
            <CampoFecha id={'plazo-' + fila.id} value={valores.plazo} onChange={evento => cambiar({ plazo: evento.target.value })} />
            <ErrorCampo id={'error-plazo-' + fila.id} texto={error('plazo')} />
          </label>
          <div className="grid content-start gap-2">
            <CampoQuien id={'responsable-' + fila.id} responsables={responsables} value={valores.responsable} onChange={evento => cambiar({ responsable: evento.target.value })} />
            <ErrorCampo id={'error-responsable-' + fila.id} texto={error('responsable_id')} />
          </div>
        </div>}
        {!confirmada && valores.estado === 'confirmado' && <CamposEspecificacion campos={valores.articulo?.campos} valor={valores.especificacion} alCambiar={especificacion => cambiar({ especificacion })} prefijo={fila.id + '-'} />}
        {confirmada && <>
          {fila.campos.length > 0 && <label className="flex min-h-11 items-center gap-3 text-base font-semibold"><input type="checkbox" className="size-6 accent-primary" checked={valores.cambiarEspecificacion} onChange={evento => cambiar({ cambiarEspecificacion: evento.target.checked })} />Cambiar también cómo es la prenda</label>}
          {valores.cambiarEspecificacion && <CamposEspecificacion campos={fila.campos} valor={valores.especificacion} alCambiar={especificacion => cambiar({ especificacion })} prefijo={fila.id + '-'} />}
          <label className={etiqueta} htmlFor={'causa-' + fila.id}>Por qué cambia
            <input id={'causa-' + fila.id} placeholder="Escribe por qué cambia" autoComplete="off" className={control} value={valores.causa} maxLength={180} onChange={evento => cambiar({ causa: evento.target.value })}
              aria-invalid={Boolean(error('causa'))} aria-describedby={error('causa') ? 'error-causa-' + fila.id : undefined} />
            <ErrorCampo id={'error-causa-' + fila.id} texto={error('causa')} />
          </label>
        </>}
        <button type="submit" className={primarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar'}</button>
        <Recuperacion escritura={escritura} marcados={['articulo_id', 'cantidad', 'plazo', 'responsable_id', ...(confirmada ? ['causa'] : [])]} />
      </form>
    </>}
  </article>;
}

function NuevaPrenda({ actorId, ceremoniaId, ceremonia, responsables, alGuardar }) {
  const escritura = useEscritura(actorId, 'ceremonia-' + ceremoniaId, 'nueva-necesidad', 'Agregar una prenda a la ceremonia');
  const [estado, fijarEstado] = useState('confirmado');
  const [articulo, fijarArticulo] = useState(null);
  const [spec, fijarSpec] = useState({});
  const [errores, fijarErrores] = useState({});
  const servidor = escritura.campos ?? {};
  // * El error se retira al corregir ese dato; los demás siguen marcados.
  const corregir = campo => { fijarErrores(actual => ({ ...actual, [campo]: '' })); escritura.olvidar(); };
  // * Se cierra cuando consta el registro, también si se confirmó al comprobarlo. Un fallo no borra nada.
  useEffect(() => { if (escritura.recibo) alGuardar(); }, [escritura.recibo]);
  return <form noValidate className="aparece grid gap-5 rounded-xl border-2 border-primary/40 bg-card p-4" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const formulario = new FormData(evento.currentTarget);
    const nuevos = {};
    const finalidad = String(formulario.get('finalidad') ?? '').trim();
    if (!finalidad) nuevos.finalidad = 'Escribe para qué es la prenda.';
    let cantidad = null;
    if (estado === 'confirmado') {
      const revisada = validarCantidad(formulario.get('cantidad'));
      if (revisada.error) nuevos.cantidad = revisada.error;
      cantidad = revisada.valor;
      if (!articulo) nuevos.articulo_id = 'Elige cuál prenda es.';
    }
    fijarErrores(nuevos);
    if (Object.keys(nuevos).length) return;
    const cuerpo = {
      finalidad, estado,
      articulo_id: estado === 'por_definir' ? null : (articulo?.id ?? null),
      cantidad,
      plazo: estado === 'confirmado' ? String(formulario.get('plazo') ?? '') || null : null,
      responsable_id: estado === 'confirmado' && formulario.get('responsable') ? Number(formulario.get('responsable')) : null,
    };
    if (estado === 'confirmado' && articulo?.campos?.length) cuerpo.especificacion = spec;
    void escritura.enviar.mutate({ ruta: '/api/taller/ceremonias/' + ceremoniaId + '/necesidades', cuerpo, contexto: resumirContexto(finalidad, articulo?.nombre, ceremonia),
      ...queQuedo(estado, cantidad, nombreElegido(articulo), finalidad, ceremonia) });
  }}>
    <h3 className="font-heading text-lg font-semibold">Agregar una prenda</h3>
    <label className={etiqueta} htmlFor="finalidad">¿Para qué es?
      <input id="finalidad" placeholder="Escribe para qué es" name="finalidad" autoComplete="off" className={control} maxLength={120} onChange={() => corregir('finalidad')} aria-invalid={Boolean(errores.finalidad || servidor.finalidad)} />
      <ErrorCampo id="error-finalidad" texto={errores.finalidad || servidor.finalidad} />
    </label>
    <OpcionesClaras id="estado-necesidad" nombre="estado" titulo="¿Se necesita?" opciones={decisiones} valor={estado} alCambiar={valor => { fijarEstado(valor); fijarErrores({}); escritura.olvidar(); }} />
    {estado !== 'por_definir' && <div className="grid gap-2">
      <SelectorArticulo actorId={actorId} id="articulo-necesidad" elegido={articulo} alElegir={valor => { fijarArticulo(valor); corregir('articulo_id'); }} />
      <ErrorCampo id="error-articulo-necesidad" texto={errores.articulo_id || servidor.articulo_id} />
    </div>}
    {estado === 'confirmado' && <>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        <label className={etiqueta + ' content-start'} htmlFor="cantidad-necesidad">Cuántas
          <input id="cantidad-necesidad" placeholder="Escribe la cantidad" name="cantidad" inputMode="numeric" autoComplete="off" className={control} onChange={evento => { evento.target.value = soloCantidad(evento.target.value); corregir('cantidad'); }} aria-invalid={Boolean(errores.cantidad || servidor.cantidad)} />
          <ErrorCampo id="error-cantidad-necesidad" texto={errores.cantidad || servidor.cantidad} />
        </label>
        <label className={etiqueta + ' content-start'} htmlFor="plazo-necesidad">Para cuándo<CampoFecha id="plazo-necesidad" name="plazo" onChange={() => corregir('plazo')} /><ErrorCampo id="error-plazo-necesidad" texto={servidor.plazo} /></label>
        <CampoQuien id="responsable-necesidad" name="responsable" responsables={responsables} />
      </div>
      <CamposEspecificacion campos={articulo?.campos} valor={spec} alCambiar={fijarSpec} />
    </>}
    <button type="submit" className={primarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar la prenda'}</button>
    <Recuperacion escritura={escritura} marcados={['finalidad', 'articulo_id', ...(estado === 'confirmado' ? ['cantidad', 'plazo'] : [])]} />
  </form>;
}
