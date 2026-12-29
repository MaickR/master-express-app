import { useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Inbox, UserCheck, UserPlus, UserX } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { fechaLarga } from './fechas';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, Boton, CampoTexto, Dialogo, EstadoConsulta, Fila, SelectorVistas, Vacio } from './piezas';
import { paginado } from './solicitudes-contrato';

const RUTA = '/api/administracion/revisiones-listado';
const CLAVE = 'revisiones-listado';
const numero = z.number().int();
const persona = z.object({ nombre: z.string(), tipo_documento: z.string().nullable(), numero_documento: z.string().nullable() });
const revision = z.object({
  id: numero, motivo: z.enum(['otro_nombre', 'otro_tipo']), estado: z.enum(['pendiente', 'agregada', 'descartada']), enviada_en: z.string(), autor: z.string(),
  institucion: z.object({ nombre: z.string(), ciudad: z.string().nullable() }), evento: z.object({ id: numero, fecha: z.string() }), ceremonia: z.string(),
  recibido: persona.extend({ programa: z.string().nullable() }), guardado: persona, respuesta: z.string().nullable(), decidida_por: z.string().nullable(), decidida_en: z.string().nullable(),
});
type Revision = z.infer<typeof revision>;
type Decision = 'misma' | 'otra' | 'descartar';
const lista = z.object({ data: z.array(revision), ...paginado, conteos: z.object({ por_decidir: numero, resueltas: numero }) });
const documento = (de: z.infer<typeof persona>) => [de.tipo_documento, de.numero_documento].filter(Boolean).join(' ');

const textos: Record<Decision, { titulo: string; descripcion: (fila: Revision) => string; accion: string; hecho: [string, string] }> = {
  misma: { titulo: '¿Es la misma persona?', descripcion: fila => `Entra al listado con la ficha que ya existe: ${fila.guardado.nombre}, ${documento(fila.guardado)}. Sus datos no cambian.`, accion: 'Sí, es la misma', hecho: ['Ya está en el listado.', 'Quedó con la ficha que ya existía.'] },
  otra: { titulo: '¿Es otra persona?', descripcion: fila => `Se crea una ficha nueva para ${fila.recibido.nombre}, ${documento(fila.recibido)}.`, accion: 'Sí, es otra', hecho: ['Ya está en el listado.', 'Quedó como una persona nueva.'] },
  descartar: { titulo: 'No agregar al listado', descripcion: () => 'La institución lee el motivo en su graduación.', accion: 'No agregar', hecho: ['Esa persona no entró al listado.', 'La institución ya ve el motivo en su graduación.'] },
};

