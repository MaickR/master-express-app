import { Mail } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import FichaComunicacion from './ficha-comunicacion';
import HistorialComunicaciones from './historial-comunicaciones';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Paginador } from '@/shared/components/paginador';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';

const estados = { pendiente: 'Pendiente de procesamiento', enviando: 'En procesamiento', enviada: 'Aceptado por el transporte', fallida: 'Fallido' };
const tonos = { pendiente: 'aviso', enviando: 'aviso', enviada: 'info', fallida: 'error' };
export default function GestionCorreos({ actorId }) {
  const estilo = 'h-auto min-h-11 flex-1 whitespace-normal text-center';
  return <section className="space-y-4">
    <EncabezadoOperativo titulo="Comunicaciones" icono={Mail}
      descripcion="Consulta los avisos institucionales y el estado de las comunicaciones de acceso." />
    <Tabs defaultValue="avisos">
      <TabsList aria-label="Tipos de comunicaciones" className="mb-2 flex h-auto flex-wrap gap-1 sm:w-fit">
        <TabsTrigger className={estilo} value="avisos">Avisos institucionales</TabsTrigger>
        <TabsTrigger className={estilo} value="acceso">Verificación y acceso</TabsTrigger>
      </TabsList>
      <TabsContent value="avisos"><AvisosInstitucionales actorId={actorId} /></TabsContent>
      <TabsContent value="acceso"><HistorialComunicaciones actorId={actorId} /></TabsContent>
    </Tabs>
  </section>;
}
function AvisosInstitucionales({ actorId }) {
  const [filtros, filtrar] = useState({});
  const [pagina, cambiar] = useState(1);
  const [confirmar, abrirConfirmacion] = useState(null);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => { filtrar(nuevos); cambiar(1); });
  const consulta = useQuery({ queryKey: ['comunicaciones', actorId, filtros, pagina], retry: false, gcTime: 0, enabled: !rangoInvalido, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/administracion/comunicaciones?' + new URLSearchParams({ ...filtros, page: pagina }), signal)).json() });
  const cache = useQueryClient();
  const reintento = useMutation({ retry: false, mutationFn: async id => {
    const signal = AbortSignal.timeout(20000);
    await solicitar('/sanctum/csrf-cookie', signal);
    await solicitar('/api/administracion/solicitudes-institucionales/' + id + '/notificacion', signal, {});
  }, onSuccess: () => cache.invalidateQueries({ queryKey: ['comunicaciones', actorId] }) });
  return <section className="space-y-4"><h3 className="font-heading text-xl font-semibold">Avisos de aprobación y rechazo</h3>
    <form className="grid items-end gap-3 rounded-lg border bg-card p-3 text-sm sm:grid-cols-3 [&_input]:min-h-11" aria-label="Filtrar avisos institucionales" {...formulario}>
      <label>Tipo de aviso<select className="block min-h-11 w-full rounded border bg-background" name="tipo"><option value="">Todos</option><option value="aprobada">Aprobación</option><option value="rechazada">Rechazo</option></select></label>
      <label>Estado<select name="estado" className="block min-h-11 w-full rounded border bg-background"><option value="">Todos</option>{Object.entries(estados).map(([k,v]) => <option value={k} key={k}>{v}</option>)}</select></label>
      <label>Referencia de solicitud<Input name="referencia" type="number" min="1" step="1" /></label>
      <label>Decisión desde<Input name="desde" type="date" /></label><label>Decisión hasta<Input name="hasta" type="date" /></label>
      {modificado && <Button type="reset" className="self-end" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p className="text-sm text-error" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {!rangoInvalido && consulta.isPending && <p role="status">Consultando comunicaciones…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar este período. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {reintento.isError && <p role="alert">No se pudo reintentar el aviso. Revisa el estado con el proveedor.</p>}
    {reintento.isSuccess && <p role="status" className="text-exito">Se solicitó el reintento del aviso.</p>}
    {!rangoInvalido && consulta.isSuccess && <>
      {!consulta.data.total && <p className="panel-estado">Sin comunicaciones para estos filtros.</p>}
      <div className="grid gap-3 lg:grid-cols-2">{consulta.data.data.map(fila => <FichaComunicacion key={fila.id}
        titulo={fila.estado === 'aprobada' ? 'Aprobación institucional' : 'Rechazo institucional'} referencia={fila.razon_social ?? 'Solicitud ' + fila.id}
        correo={fila.email} fecha={fila.decidida_en} estado={estados[fila.notificacion_estado] ?? 'Estado sin registrar'} tono={tonos[fila.notificacion_estado]}
        detalle={fila.notificacion_estado === 'enviada' ? 'El proveedor aceptó el mensaje. La entrega al buzón sigue sin verificar.' : fila.notificacion_detalle}
        acciones={fila.reintentable && <Button type="button" variant="outline" className="min-h-11"
          disabled={reintento.isPending} onClick={() => abrirConfirmacion(fila.id)}>Reintentar aviso</Button>} />)}</div>
      <Paginador pagina={pagina} ultima={consulta.data.last_page} total={consulta.data.total} desde={consulta.data.from} hasta={consulta.data.to} cambiar={cambiar} />
    </>}
    {confirmar !== null && <ConfirmacionAccion abierta cambiar={valor => { if (!valor) abrirConfirmacion(null); }}
      titulo="Reintentar aviso" descripcion="Se volverá a solicitar el envío del aviso de la decisión registrada."
      accion="Reintentar aviso" confirmar={() => reintento.mutate(confirmar)} />}
  </section>;
}
