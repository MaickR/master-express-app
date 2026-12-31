import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, CircleAlert, CircleCheck, ListChecks, RefreshCw, X } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { numeroRecibo } from '@/features/ventas/recibo-venta';
import { Aviso } from '@/shared/components/aviso';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { AvatarIniciales, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Textarea } from '@/shared/ui/textarea';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from './cliente-gastos';
import { opcionesConsultaFinanciera, useConsultaFinanciera } from './consultas-finanzas';
import { escribirFinanzas, invalidarFinanzas } from './intenciones-financieras';

const maximo = 50;
const recibosTexto = cuantos => cuantos === 1 ? '1 recibo' : `${cuantos} recibos`;
const sumar = valores => valores.reduce((total, valor) => total + BigInt(valor), 0n).toString();

/** Lo que cada vendedor recibió y todavía no se comprueba. Se compara con lo que entregó o con lo que entró al banco. */
export function PorVendedor({ actorId, filtros, elegir }) {
  const consulta = useConsultaFinanciera(actorId, 'recaudos/por-vendedor', {});
  const personas = new Map();
  for (const fila of consulta.isSuccess ? consulta.data.data : []) {
    const persona = personas.get(fila.vendedor_id) ?? { id: fila.vendedor_id, nombre: fila.vendedor, medios: [] };
    persona.medios.push(fila);
    personas.set(fila.vendedor_id, persona);
  }
  // Primero quien tiene el recibo que lleva más tiempo esperando.
  const lista = [...personas.values()].map(persona => ({ ...persona, desde: persona.medios.map(uno => uno.desde).sort()[0] })).sort((a, b) => a.desde.localeCompare(b.desde));
  const { visibles, ...paginas } = usePaginas(lista, 6);
  if (lista.length === 0) return null;
  return <section aria-labelledby="por-vendedor" className="space-y-3">
    <div><h2 id="por-vendedor" className="font-heading text-lg font-semibold">Lo que recibió cada vendedor</h2>
      <p className="text-muted-foreground">Elige uno para comparar sus recibos con lo que entregó.</p></div>
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{visibles.map(persona => <li key={persona.id} className="tarjeta gap-3 rounded-xl border bg-card p-4">
      <div className="flex min-w-0 items-center gap-3"><AvatarIniciales nombre={persona.nombre} />
        <div className="min-w-0"><h3 className="font-semibold">{persona.nombre}</h3>
          <p className="text-muted-foreground">El más antiguo es del {fechaColombiana(persona.desde.slice(0, 10))}</p></div></div>
      <div className="mt-auto grid gap-2">
        {persona.medios.map(uno => {
          const activo = String(filtros.vendedor_id) === String(persona.id) && filtros.medio === uno.medio;
          return <button key={uno.medio} type="button" aria-pressed={activo} aria-label={`${uno.medio} de ${persona.nombre}: ${recibosTexto(uno.recibos)}, ${formatoCOP(uno.importe_cop)}`} onClick={() => elegir(activo ? {} : { vendedor_id: persona.id, vendedor_nombre: persona.nombre, medio: uno.medio })}
            className={'flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-lg border px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring ' + (activo ? 'border-primary bg-[hsl(var(--primary-suave))] text-[hsl(var(--primary-suave-foreground))]' : 'hover:bg-muted')}>
            <span>{uno.medio} · {recibosTexto(uno.recibos)}</span><strong className="tabular-nums">{formatoCOP(uno.importe_cop)}</strong></button>;
        })}
      </div>
    </li>)}</ul>
    {lista.length > 6 && <Paginador {...paginas} etiqueta="Páginas de vendedores" />}
  </section>;
}

