import { useEffect, useState, type FormEvent } from 'react';
import { CheckCheck, ChevronLeft, CircleHelp, FilePenLine, CopyPlus, Hourglass, Inbox, MessageSquareReply, MessageSquareText, Plus, Undo2 } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { fechaLarga } from './fechas';
import { Conversacion, Pedido } from './pedido';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, CampoTexto, Confirmacion, Dialogo, EstadoConsulta, Plegable, SelectorVistas, Vacio } from './piezas';
import { EnlaceWhatsApp, Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { agrupacion, solicitudes } from './portal-contrato';
import { dondeResponde, estadoDe, respuestaSolicitud, tiposSolicitud, type DetalleSolicitud } from './solicitudes-contrato';

const vistas = [
  { id: 'responder', nombre: 'Te toca responder', icono: MessageSquareReply }, { id: 'revision', nombre: 'En revisión', icono: Hourglass }, { id: 'resueltas', nombre: 'Resueltas', icono: CheckCheck },
];
const vacios: Record<string, string> = { responder: 'Estás al día. Nadie espera tu respuesta.', revision: 'No tienes solicitudes en revisión', resueltas: 'Todavía no hay solicitudes resueltas', borradores: 'No tienes borradores' };

export function Solicitudes({ portal }: { portal: Portal }) {
  const { valor, actualizar, ir } = portal;
  if (valor('solicitud')) return <FichaSolicitud key={valor('solicitud')} portal={portal} id={valor('solicitud')} />;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Solicitudes" icono={MessageSquareText} referencia={portal.titulo} ayuda={<AyudaModulo id="solicitudes-institucion" />} descripcion="Lo que pediste y lo que respondió Master Express."
      acciones={<><Boton icono={Plus} onClick={() => ir({ seccion: 'graduaciones', pedir: 'nueva' })}>Pedir una graduación</Boton>
        <Boton variante="outline" icono={CircleHelp} onClick={() => actualizar({ preguntar: 1 })}>Hacer una pregunta</Boton></>} />
    <Listado portal={portal} />
    {valor('preguntar') && <Escribir portal={portal} tipo="consulta" cerrar={() => actualizar({ preguntar: '' })} alEnviar={() => actualizar({ preguntar: '', vista: 'revision', pagina: '' })} />}
  </>;
}

function Listado({ portal }: { portal: Portal }) {
  const { valor, actualizar, ir } = portal;
  const [elegida, pagina] = [valor('vista'), valor('pagina')];
  const base = useConsulta(portal, '/solicitudes', solicitudes, { vista: 'revision', page: elegida === 'revision' ? pagina : '' });
  const conteos = base.vigentes?.conteos;
  // * Sin elegir pestaña, primero lo que espera respuesta de la institución.
  const vista = elegida || (conteos?.responder ? 'responder' : 'revision');
  const otra = useConsulta(portal, '/solicitudes', solicitudes, { vista, page: pagina }, vista !== 'revision');
  const { consulta, vigentes } = vista === 'revision' ? base : otra;
  const opciones = [...vistas, ...(conteos?.borradores || vista === 'borradores' ? [{ id: 'borradores', nombre: 'Borradores', icono: FilePenLine }] : [])];
  return <>
    <SelectorVistas etiqueta="Ver solicitudes" actual={vista} alElegir={id => actualizar({ vista: id, pagina: '' })}
      opciones={opciones.map(opcion => ({ ...opcion, cantidad: conteos?.[opcion.id as keyof typeof conteos] }))} />
    <EstadoConsulta consulta={consulta} cargando="Buscando solicitudes…" />
    {vigentes && !vigentes.data.length && <Vacio icono={Inbox} titulo={vacios[vista] ?? 'No hay solicitudes'} />}
    <ul key={vista} className="aparece grid gap-4 md:grid-cols-2 xl:grid-cols-3">{vigentes?.data.map(fila => {
      const estado = estadoDe(fila);
      const borrador = fila.estado === 'borrador';
      const accion = borrador ? 'Seguir y enviar' : fila.estado === 'falta_dato' ? 'Responder' : 'Ver solicitud';
      return <li key={fila.id} className="grid content-between gap-4 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-2">
          <EncabezadoTarjeta estado={<span className="text-sm text-muted-foreground">{borrador ? 'Sin enviar' : 'Solicitud ' + fila.numero}</span>}><EstadoOperativo tono={estado.tono}>{estado.nombre}</EstadoOperativo></EncabezadoTarjeta>
          <h3 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{tiposSolicitud[fila.tipo]}</h3>
          {fila.fecha && <p className="text-base">{fechaLarga(fila.fecha)}{fila.sede && fila.sede !== 'Principal' && ' · ' + fila.sede}</p>}
          <p className="text-sm text-muted-foreground">{borrador ? 'Guardada el ' + fechaColombiana(fila.actualizada_en) : 'Enviada el ' + fechaColombiana(fila.enviada_en)}</p>
        </div>
        <Boton ancho variante={borrador || fila.estado === 'falta_dato' ? 'default' : 'outline'} aria-label={`${accion} ${borrador ? '' : fila.numero}`.trim()}
          onClick={() => borrador ? ir({ seccion: 'graduaciones', pedir: fila.id }) : ir({ seccion: 'solicitudes', solicitud: fila.id })}>{accion}</Boton>
      </li>;
    })}</ul>
    {vigentes && <Paginador pagina={vigentes.current_page} ultima={vigentes.last_page} total={vigentes.total} desde={vigentes.from} hasta={vigentes.to} ocupado={consulta.isFetching} cambiar={nueva => actualizar({ vista, pagina: nueva > 1 ? nueva : '' })} />}
  </>;
}

function FichaSolicitud({ portal, id }: { portal: Portal; id: string }) {
  const { titulo, institucion, ir } = portal;
  const refrescar = useRefrescar(portal);
  const [confirmando, confirmar] = useState(false);
  const { consulta, vigentes } = useConsulta(portal, '/solicitudes/' + id, respuestaSolicitud);
  const retiro = useEnvio<{ data: DetalleSolicitud } | undefined>();
  const solicitud = vigentes?.data;
  const visible = Boolean(solicitud);
  useEffect(() => { if (visible) titulo.current?.focus(); }, [visible, titulo]);
  const volver = <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start sm:w-auto" onClick={() => ir({ seccion: 'solicitudes', vista: solicitud && ['aprobada', 'no_aprobada', 'retirada'].includes(solicitud.estado) ? 'resueltas' : '' })}>Solicitudes</Boton>;
  if (!solicitud) return <>{volver}<EstadoConsulta consulta={consulta} cargando="Abriendo la solicitud…" /></>;
  const estado = estadoDe(solicitud);
  const abierta = ['en_revision', 'falta_dato'].includes(solicitud.estado);
  const turno = solicitud.estado === 'falta_dato';
  return <>
    {volver}
    <EncabezadoOperativo nivel={1} titulo={tiposSolicitud[solicitud.tipo]} referencia={titulo} icono={MessageSquareText} descripcion={`Solicitud ${solicitud.numero} · La envió ${solicitud.autor} el ${fechaColombiana(solicitud.enviada_en)}`}
      acciones={<EstadoOperativo tono={estado.tono}>{estado.nombre}</EstadoOperativo>} />
    <EstadoConsulta consulta={consulta} cargando="" />
    {solicitud.estado === 'en_revision' && <Aviso tono="info">Esperando respuesta de Master Express. Te llega {dondeResponde(solicitud.tipo)}.</Aviso>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="grid gap-4">
        {!abierta && <Tarjeta titulo={estado.nombre}>
          {solicitud.respuesta && <p className="whitespace-pre-line text-base [overflow-wrap:anywhere]">{solicitud.respuesta}</p>}
          <p className="text-base text-muted-foreground">{solicitud.estado === 'retirada' ? 'Se retiró' : 'Master Express respondió'} el {fechaColombiana(solicitud.decidida_en)}</p>
          {solicitud.evento_id && solicitud.estado !== 'retirada' && <Boton onClick={() => ir({ seccion: 'graduaciones', graduacion: solicitud.evento_id ?? '' })}>Ver graduación</Boton>}
        </Tarjeta>}
        {(solicitud.mensajes.length > 0 || turno) && <Tarjeta titulo="Conversación">
          <Conversacion mensajes={solicitud.mensajes} lado="institucion" />
          {turno && <Responder key={solicitud.mensajes.length} portal={portal} solicitud={solicitud} turno />}
        </Tarjeta>}
        {abierta && !turno && <Plegable key={solicitud.mensajes.length} titulo="Agregar un mensaje"><Responder portal={portal} solicitud={solicitud} turno={false} /></Plegable>}
      </div>
      <Tarjeta titulo="Lo que pediste">
        <Pedido tipo={solicitud.tipo} datos={solicitud.datos} antes={solicitud.antes} sede={solicitud.sede} agrupa={agrupacion(institucion.tipo).nombre} titulos={['Como está hoy', 'Lo que pediste']} />
      </Tarjeta>
    </div>
    {retiro.aviso && <Aviso>{retiro.aviso}</Aviso>}
    <div className="acciones">
      {solicitud.tipo === 'graduacion' && <Boton variante="outline" icono={CopyPlus} onClick={() => ir({ seccion: 'graduaciones', pedir: 'nueva', copiar: solicitud.id })}>Pedir otra con estos datos</Boton>}
      <EnlaceWhatsApp portal={portal} texto={`Hola. Escribo de ${institucion.nombre} por la solicitud ${solicitud.numero}.`} />
      {abierta && <Boton variante="outline" icono={Undo2} disabled={retiro.ocupado} onClick={() => confirmar(true)}>{retiro.ocupado ? 'Retirando…' : 'Retirar la solicitud'}</Boton>}
    </div>
    <Confirmacion abierta={confirmando} cambiar={confirmar} titulo="¿Retirar la solicitud?" descripcion="Master Express deja de revisarla. Si la necesitas otra vez, tendrás que enviar una nueva." accion="Retirar"
      confirmar={() => { confirmar(false); void retiro.enviarSinClave(() => enviar(`${portal.ruta}/solicitudes/${id}/retiro`, {}, respuestaSolicitud), () => { void refrescar(); avisar.exito('Retiramos tu solicitud.', 'Master Express ya no la revisa. Si la necesitas otra vez, envía una nueva.'); }); }} />
  </>;
}

function Responder({ portal, solicitud, turno }: { portal: Portal; solicitud: DetalleSolicitud; turno: boolean }) {
  const refrescar = useRefrescar(portal);
  const [texto, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<{ data: DetalleSolicitud }>();
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!texto.trim()) { marcar('Escribe tu respuesta.'); return; }
    void envio.enviar({ texto: texto.trim() }, cuerpo => enviar(`${portal.ruta}/solicitudes/${solicitud.id}/respuesta`, cuerpo, respuestaSolicitud, ['texto']), () => { void refrescar(); avisar.exito(turno ? 'Enviamos tu respuesta.' : 'Enviamos tu mensaje.', `Master Express lo revisa y te responde ${dondeResponde(solicitud.tipo)}.`); });
  }
  return <form noValidate className="grid gap-4" onSubmit={guardar}>
    <CampoTexto etiqueta={turno ? 'Tu respuesta' : '¿Quieres agregar algo?'} ejemplo={turno ? 'Sí, la segunda es a las 2 de la tarde' : 'El lugar ya quedó confirmado'} maxLength={1000} value={texto} disabled={envio.ocupado || envio.incierto}
      onChange={evento => { escribir(evento.target.value); marcar(''); }} error={falta || envio.errores.texto} />
    <AccionesEnvio envio={envio} accion={turno ? 'Enviar respuesta' : 'Enviar mensaje'} ocupadoTexto="Enviando…" />
  </form>;
}

/** Los pedidos que son solo un mensaje. */
export function Escribir({ portal, tipo, cerrar, alEnviar }: { portal: Portal; tipo: 'consulta'; cerrar: () => void; alEnviar: () => void }) {
  const refrescar = useRefrescar(portal);
  const [mensaje, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<z.infer<typeof respuestaSolicitud>>();
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (mensaje.trim().length < 5) { marcar('Cuéntanos qué necesitas.'); return; }
    void envio.enviar({ tipo, datos: { mensaje: mensaje.trim() } }, cuerpo => enviar(portal.ruta + '/solicitudes', cuerpo, respuestaSolicitud, ['datos.mensaje']),
      ({ data }) => { void refrescar(); avisar.exito('Enviamos tu pregunta.', `Es la número ${data.numero}. Te respondemos ${dondeResponde('consulta')}.`); alEnviar(); });
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Hacer una pregunta" descripcion="Master Express te responde aquí y por correo.">
    <form noValidate className="grid gap-4" onSubmit={guardar}>
      <CampoTexto etiqueta="Cuéntanos qué necesitas" ejemplo="¿Hasta cuándo puedo corregir el listado?" maxLength={1000} value={mensaje} disabled={envio.ocupado || envio.incierto}
        onChange={evento => { escribir(evento.target.value); marcar(''); }} error={falta || envio.errores['datos.mensaje']} />
      <AccionesEnvio envio={envio} accion="Enviar pregunta" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}
