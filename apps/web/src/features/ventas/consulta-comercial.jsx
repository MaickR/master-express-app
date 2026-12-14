import { Paginador } from '@/shared/components/paginador';
import { lazy, Suspense, useRef, useState } from 'react';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import IndicadorConexion from '@/shared/components/indicador-conexion';
import SelectorTema from '@/shared/components/selector-tema';
import { useSesion } from '@/features/acceso/contexto-sesion';
import PagosGastos from '@/features/finanzas/pagos-gastos';
import Conciliacion from '@/features/finanzas/conciliacion';
import { Link } from 'react-router-dom';
import ImportesVenta from './importes-venta';

const InformeVentas = lazy(() => import('@/features/reportes/Reportes').then(modulo => ({ default: modulo.InformeVentas })));

const RUTA = '/api/comercial/ventas';

export function Operacion({ actorId, ruta, campos, etiqueta, confirmacion, children, alCompletar, bloqueada = false }) {
  const [mensaje, informar] = useState('');
  const cache = useQueryClient();
  const [operacion, identificar] = useState(null);
  const [solicitud, revisar] = useState(null);
  const envio = useMutation({
    networkMode: 'always',
    retry: false,
    mutationFn: async datos => {
      if (!navigator.onLine) throw new ErrorSesion(0);
      const signal = AbortSignal.timeout(18000);
      await solicitar('/sanctum/csrf-cookie', signal);
      const csrf = leerCsrf();
      const sesion = await consultarSesion(signal);
      if (sesion.id !== actorId || !sesion.roles.includes('finanzas')) throw new ErrorSesion(403);
      await solicitar(ruta, signal, datos, campos.map(([clave]) => clave), csrf);
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
      void cache.invalidateQueries({ queryKey: ['conciliacion', actorId] });
      void cache.invalidateQueries({ queryKey: ['informe-autoritativo', actorId] });
      identificar(null);
      informar('Operación registrada.');
      alCompletar?.();
    },
    onError: error => {
      void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
      informar([401, 403, 419].includes(error.estado) ? 'Revisa la sesión y los permisos de Finanzas.' :
        error.estado === 409 ? 'La referencia ya existe o el registro cambió. Revisa los datos vigentes.' :
        error.estado === 404 ? 'La referencia no está disponible en tu ámbito.' :
        error.estado === 422 ? 'Revisa las referencias y el importe.' : 'No se confirmó la operación. Revisa la conexión y vuelve a intentar.');
    },
  });
  function enviar(evento) {
    evento.preventDefault();
    if (envio.isPending || bloqueada) return;
    const contenido = Object.fromEntries(new FormData(evento.currentTarget));
    if (confirmacion) { revisar({ contenido, formulario: evento.currentTarget }); return; }
    registrar(contenido, evento.currentTarget);
  }
  function registrar(contenido, formulario) {
    informar('');
    const opciones = { onSuccess: () => formulario.reset() };
    const huella = JSON.stringify(contenido);
    const id = operacion?.huella === huella ? operacion.id : crypto.randomUUID();
    identificar({ huella, id });
    envio.mutate({ ...contenido, operation_id: id }, opciones);
  }
  return <form onSubmit={enviar} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2 [&_input]:min-h-11 [&_button]:min-h-11">
    {children}
    {campos.map(([clave, titulo, propiedades]) => <label className="min-w-0" key={clave}>{titulo}
      <Input name={clave} required {...propiedades} />
    </label>)}
    <Button type="submit" disabled={envio.isPending || bloqueada}>{envio.isPending ? 'Procesando…' : etiqueta}</Button>
    {mensaje && <p role={envio.isError ? 'alert' : 'status'}>{mensaje}</p>}
    {solicitud && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) revisar(null); }} titulo={etiqueta}
      descripcion={confirmacion} confirmar={() => registrar(solicitud.contenido, solicitud.formulario)} />}
  </form>;
}

function Autoria({ fila }) {
  return <span className="block text-sm text-muted-foreground">
    {fila.vendedor} · Cuenta {fila.vendedor_id} · {!fila.cuenta_activa ? 'Cuenta suspendida' :
      fila.rol_vendedor ? 'Vendedor activo' : 'Sin rol Vendedor'}
  </span>;
}

