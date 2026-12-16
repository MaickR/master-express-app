import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleCheck, Clock, FileSpreadsheet, Receipt, Search, Wallet } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import ConfirmacionRecaudo, { AvisoResultado } from './confirmacion-recaudo.jsx';
import ImportesVenta from '@/features/ventas/importes-venta';
import { formatoCOP } from './cliente-gastos';
import { useConsultaFinanciera } from './consultas-finanzas';

export const tarjeta = 'min-w-0 space-y-3 rounded-xl border bg-card p-4 sm:p-5';
export const enlace = 'min-h-11 text-left font-semibold text-interactivo hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring';
const selector = 'min-h-11 w-full rounded-md border border-input bg-background px-3 text-base font-normal md:text-sm';
export const titulo = 'text-lg font-bold';
export const apoyo = 'block text-xs font-normal text-muted-foreground';
const totales = 'text-right font-semibold tabular-nums';

export function FalloConsulta({ consulta }) {
  const codigo = consulta.error?.estado;
  const aviso = codigo === 429 ? 'Hay muchas consultas. Espera antes de volver a intentar.' : codigo === 404 ? 'El registro no está disponible en tu ámbito.' :
    [401, 403, 419].includes(codigo) ? 'Revisa la sesión y los permisos de Finanzas.' :
    codigo === 422 ? 'Revisa los filtros de la consulta.' : 'No se pudo consultar la información. Revisa la conexión o intenta más tarde.';
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-error-suave p-4 text-error">
    <span>{aviso}</span><Button variant="outline" disabled={consulta.esperando} className="text-foreground" onClick={() => consulta.refetch()}>Reintentar</Button>
  </div>;
}

function Estado({ recibo }) {
  const confirmado = !!recibo.confirmado_en;
  const Icono = confirmado ? CircleCheck : Clock;
  return <EstadoOperativo tono={confirmado ? 'exito' : 'aviso'} continuo><Icono aria-hidden className="size-4 shrink-0" />
    {confirmado ? 'Confirmado' : 'Por verificar'}</EstadoOperativo>;
}

