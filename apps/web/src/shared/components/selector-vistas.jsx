import { cn } from '@/shared/lib/utils';

/**
 * Vistas o filtros excluyentes de una misma pantalla, con el aspecto de las pestañas.
 * modo «vista» cambia de apartado y usa aria-current. modo «filtro» acota la lista y usa aria-pressed.
 */
export function SelectorVistas({ etiqueta, opciones, actual, alElegir, modo = 'filtro', className }) {
  const Contenedor = modo === 'vista' ? 'nav' : 'div';
  return <Contenedor role={modo === 'vista' ? undefined : 'group'} aria-label={etiqueta} className={cn('pestanas', className)}>
    {opciones.map(({ id, nombre, icono: Icono }) => <button key={id || 'todo'} type="button" className="pestana"
      {...(modo === 'vista' ? { 'aria-current': id === actual ? 'page' : undefined } : { 'aria-pressed': id === actual })}
      onClick={() => alElegir(id)}><Icono aria-hidden="true" />{nombre}</button>)}
  </Contenedor>;
}
