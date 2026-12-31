import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CircleCheck, Clock3, FilePenLine, HandCoins, Home, Receipt, RefreshCw, UsersRound, Wallet } from 'lucide-react';
import { PendientesAtencion } from '@/shared/components/pendientes-atencion';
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

function Atencion({ cartera, borradores }) {
  const { lecturaDisponible } = borradores;
  const filas = lecturaDisponible ? borradores.filas : [];
  const cuantas = prueba => filas.filter(prueba).length;
  return <PendientesAtencion aviso={lecturaDisponible ? null : lecturaDisponible === null ? 'Buscando lo que guardaste en este equipo…' : 'No pudimos leer lo que guardaste en este equipo.'} pendientes={[
    { clave: 'envios', prioridad: 'urgente', icono: RefreshCw, titulo: 'Ventas sin enviar o por revisar', detalle: 'Están solo en este equipo. Todavía no quedan registradas.', cantidad: cuantas(fila => porResolver(fila) || fila.estado === 'conflicto'), destino: rutaVendedor('pendientes', { estado: 'requieren-atencion' }) },
    { clave: 'borradores', prioridad: 'importante', icono: FilePenLine, titulo: 'Ventas sin terminar', detalle: 'Las empezaste en este equipo.', cantidad: cuantas(fila => fila.estado === 'borrador'), destino: rutaVendedor('pendientes', { estado: 'borrador' }) },
    { clave: 'saldo', prioridad: 'importante', icono: Wallet, titulo: 'Ventas con saldo por cobrar', detalle: 'Recuerda al graduando que falta completar el pago.', cantidad: cartera?.pendientes ?? 0, destino: rutaVendedor('ventas', { atencion: 'saldo-pendiente' }) },
    { clave: 'abonos', prioridad: 'normal', icono: Clock3, titulo: 'Pagos por confirmar', detalle: 'Finanzas los está comprobando.', cantidad: cartera?.abonos_por_verificar ?? 0, destino: rutaVendedor('ventas', { vista: 'recibos', restado: 'por-verificar' }) },
  ].map(fila => ({ ...fila, estado: estadoNavegacion }))} />;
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