function Filtros({ recibos, filtros, aplicar, invalidar }) {
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(aplicar);
  const [cuentaInvalida, validarCuenta] = useState(false);
  const [folioInvalido, validarFolio] = useState(false);
  const activo = Object.keys(filtros).some(k => !['estado', 'page'].includes(k));
  const nombre = recibos ? 'buscar' : 'vendedor';
  return <form aria-label={recibos ? 'Filtrar recibos' : 'Filtrar ventas'} {...formulario}
    onChange={evento => {
      const form = evento.currentTarget;
      validarCuenta(!!form.elements.vendedor_id?.validity.patternMismatch);
      validarFolio(!!form.elements.folio?.validity.patternMismatch);
      invalidar(!form.checkValidity() || Boolean(form.desde.value && form.hasta.value && form.desde.value > form.hasta.value));
      formulario.onChange(evento);
    }}
    onReset={evento => {
      evento.preventDefault();
      for (const campo of evento.currentTarget.elements) if (campo.name) campo.value = '';
      validarCuenta(false);
      validarFolio(false);
      invalidar(false);
      formulario.onReset();
    }}
    className="grid items-end gap-3 rounded-xl border bg-card p-4 font-medium sm:grid-cols-2 md:grid-cols-3 [&_input]:mt-1.5 [&_input]:w-full [&_input]:min-w-0 [&_input]:max-w-full [&_input]:font-normal">
    <label className="min-w-0">{recibos ? 'Graduando, serie o número' : 'Vendedor'}
      <span className="relative block"><Input name={nombre} type="search" defaultValue={filtros[nombre]} maxLength={150}
        className="pr-9" placeholder={recibos ? 'Buscar' : 'Buscar nombre'} /><Search className="absolute right-3 top-3.5 size-4 text-muted-foreground" aria-hidden /></span>
    </label>
    <label className="min-w-0">Folio de venta<Input name="folio" type="search" maxLength={13} pattern="([Vv]-?)?[0-9]{1,10}"
      aria-invalid={folioInvalido} aria-describedby={folioInvalido ? 'error-folio-finanzas' : undefined}
      defaultValue={filtros.folio} placeholder="V-000003" autoComplete="off" /></label>
    {!recibos && <>
      <label className="min-w-0">Cuenta interna<Input name="vendedor_id" inputMode="numeric" maxLength={19} pattern="[1-9][0-9]*"
        aria-invalid={cuentaInvalida} aria-describedby={cuentaInvalida ? 'error-cuenta-finanzas' : undefined}
        defaultValue={filtros.vendedor_id} placeholder="Número" /></label>
      <label>Estado<select name="atencion" defaultValue={filtros.atencion} className={selector + ' mt-1.5'}>
        <option value="">Todas las ventas</option><option value="saldo-pendiente">Con saldo</option>
        <option value="abonos-por-confirmar">Con abonos por verificar</option><option value="pagada">Pagadas</option>
      </select></label>
    </>}
    <label className="min-w-0">{recibos ? 'Registro' : 'Venta'} · Desde<Input type="date" name="desde" defaultValue={filtros.desde} /></label>
    <label className="min-w-0">{recibos ? 'Registro' : 'Venta'} · Hasta<Input type="date" name="hasta" defaultValue={filtros.hasta} /></label>
    {(activo || modificado) && <Button type="reset" variant="outline">Limpiar filtros</Button>}
    {rangoInvalido && <p className="col-span-full text-error" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    {cuentaInvalida && <p id="error-cuenta-finanzas" className="col-span-full text-error" role="alert">Escribe la cuenta sin letras ni ceros iniciales.</p>}
    {folioInvalido && <p id="error-folio-finanzas" className="col-span-full text-error" role="alert">El folio es V- seguido del número, por ejemplo V-000003. No es el número del recibo.</p>}
  </form>;
}

export function Tabla({ etiqueta, columnas, filas, presentar, ajuste = 'fijo' }) {
  const fijo = ajuste !== 'contenido';
  return <div className="max-w-full overflow-x-auto"><table className={'block w-full min-[922px]:[@container(min-width:45rem)]:table min-[922px]:[@container(min-width:45rem)]:border-separate min-[922px]:[@container(min-width:45rem)]:border-spacing-0 min-[922px]:[@container(min-width:45rem)]:overflow-hidden min-[922px]:[@container(min-width:45rem)]:rounded-xl min-[922px]:[@container(min-width:45rem)]:border min-[922px]:[@container(min-width:45rem)]:bg-card ' + (fijo ? 'min-[922px]:[@container(min-width:45rem)]:table-fixed' : 'min-[922px]:[@container(min-width:45rem)]:table-auto')} aria-label={etiqueta}>
    <thead className="hidden bg-muted text-xs text-muted-foreground min-[922px]:[@container(min-width:45rem)]:table-header-group">
      <tr>{columnas.map(([nombre, ancho, numero]) => <th key={nombre} scope="col" style={{ width: ancho }}
        className={'p-3 font-semibold ' + (numero ? 'text-right' : 'text-left')}>{nombre}</th>)}</tr>
    </thead>
    <tbody className="grid gap-3 min-[922px]:[@container(min-width:45rem)]:table-row-group">{filas.map(fila =>
      <tr key={fila.id} className="grid gap-3 rounded-xl border bg-card p-4 min-[922px]:[@container(min-width:45rem)]:table-row min-[922px]:[@container(min-width:45rem)]:border-0">
        {presentar(fila).map((valor, i) => <td key={columnas[i][0]} className="flex flex-wrap items-center justify-between gap-2 min-[922px]:[@container(min-width:45rem)]:table-cell min-[922px]:[@container(min-width:45rem)]:border-t min-[922px]:[@container(min-width:45rem)]:px-3 min-[922px]:[@container(min-width:45rem)]:py-4">
          {i > 0 && <span className="text-xs text-muted-foreground min-[922px]:[@container(min-width:45rem)]:hidden" aria-hidden>{columnas[i][0]}</span>}
          <div className={(columnas[i][3] === 'linea' ? 'w-max whitespace-nowrap ' : 'min-w-0 ') + (columnas[i][2] ? totales : '')}>{valor}</div>
        </td>)}
      </tr>)}</tbody>
  </table></div>;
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

const columnasRecibos = [['Recibo', '16%'], ['Graduando', '20%'], ['Vendedor', '16%'], ['Medio', '13%'], ['Registro', '14%'], ['Valor', '11%', true], ['Estado', '1%', false, 'linea']];
const columnasVentas = [['Venta', '29%'], ['Vendedor', '23%'], ['Vendido', '16%', true], ['Por verificar', '16%', true], ['Saldo', '16%', true]];

function Listado({ nav, recibos }) {
  const { filtros, actorId, vista, cambiar, abrir } = nav;
  const [invalido, invalidar] = useState(false);
  const criterios = { ...filtros };
  if (criterios.estado === 'historial') delete criterios.estado;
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
  const vacio = !recibos ? 'Sin ventas registradas.' : filtros.estado === 'confirmado' ? 'Sin recibos confirmados.' : filtros.estado === 'historial' ? 'Sin recibos registrados.' : 'No hay recibos por verificar.';
  function presentar(fila) {
    const seleccion = recibos ? { venta: fila.venta_id, abono: fila.id } : { venta: fila.id };
    const referencia = recibos ? fila.serie + ' · ' + fila.referencia_fisica : (fila.folio || 'Venta') + ' · ' + fila.lineas.map(l => l.nombre_paquete).join(' · ');
    const boton = <button id={fila.id} className={enlace} onClick={() => abrir(vista, seleccion, fila.id)}>
      {referencia}<span className={apoyo}>{fechaColombiana(fila.created_at)}</span></button>;
    return recibos ? [boton, <span key="persona" className="font-semibold">{fila.nombre || 'Sin nombre'}<span className={apoyo}>{fila.ceremonia}</span></span>,
      fila.vendedor || 'Sin vendedor', fila.medio, fechaColombiana(fila.created_at), formatoCOP(fila.importe_cop), <Estado key="estado" recibo={fila} />] :
      [boton, <span key="autor">{fila.vendedor}</span>,
        formatoCOP(fila.precio_cop), formatoCOP(fila.por_verificar_cop), formatoCOP(fila.saldo_cop)];
  }
  return <div className="space-y-4">
    <Filtros filtros={filtros} recibos={recibos} invalidar={invalidar}
      aplicar={nuevos => cambiar(recibos ? { ...nuevos, estado: filtros.estado } : nuevos)} />
    {!invalido && consulta.isPending && <p role="status">Consultando movimientos…</p>}
    {!invalido && consulta.isError && <FalloConsulta consulta={consulta} />}
    {datos && (datos.data.length ? <>
      <Tabla etiqueta={recibos ? 'Recibos' : 'Ventas'} columnas={recibos ? columnasRecibos : columnasVentas} filas={datos.data} presentar={presentar} ajuste={recibos ? 'contenido' : 'fijo'} />
      <Paginas datos={datos} cambiar={cambiarPagina} />
    </> : <div role="status" className="space-y-2 rounded-xl border bg-card p-8 text-center">
      {conFiltros ? <><Search className="mx-auto size-6 text-muted-foreground" aria-hidden /><h2 className={titulo}>Sin coincidencias</h2>
        <p>Revisa la búsqueda o limpia los filtros.</p></> : vacio}
    </div>)}
  </div>;
}

export function BandejaFinanciera({ nav }) {
  const { filtros, contexto, vista } = nav;
  if (vista === 'ventas') return <>
    <EncabezadoOperativo nivel={1} icono={Wallet} titulo="Ventas y cartera" descripcion="Consulta el saldo y los abonos de cada venta." ayuda={<AyudaModulo id="ventas-finanzas" />}
      acciones={<Button id="informe-ventas" variant="outline" onClick={() => nav.abrir('ventas', null, 'informe-ventas', true)}>
        <FileSpreadsheet aria-hidden />Informe de ventas</Button>} />
    <Listado nav={nav} />
  </>;
  function elegir(estado) {
    const anteriores = { ...contexto?.pestanas, [filtros.estado]: filtros };
    nav.cambiar(anteriores[estado] ?? { estado }, { pestanas: anteriores });
  }
  return <>
    <EncabezadoOperativo nivel={1} icono={Receipt} titulo="Recaudos" descripcion="Busca el recibo y compara los datos con el pago recibido." ayuda={<AyudaModulo id="recaudos" />} />
    <Tabs value={filtros.estado} onValueChange={elegir}>
      <TabsList className="h-auto max-w-full" aria-label="Estado del recaudo">
        <TabsTrigger value="por-verificar">Por verificar</TabsTrigger>
        <TabsTrigger value="confirmado">Confirmados</TabsTrigger>
        <TabsTrigger value="historial">Historial</TabsTrigger>
      </TabsList>
      {['por-verificar', 'confirmado', 'historial'].map(estado => <TabsContent key={estado} value={estado} className="mt-4">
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

function Autor({ nombre, id }) {
  return <>{nombre} <span className="text-xs font-normal text-muted-foreground">· Cuenta {id}</span></>;
}

function FichaRecibo({ venta, nav, volver, flujo }) {
  const recibo = venta.recibos.data[0];
  const aviso = useRef(null);
  const ref = recibo.serie + ' · ' + recibo.referencia_fisica;
  const registrado = fechaColombiana(recibo.created_at);
  const desdeVenta = nav.contexto.origen === 'ventas';
  return <>
    <EncabezadoOperativo nivel={1} icono={Receipt} titulo={'Recibo ' + ref}
      descripcion={[venta.nombre, venta.ceremonia].filter(Boolean).join(' · ') || 'Sin información del graduando'} acciones={volver} />
    {!recibo.confirmado_en && <AvisoResultado referencia={aviso} estado={flujo.estado(venta, recibo)} />}
    <div className="grid items-start gap-3 sm:grid-cols-2 sm:gap-4">
      <section className={tarjeta}><h2 className={titulo}>Datos del recaudo</h2>
        <dl>
          <Dato nombre="Estado"><Estado recibo={recibo} /></Dato>
          <Dato nombre="Valor del recibo">{formatoCOP(recibo.importe_cop)}</Dato>
          <Dato nombre="Medio de pago">{recibo.medio}</Dato>
          <Dato nombre="Registrado por"><Autor nombre={recibo.registrador} id={recibo.registrado_por} /></Dato>
          <Dato nombre="Fecha de registro">{registrado}</Dato>
          {recibo.confirmado_en && <Dato nombre="Confirmado por"><Autor nombre={recibo.confirmador} id={recibo.confirmado_por} /></Dato>}
          {recibo.confirmado_en && <Dato nombre="Fecha de confirmación">{fechaColombiana(recibo.confirmado_en)}</Dato>}
        </dl>
      </section>
      <div className="min-w-0 space-y-3 sm:space-y-4">
        <section className={tarjeta}>
          <h2 className={titulo}>Venta relacionada <span className="text-sm font-medium text-muted-foreground">{venta.folio || ''}</span></h2>
          <dl><Dato nombre="Vendedor"><Autor nombre={venta.vendedor} id={venta.vendedor_id} /></Dato>
            <Dato nombre="Total vendido">{formatoCOP(venta.precio_cop)}</Dato>
            <Dato nombre="Recaudo confirmado">{formatoCOP(venta.recaudado_cop)}</Dato>
            <Dato nombre="Por verificar">{formatoCOP(venta.por_verificar_cop)}</Dato>
            <Dato nombre="Saldo por cobrar">{formatoCOP(venta.saldo_cop)}</Dato></dl>
          <Lineas venta={venta} contenida />
          {!desdeVenta && <Button variant="link" className="w-full" id="ver-venta" onClick={() => nav.abrir('ventas', { venta: venta.id }, 'ver-venta')}>
            <ArrowRight aria-hidden />Ver venta</Button>}
        </section>
      </div>
    </div>
    <ConfirmacionRecaudo flujo={flujo} venta={venta} recibo={recibo} actorId={nav.actorId} aviso={aviso} />
  </>;
}

function FichaVenta({ venta, nav, volver }) {
  const { filtros, cambiar } = nav;
  const recibos = venta.recibos;
  const estado = !venta.cuenta_activa ? 'Cuenta suspendida' : venta.rol_vendedor ? 'Vendedor activo' : 'Sin rol Vendedor';
  return <>
    <EncabezadoOperativo nivel={1} icono={Wallet} titulo={(venta.folio || 'Venta') + ' · ' + venta.vendedor}
      descripcion={fechaColombiana(venta.created_at) + ' · ' + estado} acciones={volver} />
    <Lineas venta={venta} />
    <ImportesVenta venta={venta} alcance="finanzas" />
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className={titulo}>Recibos de la venta</h2>
        <select className={selector + ' !w-auto max-w-full'} aria-label="Estado de recibos de la venta" value={filtros.atencion ?? ''}
          onChange={e => cambiar(e.target.value ? { atencion: e.target.value } : {})}>
          <option value="">Todos los recibos</option><option value="abonos-por-confirmar">Por verificar</option>
        </select>
      </div>
      {!recibos.total ? <p role="status">{filtros.atencion ? 'Sin abonos por verificar.' : 'Sin abonos registrados.'}</p> :
        <Tabla etiqueta="Recibos de la venta" columnas={[['Recibo', '22%'], ['Medio', '20%'], ['Importe', '16%', true], ['Estado', '21%'], ['Acción', '21%']]}
          filas={recibos.data} presentar={r => [
            <span key="ref" className="font-semibold">{r.serie} · {r.referencia_fisica}<span className={apoyo}>{fechaColombiana(r.created_at)}</span></span>,
            r.medio, formatoCOP(r.importe_cop), <Estado key="estado" recibo={r} />,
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
  const nombre = nav.contexto.origen === 'recibo' ? 'al recibo' : nav.contexto.origen === 'recaudos' ? (nav.contexto.confirmados ? 'a confirmados' : 'a recaudos') : abono ? 'a la venta' : 'a ventas';
  const volver = <Button variant="outline" onClick={nav.volver}><ArrowLeft aria-hidden />Volver {nombre}</Button>;
  if (!datos) return <>{volver}{consulta.isError ? <FalloConsulta consulta={consulta} /> : <p role="status">Consultando detalle…</p>}</>;
  return abono ? <FichaRecibo nav={nav} venta={datos} volver={volver} flujo={flujo} /> : <FichaVenta nav={nav} venta={datos} volver={volver} />;
}
