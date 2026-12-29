import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Scissors, Shirt, X } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Paginador } from '@/shared/components/paginador';
import { soloCantidad } from '@/shared/utils/numeros-escritos';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { enLista } from './bodega-piezas';
import { cantidadEntera, datosAutorizados, etiquetasFabricacion, useTaller, validarCantidad } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { Terminadas } from './entregar-taller';
import {
  accionDe, avance, AvisoConsulta, Barra, CamposEspecificacion, comoSale, Contador, control, enFrase, enlace, ErrorCampo, etiqueta, Guardado, nombreArticulo, nombreCampo, OpcionesClaras,
  Plegable, prendas, primario, primarioTarjeta, secundario, secundarioTarjeta, seHizo, textoEspecificacion,
} from './piezas-taller';
import { useLlegada } from './regreso-taller';

// * Lo que normalmente es distinto en cada persona. El color suele compartirse.
const camposPersonales = ['bordado', 'texto', 'medida_prenda', 'talla'];
const regresos = { hoy: 'Volver a Hoy', ceremonia: 'Volver a la ceremonia' };
const FILAS_HISTORIAL = 8;

/** El trabajo de una prenda: cuánto va, qué terminé y qué empecé. Lo demás va plegado. */
export function HacerPrenda({ actorId, trabajoId, desde, paso, titulo, alVolver, alAbrirPrenda, alAbrirArticulo, alEntregar }) {
  const consulta = useTaller(actorId, 'produccion/' + trabajoId, {}, Boolean(trabajoId));
  const trabajo = datosAutorizados(consulta)?.data;
  useLlegada(paso, trabajoId);
  return <>
    <button type="button" className={secundario} onClick={() => alVolver(trabajo)}><ArrowLeft aria-hidden="true" />{regresos[desde] ?? 'Volver a Producción'}</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={trabajo ? accionDe(trabajo) : 'Trabajo'} icono={Shirt} ayuda={trabajo && !trabajo.de_bodega && <AyudaModulo id="avance-taller" />}
      descripcion={trabajo ? `${trabajo.ceremonia} · ${trabajo.institucion}` : 'La prenda de una ceremonia.'} />
    <AvisoConsulta consulta={consulta} noExiste="Ese trabajo no existe o no tienes permiso para verlo." />
    {trabajo && <Trabajo actorId={actorId} trabajo={trabajo} alAbrirPrenda={alAbrirPrenda} alAbrirArticulo={alAbrirArticulo} alEntregar={alEntregar} />}
  </>;
}

function Trabajo({ actorId, trabajo, alAbrirPrenda, alAbrirArticulo, alEntregar }) {
  const { saldos } = trabajo;
  const vigente = trabajo.situacion === 'vigente';
  const consistente = trabajo.integridad !== 'inconsistente';
  const activo = consistente && !trabajo.cancelada;
  const seHaceAqui = !trabajo.de_bodega;
  return <>
    <Avance trabajo={trabajo} />
    {trabajo.cancelada && <p role="status" className="rounded-xl border border-error p-4 text-base font-semibold">La ceremonia está cancelada: no se prepara nada nuevo. Lo prestado todavía se puede recibir.</p>}
    {trabajo.situacion === 'realizada' && <p role="status" className="rounded-xl border bg-card p-4 text-base">Esta ceremonia ya pasó. Puedes corregir lo que quedó anotado, pero no suma en las cifras de Hoy.</p>}
    {(trabajo.cambios.length > 0 || trabajo.por_reconocer) && <Cambios actorId={actorId} trabajo={trabajo} alAbrirPrenda={alAbrirPrenda} />}
    {vigente && saldos.pendientes > 0 && trabajo.plazo_estado === 'vencido' && <Alerta>Ya pasó la fecha en que debían estar terminadas.</Alerta>}
    {vigente && trabajo.estimacion.riesgo_jornadas > 0 && <Alerta>{trabajo.estimacion.texto}</Alerta>}
    {trabajo.avisos.map(aviso => <AvisoMaterial key={aviso.id} actorId={actorId} trabajo={trabajo} aviso={aviso} />)}
    {!consistente && <p role="alert" className="rounded-xl border border-error p-4 text-base font-semibold">Las cantidades de este trabajo no cuadran. No anotes nada más y avisa a Administración.</p>}
    {activo && seHaceAqui && <Acciones actorId={actorId} trabajo={trabajo} />}
    {consistente && <Terminadas actorId={actorId} trabajo={trabajo} alEntregar={alEntregar} />}
    {trabajo.asignaciones.length > 0 && <Plegable titulo={`Prendas con nombre (${trabajo.asignaciones.length})`}><PersonasDelTrabajo actorId={actorId} trabajo={trabajo} /></Plegable>}
    {activo && porNombrar(trabajo) > 0 && <Plegable titulo="Poner nombre a una prenda">{() => <Asignar actorId={actorId} trabajo={trabajo} />}</Plegable>}
    {activo && saldos.listas > 0 && <Plegable titulo="Corregir una prenda terminada">
      {trabajo.corregibles === 0
        ? <p className="text-base">Las terminadas ya se guardaron en la bodega o salieron para la ceremonia. Desde aquí no se pueden corregir: avisa a Administración.</p>
        : <Corregir actorId={actorId} trabajo={trabajo} />}
    </Plegable>}
    {activo && seHaceAqui && <Plegable titulo="Tiempo y materiales">{() => <TiempoYMateriales actorId={actorId} trabajo={trabajo} />}</Plegable>}
    <Plegable titulo="Historial">{() => <Historial actorId={actorId} trabajoId={trabajo.id} />}</Plegable>
    <Plegable titulo="Más datos">
      <div className="grid gap-3 text-base">
        <p>Para qué es: {trabajo.finalidad}</p>
        <p>{trabajo.referencia ? `Referencia ${trabajo.referencia}` : 'Sin referencia'}</p>
        <p>La ceremonia es el {fechaColombiana(trabajo.fecha_ceremonia)}</p>
        {textoEspecificacion(trabajo.especificacion) && <p>{textoEspecificacion(trabajo.especificacion)}</p>}
        <div className="acciones">
          <button type="button" className={secundario} onClick={() => alAbrirPrenda(trabajo, false)}>Ver la ceremonia</button>
          {trabajo.articulo_id && <button type="button" className={secundario} onClick={() => alAbrirArticulo(trabajo.articulo_id)}>Ver cuántas hay en la bodega</button>}
        </div>
      </div>
    </Plegable>
  </>;
}

