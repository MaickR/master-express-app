import { Paginador } from '@/shared/components/paginador';
import { useRef, useState } from 'react';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import ImportesVenta from './importes-venta';
import SegundaCopia from './segunda-copia';

const RUTA = '/api/comercial/ventas';

function Autoria({ fila }) {
  if (fila.origen === 'portal') return <span className="block text-sm text-muted-foreground">Portal · La compró el graduando, sin vendedor</span>;
  return <span className="block text-sm text-muted-foreground">
    {fila.vendedor} · Cuenta {fila.vendedor_id} · {!fila.cuenta_activa ? 'Cuenta suspendida' :
      fila.rol_vendedor ? 'Vendedor activo' : 'Sin rol Vendedor'}
  </span>;
}

export function Ventas({ actorId, periodo = {}, atencion = '', alFiltrarAtencion, tituloRef, encabezadoExterno = false }) {
  const [autor, filtrar] = useState({});
  const [invalida, validar] = useState(false);
  const { formulario, modificado } = useFiltrosAutomaticos(filtrar);
  return <section className="space-y-3">
    {!encabezadoExterno && <h2 ref={tituloRef} tabIndex={-1} data-titulo-operativo className="font-heading text-xl font-semibold">Ventas y recibos</h2>}
    <div className={alFiltrarAtencion ? 'grid items-end gap-3 lg:grid-cols-[3fr_1fr]' : ''}>
      <form className="grid min-w-0 items-end gap-3 sm:grid-cols-[2fr_1fr_auto]" aria-label="Buscar ventas por autor" {...formulario}
        onChange={evento => {
          validar(!evento.currentTarget.checkValidity());
          formulario.onChange(evento);
        }} onReset={() => { validar(false); formulario.onReset(); }}>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Vendedor que registró la venta
          <Input className="min-h-11" name="vendedor" type="search" maxLength={150} placeholder="Busca por nombre o Portal" />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">Cuenta interna
          <Input placeholder="Escribe el número" name="vendedor_id" inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} aria-invalid={invalida} aria-describedby={invalida ? "error-cuenta" : undefined} />
        </label>
        {modificado && <Button type="reset" variant="outline" className="min-h-11">Limpiar vendedor</Button>}
      </form>
      {alFiltrarAtencion && <label className="grid min-w-0 gap-1.5 text-sm font-medium">Filtrar ventas
        <select className="campo-base" value={atencion} onChange={evento => {
          alFiltrarAtencion(evento.target.value);
        }}>
          <option value="">Todas las ventas</option>
          <option value="saldo-pendiente">Ventas con saldo pendiente</option>
          <option value="abonos-por-confirmar">Ventas con abonos por confirmar</option>
          <option value="en-canceladas">Ventas en ceremonias canceladas</option>
        </select>
      </label>}
    </div>
    <p className="text-sm text-muted-foreground">Incluye cuentas suspendidas o sin rol Vendedor. Estos filtros solo afectan el listado de ventas.</p>
    {invalida ? <p id="error-cuenta" role="alert" className="text-sm text-error">Escribe el número de cuenta sin letras ni ceros iniciales.</p> :
      <ResultadosVentas key={JSON.stringify([actorId, periodo, atencion, autor])}
        actorId={actorId} periodo={periodo} atencion={atencion} autor={autor} />}
  </section>;
}

