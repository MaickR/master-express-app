import { useRef, type ComponentType } from 'react';
import { CalendarDays, CalendarPlus, ListChecks, MessageSquareText, Plus, Users, type LucideIcon } from 'lucide-react';
import { nombreHumano } from '@/features/acceso/nombre-humano';
import { PendientesAtencion, type Prioridad } from '@/shared/components/pendientes-atencion';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica as MetricaJs } from '@/shared/components/metrica';
import { cuantasCeremonias, diasQueFaltan, fechaLarga, lasHoras } from './fechas';
import { Avance, AyudaModulo, Boton, EstadoConsulta, Vacio } from './piezas';
import { inicio, type Graduacion, type Tarea } from './portal-contrato';
import { useConsulta, type Portal, type Valores } from './portal-comun';

const Metrica = MetricaJs as unknown as ComponentType<{ etiqueta: string; valor: number; icono: LucideIcon; alerta?: boolean; alAbrir: () => void }>;

export function dondeYCuando(graduacion: Pick<Graduacion, 'lugar' | 'horas'>) {
  const horas = lasHoras(graduacion.horas);
  return `${graduacion.lugar || 'Lugar por definir'}. ${cuantasCeremonias(graduacion.horas.length)}${horas ? ': ' + horas : ''}${horas.endsWith('.') ? '' : '.'}`;
}

function queHacer(tarea: Tarea): { clave: string; titulo: string; detalle: string; destino: Valores } {
  switch (tarea.tipo) {
    case 'responder': return { clave: 'r' + tarea.peticion_id, titulo: 'Responder a Master Express', detalle: tarea.texto ? `«${tarea.texto}»` : 'Solicitud ' + tarea.numero, destino: { seccion: 'solicitudes', solicitud: tarea.peticion_id } };
    case 'subir': return {
      clave: 's' + tarea.ceremonia_id, titulo: 'Subir el listado de ' + tarea.ceremonia, detalle: [tarea.faltan === null ? 'Todavía no tiene graduandos' : tarea.faltan === 1 ? 'Falta un graduando de los esperados' : `Faltan ${tarea.faltan} graduandos de los esperados`, fechaLarga(tarea.fecha)].join(' · '), destino: { seccion: 'graduaciones', graduacion: tarea.evento_id, parte: 'graduandos', subir: tarea.ceremonia_id },
    };
    case 'confirmar': case 'reconfirmar': return {
      clave: 'c' + tarea.evento_id, titulo: tarea.tipo === 'confirmar' ? 'Confirmar el listado' : 'Confirmar el listado otra vez',
      detalle: [tarea.tipo === 'confirmar' ? 'Ya están los graduandos esperados' : 'Cambió después de confirmar', fechaLarga(tarea.fecha)].join(' · '), destino: { seccion: 'graduaciones', graduacion: tarea.evento_id, parte: 'graduandos' },
    };
    case 'documentos': return {
      clave: 'd' + tarea.evento_id, titulo: tarea.cantidad === 1 ? 'Completar un documento' : `Completar ${tarea.cantidad} documentos`,
      detalle: `${tarea.cantidad === 1 ? 'Un graduando no tiene' : tarea.cantidad + ' graduandos no tienen'} el número · ${fechaLarga(tarea.fecha)}`,
      destino: { seccion: 'graduaciones', graduacion: tarea.evento_id, parte: 'graduandos', pendiente: 'documento' },
    };
    case 'representante': return { clave: 'p', titulo: tarea.cantidad === 1 ? 'Alguien más pidió representar a tu institución' : `${tarea.cantidad} personas pidieron representar a tu institución`, detalle: 'Master Express lo comprueba antes de darle acceso. Si no lo esperabas, avísanos.', destino: { seccion: 'solicitudes', preguntar: 1 } };
  }
}

/** Responder detiene la solicitud. Lo del listado apura según los días que falten. */
function prioridadDe(tarea: Tarea): Prioridad {
  if (tarea.tipo === 'responder') return 'urgente';
  if (tarea.tipo === 'representante') return 'importante';
  const dias = diasQueFaltan(tarea.fecha);
  if (tarea.tipo === 'documentos') return dias <= 7 ? 'importante' : 'normal';
  return dias <= 7 ? 'urgente' : dias <= 30 ? 'importante' : 'normal';
}