function Alerta({ children }) {
  return <p className="flex items-start gap-2 rounded-xl border border-aviso bg-aviso-suave p-4 text-base"><AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{children}</p>;
}

/** A cuántas se les puede poner nombre. El servidor lo dice en el detalle. */
const porNombrar = trabajo => trabajo.asignables ?? trabajo.colectivo.por_hacer;

function Avance({ trabajo }) {
  const { listas, por_hacer: sinEmpezar, en_elaboracion: empezadas } = trabajo.saldos;
  const total = trabajo.saldos.confirmadas ?? 0;
  const resto = [sinEmpezar > 0 && `${sinEmpezar} sin empezar`, empezadas > 0 && `${empezadas} ${empezadas === 1 ? 'empezada' : 'empezadas'}`].filter(Boolean).join(' y ');
  return <section className="grid gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-label="Cuánto va">
    {trabajo.de_bodega ? <>
      <p className="font-heading text-2xl font-bold" role="status">{trabajo.cancelada ? `Se necesitaban ${total}` : total === 1 ? 'Se necesita 1' : `Se necesitan ${total}`}</p>
      <p className="text-base">{comoSale(trabajo)}</p>
    </> : <>
      <p className="font-heading text-2xl font-bold" role="status">{avance(trabajo.saldos)}</p>
      <Barra listas={listas} total={total} />
      <p className="text-base">{resto ? (trabajo.cancelada ? `Al cancelar quedaron ${resto}.` : `${(sinEmpezar || empezadas) === 1 ? 'Queda' : 'Quedan'} ${resto}.`) : 'No falta ninguna.'}</p>
    </>}
    <dl className="grid gap-3 border-t pt-3 text-base sm:grid-cols-2">
      <div><dt className="text-muted-foreground">Para cuándo</dt><dd className="font-semibold">{trabajo.plazo ? fechaColombiana(trabajo.plazo) : `${trabajo.de_bodega ? '' : 'Falta la fecha. '}La ceremonia es el ${fechaColombiana(trabajo.fecha_ceremonia)}`}</dd></div>
      <div><dt className="text-muted-foreground">Quién se encarga</dt><dd className="font-semibold">{trabajo.responsable || 'Todavía nadie'}</dd></div>
    </dl>
  </section>;
}

/** Qué cambió en la ceremonia y qué hacer. Confirmarlo no modifica cantidades. */
function Cambios({ actorId, trabajo, alAbrirPrenda }) {
  const escritura = useEscritura(actorId, trabajo.id, 'reconocer', 'Confirmar que se revisó un cambio');
  return <section data-paso="cambio" className="aparece grid gap-4 rounded-xl border-2 border-aviso bg-aviso-suave p-4" aria-labelledby="titulo-cambios">
    <h2 id="titulo-cambios" className="flex items-center gap-2 font-heading text-xl font-semibold"><AlertTriangle className="size-5 shrink-0" aria-hidden="true" />Algo cambió</h2>
    <ul className="grid gap-4">{trabajo.cambios.map(cambio => <li key={cambio.que} className="grid gap-1 text-base">
      <p><strong>Qué cambió:</strong> {cambio.que}</p>
      <p><strong>Qué hacer:</strong> {cambio.hacer}</p>
    </li>)}</ul>
    <form className="acciones" onSubmit={evento => {
      evento.preventDefault();
      if (!escritura.ocupada) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/reconocimiento', cuerpo: { revision: trabajo.revision }, contexto: resumirContexto(nombreArticulo(trabajo), trabajo.ceremonia),
        titulo: `Quedó revisado el cambio de ${enFrase(nombreArticulo(trabajo))}`, detalle: `Para «${trabajo.ceremonia}».` });
    }}>
      {trabajo.por_reconocer && <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Ya lo revisé'}</button>}
      {!trabajo.cancelada && <button type="button" className={secundario} onClick={() => alAbrirPrenda(trabajo, true)}>Ir a «Qué prendas»</button>}
    </form>
    <Recuperacion escritura={escritura} />
  </section>;
}

function AvisoMaterial({ actorId, trabajo, aviso }) {
  const escritura = useEscritura(actorId, trabajo.id, 'cerrar-aviso-' + aviso.id, 'Cerrar un aviso de material');
  return <form className="grid gap-3 rounded-xl border border-aviso bg-card p-4 text-base" onSubmit={evento => {
    evento.preventDefault();
    if (!escritura.ocupada) void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos/' + aviso.id + '/cierre', cuerpo: { revision: trabajo.revision }, contexto: resumirContexto(aviso.texto, nombreArticulo(trabajo), trabajo.ceremonia),
      titulo: `Ya se consiguió: ${aviso.texto}`, detalle: `Para ${enFrase(nombreArticulo(trabajo))}, en «${trabajo.ceremonia}».` });
  }}>
    <p><strong>Falta material:</strong> {aviso.texto}</p>
    {!trabajo.cancelada && <button type="submit" className={secundario + ' sm:justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Ya se consiguió'}</button>}
    <Recuperacion escritura={escritura} />
  </form>;
}

