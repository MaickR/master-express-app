import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Clock3, HandCoins, Receipt, ShoppingBag, Wallet } from 'lucide-react';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Aviso } from '@/shared/components/aviso';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { cn } from '@/shared/lib/utils';
import { CampoImporte } from '@/shared/components/campo-importe';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { AvatarIniciales, EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { PlegarFiltros } from '@/shared/components/plegar-filtros';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import FormularioAbono from './formulario-abono';
import { CampoMedio } from './medio-de-pago';
import { EstadoRecibo, numeroRecibo, VerRecibo } from './recibo-venta';
import RevisionVenta, { ResultadoVenta } from './revision-venta';
import { porResolver } from './sincronizar-borradores';
import { EstadoConsulta, FiltrosVendedor, PaginasConsulta, useListado, VolverAlOrigen } from './vistas-vendedor';

const primerNombre = nombre => (nombre ?? '').trim().split(/\s+/u)[0] ?? '';
export const mensajeCobro = venta => `Hola${venta.nombre ? ' ' + primerNombre(venta.nombre) : ''}. Te escribimos de Master Express.\nTe falta pagar ${formatoCOP(venta.maximo_cop)} de tu compra ${venta.folio ?? ''}${venta.ceremonia ? ' para ' + venta.ceremonia : ''}.\n¿Cuándo puedes completarla?`;

/** Escribe una vez: si la respuesta se pierde, repetir usa el mismo número de operación y no duplica. */
export async function escribirComercial(ruta, cuerpo, campos = []) {
  const signal = AbortSignal.timeout(15000);
  await solicitar('/sanctum/csrf-cookie', signal);
  return (await solicitar('/api/comercial/' + ruta, signal, cuerpo, campos)).json();
}

export default function VentasVendedor({ actorId, borradores }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const venta = parametros.get('venta_id');
  const nueva = ['nueva', 'registro_id', 'paquete_id', 'paquetes'].some(campo => parametros.has(campo));
  const origen = ubicacion.state?.origen;
  // Los recibos tienen su propio módulo. Un enlace guardado con la dirección anterior sigue sirviendo.
  if (!venta && parametros.get('vista') === 'recibos') {
    return <Navigate replace to={rutaVendedor('recibos', { buscar: parametros.get('rbuscar'), estado: parametros.get('restado') })} state={ubicacion.state} />;
  }
  const accion = venta || nueva ? (origen ? <VolverAlOrigen origen={origen} /> :
    <Button asChild variant="outline" className="min-h-11"><Link to={rutaVendedor('ventas')}>Volver a Ventas y saldos</Link></Button>) :
    <><VolverAlOrigen origen={origen} /><Button asChild className="min-h-11 w-full sm:w-auto"><Link to={rutaVendedor('vender')}><ShoppingBag aria-hidden="true" />Vender</Link></Button></>;
  return <>
    <EncabezadoOperativo nivel={1} titulo={venta ? 'Venta' : nueva ? 'Terminar venta' : 'Ventas y saldos'} icono={HandCoins} acciones={accion} ayuda={<AyudaModulo id={nueva && !venta ? 'pendientes-vendedor' : 'ventas-vendedor'} />}
      descripcion={venta || nueva ? undefined : 'Lo que vendiste y lo que falta por cobrar.'} />
    {venta ? <Detalle key={venta + ':' + (parametros.get('abono') ?? '')} actorId={actorId} venta={venta} filas={borradores.filas}
      borradorId={parametros.get('abono')} cobrar={parametros.get('cobrar') === '1'} nueva={ubicacion.state?.registrada} /> :
      nueva ? <RevisionVenta actorId={actorId} filas={borradores.filas}
        abrir={(id, registrada) => navegar(rutaVendedor('ventas', {
          venta_id: id, abono: registrada?.abono,
        }), {
          replace: true, state: { origen, registrada: registrada === true || registrada?.registrada, abonoPendiente: registrada?.abonoPendiente, pedidosCerrados: registrada?.pedidosCerrados },
        })} /> : <Listado actorId={actorId} />}
  </>;
}

/** Lo que falta por recibir manda: «Por pagar» no ha pagado nada, «Debe» ya pagó una parte. */
export function EstadoVenta({ venta }) {
  if (venta.anulada_en) return <EstadoOperativo tono="neutro">Anulada</EstadoOperativo>;
  if (venta.cancelada) return <EstadoOperativo tono="neutro">Ceremonia cancelada</EstadoOperativo>;
  if (venta.saldo_cop === '0') return <EstadoOperativo tono="exito">Pagada</EstadoOperativo>;
  if (venta.maximo_cop === '0') return <EstadoOperativo tono="info">Pago por confirmar</EstadoOperativo>;
  return venta.abonado_cop === '0' ? <EstadoOperativo tono="error">Por pagar</EstadoOperativo> : <EstadoOperativo tono="aviso">Debe</EstadoOperativo>;
}

function Listado({ actorId }) {
  const listado = useListado('ventas');
  const filtros = { ...listado.filtros, page: listado.pagina, por_pagina: 10, propias: 1, opciones: 1, cuenta_consulta: actorId };
  const consulta = useConsultaVendedor(actorId, ['ventas', filtros], signal => leerComercial('ventas', signal, filtros), true, 20000);
  const datos = consulta.datos;
  const estado = { origen: { seccion: 'ventas', url: listado.url, estado: listado.estado } };
  return <section className="space-y-4">
    <FiltrosVendedor seccion="ventas" listado={listado} opciones={datos?.opciones} />
    <EstadoConsulta consulta={consulta} cargando="Buscando tus ventas…" vacio={Object.keys(listado.filtros).length ? 'No encontramos ventas con esos filtros.' : 'Todavía no has hecho ventas. Toca «Vender» para empezar.'} />
    {datos?.data.length > 0 && <ul className="grid gap-3 lg:grid-cols-2">{datos.data.map(fila => {
      const debe = !fila.anulada_en && !fila.cancelada && fila.maximo_cop !== '0';
      return <li key={fila.id} className="tarjeta gap-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
        <EncabezadoTarjeta estado={<EstadoVenta venta={fila} />}>
          <div className="flex min-w-0 items-center gap-3">{fila.nombre && <AvatarIniciales nombre={fila.nombre} />}
            <div className="min-w-0"><h2 className="font-heading text-lg font-semibold leading-snug">{fila.nombre ?? 'Graduando sin datos'}</h2>
              <p className="text-muted-foreground">{[fila.institucion, fila.ceremonia].filter(Boolean).join(' · ')}</p></div></div>
        </EncabezadoTarjeta>
        <p>{(fila.lineas ?? []).map(linea => linea.nombre_paquete).join(', ') || fila.nombre_paquete}<span className="block text-muted-foreground">{[fila.folio, fechaColombiana(fila.created_at)].filter(Boolean).join(' · ')}</span></p>
        {fila.anulada_en && fila.motivo_anulacion && <p>Motivo: {fila.motivo_anulacion}</p>}
        <PagoReportado pago={fila.pago_reportado} />
        <div className="pie-tarjeta space-y-3 border-t pt-3">
          <dl className={cn('grid gap-2 text-center tabular-nums', fila.anulada_en ? 'grid-cols-2' : 'grid-cols-3')}>
            {[['Total', fila.precio_cop], ['Pagó', fila.abonado_cop], ...(fila.anulada_en ? [] : [['Le falta', fila.maximo_cop]])].map(([nombre, valor]) => <div key={nombre} className="min-w-0"><dt className="text-muted-foreground">{nombre}</dt><dd className="font-semibold">{formatoCOP(valor)}</dd></div>)}
          </dl>
          <div className="acciones">
            <Button asChild variant="outline" className="min-h-11"><Link to={rutaVendedor('ventas', { venta_id: fila.id })} state={estado}>Ver venta</Link></Button>
            {debe && <Button asChild className="min-h-11"><Link to={rutaVendedor('ventas', { venta_id: fila.id, cobrar: 1 })} state={estado}><Wallet aria-hidden="true" />Cobrar</Link></Button>}
          </div>
        </div>
      </li>;
    })}</ul>}
    <PaginasConsulta listado={listado} datos={datos} ocupado={consulta.isFetching} etiqueta="Páginas de ventas" />
  </section>;
}

/** El graduando ya avisó un pago desde su portal: el vendedor no debe registrarlo otra vez. */
function PagoReportado({ pago }) {
  if (!pago) return null;
  return <Aviso tono="info" className="w-full text-sm">{pago.cantidad === 1 ? 'Avisó un pago' : `Avisó ${pago.cantidad} pagos`} de {formatoCOP(pago.importe_cop)} en su portal.
    {' '}<span className="font-normal">Finanzas lo está comprobando. No lo registres otra vez.</span></Aviso>;
}

export function RecibosVendedor({ actorId }) {
  const listado = useListado('recibos');
  const { filtros, pagina } = listado;
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => listado.cambiar(nuevos));
  const { estado, ...resto } = filtros;
  const pedidos = { ...resto, ...(estado === 'por-corregir' ? { estado: 'por-verificar', novedad: 1 } : estado ? { estado } : {}), por_pagina: 10 };
  const consulta = useConsultaVendedor(actorId, ['recibos', pedidos, pagina], signal => leerComercial('recibos', signal, { ...pedidos, page: pagina, propias: 1, cuenta_consulta: actorId }), true, 20000);
  const datos = consulta.datos;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Recibos" icono={Receipt} descripcion="Cada pago que recibiste, con su número." ayuda={<AyudaModulo id="recibos-vendedor" />} acciones={<VolverAlOrigen origen={listado.estado?.origen} />} />
    <section className="space-y-4">
      <form {...formulario} aria-label="Buscar recibos" className="panel-filtros" onReset={evento => { evento.preventDefault(); for (const campo of evento.currentTarget.elements) if ('value' in campo) campo.value = ''; formulario.onReset(); }}>
        <label>Buscar por nombre o número<Input name="buscar" placeholder="Busca por nombre o número" type="search" defaultValue={filtros.buscar} maxLength={150} /></label>
        <PlegarFiltros activos={Object.keys(filtros).filter(campo => campo !== 'buscar').length} />
        <label>Estado<select name="estado" defaultValue={filtros.estado ?? ''} className="campo-base">
          <option value="">Todos</option><option value="por-corregir">Por corregir</option><option value="por-verificar">Por confirmar</option><option value="confirmado">Confirmados</option></select></label>
        <label>Desde<CampoFecha name="desde" defaultValue={filtros.desde} /></label>
        <label>Hasta<CampoFecha name="hasta" defaultValue={filtros.hasta} /></label>
        {(modificado || Object.keys(filtros).length > 0) && <Button type="reset" variant="outline">Limpiar filtros</Button>}
        {rangoInvalido && <p role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
      </form>
      <EstadoConsulta consulta={consulta} cargando="Buscando tus recibos…" vacio={Object.keys(filtros).length ? 'No encontramos recibos con esos filtros.' : 'Todavía no has registrado pagos.'} />
      {datos?.data.length > 0 && <ul className="grid gap-3 lg:grid-cols-2">{datos.data.map(fila => <li key={fila.id} className="tarjeta gap-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
        <EncabezadoTarjeta estado={<EstadoRecibo recibo={fila} />}>
          <h2 className="font-heading text-lg font-semibold leading-snug">{fila.nombre ?? 'Graduando sin datos'}</h2>
          <p className="text-muted-foreground">Recibo {numeroRecibo(fila)}{fila.partes > 1 ? ` · parte ${fila.parte} de ${fila.partes}` : ''}</p>
        </EncabezadoTarjeta>
        <p><strong className="block font-heading text-2xl tabular-nums">{formatoCOP(fila.importe_cop)}</strong>{fila.medio} · {fechaColombiana(fila.created_at)}
          <span className="block text-muted-foreground">{[fila.ceremonia, fila.folio].filter(Boolean).join(' · ')}</span></p>
        {fila.novedad && !fila.confirmado_en && <Novedad recibo={fila} actorId={actorId} alCorregir={() => consulta.refetch()} />}
        <div className="acciones">
          <VerRecibo recibo={fila} />
          <Button asChild variant="outline"><Link to={rutaVendedor('ventas', { venta_id: fila.venta_id })} state={{ origen: { seccion: 'recibos', url: listado.url, estado: listado.estado } }}>Ver la venta</Link></Button>
        </div>
      </li>)}</ul>}
      <PaginasConsulta listado={listado} datos={datos} ocupado={consulta.isFetching} etiqueta="Páginas de recibos" />
    </section>
  </>;
}

/** Finanzas no encontró el recibo. Si fue un error al escribirlo, se corrige aquí. El valor de un recibo de varias personas no se cambia. */
function Novedad({ recibo, actorId, alCorregir }) {
  const [abierta, abrir] = useState(false);
  const [error, decir] = useState('');
  const [ocupado, ocupar] = useState(false);
  const operacion = useRef(null);
  const deVarios = recibo.partes > 1;
  const [valor, escribir] = useState(recibo.importe_cop);
  async function corregir(evento) {
    evento.preventDefault();
    if (ocupado) return;
    const datos = Object.fromEntries(Array.from(new FormData(evento.currentTarget), ([campo, valor]) => [campo, String(valor).trim()]));
    if (!datos.serie || !datos.referencia_fisica || !datos.medio) { decir('Completa la serie, el número y cómo pagó.'); return; }
    if (!deVarios) datos.importe_cop = valor;
    if (!deVarios && !/^[1-9]\d{0,9}$/.test(valor)) { decir('Escribe el valor sin puntos ni letras.'); return; }
    const firma = JSON.stringify(datos);
    if (operacion.current?.firma !== firma) operacion.current = { firma, id: crypto.randomUUID() };
    ocupar(true);
    decir('');
    try {
      await escribirComercial(`ventas/${recibo.venta_id}/abonos/${recibo.id}/correccion`, { ...datos, operation_id: operacion.current.id });
      avisar.exito('Recibo corregido', 'Finanzas lo vuelve a comprobar.');
      abrir(false);
      alCorregir();
    } catch (fallo) {
      decir(fallo instanceof ErrorSesion && fallo.aviso ? fallo.aviso : 'No se pudo guardar. Revisa tu conexión y toca otra vez.');
    } finally { ocupar(false); }
  }
  return <Aviso tono="error" className="text-sm">Finanzas dice: {recibo.novedad}
    {recibo.registrado_por === actorId && <Button type="button" variant="outline" className="mt-2 flex min-h-11 text-foreground" onClick={() => { decir(''); abrir(true); }}>Corregir recibo</Button>}
    <Dialog open={abierta} onOpenChange={valor => { if (!ocupado) abrir(valor); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left"><DialogTitle>Corregir recibo</DialogTitle><DialogDescription>Déjalo igual que el talonario. Finanzas lo vuelve a comprobar.</DialogDescription></DialogHeader>
        <form className="grid gap-3" onSubmit={corregir} noValidate>
          <p className="font-semibold">{recibo.nombre} · {formatoCOP(recibo.recibo_total_cop ?? recibo.importe_cop)}</p>
          <label className="grid gap-1.5 text-sm font-medium">Serie del talonario<Input name="serie" placeholder="Escribe la serie" maxLength={40} defaultValue={recibo.serie} required /></label>
          <label className="grid gap-1.5 text-sm font-medium">Número del recibo<Input name="referencia_fisica" placeholder="Escribe el número" maxLength={64} defaultValue={recibo.referencia_fisica} required /></label>
          <label className="grid gap-1.5 text-sm font-medium">Cómo pagó<CampoMedio defaultValue={recibo.medio} /></label>
          {deVarios ? <p className="text-muted-foreground">Este recibo es de {recibo.partes} personas. Su valor no se cambia aquí.</p>
            : <label className="grid gap-1.5 text-sm font-medium">Valor<CampoImporte placeholder="Escribe el valor" value={valor} cambiar={escribir} /><span className="font-normal text-muted-foreground">{/^\d+$/.test(valor) ? formatoCOP(valor) : ''}</span></label>}
          {error && <p role="alert">{error}</p>}
          <div className="acciones"><Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => abrir(false)}>Cancelar</Button>
            <Button type="submit" className="min-h-11" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar corrección'}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </Aviso>;
}

function Anular({ venta, alAnular }) {
  const [abierta, abrir] = useState(false);
  const [motivo, escribir] = useState('');
  const [confirmar, preguntar] = useState(false);
  const [error, decir] = useState('');
  const [ocupado, ocupar] = useState(false);
  const operacion = useRef(null);
  async function anular() {
    if (ocupado) return;
    const texto = motivo.trim();
    if (operacion.current?.texto !== texto) operacion.current = { texto, id: crypto.randomUUID() };
    ocupar(true);
    decir('');
    try {
      await escribirComercial(`ventas/${venta.id}/anulacion`, { operation_id: operacion.current.id, motivo: texto });
      avisar.exito('Venta anulada', 'Ya no cuenta en tus ventas. Puedes volver a venderle a esa persona.');
      abrir(false);
      alAnular();
    } catch (fallo) {
      decir(fallo instanceof ErrorSesion && fallo.aviso ? fallo.aviso : 'No se pudo anular. Revisa tu conexión y vuelve a intentar.');
    } finally { ocupar(false); }
  }
  if (!abierta) return <Button type="button" variant="outline" className="min-h-11" onClick={() => abrir(true)}>Anular venta</Button>;
  return <form className="grid w-full gap-3 rounded-xl border p-4" onSubmit={evento => { evento.preventDefault(); if (motivo.trim().length < 5) decir('Escribe por qué se anula.'); else { decir(''); preguntar(true); } }}>
    <label className="grid gap-1.5 text-sm font-medium">¿Por qué se anula?<Textarea autoFocus placeholder="Escribe el motivo" maxLength={300} value={motivo} onChange={evento => escribir(evento.target.value)} /></label>
    {error && <p role="alert">{error}</p>}
    <div className="acciones"><Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => { decir(''); abrir(false); }}>No anular</Button>
      <Button type="submit" variant="outline" className="min-h-11" disabled={ocupado}>{ocupado ? 'Anulando…' : 'Continuar'}</Button></div>
    <ConfirmacionAccion peligro abierta={confirmar} cambiar={preguntar} titulo="¿Anular esta venta?" descripcion={`${venta.nombre ?? 'La persona'} deja de tener esta compra por ${formatoCOP(venta.precio_cop)}. No se puede deshacer.`} accion="Anular venta" confirmar={() => void anular()} />
  </form>;
}

function Detalle({ actorId, venta, filas, nueva, borradorId, cobrar }) {
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [pagina, cambiar] = useState(1);
  const [abierto, abrir] = useState(Boolean(borradorId || cobrar));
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
  const guardado = locales.find(f => f.operationId === borradorId && ['borrador', 'conflicto'].includes(f.estado));
  // Al corregirlo, el pago rechazado se borra del equipo. El formulario lo conserva hasta que se cierre.
  const ultimo = useRef(null);
  if (guardado) ultimo.current = guardado;
  const borrador = guardado ?? (abierto && ultimo.current?.operationId === borradorId ? ultimo.current : undefined);
  const pendiente = locales.some(porResolver);
  const nombre = ficha?.nombre;
  const debe = ficha && !ficha.anulada_en && !ficha.cancelada && ficha.maximo_cop !== '0';
  const enlace = 'inline-flex min-h-11 items-center font-semibold underline underline-offset-4';
  useEffect(() => {
    if (consulta.isError) {
      entrada.current = {};
      abrir(false);
    }
  }, [consulta.isError]);
  function cerrar(registrado) {
    entrada.current = {};
    abrir(false);
    if (borradorId || cobrar) navegar(rutaVendedor('ventas', { venta_id: venta }), { replace: true, state: ubicacion.state });
    if (registrado) cambiar(1);
    requestAnimationFrame(() => activador.current?.focus());
  }
  return <section aria-label="Detalle de venta" className="space-y-4 rounded-xl border bg-card p-4 [overflow-wrap:anywhere] sm:p-5">
    {!ficha && !contextoAbono && <>
      <EstadoConsulta consulta={consulta} cargando="Buscando la venta…" />
      {!consulta.disponible && <Link className={enlace} to={rutaVendedor('pendientes')}>Ver lo que está sin enviar</Link>}
    </>}
    {contextoAbono && <FormularioAbono actorId={actorId} ficha={contextoAbono} borrador={borrador} entrada={entrada} disponible={false}
      actualizar={() => consulta.refetch()} cerrar={cerrar} />}
    {ficha && <>
      <ResultadoVenta ficha={ficha} nueva={nueva} estado={<EstadoVenta venta={ficha} />} />
      {ficha.anulada_en && <Aviso tono="aviso">Anulada el {fechaColombiana(ficha.anulada_en)}{ficha.anulada_por ? ' por ' + ficha.anulada_por : ''}. <span className="font-normal">{ficha.motivo_anulacion}</span></Aviso>}
      {locales.some(f => f.estado === 'borrador') && !abierto &&
        <Link className={enlace} to={rutaVendedor('pendientes')}>Tienes un pago sin terminar</Link>}
      {ubicacion.state?.abonoPendiente && !pendiente && <p role="status">La venta quedó registrada, pero el pago no.
        {' '}<Link className={enlace} to={rutaVendedor('pendientes')}>Terminar el pago</Link></p>}
      {nueva && ubicacion.state?.pedidosCerrados > 0 && <Aviso tono="info">Cerramos el pedido que tenía en su portal. <span className="font-normal">No lo había pagado. Ahora sigue esta venta.</span></Aviso>}
      <PagoReportado pago={ficha.pago_reportado} />
      {ficha.anulada_en ? null : pendiente ? <Aviso tono="aviso">Hay un pago de esta venta sin enviar. <Link className={enlace} to={rutaVendedor('pendientes')}>Ir a Sin enviar</Link></Aviso> :
        ficha.maximo_cop === '0' ? <Aviso tono={ficha.saldo_cop === '0' ? 'exito' : 'info'}>{ficha.saldo_cop === '0' ? 'Está pagada y confirmada.' : 'Ya pagó todo. Falta que Finanzas confirme.'}</Aviso> :
        abierto ? (borradorId && !borrador ? <Link className={enlace} to={rutaVendedor('pendientes')}>Ver este pago en Sin enviar</Link> :
          <FormularioAbono actorId={actorId} ficha={ficha} borrador={borrador} entrada={entrada} disponible={consulta.disponible}
            actualizar={() => consulta.refetch()} cerrar={cerrar} />) :
          <div className="acciones">
            <Button ref={activador} className="min-h-11" onClick={() => abrir(true)}><Wallet aria-hidden="true" />Registrar pago</Button>
            {debe && <BotonWhatsApp celular={ficha.celular} nombre={nombre} etiqueta="Recordar por WhatsApp" texto={mensajeCobro({ ...ficha, nombre, ceremonia: ficha.ceremonia })} />}
          </div>}
      <h2 className="border-t pt-4 font-heading text-lg font-semibold">Recibos</h2>
      {!recibos.total && <p className="text-sm text-muted-foreground">Todavía no ha pagado nada.</p>}
      <ul className="grid gap-3">{recibos.data.map(r => {
        const recibo = { ...r, nombre, venta_id: ficha.id, folio: ficha.folio, celular: ficha.celular, ceremonia: ficha.ceremonia };
        return <li key={r.id} className="grid gap-3 rounded-xl border p-4 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0 space-y-1">
            <strong className="block text-lg tabular-nums">{formatoCOP(r.importe_cop)}</strong>
            <h3>Recibo {numeroRecibo(r)} · {r.medio}{r.partes > 1 ? ` · parte ${r.parte} de ${r.partes}` : ''}</h3>
            <p className="text-muted-foreground">{fechaColombiana(r.created_at)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <EstadoOperativo tono={r.confirmado_en ? 'exito' : r.novedad ? 'error' : 'aviso'}>{r.confirmado_en ? <><CheckCircle2 aria-hidden="true" />Confirmado</> : <><Clock3 aria-hidden="true" />{r.novedad ? 'Por corregir' : 'Por confirmar'}</>}</EstadoOperativo>
            <VerRecibo recibo={recibo} />
          </div>
          {r.novedad && !r.confirmado_en && <div className="sm:col-span-2"><Novedad recibo={recibo} actorId={actorId} alCorregir={() => consulta.refetch()} /></div>}
        </li>;
      })}</ul>
      <PaginasConsulta listado={{ pagina, cambiar: (_, n) => cambiar(n) }} datos={recibos} ocupado={consulta.isFetching} etiqueta="Páginas de recibos" />
      {!ficha.anulada_en && recibos.total === 0 && !ficha.pago_reportado && !pendiente && consulta.disponible && <div className="border-t pt-4"><Anular venta={ficha} alAnular={() => consulta.refetch()} /></div>}
    </>}
  </section>;
}