export function Ventas({ actorId, rol, periodo = {}, atencion = '', alFiltrarAtencion, tituloRef, encabezadoExterno = false }) {
  const [autor, filtrar] = useState({});
  const [invalida, validar] = useState(false);
  const { formulario, modificado } = useFiltrosAutomaticos(filtrar);
  return <section className="space-y-3">
    {!encabezadoExterno && <h2 ref={tituloRef} tabIndex={-1} data-titulo-operativo className="font-heading text-xl font-semibold">Ventas y recibos</h2>}
    <div className="flex flex-wrap items-end gap-3">
      <form className="flex min-w-0 flex-wrap items-end gap-3" aria-label="Buscar ventas por autor" {...formulario}
        onChange={evento => {
          validar(!evento.currentTarget.checkValidity());
          formulario.onChange(evento);
        }} onReset={() => { validar(false); formulario.onReset(); }}>
        <label className="grid min-w-0 gap-1 text-sm">Vendedor que registró la venta
          <Input className="min-h-11" name="vendedor" type="search" maxLength={150} placeholder="Nombre del vendedor" />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">Cuenta interna
          <Input className="min-h-11 sm:w-40" name="vendedor_id" inputMode="numeric" pattern="[1-9][0-9]*" maxLength={19} aria-invalid={invalida} aria-describedby={invalida ? "error-cuenta" : undefined} />
        </label>
        {modificado && <Button type="reset" variant="outline" className="min-h-11">Limpiar vendedor</Button>}
      </form>
      {alFiltrarAtencion && <label className="grid min-w-0 gap-1 text-sm">Filtrar ventas
        <select className="min-h-11 rounded-md border border-input bg-background px-2" value={atencion} onChange={evento => {
          alFiltrarAtencion(evento.target.value);
        }}>
          <option value="">Todas las ventas</option>
          <option value="saldo-pendiente">Ventas con saldo pendiente</option>
          <option value="abonos-por-confirmar">Ventas con abonos por confirmar</option>
        </select>
      </label>}
    </div>
    <p className="text-sm text-muted-foreground">Incluye cuentas suspendidas o sin rol Vendedor. Estos filtros solo afectan el listado de ventas.</p>
    {invalida ? <p id="error-cuenta" role="alert" className="text-sm text-error">Escribe el número de cuenta sin letras ni ceros iniciales.</p> :
      <ResultadosVentas key={JSON.stringify([actorId, periodo, atencion, autor])}
        actorId={actorId} rol={rol} periodo={periodo} atencion={atencion} autor={autor} />}
  </section>;
}