// ---------------------------------------------------------------- Terminé y Empecé

const pasos = {
  terminar: { origen: 'en_elaboracion', destino: 'lista', nombre: 'listas', operacion: 'Anotar prendas terminadas', titulo: 'Terminé', pregunta: '¿Cuántas terminaste?', hecho: ['terminada', 'terminadas'], seHizo: ['Se terminó', 'Se terminaron'], hay: ['empezada', 'empezadas'] },
  empezar: { origen: 'por_hacer', destino: 'en_elaboracion', nombre: 'elaborar', operacion: 'Anotar prendas empezadas', titulo: 'Empecé', pregunta: '¿Cuántas empezaste?', hecho: ['empezada', 'empezadas'], seHizo: ['Se empezó', 'Se empezaron'], hay: ['sin empezar', 'sin empezar'] },
};

function Acciones({ actorId, trabajo }) {
  const { por_hacer: sinEmpezar, en_elaboracion: empezadas, pendientes } = trabajo.saldos;
  if (pendientes === 0) {
    return <p className="confirma flex items-start gap-2 rounded-xl border border-exito bg-exito-suave p-4 text-base font-semibold text-exito"><CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden="true" />Todas están terminadas.</p>;
  }
  const empezar = <Paso actorId={actorId} trabajo={trabajo} paso={pasos.empezar} />;
  return <div className="grid items-start gap-4 lg:grid-cols-2">
    <Accion id="terminar" titulo="Terminé" icono={CheckCircle2} ancha={sinEmpezar === 0 || empezadas === 0}>
      {empezadas > 0 ? <Paso actorId={actorId} trabajo={trabajo} paso={pasos.terminar} principal /> : <>
        <p className="rounded-lg bg-info-suave p-3 text-base text-info">Todavía no hay ninguna empezada. Primero anota aquí cuántas empezaste y toca «Empecé». Después podrás anotar las que terminaste.</p>
        <div data-paso="empezar">{empezar}</div>
      </>}
    </Accion>
    {empezadas > 0 && sinEmpezar > 0 && <Accion id="empezar" titulo="Empecé" icono={Scissors}>{empezar}</Accion>}
  </div>;
}

function Accion({ id, titulo, icono: Icono, ancha = false, children }) {
  return <section data-paso={id} aria-labelledby={'accion-' + id} className={'grid gap-4 rounded-xl border-2 border-primary/40 bg-card p-4 sm:p-5' + (ancha ? ' lg:col-span-2' : '')}>
    <h2 id={'accion-' + id} className="flex items-center gap-2 font-heading text-xl font-semibold"><Icono className="size-6 shrink-0" aria-hidden="true" />{titulo}</h2>
    {children}
  </section>;
}

/** Lo que tiene nombre va aparte: cada grupo es un registro distinto con su propio botón. */
function Paso({ actorId, trabajo, paso, principal = false, causa = null, maximo = null }) {
  const sinNombre = trabajo.colectivo[paso.origen === 'lista' ? 'listas' : paso.origen] ?? 0;
  const personas = trabajo.asignaciones.filter(persona => persona.estado === paso.origen);
  const comunes = { actorId, trabajo, paso, principal, causa, maximo };
  return <div className="grid gap-5">
    <PasoGrupo {...comunes} disponibles={sinNombre} conPersonas={personas.length > 0} />
    <PasoPersonas {...comunes} personas={personas} aparte={sinNombre > 0} />
  </div>;
}

/** Con pocas personas se dicen los nombres; con muchas, cuántas son. */
function paraQuienes(nombres) {
  if (nombres.length === 0) return '';
  return (nombres.length <= 3 ? enLista(nombres) : `${nombres.length} personas`) + ', en ';
}

function useAvance({ actorId, trabajo, paso, causa }, sufijo) {
  const escritura = useEscritura(actorId, trabajo.id, paso.nombre + sufijo, paso.operacion);
  const enviar = (ambito, cantidad, registros, nombres = []) => {
    if (escritura.ocupada) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avances', cuerpo: {
      revision: trabajo.revision, ambito, origen: paso.origen, destino: paso.destino, cantidad, registros, causa,
    }, contexto: resumirContexto(nombreArticulo(trabajo), prendas(cantidad) + ' ' + paso.hecho[cantidad === 1 ? 0 : 1], trabajo.ceremonia),
      titulo: seHizo(cantidad, ...paso.seHizo, nombreArticulo(trabajo)), detalle: `Para ${paraQuienes(nombres)}«${trabajo.ceremonia}».` });
  };
  return { escritura, enviar, olvidar: escritura.olvidar };
}

