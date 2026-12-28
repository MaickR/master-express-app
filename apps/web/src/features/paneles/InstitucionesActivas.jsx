import { useState } from 'react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { useQuery } from '@tanstack/react-query';
import { Building2, Eye } from 'lucide-react';
import { z } from 'zod';
import { ErrorSesion, mensajeSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';

const listaInstitucional = z.object({
  data: z.array(z.object({ id: z.number(), nombre: z.string(), tipo: z.string(), total_sedes: z.number() })),
  current_page: z.number(),
  last_page: z.number(),
  total: z.number(),
  from: z.number().nullable(),
  to: z.number().nullable(),
});
const fichaInstitucional = z.object({ data: z.object({
  nombre: z.string(),
  sedes: z.array(z.string()),
  eventos_activos: z.number(),
  graduandos_inscritos: z.number(),
  representantes: z.array(z.object({
    id: z.number(), nombre: z.string(), correo: z.string(), sede: z.string().nullable(),
    estado_acceso: z.enum(['pendiente_activacion', 'habilitado', 'sin_acceso']),
  })),
}) });
const estados = {
  pendiente_activacion: ['Activación pendiente', 'aviso'],
  habilitado: ['Acceso habilitado', 'exito'],
  sin_acceso: ['Acceso sin habilitar', 'neutro'],
};

async function consultar(ruta, signal, contrato) {
  const respuesta = await solicitar(ruta, signal);
  const datos = contrato.safeParse(await respuesta.json());
  if (!datos.success) throw new ErrorSesion(0);
  return datos.data;
}

function EstadoConsulta({ consulta, cargando }) {
  if (consulta.isPending) return <p role="status" className="text-sm text-muted-foreground">{cargando}</p>;
  if (!consulta.isError) return null;
  return <div className="space-y-2">
    <p role="alert" className="text-sm text-error">{mensajeSesion(consulta.error)}</p>
    <Button type="button" variant="outline" onClick={() => consulta.refetch()}>Volver a intentar</Button>
  </div>;
}

function FichaInstitucion({ institucion, actorId, navegar }) {
  const [abierto, abrir] = useState(false);
  const consulta = useQuery({
    queryKey: ['instituciones-aprobadas', actorId, 'detalle', institucion.id],
    queryFn: ({ signal }) => consultar('/api/administracion/instituciones/' + institucion.id, signal, fichaInstitucional),
    enabled: abierto, gcTime: 0, retry: false,
  });
  const datos = consulta.data?.data;
  const filtro = { institucion_id: String(institucion.id) };

  return <Dialog open={abierto} onOpenChange={abrir}>
    <TooltipProvider><Tooltip>
      <TooltipTrigger asChild><DialogTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-11 shrink-0" aria-label={'Consultar ' + institucion.nombre}>
          <Eye aria-hidden="true" />
        </Button>
      </DialogTrigger></TooltipTrigger>
      <TooltipContent>Consultar institución</TooltipContent>
    </Tooltip></TooltipProvider>
    <DialogContent className="max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere]">
      <DialogHeader>
        <DialogTitle>{institucion.nombre}</DialogTitle>
        <DialogDescription>Sedes, representantes y programación de la institución aprobada.</DialogDescription>
      </DialogHeader>
      <EstadoConsulta consulta={consulta} cargando="Cargando información de la institución…" />
      {datos && <>
        <dl className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card p-3 text-sm">
          <div><dt className="text-muted-foreground">Eventos activos</dt><dd className="font-semibold">{datos.eventos_activos}</dd></div>
          <div><dt className="text-muted-foreground">Graduandos inscritos</dt><dd className="font-semibold">{datos.graduandos_inscritos}</dd></div>
          <div className="col-span-2"><dt className="text-muted-foreground">Sedes</dt>
            <dd>{datos.sedes.length ? <ul className="list-inside list-disc">{datos.sedes.map((sede, indice) => <li key={indice}>{sede}</li>)}</ul> : 'Sin sedes registradas'}</dd>
          </div>
        </dl>
        <section className="space-y-2">
          <h3 className="font-semibold">Representantes registrados</h3>
          <ul className="space-y-2">{datos.representantes.map(fila =>
            <li key={fila.id} className="flex items-start justify-between gap-2 rounded-lg border border-border p-3 text-sm">
              <div><p className="font-semibold">{fila.nombre}</p><p>{fila.correo}</p>
                <p className="text-muted-foreground">{fila.sede ?? 'Ámbito institucional'}</p></div>
              <EstadoOperativo tono={estados[fila.estado_acceso][1]}>{estados[fila.estado_acceso][0]}</EstadoOperativo>
            </li>)}</ul>
        </section>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => navegar('eventos', filtro)}>Consultar programación</Button>
          <Button type="button" variant="outline" onClick={() => navegar('registros', filtro, null, { institucion_id: datos.nombre })}>Consultar graduandos</Button>
        </div>
      </>}
    </DialogContent>
  </Dialog>;
}

export default function InstitucionesActivas({ actorId, navegar }) {
  const [pagina, cambiarPagina] = useState(1);
  const [buscar, cambiarBusqueda] = useState('');
  const { formulario } = useFiltrosAutomaticos(({ buscar = '' }) => {
    cambiarBusqueda(buscar);
    cambiarPagina(1);
  });
  const consulta = useQuery({
    queryKey: ['instituciones-aprobadas', actorId, pagina, buscar],
    queryFn: ({ signal }) => consultar('/api/administracion/instituciones?' + new URLSearchParams({ buscar, page: String(pagina) }), signal, listaInstitucional),
    gcTime: 0, retry: false,
  });
  const listado = consulta.data;

  return <section className="space-y-4">
    <EncabezadoOperativo ayuda={<AyudaModulo id="instituciones" />} titulo="Instituciones activas" icono={Building2}
      descripcion="Consulta instituciones aprobadas, sus sedes y el acceso de sus representantes." />
    <form aria-label="Buscar instituciones" {...formulario} className="rounded-xl border bg-card p-4"><div className="grid max-w-lg gap-1.5">
      <Label htmlFor="instituciones-buscar">Buscar por nombre</Label>
      <Input id="instituciones-buscar" placeholder="Ejemplo: Colegio San José" name="buscar" type="search" maxLength={120} />
    </div></form>
    <EstadoConsulta consulta={consulta} cargando="Cargando instituciones…" />
    {listado && (!listado.data.length ? <p className="rounded-xl border border-border bg-card p-4 text-muted-foreground">No se encontraron instituciones aprobadas.</p> :
      <ul className="grid gap-3 lg:grid-cols-2">{listado.data.map(institucion => <li key={institucion.id}>
        <Card className="h-full"><CardContent className="flex items-center justify-between gap-3 pt-5">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h3 className="font-semibold">{institucion.nombre}</h3>
            <p className="text-sm text-muted-foreground">{institucion.total_sedes === 1 ? '1 sede' : institucion.total_sedes + ' sedes'}</p>
          </div>
          <FichaInstitucion institucion={institucion} actorId={actorId} navegar={navegar} />
        </CardContent></Card>
      </li>)}</ul>)}
    {listado && <Paginador pagina={listado.current_page} ultima={listado.last_page} total={listado.total}
      desde={listado.from} hasta={listado.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />}
  </section>;
}
