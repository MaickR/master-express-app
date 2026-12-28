import { useState } from 'react';
import { AlertTriangle, ChevronDown, Home } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { datosAutorizados } from './cliente-taller';
import { TarjetaCeremonia } from './ceremonias-taller';
import { AvisoConsulta, CifrasPrendas, cifraValida, enFrase, enlace, Plegable, prendas, primarioTarjeta, secundario } from './piezas-taller';

const POR_GRUPO = 3;

const grupos = [
  { tipo: 'terminar', titulo: 'Terminar' },
  { tipo: 'entregar', titulo: 'Entregar o prestar' },
  { tipo: 'recibir', titulo: 'Recibir' },
  { tipo: 'revisar', titulo: 'Revisar' },
];

// * Cada cifra deja a la vista las tareas que la mueven. El total las muestra todas.
const tareasDe = {
  total: () => true,
  por_hacer: tarea => tarea.tipo === 'terminar' && tarea.por_hacer > 0,
  en_elaboracion: tarea => tarea.tipo === 'terminar' && tarea.en_elaboracion > 0,
  listas: tarea => tarea.tipo === 'entregar' && tarea.se_hace,
  ya_hechas: tarea => tarea.tipo === 'entregar' && !tarea.se_hace,
};
const sinTareas = {
  total: 'No tienes nada pendiente por ahora.',
  por_hacer: 'No hay prendas sin empezar.',
  en_elaboracion: 'No hay prendas empezadas sin terminar.',
  listas: 'No hay prendas terminadas por entregar ahora.',
  ya_hechas: 'No hay prendas de la bodega por prestar o entregar ahora.',
};

function empezadas(cantidad) {
  return cantidad === 1 ? '1 ya está empezada' : `${cantidad} ya están empezadas`;
}

/** Título, explicación y botón de una tarea según el paso exacto que sigue. */
function textosDe(tarea) {
  const nombre = enFrase(tarea.articulo);
  const { cantidad } = tarea;
  switch (tarea.paso) {
    case 'empezar': return {
      titulo: `${tarea.se_hace ? 'Terminar' : 'Alistar'} ${nombre}`, boton: 'Anotar que empecé',
      texto: `${cantidad === 1 ? 'Falta 1' : `Faltan ${cantidad}`} y ninguna está empezada.`,
    };
    case 'terminar': return {
      titulo: `${tarea.se_hace ? 'Terminar' : 'Alistar'} ${nombre}`, boton: 'Anotar las que terminé',
      texto: tarea.por_hacer > 0 ? `Faltan ${cantidad}: ${empezadas(tarea.en_elaboracion)}.` : cantidad === 1 ? 'Falta 1 y ya está empezada.' : `Faltan ${cantidad} y todas están empezadas.`,
    };
    case 'entregar': return {
      titulo: `${tarea.se_presta ? 'Prestar' : 'Entregar'} ${nombre}`, boton: cantidad === 1 ? (tarea.se_presta ? 'Prestarla' : 'Entregarla') : tarea.se_presta ? 'Prestarlas' : 'Entregarlas',
      texto: tarea.se_hace ? `${cantidad === 1 ? 'Hay 1 terminada que ya puede' : `Hay ${cantidad} terminadas que ya pueden`} salir para la ceremonia.`
        : `${cantidad === 1 ? 'Hay 1 en la bodega que ya puede' : `Hay ${cantidad} en la bodega que ya pueden`} salir para la ceremonia.`,
    };
    case 'contar': return {
      titulo: `Contar ${nombre}`, boton: 'Contarlas',
      texto: `Antes de ${tarea.se_presta ? 'prestar' : 'entregar'} ${prendas(cantidad)}, falta contar cuántas hay guardadas.`,
    };
    case 'faltan': return {
      titulo: `${tarea.se_presta ? 'Prestar' : 'Entregar'} ${nombre}`, boton: 'Ver qué falta',
      texto: tarea.se_hace ? `${cantidad === 1 ? 'Hay 1 terminada, pero todavía no puede' : `Hay ${cantidad} terminadas, pero todavía no pueden`} salir para la ceremonia.`
        : `${cantidad === 1 ? 'Falta 1' : `Faltan ${cantidad}`} por ${tarea.se_presta ? 'prestar' : 'entregar'} y ahora no hay en la bodega para sacar.`,
    };
    case 'recibir': return {
      titulo: `Recibir ${nombre}`, boton: 'Recibir',
      texto: `${prendas(cantidad)} por recibir ${tarea.persona ? `de ${tarea.persona}` : `del grupo de «${tarea.finalidad}»`}.`,
    };
    case 'decidir': return { titulo: `Decidir ${nombre}`, boton: 'Decidir', texto: tarea.motivo };
    default: return { titulo: `Algo cambió: ${nombre}`, boton: 'Ver qué cambió', texto: tarea.motivo };
  }
}

