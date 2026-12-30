import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CircleCheck, Clock3, FilePenLine, HandCoins, Home, Receipt, RefreshCw, UsersRound, Wallet } from 'lucide-react';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import IndicadoresPanel from '@/shared/components/IndicadoresPanel';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { listarPaquetes } from './cliente-paquetes';
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { porResolver } from './sincronizar-borradores';
import { DetalleCeremonia, EstadoConsulta, useDetalle } from './vistas-vendedor';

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
        <FilaAtencion etiqueta="Borradores en este dispositivo" total={borradores.filas.filter(fila => fila.estado === 'borrador').length}
          icono={FilePenLine} destino={rutaVendedor('pendientes', { estado: 'borrador' })} />
        <FilaAtencion etiqueta="Envíos pendientes o por revisar" total={borradores.filas.filter(fila => porResolver(fila) || fila.estado === 'conflicto').length}
          icono={RefreshCw} destino={rutaVendedor('pendientes', { estado: 'requieren-atencion' })} />
      </ul> : <p role="status" className="px-4 py-3 text-sm text-muted-foreground">{borradores.lecturaDisponible === null
        ? 'Consultando operaciones locales…' : 'No pudimos consultar el almacenamiento del dispositivo.'}</p>}
      {cartera && <>
        <h3 className="border-t px-4 pt-3 text-xs font-semibold text-muted-foreground">De tus ventas registradas</h3>
        <ul className="pb-1">
          <FilaAtencion etiqueta="Abonos por verificar" total={cartera.abonos_por_verificar}
            icono={Clock3} destino={rutaVendedor('ventas', { vista: 'recibos', restado: 'por-verificar' })} />
          <FilaAtencion etiqueta="Ventas con saldo por recaudar" total={cartera.pendientes}
            icono={Wallet} destino={rutaVendedor('ventas', { atencion: 'saldo-pendiente' })} />
        </ul>
      </>}
    </Card>
  </section>;
}

function ProximasCeremonias({ actorId }) {
  const [pagina, cambiarPagina] = useState(1);
  const [ultimaConocida, recordarUltima] = useState(1);
  const detalle = useDetalle();
  const filtros = { programacion: 'proxima', por_pagina: 3 };
  const consulta = useConsultaVendedor(actorId, ['ceremonias', filtros, pagina], signal =>
    leerComercial('ceremonias', signal, { ...filtros, page: pagina, cuenta_consulta: actorId }));
  const datos = consulta.datos;
  const ultima = datos?.last_page;
  useEffect(() => {
    if (ultima) {
      recordarUltima(ultima);
      if (pagina > ultima) cambiarPagina(ultima);
    }
  }, [ultima, pagina]);

  return <section aria-labelledby="proximas-ceremonias" className="min-w-0 space-y-3">
    <h2 id="proximas-ceremonias" className="font-heading text-lg font-semibold">Próximas ceremonias</h2>
    <EstadoConsulta consulta={consulta} cargando="Consultando próximas ceremonias…" />
    {datos && (datos.data.length > 0 ? <ul className="space-y-2" aria-label="Próximas ceremonias asignadas">
      {datos.data.map(ceremonia => <li key={ceremonia.id}>
        <Card><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div className="min-w-0 flex-1 basis-48 space-y-1 break-words text-sm">
            <p className="text-muted-foreground">{ceremonia.institucion}</p>
            <h3 className="font-heading text-base font-semibold">{ceremonia.nombre}</h3>
            <p className="flex flex-wrap gap-x-2">
              <span>{fechaColombiana(ceremonia.fecha)}</span>
              {ceremonia.hora && <span className="whitespace-nowrap">{horaColombiana(ceremonia.hora)}</span>}
            </p>
            {ceremonia.lugar && <p>{ceremonia.lugar}</p>}
            <p>{cantidad.format(ceremonia.inscripciones_asignadas)} {ceremonia.inscripciones_asignadas === 1 ? 'inscripción asignada' : 'inscripciones asignadas'}</p>
          </div>
          <Button variant="outline" className="min-h-11" aria-label={'Consultar ' + ceremonia.nombre}
            aria-haspopup="dialog" onClick={evento => detalle.mostrar(evento, ceremonia.id)}>Consultar</Button>
        </CardContent></Card>
      </li>)}
    </ul> : pagina === 1 && <Card><CardContent className="p-4 text-sm text-muted-foreground">
      {consulta.local ? 'La copia no tiene próximas ceremonias.' : 'Aún no tienes próximas ceremonias asignadas.'}
    </CardContent></Card>)}
    {(ultima ?? ultimaConocida) > 1 && <Paginador pagina={pagina} ultima={ultima ?? ultimaConocida} cambiar={cambiarPagina}
      ocupado={consulta.isFetching} etiqueta="Páginas de próximas ceremonias" />}
    {detalle.id !== null && <DetalleCeremonia actorId={actorId} detalle={detalle} />}
  </section>;
}