/** Se marca lo que coincide y se confirma junto. Cada recibo conserva su propia constancia. */
export function RecibosPorConfirmar({ nav, datos, criterios }) {
  const { actorId, abrir, vista } = nav;
  const cache = useQueryClient();
  const [elegidos, elegir] = useState(() => new Map());
  const [confirmando, confirmar] = useState(false);
  const [envio, cambiar] = useState({ fase: 'libre' });
  const [omitidos, anotar] = useState([]);
  const operacion = useRef(null);
  const ocupado = envio.fase === 'enviando';
  const incierto = envio.fase === 'incierto';
  const quieto = ocupado || incierto;
  const ajenos = datos.data.filter(fila => fila.registrado_por !== actorId);
  const total = sumar([...elegidos.values()].map(fila => fila.importe_cop));
  const medios = Object.entries([...elegidos.values()].reduce((grupos, fila) => ({ ...grupos, [fila.medio]: (grupos[fila.medio] ?? 0n) + BigInt(fila.importe_cop) }), {}));

  function alternar(fila) {
    if (!elegidos.has(fila.id) && elegidos.size >= maximo) { avisar.precaucion(`Puedes confirmar ${maximo} recibos a la vez`, 'Confirma estos y sigue con los demás.'); return; }
    elegir(actuales => {
      const nuevos = new Map(actuales);
      if (nuevos.has(fila.id)) nuevos.delete(fila.id); else nuevos.set(fila.id, fila);
      return nuevos;
    });
  }
  async function elegirTodos() {
    try {
      const { page: _, ...resto } = criterios;
      const lectura = opcionesConsultaFinanciera(actorId, 'recibos', { ...resto, por_pagina: 50 });
      const todos = await lectura.queryFn({ signal: AbortSignal.timeout(15000) });
      elegir(new Map(todos.data.filter(fila => fila.registrado_por !== actorId).slice(0, maximo).map(fila => [fila.id, fila])));
      if (todos.total > maximo) avisar.info(`Elegimos los ${maximo} más antiguos`, 'Confirma estos y sigue con los demás.');
    } catch { avisar.peligro('No pudimos elegir todos', 'Revisa tu conexión y vuelve a intentar.'); }
  }
  async function enviar() {
    if (ocupado) return;
    if (!incierto) operacion.current = { operation_id: crypto.randomUUID(), abonos: [...elegidos.keys()] };
    cambiar({ fase: 'enviando' });
    document.body.dataset.operacion = 'activa';
    try {
      const resultado = await escribirFinanzas(actorId, 'recaudos/confirmacion', operacion.current);
      anotar(resultado.omitidos.map(uno => ({ ...uno, fila: elegidos.get(uno.abono_id) })));
      if (resultado.confirmados.length) avisar.exito(resultado.confirmados.length === 1 ? 'Recibo confirmado' : `${resultado.confirmados.length} recibos confirmados`, `Suman ${formatoCOP(resultado.total_cop)}. El vendedor ya lo ve.`);
      elegir(new Map());
      cambiar({ fase: 'libre' });
      invalidarFinanzas(cache, actorId);
    } catch (error) {
      const seguro = error instanceof ErrorSesion && [401, 403, 409, 419, 422].includes(error.estado);
      cambiar(seguro ? { fase: 'libre', aviso: error.aviso || 'No se confirmó ninguno. Revisa tu sesión y vuelve a intentar.' }
        : { fase: 'incierto', aviso: 'No sabemos si se confirmaron. Toca «Volver a intentar»: no se confirman dos veces.' });
    } finally { delete document.body.dataset.operacion; }
  }

  return <div className="space-y-3">
    {omitidos.length > 0 && <Aviso tono="aviso">{omitidos.length === 1 ? 'Un recibo no se confirmó.' : `${omitidos.length} recibos no se confirmaron.`}
      <ul className="font-normal">{omitidos.map(uno => <li key={uno.abono_id}>{uno.fila ? `${numeroRecibo(uno.fila)}, ${uno.fila.nombre ?? 'sin nombre'}: ` : ''}{uno.motivo}</li>)}</ul></Aviso>}
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-muted-foreground">Marca los que coinciden con el dinero que llegó.</p>
      {ajenos.length > 1 && elegidos.size === 0 && <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => void elegirTodos()}><ListChecks aria-hidden="true" />Marcar todos ({Math.min(maximo, datos.total)})</Button>}
    </div>
    <ul aria-label="Recibos por confirmar" className="grid gap-4 sm:gap-2">{datos.data.map(fila => {
      const propio = fila.registrado_por === actorId;
      return <li key={fila.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-stretch">
        <button type="button" role="checkbox" aria-checked={elegidos.has(fila.id)} disabled={propio || quieto} className="opcion-lista" onClick={() => alternar(fila)}>
          <span className="opcion-lista__marca"><Check aria-hidden="true" className="size-4" /></span>
          <span className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7.5rem] md:items-center">
            <span className="min-w-0"><strong className="block">{fila.nombre || 'Sin nombre'}</strong><span className="block text-muted-foreground">{fila.ceremonia} <span className="whitespace-nowrap">· {fila.folio}</span></span></span>
            <span className="min-w-0"><span className="block font-semibold">Recibo {numeroRecibo(fila)} · {fila.medio}</span>
              {fila.vendedor && <span className="block text-muted-foreground">{fila.vendedor}</span>}
              <span className="block text-muted-foreground">{fechaColombiana(fila.created_at)}</span>
              {fila.partes > 1 && <span className="block text-muted-foreground">Es parte de un recibo de {formatoCOP(fila.recibo_total_cop)} para {fila.partes} personas</span>}</span>
            <strong className="text-lg tabular-nums md:text-right">{formatoCOP(fila.importe_cop)}</strong>
          </span>
          {propio && <EstadoOperativo tono="info">Lo registraste tú</EstadoOperativo>}
        </button>
        <Button id={fila.id} type="button" variant="outline" className="h-auto min-h-11" aria-label={'Revisar recibo ' + numeroRecibo(fila)} onClick={() => abrir(vista, { venta: fila.venta_id, abono: fila.id }, fila.id)}>Revisar</Button>
      </li>;
    })}</ul>
    {envio.aviso && <Aviso tono={incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    {elegidos.size > 0 && <div className="barra-decision">
      <div className="min-w-0"><strong className="block text-lg tabular-nums">{formatoCOP(total)}</strong><span className="block text-muted-foreground">{recibosTexto(elegidos.size)}</span></div>
      <div className="flex w-full gap-2 sm:w-auto [&>*]:min-h-11 [&>*]:flex-1">
        {incierto ? <Button type="button" onClick={() => void enviar()}><RefreshCw aria-hidden="true" />Volver a intentar</Button> : <>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => elegir(new Map())}><X aria-hidden="true" />Quitar</Button>
          <Button type="button" disabled={ocupado} onClick={() => { cambiar({ fase: 'libre' }); confirmar(true); }}><CircleCheck aria-hidden="true" />{ocupado ? 'Confirmando…' : 'Confirmar'}</Button></>}
      </div>
    </div>}
    <ConfirmacionAccion abierta={confirmando} cambiar={confirmar} titulo={`¿Llegaron ${formatoCOP(total)}?`} accion={'Confirmar ' + recibosTexto(elegidos.size)}
      descripcion="Confirma solo si ya viste el dinero en el banco o lo contaste. Después no se puede deshacer."
      detalle={<dl className="space-y-1 text-sm">{medios.map(([medio, valor]) => <div key={medio} className="flex justify-between gap-3"><dt>{medio}</dt><dd className="font-semibold tabular-nums">{formatoCOP(valor.toString())}</dd></div>)}</dl>}
      confirmar={() => void enviar()} />
  </div>;
}

