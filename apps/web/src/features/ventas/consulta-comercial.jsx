import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Button } from '@/shared/ui/button';
import { useSesion } from '@/features/acceso/contexto-sesion';

export function Ventas({ actorId }) {
  const [pagina, cambiar] = useState(1);
  const [venta, seleccionar] = useState(null);
  const [paginaRecibos, cambiarRecibos] = useState(1);
  const lista = useQuery({ queryKey: ['comercial', actorId, 'ventas', pagina],
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/ventas?page=' + pagina, signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const detalle = useQuery({ queryKey: ['comercial', actorId, 'venta', venta, paginaRecibos], enabled: !!venta,
    queryFn: async ({ signal }) => (await solicitar('/api/comercial/ventas/' + venta + '?page=' + paginaRecibos, signal)).json(),
    retry: false, gcTime: 0, refetchInterval: 20000 });
  const ficha = detalle.isSuccess && detalle.data;
  return <section className="space-y-3">
    <h2 className="font-heading text-xl font-semibold">Ventas y recibos</h2>
    {lista.isPending && <p role="status">Consultando ventas…</p>}
    {lista.isError && <p role="status">La consulta comercial no está disponible. <Button variant="outline" onClick={() => lista.refetch()}>Reintentar</Button></p>}
    {lista.isSuccess && <>{!lista.data.total && <p>Sin ventas registradas.</p>}
      {lista.data.data.map(fila => <button key={fila.id} className="panel-acceso w-full flex-wrap text-left" onClick={() => { seleccionar(fila.id); cambiarRecibos(1); }}>
        {fila.nombre_paquete} · {formatoCOP(fila.precio_cop)} · Saldo {formatoCOP(fila.saldo_cop)}
      </button>)}
      <Paginador pagina={pagina} ultima={lista.data.last_page} cambiar={n => { cambiar(n); seleccionar(null); }} /></>}
    {venta && <section aria-label="Detalle de venta" className="rounded-xl border p-4 space-y-2">
      <Button variant="outline" onClick={() => seleccionar(null)}>Cerrar detalle</Button>
      {detalle.isPending && <p>Consultando recibos…</p>}
      {detalle.isError && <Button onClick={() => detalle.refetch()}>Reintentar detalle</Button>}
      {ficha && <><h3>{ficha.nombre_paquete} · {formatoCOP(ficha.precio_cop)}</h3>
        <p className="break-all">Venta {ficha.id} · Inscripción {ficha.registro_id}</p>
        {ficha.componentes.map((c,i) => <p key={i}>{c.nombre} × {c.cantidad}</p>)}
        {!ficha.recibos.total && <p>Sin abonos registrados.</p>}
        {ficha.recibos.data.map(r => <p className="break-words" key={r.id}>{r.serie} · {r.referencia_fisica} · {formatoCOP(r.importe_cop)} · {r.medio} · {r.confirmado_en ? 'Confirmado' : 'Por verificar'}</p>)}
        <Paginador pagina={paginaRecibos} ultima={ficha.recibos.last_page} cambiar={cambiarRecibos} /></>}
    </section>}
  </section>;
}

export function Paginador({ pagina, ultima, cambiar }) {
  if (ultima <= 1) return null;
  return <div className="flex flex-wrap items-center gap-2">
    <Button variant="outline" disabled={pagina <= 1} onClick={() => cambiar(pagina - 1)}>Anterior</Button>
    <span>Página {pagina} de {ultima}</span>
    <Button variant="outline" disabled={pagina >= ultima} onClick={() => cambiar(pagina + 1)}>Siguiente</Button>
  </div>;
}

export default function ConsultaComercial({ identidad }) {
  const sesion = useSesion();
  return <main className="panel-pagina space-y-4"><h1>Consulta comercial</h1>
    <Ventas actorId={identidad.id} /><Button onClick={() => sesion.cerrar()}>Cerrar sesión</Button></main>;
}