function cuando(tarea) {
  const fecha = fechaColombiana(tarea.fecha);
  return { plazo: `Para el ${fecha}`, ceremonia: `La ceremonia es el ${fecha}`, desde: `Se prestó el ${fecha}` }[tarea.fecha_tipo];
}

function urgencia(tarea, hoy) {
  if (!tarea.urgente || tarea.tipo === 'revisar') return null;
  if (tarea.fecha < hoy) return 'Ya pasó la fecha';
  if (tarea.fecha === hoy) return 'Es para hoy';
  return 'Puede no alcanzar el tiempo';
}

// * Una ceremonia puede pedir la misma prenda dos veces: sin el nombre del pedido las tarjetas serían iguales.
const mismaPrenda = tarea => [tarea.tipo, tarea.articulo, tarea.ceremonia_id].join('|');
function tareasRepetidas(tareas) {
  const vistas = new Map();
  for (const tarea of tareas) vistas.set(mismaPrenda(tarea), (vistas.get(mismaPrenda(tarea)) ?? new Set()).add(tarea.renglon_id));
  return tarea => vistas.get(mismaPrenda(tarea)).size > 1;
}

function TarjetaTarea({ tarea, hoy, repetida, alAbrir }) {
  const { titulo, texto, boton } = textosDe(tarea);
  const prisa = urgencia(tarea, hoy);
  // * Al recibir de un grupo, el texto ya nombra el pedido.
  const pedido = repetida && !(tarea.paso === 'recibir' && !tarea.persona) ? tarea.finalidad : '';
  return <article className={'aparece flex h-full flex-col gap-3 rounded-xl border bg-card p-4 ' + (prisa ? 'border-aviso' : '')}>
    <EncabezadoTarjeta className={prisa ? 'max-sm:flex-col-reverse' : ''} estado={prisa && <EstadoOperativo tono="aviso">{prisa}</EstadoOperativo>}>
      <h3 className="font-heading text-lg font-semibold">{titulo}</h3>
    </EncabezadoTarjeta>
    <p className="text-base">{texto}</p>
    <div className="grid gap-1 text-base text-muted-foreground">
      <p className="font-semibold text-foreground">{cuando(tarea)}</p>
      {pedido && <p className="break-words text-foreground">{pedido}</p>}
      <p className="break-words">{[tarea.ceremonia, tarea.institucion].filter(Boolean).join(' · ')}</p>
    </div>
    <div className="mt-auto pt-1">
      <button type="button" className={primarioTarjeta} aria-label={`${boton}: ${[tarea.articulo, repetida && tarea.finalidad, tarea.ceremonia].filter(Boolean).join(', ')}`} onClick={() => alAbrir(tarea)}>{boton}</button>
    </div>
  </article>;
}

