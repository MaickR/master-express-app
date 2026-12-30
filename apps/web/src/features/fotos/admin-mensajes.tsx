import { useEffect, useRef, useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, Clock, MessageCircle } from 'lucide-react';
import { MOTIVOS, motivos } from '@/features/graduandos/fotos-contrato';
import { Volver } from '@/features/graduandos/portal-comun';
import { recibido } from '@/features/graduandos/portal-contrato';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { Aviso, AyudaModulo, Boton, CampoLista, CampoTexto, EstadoConsulta, Fila, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { Filtros } from '@/features/institucion/portal-comun';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { consultaViva, useDireccion, useRefrescarFotos } from './comun';
import { CLAVE_FOTOS, mensaje as contratoMensaje, mensajes, RUTA_FOTOS, type MensajeAdmin } from './contrato';
import { Conversacion } from './conversacion';
import { FotoPrivada } from './visor';

const RUTA = '/api/administracion/mensajes';
const estados = ['enviada', 'respondida', 'resuelta'] as const;
const VACIOS = { enviada: 'No hay mensajes por responder', respondida: 'No hay conversaciones abiertas', resuelta: 'Todavía no hay mensajes resueltos' };
type Navegar = (destino: string, filtro?: string | Record<string, string>) => void;

export default function AdminMensajes({ actorId, navegar }: { actorId: number; navegar: Navegar }) {
  const { valor, pagina, ir } = useDireccion('mensajes');
  const estado = estados.find(uno => uno === valor('estado')) ?? 'enviada';
  const motivo = motivos.find(uno => uno === valor('motivo'));
  const buscar = valor('buscar');
  const abierto = Number(valor('mensaje'));
  const lista = { estado, motivo, buscar };
  const consulta = useQuery({ queryKey: [CLAVE_FOTOS, actorId, 'mensajes', estado, motivo, buscar, pagina], enabled: !(abierto > 0), placeholderData: keepPreviousData, ...consultaViva, queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ ...lista, page: pagina })}`, mensajes, signal) });
  if (abierto > 0) return <Detalle key={abierto} actorId={actorId} id={abierto} navegar={navegar} volver={() => ir(lista)} abrirFotos={persona => ir({ seccion: 'fotos', persona })} />;
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  return <div className="grid gap-5">
    <EncabezadoOperativo nivel={1} titulo="Mensajes" icono={MessageCircle} ayuda={<AyudaModulo id="mensajes-admin" />} descripcion="Lo que escriben los graduandos desde Ayuda." />
    <SelectorVistas etiqueta="Estado de los mensajes" actual={estado} alElegir={id => ir({ estado: id, motivo, buscar })} opciones={[
      { id: 'enviada', nombre: 'Por responder', icono: Clock, cantidad: datos?.conteos.enviada }, { id: 'respondida', nombre: 'Respondidos', icono: MessageCircle, cantidad: datos?.conteos.respondida }, { id: 'resuelta', nombre: 'Resueltos', icono: Check, cantidad: datos?.conteos.resuelta },
    ]} />
    <Filtros key={estado} etiqueta="Filtrar mensajes" buscar="Buscar" indicacion="Busca por nombre, documento, recibo o número" valorBuscar={buscar} aplicados={motivo ? 1 : 0} alCambiar={valores => ir({ estado, buscar: valores.buscar, motivo: valores.motivo })}>
      <CampoLista etiqueta="Motivo" name="motivo" defaultValue={motivo ?? ''}><option value="">Todos</option>{motivos.map(uno => <option key={uno} value={uno}>{MOTIVOS[uno]}</option>)}</CampoLista>
    </Filtros>
    <EstadoConsulta consulta={consulta} cargando="Buscando mensajes…" />
    {datos && !consulta.isPlaceholderData && (datos.data.length === 0 ? <Vacio icono={MessageCircle} titulo={buscar || motivo ? 'Nada coincide con esa búsqueda' : VACIOS[estado]} />
      : <ul className="grid gap-3">{datos.data.map(uno => <li key={uno.id}><button type="button" onClick={() => ir({ ...lista, mensaje: uno.id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg">{uno.nombre}</strong><span className="block text-base text-muted-foreground">{MOTIVOS[uno.motivo]} · Mensaje {uno.numero} · {fechaColombiana(uno.desde)}</span><span className="line-clamp-2 text-base">{uno.texto}</span></span>
        <span className="inline-flex items-center gap-1 text-base font-semibold text-[hsl(var(--interactivo))]">{estado === 'enviada' ? 'Responder' : 'Ver'}<ChevronRight aria-hidden="true" className="size-5" /></span>
      </button></li>)}</ul>)}
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={page => ir({ ...lista, page })} />}
  </div>;
}

function Detalle({ actorId, id, volver, navegar, abrirFotos }: { actorId: number; id: number; volver: () => void; navegar: Navegar; abrirFotos: (registro: number) => void }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const consulta = useQuery({ queryKey: [CLAVE_FOTOS, actorId, 'mensaje', id], ...consultaViva, queryFn: ({ signal }) => leer(`${RUTA}/${id}`, contratoMensaje, signal) });
  const uno = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const listo = Boolean(uno);
  useEffect(() => { if (listo) { titulo.current?.focus(); window.scrollTo(0, 0); } }, [listo]);
  return <div className="grid gap-5">
    <Volver alVolver={volver}>Mensajes</Volver>
    <EstadoConsulta consulta={consulta} cargando="Abriendo el mensaje…" />
    {uno && <>
      <EncabezadoOperativo nivel={1} referencia={titulo} titulo={MOTIVOS[uno.motivo]} descripcion={`${uno.nombre} · Mensaje ${uno.numero}`}
        acciones={uno.estado === 'enviada' ? <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Por responder</EstadoOperativo> : uno.estado === 'respondida' ? <EstadoOperativo tono="info"><MessageCircle aria-hidden="true" />Respondido</EstadoOperativo> : <EstadoOperativo tono="exito"><Check aria-hidden="true" />Resuelto</EstadoOperativo>} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <Conversacion lineas={uno.lineas} quien={linea => linea.mia ? uno.nombre : linea.por ?? 'Master Express'} propia={linea => !linea.mia} />
          {uno.estado === 'resuelta' ? <p className="text-base text-muted-foreground">Este mensaje está resuelto. Si necesita algo más, el graduando escribe otro.</p> : <Responder uno={uno} />}
        </div>
        <Quien uno={uno} navegar={navegar} abrirFotos={abrirFotos} />
      </div>
    </>}
  </div>;
}

function Quien({ uno, navegar, abrirFotos }: { uno: MensajeAdmin; navegar: Navegar; abrirFotos: (registro: number) => void }) {
  return <aside aria-label="Quién escribe" className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    {uno.foto && <figure className="grid gap-2"><span className="album__foto max-w-xs"><FotoPrivada ruta={`${RUTA_FOTOS}/${uno.foto.id}/liviana`} alt="La foto que eligió" className="size-full object-cover" /></span>
      <figcaption className="text-base">{uno.foto.estado === 'publicada' ? 'Eligió esta foto. Sigue publicada.' : 'Eligió esta foto. Ya no está publicada.'}</figcaption></figure>}
    <dl className="grid gap-3"><Fila titulo="Nombre">{uno.nombre}</Fila><Fila titulo="Documento">{uno.documento}</Fila><Fila titulo="Correo">{uno.correo}</Fila><Fila titulo="Celular">{uno.celular}</Fila>{uno.recibo && <Fila titulo="Número del recibo">{uno.recibo}</Fila>}</dl>
    {uno.ceremonias.length === 0 && <Aviso tono="info">Su cuenta todavía no está unida a una graduación.</Aviso>}
    {uno.ceremonias.map(una => <div key={una.registro_id} className="grid gap-3 border-t border-border pt-4">
      <p className="text-base [overflow-wrap:anywhere]"><strong>{una.institucion}</strong><span className="block text-muted-foreground">{una.ceremonia}. En el listado: {una.nombre}, {una.documento ?? 'sin documento'}.</span></p>
      <div className="acciones"><Boton variante="outline" onClick={() => navegar('registros', { graduando_id: String(una.graduando_id) })}>Abrir su registro</Boton><Boton variante="outline" onClick={() => abrirFotos(una.registro_id)}>Abrir sus fotos</Boton></div>
    </div>)}
  </aside>;
}

function Responder({ uno }: { uno: MensajeAdmin }) {
  const refrescar = useRefrescarFotos();
  const [texto, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<unknown>(() => { refrescar(); });
  function mandar(resuelto: boolean) {
    if (!resuelto && texto.trim().length < 2) { marcar('Escribe la respuesta.'); return; }
    envio.enviar({ resuelto, revision: uno.revision, texto: texto.trim() || null }, cuerpo => enviar(`${RUTA}/${uno.id}`, cuerpo, recibido, ['texto']), () => {
      escribir('');
      if (resuelto) avisar.exito('Mensaje resuelto.', 'El graduando ve que quedó cerrado.'); else avisar.exito('Respuesta enviada.', 'El graduando la ve en Inicio y en Ayuda.');
      refrescar();
    });
  }
  return <form noValidate onSubmit={(evento: FormEvent) => { evento.preventDefault(); mandar(false); }} className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <CampoTexto etiqueta="Tu respuesta" indicacion="Escribe la respuesta" maxLength={1000} rows={4} value={texto} disabled={envio.incierto} error={falta || envio.errores.texto} onChange={evento => { escribir(evento.target.value); marcar(''); }} />
    {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    <div className="acciones">{envio.incierto ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>Volver a intentar</Boton> : <>
      <Boton key="resolver" variante="outline" icono={Check} disabled={envio.ocupado} onClick={() => mandar(true)}>{texto.trim() ? 'Responder y resolver' : 'Marcar como resuelto'}</Boton>
      <Boton key="responder" type="submit" disabled={envio.ocupado}>{envio.ocupado ? 'Enviando…' : 'Responder'}</Boton></>}</div>
  </form>;
}
