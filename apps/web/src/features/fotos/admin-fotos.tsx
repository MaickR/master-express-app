import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { CalendarDays, Check, ChevronRight, HandCoins, Images, MailWarning, Upload } from 'lucide-react';
import type { z } from 'zod';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { AyudaModulo, Boton, EstadoConsulta, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { Filtros } from '@/features/institucion/portal-comun';
import { cuantasDigitales } from '@/features/graduandos/fotos-contrato';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { AvanceDeSubida, avisarReenvio, consultaViva, useDireccion, useRefrescarFotos, type Destino } from './comun';
import { avisos, ceremonias, CLAVE_FOTOS, llevaEsperando, MOTIVOS_AVISO, pagaron, reenviado, RUTA_FOTOS, TIPOS_AVISO } from './contrato';
import FotosDeCeremonia from './fotos-de-ceremonia';
import FotosDePersonaVista from './fotos-de-persona';

const vistas = ['falta_subir', 'todas', 'pagaron', 'avisos'] as const;
type Vista = typeof vistas[number];

/** Administración > Fotos: la ceremonia, después la persona, y las listas de lo que falta. */
export default function AdminFotos({ actorId }: { actorId: number }) {
  const { valor, pagina, ir } = useDireccion('fotos');
  // El Inicio abre una lista concreta con el filtro del historial.
  const filtro = (useLocation().state as { filtro?: { vista?: string } } | null)?.filtro;
  const vista = vistas.find(una => una === (valor('vista') || filtro?.vista)) ?? 'falta_subir';
  const persona = Number(valor('persona'));
  const ceremonia = Number(valor('ceremonia'));
  if (persona > 0) return <FotosDePersonaVista key={persona} actorId={actorId} id={persona} volver={() => ceremonia > 0 ? ir({ vista, ceremonia }) : ir({ vista })} deCeremonia={ceremonia > 0} />;
  if (ceremonia > 0) return <FotosDeCeremonia key={ceremonia} actorId={actorId} id={ceremonia} filtro={valor('filtro')} buscar={valor('buscar')} pagina={pagina} ir={destino => ir({ vista, ceremonia, ...destino })} volver={() => ir({ vista })} />;
  return <Listas actorId={actorId} vista={vista} buscar={valor('buscar')} pagina={pagina} ir={ir} />;
}

function useLista<T extends z.ZodTypeAny>(actorId: number, vista: Vista, activa: Vista, ruta: string, contrato: T, buscar: string, pagina: number) {
  const consulta = useQuery({
    queryKey: [CLAVE_FOTOS, actorId, vista, buscar, pagina], enabled: vista === activa, placeholderData: keepPreviousData, ...consultaViva,
    queryFn: ({ signal }): Promise<z.infer<T>> => leer(`${RUTA_FOTOS}${ruta}?${parametros({ ...(ruta ? {} : { vista }), buscar: vista === 'avisos' ? undefined : buscar, page: pagina })}`, contrato, signal),
  });
  return { consulta, datos: accesoPerdido(consulta.error) || consulta.isPlaceholderData ? undefined : consulta.data as z.infer<T> | undefined };
}

function Listas({ actorId, vista, buscar, pagina, ir }: { actorId: number; vista: Vista; buscar: string; pagina: number; ir: (destino: Destino) => void }) {
  const faltan = useLista(actorId, 'falta_subir', vista, '', ceremonias, buscar, pagina);
  const todas = useLista(actorId, 'todas', vista, '', ceremonias, buscar, pagina);
  const pagos = useLista(actorId, 'pagaron', vista, '/pagaron', pagaron, buscar, pagina);
  const sinAvisar = useLista(actorId, 'avisos', vista, '/avisos', avisos, '', pagina);
  const actual = { falta_subir: faltan, todas, pagaron: pagos, avisos: sinAvisar }[vista];
  const conteos = actual.consulta.data?.conteos;
  const deCeremonias = vista === 'falta_subir' ? faltan.datos : vista === 'todas' ? todas.datos : undefined;
  const refrescar = useRefrescarFotos();
  const reenvio = useEnvio<{ data: { en_cola: boolean } }>();
  return <div className="grid gap-5">
    <EncabezadoOperativo nivel={1} titulo="Fotos" icono={Images} ayuda={<AyudaModulo id="fotos-admin" />} descripcion="Sube las fotos de cada graduando, revísalas y publícalas." />
    <AvanceDeSubida actorId={actorId} />
    <SelectorVistas etiqueta="Qué ver" modo="vista" actual={vista} alElegir={id => ir({ vista: id })} opciones={[
      { id: 'falta_subir', nombre: 'Falta subir fotos', icono: Upload, cantidad: conteos?.falta_subir }, { id: 'pagaron', nombre: 'Pagó y no tiene fotos', icono: HandCoins, cantidad: conteos?.pagaron_sin_fotos },
      { id: 'todas', nombre: 'Todas las ceremonias', icono: CalendarDays }, { id: 'avisos', nombre: 'No se pudo avisar', icono: MailWarning, cantidad: conteos?.sin_avisar },
    ]} />
    {vista !== 'avisos' && <Filtros key={vista} etiqueta="Buscar" buscar="Buscar" indicacion={vista === 'pagaron' ? 'Busca por nombre o documento' : 'Busca por ceremonia o institución'} valorBuscar={buscar} aplicados={0} alCambiar={valores => ir({ vista, buscar: valores.buscar })} />}
    <EstadoConsulta consulta={actual.consulta} cargando="Buscando…" />
    {actual.consulta.isPlaceholderData && <p role="status" className="text-base text-muted-foreground">Buscando…</p>}

    {deCeremonias && (deCeremonias.data.length === 0 ? buscar ? <Vacio icono={Images} titulo="Nada coincide con esa búsqueda" />
      : vista === 'falta_subir' ? <Vacio icono={Check} titulo="No falta subir fotos">Todas las compras de ceremonias que ya pasaron tienen fotos.<Boton variante="outline" onClick={() => ir({ vista: 'todas' })}>Ver todas las ceremonias</Boton></Vacio>
        : <Vacio icono={CalendarDays} titulo="Todavía no hay ceremonias">Se crean en Eventos.</Vacio>
      : <ul className="grid gap-3">{deCeremonias.data.map(una => <li key={una.id}><button type="button" onClick={() => ir({ vista, ceremonia: una.id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg">{una.institucion}</strong>
          <span className="block text-base text-muted-foreground">{una.nombre} · {fechaLarga(una.fecha)}</span>
          <span className="block text-base text-muted-foreground">{una.personas === 1 ? '1 graduando' : `${una.personas} graduandos`} · {una.publicadas} con fotos publicadas{una.por_publicar > 0 && ` · ${una.por_publicar} por publicar`}</span></span>
        <span className="flex flex-wrap items-center gap-2">{una.cancelada ? <EstadoOperativo tono="error">Cancelada</EstadoOperativo>
          : una.faltan > 0 ? <EstadoOperativo tono="aviso">{una.faltan === 1 ? 'Falta 1 persona' : `Faltan ${una.faltan} personas`} · {llevaEsperando(una.dias)}</EstadoOperativo>
            : una.dias < 0 && <EstadoOperativo tono="info">Por realizar</EstadoOperativo>}<ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" /></span>
      </button></li>)}</ul>)}

    {vista === 'pagaron' && pagos.datos && (pagos.datos.data.length === 0 ? <Vacio icono={Check} titulo={buscar ? 'Nada coincide con esa búsqueda' : 'Nadie está esperando sus fotos'}>{!buscar && 'Quien ya pagó tiene sus fotos publicadas.'}</Vacio>
      : <ul className="grid gap-3">{pagos.datos.data.map(una => <li key={una.venta_id}><button type="button" onClick={() => ir({ vista, persona: una.registro_id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg">{una.nombre}</strong>
          <span className="block text-base text-muted-foreground">{[una.documento, una.programa, una.digitales > 0 && cuantasDigitales(una.digitales)].filter(Boolean).join(' · ')}</span>
          <span className="block text-base text-muted-foreground">{una.institucion}, {una.ceremonia}</span></span>
        <span className="flex items-center gap-2"><EstadoOperativo tono={una.dias > 7 ? 'error' : 'aviso'}>{llevaEsperando(una.dias)}</EstadoOperativo><ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" /></span>
      </button></li>)}</ul>)}

    {vista === 'avisos' && sinAvisar.datos && <>
      {sinAvisar.datos.en_espera > 0 && <p className="text-base text-muted-foreground">{sinAvisar.datos.en_espera === 1 ? 'Hay 1 correo en espera. Sale solo.' : `Hay ${sinAvisar.datos.en_espera} correos en espera. Salen solos, aunque hoy se llegue al límite.`}</p>}
      {sinAvisar.datos.data.length === 0 ? <Vacio icono={Check} titulo="Todos los avisos salieron">Aquí aparece quien no recibió su correo y por qué.</Vacio>
        : <ul className="grid gap-3 lg:grid-cols-2">{sinAvisar.datos.data.map(uno => <li key={uno.id} className="grid content-start gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="[overflow-wrap:anywhere]"><strong className="block text-lg">{uno.nombre}</strong><span className="block text-base text-muted-foreground">{[uno.documento, uno.ceremonia].filter(Boolean).join(' · ')}</span>
            <span className="block text-base text-muted-foreground">Correo «{TIPOS_AVISO[uno.tipo]}» · {fechaColombiana(uno.en)}</span></div>
          <p className="text-base">{MOTIVOS_AVISO[uno.motivo ?? ''] ?? 'El correo no salió.'} {uno.motivo !== 'sin_confirmar' && 'Corrige su correo antes de volver a avisar.'}</p>
          <div className="acciones"><Boton disabled={reenvio.ocupado} onClick={() => reenvio.enviarSinClave(() => enviar(`${RUTA_FOTOS}/avisos/${uno.id}/reenvio`, {}, reenviado), ({ data }) => { avisarReenvio(data.en_cola, uno.nombre); refrescar(); })}>Volver a avisar</Boton></div>
        </li>)}</ul>}
      {reenvio.aviso && <p role="alert" className="text-base text-error">{reenvio.aviso}</p>}
    </>}
    {actual.datos && <Paginador pagina={actual.datos.current_page} ultima={actual.datos.last_page} total={actual.datos.total} desde={actual.datos.from} hasta={actual.datos.to} cambiar={page => ir({ vista, buscar, page })} />}
  </div>;
}
