import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Card, CardContent } from '@/shared/ui/card';
import { formatoCop } from './cliente-paquetes';

export function EstadoPaquete({ activo }) {
  return <EstadoOperativo tono={activo ? 'exito' : 'neutro'}>{activo ? 'Activo' : 'Inactivo'}</EstadoOperativo>;
}

export function DatosPaquete({ paquete }) {
  return <div className="min-w-0 space-y-2">
    <div className="flex justify-end"><EstadoPaquete activo={paquete.activo} /></div>
    <ul className="space-y-1 text-sm">{paquete.componentes.map((componente, indice) =>
      <li key={indice} className="break-words">{componente.cantidad} × {componente.nombre} · {componente.tipo === 'producto' ? 'Producto físico' : 'Servicio'}</li>)}</ul>
    <p className="text-lg font-bold tabular-nums">{formatoCop.format(paquete.precio)}</p>
    {paquete.descripcion && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{paquete.descripcion}</p>}
  </div>;
}

export function TarjetaPaquete({ paquete, acciones, mostrarDescripcion = false, mostrarEstado = true }) {
  return <Card className="h-full">
    <CardContent className="flex h-full flex-col p-0">
      <header className="space-y-2 rounded-t-lg border-b bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]">
        <div className="flex items-start justify-between gap-2">
          <span className="break-all text-xs font-medium">{paquete.referencia}</span>
          {mostrarEstado && <EstadoPaquete activo={paquete.activo} />}
        </div>
        <h3 className="break-words font-heading font-semibold">{paquete.nombre}</h3>
        <p className="break-words font-heading text-2xl font-bold tabular-nums">{formatoCop.format(paquete.precio)}</p>
      </header>
      <div className="grow space-y-2 p-4">
        {mostrarDescripcion && paquete.descripcion && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{paquete.descripcion}</p>}
        <div>
          <p className="text-sm font-semibold">Componentes</p>
          {paquete.componentes.length ? <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
            {paquete.componentes.slice(0, 3).map((componente, indice) =>
              <li key={indice} className="break-words">{componente.cantidad} × {componente.nombre}</li>)}
            {paquete.componentes.length > 3 && <li>+ {paquete.componentes.length - 3} en el detalle</li>}
          </ul> : <p className="mt-1 text-sm text-muted-foreground">Sin componentes registrados.</p>}
        </div>
      </div>
      <footer className="mt-auto flex flex-wrap gap-2 border-t p-3">{acciones}</footer>
    </CardContent>
  </Card>;
}
