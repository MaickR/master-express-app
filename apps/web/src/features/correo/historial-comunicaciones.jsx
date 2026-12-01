import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Paginador } from '@/features/ventas/consulta-comercial';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';

const estados = { encolado: 'Encolado', aceptado: 'Aceptado por el transporte', fallido: 'Fallido', procesado_local: 'Procesado en el entorno local', completada: 'Completada' };
const tipos = { 'otp_registro-institucion': 'Código institucional', 'otp_registro-graduando': 'Código de graduando', 'otp_cambio-correo': 'Cambio de correo', activacion: 'Activación institucional', recuperacion: 'Recuperación de acceso' };

export default function HistorialComunicaciones({ actorId }) {
  const [pagina, cambiar] = useState(1);
  const [filtros, filtrar] = useState({});
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => { filtrar(nuevos); cambiar(1); });
  const consulta = useQuery({
    queryKey: ['comunicaciones', actorId, 'historial', pagina, filtros], gcTime: 0, retry: false, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/administracion/comunicaciones/historial?' + new URLSearchParams({ ...filtros, page: pagina }), signal)).json(),
  });
  return <section className="space-y-3"><h3 className="font-heading text-lg font-semibold">Verificación, activación y recuperación</h3>
    <form aria-label="Filtrar historial de comunicaciones" className="grid gap-2 sm:grid-cols-2" {...formulario}>
      <label>Tipo<select name="tipo" className="block min-h-11 w-full rounded border bg-background"><option value="">Todos</option>{Object.entries(tipos).map(([clave,nombre]) => <option key={clave} value={clave}>{nombre}</option>)}</select></label>
      <label>Estado<select name="estado" className="block min-h-11 w-full rounded border bg-background"><option value="">Todos</option>{Object.entries(estados).map(([clave,nombre]) => <option key={clave} value={clave}>{nombre}</option>)}</select></label>
      <label>Desde<Input name="desde" type="date" /></label><label>Hasta<Input name="hasta" type="date" /></label>
      {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isSuccess && consulta.data.disponible === false && <p>Esta consulta todavía no está habilitada en el entorno.</p>}
    {consulta.isPending && <p>Consultando historial…</p>}
    {consulta.isError && <p role="status">No se pudo consultar el historial.{' '}
      <button type="button" className="min-h-11 underline" onClick={() => consulta.refetch()}>Reintentar historial</button>
    </p>}
    {consulta.isSuccess && consulta.data.disponible !== false && <>{!consulta.data.total && <p>Sin eventos registrados.</p>}
      {consulta.data.data.map(fila => <article key={fila.id} className="space-y-1 break-words rounded-lg border p-3">
        <h4 className="font-semibold">{tipos[fila.tipo] ?? 'Verificación'}</h4>
        <p>{estados[fila.estado]} · {fechaColombiana(fila.created_at)}</p>
        {fila.estado === 'aceptado' && <p className="text-sm text-muted-foreground">Entrega en buzón sin verificar en el sistema.</p>}
      </article>)}
      <Paginador pagina={pagina} ultima={consulta.data.last_page} cambiar={cambiar} /></>}
  </section>;
}
