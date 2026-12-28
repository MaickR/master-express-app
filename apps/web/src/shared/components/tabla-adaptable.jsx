import { Fragment } from 'react';
import { cn } from '@/shared/lib/utils';

// ! Las clases se escriben completas: Tailwind no genera las que se arman al ejecutar.
const tabla = {
  marco: 'block w-full text-sm min-[922px]:[@container(min-width:45rem)]:table min-[922px]:[@container(min-width:45rem)]:table-auto min-[922px]:[@container(min-width:45rem)]:border-separate min-[922px]:[@container(min-width:45rem)]:border-spacing-0 min-[922px]:[@container(min-width:45rem)]:rounded-xl min-[922px]:[@container(min-width:45rem)]:border min-[922px]:[@container(min-width:45rem)]:bg-card',
  cabecera: 'hidden text-xs text-muted-foreground min-[922px]:[@container(min-width:45rem)]:table-header-group',
  // * Con ancho de escritorio el encabezado queda fijo bajo la barra del panel al bajar.
  titulo: 'bg-muted p-3 text-center align-middle font-semibold first:rounded-tl-xl last:rounded-tr-xl min-[1280px]:sticky min-[1280px]:top-16 min-[1280px]:z-10',
  cuerpo: 'grid gap-3 min-[922px]:[@container(min-width:45rem)]:table-row-group',
  // * En tarjeta, cada dato ocupa una línea: nombre a la izquierda y valor a la derecha.
  fila: 'grid gap-y-3 rounded-xl border bg-card p-4 transition-colors duration-150 min-[922px]:[@container(min-width:45rem)]:table-row min-[922px]:[@container(min-width:45rem)]:border-0 min-[922px]:[@container(min-width:45rem)]:hover:bg-muted/40',
  celda: 'flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-left min-[922px]:[@container(min-width:45rem)]:table-cell min-[922px]:[@container(min-width:45rem)]:border-t min-[922px]:[@container(min-width:45rem)]:px-3 min-[922px]:[@container(min-width:45rem)]:py-3 min-[922px]:[@container(min-width:45rem)]:text-center min-[922px]:[@container(min-width:45rem)]:align-middle',
  numero: 'font-semibold tabular-nums',
  valor: 'text-right min-[922px]:[@container(min-width:45rem)]:text-center',
  rotulo: 'text-xs font-normal text-muted-foreground min-[922px]:[@container(min-width:45rem)]:hidden',
  filaDetalle: 'block min-[922px]:[@container(min-width:45rem)]:table-row',
  celdaDetalle: 'block min-[922px]:[@container(min-width:45rem)]:table-cell min-[922px]:[@container(min-width:45rem)]:border-t min-[922px]:[@container(min-width:45rem)]:p-3',
};

/**
 * Tabla con encabezados y valores centrados. Si no cabe, cada fila pasa a tarjeta con el nombre de cada dato.
 * amplia: letra de 16 px en todas las celdas, para las pantallas de Taller.
 * columnas: [nombre, esCifra]. filas: con clave. presentar devuelve un valor por columna. detalle abre un panel bajo su fila.
 */
export function TablaAdaptable({ etiqueta, columnas, filas, presentar, detalle, amplia = false }) {
  return <div className="max-w-full overflow-x-auto [container-type:inline-size] min-[1280px]:overflow-visible">
    <table aria-label={etiqueta} className={cn(tabla.marco, amplia && 'text-base')}>
      <thead className={cn(tabla.cabecera, amplia && 'text-sm')}>
        <tr>{columnas.map(([nombre]) => <th key={nombre} scope="col" className={tabla.titulo}>{nombre || <span className="sr-only">Acción</span>}</th>)}</tr>
      </thead>
      <tbody className={tabla.cuerpo}>{filas.map(fila => {
        const desplegado = detalle?.(fila);
        return <Fragment key={fila.clave}>
          <tr className={tabla.fila}>
            {presentar(fila).map((valor, i) => <td key={columnas[i][0]} className={cn(tabla.celda, columnas[i][1] && tabla.numero)}>
              {columnas[i][0] && i > 0 && <span className={cn(tabla.rotulo, amplia && 'text-base')} aria-hidden="true">{columnas[i][0]}</span>}
              <div className={cn('min-w-0 break-words', !columnas[i][0] ? 'w-full' : i > 0 && tabla.valor)}>{valor}</div>
            </td>)}
          </tr>
          {desplegado && <tr className={tabla.filaDetalle}><td colSpan={columnas.length} className={tabla.celdaDetalle}>{desplegado}</td></tr>}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}
