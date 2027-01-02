import { useId, useState } from 'react';
import { ArrowLeft, Boxes, ClipboardCheck, ListChecks, Plus, ScrollText, Shirt, TriangleAlert, Wrench } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { nombrePrenda } from './armar-pedido';
import { Avisos, esquemas, motivoClaro } from './bodega-piezas';
import { CatalogoPrendas } from './catalogo-taller';
import { Vacio } from './cliente-pedidos';
import { CANTIDAD_MAXIMA, datosAutorizados, useTaller, validarCantidad } from './cliente-taller';
import { useOperacion } from './escritura-taller';
import { DetalleMovimiento, HistorialBodega } from './historial-taller';
import { Operacion } from './operaciones-taller';
import { AvisoConsulta, Contador, control, enlace, ErrorCampo, etiqueta, primario, secundario, Ventana } from './piezas-taller';
import { contarPrenda } from './tareas-taller';

const plano = texto => texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-CO');
const manejo = prenda => prenda.material ? 'Material: se gasta al trabajar' : prenda.hace ? 'Se hace y se entrega' : prenda.vuelve ? 'Se presta y vuelve' : 'Llega hecha y se entrega';
const SIN_LUGAR = 'Tu cuenta todavía no tiene un lugar de la bodega. Pídele a Administración que te autorice uno.';

// ---------------------------------------------------------------- Prendas guardadas

export function Guardadas({ actorId, buscada, porRecibir, irARecibir, irALista, titulo, submenu }) {
  const consulta = useTaller(actorId, 'bodega', {}, esquemas.bodega);
  const datos = datosAutorizados(consulta);
  const [q, buscar] = useState(buscada);
  const [abierta, abrir] = useState(null);
  const filas = (datos?.data ?? []).filter(prenda => plano(nombrePrenda(prenda)).includes(plano(q.trim())));
  const { visibles, ...paginas } = usePaginas(filas, 10);
  const prenda = datos?.data.find(una => una.articulo_id === abierta);
  const sinLugar = datos?.lugares.length === 0;
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Prendas guardadas" icono={Boxes} ayuda={<AyudaModulo id="guardadas-taller" />} descripcion="Cuántas hay y cuántas ya están pedidas." />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {sinLugar && <p className="rounded-xl bg-aviso-suave p-4 text-base text-aviso">{SIN_LUGAR}</p>}
    {porRecibir > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-info-suave p-4 text-base text-info">
      <span className="aviso-linea">{porRecibir === 1 ? 'Falta que vuelva 1 prenda prestada.' : `Faltan por volver ${porRecibir} prendas prestadas.`}</span>
      <button type="button" className={secundario + ' bg-card text-foreground'} onClick={irARecibir}>Ver cuáles</button></div>}
    {datos && !sinLugar && <>
      {(datos.data.length > 5 || q) && <label className={etiqueta + ' max-w-md'} htmlFor="buscar-guardada">Prenda
        <input id="buscar-guardada" type="search" autoComplete="off" placeholder="Busca por nombre" className={control} value={q} onChange={evento => { buscar(evento.target.value); paginas.cambiar(1); }} /></label>}
      {filas.length === 0 && <Vacio>{q ? 'No hay prendas con ese nombre.' : 'Todavía no hay prendas. Administración las agrega en su Bodega.'}</Vacio>}
      {visibles.length > 0 && <TablaAdaptable amplia etiqueta="Prendas guardadas" columnas={[['Prenda'], ['Guardadas', true], ['Ya pedidas', true], ['Prestadas', true], ['Dañadas', true], ['']]}
        filas={visibles.map(fila => ({ ...fila, clave: fila.articulo_id }))} presentar={fila => [
          <div key="p"><strong className="block text-lg">{nombrePrenda(fila)}</strong><span className="font-normal text-muted-foreground">{manejo(fila)}{!fila.activa && ' · Ya no se usa'}</span>
            {!fila.contada && <span className="mt-1 block"><EstadoOperativo tono="aviso"><TriangleAlert aria-hidden="true" />Falta contar</EstadoOperativo></span>}</div>,
          fila.contada ? <strong key="g" className="text-lg">{fila.guardadas}</strong> : '—', fila.pedidas, fila.prestadas, <span key="d">{fila.danadas}{fila.por_revisar > 0 && <span className="block font-normal text-muted-foreground">y {fila.por_revisar} por revisar</span>}</span>,
          <button key="b" type="button" className={(fila.contada ? secundario : primario) + ' sm:w-full'} aria-label={`${fila.contada ? 'Cambiar' : 'Contar'} ${nombrePrenda(fila)}`} disabled={!fila.activa && !fila.contada} onClick={() => abrir(fila.articulo_id)}>{fila.contada ? 'Cambiar' : 'Contar'}</button>,
        ]} />}
      {filas.length > 10 && <Paginador {...paginas} etiqueta="Páginas de prendas" />}
    </>}
    {datos && <button type="button" className={enlace} onClick={irALista}><ListChecks aria-hidden="true" />Lista de prendas y materiales que se usan</button>}
    {prenda && <Cambiar key={prenda.articulo_id} actorId={actorId} prenda={prenda} cerrar={() => abrir(null)} />}
  </>;
}

