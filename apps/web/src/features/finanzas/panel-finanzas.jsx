import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Banknote, CalendarX2, ChevronRight, CircleCheck, FileSpreadsheet, Home, Landmark, Receipt, RefreshCw, Scale, ShoppingBag, Wallet } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import IndicadoresPanel from '@/shared/components/IndicadoresPanel';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { Button } from '@/shared/ui/button';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { formatoCOP } from './cliente-gastos';
import { rutaFinanzas, useConsultaFinanciera, useNavegacionFinanciera } from './consultas-finanzas';
import { BandejaFinanciera, DetalleFinanciero } from './movimientos-finanzas';
import { useConfirmacionRecaudo } from './usar-confirmacion-recaudo';
import { usePagoGasto } from './usar-pago-gasto';
import { GastosPendientes, PagoGasto } from './pagos-gastos';
import Conciliacion from './conciliacion';
import PagosPorVerificar, { usePagosPorVerificar } from './pagos-por-verificar';

const InformeVentas = lazy(() => import('@/features/reportes/Reportes').then(m => ({ default: m.InformeVentas })));
const hora = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });

function grupos(gastos) {
  const destinos = [
    { id: 'pagos', label: 'Pagos por verificar', icon: Landmark },
    { id: 'recaudos', label: 'Recaudos', icon: Receipt },
    { id: 'ventas', label: 'Ventas y cartera', icon: Wallet },
  ];
  return [
    { id: 'inicio', destinos: [{ id: 'panel', label: 'Inicio', icon: Home }] },
    { id: 'ventas', label: 'Ventas y pagos', icon: Receipt, destinos },
    ...(gastos ? [{ id: 'dinero', label: 'Dinero', icon: Wallet, destinos: [
      { id: 'gastos', label: 'Gastos', icon: Banknote },
      { id: 'conciliacion', label: 'Conciliación', icon: Scale },
    ] }] : []),
  ];
}

function Tarea({ icono: Icono, cantidad, singular, plural, ayuda, importe, destino, cartera }) {
  return <Link to={destino} className="grid min-h-11 grid-cols-[36px_1fr_18px] items-center gap-x-3 gap-y-1 py-3.5 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring sm:grid-cols-[36px_1fr_auto_18px]">
    <span className={cartera ? 'grid size-9 place-items-center rounded-lg bg-info-suave text-info' : 'panel-indicador__icono'} data-tono="aviso"><Icono className="size-[18px]" aria-hidden /></span>
    <span><strong className="font-semibold text-interactivo">{cantidad} {cantidad === 1 ? singular : plural}</strong>
      <span className="block text-xs text-muted-foreground">{ayuda}</span></span>
    <strong className="col-start-2 tabular-nums sm:col-start-auto">{formatoCOP(importe)}</strong>
    <ChevronRight className="col-start-3 row-start-1 row-end-3 size-[18px] sm:col-auto sm:row-auto" aria-hidden />
  </Link>;
}

function SinCifras({ mensaje }) {
  return <>
    <div role="alert" className="space-y-1 rounded-xl bg-error-suave p-4 text-error">
      <h2 className="aviso-linea font-bold">{mensaje}</h2><p>Las cifras no están disponibles. Intenta consultar de nuevo.</p>
    </div>
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-3 text-lg font-bold">Por atender</h2>
      {['Recibos por verificar', 'Gastos por pagar', 'Ventas con saldo'].map(nombre =>
        <p key={nombre} className="flex flex-wrap justify-between gap-2 border-t py-3">{nombre}<span>Sin información</span></p>)}
    </section>
  </>;
}