function GrupoTareas({ grupo, tareas, hoy, alAbrir }) {
  const [visibles, mostrar] = useState(POR_GRUPO);
  if (tareas.length === 0) return null;
  const repetida = tareasRepetidas(tareas);
  const quedan = tareas.length - visibles;
  return <section className="grid gap-3" aria-labelledby={'tareas-' + grupo.tipo}>
    <h3 id={'tareas-' + grupo.tipo} className="text-lg font-semibold">{grupo.titulo} ({tareas.length})</h3>
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{tareas.slice(0, visibles).map(tarea => <li key={tarea.clave}>
      <TarjetaTarea tarea={tarea} hoy={hoy} repetida={repetida(tarea)} alAbrir={alAbrir} />
    </li>)}</ul>
    {quedan > 0 && <button type="button" className={secundario + ' sm:justify-self-start'} onClick={() => mostrar(visibles + 6)}>
      <ChevronDown aria-hidden="true" />Ver más ({quedan})
    </button>}
  </section>;
}

/** Ceremonias que ya pasaron con prendas sin terminar: qué quedó y dónde. No suman en las cifras. */
function CeremoniasPasadas({ pasadas, alAbrirTrabajo }) {
  const cuantas = pasadas.ceremonias.length;
  if (cuantas === 0) return null;
  return <details className="plegable !border-aviso !bg-aviso-suave">
    <summary>
      <span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-5 shrink-0 text-aviso" aria-hidden="true" />
        <span>{cuantas === 1 ? '1 ceremonia ya pasó' : `${cuantas} ceremonias ya pasaron`} y {pasadas.prendas === 1 ? 'quedó 1 prenda' : `quedaron ${pasadas.prendas} prendas`} sin terminar</span></span>
      <ChevronDown aria-hidden="true" />
    </summary>
    <div className="grid gap-3">
      <p className="text-base">Estas prendas no suman en las cifras de arriba.</p>
      {pasadas.ceremonias.map(ceremonia => <section key={ceremonia.id} className="grid gap-3 rounded-lg border bg-card p-4">
        <div>
          <h3 className="text-lg font-semibold">{ceremonia.nombre}</h3>
          <p className="text-base text-muted-foreground">{ceremonia.institucion} · Fue el {fechaColombiana(ceremonia.fecha)}</p>
        </div>
        <ul className="grid gap-3">{ceremonia.trabajos.map(trabajo => <li key={trabajo.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <span className="min-w-[min(100%,14rem)] flex-1 text-base"><strong>{trabajo.articulo}</strong>: {trabajo.pendientes === 1 ? 'quedó 1' : `quedaron ${trabajo.pendientes}`} sin terminar de {trabajo.confirmadas}.</span>
          <button type="button" className={secundario} aria-label={`Ver ${trabajo.articulo} de ${ceremonia.nombre}`} onClick={() => alAbrirTrabajo(trabajo.id)}>Ver</button>
        </li>)}</ul>
      </section>)}
    </div>
  </details>;
}

const nombreCifra = { total: '', por_hacer: 'sin empezar', en_elaboracion: 'empezadas', listas: 'terminadas', ya_hechas: 'que ya vienen hechas' };

/** Primero cuántas prendas hay y después qué hacer, con un botón al formulario exacto. */
export function HoyTaller({ identidad, consulta, titulo, cifra, ir, actualizar }) {
  const datos = datosAutorizados(consulta);
  const produccion = datos?.produccion;
  const actual = cifraValida(cifra);
  const tareas = produccion?.tareas.filter(tareasDe[actual]) ?? [];
  const abrirTrabajo = (trabajo, paso = '') => ir({ seccion: 'produccion', trabajo, paso, desde: 'hoy', cifra });
  function abrirTarea(tarea) {
    if (tarea.paso === 'recibir') return ir({ seccion: 'inventario', ubicacion: tarea.ubicacion_id, recibir: tarea.custodia_id });
    if (tarea.paso === 'decidir') return ir({ seccion: 'ceremonias', ceremonia: tarea.ceremonia_id, abrir: tarea.renglon_id });
    if (['entregar', 'contar', 'faltan'].includes(tarea.paso)) {
      return ir({ seccion: 'ceremonias', ceremonia: tarea.ceremonia_id, parte: 'prendas', abrir: tarea.renglon_id, paso: tarea.paso });
    }
    return abrirTrabajo(tarea.renglon_id, tarea.paso);
  }
  const conPrendas = produccion?.por_ceremonia.filter(ceremonia => ceremonia[actual] > 0) ?? [];
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo={`Hola, ${identidad.nombre.trim().split(/\s+/)[0]}`} icono={Home} ayuda={<AyudaModulo id="panel-taller" />}
      descripcion={datos ? `Hoy es ${fechaColombiana(datos.hoy)}. Esto es lo que hay en el Taller.` : 'Esto es lo que hay en el Taller.'} />
    <AvisoConsulta consulta={consulta} />
    {datos?.ambito === 'vacio' && <p className="rounded-xl border bg-card p-4 text-base">Todavía no tienes ceremonias. Pide a Administración que te dé la ceremonia en la que vas a trabajar.</p>}
    {datos?.ambito === 'con_ceremonias' && <>
      <CifrasPrendas datos={produccion.prendas} actual={actual} alElegir={id => actualizar({ cifra: id === 'total' ? '' : id })} ambito="para tus ceremonias de hoy y las que vienen" />
      {conPrendas.length > 0 && <Plegable titulo="En qué ceremonias están">
        <ul key={actual} className="aparece grid gap-3">{conPrendas.map(ceremonia => <li key={ceremonia.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="min-w-[min(100%,14rem)] flex-1 text-base">
            <p className="font-semibold">{ceremonia.nombre}</p>
            <p className="text-muted-foreground">{ceremonia.institucion} · {fechaColombiana(ceremonia.fecha)}</p>
            <p>{prendas(ceremonia[actual])} {nombreCifra[actual]}</p>
          </div>
          <button type="button" className={secundario} aria-label={'Ver las prendas de ' + ceremonia.nombre} onClick={() => ir({ seccion: 'ceremonias', ceremonia: ceremonia.id, cifra })}>Ver</button>
        </li>)}</ul>
      </Plegable>}
      <CeremoniasPasadas pasadas={produccion.pasadas} alAbrirTrabajo={id => abrirTrabajo(id)} />
      <section key={actual} className="aparece grid gap-4 pt-2" aria-labelledby="titulo-tareas">
        <h2 id="titulo-tareas" className="font-heading text-xl font-semibold">Lo que tienes que hacer</h2>
        {tareas.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">{sinTareas[actual]}</p>}
        {grupos.map(grupo => <GrupoTareas key={grupo.tipo} grupo={grupo} hoy={datos.hoy} alAbrir={abrirTarea} tareas={tareas.filter(tarea => tarea.tipo === grupo.tipo)} />)}
      </section>
      {(produccion.con_riesgo > 0 || produccion.sin_estimacion > 0) && <div className="grid gap-2">
        {produccion.con_riesgo > 0 && <button type="button" className={enlace} onClick={() => ir({ seccion: 'produccion', vista: 'riesgo' })}>
          {produccion.con_riesgo === 1 ? 'Hay 1 trabajo que puede no alcanzar el tiempo' : `Hay ${produccion.con_riesgo} trabajos que pueden no alcanzar el tiempo`}</button>}
        {produccion.sin_estimacion > 0 && <button type="button" className={enlace} onClick={() => ir({ seccion: 'produccion', vista: 'sin_estimacion' })}>
          {produccion.sin_estimacion === 1 ? 'Falta calcular el tiempo de 1 trabajo' : `Falta calcular el tiempo de ${produccion.sin_estimacion} trabajos`}</button>}
      </div>}
      <h2 className="pt-2 font-heading text-xl font-semibold">Próximas ceremonias</h2>
      {datos.ceremonias.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">No hay ceremonias próximas. En Ceremonias puedes ver las que ya pasaron y las canceladas.</p>}
      <div className="grid gap-3 lg:grid-cols-2">{datos.ceremonias.map(item => <TarjetaCeremonia key={item.id} fila={item} alAbrir={id => ir({ seccion: 'ceremonias', ceremonia: id })} />)}</div>
      {datos.hay_mas && <button type="button" className={enlace} onClick={() => ir({ seccion: 'ceremonias' })}>Ver todas las ceremonias</button>}
    </>}
  </>;
}
