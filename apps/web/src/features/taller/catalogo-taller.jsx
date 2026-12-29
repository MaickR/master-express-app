import { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { datosAutorizados, useTaller } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { AvisoConsulta, control, enFrase, ErrorCampo, etiqueta, Guardado, nombreCampo, OpcionesClaras, primario, primarioTarjeta, secundario, secundarioTarjeta } from './piezas-taller';

const modalidades = [
  ['elaborado', 'Se hace en el Taller', 'Es igual para todos. Por ejemplo, estolas de un mismo color.'],
  ['personalizado', 'Se hace para una persona', 'Lleva su nombre, su talla o su bordado.'],
  ['reutilizable', 'Se presta', 'Sale para la ceremonia y tiene que volver. Por ejemplo, las togas.'],
  ['terminado', 'Llega hecha', 'Se compra lista y se entrega. No vuelve.'],
  ['consumible', 'Es material', 'Se gasta al trabajar. Por ejemplo, hilo o botones.'],
];
const nombreModalidad = Object.fromEntries(modalidades.map(([valor, nombre]) => [valor, nombre]));

const datosPrenda = [['color', 'Azul, blanco…'], ['talla', 'S, M, L…'], ['medida_prenda', 'Largo o ancho'], ['bordado', 'Lo que va bordado'], ['texto', 'Una frase o un año']];

// ---------------------------------------------------------------- Lista de prendas

function FilaPrenda({ actorId, articulo }) {
  const { activo } = articulo;
  const escritura = useEscritura(actorId, 'articulo-' + articulo.id, 'estado', activo ? 'Dejar de usar una prenda' : 'Volver a usar una prenda');
  return <article className="flex h-full flex-col gap-3 rounded-xl border bg-card p-4 text-base">
    <EncabezadoTarjeta estado={<EstadoOperativo tono={activo ? 'exito' : 'neutro'}>{activo ? 'Se usa' : 'Ya no se usa'}</EstadoOperativo>}>
      <h2 className="break-words font-heading text-lg font-semibold">{[articulo.nombre, articulo.variante].filter(Boolean).join(' · ')}</h2>
      <p className="break-words text-muted-foreground">{articulo.referencia}</p>
    </EncabezadoTarjeta>
    <p>{[nombreModalidad[articulo.modalidad], articulo.unidad !== 'pieza' && `se mide en ${articulo.unidad}`].filter(Boolean).join(' · ')}</p>
    {articulo.campos.length > 0 && <p>Se anota: {articulo.campos.map(campo => nombreCampo(campo).toLocaleLowerCase('es-CO')).join(', ')}</p>}
    <Guardado escritura={escritura} />
    <Recuperacion escritura={escritura} />
    <div className="mt-auto"><button type="button" className={secundarioTarjeta} disabled={escritura.ocupada} aria-label={(activo ? 'Dejar de usar ' : 'Volver a usar ') + articulo.nombre}
      onClick={() => void escritura.enviar.mutate({ ruta: '/api/taller/articulos/' + articulo.id + '/estado', cuerpo: { revision: articulo.revision, activo: !activo }, contexto: resumirContexto(articulo.nombre, articulo.referencia),
        titulo: `${activo ? 'Se dejó de usar' : 'Se vuelve a usar'} ${enFrase([articulo.nombre, articulo.variante].filter(Boolean).join(' '))}`, detalle: activo ? 'Ya no se puede pedir en una ceremonia.' : 'Ya se puede pedir en una ceremonia.' })}>
      {escritura.ocupada ? 'Guardando…' : activo ? 'Dejar de usar' : 'Volver a usar'}</button></div>
  </article>;
}

/** Las prendas y los materiales que se pueden pedir en una ceremonia. Lo que deja de usarse conserva su historial. */
export function CatalogoPrendas({ actorId, filtros, actualizar }) {
  const consulta = useTaller(actorId, 'articulos', { q: filtros.q, estado: 'todos', page: filtros.pagina || '1' }, true);
  const [creando, fijarCreando] = useState(false);
  const datos = datosAutorizados(consulta);
  return <>
    <button type="button" className={(creando ? secundario : primario) + ' max-sm:w-full sm:justify-self-start'} aria-expanded={creando} onClick={() => fijarCreando(valor => !valor)}>
      {!creando && <Plus aria-hidden="true" />}{creando ? 'Cerrar' : 'Prenda nueva'}</button>
    <PrendaNueva actorId={actorId} abierto={creando} alGuardar={() => fijarCreando(false)} />
    <form className="grid items-end gap-4 rounded-xl border bg-card p-4 sm:grid-cols-[1fr_auto]" onSubmit={evento => { evento.preventDefault(); actualizar({ q: String(new FormData(evento.currentTarget).get('q') ?? '').trim(), pagina: '' }); }}>
      <label className={etiqueta} htmlFor="buscar-articulo">Nombre o código
        <input id="buscar-articulo" name="q" type="search" placeholder="Busca por nombre o código" defaultValue={filtros.q} className={control} autoComplete="off" /></label>
      <button type="submit" className={secundario + ' max-sm:w-full'}>Buscar</button>
    </form>
    <AvisoConsulta consulta={consulta} />
    {datos?.data.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">{filtros.q ? 'No hay prendas con ese nombre.' : 'Todavía no hay prendas. Toca «Prenda nueva» para agregar la primera.'}</p>}
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{datos?.data.map(articulo => <li key={articulo.id}><FilaPrenda actorId={actorId} articulo={articulo} /></li>)}</ul>
    {datos?.last_page > 1 && <Paginador pagina={datos.current_page} ultima={datos.last_page} total={datos.total} desde={datos.from} hasta={datos.to} ocupado={consulta.isFetching} etiqueta="Páginas de prendas" cambiar={pagina => actualizar({ pagina: pagina <= 1 ? '' : pagina })} />}
  </>;
}

// ---------------------------------------------------------------- Prenda nueva

const camposNuevos = [
  { nombre: 'nombre', titulo: 'Nombre', indicacion: 'Escribe el nombre', ayuda: 'Como la llaman en el Taller.', maximo: 120, falta: 'Escribe el nombre.' },
  { nombre: 'variante', titulo: 'Cuál es (opcional)', indicacion: 'Escribe el color o la talla', ayuda: 'Para distinguirla de otras con el mismo nombre.', maximo: 80 },
  { nombre: 'referencia', titulo: 'Código', indicacion: 'Escribe un código corto', ayuda: 'Un código corto que inventas tú. Solo se puede repetir si cambia «Cuál es».', maximo: 40, falta: 'Escribe un código corto.' },
  { nombre: 'unidad', titulo: 'Cómo se cuenta', indicacion: 'Escribe cómo se cuenta', ayuda: 'Deja «pieza» si se cuenta de a una. La bodega solo lleva la cuenta de piezas.', maximo: 24, inicial: 'pieza', falta: 'Escribe cómo se cuenta. Casi siempre es pieza.' },
];
const servidorDe = { unidad: 'unidad_base' };

function PrendaNueva({ actorId, abierto, alGuardar }) {
  const escritura = useEscritura(actorId, 'catalogo', 'crear', 'Agregar una prenda nueva');
  const [modalidad, fijarModalidad] = useState('');
  const [errores, fijarErrores] = useState({});
  const formulario = useRef(null);
  useEffect(() => { if (abierto) formulario.current?.querySelector('input')?.focus(); }, [abierto]);
  useEffect(() => { if (escritura.recibo) { formulario.current?.reset(); fijarModalidad(''); fijarErrores({}); alGuardar(); } }, [escritura.recibo]);
  const errorDe = campo => errores[campo] || escritura.campos?.[servidorDe[campo] ?? campo] || '';
  const olvidar = campo => { fijarErrores(actual => ({ ...actual, [campo]: '' })); escritura.olvidar(); };
  // * Cerrado se oculta sin desmontarse: lo escrito y la recuperación de un envío dudoso se conservan.
  return <>
    <Guardado escritura={escritura} />
    <form ref={formulario} noValidate aria-busy={escritura.ocupada} className={(abierto || escritura.incierta ? 'grid' : 'hidden') + ' gap-6 rounded-xl border-2 border-primary/40 bg-card p-4 sm:p-5' + (abierto ? ' aparece' : '')} onSubmit={evento => {
      evento.preventDefault();
      if (escritura.ocupada) return;
      const datos = new FormData(evento.currentTarget);
      const leer = campo => String(datos.get(campo) ?? '').trim();
      const nuevos = Object.fromEntries(camposNuevos.filter(({ nombre, falta }) => falta && !leer(nombre)).map(({ nombre, falta }) => [nombre, falta]));
      if (!modalidad) nuevos.modalidad = 'Elige una opción.';
      fijarErrores(nuevos);
      const primero = Object.keys(nuevos)[0];
      if (primero) { evento.currentTarget.querySelector(`[name="${primero}"]`)?.focus(); return; }
      void escritura.enviar.mutate({ ruta: '/api/taller/articulos', cuerpo: {
        nombre: leer('nombre'), referencia: leer('referencia'), variante: leer('variante'), unidad_base: leer('unidad'), modalidad, campos: datosPrenda.map(([campo]) => campo).filter(campo => datos.get(campo) === 'on'),
      }, contexto: resumirContexto(leer('nombre'), leer('referencia')),
        titulo: `Se agregó «${[leer('nombre'), leer('variante')].filter(Boolean).join(' ')}» a la lista`, detalle: 'Ya se puede pedir en una ceremonia.' });
    }}>
      <h2 className="font-heading text-xl font-semibold">Prenda nueva</h2>
      <div className="grid gap-5 lg:grid-cols-2">{camposNuevos.map(({ nombre, titulo, indicacion, ayuda, maximo, inicial }) => <label key={nombre} className={etiqueta + ' content-start'} htmlFor={nombre + '-articulo'}>{titulo}
        <input id={nombre + '-articulo'} name={nombre} placeholder={indicacion} defaultValue={inicial} maxLength={maximo} autoComplete="off" className={control} aria-invalid={Boolean(errorDe(nombre))} aria-describedby={'ayuda-' + nombre} onChange={() => olvidar(nombre)} />
        <span id={'ayuda-' + nombre} className="font-normal text-muted-foreground">{errorDe(nombre) ? <ErrorCampo texto={errorDe(nombre)} /> : ayuda}</span>
      </label>)}</div>
      <OpcionesClaras id="modalidad-articulo" nombre="modalidad" titulo="¿Cómo se maneja?" opciones={modalidades} valor={modalidad} error={errorDe('modalidad')} className="lg:grid-cols-2"
        alCambiar={valor => { fijarModalidad(valor); olvidar('modalidad'); }} />
      <fieldset><legend className="mb-1 text-base font-semibold">¿Qué se anota de cada una? (opcional)</legend>
        <p className="mb-3 text-base text-muted-foreground">Marca solo lo que cambia de una ceremonia a otra.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{datosPrenda.map(([campo, explica]) => <label key={campo} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-3 text-base transition duration-150 hover:bg-muted">
          <input type="checkbox" name={campo} className="size-6 accent-primary shrink-0" /><span><strong className="block">{nombreCampo(campo)}</strong><span className="block text-muted-foreground">{explica}</span></span>
        </label>)}</div>
      </fieldset>
      <button type="submit" className={primarioTarjeta} disabled={escritura.ocupada}>{escritura.ocupada ? 'Guardando…' : 'Guardar la prenda'}</button>
      <Recuperacion escritura={escritura} marcados={['nombre', 'variante', 'referencia', 'unidad_base', 'modalidad']} />
    </form>
  </>;
}