const razones = ['El dinero no llegó.', 'El valor no es igual.', 'El número del recibo no es ese.', 'Pagó de otra forma.'];

/** El recibo no cuadra: el vendedor lo ve en rojo y corrige el número o la forma de pago. No se confirma ni se borra nada. */
export function NoCoincide({ actorId, venta, recibo, alGuardar }) {
  const cache = useQueryClient();
  const [abierto, abrir] = useState(false);
  const [motivo, escribir] = useState('');
  const [error, decir] = useState('');
  const [ocupado, ocupar] = useState(false);
  const operacion = useRef(null);
  async function guardar(evento) {
    evento.preventDefault();
    const texto = motivo.trim();
    if (ocupado) return;
    if (texto.length < 5) { decir('Escribe qué no coincide.'); return; }
    if (operacion.current?.texto !== texto) operacion.current = { texto, id: crypto.randomUUID() };
    ocupar(true);
    decir('');
    try {
      await escribirFinanzas(actorId, `ventas/${venta.id}/abonos/${recibo.id}/novedad`, { operation_id: operacion.current.id, motivo: texto });
      avisar.exito('Le avisamos al vendedor', 'Lo verá en rojo en su Inicio. Cuando lo corrija, vuelve a «Por confirmar».');
      abrir(false);
      invalidarFinanzas(cache, actorId);
      alGuardar?.();
    } catch (fallo) {
      decir(fallo instanceof ErrorSesion && fallo.aviso ? fallo.aviso : 'No se pudo guardar. Revisa tu conexión y toca otra vez.');
    } finally { ocupar(false); }
  }
  return <>
    <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => { decir(''); abrir(true); }}><CircleAlert aria-hidden="true" />No coincide</Button>
    <Dialog open={abierto} onOpenChange={valor => { if (!ocupado) abrir(valor); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left"><DialogTitle>¿Qué no coincide?</DialogTitle>
          <DialogDescription>El vendedor lo lee y lo corrige. El recibo sigue sin confirmar.</DialogDescription></DialogHeader>
        <form className="grid gap-3" onSubmit={guardar} noValidate>
          <div className="grid gap-2 sm:grid-cols-2">{razones.map(razon => <Button key={razon} type="button" variant={motivo === razon ? 'default' : 'outline'} aria-pressed={motivo === razon} className="h-auto min-h-11 whitespace-normal" onClick={() => { escribir(razon); decir(''); }}>{razon.slice(0, -1)}</Button>)}</div>
          <label className="grid gap-1.5 text-sm font-medium">Mensaje para el vendedor<Textarea value={motivo} maxLength={300} placeholder="Escribe qué debe revisar" onChange={evento => escribir(evento.target.value)} /></label>
          {error && <p role="alert" className="text-error">{error}</p>}
          <div className="acciones"><Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => abrir(false)}>Cancelar</Button>
            <Button type="submit" className="min-h-11" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Avisar al vendedor'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
