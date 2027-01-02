import { useId, useState } from 'react';
import { CircleCheck, CircleSlash } from 'lucide-react';
import { z } from 'zod';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { useAdminTaller, FalloAlGuardar, useGuardar, Vacio } from './cliente-pedidos';
import { AvisoConsulta, control, ErrorCampo, etiqueta, primario, secundario } from './piezas-taller';

const id = z.number().int().positive();
const contrato = z.object({ data: z.array(z.object({
  id, nombre: z.string(), descripcion: z.string().nullable(), activa: z.boolean(), revision: id, concesiones: z.array(z.object({ id, cuenta_id: id })),
})) });
const useLugares = actorId => useAdminTaller(actorId, 'ubicaciones', contrato);

/** Lugares donde puede trabajar una persona limitada. Al limitarla conserva todos. */
export function LugaresDeCuenta({ actorId, cuentaId, nombre }) {
  const consulta = useLugares(actorId);
  const guardar = useGuardar(actorId);
  const [quitar, fijarQuitar] = useState(null);
  const lugares = (consulta.datos?.data ?? []).filter(lugar => lugar.activa).map(lugar => ({ ...lugar, concesion: lugar.concesiones.find(una => una.cuenta_id === cuentaId) }));
  return <div className="grid gap-3">
    <AvisoConsulta consulta={consulta} />
    <ul className="grid gap-2">{lugares.map(lugar => <li key={lugar.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
      <span><strong className="block">{lugar.nombre}</strong><span className="text-muted-foreground">{lugar.concesion ? 'Puede usarlo' : 'No puede usarlo'}</span></span>
      <button type="button" className={secundario} disabled={guardar.bloqueado} aria-label={(lugar.concesion ? 'Quitar acceso' : 'Dar acceso') + ' · ' + lugar.nombre}
        onClick={() => lugar.concesion ? fijarQuitar(lugar) : guardar.enviar('ubicaciones/concesiones', { cuenta_id: cuentaId, ubicacion_id: lugar.id }, 'Ya puede trabajar ahí.')}>{lugar.concesion ? 'Quitar acceso' : 'Dar acceso'}</button></li>)}</ul>
    <FalloAlGuardar guardar={guardar} />
    <ConfirmacionAccion amplia peligro abierta={quitar !== null} cambiar={abierta => { if (!abierta) fijarQuitar(null); }} titulo={`¿Quitar el acceso a ${quitar?.nombre ?? ''}?`} accion="Quitar acceso"
      descripcion={`${nombre} dejará de ver y usar las prendas de ese lugar. Lo que ya anotó se conserva.`}
      confirmar={() => { guardar.enviar(`ubicaciones/concesiones/${quitar.concesion.id}/revocacion`, {}, 'Puedes devolverle el acceso cuando quieras.'); fijarQuitar(null); }} />
  </div>;
}

/** Los lugares donde se guardan las prendas. */
export function Lugares({ actorId }) {
  const base = useId();
  const consulta = useLugares(actorId);
  const [nombre, fijarNombre] = useState('');
  const [descripcion, fijarDescripcion] = useState('');
  const [error, fijarError] = useState('');
  const [quitar, fijarQuitar] = useState(null);
  const crear = useGuardar(actorId, () => { fijarNombre(''); fijarDescripcion(''); });
  const cambiar = useGuardar(actorId);
  return <div className="grid gap-4">
    <AvisoConsulta consulta={consulta} />
    {consulta.datos?.data.length === 0 && <Vacio>Todavía no hay lugares. Crea el primero para guardar prendas.</Vacio>}
    {consulta.datos?.data.length > 0 && <ul className="divide-y rounded-xl border bg-card text-base">{consulta.datos.data.map(lugar => <li key={lugar.id} className="grid items-center gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-heading text-lg font-semibold">{lugar.nombre}</h2>
        <EstadoOperativo tono={lugar.activa ? 'exito' : 'neutro'}>{lugar.activa ? <CircleCheck aria-hidden="true" /> : <CircleSlash aria-hidden="true" />}{lugar.activa ? 'En uso' : 'Ya no se usa'}</EstadoOperativo></div>
        {lugar.descripcion && <p className="text-muted-foreground">{lugar.descripcion}</p>}</div>
      <button type="button" className={secundario} disabled={cambiar.bloqueado} aria-label={(lugar.activa ? 'Dejar de usar' : 'Volver a usar') + ' · ' + lugar.nombre}
        onClick={() => lugar.activa ? fijarQuitar(lugar) : cambiar.enviar('ubicaciones/' + lugar.id, { revision: lugar.revision, activa: true }, 'Ya se pueden guardar prendas ahí.')}>{lugar.activa ? 'Dejar de usar' : 'Volver a usar'}</button></li>)}</ul>}
    <FalloAlGuardar guardar={cambiar} />
    <form noValidate className="grid gap-4 rounded-xl border bg-card p-4 text-base sm:grid-cols-2" onSubmit={evento => {
      evento.preventDefault();
      if (!nombre.trim()) { fijarError('Escribe el nombre del lugar.'); return; }
      crear.enviar('ubicaciones', { nombre: nombre.trim(), descripcion: descripcion.trim() || null }, 'Ya se pueden guardar prendas ahí.');
    }}>
      <h2 className="font-heading text-lg font-semibold sm:col-span-2">Agregar un lugar</h2>
      <label className={etiqueta} htmlFor={base + 'n'}>Nombre
        <input id={base + 'n'} className={control} maxLength={80} autoComplete="off" placeholder="Escribe el nombre del lugar" value={nombre} aria-invalid={Boolean(error)} aria-describedby={error ? base + 'e' : undefined}
          onChange={evento => { fijarNombre(evento.target.value); fijarError(''); crear.olvidar(); }} /><ErrorCampo id={base + 'e'} texto={error} /></label>
      <label className={etiqueta} htmlFor={base + 'd'}>Cómo encontrarlo (si hace falta)
        <input id={base + 'd'} className={control} maxLength={160} autoComplete="off" placeholder="Escribe cómo encontrarlo" value={descripcion} onChange={evento => fijarDescripcion(evento.target.value)} /></label>
      <div className="grid gap-3 sm:col-span-2"><FalloAlGuardar guardar={crear} />
        <button type="submit" className={primario + ' sm:justify-self-start'} disabled={crear.bloqueado}>{crear.ocupado ? 'Guardando…' : 'Agregar lugar'}</button></div>
    </form>
    <ConfirmacionAccion amplia peligro abierta={quitar !== null} cambiar={abierta => { if (!abierta) fijarQuitar(null); }} titulo={`¿Dejar de usar ${quitar?.nombre ?? ''}?`} accion="Dejar de usar"
      descripcion="No se podrán guardar ni sacar prendas de ahí, y dejarán de contarse. Puedes volver a usarlo cuando quieras."
      confirmar={() => { cambiar.enviar('ubicaciones/' + quitar.id, { revision: quitar.revision, activa: false }, 'Sus prendas y su historia se conservan.'); fijarQuitar(null); }} />
  </div>;
}
