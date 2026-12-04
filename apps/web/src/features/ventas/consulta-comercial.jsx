import { Paginador } from '@/shared/components/paginador';
import { lazy, Suspense, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { CampoImporte } from '@/shared/components/campo-importe';
import IndicadorConexion from '@/shared/components/indicador-conexion';
import SelectorTema from '@/shared/components/selector-tema';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { paneles } from '@/features/acceso/destinos';
import PagosGastos from '@/features/finanzas/pagos-gastos';
import Conciliacion from '@/features/finanzas/conciliacion';
import BorradoresComerciales from './borradores-comerciales';
import { guardarBorrador } from '@/shared/pwa/deposito-indexeddb';
import { consultarPaqueteActivo, listarPaquetes } from './cliente-paquetes';
import { leerComercial, rutaVendedor, useConsultaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { Link, useLocation, useNavigate } from 'react-router-dom';

const InformeVentas = lazy(() => import('@/features/reportes/Reportes').then(modulo => ({ default: modulo.InformeVentas })));

const RUTA = '/api/comercial/ventas';
const camposAbono = [['serie', 'Serie o talonera'], ['referencia_fisica', 'Número del recibo físico'], ['medio', 'Medio de pago'], ['importe_cop', 'Importe COP']];

export function Operacion({ actorId, ruta, campos, etiqueta, confirmacion, children, alCompletar, borrador, bloqueada = false }) {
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
      await solicitar(ruta, signal, datos, campos.map(([clave]) => clave));
    },
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
      void cache.invalidateQueries({ queryKey: ['conciliacion', actorId] });
      void cache.invalidateQueries({ queryKey: ['informe-autoritativo', actorId] });
      identificar(null);
      informar('Operación registrada.');
      alCompletar?.();
    },
    onError: error => informar(error.estado === 409 ? 'La referencia ya existe o el registro cambió. Revisa los datos vigentes.' :
      error.estado === 404 ? 'La referencia no está disponible en tu ámbito.' :
      error.estado === 422 ? 'Revisa las referencias y el importe.' : 'No se confirmó la operación. Revisa la conexión y vuelve a intentar.'),
  });
  function enviar(evento) {
    evento.preventDefault();
    if (envio.isPending || bloqueada) return;
    const contenido = Object.fromEntries(new FormData(evento.currentTarget));
    if (confirmacion) { revisar({ contenido, formulario: evento.currentTarget }); return; }
    registrar(contenido, evento.currentTarget);
  }
  function registrar(contenido, formulario) {
    const huella = JSON.stringify(contenido);
    const id = operacion?.huella === huella ? operacion.id : crypto.randomUUID();
    identificar({ huella, id });
    informar('');
    envio.mutate({ ...contenido, operation_id: id }, { onSuccess: () => formulario.reset() });
  }
  return <form onSubmit={enviar} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-2">
    {children}
    {campos.map(([clave, titulo, propiedades]) => <label className="min-w-0" key={clave}>{titulo}
      {clave === 'importe_cop'
        ? <CampoImporte name={clave} required maxLength={18} pattern="[1-9][0-9]*" cambiar={(valor, campo) => { campo.value = valor; }} {...propiedades} />
        : <Input name={clave} required maxLength={{ serie: 40, referencia_fisica: 64, medio: 50 }[clave] ?? 18} {...propiedades} />}
    </label>)}
    {borrador && <Button type="button" variant="outline" disabled={envio.isPending || bloqueada} onClick={async evento => {
      const formulario = evento.currentTarget.form;
      if (!formulario.reportValidity()) return;
      try {
        await guardarBorrador(actorId, { ...borrador, operationId: crypto.randomUUID(), estado: 'borrador',
          contenido: Object.fromEntries(new FormData(formulario)) });
        window.dispatchEvent(new Event('borrador-comercial'));
        formulario.reset();
        alCompletar?.();
        informar('Borrador guardado en este dispositivo.');
      } catch { informar('No se pudo guardar el borrador.'); }
    }}>Guardar borrador</Button>}
    <Button type="submit" disabled={envio.isPending || bloqueada}>{envio.isPending ? 'Procesando…' : etiqueta}</Button>
    {mensaje && <p role={envio.isError ? 'alert' : 'status'}>{mensaje}</p>}
    {solicitud && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) revisar(null); }} titulo={etiqueta}
      descripcion={confirmacion} confirmar={() => registrar(solicitud.contenido, solicitud.formulario)} />}
  </form>;
}