/** Una pregunta a la vez: primero qué pasó y después cuántas. */
function Cambiar({ actorId, prenda, cerrar }) {
  const [paso, elegir] = useState(prenda.contada ? '' : 'contar');
  const libres = prenda.lugares.reduce((suma, lugar) => suma + lugar.guardadas - lugar.separadas, 0);
  const opciones = [
    prenda.activa && !prenda.hace && ['llegaron', 'Llegaron más', Plus], ['contar', 'Contar de nuevo', ClipboardCheck],
    prenda.activa && prenda.material && libres > 0 && ['usar', 'Se usó', Shirt], libres > 0 && !prenda.material && ['danar', 'Alguna está dañada', Wrench],
    prenda.contada && ['avisar', 'Avisar que no cuadra', TriangleAlert],
  ].filter(Boolean);
  if (paso) return <Cantidad key={paso} actorId={actorId} prenda={prenda} paso={paso} cerrar={cerrar} />;
  return <Ventana titulo={nombrePrenda(prenda)} descripcion={`${prenda.guardadas === 1 ? 'Hay 1 guardada' : `Hay ${prenda.guardadas} guardadas`}. ¿Qué quieres hacer?`} cerrar={cerrar}>
    <div className="grid gap-3">{opciones.map(([id, nombre, Icono], i) => <button key={id} type="button" className={(i === 0 ? primario : secundario) + ' !min-h-14 sm:w-full'} onClick={() => elegir(id)}><Icono aria-hidden="true" />{nombre}</button>)}</div>
    {prenda.hace && <p className="text-muted-foreground">Las recién hechas se anotan en Producción, con «Anotar terminadas».</p>}
  </Ventana>;
}