export default function InicioVendedor({ identidad, borradores }) {
  const actorId = identidad.id;
  const nombre = nombreHumano(identidad.nombre, identidad.correo);
  const consulta = useConsultaVendedor(actorId, ['panel-vendedor'],
    signal => leerComercial('panel-vendedor', signal, { cuenta_consulta: actorId }), true, 20000);
  const { programacion, cartera } = consulta.datos ?? {};
  const inscripciones = programacion?.inscripciones_atendibles;
  const hayInscripciones = inscripciones > 0;
  const catalogo = useConsultaVendedor(actorId, ['catalogo-vendedor', {}, 1],
    signal => listarPaquetes(1, { estado: 'activo', cuenta_consulta: String(actorId) }, signal), hayInscripciones);
  const paquetes = catalogo.datos?.meta.total;
  const sinServicio = ['sin-red', 'sin-servicio', 'sin-copia', 'copia-vencida', 'copia-inaccesible', 'local'].includes(consulta.estado);
  const indicadores = [];
  if (programacion) indicadores.push(
    { label: consulta.local ? 'Ceremonias en la copia' : 'Ceremonias asignadas', value: cantidad.format(programacion.ceremonias_activas),
      icon: CalendarDays, destino: rutaVendedor('ceremonias') },
    { label: consulta.local ? 'Inscripciones en la copia' : 'Graduandos asignados', value: cantidad.format(consulta.local ? inscripciones : programacion.graduandos_asignados),
      icon: UsersRound, destino: rutaVendedor('graduandos') },
  );
  if (cartera) indicadores.push(
    { label: 'Ventas registradas', value: cantidad.format(cartera.operaciones), icon: Receipt, destino: rutaVendedor('ventas') },
    { label: 'Total vendido', value: formatoCOP(cartera.vendido_cop), icon: HandCoins, destino: rutaVendedor('ventas') },
    { label: 'Pagos confirmados', value: formatoCOP(cartera.recaudado_cop), icon: CircleCheck, tono: 'exito',
      destino: rutaVendedor('ventas', { vista: 'recibos', restado: 'confirmado' }) },
    { label: 'Pendiente de recaudo', value: formatoCOP(cartera.saldo_cop), icon: Wallet, tono: 'aviso',
      destino: rutaVendedor('ventas', { atencion: 'saldo-pendiente' }) },
  );

  return <>
    <EncabezadoOperativo nivel={1} titulo="Panel Principal" icono={Home} ayuda={<AyudaModulo id="panel-vendedor" />}
      descripcion={nombre ? `Hola, ${nombre}.` : undefined}
      acciones={hayInscripciones && paquetes > 0 && <Button className="min-h-11" asChild>
        <Link to={rutaVendedor('ventas', { nueva: 1 })} state={estadoNavegacion}>
          <Receipt aria-hidden="true" /> {consulta.local ? 'Preparar venta' : 'Registrar venta'}
        </Link>
      </Button>} />

    <section aria-labelledby="indicadores-vendedor" className="space-y-3">
      <h2 id="indicadores-vendedor" className="font-heading text-lg font-semibold">Tu operación comercial</h2>
      <EstadoConsulta consulta={consulta} cargando="Consultando tus asignaciones y ventas…" />
      {sinServicio && <div role="status" className="space-y-1 rounded-xl border bg-card p-4 text-sm">
        <p>Conéctate para consultar tus indicadores financieros actualizados.</p>
        {consulta.local && <p className="text-muted-foreground">Programación sincronizada · {fechaColombiana(consulta.local.sincronizadaEn)}</p>}
      </div>}
      {indicadores.length > 0 && <IndicadoresPanel indicadores={indicadores} estadoNavegacion={estadoNavegacion}
        className="panel-indicadores-vendedor" />}
      {inscripciones === 0 && <p role="status" className="text-sm text-muted-foreground">{consulta.local
        ? 'La copia no contiene inscripciones para preparar una venta.'
        : 'Aún no tienes inscripciones disponibles para vender.'}</p>}
      {hayInscripciones && <>
        <EstadoConsulta consulta={catalogo} cargando="Comprobando el catálogo activo…" />
        {paquetes === 0 && <p role="status" className="text-sm text-muted-foreground">El catálogo no tiene paquetes activos para preparar una venta.</p>}
      </>}
    </section>

    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <ProximasCeremonias actorId={actorId} />
      <Atencion cartera={cartera} borradores={borradores} />
    </div>

    {cartera && <section aria-labelledby="cartera-vendedor" className="space-y-3">
      <h2 id="cartera-vendedor" className="font-heading text-lg font-semibold">Detalle de cartera</h2>
      <dl className="grid gap-4 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
        {[
          ['Abonos registrados', cartera.abonado_cop],
          ['Abonos por verificar', cartera.por_verificar_cop],
          ['Falta por registrar', cartera.maximo_cop],
          ['En ceremonias canceladas', cartera.saldo_cancelado_cop],
        ].map(([etiqueta, valor]) => <div key={etiqueta} className="min-w-0 space-y-1">
          <dt className="font-medium">{etiqueta}</dt>
          <dd className="break-words text-lg font-bold tabular-nums">{formatoCOP(valor)}</dd>
        </div>)}
      </dl>
    </section>}
  </>;
}