export function Inicio({ portal, nombre }: { portal: Portal; nombre: string }) {
  const { consulta, datos } = useConsulta(portal, '/inicio', inicio);
  const pendientes = useRef<HTMLHeadingElement>(null);
  const { institucion, ir } = portal;
  const persona = nombreHumano(nombre).split(/\s+/)[0];
  const pedir = () => ir({ seccion: 'graduaciones', pedir: 'nueva' });
  const contenido = datos?.data;
  return <>
    <EncabezadoOperativo nivel={1} titulo={persona ? 'Hola, ' + persona : 'Hola'} referencia={portal.titulo} ayuda={<AyudaModulo id="portal-institucion" />}
      descripcion={[institucion.nombre, institucion.sedes.length === 1 && institucion.sedes[0].nombre !== 'Principal' && 'Sede ' + institucion.sedes[0].nombre.replace(/^sede\s+/i, '')].filter(Boolean).join(' · ')} />
    <EstadoConsulta consulta={consulta} cargando="Buscando qué sigue…" />
    {contenido && <>
      {contenido.proxima ? <Proxima graduacion={contenido.proxima} abrir={() => ir({ seccion: 'graduaciones', graduacion: contenido.proxima?.id })} />
        : <Vacio icono={CalendarDays} titulo={contenido.primera_vez ? 'Pide tu primera graduación' : 'No tienes graduaciones próximas'}>
          <p>{contenido.primera_vez ? 'Dinos la fecha, cuántas ceremonias son y qué necesitan. Master Express revisa y te responde aquí y por correo.' : contenido.cifras.en_revision ? (contenido.cifras.en_revision > 1 ? 'Hay solicitudes' : 'Hay una solicitud') + ' en revisión. Cuando Master Express apruebe la graduación, la verás aquí.' : 'Cuando Master Express apruebe una, la verás aquí.'}</p>
        </Vacio>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metrica etiqueta="Próximas ceremonias" valor={contenido.cifras.ceremonias} icono={CalendarDays} alAbrir={() => ir({ seccion: 'graduaciones' })} />
        <Metrica etiqueta="Graduandos en el listado" valor={contenido.cifras.graduandos} icono={Users} alAbrir={() => ir({ seccion: 'graduandos' })} />
        <Metrica etiqueta="Solicitudes en revisión" valor={contenido.cifras.en_revision} icono={MessageSquareText} alAbrir={() => ir({ seccion: 'solicitudes', vista: 'revision' })} />
        <Metrica etiqueta="Cosas por atender" valor={contenido.cifras.por_atender} icono={ListChecks} alerta={contenido.cifras.por_atender > 0} alAbrir={() => pendientes.current?.focus()} />
      </div>
      <PendientesAtencion referencia={pendientes} vacio="Estás al día. Aquí aparece lo que falte por hacer."
        pendientes={contenido.por_atender.map(tarea => { const { destino, ...fila } = queHacer(tarea); return { ...fila, prioridad: prioridadDe(tarea), alAbrir: () => ir(destino) }; })} />
      <Boton ancho icono={contenido.primera_vez ? CalendarPlus : Plus} onClick={pedir}>Pedir una graduación</Boton>
    </>}
  </>;
}

function Proxima({ graduacion, abrir }: { graduacion: Graduacion; abrir: () => void }) {
  const dias = diasQueFaltan(graduacion.fecha);
  return <section aria-label="Tu próxima graduación" className="grid gap-5 rounded-xl border border-border bg-card p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_15rem]">
    <div className="grid content-start gap-3">
      <p className="text-base font-medium text-muted-foreground">Tu próxima graduación</p>
      <h2 className="break-words font-heading text-2xl font-bold tracking-tight sm:text-3xl">{fechaLarga(graduacion.fecha)}</h2>
      <p className="text-base">{graduacion.sede && graduacion.sede !== 'Principal' && graduacion.sede + '. '}{dondeYCuando(graduacion)}</p>
      <Avance hay={graduacion.inscritos} esperados={graduacion.esperados} etiqueta="graduandos en el listado" />
    </div>
    <div className="grid content-center gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-center text-[hsl(var(--primary-suave-foreground))]">
      <p>{dias === 0 ? <strong className="font-heading text-3xl">Es hoy</strong> : <><strong className="block font-heading text-5xl font-bold tabular-nums">{dias}</strong>{dias === 1 ? 'día que falta' : 'días que faltan'}</>}</p>
      <Boton ancho icono={CalendarDays} onClick={abrir}>Ver graduación</Boton>
    </div>
  </section>;
}