/** Cada paso con su pregunta, su ruta y lo que se envía. De dónde llegó o por qué se usó solo se pide cuando hace falta. */
const PASOS = {
  llegaron: { titulo: 'Llegaron más', boton: 'Sumar', pregunta: '¿Cuántas llegaron?', ruta: 'inventario/entradas', nombre: 'entrada', operacion: 'Anotar que llegaron más', motivo: 'Llegaron a la bodega',
    cuerpo: prenda => ({ tipo: prenda.material ? 'material' : 'prendas' }), hecho: 'Se sumó a la bodega', detalle: 'Ya cuenta para usar.' },
  contar: { titulo: 'Contar de nuevo', boton: 'Guardar conteo', pregunta: '¿Cuántas hay de verdad?', cero: true, ruta: 'bodega/conteos', nombre: 'conteo', operacion: 'Contar de nuevo', revision: true, detalle: 'No hubo que cambiar nada.' },
  usar: { titulo: 'Se usó material', boton: 'Guardar', pregunta: '¿Cuánto se usó?', ruta: 'inventario/consumos', nombre: 'consumo', operacion: 'Anotar material usado', revision: true, libres: true, hecho: 'Se usó', detalle: 'Ya no cuenta en la bodega.',
    nota: { titulo: '¿Para qué se usó?', indicacion: 'Escribe para qué se usó', falta: 'Escribe para qué se usó.' } },
  danar: { titulo: 'Alguna está dañada', boton: 'Apartar dañadas', pregunta: '¿Cuántas están dañadas?', ruta: 'inventario/danos', nombre: 'dano', operacion: 'Apartar prendas dañadas', revision: true, libres: true, hecho: 'Se apartó', detalle: 'Queda en Dañadas.',
    nota: { titulo: '¿Qué les pasó?', indicacion: 'Escribe qué les pasó', falta: 'Escribe qué les pasó.' } },
  avisar: { titulo: 'Avisar que no cuadra', boton: 'Avisar a Administración', pregunta: '¿Cuántas de diferencia?', ruta: 'inventario/diferencias', nombre: 'diferencia', operacion: 'Avisar una diferencia', hecho: 'Se avisó una diferencia', detalle: 'La cuenta no cambió. Administración lo revisa.',
    campoNota: 'descripcion', nota: { titulo: '¿Qué no cuadra?', indicacion: 'Escribe qué no cuadra', falta: 'Escribe qué no cuadra.' } },
};

function Cantidad({ actorId, prenda, paso, cerrar }) {
  const base = useId();
  const cual = PASOS[paso];
  // * Contar sirve en cualquier lugar. Lo demás, solo donde ya se contó y, si salen, donde queden sin separar.
  const lugares = prenda.lugares.filter(lugar => paso === 'contar' || (lugar.contada && (!cual.libres || lugar.guardadas > lugar.separadas)));
  const [lugarId, elegirLugar] = useState('');
  const lugar = lugares.find(uno => String(uno.id) === lugarId) ?? lugares.find(uno => uno.contada) ?? lugares[0];
  const [escrita, escribir] = useState(paso === 'contar' ? '' : '1');
  const [nota, anotar] = useState('');
  const [errores, fijarErrores] = useState({});
  const operacion = useOperacion(actorId, `bodega-${prenda.articulo_id}`, cual.nombre, cual.operacion, cerrar);
  const limpiar = () => { fijarErrores({}); operacion.olvidar(); };
  const maximo = cual.libres ? lugar.guardadas - lugar.separadas : CANTIDAD_MAXIMA;
  const descripcion = paso === 'contar' ? (lugar.contada ? `Aquí dice ${lugar.guardadas}. Escribe las que hay de verdad.` : 'Todavía no se ha contado. Cuenta solo las que están buenas.')
    : `${nombrePrenda(prenda)}. ${maximo === 1 && cual.libres ? 'Hay 1' : `Hay ${lugar.guardadas}`} para usar.`;
  return <Operacion titulo={paso === 'contar' ? (lugar.contada ? 'Contar de nuevo: ' : 'Contar: ') + nombrePrenda(prenda) : cual.titulo} descripcion={descripcion} operacion={operacion} cerrar={cerrar} boton={cual.boton} marcados={[]}
    alGuardar={() => {
      const leida = validarCantidad(escrita, { cero: cual.cero, maximo: CANTIDAD_MAXIMA });
      const fallas = {};
      if (leida.error) fallas.cantidad = paso === 'contar' && escrita === '' ? 'Escribe cuántas hay. Si no hay ninguna, escribe 0.' : leida.error;
      else if (cual.libres && leida.valor > maximo) fallas.cantidad = `Solo hay ${maximo} sin separar. Escribe esa cantidad o menos.`;
      else if (paso === 'contar' && leida.valor < lugar.separadas) fallas.cantidad = `Hay ${lugar.separadas} separadas para una ceremonia. El conteo no puede ser menor.`;
      if (cual.nota && nota.trim().length < 3) fallas.nota = cual.nota.falta;
      fijarErrores(fallas);
      if (Object.keys(fallas).length) return;
      operacion.guardar(cual.ruta, { articulo_id: prenda.articulo_id, ubicacion_id: lugar.id, cantidad: leida.valor, ...(cual.revision && lugar.revision !== null ? { revision: lugar.revision } : {}),
        ...(cual.nota ? { [cual.campoNota ?? 'motivo']: nota.trim() } : cual.motivo ? { motivo: cual.motivo } : {}), ...cual.cuerpo?.(prenda) }, { contexto: `${contarPrenda(leida.valor, prenda)} · ${lugar.nombre}`, titulo: cual.hecho && `${cual.hecho}: ${contarPrenda(leida.valor, prenda)}`, detalle: cual.detalle });
    }}>
    {lugares.length > 1 && <label className={etiqueta} htmlFor={base + 'l'}>Lugar
      <select id={base + 'l'} className={control} value={lugar.id} disabled={operacion.bloqueada} onChange={evento => { elegirLugar(evento.target.value); limpiar(); }}>{lugares.map(uno => <option key={uno.id} value={uno.id}>{uno.nombre}{uno.contada ? ` · hay ${uno.guardadas}` : ' · sin contar'}</option>)}</select></label>}
    <Contador id={base + 'c'} nombre={cual.pregunta} valor={escrita} alCambiar={valor => { escribir(valor); limpiar(); }} maximo={cual.libres ? maximo : undefined} cero={cual.cero} error={errores.cantidad} disabled={operacion.bloqueada} />
    {cual.nota && <label className={etiqueta} htmlFor={base + 'n'}>{cual.nota.titulo}
      <input id={base + 'n'} className={control} maxLength={180} autoComplete="off" placeholder={cual.nota.indicacion} value={nota} disabled={operacion.bloqueada} aria-invalid={Boolean(errores.nota)} aria-describedby={base + 'ne'} onChange={evento => { anotar(evento.target.value); limpiar(); }} />
      <ErrorCampo id={base + 'ne'} texto={errores.nota} /></label>}
  </Operacion>;
}

