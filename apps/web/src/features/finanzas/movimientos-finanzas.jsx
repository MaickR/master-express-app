import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Clock, FileSpreadsheet, Receipt, Search, Wallet, History } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { EstadoRecibo, numeroRecibo } from '@/features/ventas/recibo-venta';
import { Aviso } from '@/shared/components/aviso';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { PlegarFiltros } from '@/shared/components/plegar-filtros';
import { NoCoincide, PorVendedor, RecibosPorConfirmar } from './recaudos';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import ConfirmacionRecaudo, { AvisoResultado } from './confirmacion-recaudo.jsx';
import ImportesVenta from '@/features/ventas/importes-venta';
import { formatoCOP } from './cliente-gastos';
import ResumenOrigenes from './resumen-origenes';
import { useConsultaFinanciera } from './consultas-finanzas';
import { CampoFecha } from '@/shared/components/campo-fecha';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';

export const tarjeta = 'min-w-0 space-y-3 rounded-xl border bg-card p-4 sm:p-5';
export const enlace = 'min-h-11 font-semibold [text-align:inherit] text-interactivo hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring';
const selector = 'campo-base font-normal';
export const titulo = 'text-lg font-bold';
export const apoyo = 'block text-xs font-normal text-muted-foreground';

export function FalloConsulta({ consulta }) {
  const codigo = consulta.error?.estado;
  const aviso = codigo === 429 ? 'Vas muy rápido. Espera un momento y vuelve a intentar.' : codigo === 404 ? 'Ya no está disponible.' :
    [401, 403, 419].includes(codigo) ? 'Vuelve a iniciar sesión para ver esto.' :
    codigo === 422 ? 'Revisa los filtros.' : 'No pudimos traer los datos. Revisa tu internet y vuelve a intentar.';
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-suave p-4 text-error">
    <span>{aviso}</span><Button variant="outline" disabled={consulta.esperando} className="text-foreground" onClick={() => consulta.refetch()}>Reintentar</Button>
  </div>;
}

