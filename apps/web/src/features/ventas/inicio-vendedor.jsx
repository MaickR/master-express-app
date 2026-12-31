import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, Clock3, CloudUpload, FilePenLine, HandCoins, Home, ShoppingBag, Wallet } from 'lucide-react';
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
import { leerComercial, rutaVendedor, useConsultaVendedor } from './consultas-vendedor';
import { porResolver } from './sincronizar-borradores';
import { EstadoConsulta } from './vistas-vendedor';

const cantidad = new Intl.NumberFormat('es-CO');
const estadoNavegacion = { origen: { seccion: 'panel', url: rutaVendedor('panel') } };

function Atencion({ cartera, borradores }) {
  const { lecturaDisponible } = borradores;
  const filas = lecturaDisponible ? borradores.filas : [];
  const cuantas = prueba => filas.filter(prueba).length;
  return <PendientesAtencion aviso={lecturaDisponible ? null : lecturaDisponible === null ? 'Buscando lo que guardaste en este equipo…' : 'No pudimos leer lo que guardaste en este equipo.'} pendientes={[
    { clave: 'novedades', prioridad: 'urgente', icono: CircleAlert, titulo: 'Recibos por corregir', detalle: 'Algo no coincide con lo que vio Finanzas. Revisa el recibo y corrígelo.', cantidad: cartera?.recibos_por_corregir ?? 0, destino: rutaVendedor('recibos', { estado: 'por-corregir' }) },
    { clave: 'envios', prioridad: 'urgente', icono: CloudUpload, titulo: 'Ventas y pagos sin enviar', detalle: 'Están solo en este equipo. Todavía no quedan registrados.', cantidad: cuantas(fila => porResolver(fila) || fila.estado === 'conflicto'), destino: rutaVendedor('pendientes', { estado: 'requieren-atencion' }) },
    { clave: 'saldo', prioridad: 'importante', icono: Wallet, titulo: 'Ventas por cobrar', detalle: 'Recuérdales que falta completar el pago.', cantidad: cartera?.por_cobrar ?? 0, dato: cartera?.maximo_cop && cartera.maximo_cop !== '0' ? formatoCOP(cartera.maximo_cop) : undefined, destino: rutaVendedor('ventas', { atencion: 'por-cobrar' }) },
    { clave: 'borradores', prioridad: 'importante', icono: FilePenLine, titulo: 'Ventas sin terminar', detalle: 'Las empezaste en este equipo.', cantidad: cuantas(fila => fila.estado === 'borrador'), destino: rutaVendedor('pendientes', { estado: 'borrador' }) },
    { clave: 'abonos', prioridad: 'normal', icono: Clock3, titulo: 'Pagos por confirmar', detalle: 'Finanzas los está comprobando. No tienes que hacer nada.', cantidad: cartera?.abonos_por_verificar ?? 0, destino: rutaVendedor('recibos', { estado: 'por-verificar' }) },
  ].map(fila => ({ ...fila, estado: estadoNavegacion }))} />;
}

function ProximasCeremonias({ actorId }) {
  const [pagina, cambiarPagina] = useState(1);
  const [ultimaConocida, recordarUltima] = useState(1);
  const filtros = { programacion: 'proxima', por_pagina: 3, con_compra: 1 };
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
    <EstadoConsulta consulta={consulta} cargando="Buscando tus ceremonias…" />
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
            <p className="font-semibold">{ceremonia.con_compra === undefined ? cantidad.format(ceremonia.inscripciones_asignadas) + ' graduandos'
              : `${cantidad.format(ceremonia.con_compra)} de ${cantidad.format(ceremonia.inscripciones_asignadas)} ya compraron`}</p>
          </div>
          <Button variant="outline" className="min-h-11 w-full sm:w-auto" asChild><Link to={rutaVendedor('vender', { ceremonia: ceremonia.id })} state={estadoNavegacion}
            aria-label={'Vender en ' + ceremonia.nombre}><ShoppingBag aria-hidden="true" />Vender</Link></Button>
        </CardContent></Card>
      </li>)}
    </ul> : pagina === 1 && <Card><CardContent className="p-4 text-sm text-muted-foreground">
      {consulta.local ? 'No hay próximas ceremonias guardadas en este equipo.' : 'Todavía no tienes próximas ceremonias.'}
    </CardContent></Card>)}
    {(ultima ?? ultimaConocida) > 1 && <Paginador pagina={pagina} ultima={ultima ?? ultimaConocida} cambiar={cambiarPagina}
      ocupado={consulta.isFetching} etiqueta="Páginas de próximas ceremonias" />}
  </section>;
}