function Inicio({ identidad, consulta, portal, impedimento, reintentar, retorno }) {
  const nombre = nombreHumano(identidad.nombres || identidad.nombre, identidad.correo).split(' ')[0];
  const datos = !impedimento && consulta.isSuccess ? consulta.data : null;
  const restaurado = useRef(false);
  useEffect(() => {
    if (datos && retorno && !restaurado.current) {
      restaurado.current = true;
      window.scrollTo(0, retorno.y);
      Array.from(document.querySelectorAll('#contenido-panel a')).find(a => a.getAttribute('href') === retorno.ruta)?.focus({ preventScroll: true });
    }
  }, [datos, retorno]);
  const dia = datos && { desde: datos.hoy, hasta: datos.hoy };
  const gastos = datos?.gastos.disponible;
  const indicadores = datos ? [
    { label: 'Valor vendido', value: formatoCOP(datos.hoy_actividad.vendido_cop), icon: ShoppingBag, destino: rutaFinanzas('ventas', dia) },
    { label: 'Recaudo confirmado', value: formatoCOP(datos.hoy_actividad.recaudado_cop), icon: CircleCheck, tono: 'exito',
      destino: gastos ? rutaFinanzas('conciliacion', { ...dia, foco: 'recaudado_cop' }) : undefined },
    ...(gastos ? [{ label: 'Resultado de caja', value: formatoCOP(datos.gastos.resultado_caja_cop), icon: Scale,
      destino: rutaFinanzas('conciliacion', { ...dia, foco: 'resultado_caja_cop' }) }] : []),
  ] : [];
  return <>
    <EncabezadoOperativo nivel={1} titulo="Panel Principal" icono={Home} ayuda={<AyudaModulo id="panel-finanzas" />}
      descripcion={('Hola' + (nombre ? ', ' + nombre : '') + '.') + (datos ? ' ' + fechaColombiana(datos.hoy) + ' · Bogotá' : '')}
      acciones={impedimento || consulta.isError ? <Button variant="outline" disabled={consulta.isFetching || consulta.esperando} onClick={reintentar}><RefreshCw aria-hidden />Reintentar</Button> : null} />
    {!impedimento && consulta.isPending && <div role="status" className="rounded-xl border bg-card p-5">Consultando movimientos…<div className="mt-3 h-4 rounded bg-muted" /></div>}
    {(impedimento || consulta.isError) && <SinCifras mensaje={impedimento || (consulta.esperando ? 'Espera antes de volver a consultar' : consulta.error?.estado === 403 ? 'Revisa tu sesión' : 'El servicio no responde')} />}
    {datos && <>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Por atender</h2>
          <span className="text-muted-foreground">Todo el ámbito autorizado · Actualizado a las {hora.format(new Date(datos.generado_en))}</span></div>
        {!datos.recibos.cantidad && portal && !portal.conteos.por_verificar && !datos.cartera.pendientes && gastos && !datos.gastos.pendientes &&
          <p role="status" className="rounded-xl bg-exito-suave p-3 text-exito">Al día. No hay movimientos por atender.</p>}
        <div className="divide-y rounded-xl border bg-card px-4 sm:px-5">
          {portal?.conteos.por_verificar > 0 && <Tarea icono={Landmark} cantidad={portal.conteos.por_verificar} singular="pago avisado en el portal" plural="pagos avisados en el portal"
            ayuda="Búscalos en el banco y responde." importe={portal.suman_cop} destino={rutaFinanzas('pagos')} />}
          <Tarea icono={Receipt} cantidad={datos.recibos.cantidad} singular="recibo por verificar" plural="recibos por verificar"
            ayuda="Confirma solo los recibos que registró otra persona." importe={datos.recibos.por_verificar_cop}
            destino={rutaFinanzas('recaudos', { estado: 'por-verificar' })} />
          {gastos && <Tarea icono={Banknote} cantidad={datos.gastos.pendientes} singular="gasto por pagar" plural="gastos por pagar"
            ayuda="Pagos pendientes de registro" importe={datos.gastos.pendiente_cop} destino={rutaFinanzas('gastos')} />}
          <Tarea icono={Wallet} cartera cantidad={datos.cartera.pendientes} singular="venta con saldo" plural="ventas con saldo"
            ayuda="Cartera actual" importe={datos.cartera.saldo_cop} destino={rutaFinanzas('ventas', { atencion: 'saldo-pendiente' })} />
          {datos.cartera.canceladas > 0 && <Tarea icono={CalendarX2} cartera cantidad={datos.cartera.canceladas} singular="venta en ceremonias canceladas" plural="ventas en ceremonias canceladas"
            ayuda="Su saldo no suma en la cartera" importe={datos.cartera.saldo_cancelado_cop} destino={rutaFinanzas('ventas', { atencion: 'en-canceladas' })} />}
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Actividad de hoy</h2>
        <IndicadoresPanel indicadores={indicadores} className={'!grid-cols-1 [&_dd]:text-2xl [&_dd]:[overflow-wrap:anywhere] ' + (gastos ? 'sm:!grid-cols-3' : 'sm:!grid-cols-2')} />
        <p className="text-muted-foreground">{gastos ? 'El resultado de caja descuenta los gastos pagados de los recaudos confirmados hoy.' : 'Gastos no está disponible. No se calculó el resultado de caja.'}</p>
      </section>
    </>}
  </>;
}