function PasoGrupo({ disponibles, conPersonas, ...datos }) {
  const { paso, principal, maximo } = datos;
  const { escritura, enviar, olvidar } = useAvance(datos, '');
  const [cantidad, fijarCantidad] = useState('');
  const [error, fijarError] = useState('');
  useEffect(() => { if (escritura.recibo) { fijarCantidad(''); fijarError(''); } }, [escritura.recibo]);
  const tope = maximo === null ? disponibles : Math.min(disponibles, maximo);
  if (tope === 0) return <><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></>;
  const numero = cantidadEntera(cantidad);
  const hecho = paso.hecho[numero === 1 ? 0 : 1];
  return <form className="grid gap-4" noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    const { valor, error: problema } = validarCantidad(cantidad);
    const nuevo = problema || (valor > tope ? `Solo hay ${tope} ${paso.hay[tope === 1 ? 0 : 1]}${conPersonas ? ' sin nombre' : ''}.` : '');
    fijarError(nuevo);
    if (!nuevo) enviar('colectivo', valor, []);
  }}>
    <Contador id={'cantidad-' + paso.nombre} nombre={conPersonas ? `${paso.pregunta} (sin nombre)` : paso.pregunta} valor={cantidad} maximo={tope} error={error}
      alCambiar={valor => { fijarCantidad(valor); fijarError(''); olvidar(); }} ayuda={`Hay ${tope} ${paso.hay[tope === 1 ? 0 : 1]}.`} />
    <button type="submit" className={principal ? primarioTarjeta : secundarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : numero !== null && numero <= tope ? `Anotar ${numero} ${hecho}` : paso.titulo}</button>
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} />
  </form>;
}

function PasoPersonas({ personas, aparte, ...datos }) {
  const { paso, principal, maximo } = datos;
  const { escritura, enviar, olvidar } = useAvance(datos, '-personas');
  const [elegidas, fijarElegidas] = useState([]);
  const [error, fijarError] = useState('');
  useEffect(() => { if (escritura.recibo) { fijarElegidas([]); fijarError(''); } }, [escritura.recibo]);
  if (personas.length === 0) return <><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></>;
  // * Otra persona pudo mover a alguien mientras se elegía: solo cuentan las que siguen aquí.
  const actuales = personas.filter(persona => elegidas.includes(persona.registro_id));
  const cantidad = actuales.reduce((suma, persona) => suma + persona.cantidad, 0);
  const id = 'personas-' + paso.nombre;
  return <form className={'grid gap-4' + (aparte ? ' border-t pt-5' : '')} noValidate aria-busy={escritura.ocupada} onSubmit={evento => {
    evento.preventDefault();
    const nuevo = cantidad === 0 ? 'Marca al menos una persona.' : maximo !== null && cantidad > maximo ? `Solo se pueden corregir ${maximo}.` : '';
    fijarError(nuevo);
    if (!nuevo) enviar('individual', cantidad, actuales.map(persona => persona.registro_id), actuales.map(persona => persona.nombre));
  }}>
    <fieldset className="grid gap-2" aria-describedby={id + '-error'}><legend className="mb-2 text-base font-semibold">Prendas con nombre: marca cuáles</legend>
      {personas.map(persona => <label key={persona.registro_id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition duration-150 hover:bg-muted">
        <input type="checkbox" className="size-6 shrink-0 accent-primary" checked={elegidas.includes(persona.registro_id)} onChange={evento => {
          const { checked } = evento.target;
          fijarElegidas(actual => checked ? [...actual, persona.registro_id] : actual.filter(otra => otra !== persona.registro_id));
          fijarError('');
          olvidar();
        }} />
        <span className="min-w-0 break-words text-base"><strong className="block">{persona.nombre}</strong>
          <span className="block text-muted-foreground">{[persona.programa, textoEspecificacion(persona.especificacion)].filter(Boolean).join(' · ') || 'Sin programa'}</span></span>
      </label>)}
    </fieldset>
    <ErrorCampo id={id + '-error'} texto={error} />
    <button type="submit" className={principal && !aparte ? primarioTarjeta : secundarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : cantidad > 0 ? `Anotar ${cantidad} con nombre` : `${paso.titulo} las marcadas`}</button>
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} />
  </form>;
}

function Corregir({ actorId, trabajo }) {
  const [causa, fijarCausa] = useState('retrabajo');
  const limitadas = trabajo.corregibles !== undefined && trabajo.corregibles < trabajo.saldos.listas;
  const paso = { origen: 'lista', destino: causa === 'reposicion' ? 'por_hacer' : 'en_elaboracion', nombre: 'retrabajo', operacion: 'Corregir prendas terminadas', titulo: 'Corregir', pregunta: '¿Cuántas hay que corregir?', hecho: ['por corregir', 'por corregir'],
    seHizo: causa === 'reposicion' ? ['Se mandó a hacer de nuevo', 'Se mandaron a hacer de nuevo'] : ['Se mandó a arreglar', 'Se mandaron a arreglar'], hay: ['terminada', 'terminadas'] };
  return <div className="grid gap-5">
    {limitadas && <p className="text-base">Solo se {trabajo.corregibles === 1 ? 'puede corregir 1' : `pueden corregir ${trabajo.corregibles}`}: las demás ya se guardaron en la bodega o salieron para la ceremonia.</p>}
    <OpcionesClaras id="causa-correccion" nombre="causa-correccion" titulo="¿Qué hay que hacer?" valor={causa} alCambiar={fijarCausa} className="lg:grid-cols-2"
      opciones={[['retrabajo', 'Arreglarla', 'Vuelve a «Empezadas».'], ['reposicion', 'Hacerla de nuevo', 'Vuelve a «Sin empezar».']]} />
    <Paso actorId={actorId} trabajo={trabajo} paso={paso} causa={causa} maximo={trabajo.corregibles ?? null} />
  </div>;
}

// ---------------------------------------------------------------- Prendas con nombre

function textoSalida(persona) {
  if (persona.prestadas > 0) return persona.devueltas >= persona.prestadas ? 'Prestada y devuelta.' : 'Prestada: falta que la devuelva.';
  return persona.entregadas > 0 ? 'Ya se le entregó.' : 'Todavía no ha salido para la ceremonia.';
}

const salio = persona => (persona.prestadas ?? 0) + (persona.entregadas ?? 0) > 0;

