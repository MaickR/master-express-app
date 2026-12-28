import { ArrowRight } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { cuantasCeremonias, fechaLarga, horaCorta } from './fechas';
import { Fila } from './piezas';
import { nombreCampo, servicios, valorCampo, type Cambio, type DatosSolicitud, type MensajeSolicitud, type TipoSolicitud } from './solicitudes-contrato';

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

export function Pedido({ tipo, datos, antes, sede, agrupa = 'Grado o programa', titulos }: {
  tipo: TipoSolicitud; datos: DatosSolicitud; antes: Record<string, unknown> | null; sede: string | null; agrupa?: string; titulos?: readonly [string, string];
}) {
  if (tipo === 'graduacion') {
    const pedidos = servicios.filter(servicio => datos.servicios?.includes(servicio.id)).map(servicio => servicio.id === 'otro' && datos.servicio_otro ? datos.servicio_otro : servicio.nombre);
    return <div className="grid gap-4">
      <dl className="grid gap-3 sm:grid-cols-2">
        <Fila titulo="Fecha">{fechaLarga(datos.fecha)}</Fila>
        {datos.fecha_alterna && <Fila titulo="Otra fecha que sirve">{fechaLarga(datos.fecha_alterna)}</Fila>}
        <Fila titulo="Sede">{sede}</Fila>
        <Fila titulo="Lugar">{datos.lugar || 'Todavía no lo saben'}</Fila>
      </dl>
      <div className="grid gap-2">
        <p className="font-semibold">{cuantasCeremonias(datos.ceremonias?.length ?? 0)}</p>
        <ul className="grid gap-2">{datos.ceremonias?.map((ceremonia, indice) => <li key={indice} className="rounded-lg bg-muted p-3 text-base">
          <strong>{ceremonia.nombre || 'Ceremonia ' + (indice + 1)}</strong>
          <span className="block">{[horaCorta(ceremonia.hora) || 'Sin hora todavía', ceremonia.graduandos_previstos && `${ceremonia.graduandos_previstos} graduandos`].filter(Boolean).join(' · ')}</span>
          {ceremonia.programas_previstos && <span className="block text-muted-foreground">{agrupa}: {ceremonia.programas_previstos}</span>}
        </li>)}</ul>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        <Fila titulo="Qué necesitan">{pedidos.join(', ') || 'No lo dijeron'}</Fila>
        <Fila titulo="Persona de contacto">{[datos.contacto_nombre, datos.contacto_celular].filter(Boolean).join(' · ')}</Fila>
        {datos.observaciones && <Fila titulo="Algo más">{datos.observaciones}</Fila>}
      </dl>
    </div>;
  }
  if (tipo === 'representante') {
    return <dl className="grid gap-3 sm:grid-cols-2">
      <Fila titulo="Nombre">{datos.nombre}</Fila><Fila titulo="Cargo">{datos.cargo}</Fila><Fila titulo="Correo">{datos.email}</Fila><Fila titulo="Celular">{datos.telefono}</Fila>
      <Fila titulo="Qué maneja">{datos.nivel === 'principal' ? 'Toda la institución' : 'Solo ' + (datos.nombres_sedes?.join(', ') ?? 'una sede')}</Fila>
    </dl>;
  }
  const cambios = datos.cambios ?? (['nombre', 'nit', 'ciudad'] as const).filter(campo => tipo === 'correccion' && datos[campo])
    .map(campo => ({ campo, ceremonia: null, ceremonia_id: null, antes: (antes?.[campo] as string | null | undefined) ?? null, despues: datos[campo] ?? null }));
  return <div className="grid gap-3">
    {datos.graduando && <dl className="grid gap-3 sm:grid-cols-2"><Fila titulo="Graduando">{datos.graduando}</Fila><Fila titulo="Ceremonia">{datos.ceremonia}</Fila></dl>}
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
