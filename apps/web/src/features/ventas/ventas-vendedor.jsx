import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock3, Plus, Receipt, ShoppingBag } from 'lucide-react';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { EstadoConsulta, FiltrosVendedor, PaginasConsulta, useListado, VolverAlOrigen } from './vistas-vendedor';
import RevisionVenta, { ResultadoVenta } from './revision-venta';
import FormularioAbono from './formulario-abono';
import { porResolver } from './sincronizar-borradores';
import { Aviso } from '@/shared/components/aviso';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { EncabezadoTarjeta } from '@/shared/components/composicion-operativa';

export default function VentasVendedor({ actorId, borradores }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const venta = parametros.get('venta_id');
  const nueva = ['nueva', 'registro_id', 'paquete_id', 'paquetes'].some(campo => parametros.has(campo));
  const origen = ubicacion.state?.origen;
  const volver = rutaVendedor('ventas');
  const titulo = venta || !nueva ? 'Ventas y recibos' : parametros.has('borrador') ? 'Revisar venta' : 'Nueva venta';
  const accion = venta || nueva ? (origen ? <VolverAlOrigen origen={origen} /> :
    <Button asChild variant="outline" className="min-h-11"><Link to={volver}>Volver al listado</Link></Button>) :
    <><VolverAlOrigen origen={origen} />
      <Button asChild className="min-h-11"><Link to={rutaVendedor('ventas', { nueva: 1 })}
        state={{ origen: { seccion: 'ventas', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}><Plus />Nueva venta</Link></Button></>;
  return <>
    <EncabezadoOperativo nivel={1} titulo={titulo} icono={Receipt} acciones={accion} ayuda={<AyudaModulo id="ventas-vendedor" />} />
    {venta ? <Detalle key={venta + ':' + (parametros.get('abono') ?? '')} actorId={actorId} venta={venta} filas={borradores.filas}
      borradorId={parametros.get('abono')} nueva={ubicacion.state?.registrada} /> :
      nueva ? <RevisionVenta actorId={actorId} filas={borradores.filas}
        abrir={(id, registrada) => navegar(rutaVendedor('ventas', {
          venta_id: id, abono: registrada?.abono,
        }), {
          replace: true, state: { origen, registrada: registrada === true || registrada?.registrada, abonoPendiente: registrada?.abonoPendiente, pedidosCerrados: registrada?.pedidosCerrados },
        })} /> : <Listado actorId={actorId} />}
  </>;
}

function Listado({ actorId }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const vista = new URLSearchParams(ubicacion.search).get('vista') === 'recibos' ? 'recibos' : 'ventas';
  const listado = useListado('ventas');
  const filtros = { ...listado.filtros, page: listado.pagina, propias: 1, opciones: 1, cuenta_consulta: actorId };
  const consulta = useConsultaVendedor(actorId, ['ventas', filtros], signal => leerComercial('ventas', signal, filtros), vista === 'ventas', 20000);
  const datos = consulta.datos;
  function cambiarVista(id) {
    const parametros = new URLSearchParams(ubicacion.search);
    if (id === 'recibos') parametros.set('vista', id);
    else parametros.delete('vista');
    navegar(ubicacion.pathname + '?' + parametros, { replace: true, state: ubicacion.state });
  }

  function moverPestana(evento) {
    const otra = vista === 'ventas' ? 'recibos' : 'ventas';
    const destinos = { ArrowLeft: otra, ArrowRight: otra, Home: 'ventas', End: 'recibos' };
    const destino = destinos[evento.key];
    if (!destino) return;
    evento.preventDefault();
    evento.currentTarget.querySelector('#pestana-' + destino)?.focus();
    cambiarVista(destino);
  }

  return <section className="space-y-4">
    <div role="tablist" aria-label="Ventas y recibos" className="pestanas" onKeyDown={moverPestana}>
      {[['ventas', 'Ventas', ShoppingBag], ['recibos', 'Recibos', Receipt]].map(([id, etiqueta, Icono]) => <button key={id} type="button" role="tab"
        id={'pestana-' + id} aria-controls={'panel-' + id} tabIndex={vista === id ? 0 : -1}
        aria-selected={vista === id} className="pestana"
        onClick={() => cambiarVista(id)}>
        <Icono aria-hidden="true" />{etiqueta}
      </button>)}
    </div>
    <div role="tabpanel" id="panel-recibos" aria-labelledby="pestana-recibos" hidden={vista !== 'recibos'}>
      {vista === 'recibos' && <Recibos actorId={actorId} />}
    </div>
    <div role="tabpanel" id="panel-ventas" aria-labelledby="pestana-ventas" hidden={vista !== 'ventas'} className={vista === 'ventas' ? 'space-y-4' : ''}>
    {vista === 'ventas' && <>
    <FiltrosVendedor seccion="ventas" listado={listado} opciones={datos?.opciones} />
    <EstadoConsulta consulta={consulta} cargando="Consultando ventas…" vacio="No hay ventas para esta consulta." />
    {datos?.data.map(fila => <article key={fila.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex min-w-0 items-start gap-3">
        {fila.nombre && <AvatarIniciales nombre={fila.nombre} />}
        <div className="min-w-0 flex-1 space-y-1"><h2 className="font-heading text-lg font-semibold">{fila.nombre ?? 'Inscripción no disponible'}</h2></div>
        <EstadoOperativo tono={fila.saldo_cop === '0' ? 'exito' : 'aviso'}>
          {fila.saldo_cop === '0' ? 'Recaudo confirmado' : fila.cancelada ? 'Ceremonia cancelada' : fila.por_verificar_cop !== '0' ? 'Abonos por verificar' : 'Saldo pendiente'}
        </EstadoOperativo>
      </div>
      <div className="space-y-1">
        {fila.nombre && <p>{fila.institucion} · {fila.ceremonia}</p>}
        <p className="text-muted-foreground">{(fila.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || fila.nombre_paquete} · {fechaColombiana(fila.created_at)}{fila.folio ? ' · ' + fila.folio : ''}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <dl className="flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
          <div><dt>Total vendido</dt><dd className="font-semibold">{formatoCOP(fila.precio_cop)}</dd></div>
          <div><dt>{fila.cancelada ? 'En ceremonia cancelada' : 'Saldo por recaudar'}</dt><dd className="font-semibold">{formatoCOP(fila.saldo_cop)}</dd></div>
        </dl>
        <PagoReportado pago={fila.pago_reportado} />
        <Button asChild variant="outline"><Link to={rutaVendedor('ventas', { venta_id: fila.id })}
          state={{ origen: { seccion: 'ventas', url: listado.url, estado: listado.estado } }}>Consultar venta</Link></Button>
      </div>
    </article>)}
    <PaginasConsulta listado={listado} datos={datos} ocupado={consulta.isFetching} etiqueta="Páginas de ventas" />
    </>}</div>
  </section>;
}

/** El graduando ya avisó un pago desde su portal: el vendedor no debe registrarlo otra vez. */
function PagoReportado({ pago, detalle = false }) {
  if (!pago) return null;
  return <Aviso tono="info" className="w-full">{pago.cantidad === 1 ? 'El graduando avisó un pago' : `El graduando avisó ${pago.cantidad} pagos`} de {formatoCOP(pago.importe_cop)}.
    {' '}<span className="font-normal">{detalle ? 'Finanzas lo está verificando y todavía no baja el saldo. No registres ese mismo dinero como abono.' : 'Finanzas lo está verificando. No lo registres otra vez.'}</span></Aviso>;
}

function Recibos({ actorId }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const candidato = Number(parametros.get('rpage'));
  const pagina = Number.isInteger(candidato) && candidato > 0 && candidato <= 1000000 ? candidato : 1;
  const filtros = { buscar: parametros.get('rbuscar') ?? '', estado: parametros.get('restado') ?? '', desde: parametros.get('rdesde') ?? '', hasta: parametros.get('rhasta') ?? '' };
  function aplicar(nuevos, nuevaPagina = 1) {
    const siguientes = new URLSearchParams(ubicacion.search);
    for (const campo of ['buscar', 'estado', 'desde', 'hasta']) {
      if (nuevos[campo]) siguientes.set('r' + campo, nuevos[campo]);
      else siguientes.delete('r' + campo);
    }
    if (nuevaPagina > 1) siguientes.set('rpage', nuevaPagina);
    else siguientes.delete('rpage');
    navegar(ubicacion.pathname + '?' + siguientes, { replace: true, state: ubicacion.state });
  }
  const { formulario, rangoInvalido } = useFiltrosAutomaticos(aplicar);
  const consulta = useConsultaVendedor(actorId, ['recibos', filtros, pagina], signal => leerComercial('recibos', signal, {
    ...Object.fromEntries(Object.entries(filtros).filter(([, valor]) => valor)), page: pagina, propias: 1, cuenta_consulta: actorId,
  }), true, 20000);
  const datos = consulta.datos;
  return <div className="space-y-4">
    <form {...formulario} className="panel-filtros">
      <label>Buscar graduando, serie o recibo
        <Input name="buscar" placeholder="Busca por nombre o recibo" type="search" defaultValue={filtros.buscar} maxLength={150} className="min-h-11" />
      </label>
      <label>Estado
        <select name="estado" defaultValue={filtros.estado} className="campo-base">
          <option value="">Todos</option>
          <option value="por-verificar">Por verificar</option>
          <option value="confirmado">Confirmado</option>
        </select>
      </label>
      <label>Desde<CampoFecha name="desde" defaultValue={filtros.desde} /></label>
      <label>Hasta<CampoFecha name="hasta" defaultValue={filtros.hasta} /></label>
      <Button type="submit" variant="outline">Aplicar filtros</Button>
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    <EstadoConsulta consulta={consulta} cargando="Consultando recibos…" vacio="No hay recibos para esta consulta." />
    {datos?.data.map(fila => <article key={fila.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
      <EncabezadoTarjeta className="space-y-1" estado={<EstadoOperativo tono={fila.confirmado_en ? 'exito' : 'aviso'}>{fila.confirmado_en ? 'Confirmado' : 'Por verificar'}</EstadoOperativo>}>
        <h2 className="font-heading text-lg font-semibold">{fila.nombre ?? 'Graduando no disponible'}</h2>
        <p>Serie {fila.serie} · Recibo {fila.referencia_fisica}</p>
        <p className="text-muted-foreground">{fila.ceremonia ?? 'Ceremonia no disponible'} · {fechaColombiana(fila.created_at)}{fila.folio ? ' · Venta ' + fila.folio : ''}</p>
      </EncabezadoTarjeta>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <strong className="text-lg tabular-nums">{formatoCOP(fila.importe_cop)}</strong>
        <Button asChild variant="outline"><Link to={rutaVendedor('ventas', { venta_id: fila.venta_id })}
          state={{ origen: { seccion: 'ventas', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}>Consultar venta</Link></Button>
      </div>
    </article>)}
    <PaginasConsulta listado={{ pagina, filtros: {}, cambiar: (_, numero) => aplicar(filtros, numero) }}
      datos={datos} ocupado={consulta.isFetching} etiqueta="Páginas de recibos" />
  </div>;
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
    ? { id: consulta.data.id, maximo_cop: consulta.data.maximo_cop, minimo_cop: consulta.data.minimo_cop } : null;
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
      {ubicacion.state?.abonoPendiente && !pendiente && <p role="status">La venta quedó registrada.
        {' '}<Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Revisar el estado del abono</Link></p>}
      {nueva && ubicacion.state?.pedidosCerrados > 0 && <Aviso tono="info">Cerramos el pedido que tenía en su portal. <span className="font-normal">No lo había pagado. Ahora sigue esta venta.</span></Aviso>}
      <PagoReportado pago={ficha.pago_reportado} detalle />
      {pendiente ? <p role="status">Revisa el resultado del abono antes de continuar. <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Operaciones pendientes</Link></p> :
        ficha.maximo_cop === '0' ? <p role="status">{ficha.saldo_cop === '0' ? 'El recaudo está confirmado.' : 'Ya se registró el total. Finanzas debe verificar los abonos.'}</p> :
        abierto ? (borradorId && !borrador ? <Link className="inline-flex min-h-11 items-center underline" to={rutaVendedor('pendientes')}>Revisar operación en el dispositivo</Link> :
          <FormularioAbono actorId={actorId} ficha={ficha} borrador={borrador} entrada={entrada} disponible={consulta.disponible}
            actualizar={() => consulta.refetch()} cerrar={cerrar} />) :
          <Button ref={activador} className="flex min-h-11" onClick={() => abrir(true)}><Plus />Registrar abono</Button>}
      <h2 className="font-heading text-lg font-semibold">Recibos registrados</h2>
      {!recibos.total && <p className="text-sm text-muted-foreground">Aún no hay recibos registrados.</p>}
      {recibos.data.map(r => <article key={r.id} className="flex items-start justify-between gap-3 border-t pt-3 text-sm">
        <div className="min-w-0 space-y-1">
          <h3 className="font-semibold">Serie {r.serie} · Recibo {r.referencia_fisica}</h3>
          <p>{r.medio} · {r.registrado_por === actorId ? 'Registrado por ti' : 'Registrado'} el {fechaColombiana(r.created_at)}</p>
          {r.confirmado_en && <p>Finanzas confirmó el {fechaColombiana(r.confirmado_en)}</p>}
        </div>
        <div className="grid shrink-0 justify-items-end gap-1">
          <EstadoOperativo tono={r.confirmado_en ? 'exito' : 'aviso'}>{r.confirmado_en
            ? <><CheckCircle2 className="size-4 shrink-0" />Confirmado</> : <><Clock3 className="size-4 shrink-0" />Por verificar</>}</EstadoOperativo>
          <strong className="text-lg tabular-nums">{formatoCOP(r.importe_cop)}</strong>
        </div>
      </article>)}
      <PaginasConsulta listado={{ pagina, cambiar: (_, n) => cambiar(n) }} datos={recibos} ocupado={consulta.isFetching} etiqueta="Páginas de recibos" />
    </>}
  </section>;
}