/** Quién espera una prenda de este trabajo y cómo es la suya, sin abrir persona por persona. */
function PersonasDelTrabajo({ actorId, trabajo }) {
  const [abierta, fijarAbierta] = useState(null);
  return <ul className="grid gap-3 lg:grid-cols-2">{trabajo.asignaciones.map(persona => {
    const corregible = !trabajo.cancelada && trabajo.integridad !== 'inconsistente' && (trabajo.de_bodega ? !salio(persona) : persona.estado !== 'lista');
    const editando = corregible && abierta === persona.registro_id;
    return <li key={persona.registro_id} className={'flex flex-col gap-2 rounded-lg border p-4 text-base' + (editando ? ' lg:col-span-2' : '')}>
      <EncabezadoTarjeta estado={!trabajo.de_bodega && <EstadoOperativo tono={persona.estado === 'lista' ? 'exito' : 'info'}>{etiquetasFabricacion[persona.estado]}</EstadoOperativo>}>
        <p className="font-semibold">{persona.nombre}{persona.cantidad > 1 ? ` (${persona.cantidad})` : ''}</p>
        {persona.programa && <p className="text-muted-foreground">{persona.programa}</p>}
      </EncabezadoTarjeta>
      {textoEspecificacion(persona.especificacion) && <p className="break-words">{textoEspecificacion(persona.especificacion)}</p>}
      {persona.especificacion_anterior && <p className="rounded-lg border border-aviso bg-aviso-suave p-3">Cambió cómo es la prenda después de empezar esta. Revísala.</p>}
      <p>{textoSalida(persona)}</p>
      {corregible && <div className="mt-auto pt-2"><button type="button" className={secundarioTarjeta} aria-expanded={editando} aria-label={(editando ? 'Cerrar sin guardar los datos de ' : 'Cambiar la prenda de ') + persona.nombre} onClick={() => fijarAbierta(editando ? null : persona.registro_id)}>{editando ? 'Cerrar sin guardar' : 'Cambiar'}</button></div>}
      {editando && <CorregirPersona actorId={actorId} trabajo={trabajo} persona={persona} alCerrar={() => fijarAbierta(null)} />}
    </li>;
  })}</ul>;
}

/** Corrige cómo es la prenda de una persona o le quita el nombre antes de terminarla. */
function CorregirPersona({ actorId, trabajo, persona, alCerrar }) {
  const escritura = useEscritura(actorId, trabajo.id, 'corregir-' + persona.registro_id, 'Corregir la prenda de un graduando');
  const [spec, fijarSpec] = useState(() => persona.especificacion ?? {});
  const [causa, fijarCausa] = useState('');
  const [error, fijarError] = useState('');
  const [quitar, fijarQuitar] = useState(false);
  useEffect(() => { if (escritura.recibo) alCerrar(); }, [escritura.recibo]);
  const conCausa = () => {
    const falta = causa.trim() ? '' : 'Escribe por qué cambia.';
    fijarError(falta);
    return !falta;
  };
  const enviar = accion => {
    if (escritura.ocupada || !conCausa()) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/asignaciones/' + persona.registro_id, cuerpo: {
      revision: trabajo.revision, accion, causa: causa.trim(), especificacion: accion === 'especificacion' ? spec : {},
    }, contexto: resumirContexto(nombreArticulo(trabajo), persona.nombre, trabajo.ceremonia),
      titulo: accion === 'quitar' ? `Se quitó el nombre de ${persona.nombre} de su prenda` : `Se cambió la prenda de ${persona.nombre}`, detalle: `Es ${enFrase(nombreArticulo(trabajo))}, en «${trabajo.ceremonia}».` });
  };
  const idCausa = 'causa-asignacion-' + persona.registro_id;
  const servidor = escritura.campos ?? {};
  return <form className="aparece grid gap-5 border-t pt-4" noValidate onSubmit={evento => { evento.preventDefault(); if (trabajo.campos.length) enviar('especificacion'); }}>
    <CamposEspecificacion campos={trabajo.campos} valor={spec} alCambiar={fijarSpec} prefijo={'corregir-' + persona.registro_id + '-'} />
    <ErrorCampo id={'error-especificacion-' + persona.registro_id} texto={servidor.especificacion} />
    <label className={etiqueta} htmlFor={idCausa}>Por qué cambia
      <input id={idCausa} placeholder="Escribe por qué cambia" className={control} value={causa} maxLength={120} autoComplete="off" onChange={evento => { fijarCausa(evento.target.value); fijarError(''); escritura.olvidar(); }} aria-invalid={Boolean(error || servidor.causa)} aria-describedby={'error-' + idCausa} />
      <ErrorCampo id={'error-' + idCausa} texto={error || servidor.causa} />
    </label>
    <div className="acciones">
      {trabajo.campos.length > 0 && <button type="submit" className={primario} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar'}</button>}
      {persona.estado === 'por_hacer' && <button type="button" className={secundario} disabled={escritura.ocupada} onClick={() => { if (conCausa()) fijarQuitar(true); }}>Quitarle el nombre</button>}
    </div>
    <ConfirmacionAccion peligro abierta={quitar} cambiar={fijarQuitar} titulo="Quitar el nombre de la prenda" accion="Quitar el nombre"
      descripcion={`${persona.nombre} dejará de tener una prenda a su nombre. La prenda sigue contando y se le puede poner el nombre de otra persona.`}
      confirmar={() => { fijarQuitar(false); enviar('quitar'); }} />
    <Recuperacion escritura={escritura} marcados={['especificacion', 'causa']} />
  </form>;
}

