import { useEffect, useId, useState } from 'react';
import { ArrowLeft, CircleCheck, ClipboardList, ListOrdered, Scissors, TriangleAlert, Users } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { CampoCantidad } from '@/shared/components/campo-numerico';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Paginador, usePaginas } from '@/shared/components/paginador';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { cn } from '@/shared/lib/utils';
import {
  abrirBorrador, agrupar, compradores, cuerpoDelPedido, enLista, familiasDeInicio, filtrar, fraseFaltan, marcarUna, marcarVarias, mismoPedido, nombrePrenda,
  puedeMarcarse, resumir, totales, yaSalio,
} from './armar-pedido';
import { contratos, FalloAlGuardar, useAdminTaller, useGuardar } from './cliente-pedidos';
import { AvisoConsulta, control, enFrase, ErrorCampo, enlace, etiqueta, primario, secundario } from './piezas-taller';

// * Lo marcado y sin guardar sigue ahí si la persona va a otra pantalla y vuelve. Vive en la pestaña y es de la cuenta que lo marcó.
const borradores = new Map();
const TITULOS = { por_confirmar: 'Falta confirmar su registro', repetida: 'Hay dos personas con este nombre: pide las suyas por cantidad' };
const aviso = 'flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-base ';

export function PedirPrendas({ actorId, ceremoniaId, volver, irABodega }) {
  const consulta = useAdminTaller(actorId, 'pedidos/' + ceremoniaId, contratos.detalle);
  const { datos } = consulta;
  return <>
    <button type="button" className={secundario + ' sm:justify-self-start'} onClick={() => volver()}><ArrowLeft aria-hidden="true" />Volver a Pedidos</button>
    {!datos && <EncabezadoOperativo nivel={1} titulo="Pedido de prendas" icono={ClipboardList} descripcion="Qué prendas lleva la ceremonia." />}
    <AvisoConsulta consulta={consulta} noExiste="Esta ceremonia ya no existe. Vuelve a Pedidos." />
    {datos && <Armar actorId={actorId} detalle={datos} volver={volver} irABodega={irABodega} />}
  </>;
}