// ---------------------------------------------------------------- Dañadas

/** Las dañadas de cada lugar, con lo que se anotó que les pasó. */
export function Danadas({ actorId, titulo, submenu }) {
  const consulta = useTaller(actorId, 'bodega', {}, esquemas.bodega);
  const avisos = useTaller(actorId, 'inventario/incidencias', {}, esquemas.incidencias);
  const datos = datosAutorizados(consulta);
  const incidencias = datosAutorizados(avisos)?.data ?? [];
  const [abierta, abrir] = useState(null);
  const filas = (datos?.data ?? []).flatMap(prenda => prenda.lugares.flatMap(lugar => [
    lugar.danadas > 0 && { clave: `d${prenda.articulo_id}-${lugar.id}`, prenda, lugar, cantidad: lugar.danadas,
      causas: [...new Set(incidencias.filter(una => una.tipo === 'dano' && una.articulo_id === prenda.articulo_id && una.ubicacion_id === lugar.id).map(una => motivoClaro(una.descripcion)))].slice(0, 3) },
    lugar.por_revisar > 0 && { clave: `r${prenda.articulo_id}-${lugar.id}`, prenda, lugar, cantidad: lugar.por_revisar, revisar: true, causas: [] },
  ].filter(Boolean)));
  const { visibles, ...paginas } = usePaginas(filas, 5);
  const fila = filas.find(una => una.clave === abierta?.clave) ?? abierta?.fila;
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Prendas dañadas" icono={Wrench} ayuda={<AyudaModulo id="danadas-taller" />} descripcion="Decide si ya se arreglaron o si salen de la cuenta." />
    {submenu}
    <AvisoConsulta consulta={consulta} />
    {datos && filas.length === 0 && <Vacio>{datos.lugares.length === 0 ? SIN_LUGAR : 'No hay prendas dañadas.'}</Vacio>}
    {filas.length > 0 && <section aria-label="Prendas dañadas" className="rounded-xl border bg-card text-base"><ul className="divide-y">{visibles.map(una => <li key={una.clave} className="grid items-center gap-3 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <div className="min-w-0"><h3 className="text-lg font-semibold">{contarPrenda(una.cantidad, una.prenda)}{una.revisar && ', por revisar'}</h3>
        {una.causas.length > 0 && <p>{una.causas.join('. ')}</p>}{una.prenda.lugares.length > 1 && <p className="text-muted-foreground">{una.lugar.nombre}</p>}</div>
      <div className="acciones">{una.revisar ? <button type="button" className={primario} aria-label={`Revisar ${nombrePrenda(una.prenda)}`} onClick={() => abrir({ clave: una.clave, fila: una, tipo: 'revisar' })}>Revisar</button> : <>
        <button type="button" className={secundario} aria-label={`Ya se arregló: ${nombrePrenda(una.prenda)}`} onClick={() => abrir({ clave: una.clave, fila: una, tipo: 'arreglo' })}>Ya se arregló</button>
        <button type="button" className={secundario + ' !text-error'} aria-label={`Dar de baja: ${nombrePrenda(una.prenda)}`} onClick={() => abrir({ clave: una.clave, fila: una, tipo: 'baja' })}>Dar de baja</button></>}</div>
    </li>)}</ul>{filas.length > 5 && <div className="border-t p-4"><Paginador {...paginas} etiqueta="Páginas de dañadas" /></div>}</section>}
    {abierta?.tipo === 'revisar' && <Revisar key={abierta.clave} actorId={actorId} fila={fila} cerrar={() => abrir(null)} />}
    {['arreglo', 'baja'].includes(abierta?.tipo) && <Decidir key={abierta.clave + abierta.tipo} actorId={actorId} fila={fila} baja={abierta.tipo === 'baja'} cerrar={() => abrir(null)} />}
  </>;
}

