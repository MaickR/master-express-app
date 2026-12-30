import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronRight, CircleHelp, Clock, IdCard, Images, Landmark, MessageCircle, type LucideIcon } from 'lucide-react';
import { FotoPrivada } from '@/features/fotos/visor';
import { Conversacion } from '@/features/fotos/conversacion';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, Campo, CampoTexto, EstadoConsulta, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { mensajeEnviado, misMensajes, MOTIVOS, motivos, type MensajeDeAyuda, type Motivo } from './fotos-contrato';
import { rutaDeFoto, useFotos } from './mis-fotos';
import { CLAVE_GRADUANDO, Volver, type Portal } from './portal-comun';
import { recibido } from './portal-contrato';

const ICONOS: Record<Motivo, LucideIcon> = { datos: IdCard, pago: Landmark, fotos: Images, otra: CircleHelp };
const QUE_DECIR: Record<Motivo, string> = {
  datos: 'Dinos qué dato está mal y cómo debe quedar.', pago: 'Dinos cuándo pagaste, cuánto y a quién. Lo buscamos con el número del recibo.', fotos: 'Dinos qué pasa. Si es con una foto, elígela.', otra: 'Cuéntanos qué necesitas.',
};

export function useMensajes(portal: Portal) {
  const consulta = useQuery({
    queryKey: [CLAVE_GRADUANDO, portal.actorId, 'mensajes'], queryFn: ({ signal }) => leer('/api/mi-graduacion/mensajes', misMensajes, signal),
    retry: false, networkMode: 'always', refetchInterval: 30000, refetchOnWindowFocus: 'always',
  });
  return { consulta, mensajes: accesoPerdido(consulta.error) ? undefined : consulta.data?.data };
}