function Armar({ actorId, detalle, volver, irABodega }) {
  const { ceremonia, pedido } = detalle;
  const llave = actorId + ':' + ceremonia.id;
  const guardado = abrirBorrador(detalle);
  const [borrador, cambiarBorrador] = useState(() => borradores.get(llave) ?? guardado);
  const familias = agrupar(detalle.prendas);
  const [vistas, fijarVistas] = useState(() => familiasDeInicio(familias, detalle));
  const [modo, fijarModo] = useState(() => detalle.personas.length === 0 || Object.keys(guardado.escritas).length > 0 ? 'cantidades' : 'graduandos');
  const [confirmar, fijarConfirmar] = useState(false);
  const cuerpo = cuerpoDelPedido(detalle, borrador);
  const cambio = !mismoPedido(cuerpo, cuerpoDelPedido(detalle, guardado));
  const otroCambio = borrador.revision !== pedido.revision;
  const guardar = useGuardar(actorId, () => { borradores.delete(llave); volver('taller'); });
  const cambiar = nuevo => { guardar.olvidar(); borradores.set(llave, nuevo); cambiarBorrador(nuevo); };
  const reabrir = () => { guardar.olvidar(); borradores.delete(llave); cambiarBorrador(guardado); };
  // * Sin cambios propios, la pantalla sigue lo que guarde otra persona.
  useEffect(() => { if (otroCambio && !borradores.has(llave)) cambiarBorrador(guardado); }, [otroCambio, llave, guardado]);
  const cerrado = ceremonia.situacion !== 'proxima';
  const cuentas = totales(detalle, borrador);
  const cortas = detalle.prendas.filter(prenda => cuentas[prenda.articulo_id].corta);
  // * Una prenda pedida siempre se ve, aunque otra persona la haya agregado después.
  const grupos = familias.filter(grupo => vistas.includes(grupo.familia) || grupo.tallas.some(talla => cuentas[talla.articulo_id].cantidad > 0));
  const otras = familias.filter(grupo => !grupos.includes(grupo));
  const compras = grupos.map(grupo => ({ grupo, ...compradores(detalle, borrador, grupo) }));
  const nuevos = detalle.personas.filter(persona => persona.llego_despues).length;
  const vacio = cuerpo.prendas.length === 0;
  const propiedades = { detalle, borrador, cambiar, grupos, compras, cuentas, bloqueado: cerrado || guardar.bloqueado, nuevos };
  return <>
    <EncabezadoOperativo nivel={1} titulo={pedido.enviado ? 'Pedido de prendas' : 'Pedir prendas'} icono={ClipboardList} ayuda={<AyudaModulo id="pedir-prendas" />}
      descripcion={[ceremonia.institucion, ceremonia.nombre, fechaColombiana(ceremonia.fecha), ceremonia.hora && horaColombiana(ceremonia.hora), ceremonia.lugar].filter(Boolean).join(' · ')} />
    {cerrado && <p className={aviso + 'bg-aviso-suave text-aviso'}><span className="aviso-linea">{ceremonia.situacion === 'cancelada' ? 'Esta ceremonia está cancelada.' : 'Esta ceremonia ya pasó.'} El pedido se puede mirar, pero no cambiar.</span></p>}
    {!cerrado && <div className={aviso + 'bg-info-suave text-info'}><span className="aviso-linea">{ceremonia.pidio.length ? <>La institución pidió <strong>{enLista(ceremonia.pidio)}</strong>.</> : 'La institución no pidió prendas.'}{' '}{fraseListado(detalle.personas.length, ceremonia.esperados)}</span></div>}
    {!cerrado && pedido.enviado && nuevos > 0 && <div className={aviso + 'bg-aviso-suave text-aviso'}><span className="aviso-linea">{nuevos === 1 ? 'Llegó 1 graduando' : `Llegaron ${nuevos} graduandos`} después del último cambio. Revisa qué prendas llevan: en «Mostrar» elige «Los que llegaron después».</span></div>}
    {!cerrado && detalle.componentes_por_definir > 0 && <div className={aviso + 'border bg-card'}>
      <span>{detalle.componentes_por_definir === 1 ? 'Falta decir si 1 producto de los paquetes es una prenda.' : `Falta decir cuáles de ${detalle.componentes_por_definir} productos de los paquetes son prendas.`} Así se sabe quién las compró.</span>
      <button type="button" className={secundario} onClick={() => irABodega('paquetes')}>Decir cuáles son</button></div>}
    {otroCambio && borradores.has(llave) && !guardar.ocupado && <div role="alert" className={aviso + 'bg-aviso-suave text-aviso'}>
      <span className="aviso-linea min-w-0 flex-1">Otra persona cambió este pedido. Lo que marcaste sigue aquí, pero todavía no se guardó. Mira cómo quedó y vuelve a hacer tu cambio.</span>
      <button type="button" className={secundario + ' bg-card text-foreground'} onClick={reabrir}>Ver cómo quedó</button></div>}
    {familias.length === 0 ? <div className={aviso + 'border bg-card'}><span>Todavía no hay prendas en la bodega. Agrega la primera para poder pedirla.</span>
      <button type="button" className={primario} onClick={() => irABodega('')}>Ir a Bodega</button></div> : <>
      <SelectorVistas etiqueta="Cómo pedir" actual={modo} alElegir={fijarModo} opciones={[{ id: 'graduandos', nombre: 'Por graduando', icono: Users }, { id: 'cantidades', nombre: 'Solo cantidades', icono: ListOrdered }]} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-4">
          {modo === 'graduandos' ? <PorGraduando {...propiedades} /> : <PorCantidad {...propiedades} />}
          {!cerrado && otras.length > 0 && <label className={etiqueta + ' rounded-xl border bg-card p-4'}>¿Lleva otra prenda?
            <select className={control + ' max-w-md'} value="" onChange={evento => fijarVistas([...vistas, evento.target.value])}>
              <option value="">Elige otra prenda</option>{otras.map(grupo => <option key={grupo.familia} value={grupo.familia}>{grupo.nombre}</option>)}
            </select></label>}
        </div>
        <aside aria-labelledby="titulo-resumen-pedido" className="grid gap-4 rounded-xl border bg-card p-4 text-base xl:sticky xl:top-20">
          <h2 id="titulo-resumen-pedido" className="font-heading text-xl font-semibold">El pedido</h2>
          {grupos.map(grupo => <Resumen key={grupo.familia} grupo={grupo} cuentas={cuentas} />)}
          {!cerrado && <>
            <p className="text-muted-foreground">Todo debe estar listo el <strong className="text-foreground">{fechaColombiana(ceremonia.lista_para)}</strong>, dos días antes de la ceremonia.</p>
            {cortas.length > 0 && <p role="alert">Revisa las cantidades de {enLista(cortas.map(prenda => enFrase(nombrePrenda(prenda))))}: hay más personas con nombre que prendas pedidas.</p>}
            <FalloAlGuardar guardar={guardar} />
            <button type="button" className={primario + ' sm:w-full'} disabled={guardar.bloqueado || !cambio || cortas.length > 0 || (vacio && !pedido.enviado)}
              onClick={() => fijarConfirmar(true)}>{guardar.ocupado ? 'Guardando…' : pedido.enviado ? 'Guardar cambios' : 'Enviar a Taller'}</button>
            {cambio && pedido.enviado && !guardar.bloqueado && <button type="button" className={enlace} onClick={reabrir}>Descartar lo que cambié</button>}
          </>}
        </aside>
      </div>
      <ConfirmacionAccion amplia abierta={confirmar} cambiar={fijarConfirmar} peligro={vacio} accion={vacio ? 'Quitar el pedido' : pedido.enviado ? 'Guardar cambios' : 'Enviar a Taller'}
        titulo={vacio ? '¿Quitar todas las prendas?' : pedido.enviado ? '¿Guardar los cambios?' : '¿Enviar este pedido a Taller?'}
        descripcion={vacio ? `${ceremonia.institucion} se queda sin pedido y Taller deja de prepararlo.` : pedido.enviado ? 'Taller verá que el pedido cambió.' : 'Taller lo ve de inmediato. Después lo puedes cambiar.'}
        detalle={vacio ? undefined : <div className="text-left text-base"><p>{ceremonia.institucion}, {fechaColombiana(ceremonia.fecha)}.</p>
          <ul className="mt-2 grid gap-1">{detalle.prendas.filter(prenda => cuentas[prenda.articulo_id].cantidad > 0).map(prenda => <li key={prenda.articulo_id} className="flex justify-between gap-3 border-t pt-1">
            <span>{nombrePrenda(prenda)}</span><strong className="tabular-nums">{cuentas[prenda.articulo_id].cantidad}</strong></li>)}</ul></div>}
        confirmar={() => { fijarConfirmar(false); guardar.enviar('pedidos/' + ceremonia.id, cuerpo); }} />
    </>}
  </>;
}

