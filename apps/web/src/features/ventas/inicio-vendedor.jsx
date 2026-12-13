import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CircleCheck, Clock3, FilePenLine, HandCoins, Home, Receipt, RefreshCw, UsersRound, Wallet } from 'lucide-react';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import IndicadoresPanel from '@/shared/components/IndicadoresPanel';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { listarPaquetes } from './cliente-paquetes';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { porResolver } from './sincronizar-borradores';
import { DetalleCeremonia, EstadoConsulta, FichaCeremonia, useDetalle } from './vistas-vendedor';

const cantidad = new Intl.NumberFormat('es-CO');
const estadoNavegacion = { origen: { seccion: 'panel', url: rutaVendedor('panel') } };

function FilaAtencion({ etiqueta, total, icono: Icono, destino }) {
  return <li>
    <Link to={destino} state={estadoNavegacion}
      className="grid min-h-11 grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-2 px-4 py-2 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3">
      <Icono aria-hidden="true" className="panel-texto-accion size-4" />
      <span>{etiqueta}</span>
      <span className="font-semibold tabular-nums">{cantidad.format(total)}</span>
      <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground" />
    </Link>
  </li>;
}

function Atencion({ cartera, borradores }) {
  return <section aria-labelledby="atencion-vendedor" className="min-w-0 space-y-3">
    <h2 id="atencion-vendedor" className="font-heading text-lg font-semibold">Requieren atención</h2>
    <Card className="overflow-hidden">
      <h3 className="px-4 pt-4 text-xs font-semibold text-muted-foreground">En este dispositivo</h3>
      {borradores.lecturaDisponible ? <ul>
        <FilaAtencion etiqueta="Borradores locales" total={borradores.filas.filter(fila => fila.estado === 'borrador').length}
          icono={FilePenLine} destino={rutaVendedor('pendientes', { estado: 'borrador' })} />
        <FilaAtencion etiqueta="Envíos por resolver" total={borradores.filas.filter(porResolver).length}
          icono={RefreshCw} destino={rutaVendedor('pendientes', { estado: 'por-resolver' })} />
      </ul> : <p role="status" className="px-4 py-3 text-sm text-muted-foreground">{borradores.lecturaDisponible === null
        ? 'Consultando operaciones locales…' : 'No pudimos consultar el almacenamiento del dispositivo.'}</p>}
      {cartera && <>
        <h3 className="border-t px-4 pt-3 text-xs font-semibold text-muted-foreground">De tus ventas registradas</h3>
        <ul className="pb-1">
          <FilaAtencion etiqueta="Ventas con abonos por verificar" total={cartera.ventas_por_verificar}
            icono={Clock3} destino={rutaVendedor('ventas', { atencion: 'abonos-por-confirmar' })} />
          <FilaAtencion etiqueta="Ventas con saldo pendiente" total={cartera.pendientes}
            icono={Wallet} destino={rutaVendedor('ventas', { atencion: 'saldo-pendiente' })} />
        </ul>
      </>}
    </Card>
  </section>;
}

