import type { ReactNode } from 'react';
import { ArrowRight, Pencil } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { fechaLarga, horaCorta } from './fechas';
import { Boton, Fila } from './piezas';
import { serviciosDistintos } from './servicios-distintos';
import { nombreCampo, nombresServicios, valorCampo, type Cambio, type DatosSolicitud, type MensajeSolicitud, type TipoSolicitud } from './solicitudes-contrato';

/** Cada cambio con lo de hoy al lado de lo pedido. */
export function ComoQueda({ cambios, titulos: [hoy, nuevo] = ['Como está hoy', 'Lo que piden'] }: { cambios: readonly Cambio[]; titulos?: readonly [string, string] }) {
  return <ul className="grid gap-3">{cambios.map(cambio => <li key={cambio.campo + (cambio.ceremonia_id ?? '')} className="rounded-lg border border-border p-3">
    <p className="mb-2 font-semibold">{nombreCampo(cambio.campo)}{cambio.ceremonia && <span className="font-normal text-muted-foreground"> · {cambio.ceremonia}</span>}</p>
    <div className="grid items-center gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
      <div className="min-w-0"><p className="text-sm text-muted-foreground">{hoy}</p><p className="text-base">{valorCampo(cambio.campo, cambio.antes)}</p></div>
      <ArrowRight aria-hidden="true" className="hidden size-5 text-muted-foreground sm:block" />
      <div className="min-w-0"><p className="text-sm text-muted-foreground">{nuevo}</p><p className="text-base font-semibold">{valorCampo(cambio.campo, cambio.despues)}</p></div>
    </div>
  </li>)}</ul>;
}

export type ParteGraduacion = 'dia' | 'ceremonias' | 'servicios' | 'contacto';
type Corregir = (parte: ParteGraduacion) => void;

function Bloque({ titulo, corregir, children }: { titulo: string; corregir?: () => void; children: ReactNode }) {
  return <section aria-label={titulo} className="grid gap-3 rounded-lg border border-border p-4">
    <div className="flex items-center justify-between gap-2">
      <h4 className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">{titulo}</h4>
      {corregir && <Boton variante="outline" icono={Pencil} className="w-auto shrink-0" aria-label={'Corregir ' + titulo.toLowerCase()} onClick={corregir}>Corregir</Boton>}
    </div>
    <dl className="grid gap-3 sm:grid-cols-2">{children}</dl>
  </section>;
}

/** Lo del día, cada ceremonia, los servicios y el contacto. Con `corregir`, cada bloque lleva a su paso. */
function Graduacion({ datos, sede, agrupa, corregir }: { datos: DatosSolicitud; sede: string | null; agrupa: string; corregir?: Corregir }) {
  const ir = (parte: ParteGraduacion) => corregir && (() => corregir(parte));
  const ceremonias = datos.ceremonias ?? [];
  const distintas = ceremonias.some(ceremonia => serviciosDistintos(ceremonia, datos));
  return <div className="grid gap-3">
    <Bloque titulo="Cuándo y dónde" corregir={ir('dia')}>
      <Fila titulo="Fecha">{fechaLarga(datos.fecha)}</Fila>
      <Fila titulo="Sede">{sede}</Fila>
      <Fila titulo="Lugar">{datos.lugar || 'Todavía no se sabe'}</Fila>
    </Bloque>
    {ceremonias.map((ceremonia, indice) => <Bloque key={indice} titulo={`Ceremonia ${indice + 1}${ceremonia.nombre ? ': ' + ceremonia.nombre : ''}`} corregir={ir('ceremonias')}>
      <Fila titulo="Hora">{horaCorta(ceremonia.hora) || 'Todavía no se sabe'}</Fila>
      <Fila titulo="Graduandos esperados">{ceremonia.graduandos_previstos ?? 'Sin definir'}</Fila>
      {ceremonia.programas_previstos && <Fila titulo={agrupa}>{ceremonia.programas_previstos}</Fila>}
      {serviciosDistintos(ceremonia, datos) && <Fila titulo="Necesita algo distinto">{nombresServicios(ceremonia.servicios, ceremonia.servicio_otro) || 'Ningún servicio'}</Fila>}
    </Bloque>)}
    <Bloque titulo="Servicios" corregir={ir('servicios')}>
      <Fila titulo={distintas ? 'Para el día, menos las que piden algo distinto' : 'Para todo el día'}>{nombresServicios(datos.servicios, datos.servicio_otro) || 'No eligieron ninguno'}</Fila>
      {datos.observaciones && <Fila titulo="Algo más">{datos.observaciones}</Fila>}
    </Bloque>
    <Bloque titulo="Contacto" corregir={ir('contacto')}>
      <Fila titulo="Nombre">{datos.contacto_nombre}</Fila>
      <Fila titulo="Celular">{datos.contacto_celular}</Fila>
    </Bloque>
  </div>;
}

