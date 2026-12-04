import { useState } from 'react';
import { ArchiveRestore } from 'lucide-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { listarPaquetes, mensajePaquetes, restaurarPaquete } from './cliente-paquetes';

export default function PapeleraPaquetes({ actorId }) {
  const [pagina, cambiarPagina] = useState(1);
  const [filtros, cambiarFiltros] = useState({});
  const [elegido, elegir] = useState(null);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => {
    cambiarFiltros(nuevos);
    cambiarPagina(1);
  });
  const consulta = useQuery({
    queryKey: ['papelera-paquetes', actorId, pagina, filtros],
    queryFn: ({ signal }) => listarPaquetes(pagina, filtros, signal, true), gcTime: 0, retry: false,
  });
  const restaurar = useMutation({
    mutationFn: restaurarPaquete,
    onSuccess: () => {
      if (pagina > 1 && consulta.data?.data.length === 1) cambiarPagina(pagina - 1);
      else void consulta.refetch();
    },
  });
  const pendiente = consulta.error instanceof ErrorSesion && consulta.error.estado === 503;
  return <section className="space-y-4">
    <EncabezadoOperativo titulo="Papelera" icono={ArchiveRestore}
      descripcion="Consulta los paquetes retirados y restáuralos al catálogo como inactivos." />
    {pendiente && <p role="status">La papelera de paquetes aún no está habilitada en este entorno.</p>}
    {!pendiente && <form {...formulario} className="grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 text-sm">Buscar paquete<Input name="buscar" type="search" maxLength={120} className="min-h-11" /></label>
      <label className="grid gap-1 text-sm">Retirado desde<Input name="desde" type="date" className="min-h-11" /></label>
      <label className="grid gap-1 text-sm">Retirado hasta<Input name="hasta" type="date" className="min-h-11" aria-invalid={rangoInvalido} /></label>
      {modificado && <Button type="reset" variant="outline" className="min-h-11">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-error sm:col-span-2">Revisa el orden de las fechas.</p>}
    </form>}
    {consulta.isPending && <p role="status">Consultando paquetes retirados…</p>}
    {consulta.isError && !pendiente && <p role="alert">{mensajePaquetes(consulta.error)} <Button type="button" variant="outline" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {restaurar.isSuccess && <p role="status" className="text-exito">Paquete restaurado como inactivo.</p>}
    {restaurar.isError && <p role="alert" className="text-error">{mensajePaquetes(restaurar.error)}</p>}
    {consulta.data?.data.length === 0 && <p>No hay paquetes retirados para estos filtros.</p>}
    {consulta.data && <>
      <ul className="grid gap-3 lg:grid-cols-2">
        {consulta.data.data.map(paquete => <li key={paquete.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
          <div className="min-w-0 break-words">
            <h3 className="font-semibold">{paquete.nombre}</h3>
            <p className="text-sm text-muted-foreground">{paquete.referencia} · {fechaColombiana(paquete.retirado_en)}</p>
          </div>
          <Button type="button" variant="outline" className="min-h-11" disabled={restaurar.isPending} onClick={() => elegir(paquete)}>Restaurar paquete</Button>
        </li>)}
      </ul>
      <Paginador pagina={pagina} ultima={consulta.data.meta.last_page} total={consulta.data.meta.total}
        desde={consulta.data.meta.from} hasta={consulta.data.meta.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />
    </>}
    {elegido && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) elegir(null); }}
      titulo="Restaurar paquete" descripcion={elegido.nombre + ' volverá al catálogo como inactivo. Puedes activarlo cuando corresponda.'}
      accion="Confirmar restauración" confirmar={() => restaurar.mutate(elegido)} />}
  </section>;
}