function fraseListado(hay, esperados) {
  const total = esperados === 1 ? 'Se espera 1 graduando' : `Se esperan ${esperados} graduandos`;
  if (hay === 0) return esperados ? total + ' y todavía no hay listado.' : 'Todavía no hay listado.';
  const listado = hay === 1 ? 'Hay 1 graduando en el listado' : `Hay ${hay} graduandos en el listado`;
  return listado + (esperados > hay ? ` y se esperan ${esperados}.` : '.');
}

/** Cuántas van de una prenda y si alcanzan las de la bodega. */
function Resumen({ grupo, cuentas }) {
  const { pedidas, nombres, faltan } = resumir(grupo, cuentas);
  const sinContar = !grupo.hace && grupo.tallas.some(talla => cuentas[talla.articulo_id].cantidad > 0 && !talla.contada);
  return <div className="grid gap-1.5" data-resumen={grupo.nombre}>
    <div className="flex items-baseline justify-between gap-3"><h3 className="font-semibold">{grupo.nombre}</h3><strong className="text-xl tabular-nums">{pedidas}</strong></div>
    {pedidas === 0 ? <p className="text-muted-foreground">Sin pedir.</p> : <>
      {nombres > 0 && nombres < pedidas && <p className="text-muted-foreground">{nombres} con nombre y {pedidas - nombres} sin nombre.</p>}
      {grupo.hace ? <EstadoOperativo tono="info"><Scissors aria-hidden="true" />Las hace Taller</EstadoOperativo>
        : faltan.length ? <EstadoOperativo tono="aviso" frase><TriangleAlert aria-hidden="true" />{fraseFaltan(faltan, grupo.tallas.length > 1)}</EstadoOperativo>
          : <EstadoOperativo tono="exito"><CircleCheck aria-hidden="true" />Alcanzan las guardadas</EstadoOperativo>}
      {sinContar && <p className="text-muted-foreground">Todavía no se ha contado en la bodega.</p>}
    </>}
  </div>;
}

const POR_PAGINA = 10;
const mostrarNombre = nombre => enFrase(nombre.split(' ')[0]);