function Asignar({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'asignar', 'Poner nombre a unas prendas');
  const [buscar, fijarBuscar] = useState('');
  const [pagina, fijarPagina] = useState(1);
  const [elegidas, fijarElegidas] = useState([]);
  const [spec, fijarSpec] = useState({});
  const [error, fijarError] = useState('');
  // * Los nombres elegidos en otra página ya no están en la lista visible.
  const [nombrados, fijarNombrados] = useState({});
  const [porConfirmar, fijarPorConfirmar] = useState(false);
  useEffect(() => { if (escritura.recibo) { fijarElegidas([]); fijarSpec({}); fijarBuscar(''); fijarPagina(1); fijarError(''); } }, [escritura.recibo]);
  const consulta = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inscritos', { q: buscar, clasificacion: 'efectivo', page: String(pagina) }, true);
  const lista = datosAutorizados(consulta);
  const disponibles = (lista?.data ?? []).filter(persona => persona.coincidencia !== 'indistinguible' && !trabajo.asignaciones.some(item => item.registro_id === persona.id));
  const tope = porNombrar(trabajo);
  const sinNombre = trabajo.de_bodega ? 'sin nombre por salir' : 'sin empezar y sin nombre';
  const repetidas = elegidas.length > 1 ? camposPersonales.filter(campo => trabajo.campos.includes(campo) && (spec[campo] ?? '').trim()) : [];
  const nombres = elegidas.map(id => nombrados[id] ?? '');
  const enviar = () => void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/asignaciones', cuerpo: {
    revision: trabajo.revision, cantidad: elegidas.length, registros: elegidas, especificacion: spec,
  }, contexto: resumirContexto(nombreArticulo(trabajo), elegidas.length === 1 ? '1 graduando' : `${elegidas.length} graduandos`, trabajo.ceremonia),
    titulo: `Se puso nombre a ${prendas(elegidas.length)} de ${enFrase(nombreArticulo(trabajo))}`, detalle: `Para ${paraQuienes(nombres)}«${trabajo.ceremonia}».` });
  return <form className="grid gap-5" noValidate onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const nuevo = elegidas.length === 0 ? 'Marca al menos una persona.' : elegidas.length > tope ? `Solo hay ${tope} ${sinNombre}.` : '';
    fijarError(nuevo);
    if (nuevo) return;
    if (repetidas.length) fijarPorConfirmar(true);
    else enviar();
  }}>
    <p className="text-base">Hay {tope} {sinNombre}. Poner un nombre no aumenta la cantidad.</p>
    <label className={etiqueta} htmlFor="buscar-asignar">Nombre del graduando
      <input id="buscar-asignar" type="search" placeholder="Busca por nombre" autoComplete="off" className={control} value={buscar} onChange={evento => { fijarBuscar(evento.target.value); fijarPagina(1); }} />
    </label>
    <AvisoConsulta consulta={consulta} />
    {lista && disponibles.length === 0 && <p className="text-base">No hay más graduandos confirmados para elegir aquí.</p>}
    <ul className="grid gap-2 lg:grid-cols-2">{disponibles.map(persona => <li key={persona.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 transition duration-150 hover:bg-muted">
      <input type="checkbox" className="size-6 shrink-0 accent-primary" checked={elegidas.includes(persona.id)} onChange={evento => {
        const { checked } = evento.target;
        fijarElegidas(actual => checked ? [...actual, persona.id] : actual.filter(id => id !== persona.id));
        fijarNombrados(actual => ({ ...actual, [persona.id]: persona.nombre }));
        fijarError('');
        escritura.olvidar();
      }} />
      <span className="min-w-0 break-words text-base"><strong className="block">{persona.nombre}</strong><span className="block text-muted-foreground">{persona.programa || 'Sin programa'}</span></span>
    </label></li>)}</ul>
    {lista?.last_page > 1 && <Paginador pagina={lista.current_page} ultima={lista.last_page} total={lista.total} desde={lista.from} hasta={lista.to} ocupado={consulta.isFetching} etiqueta="Páginas de graduandos para elegir" cambiar={fijarPagina} />}
    <CamposEspecificacion campos={trabajo.campos} valor={spec} alCambiar={fijarSpec} />
    {elegidas.length > 1 && trabajo.campos.length > 0 && <p className="text-base">Lo que escribas queda igual para las {elegidas.length} personas. Si alguna es distinta, hazlo de a una.</p>}
    <ErrorCampo id="error-asignar" texto={error || escritura.campos?.registros} />
    <button type="submit" className={primario + ' sm:justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : elegidas.length > 0 ? `Poner nombre a ${elegidas.length}` : 'Poner nombre'}</button>
    <ConfirmacionAccion abierta={porConfirmar} cambiar={fijarPorConfirmar} titulo="¿Lo mismo para todas las personas?" accion="Sí, igual para todas"
      descripcion={`Las ${elegidas.length} personas quedarán con ${repetidas.map(campo => `${nombreCampo(campo)}: ${spec[campo].trim()}`).join(' · ')}. Si alguna es distinta, cancela y hazlo de a una.`}
      confirmar={() => { fijarPorConfirmar(false); enviar(); }} />
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} marcados={['registros']} />
  </form>;
}

// ---------------------------------------------------------------- Tiempo y materiales

function TiempoYMateriales({ actorId, trabajo }) {
  return <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
    <Tiempo actorId={actorId} trabajo={trabajo} />
    <FaltaMaterial actorId={actorId} trabajo={trabajo} />
  </div>;
}

