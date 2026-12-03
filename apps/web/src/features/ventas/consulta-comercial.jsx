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
import { listarPaquetes } from './cliente-paquetes';
import { Link, useLocation } from 'react-router-dom';

const InformeVentas = lazy(() => import('@/features/reportes/Reportes').then(modulo => ({ default: modulo.InformeVentas })));

const RUTA = '/api/comercial/ventas';
const camposAbono = [['serie', 'Serie o talonera'], ['referencia_fisica', 'Número del recibo físico'], ['medio', 'Medio de pago'], ['importe_cop', 'Importe COP']];

export function Operacion({ actorId, ruta, campos, etiqueta, confirmacion, children, alCompletar, borrador }) {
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
    if (envio.isPending) return;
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
    {borrador && <Button type="button" variant="outline" disabled={envio.isPending} onClick={async evento => {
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
    <Button type="submit" disabled={envio.isPending}>{envio.isPending ? 'Procesando…' : etiqueta}</Button>
    {mensaje && <p role={envio.isError ? 'alert' : 'status'}>{mensaje}</p>}
    {solicitud && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) revisar(null); }} titulo={etiqueta}
      descripcion={confirmacion} confirmar={() => registrar(solicitud.contenido, solicitud.formulario)} />}
  </form>;
}

function NuevaVenta({ actorId }) {
  const [paginaInscripciones, cambiarInscripciones] = useState(1);
  const [paginaPaquetes, cambiarPaquetes] = useState(1);
  const [paquete, elegirPaquete] = useState('');
  const inscripciones = useQuery({ queryKey: ['comercial', actorId, 'inscripciones', paginaInscripciones],
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/inscripciones?page=' + paginaInscripciones, signal)).json(),
    retry: false, gcTime: 0 });
  const paquetes = useQuery({ queryKey: ['comercial', actorId, 'catalogo', paginaPaquetes],
    queryFn: ({ signal }) => listarPaquetes(paginaPaquetes, { estado: 'activo' }, signal),
    retry: false, gcTime: 0 });
  if (inscripciones.isPending || paquetes.isPending) return <p>Consultando inscripciones y paquetes…</p>;
  if (inscripciones.isError || paquetes.isError) return <Button variant="outline" onClick={() => {
    if (inscripciones.isError) inscripciones.refetch();
    if (paquetes.isError) paquetes.refetch();
  }}>Reintentar consulta de inscripciones y paquetes</Button>;
  if (!inscripciones.data.total || !paquetes.data.meta.total) return <p>Para registrar una venta necesitas una inscripción asignada y un paquete activo.</p>;
  const revision = paquetes.data.data.find(fila => fila.id === paquete)?.revision ?? '';
  return <div className="space-y-2">
    <Operacion key={paginaInscripciones + ':' + paginaPaquetes} actorId={actorId} ruta={RUTA} campos={[]} etiqueta="Registrar venta" borrador={{ tipo: 'venta' }} alCompletar={() => elegirPaquete('')}>
      <label className="min-w-0">Inscripción asignada
        <select required name="registro_id" className="block min-h-11 w-full rounded border bg-background p-2">
          <option value="">Selecciona la inscripción</option>
          {inscripciones.data.data.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {fila.ceremonia}</option>)}
        </select>
      </label>
      <label className="min-w-0">Paquete
        <select required name="paquete_id" value={paquete} onChange={evento => elegirPaquete(evento.target.value)} className="block min-h-11 w-full rounded border bg-background p-2">
          <option value="">Selecciona el paquete</option>
          {paquetes.data.data.map(fila => <option key={fila.id} value={fila.id}>{fila.nombre} · {formatoCOP(String(fila.precio))}</option>)}
        </select>
      </label>
      <input type="hidden" name="revision_paquete" value={revision} />
    </Operacion>
    <div aria-label="Páginas de inscripciones"><Paginador pagina={paginaInscripciones} ultima={inscripciones.data.last_page} cambiar={cambiarInscripciones} /></div>
    <div aria-label="Páginas de paquetes"><Paginador pagina={paginaPaquetes} ultima={paquetes.data.meta.last_page} cambiar={n => { elegirPaquete(''); cambiarPaquetes(n); }} /></div>
  </div>;
}

export function Ventas({ actorId, rol, periodo = {}, atencion = '', alFiltrarAtencion, tituloRef }) {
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
    <h2 ref={tituloRef} tabIndex={-1} className="font-heading text-xl font-semibold">Ventas y recibos</h2>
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
        <p className="break-all">Venta {ficha.id} · Inscripción {ficha.registro_id}</p>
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

export function Paginador({ pagina, ultima, hayMas = pagina < ultima, cambiar }) {
  if (pagina <= 1 && !hayMas) return null;
  return <nav aria-label="Paginación de resultados" className="flex flex-wrap items-center gap-2">
    <Button type="button" className="min-h-11" variant="outline" disabled={pagina <= 1} onClick={() => cambiar(pagina - 1)}>Anterior</Button>
    <span aria-current="page">Página {pagina}{ultima !== undefined ? ' de ' + ultima : ''}</span>
    <Button type="button" className="min-h-11" variant="outline" disabled={!hayMas} onClick={() => cambiar(pagina + 1)}>Siguiente</Button>
  </nav>;
}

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
