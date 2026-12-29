import type { ResultadoFila } from './portal-contrato';

type Revisada = { fila: { posicion: number }; resultado: Pick<ResultadoFila, 'en_otra' | 'opciones'> };
type EnOtra = { /** Filas por decidir que ya aparecen en otra ceremonia. */ total: number; /** Las que se pueden decidir de una vez. */ juntas: number[]; comprometidas: number; porNombre: number; otras: number };

/** Separa lo que se puede decidir para todas de lo que se mira una por una. Laravel dice cuál es cuál. */
export function enOtraCeremonia(revisadas: readonly Revisada[]): EnOtra {
  const pendientes = revisadas.filter(({ resultado }) => resultado.en_otra && resultado.opciones.length > 0);
  const cuantas = (...clases: string[]) => pendientes.filter(({ resultado }) => clases.includes(resultado.en_otra ?? '')).length;
  return {
    total: pendientes.length, juntas: pendientes.filter(({ resultado }) => resultado.en_otra === 'mover').map(({ fila }) => fila.posicion),
    comprometidas: cuantas('comprometida'), porNombre: cuantas('nombre'), otras: cuantas('varias', 'sede'),
  };
}

/** Cuántas quedan fuera de la decisión para todas, y por qué. */
export function fueraDelGrupo({ comprometidas, porNombre, otras }: Pick<EnOtra, 'comprometidas' | 'porNombre' | 'otras'>): string[] {
  const quedan = (cuantas: number) => cuantas === 1 ? 'Una persona queda' : `${cuantas} personas quedan`;
  return [
    comprometidas > 0 && `${quedan(comprometidas)} fuera porque ya ${comprometidas === 1 ? 'tiene' : 'tienen'} venta, prendas o cuenta. Para cambiar su ceremonia, pídelo desde su ficha.`,
    porNombre > 0 && `${quedan(porNombre)} fuera porque solo coincide el nombre: ${porNombre === 1 ? 'puede' : 'pueden'} ser otra persona.`,
    otras > 0 && `${quedan(otras)} fuera porque ${otras === 1 ? 'está' : 'están'} en varias ceremonias o en otra sede.`,
  ].filter((texto): texto is string => Boolean(texto));
}