/** Personas de un listado cuyo documento ya existe con otro nombre u otro tipo. La institución solo sabe que se está revisando. */
export function ListadosPorRevisar({ actorId }: { actorId: number }) {
  const cliente = useQueryClient();
  const [vista, cambiarVista] = useState('por_decidir');
  const [pagina, cambiarPagina] = useState(1);
  const [decidiendo, decidir] = useState<{ fila: Revision; decision: Decision } | null>(null);
  const consulta = useQuery({
    queryKey: [CLAVE, actorId, vista, pagina], queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ vista, page: pagina })}`, lista, signal),
    placeholderData: keepPreviousData, retry: false, refetchInterval: 20000,
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  const vigentes = consulta.isPlaceholderData ? undefined : datos;
  return <div className="grid gap-4">
    <SelectorVistas etiqueta="Personas por revisar" actual={vista} alElegir={id => { cambiarVista(id); cambiarPagina(1); }} opciones={[
      { id: 'por_decidir', nombre: 'Por decidir', icono: Inbox, cantidad: datos?.conteos.por_decidir }, { id: 'resueltas', nombre: 'Resueltas', icono: CheckCheck, cantidad: datos?.conteos.resueltas },
    ]} />
    <p className="text-base text-muted-foreground">Estas personas venían en un listado y su documento ya existe con otros datos. Compara y decide.</p>
    <EstadoConsulta consulta={consulta} cargando="Buscando personas por revisar…" />
    {vigentes && !vigentes.data.length && <Vacio icono={Inbox} titulo={vista === 'por_decidir' ? 'Estás al día. No hay nadie por revisar.' : 'Todavía no hay personas revisadas'} />}
    <ul key={vista} className="aparece grid gap-4 xl:grid-cols-2">{vigentes?.data.map(fila => <li key={fila.id} className="grid content-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="grid justify-items-start gap-3">
        <EstadoOperativo tono={fila.estado === 'pendiente' ? 'info' : fila.estado === 'agregada' ? 'exito' : 'neutro'}>{{ pendiente: 'Por decidir', agregada: 'Agregada', descartada: 'No se agregó' }[fila.estado]}</EstadoOperativo>
        <h3 className="font-heading text-xl font-semibold [overflow-wrap:anywhere]">{fila.recibido.nombre}</h3>
        <p className="text-base">{[fila.institucion.nombre, fila.institucion.ciudad, fila.ceremonia, fechaLarga(fila.evento.fecha)].filter(Boolean).join(' · ')}</p>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <dl className="grid content-start gap-2 rounded-lg border border-border p-3"><Fila titulo="Lo que mandó la institución">{fila.recibido.nombre}</Fila><Fila titulo="Documento">{documento(fila.recibido)}</Fila><Fila titulo="Grado o programa">{fila.recibido.programa}</Fila></dl>
          <dl className="grid content-start gap-2 rounded-lg border border-border p-3"><Fila titulo="Lo que ya está guardado">{fila.guardado.nombre}</Fila><Fila titulo="Documento">{documento(fila.guardado)}</Fila></dl>
        </div>
        {fila.respuesta && <p className="text-base">«{fila.respuesta}»</p>}
        <p className="text-sm text-muted-foreground">{fila.estado === 'pendiente' ? `Listado enviado por ${fila.autor} el ${fechaColombiana(fila.enviada_en)}` : `Decidió ${fila.decidida_por} el ${fechaColombiana(fila.decidida_en)}`}</p>
      </div>
      {fila.estado === 'pendiente' && <div className="acciones">
        <Boton icono={UserCheck} aria-label={`Es la misma persona: ${fila.recibido.nombre}`} onClick={() => decidir({ fila, decision: 'misma' })}>Es la misma persona</Boton>
        {fila.motivo === 'otro_tipo' && <Boton variante="outline" icono={UserPlus} aria-label={`Es otra persona: ${fila.recibido.nombre}`} onClick={() => decidir({ fila, decision: 'otra' })}>Es otra persona</Boton>}
        <Boton variante="outline" icono={UserX} aria-label={`No agregar a ${fila.recibido.nombre}`} onClick={() => decidir({ fila, decision: 'descartar' })}>No agregar</Boton>
      </div>}
    </li>)}</ul>
    {datos && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} cambiar={cambiarPagina} ocupado={consulta.isFetching} />}
    {decidiendo && <Decidir {...decidiendo} cerrar={() => decidir(null)} alDecidir={() => {
      for (const clave of [CLAVE, 'resumen-operativo']) void cliente.invalidateQueries({ queryKey: [clave] });
      avisar.exito(...textos[decidiendo.decision].hecho);
      decidir(null);
    }} />}
  </div>;
}

function Decidir({ fila, decision, cerrar, alDecidir }: { fila: Revision; decision: Decision; cerrar: () => void; alDecidir: () => void }) {
  const [mensaje, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<unknown>();
  const texto = textos[decision];
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (decision === 'descartar' && mensaje.trim().length < 5) { marcar('Escribe el motivo.'); return; }
    void envio.enviarSinClave(() => enviar(`${RUTA}/${fila.id}`, { decision, ...(decision === 'descartar' ? { mensaje: mensaje.trim() } : {}) }, z.object({ data: revision }), ['mensaje']), alDecidir);
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={texto.titulo} descripcion={texto.descripcion(fila)}>
    <form noValidate className="grid gap-4" onSubmit={guardar}>
      {decision === 'misma' && fila.motivo === 'otro_nombre' && <Aviso tono="aviso">Los nombres no coinciden. Confírmalo antes por teléfono si tienes dudas.</Aviso>}
      {decision === 'descartar' && <CampoTexto etiqueta="Motivo" indicacion="Escribe el motivo para la institución" maxLength={1000} value={mensaje} disabled={envio.ocupado || envio.incierto} onChange={evento => { escribir(evento.target.value); marcar(''); }} error={falta || envio.errores.mensaje} />}
      <AccionesEnvio envio={envio} accion={texto.accion} cancelar={cerrar} peligro={decision === 'descartar'} />
    </form>
  </Dialogo>;
}