export default function PanelFinanzas({ identidad }) {
  const nav = useNavegacionFinanciera(identidad.id);
  const { actorId, vista, seleccion, informe, filtros } = nav;
  const { comprobar } = useSesion();
  const conexion = useEstadoConexion();
  const [gastos, habilitarGastos] = useState(true);
  const sesionInvalida = conexion.identidad === null || (conexion.identidad && (
    conexion.identidad.id !== actorId || !conexion.identidad.roles.includes('finanzas') || conexion.identidad.cambio_clave_pendiente));
  const disponible = conexion.conectado && !sesionInvalida;
  const flujo = useConfirmacionRecaudo(actorId, Boolean(sesionInvalida));
  const pago = usePagoGasto(actorId, Boolean(sesionInvalida));
  const panel = useConsultaFinanciera(actorId, 'panel-finanzas', {}, vista === 'panel' && disponible);
  const portal = usePagosPorVerificar(actorId, vista === 'panel' && disponible);
  useEffect(() => {
    if (panel.data) habilitarGastos(panel.data.gastos.disponible);
  }, [panel.data]);
  useEffect(() => {
    if (sesionInvalida) void comprobar();
  }, [sesionInvalida, comprobar]);
  useEffect(() => {
    if (!nav.contexto?.retorno) {
      document.querySelector('#contenido-panel [data-titulo-operativo]')?.focus();
      window.scrollTo(0, 0);
    }
  }, [vista, seleccion, informe, nav.contexto?.retorno, disponible]);
  let contenido;
  const reintentar = () => { void conexion.comprobar(); void comprobar(); };
  const impedimento = disponible ? '' : !conexion.red ? 'Sin conexión' : sesionInvalida ? 'Revisa tu sesión' : 'El servicio no responde';
  if (conexion.red && !conexion.apiInaccesible && !conexion.identidad && !sesionInvalida) contenido = <p role="status">Comprobando conexión…</p>;
  else if (vista === 'panel') contenido = <Inicio retorno={nav.contexto?.retorno} identidad={identidad} consulta={panel} portal={portal.isSuccess ? portal.data : null} impedimento={impedimento} reintentar={reintentar} />;
  else if (!disponible) {
    contenido = <div role="alert" className="space-y-3 rounded-xl bg-error-suave p-5 text-error">
      <h1 className="aviso-linea text-xl font-bold">{impedimento}</h1>
      <p>Las cifras no están disponibles. Verifica la conexión y vuelve a consultar.</p>
      <Button variant="outline" onClick={reintentar}>Reintentar</Button>
    </div>;
  } else if (vista === 'pagos') contenido = <PagosPorVerificar actorId={actorId} />;
  else if (vista === 'gastos') {
    contenido = seleccion?.gasto ? <PagoGasto nav={nav} pago={pago} key={nav.clave} /> : <GastosPendientes nav={nav} key={nav.clave} />;
  } else if (vista === 'conciliacion') contenido = <Conciliacion actorId={actorId} nav={nav} foco={nav.fechaCorte} nivel={1} key={nav.clave} />;
  else if (informe) contenido = <><EncabezadoOperativo nivel={1} titulo="Informe de ventas" icono={FileSpreadsheet} ayuda={<AyudaModulo id="informe-ventas" />} descripcion="Incluye todos los vendedores y estados del período. Máximo 1.000 ventas por archivo."
    acciones={<Button variant="outline" onClick={nav.volver}><ArrowLeft aria-hidden />Volver a ventas</Button>} />
    {nav.contexto?.omitidos?.length > 0 && <p role="status" className="rounded-xl bg-info-suave p-4 text-info">
      El archivo solo aplica las fechas de venta. No incluye los filtros de vendedor, cuenta o estado de la lista, que se conservan al volver.</p>}
    <Suspense fallback={<p role="status">Abriendo informe…</p>}><InformeVentas actorId={actorId} inicial={filtros} finanzas /></Suspense></>;
  else if (seleccion) contenido = <DetalleFinanciero nav={nav} flujo={flujo} key={nav.clave} />;
  else contenido = <BandejaFinanciera nav={nav} key={nav.clave} />;
  return <PanelOperativo grupos={grupos(gastos)} activo={vista} rol="Finanzas" codigoRol="finanzas" nombre={identidad.nombre} alSeleccionar={nav.ir}>
    <div onClickCapture={evento => {
      const enlace = evento.target.closest('a');
      if (vista === 'panel' && enlace) nav.guardar({ retorno: { ruta: enlace.getAttribute('href'), y: window.scrollY } });
    }} className="panel-pagina max-sm:space-y-6 text-sm [container-type:inline-size] max-[479px]:[&>header>div:last-child:has(button)]:w-full max-[479px]:[&>header_button:not([data-ayuda])]:w-full [overflow-wrap:anywhere]">
      {nav.perdido && <p role="status">{vista === 'gastos'
        ? 'Se restableció la consulta. Si registrabas un pago y el gasto ya no figura entre los pendientes, solicita a Administración que lo verifique antes de registrarlo de nuevo.'
        : 'Se restableció la consulta. Vuelve a seleccionar el registro o a escribir la búsqueda.'}</p>}
      {contenido}
    </div>
  </PanelOperativo>;
}