function Filtros({ recibos, filtros, aplicar, invalidar }) {
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(aplicar);
  const [folioInvalido, validarFolio] = useState(false);
  const propios = Object.keys(filtros).filter(k => !['estado', 'page', 'medio', 'vendedor_id', 'vendedor_nombre'].includes(k));
  const activo = propios.length > 0;
  const fecha = !recibos ? 'Venta' : filtros.estado === 'confirmado' ? 'Confirmado' : 'Registrado';
  return <form aria-label={recibos ? 'Filtrar recibos' : 'Filtrar ventas'} {...formulario}
    onChange={evento => {
      const form = evento.currentTarget;
      validarFolio(!!form.elements.folio?.validity.patternMismatch);
      invalidar(!form.checkValidity() || Boolean(form.desde.value && form.hasta.value && form.desde.value > form.hasta.value));
      formulario.onChange(evento);
    }}
    onReset={evento => {
      evento.preventDefault();
      for (const campo of evento.currentTarget.elements) if (campo.name) campo.value = '';
      validarFolio(false);
      invalidar(false);
      formulario.onReset();
    }}
    className="panel-filtros">
    <label>{recibos ? 'Graduando o número de recibo' : 'Graduando'}
      <span className="relative block"><Input name="buscar" type="search" defaultValue={filtros.buscar} maxLength={150}
        className="pr-9" placeholder={recibos ? 'Busca por nombre o número' : 'Busca por nombre'} /><Search className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden /></span>
    </label>
    <PlegarFiltros activos={propios.filter(campo => campo !== 'buscar').length} />
    {!recibos && <label>Vendedor<Input name="vendedor" type="search" defaultValue={filtros.vendedor} maxLength={150} placeholder="Busca por nombre" /></label>}
    <label>Número de venta<Input name="folio" type="search" maxLength={13} pattern="([Vv]-?)?[0-9]{1,10}"
      aria-invalid={folioInvalido} aria-describedby={folioInvalido ? 'error-folio-finanzas' : undefined}
      defaultValue={filtros.folio} placeholder="Escribe el número de la venta" autoComplete="off" /></label>
    {!recibos && <>
      <label>Estado<select name="atencion" defaultValue={filtros.atencion} className={selector}>
        <option value="">Todas las ventas</option><option value="saldo-pendiente">Por cobrar</option>
        <option value="abonos-por-confirmar">Con recibos por confirmar</option><option value="pagada">Pagadas</option>
        <option value="en-canceladas">De ceremonias canceladas</option><option value="anuladas">Anuladas</option>
      </select></label>
    </>}
    <label>{fecha} desde<CampoFecha name="desde" defaultValue={filtros.desde} /></label>
    <label>{fecha} hasta<CampoFecha name="hasta" defaultValue={filtros.hasta} /></label>
    {(activo || modificado) && <Button type="reset" variant="outline">Limpiar filtros</Button>}
    {rangoInvalido && <p className="col-span-full text-error" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    {folioInvalido && <p id="error-folio-finanzas" className="col-span-full text-error" role="alert">Escribe el número de la venta, como V-000003. No es el del recibo.</p>}
  </form>;
}

export function Tabla({ etiqueta, columnas, filas, presentar }) {
  return <TablaAdaptable etiqueta={etiqueta} columnas={columnas} filas={filas.map(fila => ({ ...fila, clave: fila.id }))} presentar={presentar} />;
}

export function Paginas({ datos, cambiar, etiqueta }) {
  return <Paginador pagina={datos.current_page} ultima={datos.last_page} desde={datos.from} hasta={datos.to}
    total={datos.total} cambiar={cambiar} etiqueta={etiqueta} />;
}

export function useRestaurar(nav, listo) {
  const retorno = nav.contexto?.retorno;
  const restaurado = useRef(false);
  useEffect(() => {
    if (!listo || !retorno || restaurado.current) return;
    restaurado.current = true;
    const elemento = document.getElementById(retorno.activador);
    if (elemento) {
      window.scrollTo(0, retorno.y);
      elemento.focus({ preventScroll: true });
    } else document.querySelector('[data-titulo-operativo]')?.focus();
  }, [retorno, listo]);
}

const columnasRecibos = [['Recibo'], ['Graduando'], ['Lo recibió'], ['Cómo pagó'], ['Valor', true], ['Estado']];
const columnasVentas = [['Venta'], ['Graduando'], ['Vendió'], ['Total', true], ['Recibido', true], ['Por confirmar', true], ['Falta', true]];

function Listado({ nav, recibos }) {
  const { filtros, actorId, vista, cambiar, abrir } = nav;
  const [invalido, invalidar] = useState(false);
  const { estado, vendedor_nombre: _, ...resto } = filtros;
  const pendientes = recibos && estado === 'por-verificar';
  const criterios = { ...resto, por_pagina: 10, ...(recibos && {
    'por-verificar': { estado: 'por-verificar', novedad: 0, orden: 'antiguos' }, 'por-corregir': { estado: 'por-verificar', novedad: 1, orden: 'antiguos' },
    confirmado: { estado: 'confirmado', ...((resto.desde || resto.hasta) && { por_fecha: 'confirmacion' }) }, historial: {},
  }[estado]) };
  const consulta = useConsultaFinanciera(actorId, recibos ? 'recibos' : 'ventas',
    recibos ? criterios : { ...criterios, historial: 1 }, !invalido);
  const datos = !invalido && consulta.isSuccess ? consulta.data : null;
  const cambiarPagina = page => {
    cambiar({ ...filtros, page });
    document.querySelector('[data-titulo-operativo]')?.focus();
    window.scrollTo(0, 0);
  };
  useRestaurar(nav, !!datos);
  useEffect(() => {
    if (datos && datos.current_page > datos.last_page) cambiarPagina(datos.last_page);
  }, [datos?.current_page, datos?.last_page]);
  const conFiltros = Object.keys(filtros).some(k => !['estado', 'page'].includes(k));
  const vacio = !recibos ? 'Todavía no hay ventas.' : { confirmado: 'Todavía no has confirmado recibos.', historial: 'Todavía no hay recibos.', 'por-corregir': 'Ningún vendedor tiene recibos por corregir.' }[estado] ?? 'Estás al día. No hay recibos por confirmar.';
  function presentar(fila) {
    const seleccion = recibos ? { venta: fila.venta_id, abono: fila.id } : { venta: fila.id };
    const referencia = recibos ? numeroRecibo(fila) : fila.folio || 'Venta';
    const boton = <button id={fila.id} className={enlace} onClick={() => abrir(vista, seleccion, fila.id)}>
      {referencia}<span className={apoyo}>{fechaColombiana(fila.created_at)}</span></button>;
    return recibos ? [boton, <span key="persona" className="font-semibold">{fila.nombre || 'Sin nombre'}<span className={apoyo}>{fila.ceremonia}</span></span>,
      fila.vendedor || 'Sin vendedor', fila.medio, formatoCOP(fila.importe_cop),
      <span key="estado"><EstadoRecibo recibo={fila} />{fila.novedad && !fila.confirmado_en && <span className={apoyo}>{fila.novedad}</span>}</span>] :
      [boton, <span key="persona" className="font-semibold">{fila.nombre || 'Sin nombre'}<span className={apoyo}>{fila.ceremonia}</span><span className={apoyo}>{fila.lineas.map(l => l.nombre_paquete).join(', ')}</span></span>,
        fila.origen === 'portal' ? 'La compró en su portal' : fila.vendedor, formatoCOP(fila.precio_cop), formatoCOP(fila.recaudado_cop),
        <span key="espera">{formatoCOP(fila.por_verificar_cop)}{fila.pago_reportado && <span className={apoyo}>Avisó {formatoCOP(fila.pago_reportado.importe_cop)} en su portal</span>}</span>,
        <span key="saldo">{fila.anulada_en ? 'Anulada' : formatoCOP(fila.saldo_cop)}{fila.cancelada && fila.saldo_cop !== '0' && <span className={apoyo}>Ceremonia cancelada</span>}</span>];
  }
  const acotado = filtros.vendedor_id || filtros.medio;
  return <div className="space-y-4">
    {pendientes && <PorVendedor actorId={actorId} filtros={filtros} elegir={cual => { const { vendedor_id: _v, vendedor_nombre: _n, medio: _m, page: _p, ...demas } = filtros; cambiar({ ...demas, ...cual }); }} />}
    {acotado && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3"><p>Solo {[filtros.medio, filtros.vendedor_nombre && 'de ' + filtros.vendedor_nombre].filter(Boolean).join(' ')}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => { const { vendedor_id: _v, vendedor_nombre: _n, medio: _m, page: _p, ...demas } = filtros; cambiar(demas); }}>Ver todos</Button></div>}
    <Filtros key={estado ?? 'ventas'} filtros={filtros} recibos={recibos} invalidar={invalidar}
      aplicar={nuevos => cambiar(recibos ? { ...nuevos, estado, ...(filtros.medio && { medio: filtros.medio }), ...(filtros.vendedor_id && { vendedor_id: filtros.vendedor_id, vendedor_nombre: filtros.vendedor_nombre }) } : nuevos)} />
    {!invalido && consulta.isPending && <p role="status">Buscando…</p>}
    {!invalido && consulta.isError && <FalloConsulta consulta={consulta} />}
    {datos && (datos.data.length ? <>
      {pendientes ? <RecibosPorConfirmar key={`${filtros.vendedor_id ?? ''}/${filtros.medio ?? ''}`} nav={nav} datos={datos} criterios={criterios} /> :
      <Tabla etiqueta={recibos ? 'Recibos' : 'Ventas'} columnas={recibos ? columnasRecibos : columnasVentas} filas={datos.data} presentar={presentar} />}
      <Paginas datos={datos} cambiar={cambiarPagina} />
    </> : <div role="status" className="space-y-2 rounded-xl border bg-card p-8 text-center">
      {conFiltros ? <><Search className="mx-auto size-6 text-muted-foreground" aria-hidden /><h2 className={titulo}>No encontramos nada</h2>
        <p>Revisa lo que escribiste o limpia los filtros.</p></> : vacio}
    </div>)}
  </div>;
}

export function BandejaFinanciera({ nav }) {
  const { filtros, contexto, vista } = nav;
  if (vista === 'ventas') return <>
    <EncabezadoOperativo nivel={1} icono={Wallet} titulo="Ventas y cartera" descripcion="Cada venta: cuánto vale, cuánto se recibió y cuánto falta." ayuda={<AyudaModulo id="ventas-finanzas" />}
      acciones={<Button id="informe-ventas" variant="outline" onClick={() => nav.abrir('ventas', null, 'informe-ventas', true)}>
        <FileSpreadsheet aria-hidden />Informe de ventas</Button>} />
    <Listado nav={nav} />
    <ResumenOrigenes actorId={nav.actorId} periodo={filtros} />
  </>;
  function elegir(estado) {
    const anteriores = { ...contexto?.pestanas, [filtros.estado]: filtros };
    nav.cambiar(anteriores[estado] ?? { estado }, { pestanas: anteriores });
  }
  return <>
    <EncabezadoOperativo nivel={1} icono={Receipt} titulo="Recaudos" descripcion="El dinero que recibieron los vendedores. Confirma lo que ya llegó." ayuda={<AyudaModulo id="recaudos" />} />
    <Tabs value={filtros.estado} onValueChange={elegir}>
      <TabsList aria-label="Estado del recaudo">
        <TabsTrigger value="por-verificar"><Clock aria-hidden="true" />Por confirmar</TabsTrigger>
        <TabsTrigger value="por-corregir"><CircleAlert aria-hidden="true" />Por corregir</TabsTrigger>
        <TabsTrigger value="confirmado"><CircleCheck aria-hidden="true" />Confirmados</TabsTrigger>
        <TabsTrigger value="historial"><History aria-hidden="true" />Todos</TabsTrigger>
      </TabsList>
      {['por-verificar', 'por-corregir', 'confirmado', 'historial'].map(estado => <TabsContent key={estado} value={estado} className="mt-4">
        {estado === filtros.estado && <Listado nav={nav} recibos />}
      </TabsContent>)}
    </Tabs>
  </>;
}

export function Dato({ nombre, children }) {
  return <div className="flex flex-wrap items-baseline justify-between gap-2 border-t py-3 first:border-0 last:pb-0">
    <dt>{nombre}</dt><dd className="ml-auto min-w-0 max-w-full text-right font-semibold tabular-nums">{children}</dd>
  </div>;
}

function Lineas({ venta, contenida = false }) {
  const cuerpo = <dl>{venta.lineas.map(linea => <Dato key={linea.posicion} nombre={<>{linea.nombre_paquete}
    {linea.componentes?.map((c, i) => <span key={i}> · {c.nombre} × {c.cantidad}</span>)}</>}>
    {formatoCOP(linea.precio_cop)}</Dato>)}</dl>;
  if (contenida) return <div className="space-y-2 border-t pt-3"><h3 className="font-semibold">Paquetes</h3>{cuerpo}</div>;
  return <section className={tarjeta}><h2 className={titulo}>Paquetes de la venta</h2>{cuerpo}</section>;
}

function FichaRecibo({ venta, nav, volver, flujo }) {
  const recibo = venta.recibos.data[0];
  const aviso = useRef(null);
  const ref = numeroRecibo(recibo);
  const registrado = fechaColombiana(recibo.created_at);
  const desdeVenta = nav.contexto.origen === 'ventas';
  return <>
    <EncabezadoOperativo nivel={1} icono={Receipt} titulo={'Recibo ' + ref}
      descripcion={[venta.nombre, venta.ceremonia].filter(Boolean).join(' · ') || 'Graduando sin nombre'} acciones={volver} />
    {recibo.novedad && !recibo.confirmado_en && <Aviso tono="error">Le pediste al vendedor revisarlo: <span className="font-normal">{recibo.novedad}</span></Aviso>}
    {!recibo.confirmado_en && <AvisoResultado referencia={aviso} estado={flujo.estado(venta, recibo)} />}
    <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
      <section className={tarjeta}><h2 className={titulo}>Compara estos datos</h2>
        <dl>
          <Dato nombre="Valor"><span className="text-xl">{formatoCOP(recibo.importe_cop)}</span></Dato>
          <Dato nombre="Cómo pagó">{recibo.medio}</Dato>
          <Dato nombre="Número del recibo">{ref}</Dato>
          {recibo.partes > 1 && <Dato nombre="Recibo compartido">Parte {recibo.parte} de {recibo.partes}</Dato>}
          <Dato nombre="Lo recibió">{recibo.registrador}</Dato>
          <Dato nombre="Fecha">{registrado}</Dato>
          <Dato nombre="Estado"><EstadoRecibo recibo={recibo} /></Dato>
          {recibo.confirmado_en && <Dato nombre="Lo confirmó">{recibo.confirmador}</Dato>}
          {recibo.confirmado_en && <Dato nombre="Fecha de confirmación">{fechaColombiana(recibo.confirmado_en)}</Dato>}
        </dl>
      </section>
      <div className="min-w-0 space-y-3 sm:space-y-4">
        <section className={tarjeta}>
          <h2 className={titulo}>La venta <span className="text-sm font-medium text-muted-foreground">{venta.folio || ''}</span></h2>
          <dl><Dato nombre="Vendedor">{venta.vendedor}</Dato>
            <Dato nombre="Total">{formatoCOP(venta.precio_cop)}</Dato>
            <Dato nombre="Recibido">{formatoCOP(venta.recaudado_cop)}</Dato>
            <Dato nombre="Por confirmar">{formatoCOP(venta.por_verificar_cop)}</Dato>
            <Dato nombre={venta.cancelada ? 'De una ceremonia cancelada' : 'Falta por recibir'}>{formatoCOP(venta.saldo_cop)}</Dato></dl>
          <Lineas venta={venta} contenida />
          {!desdeVenta && <Button variant="link" className="w-full" id="ver-venta" onClick={() => nav.abrir('ventas', { venta: venta.id }, 'ver-venta')}>
            <ArrowRight aria-hidden />Ver venta</Button>}
        </section>
      </div>
    </div>
    <div className="acciones">
      <BotonWhatsApp celular={venta.celular} nombre={venta.nombre} etiqueta="Preguntar por WhatsApp" texto={`Hola${venta.nombre ? ' ' + venta.nombre.split(' ')[0] : ''}. Te escribimos de Master Express por tu pago de ${formatoCOP(recibo.importe_cop)} (${recibo.medio}, recibo ${ref}).\n¿Nos ayudas a confirmar cuándo y cómo lo hiciste?`} />
      {!recibo.confirmado_en && recibo.registrado_por !== nav.actorId && <NoCoincide actorId={nav.actorId} venta={venta} recibo={recibo} alGuardar={nav.volver} />}
    </div>
    <ConfirmacionRecaudo flujo={flujo} venta={venta} recibo={recibo} actorId={nav.actorId} aviso={aviso} />
  </>;
}

function FichaVenta({ venta, nav, volver }) {
  const { filtros, cambiar } = nav;
  const recibos = venta.recibos;
  const estado = venta.origen === 'portal' ? 'La compró en su portal' : 'Vendió ' + venta.vendedor + (venta.cuenta_activa ? '' : ', que ya no tiene acceso');
  const persona = venta.nombre || 'Graduando sin nombre';
  const debe = !venta.anulada_en && !venta.cancelada && venta.maximo_cop !== '0';
  return <>
    <EncabezadoOperativo nivel={1} icono={Wallet} titulo={persona}
      descripcion={[venta.folio, venta.ceremonia, fechaColombiana(venta.created_at), estado].filter(Boolean).join(' · ')} acciones={volver} />
    {venta.anulada_en && <Aviso tono="aviso">Anulada el {fechaColombiana(venta.anulada_en)}{venta.anulada_por ? ' por ' + venta.anulada_por : ''}. <span className="font-normal">{venta.motivo_anulacion}</span></Aviso>}
    <ImportesVenta venta={venta} alcance="finanzas" />
    {debe && <div className="acciones"><BotonWhatsApp celular={venta.celular} nombre={venta.nombre} etiqueta="Recordar por WhatsApp" texto={`Hola ${persona.split(' ')[0]}. Te escribimos de Master Express.\nTe falta pagar ${formatoCOP(venta.maximo_cop)} de tu compra ${venta.folio ?? ''}.\n¿Cuándo puedes completarla?`} /></div>}
    <Lineas venta={venta} />
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className={titulo}>Recibos</h2>
        <label className="grid w-full gap-1.5 text-sm font-medium sm:w-52">Estado<select className={selector} aria-label="Estado de recibos de la venta" value={filtros.atencion ?? ''}
          onChange={e => cambiar(e.target.value ? { atencion: e.target.value } : {})}>
          <option value="">Todos los recibos</option><option value="abonos-por-confirmar">Por confirmar</option>
        </select></label>
      </div>
      {!recibos.total ? <p role="status">{filtros.atencion ? 'No hay recibos por confirmar.' : 'Todavía no ha pagado nada.'}</p> :
        <Tabla etiqueta="Recibos de la venta" columnas={[['Recibo', '22%'], ['Cómo pagó', '20%'], ['Valor', true], ['Estado', '21%'], ['Acción', '21%']]}
          filas={recibos.data} presentar={r => [
            <span key="ref" className="font-semibold">{numeroRecibo(r)}<span className={apoyo}>{fechaColombiana(r.created_at)}</span></span>,
            r.medio, formatoCOP(r.importe_cop), <EstadoRecibo key="estado" recibo={r} />,
            <button key="ver" id={r.id} className={enlace + ' inline-flex items-center gap-1'} aria-label={'Ver recibo ' + r.serie + ' ' + r.referencia_fisica}
              onClick={() => nav.abrir('recaudos', { venta: venta.id, abono: r.id }, r.id)}>Ver recibo<ArrowRight className="size-4" aria-hidden /></button>,
          ]} />}
      <Paginas datos={recibos} cambiar={page => cambiar({ ...filtros, page })} etiqueta="Paginación de recibos de la venta" />
    </section>
  </>;
}

export function DetalleFinanciero({ nav, flujo }) {
  const { abono, venta } = nav.seleccion;
  const consulta = useConsultaFinanciera(nav.actorId, 'ventas/' + encodeURIComponent(venta),
    { historial: 1, ...(abono ? { abono_id: abono } : nav.filtros) });
  const datos = consulta.isSuccess ? consulta.data : null;
  const listo = !!datos;
  useRestaurar(nav, listo);
  useEffect(() => {
    if (listo && !nav.contexto?.retorno) document.querySelector('[data-titulo-operativo]')?.focus();
  }, [listo, nav.contexto?.retorno]);
  const nombre = nav.contexto.origen === 'recibo' ? 'al recibo' : nav.contexto.origen === 'recaudos' ? 'a Recaudos' : abono ? 'a la venta' : 'a Ventas y cartera';
  const volver = <Button variant="outline" onClick={nav.volver}><ArrowLeft aria-hidden />Volver {nombre}</Button>;
  if (!datos) return <>{volver}{consulta.isError ? <FalloConsulta consulta={consulta} /> : <p role="status">Abriendo…</p>}</>;
  return abono ? <FichaRecibo nav={nav} venta={datos} volver={volver} flujo={flujo} /> : <FichaVenta nav={nav} venta={datos} volver={volver} />;
}