function Tiempo({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'capacidad', 'Guardar el tiempo de trabajo');
  const recursos = useTaller(actorId, 'capacidades', {}, true);
  const compatibles = (datosAutorizados(recursos)?.data ?? []).filter(recurso => recurso.unidad === trabajo.unidad);
  const [fechas, fijarFechas] = useState([]);
  const [dia, fijarDia] = useState('');
  const [recursoId, fijarRecurso] = useState('');
  const [errores, fijarErrores] = useState({});
  const formulario = useRef(null);
  useEffect(() => { if (escritura.recibo) { formulario.current?.reset(); fijarFechas([]); fijarDia(''); fijarRecurso(''); fijarErrores({}); } }, [escritura.recibo]);
  // * El día elegido se agrega solo: un paso menos para quien lo usa desde el celular.
  const agregarDia = nuevo => {
    fijarDia('');
    if (nuevo) fijarFechas(actual => actual.includes(nuevo) ? actual : [...actual, nuevo].sort());
    fijarErrores(actual => ({ ...actual, dias: '' }));
  };
  const servidor = escritura.campos ?? {};
  const corregir = campo => { fijarErrores(actual => ({ ...actual, [campo]: '' })); escritura.olvidar(); };
  return <form ref={formulario} noValidate className="grid gap-5" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const datos = new FormData(evento.currentTarget);
    let cuerpo = { revision: trabajo.revision, capacidad_id: Number(recursoId) };
    if (!recursoId) {
      const nombre = String(datos.get('nombre') ?? '').trim();
      const ritmo = validarCantidad(datos.get('ritmo'));
      const nuevos = { nombre: nombre ? '' : 'Escribe quién lo hace.', ritmo: ritmo.error, dias: fechas.length ? '' : 'Elige al menos un día.' };
      fijarErrores(nuevos);
      if (nuevos.nombre || nuevos.ritmo || nuevos.dias) return;
      cuerpo = { revision: trabajo.revision, nombre, unidades_por_jornada: ritmo.valor, jornadas: fechas };
    }
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/capacidad', cuerpo, contexto: resumirContexto(nombreArticulo(trabajo), trabajo.ceremonia),
      titulo: `Se guardó cuánto tiempo toma ${enFrase(nombreArticulo(trabajo))}`, detalle: `Para «${trabajo.ceremonia}».` });
  }}>
    <h3 className="font-heading text-lg font-semibold">Cuánto tiempo toma</h3>
    <p className="text-base">{trabajo.estimacion.texto}</p>
    {trabajo.recurso && <p className="rounded-lg bg-muted p-3 text-base">Ahora lo hace {trabajo.recurso.nombre}: {trabajo.recurso.unidades_por_jornada} al día. Días: {trabajo.recurso.jornadas.map(fecha => fechaColombiana(fecha)).join(', ') || 'ninguno'}.</p>}
    {compatibles.length > 0 && <label className={etiqueta} htmlFor="recurso-existente">Quién lo hace
      <select id="recurso-existente" className={control} value={recursoId} onChange={evento => fijarRecurso(evento.target.value)}>
        <option value="">Anotar a alguien nuevo</option>
        {compatibles.map(recurso => <option key={recurso.id} value={recurso.id}>{recurso.nombre} · {recurso.unidades_por_jornada} al día</option>)}
      </select>
    </label>}
    {!recursoId && <>
      <label className={etiqueta} htmlFor="equipo">Nombre de la persona o el equipo<input id="equipo" placeholder="Escribe el nombre" name="nombre" autoComplete="off" className={control} onChange={() => corregir('nombre')} aria-invalid={Boolean(errores.nombre)} /><ErrorCampo id="error-equipo" texto={errores.nombre || servidor.nombre} /></label>
      <label className={etiqueta} htmlFor="ritmo">Cuántas hace al día<input id="ritmo" placeholder="Escribe la cantidad" name="ritmo" inputMode="numeric" autoComplete="off" className={control} onChange={evento => { evento.target.value = soloCantidad(evento.target.value); corregir('ritmo'); }} aria-invalid={Boolean(errores.ritmo)} /><ErrorCampo id="error-ritmo" texto={errores.ritmo || servidor.unidades_por_jornada} /></label>
      <div className="grid gap-2">
        <label className={etiqueta} htmlFor="dia-jornada">Qué días va a trabajar<CampoFecha id="dia-jornada" value={dia} placeholder="Elige un día" onChange={evento => agregarDia(evento.target.value)} /></label>
        <ErrorCampo id="error-dias" texto={errores.dias || servidor.jornadas} />
        {fechas.length > 0 && <ul className="grid gap-2">{fechas.map(fecha => <li key={fecha} className="aparece flex items-center justify-between gap-3 rounded-lg border pl-3 text-base"><span>{fechaColombiana(fecha)}</span>
          <button type="button" className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 font-semibold hover:bg-muted" aria-label={'Quitar el ' + fechaColombiana(fecha)} onClick={() => fijarFechas(fechas.filter(item => item !== fecha))}><X className="size-4" aria-hidden="true" />Quitar</button></li>)}</ul>}
      </div>
    </>}
    <button type="submit" className={secundario + ' sm:justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar el tiempo'}</button>
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} marcados={recursoId ? [] : ['nombre', 'unidades_por_jornada', 'jornadas']} />
  </form>;
}

function FaltaMaterial({ actorId, trabajo }) {
  const escritura = useEscritura(actorId, trabajo.id, 'aviso', 'Avisar que falta material');
  const [texto, fijarTexto] = useState('');
  const [error, fijarError] = useState('');
  useEffect(() => { if (escritura.recibo) { fijarTexto(''); fijarError(''); } }, [escritura.recibo]);
  return <form noValidate className="grid gap-5" onSubmit={evento => {
    evento.preventDefault();
    if (escritura.ocupada) return;
    const limpio = texto.trim();
    fijarError(limpio ? '' : 'Escribe qué falta.');
    if (!limpio) return;
    void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + trabajo.id + '/avisos', cuerpo: { revision: trabajo.revision, texto: limpio }, contexto: resumirContexto(limpio, nombreArticulo(trabajo), trabajo.ceremonia),
      titulo: `Se avisó que falta: ${limpio}`, detalle: `Para ${enFrase(nombreArticulo(trabajo))}, en «${trabajo.ceremonia}».` });
  }}>
    <h3 className="font-heading text-lg font-semibold">Falta material</h3>
    <p className="text-base">Es una nota para el equipo: no cambia ninguna cantidad.</p>
    <label className={etiqueta} htmlFor="aviso-material">Qué falta<input id="aviso-material" placeholder="Escribe qué falta" className={control} maxLength={240} autoComplete="off" value={texto}
      onChange={evento => { fijarTexto(evento.target.value); fijarError(''); escritura.olvidar(); }} aria-invalid={Boolean(error)} /><ErrorCampo id="error-material" texto={error || escritura.campos?.texto} /></label>
    <button type="submit" className={secundario + ' sm:justify-self-start'} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Avisar que falta'}</button>
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} marcados={['texto']} />
  </form>;
}

