import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { buttonVariants } from '@/shared/ui/button';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { listarInscripciones, mensajeGraduandos, type PerfilGraduando } from './cliente-graduandos';

const boton = buttonVariants({ variant: 'outline', className: 'min-h-11 h-auto whitespace-normal shadow-none' });

/** Lo que ve un graduando vinculado: sus datos y sus ceremonias. Sin buscador, filtros ni edición. */
export default function MiGraduacion({ actorId, perfil }: { actorId: number; perfil: PerfilGraduando }) {
  const [pagina, cambiarPagina] = useState(1);
  const inscripciones = useQuery({
    queryKey: ['portal-graduando', actorId, 'inscripciones', perfil.id, pagina],
    queryFn: ({ signal }) => listarInscripciones(perfil.id, pagina, signal), placeholderData: keepPreviousData,
  });
  const filas = inscripciones.data?.data;
  const hayMas = !!inscripciones.data?.links.next;
  const datos = [
    ['Nombre', perfil.nombre_completo],
    ['Documento', perfil.tipo_documento && perfil.numero_documento ? perfil.tipo_documento + ' ' + perfil.numero_documento : 'Sin registrar'],
    ['Correo', perfil.correo || 'Sin registrar'],
    ['Teléfono', perfil.telefono || 'Sin registrar'],
  ];
  return (
    <div className="space-y-6 [overflow-wrap:anywhere]">
      <section aria-labelledby={'ceremonias-' + perfil.id} className="space-y-3">
        <h2 id={'ceremonias-' + perfil.id} className="font-heading text-lg font-semibold">Tus ceremonias</h2>
        {inscripciones.isPending && <p role="status">Buscando tus ceremonias…</p>}
        {inscripciones.isError && (
          <div role="alert" className="space-y-3">
            <p>{mensajeGraduandos(inscripciones.error)}</p>
            <button type="button" className={boton} onClick={() => void inscripciones.refetch()}>Volver a intentar</button>
          </div>
        )}
        {filas?.length === 0 && <p>Todavía no estás en ninguna ceremonia. MasterExpress hace la inscripción y aquí la verás.</p>}
        <ul className="space-y-3">
          {filas?.map(fila => (
            <li key={fila.id} className="space-y-1 rounded-xl border bg-card p-4">
              <p className="flex flex-wrap items-start justify-between gap-2">
                <span className="font-semibold">{fila.ceremonia.nombre}</span>
                {fila.ceremonia.cancelada && <EstadoOperativo tono="aviso">Cancelada</EstadoOperativo>}
              </p>
              <p className="flex items-center gap-2"><CalendarDays aria-hidden="true" className="size-4 shrink-0" />{fechaColombiana(fila.ceremonia.fecha)}</p>
              <p className="text-sm text-muted-foreground">{[fila.ceremonia.institucion, fila.ceremonia.sede].filter(Boolean).join(' · ')}</p>
              <p className="text-sm text-muted-foreground">{fila.programa_academico || 'Sin programa académico'}</p>
            </li>
          ))}
        </ul>
        {(pagina > 1 || hayMas) && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={boton} disabled={pagina === 1 || inscripciones.isFetching} onClick={() => cambiarPagina(pagina - 1)}>Anteriores</button>
            <button type="button" className={boton} disabled={!hayMas || inscripciones.isFetching} onClick={() => cambiarPagina(pagina + 1)}>Siguientes</button>
          </div>
        )}
      </section>
      <section aria-labelledby={'datos-' + perfil.id} className="space-y-3 rounded-xl border bg-card p-4">
        <h2 id={'datos-' + perfil.id} className="font-heading text-lg font-semibold">Tus datos de graduación</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {datos.map(([nombre, valor]) => <div key={nombre}><dt className="text-muted-foreground">{nombre}</dt><dd className="font-medium">{valor}</dd></div>)}
        </dl>
        <p className="text-sm text-muted-foreground">Si algo está mal, avísale a MasterExpress para que lo corrija.</p>
      </section>
    </div>
  );
}