/** «Ya se arregló» vuelve a contar las prendas. «Dar de baja» las saca para siempre: va en rojo. */
function Decidir({ actorId, fila: { prenda, lugar }, baja, cerrar }) {
  const base = useId();
  const [escrita, escribir] = useState(String(lugar.danadas));
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, `danadas-${prenda.articulo_id}-${lugar.id}`, baja ? 'baja' : 'arreglo', baja ? 'Dar de baja' : 'Anotar que ya se arregló', cerrar);
  const numero = validarCantidad(escrita, { maximo: lugar.danadas }).valor;
  const cuantas = numero === null ? 'Las que escribas' : contarPrenda(numero, prenda).replace(/^./u, letra => letra.toLocaleUpperCase('es-CO'));
  const una = numero === 1;
  return <Operacion titulo={baja ? '¿Dar de baja?' : '¿Ya se arregló?'} peligro={baja} operacion={operacion} cerrar={cerrar} boton={baja ? 'Dar de baja' : 'Ya se arregló'} marcados={[]}
    descripcion={baja ? `${cuantas} ${una ? 'sale' : 'salen'} de la cuenta y no ${una ? 'vuelve' : 'vuelven'}. Queda anotado quién lo hizo.` : `${cuantas} ${una ? 'vuelve' : 'vuelven'} a contarse para usar.`}
    alGuardar={() => {
      if (numero === null) return fijarError(Number(escrita) > lugar.danadas ? `Solo hay ${lugar.danadas}. Escribe esa cantidad o menos.` : 'Escribe cuántas.');
      operacion.guardar(baja ? 'bodega/bajas' : 'bodega/arreglos', { articulo_id: prenda.articulo_id, ubicacion_id: lugar.id, revision: lugar.revision, cantidad: numero }, { contexto: `${contarPrenda(numero, prenda)} · ${lugar.nombre}`,
        titulo: `${baja ? 'Se dio de baja' : 'Ya se arregló'}: ${contarPrenda(numero, prenda)}`, detalle: baja ? 'Ya no cuenta en la bodega.' : 'Ya cuenta para usar.' });
    }}>
    {lugar.danadas > 1 && <Contador id={base + 'c'} nombre={baja ? '¿Cuántas salen?' : '¿Cuántas se arreglaron?'} valor={escrita} maximo={lugar.danadas} error={error} disabled={operacion.bloqueada} ayuda={`Hay ${lugar.danadas} dañadas.`}
      alCambiar={valor => { escribir(valor); fijarError(''); operacion.olvidar(); }} />}
  </Operacion>;
}

