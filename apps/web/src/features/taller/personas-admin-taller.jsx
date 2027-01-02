import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Users } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { contratos, FalloAlGuardar, useAdminTaller, useGuardar, Vacio } from './cliente-pedidos';
import { LugaresDeCuenta } from './lugares-taller';
import { AvisoConsulta, control, etiqueta, Plegable, primario, secundario } from './piezas-taller';

/** Quién trabaja en Taller. Sin límite, una persona ve todos los pedidos. */
export default function PersonasAdminTaller({ actorId, irACuentas }) {
  const consulta = useAdminTaller(actorId, 'personas', contratos.personas);
  const [limitando, limitar] = useState(null);
  const [liberando, liberar] = useState(null);
  const guardar = useGuardar(actorId, () => liberar(null));
  const { visibles, ...paginas } = usePaginas(consulta.datos?.data ?? [], 10);
  return <section className="space-y-4">
    <EncabezadoOperativo nivel={1} titulo="Personas de Taller" icono={Users} ayuda={<AyudaModulo id="personas-taller" />} descripcion="Quién trabaja en Taller y qué pedidos ve." />
    <AvisoConsulta consulta={consulta} />
    <FalloAlGuardar guardar={guardar} />
    {consulta.datos?.data.length === 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-base"><span>Todavía no hay cuentas de Taller. Crea la primera en Cuentas internas.</span>
      <button type="button" className={primario} onClick={irACuentas}>Ir a Cuentas internas</button></div>}
    {visibles.length > 0 && <ul className="divide-y rounded-xl border bg-card text-base">{visibles.map(persona => <li key={persona.id} className="grid gap-3 p-4">
      <div className="grid items-center gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="min-w-0 font-heading text-lg font-semibold">{persona.nombre}</h2>
            {!persona.activa && <EstadoOperativo tono="error"><EyeOff aria-hidden="true" />Suspendida</EstadoOperativo>}</div>
          <p className="flex items-center gap-2 text-muted-foreground">{persona.limitada ? <EyeOff aria-hidden="true" className="size-4 shrink-0" /> : <Eye aria-hidden="true" className="size-4 shrink-0" />}
            {!persona.limitada ? 'Ve todos los pedidos' : persona.ceremonias.length ? `Solo ve ${persona.ceremonias.length === 1 ? 'esta ceremonia' : `estas ${persona.ceremonias.length} ceremonias`}:` : 'Solo ve las ceremonias que elijas. Ahora no ve ninguna próxima.'}</p>
          {persona.limitada && persona.ceremonias.length > 0 && <ul className="mt-1 grid gap-1">{persona.ceremonias.map(una => <li key={una.id}>{una.institucion}, {una.nombre} · {fechaColombiana(una.fecha)}</li>)}</ul>}
        </div>
        {limitando !== persona.id && <div className="acciones">
          <button type="button" className={secundario} disabled={guardar.bloqueado} onClick={() => limitar(persona.id)} aria-label={(persona.limitada ? 'Cambiar ceremonias' : 'Limitar ceremonias') + ' · ' + persona.nombre}>{persona.limitada ? 'Cambiar ceremonias' : 'Limitar ceremonias'}</button>
          {persona.limitada && <button type="button" className={secundario} disabled={guardar.bloqueado} onClick={() => liberar(persona)} aria-label={'Que vea todos · ' + persona.nombre}>Que vea todos</button>}
        </div>}
      </div>
      {limitando === persona.id && <Limitar actorId={actorId} persona={persona} cerrar={() => limitar(null)} />}
    </li>)}</ul>}
    {consulta.datos && <Paginador {...paginas} etiqueta="Páginas de personas" />}
    <ConfirmacionAccion amplia abierta={liberando !== null} cambiar={abierta => { if (!abierta) liberar(null); }} titulo={`¿Que ${liberando?.nombre ?? ''} vea todos los pedidos?`} accion="Que vea todos"
      descripcion="Verá todas las ceremonias con prendas pedidas, también las que se pidan después." confirmar={() => { guardar.enviar(`personas/${liberando.id}/alcance`, { limitada: false, ceremonias: [], huella: liberando.huella }, 'Sus pantallas se ponen al día solas.'); liberar(null); }} />
  </section>;
}

