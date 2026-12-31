import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Banknote, CalendarX2, CircleAlert, CircleCheck, FileSpreadsheet, Home, Landmark, Receipt, RefreshCw, Scale, ShoppingBag, Wallet } from 'lucide-react';
import PanelOperativo from '@/shared/components/PanelOperativo';
import IndicadoresPanel from '@/shared/components/IndicadoresPanel';
import { PendientesAtencion } from '@/shared/components/pendientes-atencion';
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
      { id: 'conciliacion', label: 'Cuentas', icon: Scale },
    ] }] : []),
  ];
}

function SinCifras({ mensaje }) {
  return <>
    <div role="alert" className="space-y-1 rounded-xl bg-error-suave p-4 text-error">
      <h2 className="aviso-linea font-bold">{mensaje}</h2><p>Ahora no podemos mostrar tus cifras. Toca «Reintentar».</p>
    </div>
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-3 text-lg font-bold">Pendientes de atención</h2>
      {['Recibos por confirmar', 'Gastos por pagar', 'Ventas por cobrar'].map(nombre =>
        <p key={nombre} className="flex flex-wrap justify-between gap-2 border-t py-3">{nombre}<span>Sin datos</span></p>)}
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
    { label: 'Se vendió', value: formatoCOP(datos.hoy_actividad.vendido_cop), icon: ShoppingBag, destino: rutaFinanzas('ventas', dia) },
    { label: 'Entró', value: formatoCOP(datos.hoy_actividad.recaudado_cop), icon: CircleCheck, tono: 'exito',
      destino: rutaFinanzas('recaudos', { ...dia, estado: 'confirmado' }) },
    ...(gastos ? [{ label: 'Quedó', value: formatoCOP(datos.gastos.resultado_caja_cop), icon: Scale,
      destino: rutaFinanzas('conciliacion', { ...dia, foco: 'resultado_caja_cop' }) }] : []),
  ] : [];
  return <>
    <EncabezadoOperativo nivel={1} titulo="Inicio" icono={Home} ayuda={<AyudaModulo id="panel-finanzas" />}
      descripcion={('Hola' + (nombre ? ', ' + nombre : '') + '.') + (datos ? ' ' + fechaColombiana(datos.hoy) : '')}
      acciones={impedimento || consulta.isError ? <Button variant="outline" disabled={consulta.isFetching || consulta.esperando} onClick={reintentar}><RefreshCw aria-hidden />Reintentar</Button> : null} />
    {!impedimento && consulta.isPending && <div role="status" className="rounded-xl border bg-card p-5">Buscando tus pendientes…<div className="mt-3 h-4 rounded bg-muted" /></div>}
    {(impedimento || consulta.isError) && <SinCifras mensaje={impedimento || (consulta.esperando ? 'Espera un momento y vuelve a intentar' : consulta.error?.estado === 403 ? 'Vuelve a iniciar sesión' : 'No pudimos conectar')} />}
    {datos && <>
      <PendientesAtencion lateral={'Actualizado a las ' + hora.format(new Date(datos.generado_en))} aviso={!portal && 'No pudimos consultar los pagos avisados por los graduandos.'} pendientes={[
        { clave: 'avisados', prioridad: 'urgente', icono: Landmark, titulo: 'Pagos avisados por graduandos', detalle: 'Ya pagaron y esperan respuesta. Búscalos en el banco.', cantidad: portal?.conteos.por_verificar ?? 0,
          dato: portal && formatoCOP(portal.suman_cop), destino: rutaFinanzas('pagos') },
        { clave: 'atrasados', prioridad: 'urgente', icono: Receipt, titulo: 'Recibos con más de un día sin confirmar', detalle: 'Compáralos con lo que entregó cada vendedor.', cantidad: datos.recibos.atrasados,
          dato: formatoCOP(datos.recibos.atrasados_cop), destino: rutaFinanzas('recaudos', { estado: 'por-verificar' }) },
        { clave: 'recibos', prioridad: 'importante', icono: Receipt, titulo: 'Recibos recientes por confirmar', detalle: 'Comprueba que el dinero llegó.', cantidad: datos.recibos.cantidad - datos.recibos.atrasados - datos.recibos.por_corregir,
          dato: formatoCOP((BigInt(datos.recibos.por_verificar_cop) - BigInt(datos.recibos.atrasados_cop) - BigInt(datos.recibos.por_corregir_cop)).toString()), destino: rutaFinanzas('recaudos', { estado: 'por-verificar' }) },
        { clave: 'gastos', prioridad: 'importante', icono: Banknote, titulo: 'Gastos por pagar', detalle: 'Registra el pago cuando salga el dinero.', cantidad: gastos ? datos.gastos.pendientes : 0,
          dato: gastos && formatoCOP(datos.gastos.pendiente_cop), destino: rutaFinanzas('gastos') },
        { clave: 'corregir', prioridad: 'normal', icono: CircleAlert, titulo: 'Recibos que debe corregir el vendedor', detalle: 'Le avisaste que algo no coincide.', cantidad: datos.recibos.por_corregir,
          dato: formatoCOP(datos.recibos.por_corregir_cop), destino: rutaFinanzas('recaudos', { estado: 'por-corregir' }) },
        { clave: 'saldo', prioridad: 'normal', icono: Wallet, titulo: 'Ventas por cobrar', detalle: 'Lo que los graduandos todavía deben.', cantidad: datos.cartera.pendientes,
          dato: formatoCOP(datos.cartera.saldo_cop), destino: rutaFinanzas('ventas', { atencion: 'saldo-pendiente' }) },
        { clave: 'canceladas', prioridad: 'normal', icono: CalendarX2, titulo: 'Ventas en ceremonias canceladas', detalle: 'Su saldo no cuenta como dinero por cobrar.', cantidad: datos.cartera.canceladas,
          dato: formatoCOP(datos.cartera.saldo_cancelado_cop), destino: rutaFinanzas('ventas', { atencion: 'en-canceladas' }) },
      ]} />
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Hoy</h2>
        <IndicadoresPanel indicadores={indicadores} className={'!grid-cols-1 [&_dd]:text-2xl [&_dd]:[overflow-wrap:anywhere] ' + (gastos ? 'sm:!grid-cols-3' : 'sm:!grid-cols-2')} />
        <p className="text-muted-foreground">{gastos ? '«Entró» es lo que Finanzas confirmó hoy. «Quedó» es eso menos los gastos que se pagaron hoy.' : 'Ahora no podemos mostrar los gastos.'}</p>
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
  const impedimento = disponible ? '' : !conexion.red ? 'Sin conexión' : sesionInvalida ? 'Vuelve a iniciar sesión' : 'No pudimos conectar';
  if (conexion.red && !conexion.apiInaccesible && !conexion.identidad && !sesionInvalida) contenido = <p role="status">Conectando…</p>;
  else if (vista === 'panel') contenido = <Inicio retorno={nav.contexto?.retorno} identidad={identidad} consulta={panel} portal={portal.isSuccess ? portal.data : null} impedimento={impedimento} reintentar={reintentar} />;
  else if (!disponible) {
    contenido = <div role="alert" className="space-y-3 rounded-xl bg-error-suave p-5 text-error">
      <h1 className="aviso-linea text-xl font-bold">{impedimento}</h1>
      <p>Revisa tu internet y vuelve a intentar.</p>
      <Button variant="outline" onClick={reintentar}>Reintentar</Button>
    </div>;
  } else if (vista === 'pagos') contenido = <PagosPorVerificar actorId={actorId} />;
  else if (vista === 'gastos') {
    contenido = seleccion?.gasto ? <PagoGasto nav={nav} pago={pago} key={nav.clave} /> : <GastosPendientes nav={nav} key={nav.clave} />;
  } else if (vista === 'conciliacion') contenido = <Conciliacion actorId={actorId} nav={nav} foco={nav.fechaCorte} nivel={1} key={nav.clave} />;
  else if (informe) contenido = <><EncabezadoOperativo nivel={1} titulo="Informe de ventas" icono={FileSpreadsheet} ayuda={<AyudaModulo id="informe-ventas" />} descripcion="Un archivo de Excel con las ventas de las fechas que elijas. Hasta 1.000 por archivo."
    acciones={<Button variant="outline" onClick={nav.volver}><ArrowLeft aria-hidden />Volver a ventas</Button>} />
    {nav.contexto?.omitidos?.length > 0 && <p role="status" className="rounded-xl bg-info-suave p-4 text-info">
      El archivo trae todas las ventas de esas fechas. Los demás filtros de la lista no cuentan aquí.</p>}
    <Suspense fallback={<p role="status">Abriendo informe…</p>}><InformeVentas actorId={actorId} inicial={filtros} finanzas /></Suspense></>;
  else if (seleccion) contenido = <DetalleFinanciero nav={nav} flujo={flujo} key={nav.clave} />;
  else contenido = <BandejaFinanciera nav={nav} key={nav.clave} />;
  return <PanelOperativo grupos={grupos(gastos)} activo={vista} rol="Finanzas" codigoRol="finanzas" nombre={identidad.nombre} alSeleccionar={nav.ir}>
    <div onClickCapture={evento => {
      const enlace = evento.target.closest('a');
      if (vista === 'panel' && enlace) nav.guardar({ retorno: { ruta: enlace.getAttribute('href'), y: window.scrollY } });
    }} className="panel-pagina max-sm:space-y-6 text-sm [container-type:inline-size] max-[479px]:[&>header>div:last-child:has(button)]:w-full max-[479px]:[&>header_button:not([data-ayuda])]:w-full [overflow-wrap:anywhere]">
      {nav.perdido && <p role="status">{vista === 'gastos'
        ? 'La página se volvió a abrir. Si estabas anotando un pago y el gasto ya no sale en la lista, ya quedó pagado: míralo en «Mis pagos registrados».'
        : 'La página se volvió a abrir. Busca otra vez lo que estabas viendo.'}</p>}
      {contenido}
    </div>
  </PanelOperativo>;
}