/** Las que volvieron sin saber cómo estaban. */
function Revisar({ actorId, fila: { prenda, lugar }, cerrar }) {
  const base = useId();
  const [valores, fijar] = useState({ aptas: String(lugar.por_revisar), danadas: '0' });
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, `danadas-${prenda.articulo_id}-${lugar.id}`, 'inspeccion', 'Revisar prendas', cerrar);
  return <Operacion titulo="Revisar prendas" descripcion={`Hay ${contarPrenda(lugar.por_revisar, prenda)} por revisar.`} operacion={operacion} cerrar={cerrar} boton="Guardar" marcados={[]}
    alGuardar={() => {
      const [aptas, danadas] = ['aptas', 'danadas'].map(campo => validarCantidad(valores[campo] || '0', { cero: true }).valor);
      if (aptas === null || danadas === null || aptas + danadas === 0) return fijarError('Escribe cuántas están bien o dañadas.');
      if (aptas + danadas > lugar.por_revisar) return fijarError(`Entre todas no pueden sumar más de ${lugar.por_revisar}.`);
      operacion.guardar('inventario/inspecciones', { articulo_id: prenda.articulo_id, ubicacion_id: lugar.id, revision: lugar.revision, aptas, danadas }, { contexto: `${nombrePrenda(prenda)} · ${lugar.nombre}`, detalle: 'Las que están bien ya cuentan para usar.' });
    }}>
    {[['aptas', 'Están bien'], ['danadas', 'Están dañadas']].map(([campo, nombre]) => <Contador key={campo} id={base + campo} nombre={nombre} valor={valores[campo]} cero maximo={lugar.por_revisar} disabled={operacion.bloqueada}
      alCambiar={valor => { fijar({ ...valores, [campo]: valor }); fijarError(''); operacion.olvidar(); }} />)}
    <ErrorCampo texto={error} />
  </Operacion>;
}

// ---------------------------------------------------------------- Entradas y salidas, y lista de prendas

export function Movimientos({ actorId, filtros, actualizar, titulo, submenu }) {
  const bodega = useTaller(actorId, 'bodega', {}, esquemas.bodega, !filtros.movimiento);
  const avisos = useTaller(actorId, 'inventario/incidencias', {}, esquemas.incidencias, !filtros.movimiento);
  if (filtros.movimiento) return <DetalleMovimiento key={filtros.movimiento} actorId={actorId} titulo={titulo} id={filtros.movimiento} alVolver={() => actualizar({ movimiento: '' })} />;
  return <>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Entradas y salidas" icono={ScrollText} ayuda={<AyudaModulo id="movimientos-taller" />} descripcion="Todo lo que entró, salió o volvió. Lo último sale primero." />
    {submenu}
    <Avisos filas={datosAutorizados(avisos)?.data} id="diferencias" />
    <HistorialBodega actorId={actorId} ubicaciones={datosAutorizados(bodega)?.lugares ?? []} filtros={filtros} actualizar={actualizar} />
  </>;
}

export function ListaDePrendas({ actorId, filtros, actualizar, volver, titulo }) {
  return <>
    <button type="button" className={secundario + ' sm:justify-self-start'} onClick={volver}><ArrowLeft aria-hidden="true" />Volver a Prendas guardadas</button>
    <EncabezadoOperativo nivel={1} referencia={titulo} titulo="Lista de prendas y materiales" icono={ListChecks} ayuda={<AyudaModulo id="lista-prendas-taller" />} descripcion="Las que se pueden pedir para una ceremonia." />
    <CatalogoPrendas actorId={actorId} filtros={filtros} actualizar={actualizar} />
  </>;
}