function NuevaVenta({ actorId }) {
  const [paginaInscripciones, cambiarInscripciones] = useState(1);
  const [paginaPaquetes, cambiarPaquetes] = useState(1);
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const parametros = new URLSearchParams(ubicacion.search);
  const registroId = parametros.get('registro_id') ?? '';
  const paqueteId = parametros.get('paquete_id') ?? '';
  const seleccion = { registro_id: registroId, paquete_id: paqueteId };
  const inscripciones = useConsultaVendedor(actorId, ['inscripciones', paginaInscripciones],
    signal => leerComercial('inscripciones', signal, { page: paginaInscripciones }));
  const paquetes = useConsultaVendedor(actorId, ['catalogo', paginaPaquetes],
    signal => listarPaquetes(paginaPaquetes, { estado: 'activo' }, signal));
  const registro = useInscripcionAsignada(actorId, registroId);
  const paqueteValido = /^[1-9]\d{0,19}$/.test(paqueteId);
  const paquete = useConsultaVendedor(actorId, ['paquete-activo', paqueteId],
    signal => consultarPaqueteActivo(paqueteId, signal), paqueteValido);
  const cambiarSeleccion = cambios => navegar(rutaVendedor('ventas', { ...seleccion, ...cambios }),
    { replace: true, state: ubicacion.state });

  if (!inscripciones.disponible) return <p role="status">El formulario de venta requiere conexión con el servicio. Tus borradores están en Operaciones pendientes.</p>;
  if (inscripciones.isPending || paquetes.isPending) return <p>Consultando inscripciones y paquetes…</p>;
  if (inscripciones.estado === 503 || paquetes.estado === 503) return <p role="status">El registro de ventas todavía no está habilitado.</p>;
  if (inscripciones.isError || paquetes.isError) return <Button variant="outline" onClick={() => {
    if (inscripciones.isError) void inscripciones.refetch();
    if (paquetes.isError) void paquetes.refetch();
  }}>Reintentar consulta de inscripciones y paquetes</Button>;
  const consultandoSeleccion = (registroId && /^[1-9]\d{0,19}$/.test(registroId) && registro.isPending)
    || (paqueteValido && paquete.isPending);
  const seleccionNoDisponible = !consultandoSeleccion && ((registroId && !registro.datos) || (paqueteId && !paquete.datos));
  if (!inscripciones.datos.total || !paquetes.datos.meta.total) return <p>Para registrar una venta necesitas una inscripción asignada y un paquete activo.</p>;
  const filasInscripciones = inscripciones.datos.data;
  const filasPaquetes = paquetes.datos.data;
  return <div className="space-y-2">
    {consultandoSeleccion && <p role="status">Comprobando la inscripción y el paquete seleccionados…</p>}
    {seleccionNoDisponible && <div className="space-y-2 rounded-xl border p-3">
      <p role="status">La inscripción o el paquete seleccionado ya no está disponible para esta venta.</p>
      <Button variant="outline" onClick={() => cambiarSeleccion({
        registro_id: registro.datos?.id, paquete_id: paquete.datos?.id,
      })}>Quitar selección no disponible</Button>
    </div>}
    {registro.datos && <p className="break-words rounded-xl border bg-card p-3 text-sm">
      <strong>Inscripción seleccionada</strong> · {registro.datos.nombre} · {registro.datos.institucion} · {registro.datos.ceremonia} · {fechaColombiana(registro.datos.fecha)}
    </p>}
    <Button variant="outline" className="min-h-11" asChild>
      <Link to={rutaVendedor('catalogo', seleccion)} state={{ origen: { seccion: 'ventas',
        url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}>Consultar catálogo de paquetes</Link>
    </Button>
    <Operacion actorId={actorId} ruta={RUTA} campos={[]} etiqueta="Registrar venta" borrador={{ tipo: 'venta' }}
      bloqueada={Boolean(consultandoSeleccion || seleccionNoDisponible)}
      alCompletar={() => cambiarSeleccion({ registro_id: '', paquete_id: '' })}>
      <label className="min-w-0">Inscripción asignada
        <select required name="registro_id" value={registroId} onChange={evento => cambiarSeleccion({ registro_id: evento.target.value })}
          className="block min-h-11 w-full rounded border border-input bg-background p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="">Selecciona la inscripción</option>
          {registroId && !registro.datos && !filasInscripciones.some(fila => String(fila.id) === registroId) &&
            <option value={registroId}>{consultandoSeleccion ? 'Comprobando inscripción…' : 'Inscripción no disponible'}</option>}
          {registro.datos && !filasInscripciones.some(fila => fila.id === registro.datos.id) &&
            <option value={registro.datos.id}>{registro.datos.nombre} · {registro.datos.ceremonia}</option>}
          {filasInscripciones.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {fila.ceremonia}</option>)}
        </select>
      </label>
      <label className="min-w-0">Paquete
        <select required name="paquete_id" value={paqueteId} onChange={evento => cambiarSeleccion({ paquete_id: evento.target.value })}
          className="block min-h-11 w-full rounded border border-input bg-background p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <option value="">Selecciona el paquete</option>
          {paqueteId && !paquete.datos && !filasPaquetes.some(fila => fila.id === paqueteId) &&
            <option value={paqueteId}>{consultandoSeleccion ? 'Comprobando paquete…' : 'Paquete no disponible'}</option>}
          {paquete.datos && !filasPaquetes.some(fila => fila.id === paquete.datos.id) &&
            <option value={paquete.datos.id}>{paquete.datos.nombre} · {formatoCOP(String(paquete.datos.precio))}</option>}
          {filasPaquetes.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {formatoCOP(String(fila.precio))}</option>)}
        </select>
      </label>
      <input type="hidden" name="revision_paquete" value={paquete.datos?.revision ?? ''} />
    </Operacion>
    <Paginador pagina={paginaInscripciones} ultima={inscripciones.datos.last_page} cambiar={cambiarInscripciones} etiqueta="Páginas de inscripciones" />
    <Paginador pagina={paginaPaquetes} ultima={paquetes.datos.meta.last_page} cambiar={cambiarPaquetes} etiqueta="Páginas de paquetes" />
  </div>;
}