function ResultadosVentas({ actorId, rol, periodo, atencion, autor }) {
  const [pagina, cambiar] = useState(1);
  const [venta, seleccionar] = useState(null);
  const activador = useRef(null);
  const panel = useRef(null);
  function abrir(id, boton) {
    if (boton) activador.current = boton;
    cambiarRecibos(1);
    seleccionar(id);
    requestAnimationFrame(() => (id ? panel : activador).current?.focus());
  }
  const [paginaRecibos, cambiarRecibos] = useState(1);
  const lista = useQuery({ queryKey: ['comercial', actorId, 'historial', pagina, periodo, atencion, autor],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '?' + new URLSearchParams({
      ...periodo, ...autor, historial: 1, ...(atencion && { atencion }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const detalle = useQuery({ queryKey: ['comercial', actorId, 'detalle-historico', venta, paginaRecibos, atencion], enabled: !!venta,
    queryFn: async ({ signal }) => (await solicitar(RUTA + '/' + encodeURIComponent(venta) + '?' + new URLSearchParams({
      historial: 1, page: paginaRecibos, ...(atencion === 'abonos-por-confirmar' && { atencion }),
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const ficha = detalle.isSuccess && detalle.data;
  return <>
    {lista.isPending && <p role="status">Consultando ventas…</p>}
    {lista.isError && <p role="status">La consulta comercial no está disponible. <Button variant="outline" onClick={() => lista.refetch()}>Reintentar</Button></p>}
    {lista.isSuccess && <>{!lista.data.total && <p role="status">{atencion || Object.keys(autor).length || Object.keys(periodo).length ? 'Sin ventas para este filtro.' : 'Sin ventas registradas.'}</p>}
      {lista.data.data.map(fila => <button key={fila.id} className="panel-acceso w-full flex-wrap justify-between text-left [overflow-wrap:anywhere]"
        aria-expanded={venta === fila.id} onClick={evento => abrir(fila.id, evento.currentTarget)}>
        <span className="min-w-0 space-y-1"><strong>{(fila.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || fila.nombre_paquete} · {formatoCOP(fila.precio_cop)}</strong>
          <Autoria fila={fila} />
          <span className="block text-sm">{fechaColombiana(fila.created_at)} · Venta {fila.id.slice(0, 8)}</span>
        </span>
        <span className="text-sm tabular-nums">Saldo {formatoCOP(fila.saldo_cop)} · Por verificar {formatoCOP(fila.por_verificar_cop)}</span>
      </button>)}
      <Paginador pagina={pagina} ultima={lista.data.last_page} cambiar={n => { cambiar(n); seleccionar(null); }} /></>}
    {venta && <section aria-label="Detalle de venta" tabIndex={-1} ref={panel} className="scroll-mt-20 rounded-xl border bg-card p-4 space-y-4 [overflow-wrap:anywhere] [&_button]:min-h-11">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => abrir(null)}>Cerrar detalle</Button>
      </div>
      {detalle.isPending && <p>Consultando recibos…</p>}
      {detalle.error?.estado === 404 && <p role="alert">Esta venta ya no está disponible en tu ámbito.</p>}
      {detalle.isError && <Button onClick={() => detalle.refetch()}>Reintentar detalle</Button>}
      {ficha && <><div><h3 className="font-heading text-lg font-semibold">{(ficha.lineas ?? []).map(linea => linea.nombre_paquete).join(' · ') || ficha.nombre_paquete}</h3>
        <Autoria fila={ficha} />
        <p className="text-sm">{fechaColombiana(ficha.created_at)} · Venta {ficha.id.slice(0, 8)}</p></div>
        {(ficha.lineas?.length ? ficha.lineas : [{ nombre_paquete: ficha.nombre_paquete, precio_cop: ficha.precio_cop, componentes: ficha.componentes }]).map(linea => <div key={linea.posicion ?? linea.paquete_id ?? linea.nombre_paquete} className="text-sm">
          <p className="font-medium">{linea.nombre_paquete}{linea.precio_cop ? ' · ' + formatoCOP(linea.precio_cop) : ''}</p>
          {(linea.componentes ?? []).map((componente, indice) => <p key={indice}>{componente.nombre} × {componente.cantidad}</p>)}
        </div>)}
        <ImportesVenta venta={ficha} />
        {!ficha.recibos.total && <p>{atencion === 'abonos-por-confirmar' ? 'Sin abonos por confirmar.' : 'Sin abonos registrados.'}</p>}
        {ficha.recibos.data.map(r => <div key={r.id} className="space-y-2 border-b pb-2">
          <p className="break-words">{r.serie} · {r.referencia_fisica} · {formatoCOP(r.importe_cop)} · {r.medio} · {r.confirmado_en ? 'Confirmado' : 'Por verificar'}</p>
          <p className="text-sm text-muted-foreground">Registró {r.registrador} · {fechaColombiana(r.created_at)}</p>
          {r.confirmado_en && <p className="text-sm text-muted-foreground">Confirmó {r.confirmador} · {fechaColombiana(r.confirmado_en)}</p>}
          {rol === 'finanzas' && r.registrado_por !== actorId && !r.confirmado_en && <Operacion actorId={actorId} ruta={RUTA + '/' + venta + '/abonos/' + r.id + '/confirmacion'}
            campos={[]} etiqueta="Confirmar recaudo" confirmacion={'¿Confirmas el recaudo de ' + formatoCOP(r.importe_cop) + ' del recibo ' + r.serie + ' · ' + r.referencia_fisica + '?'} />}
        </div>)}
        <Paginador pagina={paginaRecibos} ultima={ficha.recibos.last_page} cambiar={cambiarRecibos} /></>}
    </section>}
  </>;
}

export { Paginador };

export default function ConsultaComercial({ identidad }) {
  const { cerrar } = useSesion();
  return <main className="panel-pagina space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1>Consulta comercial</h1>
      <div className="flex flex-wrap items-center gap-2">
        <IndicadorConexion rol="finanzas" />
        <SelectorTema />
        <Link className="inline-flex min-h-11 items-center px-2 underline" to="/MiPerfil?panel=finanzas">Mi perfil</Link>
      </div>
    </div>
    <Ventas actorId={identidad.id} rol="finanzas" />
    <PagosGastos actorId={identidad.id} /><Conciliacion actorId={identidad.id} />
    <Suspense fallback={<p>Abriendo informe…</p>}><InformeVentas actorId={identidad.id} /></Suspense>
    <Button className="min-h-11" onClick={() => cerrar()}>Cerrar sesión</Button>
  </main>;
}