export function Ayuda({ portal }: { portal: Portal }) {
  const { consulta, mensajes } = useMensajes(portal);
  const nuevo = motivos.find(motivo => motivo === portal.valor('nuevo'));
  const abierto = mensajes?.find(uno => String(uno.id) === portal.valor('mensaje'));
  if (nuevo) return <Escribir key={nuevo} portal={portal} motivo={nuevo} />;
  if (abierto) return <Mensaje portal={portal} mensaje={abierto} />;
  return <>
    <EncabezadoOperativo nivel={1} titulo="Ayuda" referencia={portal.titulo} ayuda={<AyudaModulo id="ayuda-graduando" />} descripcion="Elige qué necesitas. Te respondemos aquí." />
    <ul className="grid gap-3 sm:grid-cols-2">{motivos.map(motivo => { const Icono = ICONOS[motivo]; return <li key={motivo}>
      <button type="button" onClick={() => portal.ir({ seccion: 'ayuda', nuevo: motivo })} className="opcion-tarjeta grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        <Icono aria-hidden="true" className="size-6 text-[hsl(var(--interactivo))]" /><strong className="text-base">{MOTIVOS[motivo]}</strong><ChevronRight aria-hidden="true" className="size-5 text-muted-foreground" />
      </button></li>; })}</ul>
    <section aria-labelledby="mis-mensajes" className="grid gap-3">
      <h2 id="mis-mensajes" className="font-heading text-xl font-semibold">Mis mensajes</h2>
      <EstadoConsulta consulta={consulta} cargando="Buscando tus mensajes…" />
      {mensajes?.length === 0 && <Vacio icono={MessageCircle} titulo="Todavía no has escrito">Cuando nos escribas, aquí verás en qué va y lo que respondemos.</Vacio>}
      {mensajes && mensajes.length > 0 && <ul className="grid gap-3">{mensajes.map(uno => <li key={uno.id}>
        <button type="button" onClick={() => portal.ir({ seccion: 'ayuda', mensaje: uno.id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-base">{MOTIVOS[uno.motivo]}</strong>
            <span className="block text-base text-muted-foreground">Mensaje {uno.numero} · {fechaColombiana(uno.en)}</span></span>
          <span className="flex flex-wrap gap-2">{uno.por_ver && <EstadoOperativo tono="aviso">Sin leer</EstadoOperativo>}<EstadoMensaje mensaje={uno} /></span>
        </button></li>)}</ul>}
    </section>
  </>;
}

function EstadoMensaje({ mensaje }: { mensaje: MensajeDeAyuda }) {
  switch (mensaje.estado) {
    case 'enviada': return <EstadoOperativo tono="info"><Clock aria-hidden="true" />Enviado</EstadoOperativo>;
    case 'respondida': return <EstadoOperativo tono="exito"><MessageCircle aria-hidden="true" />Respondido</EstadoOperativo>;
    case 'resuelta': return <EstadoOperativo tono="neutro"><Check aria-hidden="true" />Resuelto</EstadoOperativo>;
  }
}

function Escribir({ portal, motivo }: { portal: Portal; motivo: Motivo }) {
  const pedida = Number(portal.valor('foto')) || 0;
  const { fotos } = useFotos(portal);
  const [foto, elegir] = useState(pedida);
  const [texto, escribir] = useState(pedida ? 'Esta foto no es mía.' : '');
  const [recibo, anotar] = useState('');
  const [errores, marcar] = useState<{ texto?: string; recibo?: string }>({});
  const envio = useEnvio<{ data: { id: number; numero: string } }>();
  const disponibles = motivo === 'fotos' ? fotos?.compras.flatMap(una => una.fotos.map(uno => ({ id: uno.id, pagada: una.pagada }))) ?? [] : [];
  const elegida = disponibles.find(una => una.id === foto);
  const volver = () => portal.ir({ seccion: 'ayuda' });

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const faltan = { ...(motivo === 'pago' && !recibo.trim() ? { recibo: 'Escribe el número del recibo.' } : {}), ...(texto.trim().length < 5 ? { texto: 'Cuéntanos qué pasa.' } : {}) };
    marcar(faltan);
    if (Object.keys(faltan).length > 0) { requestAnimationFrame(() => formulario.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()); return; }
    envio.enviar({ motivo, texto: texto.trim(), ...(motivo === 'pago' ? { recibo: recibo.trim() } : {}), ...(elegida ? { foto_id: elegida.id } : {}) }, cuerpo => enviar('/api/mi-graduacion/mensajes', cuerpo, mensajeEnviado, ['texto', 'recibo']), ({ data }) => {
      avisar.exito(`Recibimos tu mensaje ${data.numero}.`, 'Te respondemos aquí, en Ayuda.');
      portal.refrescar();
      volver();
    });
  }
  return <>
    <Volver alVolver={volver}>Ayuda</Volver>
    <EncabezadoOperativo nivel={1} titulo={MOTIVOS[motivo]} referencia={portal.titulo} descripcion={QUE_DECIR[motivo]} />
    <form noValidate onSubmit={guardar} className="grid max-w-3xl gap-5 rounded-xl border border-border bg-card p-4 sm:p-5">
      {motivo === 'pago' && <>
        <Aviso tono="info">Si pagaste desde esta app, <span className="font-normal">mira primero «Mis pagos»: ahí dice si ya lo confirmamos.</span></Aviso>
        <Campo etiqueta="Número del recibo" indicacion="Escribe el número" ayuda="Está en el recibo o en el comprobante que te dieron." maxLength={64} value={recibo} error={errores.recibo ?? envio.errores.recibo} onChange={evento => { anotar(evento.target.value); marcar({ ...errores, recibo: undefined }); }} />
      </>}
      {elegida ? <div className="flex flex-wrap items-center gap-4">
        <span className="album__foto size-28 shrink-0"><FotoPrivada ruta={rutaDeFoto(elegida.id, elegida.pagada)} alt="La foto que elegiste" className="size-full object-cover" /></span>
        <Boton variante="outline" onClick={() => elegir(0)}>Elegir otra foto</Boton>
      </div> : disponibles.length > 0 && <fieldset className="min-w-0"><legend className="mb-2 text-base font-semibold">¿Con cuál foto? <span className="font-normal text-muted-foreground">(opcional)</span></legend>
        <ul className="album">{disponibles.map((una, indice) => <li key={una.id}><button type="button" aria-label={`Elegir la foto ${indice + 1}`} onClick={() => elegir(una.id)} className="album__foto"><FotoPrivada ruta={rutaDeFoto(una.id, una.pagada)} alt="" className="size-full object-cover" /></button></li>)}</ul>
      </fieldset>}
      <CampoTexto etiqueta="Tu mensaje" indicacion="Escribe aquí tu mensaje" maxLength={1000} rows={5} value={texto} error={errores.texto ?? envio.errores.texto} onChange={evento => { escribir(evento.target.value); marcar({ ...errores, texto: undefined }); }} />
      <AccionesEnvio envio={envio} accion="Enviar mensaje" ocupadoTexto="Enviando…" cancelar={volver} />
    </form>
  </>;
}

function Mensaje({ portal, mensaje }: { portal: Portal; mensaje: MensajeDeAyuda }) {
  const [texto, escribir] = useState('');
  const [error, marcar] = useState('');
  const envio = useEnvio<unknown>();
  const { fotos } = useFotos(portal);
  const compra = fotos?.compras.find(una => una.fotos.some(foto => foto.id === mensaje.foto_id));
  const { refrescar } = portal;
  useEffect(() => {
    if (mensaje.por_ver) enviar(`/api/mi-graduacion/mensajes/${mensaje.id}/visto`, {}, recibido).then(refrescar, () => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando hay una respuesta sin leer.
  }, [mensaje.id, mensaje.por_ver]);
  function responder(evento: FormEvent) {
    evento.preventDefault();
    if (texto.trim().length < 5) { marcar('Escribe un poco más.'); return; }
    envio.enviar({ texto: texto.trim() }, cuerpo => enviar(`/api/mi-graduacion/mensajes/${mensaje.id}/respuesta`, cuerpo, recibido, ['texto']), () => { escribir(''); avisar.exito('Enviado.', 'Te respondemos aquí mismo.'); refrescar(); });
  }
  return <>
    <Volver alVolver={() => portal.ir({ seccion: 'ayuda' })}>Ayuda</Volver>
    <EncabezadoOperativo nivel={1} titulo={MOTIVOS[mensaje.motivo]} referencia={portal.titulo} descripcion={`Mensaje ${mensaje.numero}${mensaje.recibo ? ' · Recibo ' + mensaje.recibo : ''}`} acciones={<EstadoMensaje mensaje={mensaje} />} />
    {compra && mensaje.foto_id && <span className="album__foto size-28"><FotoPrivada ruta={rutaDeFoto(mensaje.foto_id, compra.pagada)} alt="La foto del mensaje" className="size-full object-cover" /></span>}
    <Conversacion lineas={mensaje.lineas} quien={linea => linea.mia ? 'Tú' : 'Master Express'} propia={linea => linea.mia} />
    {mensaje.estado === 'resuelta' ? <div className="grid max-w-3xl gap-3"><p className="text-base">Este mensaje quedó resuelto. Si necesitas algo más, escríbenos otra vez.</p><div className="acciones"><Boton variante="outline" onClick={() => portal.ir({ seccion: 'ayuda' })}>Escribir otro mensaje</Boton></div></div>
      : <form noValidate onSubmit={responder} className="grid max-w-3xl gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
        <CampoTexto etiqueta="Agregar algo" indicacion="Escribe aquí tu respuesta" maxLength={1000} value={texto} error={error || envio.errores.texto} onChange={evento => { escribir(evento.target.value); marcar(''); }} />
        <AccionesEnvio envio={envio} accion="Enviar" ocupadoTexto="Enviando…" deshabilitado={!texto.trim()} />
      </form>}
  </>;
}