function Limitar({ actorId, persona, cerrar }) {
  const [elegidas, elegir] = useState(persona.ceremonias);
  const [filtros, fijar] = useState({ q: '', page: 1 });
  const [confirmar, fijarConfirmar] = useState(false);
  const [falta, avisarFalta] = useState(false);
  const { formulario } = useFiltrosAutomaticos(({ q = '' }) => fijar({ q, page: 1 }));
  const consulta = useAdminTaller(actorId, 'personas/ceremonias', contratos.ceremonias, filtros);
  const guardar = useGuardar(actorId, cerrar);
  const marco = useRef(null);
  useEffect(() => { marco.current?.focus(); }, []);
  const alternar = una => { avisarFalta(false); guardar.olvidar(); elegir(antes => antes.some(otra => otra.id === una.id) ? antes.filter(otra => otra.id !== una.id) : [...antes, una]); };
  const { datos } = consulta;
  return <div ref={marco} tabIndex={-1} role="group" aria-label={'Ceremonias que ve ' + persona.nombre} className="aparece grid gap-4 rounded-xl border-2 border-primary/40 p-4 outline-none">
    <p>Marca las ceremonias que verá {persona.nombre}. Las demás dejarán de salirle.</p>
    <form {...formulario}><label className={etiqueta} htmlFor="buscar-ceremonia-persona">Institución o ceremonia
      <input id="buscar-ceremonia-persona" name="q" type="search" autoComplete="off" placeholder="Busca por nombre" className={control + ' max-w-xl'} /></label></form>
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <Vacio>{filtros.q ? 'No hay ceremonias con ese nombre.' : 'No hay ceremonias próximas.'}</Vacio>}
    <ul className="grid gap-2">{datos?.data.map(una => <li key={una.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-muted">
      <input type="checkbox" className="size-6 shrink-0 accent-primary" checked={elegidas.some(otra => otra.id === una.id)} disabled={guardar.bloqueado} onChange={() => alternar(una)} />
      <span className="min-w-0"><strong className="block">{una.nombre}</strong><span className="text-muted-foreground">{una.institucion} · {fechaColombiana(una.fecha)}</span></span></label></li>)}</ul>
    {datos && <Paginador pagina={datos.meta.current_page} ultima={datos.meta.last_page} etiqueta="Páginas de ceremonias" cambiar={page => fijar({ ...filtros, page })} />}
    <div role="status"><p className="font-semibold">{elegidas.length === 0 ? 'No has marcado ninguna.' : elegidas.length === 1 ? 'Verá 1 ceremonia:' : `Verá ${elegidas.length} ceremonias:`}</p>
      {elegidas.length > 0 && <ul className="mt-1 grid gap-1">{elegidas.map(una => <li key={una.id}>{una.institucion}, {una.nombre} · {fechaColombiana(una.fecha)}</li>)}</ul>}</div>
    {persona.limitada && <Plegable titulo="Lugares de la bodega que puede usar">{() => <LugaresDeCuenta actorId={actorId} cuentaId={persona.id} nombre={persona.nombre} />}</Plegable>}
    {falta && <p role="alert">Marca al menos una ceremonia. Sin ninguna, {persona.nombre} no vería nada.</p>}
    <FalloAlGuardar guardar={guardar} />
    <div className="acciones">
      <button type="button" className={secundario} disabled={guardar.ocupado} onClick={cerrar}>Cancelar</button>
      <button type="button" className={primario} disabled={guardar.bloqueado} onClick={() => elegidas.length ? fijarConfirmar(true) : avisarFalta(true)}>{guardar.ocupado ? 'Guardando…' : 'Guardar'}</button>
    </div>
    <ConfirmacionAccion amplia peligro abierta={confirmar} cambiar={fijarConfirmar} titulo={`¿Limitar lo que ve ${persona.nombre}?`} accion="Limitar ceremonias"
      descripcion={`Solo verá ${elegidas.length === 1 ? 'la ceremonia marcada' : `las ${elegidas.length} ceremonias marcadas`}. Las demás dejarán de salirle. Puedes cambiarlo cuando quieras.`}
      confirmar={() => { fijarConfirmar(false); guardar.enviar(`personas/${persona.id}/alcance`, { limitada: true, ceremonias: elegidas.map(una => una.id), huella: persona.huella }, 'Puedes cambiarlo cuando quieras.'); }} />
  </div>;
}
