import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock3, Plus, Receipt } from 'lucide-react';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Button } from '@/shared/ui/button';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { EstadoConsulta, FiltrosVendedor, PaginasConsulta, useListado, VolverAlOrigen } from './vistas-vendedor';
import RevisionVenta, { ResultadoVenta } from './revision-venta';
import FormularioAbono from './formulario-abono';
import { porResolver } from './sincronizar-borradores';

export default function VentasVendedor({ actorId, borradores }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const venta = parametros.get('venta_id');
  const nueva = ['nueva', 'registro_id', 'paquete_id'].some(campo => parametros.has(campo));
  const origen = ubicacion.state?.origen;
  const volver = rutaVendedor('ventas');
  const titulo = venta || !nueva ? 'Ventas y recibos' : parametros.has('borrador') ? 'Revisar venta' : 'Nueva venta';
  const accion = venta || nueva ? (origen ? <VolverAlOrigen origen={origen} /> :
    <Button asChild variant="outline" className="min-h-11"><Link to={volver}>Volver al listado</Link></Button>) :
    <><VolverAlOrigen origen={origen} />
      <Button asChild className="min-h-11"><Link to={rutaVendedor('ventas', { nueva: 1 })}
        state={{ origen: { seccion: 'ventas', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}><Plus />Nueva venta</Link></Button></>;
  return <>
    <EncabezadoOperativo nivel={1} titulo={titulo} icono={Receipt} acciones={accion} />
    {venta ? <Detalle key={venta + ':' + (parametros.get('abono') ?? '')} actorId={actorId} venta={venta} filas={borradores.filas}
      borradorId={parametros.get('abono')} nueva={ubicacion.state?.registrada} /> :
      nueva ? <RevisionVenta key={ubicacion.search} actorId={actorId} filas={borradores.filas}
        abrir={(id, registrada) => navegar(rutaVendedor('ventas', { venta_id: id }), {
          replace: !!registrada, state: { origen, registrada },
        })} /> : <Listado actorId={actorId} />}
  </>;
}

function Listado({ actorId }) {
  const listado = useListado('ventas');
  const filtros = { ...listado.filtros, page: listado.pagina, propias: 1, opciones: 1, cuenta_consulta: actorId };
  const consulta = useConsultaVendedor(actorId, ['ventas', filtros], signal => leerComercial('ventas', signal, filtros), true, 20000);
  const datos = consulta.datos;
  return <section className="space-y-4">
    <FiltrosVendedor seccion="ventas" listado={listado} opciones={datos?.opciones} />
    <EstadoConsulta consulta={consulta} cargando="Consultando ventas…" vacio="No hay ventas para esta consulta." />
    {datos?.data.map(fila => <article key={fila.id} className="grid min-w-0 items-center gap-4 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere] xl:grid-cols-[1fr_1fr_auto]">
      <div className="flex min-w-0 items-start gap-3">
        {fila.nombre && <AvatarIniciales nombre={fila.nombre} />}
        <div className="min-w-0 space-y-1"><h2 className="font-heading text-lg font-semibold">{fila.nombre ?? 'Inscripción no disponible'}</h2>
          {fila.nombre && <p>{fila.institucion} · {fila.ceremonia}</p>}
          <p className="text-muted-foreground">{fila.nombre_paquete} · {fechaColombiana(fila.created_at)} · Venta {fila.id.slice(0, 8)}</p>
        </div>
      </div>
      <div className="space-y-2">
        <EstadoOperativo tono={fila.saldo_cop === '0' ? 'exito' : 'aviso'}>
          {fila.saldo_cop === '0' ? 'Pagada' : fila.por_verificar_cop !== '0' ? 'Abonos por verificar' : 'Saldo pendiente'}
        </EstadoOperativo>
        <dl className="flex flex-wrap gap-x-5 gap-y-2 tabular-nums">
          <div><dt>Total vendido</dt><dd className="font-semibold">{formatoCOP(fila.precio_cop)}</dd></div>
          <div><dt>Saldo por recaudar</dt><dd className="font-semibold">{formatoCOP(fila.saldo_cop)}</dd></div>
        </dl>
      </div>
      <Button asChild variant="outline" className="min-h-11"><Link to={rutaVendedor('ventas', { venta_id: fila.id })}
        state={{ origen: { seccion: 'ventas', url: listado.url, estado: listado.estado } }}>Consultar venta</Link></Button>
    </article>)}
    <PaginasConsulta listado={listado} datos={datos} ocupado={consulta.isFetching} etiqueta="Páginas de ventas" />
  </section>;
}

function Detalle({ actorId, venta, filas, nueva, borradorId }) {
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [pagina, cambiar] = useState(1);
  const [abierto, abrir] = useState(!!borradorId);
  // Cambiar entre la ficha en línea y la provisional remonta el formulario.
  const entrada = useRef({});
  const activador = useRef(null);
  const consulta = useConsultaVendedor(actorId, ['venta-propia', venta, pagina],
    signal => leerComercial('ventas/' + encodeURIComponent(venta), signal, { propias: 1, page: pagina, cuenta_consulta: actorId }), true, 20000);
  const ficha = consulta.datos;
  const contextoAbono = abierto && consulta.isSuccess && !navigator.onLine
    ? { id: consulta.data.id, maximo_cop: consulta.data.maximo_cop } : null;
  const recibos = ficha?.recibos;
  const vinculadas = new Set(filas.filter(f => f.tipo === 'venta' && f.resultado === venta).map(f => f.operationId));
  const locales = filas.filter(f => f.tipo === 'abono' && (f.ventaId === venta || vinculadas.has(f.dependeDe)));
  const borrador = locales.find(f => f.operationId === borradorId && f.estado === 'borrador');
  const pendiente = locales.some(porResolver);
  useEffect(() => {
    if (consulta.isError) {
      entrada.current = {};
      abrir(false);
    }
  }, [consulta.isError]);
  function cerrar(registrado) {
    entrada.current = {};
    abrir(false);
    if (borradorId) navegar(rutaVendedor('ventas', { venta_id: venta }), { replace: true, state: ubicacion.state });
    if (registrado) cambiar(1);
    requestAnimationFrame(() => activador.current?.focus());
  }
  return <section aria-label="Detalle de venta" className="space-y-4 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]">
    {!ficha && !contextoAbono && <>
      <EstadoConsulta consulta={consulta} cargando="Consultando venta y recibos…" />
      {!consulta.disponible && <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Consultar operaciones locales</Link>}
    </>}
    {contextoAbono && <FormularioAbono actorId={actorId} ficha={contextoAbono} borrador={borrador} entrada={entrada} disponible={false}
      actualizar={() => consulta.refetch()} cerrar={cerrar} />}
    {ficha && <>
      <ResultadoVenta ficha={ficha} nueva={nueva} />
      {locales.some(f => f.estado === 'borrador') && !abierto &&
        <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Revisar borradores de abono</Link>}
      {pendiente ? <p role="status">Revisa el resultado del abono antes de continuar. <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Operaciones pendientes</Link></p> :
        ficha.maximo_cop === '0' ? <p role="status">{ficha.saldo_cop === '0' ? 'Venta pagada.' : 'Ya se registró el total. Finanzas debe verificar los abonos.'}</p> :
        abierto ? (borradorId && !borrador ? <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Revisar operación en el dispositivo</Link> :
          <FormularioAbono actorId={actorId} ficha={ficha} borrador={borrador} entrada={entrada} disponible={consulta.disponible}
            actualizar={() => consulta.refetch()} cerrar={cerrar} />) :
          <Button ref={activador} className="flex min-h-11" onClick={() => abrir(true)}><Plus />Registrar abono</Button>}
      <h2 className="font-heading text-lg font-semibold">Recibos registrados</h2>
      {!recibos.total && <p className="text-sm text-muted-foreground">Aún no hay recibos registrados.</p>}
      {recibos.data.map(r => <article key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t pt-3 text-sm">
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold">Serie {r.serie} · Recibo {r.referencia_fisica}</h3>
          <p>{r.medio} · {r.registrado_por === actorId ? 'Registrado por ti' : 'Registrado'} el {fechaColombiana(r.created_at)}</p>
          {r.confirmado_en && <p>Finanzas confirmó el {fechaColombiana(r.confirmado_en)}</p>}
        </div>
        <div className="grid justify-items-start gap-1 sm:justify-items-end">
          <strong className="text-lg tabular-nums">{formatoCOP(r.importe_cop)}</strong>
          <EstadoOperativo tono={r.confirmado_en ? 'exito' : 'aviso'}>{r.confirmado_en
            ? <><CheckCircle2 className="mr-1 size-4" />Confirmado</> : <><Clock3 className="mr-1 size-4" />Por verificar</>}</EstadoOperativo>
        </div>
      </article>)}
      <PaginasConsulta listado={{ pagina, cambiar: (_, n) => cambiar(n) }} datos={recibos} ocupado={consulta.isFetching} etiqueta="Páginas de recibos" />
    </>}
  </section>;
}