function ResultadosVentas({ actorId, periodo, atencion, autor }) {
  const [pagina, cambiar] = useState(1);
  const [venta, seleccionar] = useState(null);
  const activador = useRef(null);
  const panel = useRef(null);
  function abrir(id, boton) {
    if (boton) activador.current = boton;
    cambiarRecibos(1);
    seleccionar(id);
    requestAnimationFrame(() => (id ? panel : activador).current?.focus());
  }
  const [paginaRecibos, cambiarRecibos] = useState(1);
  const lista = useQuery({ queryKey: ['comercial', actorId, 'historial', pagina, periodo, atencion, autor],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '?' + new URLSearchParams({
      ...periodo, ...autor, historial: 1, ...(atencion && { atencion }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const detalle = useQuery({ queryKey: ['comercial', actorId, 'detalle-historico', venta, paginaRecibos, atencion], enabled: !!venta,
    queryFn: async ({ signal }) => (await solicitar(RUTA + '/' + encodeURIComponent(venta) + '?' + new URLSearchParams({
      historial: 1, page: paginaRecibos, ...(atencion === 'abonos-por-confirmar' && { atencion }),
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const ficha = detalle.isSuccess && detalle.data;
  return <>
    {lista.isPending && <p role="status">Consultando ventas…</p>}
    {lista.isError && <p role="status">La consulta comercial no está disponible. <Button variant="outline" onClick={() => lista.refetch()}>Reintentar</Button></p>}
    {lista.isSuccess && <>{!lista.data.total && <p role="status">{atencion || Object.keys(autor).length || Object.keys(periodo).length ? 'Sin ventas para este filtro.' : 'Sin ventas registradas.'}</p>}
      {lista.data.data.map(fila => <button key={fila.id} className="panel-acceso w-full flex-wrap justify-between text-left [overflow-wrap:anywhere]"
        aria-expanded={venta === fila.id} onClick={evento => abrir(fila.id, evento.currentTarget)}>
        <span className="min-w-0 space-y-1"><strong>{(fila.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || fila.nombre_paquete} · {formatoCOP(fila.precio_cop)}</strong>
          <Autoria fila={fila} />
          <span className="block text-sm">{fechaColombiana(fila.created_at)}{fila.folio ? ' · ' + fila.folio : ''}</span>
        </span>
        <span className="text-sm tabular-nums">Avisado {formatoCOP(fila.pago_reportado?.importe_cop ?? '0')} · Registrado {formatoCOP(fila.abonado_cop)} · Confirmado {formatoCOP(fila.recaudado_cop)} · <strong>{fila.cancelada ? 'En ceremonia cancelada' : 'Saldo'} {formatoCOP(fila.saldo_cop)}</strong></span>
      </button>)}
      <Paginador pagina={pagina} ultima={lista.data.last_page} cambiar={n => { cambiar(n); seleccionar(null); }} /></>}
    {venta && <section aria-label="Detalle de venta" tabIndex={-1} ref={panel} className="scroll-mt-20 rounded-xl border bg-card p-4 space-y-4 [overflow-wrap:anywhere] [&_button]:min-h-11">
      <div className="acciones">
        <Button variant="outline" onClick={() => abrir(null)}>Cerrar detalle</Button>
      </div>
      {detalle.isPending && <p>Consultando recibos…</p>}
      {detalle.error?.estado === 404 && <p role="alert">Esta venta ya no está disponible en tu ámbito.</p>}
      {detalle.isError && <Button onClick={() => detalle.refetch()}>Reintentar detalle</Button>}
      {ficha && <><div><h3 className="font-heading text-lg font-semibold">{(ficha.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || ficha.nombre_paquete}</h3>
        <Autoria fila={ficha} />
        <p className="text-sm">{fechaColombiana(ficha.created_at)}{ficha.folio ? ' · ' + ficha.folio : ''}</p></div>
        {(ficha.lineas?.length ? ficha.lineas : [{ nombre_paquete: ficha.nombre_paquete, precio_cop: ficha.precio_cop, componentes: ficha.componentes }]).map(linea => <div key={linea.posicion ?? linea.paquete_id ?? linea.nombre_paquete} className="text-sm">
          <p className="font-medium">{linea.nombre_paquete}{linea.precio_cop ? ' · ' + formatoCOP(linea.precio_cop) : ''}</p>
          {(linea.componentes ?? []).map((componente, indice) => <p key={indice}>{componente.nombre} × {componente.cantidad}</p>)}
        </div>)}
        <ImportesVenta venta={ficha} />
        <SegundaCopia actorId={actorId} venta={ficha.id} lineas={ficha.lineas ?? []} copias={ficha.copias_autorizadas} />
        {!ficha.recibos.total && <p>{atencion === 'abonos-por-confirmar' ? 'Sin abonos por confirmar.' : 'Sin abonos registrados.'}</p>}
        {ficha.recibos.data.map(r => <div key={r.id} className="space-y-2 border-b pb-2">
          <p className="break-words">{r.serie} · {r.referencia_fisica} · {formatoCOP(r.importe_cop)} · {r.medio} · {r.confirmado_en ? 'Confirmado' : 'Por verificar'}</p>
          <p className="text-sm text-muted-foreground">Registró {r.registrador} · {fechaColombiana(r.created_at)}</p>
          {r.confirmado_en && <p className="text-sm text-muted-foreground">Confirmó {r.confirmador} · {fechaColombiana(r.confirmado_en)}</p>}
        </div>)}
        <Paginador pagina={paginaRecibos} ultima={ficha.recibos.last_page} cambiar={cambiarRecibos} /></>}
    </section>}
  </>;
}
