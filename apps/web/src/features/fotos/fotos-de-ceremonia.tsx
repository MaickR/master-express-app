import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, Clock, FolderUp, Images, ImageOff, Users } from 'lucide-react';
import { Volver } from '@/features/graduandos/portal-comun';
import { cuantasFotos } from '@/features/graduandos/fotos-contrato';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, Boton, Dialogo, EstadoConsulta, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { Filtros } from '@/features/institucion/portal-comun';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { avisar } from '@/shared/utils/avisar';
import { AvanceDeSubida, consultaViva, LoQueCompro, type Destino } from './comun';
import { carpetas, CLAVE_FOTOS, personas, RUTA_FOTOS, type Carpeta } from './contrato';
import { agregarSubidas, porCarpeta, problemaDeFoto, useSubidas } from './subidas';

const filtros = ['todas', 'sin_fotos', 'por_publicar', 'publicadas'] as const;

export default function FotosDeCeremonia({ actorId, id, filtro, buscar, pagina, ir, volver }: { actorId: number; id: number; filtro: string; buscar: string; pagina: number; ir: (destino: Destino) => void; volver: () => void }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const actual = filtros.find(uno => uno === filtro) ?? 'todas';
  const { listas } = useSubidas(actorId);
  const consulta = useQuery({
    queryKey: [CLAVE_FOTOS, actorId, 'ceremonia', id, actual, buscar, pagina, listas], placeholderData: keepPreviousData, ...consultaViva,
    queryFn: ({ signal }) => leer(`${RUTA_FOTOS}/ceremonias/${id}?${parametros({ filtro: actual, buscar, page: pagina })}`, personas, signal),
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  const listo = Boolean(datos);
  useEffect(() => { if (listo) titulo.current?.focus(); }, [listo]);
  return <div className="grid gap-5">
    <Volver alVolver={volver}>Fotos</Volver>
    <EstadoConsulta consulta={consulta} cargando="Abriendo la ceremonia…" />
    {datos && <>
      <EncabezadoOperativo nivel={1} referencia={titulo} titulo={datos.ceremonia.institucion} descripcion={`${datos.ceremonia.nombre} · ${fechaLarga(datos.ceremonia.fecha)}`} icono={Images} acciones={<PorCarpetas actorId={actorId} ceremonia={id} />} />
      {datos.ceremonia.cancelada ? <Aviso tono="aviso">Esta ceremonia fue cancelada.</Aviso>
        : !datos.ceremonia.ya_paso && <Aviso tono="info">La ceremonia todavía no pasa. <span className="font-normal">Puedes subir las fotos, pero se publican desde el {fechaLarga(datos.ceremonia.fecha)}.</span></Aviso>}
      <AvanceDeSubida actorId={actorId} />
      <SelectorVistas etiqueta="Filtrar graduandos" actual={actual} alElegir={uno => ir({ filtro: uno, buscar })} opciones={[
        { id: 'todas', nombre: 'Todos', icono: Users }, { id: 'sin_fotos', nombre: 'Sin fotos', icono: ImageOff }, { id: 'por_publicar', nombre: 'Por publicar', icono: Clock }, { id: 'publicadas', nombre: 'Publicadas', icono: Check },
      ]} />
      <Filtros etiqueta="Buscar graduando" buscar="Buscar" indicacion="Busca por nombre, documento o programa" valorBuscar={buscar} aplicados={0} alCambiar={valores => ir({ filtro: actual, buscar: valores.buscar })} />
      {datos.data.length === 0 ? <Vacio icono={Users} titulo={buscar ? 'Nadie coincide con esa búsqueda' : { todas: 'Esta ceremonia no tiene graduandos', sin_fotos: 'Todos tienen fotos', por_publicar: 'No hay fotos por publicar', publicadas: 'Todavía no hay fotos publicadas' }[actual]} />
        : <ul className="grid gap-3" aria-busy={consulta.isPlaceholderData}>{datos.data.map(una => <li key={una.id}><button type="button" onClick={() => ir({ persona: una.id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto]">
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg">{una.nombre}</strong><span className="block text-base text-muted-foreground">{[una.documento ?? 'Sin documento', una.programa].filter(Boolean).join(' · ')}</span></span>
          <LoQueCompro compras={una.compras} />
          <span className="flex flex-wrap items-center gap-2 md:justify-end">
            {una.borradores > 0 && <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />{una.borradores} por publicar</EstadoOperativo>}
            {una.publicadas > 0 && <EstadoOperativo tono="exito"><Check aria-hidden="true" />{una.publicadas} {una.publicadas === 1 ? 'publicada' : 'publicadas'}</EstadoOperativo>}
            {una.borradores + una.publicadas === 0 && <EstadoOperativo>Sin fotos</EstadoOperativo>}
            {una.sin_avisar && <EstadoOperativo tono="error">No se pudo avisar</EstadoOperativo>}
            <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" /></span>
        </button></li>)}</ul>}
      <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={page => ir({ filtro: actual, buscar, page })} />
    </>}
  </div>;
}

type Lote = { asignadas: (Carpeta & { archivos: File[] })[]; sinAsignar: (Carpeta & { archivos: File[] })[]; malos: number };

/** Una carpeta por persona, nombrada con su documento. Las que no coinciden se dicen: ninguna foto se asigna al azar. */
function PorCarpetas({ actorId, ceremonia }: { actorId: number; ceremonia: number }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [lote, preparar] = useState<Lote | null>(null);
  const envio = useEnvio<{ data: Carpeta[] }>();
  // * React no conoce «webkitdirectory»: se pone en el elemento.
  useEffect(() => { entrada.current?.setAttribute('webkitdirectory', ''); }, []);
  function elegir(archivos: File[]) {
    const grupos = porCarpeta(archivos);
    if (grupos.size === 0) { avisar.precaucion('No encontramos carpetas con fotos.', 'Elige la carpeta que contiene una carpeta por persona, nombrada con su documento.'); return; }
    if (grupos.size > 500) { avisar.precaucion('Son más de 500 carpetas.', 'Divide el lote y súbelo por partes.'); return; }
    preparar({ asignadas: [], sinAsignar: [], malos: 0 });
    envio.enviarSinClave(() => enviar(`${RUTA_FOTOS}/ceremonias/${ceremonia}/carpetas`, { nombres: [...grupos.keys()] }, carpetas), ({ data }) => {
      const con = data.map(una => ({ ...una, archivos: grupos.get(una.carpeta) ?? [] }));
      preparar({ asignadas: con.filter(una => una.registro_id !== null), sinAsignar: con.filter(una => una.registro_id === null), malos: con.filter(una => una.registro_id !== null).flatMap(una => una.archivos).filter(archivo => problemaDeFoto(archivo)).length });
    });
  }
  const total = lote?.asignadas.reduce((suma, una) => suma + una.archivos.length, 0) ?? 0;
  const cerrar = () => { preparar(null); envio.limpiar(); };
  const subir = () => {
    agregarSubidas(actorId, lote?.asignadas.flatMap(una => una.archivos.map(archivo => ({ archivo, registroId: una.registro_id as number, persona: una.nombre ?? una.carpeta }))) ?? []);
    avisar.info('Empezó la subida.', 'Nada se publica solo: después revisa a cada persona.');
    cerrar();
  };
  return <>
    <input ref={entrada} type="file" multiple tabIndex={-1} aria-hidden="true" className="sr-only" onChange={evento => { const archivos = Array.from(evento.target.files ?? []); evento.target.value = ''; if (archivos.length) elegir(archivos); }} />
    <Boton icono={FolderUp} onClick={() => entrada.current?.click()}>Subir varias carpetas</Boton>
    <Dialogo abierto={lote !== null} cerrar={cerrar} amplio titulo="Revisa el lote" descripcion="Cada carpeta se busca por el documento que lleva de nombre.">
      {lote && <form className="grid gap-4" onSubmit={evento => { evento.preventDefault(); subir(); }}>
        {envio.ocupado && <p role="status" className="text-base">Buscando de quién es cada carpeta…</p>}
        {!envio.ocupado && !envio.aviso && <>
          {lote.sinAsignar.length > 0 && <Aviso tono="aviso"><div className="grid gap-2"><p>{lote.sinAsignar.length === 1 ? '1 carpeta no se asignó y no se sube' : `${lote.sinAsignar.length} carpetas no se asignaron y no se suben`}</p>
            <ul className="grid max-h-48 gap-1 overflow-y-auto font-normal text-foreground">{lote.sinAsignar.map(una => <li key={una.carpeta} className="[overflow-wrap:anywhere]"><strong>{una.carpeta}</strong>: {una.motivo === 'repetido' ? 'dos personas tienen ese documento' : 'nadie de esta ceremonia tiene ese documento'}</li>)}</ul></div></Aviso>}
          {lote.asignadas.length > 0 ? <div className="grid gap-2"><p className="text-base font-semibold">{cuantasFotos(total)} de {lote.asignadas.length === 1 ? '1 persona' : `${lote.asignadas.length} personas`}</p>
            <ul className="grid max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">{lote.asignadas.map(una => <li key={una.carpeta} className="flex justify-between gap-3 p-3 text-base [overflow-wrap:anywhere]"><span className="min-w-0"><strong>{una.nombre}</strong><span className="block text-muted-foreground">{una.carpeta}</span></span><span className="shrink-0 tabular-nums">{cuantasFotos(una.archivos.length)}</span></li>)}</ul></div>
            : <p className="text-base">Ninguna carpeta coincide. Ponle a cada una el documento de la persona y vuelve a elegirlas.</p>}
          {lote.malos > 0 && <p className="text-base text-aviso">{lote.malos === 1 ? '1 archivo no es una foto JPG o PNG de hasta 25 MB y no va a subir.' : `${lote.malos} archivos no son fotos JPG o PNG de hasta 25 MB y no van a subir.`}</p>}
        </>}
        <AccionesEnvio envio={envio} accion={total ? `Subir ${cuantasFotos(total)}` : 'Subir'} cancelar={cerrar} deshabilitado={total === 0} />
      </form>}
    </Dialogo>
  </>;
}