export function Ventas({ actorId, rol, periodo = {}, atencion = '', alFiltrarAtencion, tituloRef, encabezadoExterno = false }) {
  const [pagina, cambiar] = useState(1);
  const [venta, seleccionar] = useState(null);
  const [paginaRecibos, cambiarRecibos] = useState(1);
  const lista = useQuery({ queryKey: ['comercial', actorId, 'ventas', pagina, periodo, atencion],
    queryFn: async ({ signal }) => (await solicitar(RUTA + '?' + new URLSearchParams({
      ...periodo, ...(atencion && { atencion }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const detalle = useQuery({ queryKey: ['comercial', actorId, 'venta', venta, paginaRecibos, atencion], enabled: !!venta,
    queryFn: async ({ signal }) => (await solicitar(RUTA + '/' + venta + '?' + new URLSearchParams({
      page: paginaRecibos, ...(atencion === 'abonos-por-confirmar' && { atencion }),
    }), signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const ficha = detalle.isSuccess && detalle.data;
  return <section className="space-y-3">
    {!encabezadoExterno && <h2 ref={tituloRef} tabIndex={-1} data-titulo-operativo className="font-heading text-xl font-semibold">Ventas y recibos</h2>}
    {rol === 'vendedor' && <NuevaVenta actorId={actorId} />}
    {alFiltrarAtencion && <label className="grid max-w-sm gap-1 text-sm">Filtrar ventas
      <select className="min-h-11 rounded-md border border-input bg-background px-2" value={atencion} onChange={evento => {
        alFiltrarAtencion(evento.target.value); cambiar(1); seleccionar(null);
      }}>
        <option value="">Todas las ventas</option>
        <option value="saldo-pendiente">Ventas con saldo pendiente</option>
        <option value="abonos-por-confirmar">Ventas con abonos por confirmar</option>
      </select>
    </label>}
    {lista.isPending && <p role="status">Consultando ventas…</p>}
    {lista.isError && <p role="status">La consulta comercial no está disponible. <Button variant="outline" onClick={() => lista.refetch()}>Reintentar</Button></p>}
    {lista.isSuccess && <>{!lista.data.total && <p>{atencion ? 'Sin ventas para este filtro.' : 'Sin ventas registradas.'}</p>}
      {lista.data.data.map(fila => <button key={fila.id} className="panel-acceso w-full flex-wrap text-left" onClick={() => { seleccionar(fila.id); cambiarRecibos(1); }}>
        {fila.nombre_paquete} · {formatoCOP(fila.precio_cop)} · Saldo {formatoCOP(fila.saldo_cop)} · {fechaColombiana(fila.created_at)}
      </button>)}
      <Paginador pagina={pagina} ultima={lista.data.last_page} cambiar={n => { cambiar(n); seleccionar(null); }} /></>}
    {venta && <section aria-label="Detalle de venta" className="rounded-xl border p-4 space-y-2">
      <Button variant="outline" onClick={() => seleccionar(null)}>Cerrar detalle</Button>
      {detalle.isPending && <p>Consultando recibos…</p>}
      {detalle.isError && <Button onClick={() => detalle.refetch()}>Reintentar detalle</Button>}
      {ficha && <><h3>{ficha.nombre_paquete} · {formatoCOP(ficha.precio_cop)}</h3>
        <p>{fechaColombiana(ficha.created_at)}</p>
        {ficha.componentes.map((c,i) => <p key={i}>{c.nombre} × {c.cantidad}</p>)}
        {!ficha.recibos.total && <p>{atencion === 'abonos-por-confirmar' ? 'Sin abonos por confirmar.' : 'Sin abonos registrados.'}</p>}
        {rol === 'vendedor' && <Operacion key={venta} actorId={actorId} ruta={RUTA + '/' + venta + '/abonos'} campos={camposAbono} etiqueta="Registrar abono" borrador={{ tipo: 'abono', ventaId: venta }} />}
        {ficha.recibos.data.map(r => <div key={r.id} className="space-y-2 border-b pb-2">
          <p className="break-words">{r.serie} · {r.referencia_fisica} · {formatoCOP(r.importe_cop)} · {r.medio} · {r.confirmado_en ? 'Confirmado' : 'Por verificar'}</p>
          {rol === 'finanzas' && !r.confirmado_en && <Operacion actorId={actorId} ruta={RUTA + '/' + venta + '/abonos/' + r.id + '/confirmacion'}
            campos={[]} etiqueta="Confirmar recaudo" confirmacion={'¿Confirmas el recaudo de ' + formatoCOP(r.importe_cop) + '?'} />}
        </div>)}
        <Paginador pagina={paginaRecibos} ultima={ficha.recibos.last_page} cambiar={cambiarRecibos} /></>}
    </section>}
  </section>;
}

export { Paginador };

export default function ConsultaComercial({ identidad }) {
  const { cerrar } = useSesion();
  const { pathname } = useLocation();
  const rol = pathname === paneles.finanzas.ruta ? 'finanzas' : 'vendedor';
  return <main className="panel-pagina space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1>Consulta comercial</h1>
      <div className="flex flex-wrap items-center gap-2">
        <IndicadorConexion rol={rol} />
        <SelectorTema />
        <Link className="inline-flex min-h-11 items-center px-2 underline" to={'/MiPerfil?panel=' + rol}>Mi perfil</Link>
      </div>
    </div>
    <Ventas actorId={identidad.id} rol={rol} />
    {rol === 'vendedor' && <BorradoresComerciales actorId={identidad.id} />}
    {rol === 'finanzas' && <><PagosGastos actorId={identidad.id} /><Conciliacion actorId={identidad.id} /></>}
    {rol === 'finanzas' && <Suspense fallback={<p>Abriendo informe…</p>}><InformeVentas actorId={identidad.id} /></Suspense>}
    <Button onClick={() => cerrar()}>Cerrar sesión</Button>
  </main>;
}