export function Pedido({ tipo, datos, antes, sede, agrupa = 'Grado o programa', titulos, corregir }: {
  tipo: TipoSolicitud; datos: DatosSolicitud; antes: Record<string, unknown> | null; sede: string | null; agrupa?: string; titulos?: readonly [string, string]; corregir?: Corregir;
}) {
  if (tipo === 'graduacion') return <Graduacion datos={datos} sede={sede} agrupa={agrupa} corregir={corregir} />;
  if (tipo === 'representante') {
    return <dl className="grid gap-3 sm:grid-cols-2">
      <Fila titulo="Nombre">{datos.nombre}</Fila><Fila titulo="Cargo">{datos.cargo}</Fila><Fila titulo="Correo">{datos.email}</Fila><Fila titulo="Celular">{datos.telefono}</Fila>
      <Fila titulo="Qué maneja">{datos.nivel === 'principal' ? 'Toda la institución' : 'Solo ' + (datos.nombres_sedes?.join(', ') ?? 'una sede')}</Fila>
    </dl>;
  }
  const cambios = datos.cambios ?? (['nombre', 'nit', 'ciudad'] as const).filter(campo => tipo === 'correccion' && datos[campo])
    .map(campo => ({ campo, ceremonia: null, ceremonia_id: null, antes: (antes?.[campo] as string | null | undefined) ?? null, despues: datos[campo] ?? null }));
  return <div className="grid gap-3">
    {datos.graduando && <dl className="grid gap-3 sm:grid-cols-2"><Fila titulo="Graduando">{datos.graduando}</Fila><Fila titulo={datos.destino ? 'Está en' : 'Ceremonia'}>{datos.ceremonia}</Fila>
      {datos.destino && <Fila titulo="Pasa a">{[datos.destino, fechaLarga(datos.destino_fecha)].filter(Boolean).join(' · ')}</Fila>}</dl>}
    {cambios.length > 0 && <ComoQueda cambios={cambios} titulos={titulos} />}
    {datos.mensaje && <p className="whitespace-pre-line rounded-lg bg-muted p-3 text-base [overflow-wrap:anywhere]">{datos.mensaje}</p>}
  </div>;
}

export function Conversacion({ mensajes, lado }: { mensajes: readonly MensajeSolicitud[]; lado: MensajeSolicitud['lado'] }) {
  if (!mensajes.length) return null;
  return <ol aria-label="Conversación" className="grid gap-3">{mensajes.map(mensaje => <li key={mensaje.id} className={cn('aparece max-w-[90%] rounded-xl p-3 text-base',
    mensaje.lado === lado ? 'justify-self-end bg-[hsl(var(--primary-suave))] text-[hsl(var(--primary-suave-foreground))]' : 'justify-self-start bg-muted')}>
    <p className="text-sm font-semibold">{mensaje.autor}</p>
    <p className="whitespace-pre-line [overflow-wrap:anywhere]">{mensaje.texto}</p>
    <p className="text-sm opacity-80">{fechaColombiana(mensaje.fecha)}</p>
  </li>)}</ol>;
}
