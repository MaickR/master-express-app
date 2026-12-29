import { Download } from 'lucide-react';
import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { Paginador } from '@/shared/components/paginador';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { mensajeDescarga, useDescargaVigente } from './exportacion-segura';
import { CampoCantidad } from '@/shared/components/campo-numerico';
import { CampoFecha } from '@/shared/components/campo-fecha';

const ambito = [['institucion_id', 'Institución'], ['evento_id', 'Evento'], ['ceremonia_id', 'Ceremonia']];
const porFecha = [['desde', 'Desde', 'date'], ['hasta', 'Hasta', 'date']];
const informes = {
  programacion: {
    titulo: 'Programación por institución y sede', filtros: [...porFecha, ...ambito, ['sede_id', 'Sede']],
    columnas: { institucion: 'Institución', sede: 'Sede', eventos: 'Eventos', ceremonias: 'Ceremonias', inscripciones: 'Inscripciones', graduandos: 'Graduandos distintos' },
  },
  recaudos: {
    titulo: 'Recaudos confirmados por medio de pago', filtros: [...porFecha, ...ambito, ['paquete_id', 'Paquete'], ['medio', 'Medio de pago', 'text']],
    columnas: { medio: 'Medio de pago', recibos: 'Recibos confirmados', recaudado_cop: 'Recaudado' },
  },
  gastos: {
    titulo: 'Gastos por categoría', filtros: [...porFecha, ...ambito, ['categoria', 'Categoría', 'text']],
    columnas: { categoria: 'Categoría', registros: 'Registros', vigentes_cop: 'Vigentes', anulados_cop: 'Anulados' },
  },
  paquetes: {
    titulo: 'Paquetes por estado', filtros: [], columnas: { estado: 'Estado', paquetes: 'Paquetes' },
  },
};
export default function InformeAgrupado({ actorId, tipo }) {
  const [filtros, aplicar] = useState({});
  const [pagina, cambiar] = useState(1);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => { aplicar(nuevos); cambiar(1); });
  const informe = informes[tipo];
  const ruta = '/api/administracion/reportes/' + tipo;
  const consulta = useQuery({
    queryKey: ['informes', actorId, tipo, filtros, pagina], retry: false, gcTime: 0, enabled: !rangoInvalido,
    queryFn: async ({ signal }) => (await solicitar(ruta + '?' + new URLSearchParams({ ...filtros, page: pagina }), signal)).json(),
  });
  const iniciar = useDescargaVigente(actorId, [tipo, filtros], ['administrador']);
  const descarga = useMutation({ retry: false, networkMode: 'always', mutationFn: async () => {
    const comprobar = iniciar();
    const signal = AbortSignal.timeout(18000);
    const respuesta = await solicitar(ruta + '?' + new URLSearchParams({ ...filtros, exportar: 1 }), signal);
    const libro = await respuesta.json();
    await comprobar(signal);
    const { crearLibro, descargarLibro, importeMoneda, nombreReporte } = await import('./libro-operativo');
    const etiquetas = Object.fromEntries(informe.filtros.map(([nombre, etiqueta, clase = 'number']) => [nombre, clase === 'number' ? 'ID de ' + etiqueta.toLowerCase() : etiqueta]));
    const aplicados = Object.fromEntries(Object.entries(libro.filtros ?? {}).map(([clave, valor]) => [etiquetas[clave] ?? clave, valor]));
    descargarLibro(nombreReporte(tipo, libro.filtros?.desde, libro.filtros?.hasta), crearLibro({
      titulo: informe.titulo, generado: libro.generado_en,
      filtros: Object.keys(aplicados).length ? aplicados : { Alcance: 'Toda la operación, sin filtros' }, encabezados: Object.values(informe.columnas),
      filas: libro.data.map(fila => Object.keys(informe.columnas).map(campo =>
        campo.endsWith('_cop') ? importeMoneda(fila[campo]) : fila[campo] ?? 'Sin sede')),
      totales: [['Grupos exportados', libro.data.length]],
    }));
  } });
  const datos = !rangoInvalido && consulta.isSuccess ? consulta.data : null;
  return <section className="space-y-3">
    <h3 className="font-semibold">{informe.titulo}</h3>
    {informe.filtros.length > 0 && <form className="panel-filtros" aria-label="Filtrar informe" {...formulario}>
      {informe.filtros.map(([nombre, etiqueta, clase = 'number']) => <label key={nombre}>{clase === 'number' ? 'ID de ' + etiqueta.toLowerCase() : etiqueta}{clase === 'date' ? <CampoFecha name={nombre} /> : clase === 'number' ? <CampoCantidad name={nombre} placeholder="Escribe el número" /> : <Input name={nombre} placeholder="Busca por nombre" />}</label>)}
      {modificado && <Button type="reset" variant="outline" className="self-end">Limpiar filtros</Button>}
      {rangoInvalido && <p className="text-sm text-error" role="alert">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>}
    {!rangoInvalido && consulta.isPending && <p role="status">Consultando informe…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar el informe. <Button onClick={() => consulta.refetch()}>Reintentar</Button></p>}
     {datos && <><div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/35 p-3">
      <p className="text-sm">{datos.total} grupos · hasta 1000 por archivo</p>
      <Button className="min-h-11" onClick={() => descarga.mutate()} disabled={descarga.isPending || datos.total > 1000}><Download aria-hidden="true" /> Exportar a Excel</Button></div>
      {!datos.data.length && <p className="panel-estado">Sin resultados para estos filtros.</p>}
      {descarga.isError && <p role="alert">{mensajeDescarga(descarga.error)}</p>}
      {datos.data.map((fila, i) => <dl key={i} className="grid gap-3 rounded-xl border bg-card p-4 text-center sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {Object.entries(informe.columnas).map(([campo, etiqueta]) => <div key={campo}><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="break-words font-semibold tabular-nums">
          {campo.endsWith('_cop') ? formatoCOP(fila[campo]) : fila[campo] ?? 'Sin sede'}
        </dd></div>)}</dl>)}
      <Paginador pagina={pagina} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={cambiar} /></>}
  </section>;
}