/** Marca varias a la vez: a una prenda con tallas primero se le elige la talla. */
function ATodos({ grupo, personas, borrador, bloqueado, alMarcar, filtrado }) {
  const llevan = personas.filter(persona => borrador.marcas[persona.registro_id]?.[grupo.familia] !== undefined).length;
  const faltan = personas.filter(persona => puedeMarcarse(persona) && borrador.marcas[persona.registro_id]?.[grupo.familia] === undefined).length;
  const quienes = filtrado ? 'los de la lista' : 'todos';
  if (grupo.tallas.length > 1) return <select className={control + ' !px-1.5'} disabled={bloqueado || (llevan === 0 && faltan === 0)} value="" aria-label={`${grupo.nombre} a ${quienes}`}
    onChange={evento => alMarcar(grupo, evento.target.value === 'quitar' ? null : Number(evento.target.value))}>
    <option value="">A todos</option>
    {faltan > 0 && grupo.tallas.map(talla => <option key={talla.articulo_id} value={talla.articulo_id}>{talla.talla ?? 'Sin talla'} a los {faltan} que faltan</option>)}
    {llevan > 0 && <option value="quitar">Quitar a todos</option>}
  </select>;
  const quitar = faltan === 0 && llevan > 0;
  return <button type="button" className={cn(secundario, 'w-full !px-1.5 leading-tight')} disabled={bloqueado || (llevan === 0 && faltan === 0)} aria-label={`${quitar ? 'Quitar' : 'Poner'} ${enFrase(grupo.nombre)} a ${quienes}`}
    onClick={() => alMarcar(grupo, quitar ? null : grupo.tallas[0].articulo_id)}>{quitar ? 'Quitar a todos' : 'A todos'}</button>;
}

