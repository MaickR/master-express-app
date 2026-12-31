import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Card, CardContent } from '@/shared/ui/card';
import { formatoCop, traePrenda } from './cliente-paquetes';

export function EstadoPaquete({ activo }) {
  return <EstadoOperativo tono={activo ? 'exito' : 'neutro'}>{activo ? 'Activo' : 'Inactivo'}</EstadoOperativo>;
}

export const listaFotos = paquete => [
  paquete.fotos_digitales ? `${paquete.fotos_digitales} ${paquete.fotos_digitales === 1 ? 'foto digital' : 'fotos digitales'}` : null,
  paquete.fotos_impresas ? `${paquete.fotos_impresas} ${paquete.fotos_impresas === 1 ? 'foto impresa' : 'fotos impresas'}` : null,
].filter(Boolean);

/** Lo que un vendedor necesita para explicar el paquete: con cuánto se aparta, qué se lleva y qué servicio recibe. */
export function FichaPaquete({ paquete }) {
  const grupos = [['Se lleva', paquete.componentes.filter(parte => parte.tipo === 'producto')], ['Servicios', paquete.componentes.filter(parte => parte.tipo !== 'producto')]];
  const fotos = listaFotos(paquete);
  return <div className="min-w-0 space-y-4 [overflow-wrap:anywhere]">
    <dl className="grid gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))] min-[390px]:grid-cols-2">
      <div><dt className="text-sm">Precio</dt><dd className="font-heading text-2xl font-bold tabular-nums">{formatoCop.format(paquete.precio)}</dd></div>
      <div><dt className="text-sm">Se aparta con la mitad</dt><dd className="font-heading text-2xl font-bold tabular-nums">{formatoCop.format(Math.ceil(paquete.precio / 2))}</dd></div>
    </dl>
    {paquete.descripcion && <p className="whitespace-pre-wrap text-sm">{paquete.descripcion}</p>}
    {grupos.map(([nombre, partes]) => partes.length > 0 && <div key={nombre}><h3 className="font-semibold">{nombre}</h3>
      <ul className="mt-1 space-y-1 text-sm">{partes.map((parte, indice) => <li key={indice}>{parte.cantidad} × {parte.nombre}</li>)}</ul></div>)}
    {fotos.length > 0 && <div><h3 className="font-semibold">Fotos</h3><p className="mt-1 text-sm">{fotos.join(' y ')}. Las descarga cuando termina de pagar.</p></div>}
    {traePrenda(paquete.componentes) && <p className="text-sm text-muted-foreground">Trae prendas: véndelo con tiempo para que Taller las tenga listas.</p>}
    {paquete.vende_portal !== undefined && <p className="text-sm text-muted-foreground">{paquete.vende_portal ? 'El graduando también lo puede comprar en su portal.' : 'Solo se vende con un vendedor.'}</p>}
  </div>;
}

export function TarjetaPaquete({ paquete, acciones, mostrarDescripcion = false, mostrarEstado = true, paraVender = false }) {
  return <Card className="h-full">
    <CardContent className="flex h-full flex-col p-0">
      <header className="space-y-2 rounded-t-lg border-b bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]">
        <div className="flex items-start justify-between gap-2">
          <span className="break-all text-xs font-medium">{paquete.referencia}</span>
          {mostrarEstado && <EstadoPaquete activo={paquete.activo} />}
        </div>
        <h3 className="break-words font-heading font-semibold">{paquete.nombre}</h3>
        <p className="break-words font-heading text-2xl font-bold tabular-nums">{formatoCop.format(paquete.precio)}</p>
        {paraVender && <p className="text-sm">Se aparta con {formatoCop.format(Math.ceil(paquete.precio / 2))}</p>}
      </header>
      <div className="grow space-y-2 p-4">
        {mostrarDescripcion && paquete.descripcion && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{paquete.descripcion}</p>}
        <div>
          <p className="text-sm font-semibold">{paraVender ? 'Qué trae' : 'Componentes'}</p>
          {paquete.componentes.length ? <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
            {paquete.componentes.slice(0, 3).map((componente, indice) =>
              <li key={indice} className="break-words">{componente.cantidad} × {componente.nombre}</li>)}
            {paquete.componentes.length > 3 && <li>+ {paquete.componentes.length - 3} más</li>}
          </ul> : <p className="mt-1 text-sm text-muted-foreground">Sin componentes registrados.</p>}
          {paraVender && listaFotos(paquete).length > 0 && <p className="mt-2 text-sm text-muted-foreground">{listaFotos(paquete).join(' y ')}</p>}
        </div>
      </div>
      <footer className="acciones mt-auto border-t p-3">{acciones}</footer>
    </CardContent>
  </Card>;
}