export default function InicioVendedor({ identidad, borradores }) {
  const actorId = identidad.id;
  const nombre = nombreHumano(identidad.nombre, identidad.correo);
  const consulta = useConsultaVendedor(actorId, ['panel-vendedor'],
    signal => leerComercial('panel-vendedor', signal, { cuenta_consulta: actorId }), true, 20000);
  const { programacion, cartera } = consulta.datos ?? {};
  const sinRed = ['sin-red', 'sin-servicio', 'sin-copia', 'copia-vencida', 'copia-inaccesible', 'local'].includes(consulta.estado);
  const indicadores = cartera ? [
    { label: 'Vendiste', value: formatoCOP(cartera.vendido_cop), icon: HandCoins, destino: rutaVendedor('ventas') },
    { label: 'Pagos confirmados', value: formatoCOP(cartera.recaudado_cop), icon: CircleCheck, tono: 'exito', destino: rutaVendedor('recibos', { estado: 'confirmado' }) },
    { label: 'Pagos por confirmar', value: formatoCOP(cartera.por_verificar_cop), icon: Clock3, destino: rutaVendedor('recibos', { estado: 'por-verificar' }) },
    { label: 'Te falta cobrar', value: formatoCOP(cartera.maximo_cop), icon: Wallet, tono: 'aviso', destino: rutaVendedor('ventas', { atencion: 'por-cobrar' }) },
  ] : [];
  const conteos = programacion ? [
    cartera && [cartera.operaciones, 'venta', 'ventas', rutaVendedor('ventas')],
    [programacion.ceremonias_activas, 'ceremonia próxima', 'ceremonias próximas', rutaVendedor('ceremonias')],
    [consulta.local ? programacion.inscripciones_atendibles : programacion.graduandos_asignados, 'graduando', 'graduandos', rutaVendedor('graduandos')],
  ].filter(Boolean) : [];

  return <>
    <EncabezadoOperativo nivel={1} titulo="Inicio" icono={Home} ayuda={<AyudaModulo id="panel-vendedor" />}
      descripcion={nombre ? `Hola, ${nombre}. Estas son tus ventas.` : 'Estas son tus ventas.'}
      acciones={<Button className="min-h-12 w-full text-base sm:w-auto" asChild>
        <Link to={rutaVendedor('vender')} state={estadoNavegacion}><ShoppingBag aria-hidden="true" />Vender</Link>
      </Button>} />

    <section aria-label="Tus ventas" className="space-y-3">
      <EstadoConsulta consulta={consulta} cargando="Buscando tus ventas…" />
      {sinRed && <p role="status" className="rounded-xl border bg-card p-4 text-sm">No hay internet: tus cifras se muestran cuando vuelva. Puedes seguir vendiendo y las ventas se envían después.
        {consulta.local && <span className="block text-muted-foreground">Ceremonias y graduandos guardados el {fechaColombiana(consulta.local.sincronizadaEn)}.</span>}</p>}
      {indicadores.length > 0 && <IndicadoresPanel indicadores={indicadores} estadoNavegacion={estadoNavegacion} />}
      {conteos.length > 0 && <ul className="flex flex-wrap gap-2 text-sm">{conteos.map(([numero, uno, varios, destino]) => <li key={varios}><Link to={destino} state={estadoNavegacion}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-card px-4 hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"><strong className="tabular-nums">{cantidad.format(numero)}</strong>{numero === 1 ? uno : varios}</Link></li>)}</ul>}
      {cartera && cartera.saldo_cancelado_cop !== '0' && <p className="text-sm text-muted-foreground">Aparte, {formatoCOP(cartera.saldo_cancelado_cop)} son de ceremonias canceladas y no se cobran. <Link className="font-semibold underline underline-offset-4" to={rutaVendedor('ventas', { atencion: 'en-canceladas' })} state={estadoNavegacion}>Ver cuáles</Link></p>}
    </section>

    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Atencion cartera={cartera} borradores={borradores} />
      <ProximasCeremonias actorId={actorId} />
    </div>
  </>;
}