export default function InicioVendedor({ identidad, borradores }) {
  const actorId = identidad.id;
  const nombre = nombreHumano(identidad.nombre, identidad.correo);
  const consulta = useConsultaVendedor(actorId, ['panel-vendedor'],
    signal => leerComercial('panel-vendedor', signal, { cuenta_consulta: actorId }), true, 20000);
  const detalle = useDetalle();
  const { programacion, cartera } = consulta.datos ?? {};
  const inscripciones = programacion?.inscripciones_atendibles;
  const hayInscripciones = inscripciones > 0;
  const catalogo = useConsultaVendedor(actorId, ['catalogo-vendedor', {}, 1],
    signal => listarPaquetes(1, { estado: 'activo', cuenta_consulta: String(actorId) }, signal), hayInscripciones);
  const paquetes = catalogo.datos?.meta.total;
  const ficha = programacion?.proxima_ceremonia;
  const sinServicio = ['sin-red', 'sin-servicio', 'sin-copia', 'copia-vencida', 'copia-inaccesible', 'local'].includes(consulta.estado);
  const indicadores = [];
  if (programacion) indicadores.push(
    { label: consulta.local ? 'Ceremonias en la copia' : 'Ceremonias activas asignadas', value: cantidad.format(programacion.ceremonias_activas),
      icon: CalendarDays, destino: rutaVendedor('ceremonias') },
    { label: consulta.local ? 'Inscripciones en la copia' : 'Graduandos asignados', value: cantidad.format(consulta.local ? inscripciones : programacion.graduandos_asignados),
      icon: UsersRound, destino: rutaVendedor('graduandos') },
  );
  if (cartera) indicadores.push(
    { label: 'Ventas registradas', value: cantidad.format(cartera.operaciones), icon: Receipt, destino: rutaVendedor('ventas') },
    { label: 'Valor vendido', value: formatoCOP(cartera.vendido_cop), icon: HandCoins },
    { label: 'Recaudo confirmado', value: formatoCOP(cartera.recaudado_cop), icon: CircleCheck, tono: 'exito' },
    { label: 'Saldo por recaudar', value: formatoCOP(cartera.saldo_cop), icon: Wallet, tono: 'aviso' },
  );

  return <>
    <EncabezadoOperativo nivel={1} titulo="Panel Principal" icono={Home}
      descripcion={nombre ? `Hola, ${nombre}. Consulta tus asignaciones y el estado de tus ventas.`
        : 'Consulta tus asignaciones y el estado de tus ventas.'}
      acciones={hayInscripciones && paquetes > 0 && <Button className="min-h-11" asChild>
        <Link to={rutaVendedor('ventas', { nueva: 1 })} state={estadoNavegacion}>
          <Receipt aria-hidden="true" /> {consulta.local ? 'Preparar venta' : 'Registrar venta'}
        </Link>
      </Button>} />

    <section aria-labelledby="indicadores-vendedor" className="space-y-3">
      <div className="space-y-1">
        <h2 id="indicadores-vendedor" className="font-heading text-lg font-semibold">Tu operación comercial</h2>
        {cartera && <p className="text-sm text-muted-foreground">Inscripciones para atención · {cantidad.format(inscripciones)}. Cartera de todas tus ventas con asignación vigente.</p>}
      </div>
      <EstadoConsulta consulta={consulta} cargando="Consultando tus asignaciones y ventas…" />
      {sinServicio && <div role="status" className="space-y-1 rounded-xl border bg-card p-4 text-sm">
        <p>Conéctate para consultar tus indicadores financieros actualizados.</p>
        {consulta.local && <p className="text-muted-foreground">Programación sincronizada · {fechaColombiana(consulta.local.sincronizadaEn)}</p>}
      </div>}
      {indicadores.length > 0 && <IndicadoresPanel indicadores={indicadores} estadoNavegacion={estadoNavegacion}
        className="panel-indicadores-vendedor" />}
      {inscripciones === 0 && <p role="status" className="text-sm text-muted-foreground">{consulta.local
        ? 'La copia no contiene inscripciones para preparar una venta.'
        : 'Aún no tienes inscripciones disponibles para atención. Un administrador puede asignártelas.'}</p>}
      {hayInscripciones && <>
        <EstadoConsulta consulta={catalogo} cargando="Comprobando el catálogo activo…" />
        {paquetes === 0 && <p role="status" className="text-sm text-muted-foreground">El catálogo no tiene paquetes activos para preparar una venta.</p>}
      </>}
    </section>

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {programacion && <section aria-labelledby="proxima-ceremonia" className="min-w-0 space-y-3">
        <h2 id="proxima-ceremonia" className="font-heading text-lg font-semibold">Próxima ceremonia asignada</h2>
        {ficha ? <FichaCeremonia ceremonia={ficha} acciones={<Button variant="outline" className="min-h-11"
          aria-haspopup="dialog" onClick={evento => detalle.mostrar(evento, ficha.id)}>Consultar ceremonia</Button>} />
          : <Card><CardContent className="p-5 text-sm text-muted-foreground">{consulta.local
            ? 'No hay una próxima ceremonia en la programación sincronizada.' : 'No tienes una próxima ceremonia asignada.'}</CardContent></Card>}
      </section>}
      <Atencion cartera={cartera} borradores={borradores} />
    </div>

    {cartera && <section aria-labelledby="cartera-vendedor" className="space-y-3">
      <h2 id="cartera-vendedor" className="font-heading text-lg font-semibold">Detalle de cartera</h2>
      <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-3 sm:p-5">
        {[
          ['Abonos registrados', cartera.abonado_cop, 'Todos los abonos aceptados.'],
          ['Abonos por verificar', cartera.por_verificar_cop, 'Pendientes de confirmación de Finanzas.'],
          ['Máximo registrable', cartera.maximo_cop, 'Importe disponible para registrar nuevos abonos.'],
        ].map(([etiqueta, valor, ayuda]) => <div key={etiqueta} className="min-w-0 space-y-1">
          <dt className="font-medium">{etiqueta}</dt>
          <dd className="break-words text-lg font-bold tabular-nums">{formatoCOP(valor)}</dd>
          <dd className="text-muted-foreground">{ayuda}</dd>
        </div>)}
      </dl>
    </section>}
    {detalle.id !== null && <DetalleCeremonia actorId={actorId} detalle={detalle} />}
  </>;
}