// ---------------------------------------------------------------- Historial

const verbos = {
  'por_hacer|en_elaboracion': ['empezó', ''],
  'en_elaboracion|lista': ['terminó', ''],
  'lista|en_elaboracion': ['devolvió', ' para arreglarlas'],
  'lista|por_hacer': ['devolvió', ' para hacerlas de nuevo'],
};

// * El historial guardado no se reescribe: aquí se dice en palabras de Taller lo que quedó anotado.
const traducciones = [
  [/^Se confirmó la necesidad/, 'anotó la prenda.'],
  [/^Se registró la necesidad/, 'anotó la prenda, sin decidir cuántas.'],
  [/^Se actualizó la decisión/, 'cambió si se necesita o no.'],
  [/^Se (declaró la capacidad|usó un recurso)/, 'anotó cuánto tiempo toma.'],
  [/^Se registró un aviso manual/, 'avisó que falta material.'],
  [/^Se cerró el aviso/, 'marcó que el material ya se consiguió.'],
  [/^Se revisó el cambio/, 'revisó lo que cambió en la ceremonia.'],
  [/^Se quitó la asignación de ([^:]+): (.+)$/s, 'le quitó el nombre de $1 a la prenda. Motivo: $2'],
  [/^Se corrigieron las características de ([^:]+): (.+)$/s, 'cambió cómo es la prenda de $1. Motivo: $2'],
];

function traducir(causa) {
  const regla = traducciones.find(([patron]) => patron.test(causa));
  if (!regla) return `hizo un cambio. Motivo: ${causa}`;
  return regla[1].includes('$1') ? causa.replace(...regla) : regla[1];
}

const lista = new Intl.ListFormat('es-CO', { type: 'conjunction' });
const conPunto = texto => /[.!?]$/.test(texto) ? texto : texto + '.';

/** Una línea del historial como se contaría hablando. */
function fraseDe(fila) {
  const nombres = fila.personas.length > 0 ? lista.format(fila.personas) : '';
  if (fila.tipo === 'avance') {
    const [verbo, cierre] = verbos[`${fila.origen}|${fila.destino}`] ?? ['movió', ''];
    const singular = fila.cantidad === 1 ? cierre.replace('arreglarlas', 'arreglarla').replace('hacerlas', 'hacerla') : cierre;
    return `${verbo} ${prendas(fila.cantidad)}${nombres ? ` de ${nombres}` : ''}${singular}.`;
  }
  const { cantidad_anterior: antes, cantidad_nueva: despues } = fila;
  if (fila.asignadas) return nombres ? `puso ${fila.asignadas === 1 ? 'una prenda' : `${fila.asignadas} prendas`} a nombre de ${nombres}.` : `puso nombre a ${prendas(fila.asignadas)}.`;
  if (antes === null && despues !== null) return `anotó que se ${despues === 1 ? 'necesita 1 prenda' : `necesitan ${despues} prendas`}.`;
  if (antes !== null && despues !== null && antes !== despues) return `cambió la cantidad de ${antes} a ${despues}. Motivo: ${conPunto(fila.causa)}`;
  return conPunto(traducir(fila.causa));
}

function Historial({ actorId, trabajoId }) {
  const consulta = useTaller(actorId, 'produccion/' + trabajoId + '/historial', {}, true);
  const [visibles, mostrar] = useState(FILAS_HISTORIAL);
  // * Lo último primero: es lo que se busca al abrirlo.
  const filas = [...(datosAutorizados(consulta)?.data ?? [])].reverse();
  return <div className="grid gap-3">
    <AvisoConsulta consulta={consulta} />
    {consulta.data && filas.length === 0 && <p className="text-base">Todavía no hay nada anotado.</p>}
    <ul className="grid gap-3">{filas.slice(0, visibles).map(fila => <li key={fila.clave} className="grid gap-1 rounded-lg border p-3 text-base">
      <span className="text-muted-foreground">{fechaColombiana(fila.fecha.slice(0, 10))}, {horaColombiana(fila.fecha.slice(11, 19))}</span>
      <span className="break-words"><strong>{fila.actor}</strong> {fraseDe(fila)}</span>
    </li>)}</ul>
    {filas.length > visibles && <button type="button" className={enlace} onClick={() => mostrar(visibles + FILAS_HISTORIAL)}>Ver más ({filas.length - visibles})</button>}
  </div>;
}