function PorGraduando({ detalle, borrador, cambiar, grupos, compras, bloqueado, nuevos }) {
  const base = useId();
  const [filtros, fijar] = useState({ q: '', grupo: '', ver: '' });
  const personas = filtrar(detalle, borrador, filtros);
  const { visibles, ...paginas } = usePaginas(personas, POR_PAGINA);
  const filtrado = Boolean(filtros.q || filtros.grupo || filtros.ver);
  const poner = cambios => { fijar({ ...filtros, ...cambios }); paginas.cambiar(1); };
  const cursos = [...new Set(detalle.personas.map(persona => persona.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const varias = (grupo, articulo, quienes = personas, motivo = '') => {
    const [nuevo, total] = marcarVarias(borrador, quienes, grupo, articulo);
    cambiar(nuevo);
    const nombre = enFrase(grupo.nombre);
    const cuantos = total === 1 ? '1 graduando' : `${total} graduandos`;
    if (articulo) avisar.info(`Se marcó ${nombre} a ${cuantos}`, motivo || (total < quienes.length ? 'No se cambió a quien ya la tenía ni a quien no se puede marcar.' : 'Revisa la lista y envía el pedido.'));
    else avisar.info(`Se quitó ${nombre} a ${cuantos}`, total < quienes.length ? 'Quien ya la recibió la conserva.' : 'El cambio se guarda cuando toques el botón del pedido.');
  };
  if (detalle.personas.length === 0) return <p className="rounded-xl border bg-card p-4 text-base">Todavía no hay graduandos en esta ceremonia. Pide por «Solo cantidades» y márcalos cuando llegue el listado.</p>;
  // * Con más de cuatro prendas no caben al lado del nombre: van debajo también en pantallas anchas.
  const angosta = grupos.length > 4;
  const columnas = { '--prendas': grupos.length, '--pocas': Math.min(3, grupos.length) };
  const reja = cn('grid gap-x-3 gap-y-2 grid-cols-[repeat(var(--pocas),minmax(0,1fr))]', !angosta && 'md:grid-cols-[minmax(0,1.6fr)_repeat(var(--prendas),minmax(6.5rem,1fr))] md:items-center');
  const nombreEn = 'col-span-full min-w-0' + (angosta ? '' : ' md:col-span-1');
  const comprados = compras.filter(({ porMarcar }) => porMarcar.length > 0);
  const anulados = compras.filter(({ yaNo }) => yaNo.length > 0);
  return <section aria-label="Prendas por graduando" className="min-w-0 rounded-xl border bg-card text-base">
    <div className="grid items-end gap-3 p-4 sm:grid-cols-3">
      <label className={etiqueta} htmlFor={base + 'q'}>Graduando
        <input id={base + 'q'} type="search" autoComplete="off" placeholder="Busca por nombre" className={control} value={filtros.q} onChange={evento => poner({ q: evento.target.value })} /></label>
      {cursos.length > 1 && <label className={etiqueta} htmlFor={base + 'g'}>Grupo
        <select id={base + 'g'} className={control} value={filtros.grupo} onChange={evento => poner({ grupo: evento.target.value })}>
          <option value="">Todos los grupos</option>{cursos.map(curso => <option key={curso}>{curso}</option>)}</select></label>}
      <label className={etiqueta} htmlFor={base + 'v'}>Mostrar
        <select id={base + 'v'} className={control} value={filtros.ver} onChange={evento => poner({ ver: evento.target.value })}>
          <option value="">Todos los graduandos</option><option value="sin">Los que no llevan prendas</option><option value="con">Los que llevan prendas</option>
          {nuevos > 0 && <option value="nuevos">Los que llegaron después</option>}
          {grupos.filter(grupo => detalle.personas.some(persona => persona.compro.includes(grupo.familia))).map(grupo => <option key={grupo.familia} value={grupo.familia}>Los que compraron {enFrase(grupo.nombre)}</option>)}</select></label>
      {!bloqueado && (comprados.length > 0 || anulados.length > 0) && <div className="acciones sm:col-span-3">
        {comprados.map(({ grupo, porMarcar }) => grupo.tallas.length > 1
          ? filtros.ver !== grupo.familia && <button key={grupo.familia} type="button" className={secundario} onClick={() => fijar({ q: '', grupo: '', ver: grupo.familia })}>Ver a los {porMarcar.length} que compraron {mostrarNombre(grupo.nombre)} y no tienen talla</button>
          : <button key={grupo.familia} type="button" className={secundario} onClick={() => varias(grupo, grupo.tallas[0].articulo_id, porMarcar, `Compraron un paquete que trae ${enFrase(grupo.nombre)}.`)}>
            {porMarcar.length === 1 ? `Marcar ${mostrarNombre(grupo.nombre)} a quien la compró` : `Marcar ${mostrarNombre(grupo.nombre)} a los ${porMarcar.length} que la compraron`}</button>)}
        {anulados.map(({ grupo, yaNo }) => <button key={'no' + grupo.familia} type="button" className={secundario} onClick={() => varias(grupo, null, yaNo)}>
          Quitar {mostrarNombre(grupo.nombre)} a {yaNo.length === 1 ? 'quien ya no la tiene comprada' : `los ${yaNo.length} que ya no la tienen comprada`}</button>)}
      </div>}
      {filtrado && <button type="button" className={enlace + ' sm:col-span-3'} onClick={() => poner({ q: '', grupo: '', ver: '' })}>Limpiar filtros</button>}
    </div>
    {personas.length > 0 && <div className={cn(reja, 'border-t bg-muted/50 px-4 py-3')} style={columnas}>
      <strong className={nombreEn}>{filtrado ? 'Marcar a los de la lista' : 'Marcar a todos'}</strong>
      {grupos.map(grupo => <div key={grupo.familia} className="grid min-w-0 justify-items-center gap-1 text-center"><strong className="font-semibold">{grupo.nombre}</strong>
        <ATodos grupo={grupo} personas={personas} borrador={borrador} bloqueado={bloqueado} filtrado={filtrado} alMarcar={varias} /></div>)}
    </div>}
    <ul>{visibles.map(persona => <li key={persona.registro_id} className={cn(reja, 'border-t px-4 py-3')} style={columnas}>
      <div className={nombreEn}>
        <strong className="block">{persona.nombre}</strong>
        <span className="text-muted-foreground">{[persona.grupo, persona.compro.length > 0 && `Compró ${enLista(grupos.filter(grupo => persona.compro.includes(grupo.familia)).map(grupo => enFrase(grupo.nombre)))}`,
          persona.llego_despues && 'Llegó después'].filter(Boolean).join(' · ')}</span>
        {persona.impedimento && <span className="block text-aviso">{TITULOS[persona.impedimento]}.</span>}
        {grupos.filter(grupo => persona.ya_no_compro.includes(grupo.familia) && borrador.marcas[persona.registro_id]?.[grupo.familia]).map(grupo =>
          <span key={grupo.familia} className="block text-aviso">Se anuló la compra de {enFrase(grupo.nombre)}.</span>)}
      </div>
      {grupos.map(grupo => <Casilla key={grupo.familia} {...{ grupo, persona, borrador, cambiar, bloqueado, angosta }} />)}
    </li>)}</ul>
    {personas.length === 0 && <p className="border-t p-4 text-muted-foreground">{filtros.q ? 'No hay graduandos con ese nombre.' : 'No hay graduandos en esta lista.'}</p>}
    {personas.length > 0 && <div className="border-t p-4"><Paginador {...paginas} etiqueta="Páginas de graduandos" /></div>}
  </section>;
}

/** Lo que lleva una persona de una prenda: una casilla o, si hay tallas, cuál. */
function Casilla({ grupo, persona, borrador, cambiar, bloqueado, angosta }) {
  const actual = borrador.marcas[persona.registro_id]?.[grupo.familia];
  const salio = yaSalio(persona, grupo);
  const quieta = bloqueado || salio || (!puedeMarcarse(persona) && actual === undefined);
  const elegir = articulo => cambiar(marcarUna(borrador, persona.registro_id, grupo.familia, articulo));
  const nombre = `${grupo.nombre} de ${persona.nombre}`;
  return <label className="grid min-h-12 min-w-0 cursor-pointer content-center justify-items-center gap-1 text-center has-[:disabled]:cursor-default">
    <span className={cn('text-sm text-muted-foreground', !angosta && 'md:sr-only')}>{grupo.nombre}</span>
    {grupo.tallas.length > 1 ? <select className={control + ' !px-1.5'} aria-label={nombre} disabled={quieta} value={actual ?? ''} onChange={evento => elegir(evento.target.value ? Number(evento.target.value) : null)}>
      <option value="">No lleva</option>{grupo.tallas.map(talla => <option key={talla.articulo_id} value={talla.articulo_id}>{talla.talla ?? 'Sin talla'}</option>)}</select>
      : <input type="checkbox" className="size-7 accent-primary disabled:opacity-50" aria-label={nombre} disabled={quieta} checked={actual !== undefined} onChange={evento => elegir(evento.target.checked ? grupo.tallas[0].articulo_id : null)} />}
    {salio && <span className="text-sm font-semibold text-exito">Ya la recibió</span>}
  </label>;
}

function PorCantidad({ detalle, borrador, cambiar, grupos, cuentas, bloqueado }) {
  const base = useId();
  return <section aria-label="Prendas por cantidad" className="grid gap-5 rounded-xl border bg-card p-4 text-base">
    <p>Úsalo cuando el listado todavía no esté completo. Al llegar los nombres se reparten dentro de esta cantidad, sin sumarla dos veces.</p>
    {grupos.map(grupo => <fieldset key={grupo.familia} className="grid min-w-0 gap-3"><legend className="mb-2 font-heading text-lg font-semibold">{grupo.nombre}</legend>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{grupo.tallas.map(talla => {
        const { nombres, minimo, corta } = cuentas[talla.articulo_id];
        const campo = base + talla.articulo_id;
        const nota = corta ? `Pide al menos ${minimo}: ya ${minimo === 1 ? 'hay 1' : `hay ${minimo}`} con dueño o entregadas.` : nombres > 0 ? `${nombres} ya ${nombres === 1 ? 'tiene' : 'tienen'} nombre.` : '';
        return <div key={talla.articulo_id} className="grid content-start gap-2">
          <label className="font-semibold" htmlFor={campo}>{talla.talla ?? 'Cuántas'}</label>
          <CampoCantidad id={campo} maximo={10000} disabled={bloqueado} placeholder="Escribe cuántas" className={control} aria-label={'Cuántas de ' + enFrase(nombrePrenda(talla))}
            aria-invalid={corta} aria-describedby={nota ? campo + 'nota' : undefined} value={borrador.escritas[talla.articulo_id] ?? (nombres > 0 ? String(minimo) : '')}
            onChange={evento => cambiar({ ...borrador, escritas: { ...borrador.escritas, [talla.articulo_id]: evento.target.value } })} />
          {nota && (corta ? <ErrorCampo id={campo + 'nota'} texto={nota} /> : <span id={campo + 'nota'} className="text-muted-foreground">{nota}</span>)}
        </div>;
      })}</div></fieldset>)}
    {detalle.personas.length > 0 && <p className="text-muted-foreground">Quien ya está marcado en «Por graduando» cuenta dentro de estas cantidades.</p>}
  </section>;
}
