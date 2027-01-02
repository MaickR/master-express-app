import { useId, useState } from 'react';
import { CheckCheck, PackageOpen, Scissors } from 'lucide-react';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { enLista, tallaEnFrase } from './armar-pedido';
import { esquemas } from './bodega-piezas';
import { datosAutorizados, useTaller, validarCantidad } from './cliente-taller';
import { Recuperacion, useOperacion } from './escritura-taller';
import { AvisoConsulta, Contador, control, ErrorCampo, enlace, etiqueta, peligroso, Plegable, primario, secundario, Ventana } from './piezas-taller';
import { contar, contarPrenda, enPlural, porPrenda } from './tareas-taller';

const aviso = 'rounded-lg p-3 text-base ';

/** Título, lo que se pregunta y dos botones. Lo que saca prendas de la cuenta va en rojo y con el foco en «Cancelar». */
export function Operacion({ titulo, descripcion, operacion, cerrar, boton, alGuardar, peligro = false, marcados, listo = true, children }) {
  return <Ventana titulo={titulo} descripcion={descripcion} quieta={operacion.ocupada} cerrar={cerrar}>
    <form noValidate className="grid gap-5" aria-busy={operacion.ocupada} onSubmit={evento => { evento.preventDefault(); alGuardar(); }}>
      {children}
      <Recuperacion escritura={operacion} marcados={marcados} />
      {!operacion.incierta && <div className="acciones">
        <button type="button" data-foco={peligro || undefined} className={secundario} disabled={operacion.ocupada} onClick={cerrar}>Cancelar</button>
        {listo && <button type="submit" className={peligro ? peligroso : primario} disabled={operacion.ocupada}>{operacion.ocupada ? 'Guardando…' : boton}</button>}
      </div>}
    </form>
  </Ventana>;
}

/** La ventana abierta. Sigue los datos del tablero; si la prenda ya no está allí, conserva lo último que se vio. */
export function VentanaDeTrabajo({ actorId, abierta, ceremonias, cerrar, abrir, irABodega }) {
  if (!abierta) return null;
  const ceremonia = ceremonias.find(una => una.ceremonia_id === abierta.ceremonia.ceremonia_id) ?? abierta.ceremonia;
  const buscar = desde => porPrenda(desde).find(una => abierta.renglon ? una.tallas.some(talla => talla.renglon_id === abierta.renglon) : una.familia === abierta.familia);
  const propiedades = { actorId, ceremonia, cerrar, abrir, irABodega, renglon: abierta.renglon };
  if (abierta.tipo === 'entregar') return <Entregar key={ceremonia.ceremonia_id} {...propiedades} />;
  const prenda = buscar(ceremonia) ?? buscar(abierta.ceremonia);
  const Cual = { hacer: AnotarTerminadas, corregir: CorregirTerminadas, falta: ResolverFaltante, recibir: Recibir }[abierta.tipo];
  return prenda && Cual ? <Cual key={abierta.tipo + ceremonia.ceremonia_id + prenda.familia} {...propiedades} prenda={prenda} /> : null;
}

const deCual = ceremonia => `${ceremonia.institucion}, ${fechaColombiana(ceremonia.fecha)}.`;

/** Con varias tallas se pregunta cuál. */
function Talla({ id, tallas, valor, alCambiar, disabled }) {
  if (tallas.length < 2) return null;
  return <label className={etiqueta} htmlFor={id}>Talla
    <select id={id} className={control} value={valor} disabled={disabled} onChange={evento => alCambiar(Number(evento.target.value))}>
      {tallas.map(una => <option key={una.renglon_id} value={una.renglon_id}>{una.talla ?? 'Sin talla'}</option>)}</select></label>;
}

// ---------------------------------------------------------------- Terminar y corregir

const FORMAS = [{ id: 'hechas', nombre: 'Las acabo de terminar', icono: Scissors }, { id: 'de_bodega', nombre: 'Usar las guardadas', icono: PackageOpen }];

function AnotarTerminadas({ actorId, ceremonia, prenda, renglon, cerrar, abrir }) {
  const base = useId();
  const porHacer = prenda.tallas.filter(una => una.faltan > 0);
  const tallas = porHacer.length ? porHacer : prenda.tallas;
  const [elegida, elegir] = useState(renglon);
  const una = tallas.find(talla => talla.renglon_id === elegida) ?? tallas[0];
  const [pedida, fijarForma] = useState('hechas');
  const forma = una.libres_en_bodega > 0 ? pedida : 'hechas';
  const maximo = forma === 'de_bodega' ? Math.min(una.faltan, una.libres_en_bodega) : una.faltan;
  const [escrita, escribir] = useState('1');
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, 'renglon-' + una.renglon_id, 'terminadas', 'Anotar prendas terminadas', cerrar);
  const cambiar = valor => { escribir(valor); fijarError(''); operacion.olvidar(); };
  return <Operacion titulo={`¿Cuántas ${enPlural(prenda.nombre)} terminaste?`} operacion={operacion} cerrar={cerrar} boton="Guardar" marcados={[]}
    descripcion={`${ceremonia.institucion}. ${una.faltan === 1 ? 'Falta' : 'Faltan'} ${una.faltan} de ${una.pedidas}${una.talla ? ' de ' + tallaEnFrase(una.talla) : ''}.`}
    alGuardar={() => {
      const leida = validarCantidad(escrita, { maximo });
      if (leida.error) { fijarError(leida.valor === null && Number(escrita) > maximo ? `Solo ${maximo === 1 ? 'falta 1' : `faltan ${maximo}`}. Escribe esa cantidad o menos.` : leida.error); return; }
      operacion.guardar(`pedidos/renglones/${una.renglon_id}/terminadas`, { revision: una.revision, [forma]: leida.valor }, { contexto: [contarPrenda(leida.valor, una), ceremonia.institucion].join(' · ') });
    }}>
    <Talla id={base + 't'} tallas={tallas} valor={una.renglon_id} disabled={operacion.bloqueada} alCambiar={valor => { elegir(valor); cambiar('1'); }} />
    {una.libres_en_bodega > 0 && <div className="grid gap-2">
      <p>En la bodega hay {contar(una.libres_en_bodega, prenda.nombre)} sin pedir.</p>
      <SelectorVistas etiqueta="De dónde salen" opciones={FORMAS} actual={forma} alElegir={valor => { fijarForma(valor); cambiar(valor === 'de_bodega' ? String(Math.min(una.faltan, una.libres_en_bodega)) : '1'); }} className="sm:!w-full [&>button]:min-h-12 [&>button]:text-base" />
    </div>}
    <Contador id={base + 'c'} nombre={forma === 'de_bodega' ? '¿Cuántas usas de la bodega?' : 'Terminadas ahora'} valor={escrita} alCambiar={cambiar} maximo={maximo} rapidas error={error} disabled={operacion.bloqueada} />
    {una.listas > 0 && !operacion.bloqueada && <button type="button" className={enlace} onClick={() => abrir({ tipo: 'corregir', ceremonia, renglon: una.renglon_id })}>Ya dice {una.listas} {una.listas === 1 ? 'terminada' : 'terminadas'}. Corregir esa cantidad</button>}
  </Operacion>;
}

function CorregirTerminadas({ actorId, ceremonia, prenda, renglon, cerrar }) {
  const base = useId();
  const [elegida, elegir] = useState(renglon);
  const una = prenda.tallas.find(talla => talla.renglon_id === elegida) ?? prenda.tallas[0];
  const [escrita, escribir] = useState(String(una.listas));
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, 'renglon-' + una.renglon_id, 'correccion', 'Corregir las terminadas', cerrar);
  const cambiar = valor => { escribir(valor); fijarError(''); operacion.olvidar(); };
  return <Operacion titulo="Corregir terminadas" descripcion={`${ceremonia.institucion}. Aquí dice ${una.listas} de ${una.pedidas}${una.talla ? ' de ' + tallaEnFrase(una.talla) : ''}.`} operacion={operacion} cerrar={cerrar} boton="Guardar" marcados={[]}
    alGuardar={() => {
      const leida = validarCantidad(escrita, { cero: true });
      if (leida.error) return fijarError(leida.error);
      if (leida.valor > una.pedidas) return fijarError(`El pedido es de ${una.pedidas}. Escribe esa cantidad o menos.`);
      if (leida.valor < una.salieron) return fijarError(`Ya ${una.salieron === 1 ? 'salió 1' : `salieron ${una.salieron}`}. No pueden quedar menos.`);
      if (leida.valor === una.listas) return fijarError('Es la misma cantidad. Cámbiala o toca «Cancelar».');
      operacion.guardar(`pedidos/renglones/${una.renglon_id}/correccion`, { revision: una.revision, terminadas: leida.valor }, { contexto: [contarPrenda(leida.valor, una), ceremonia.institucion].join(' · '), detalle: 'La ceremonia ya muestra esa cantidad.' });
    }}>
    <Talla id={base + 't'} tallas={prenda.tallas} valor={una.renglon_id} disabled={operacion.bloqueada} alCambiar={valor => { elegir(valor); cambiar(String(prenda.tallas.find(talla => talla.renglon_id === valor).listas)); }} />
    <Contador id={base + 'c'} nombre={`¿Cuántas ${enPlural(prenda.nombre)} están terminadas de verdad?`} valor={escrita} alCambiar={cambiar} maximo={una.pedidas} cero error={error} disabled={operacion.bloqueada} />
  </Operacion>;
}

// ---------------------------------------------------------------- Lo que falta para prestar

/** Suma a la bodega las que se consiguieron. Una prenda sin contar se cuenta primero: si no, la suma no significa nada. */
function ResolverFaltante({ actorId, ceremonia, prenda, cerrar, irABodega }) {
  const base = useId();
  const consulta = useTaller(actorId, 'bodega', {}, esquemas.bodega);
  const datos = datosAutorizados(consulta);
  const cortas = prenda.tallas.filter(una => una.faltan > 0);
  const [valores, fijarValores] = useState({});
  const [lugarId, elegirLugar] = useState('');
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, 'ceremonia-' + ceremonia.ceremonia_id, 'faltantes-' + prenda.familia, 'Sumar las prendas que faltaban', cerrar);
  const contada = (sitio, una) => datos?.data.find(otra => otra.articulo_id === una.articulo_id)?.lugares.some(lugar => lugar.id === sitio.id && lugar.contada);
  const sitios = datos?.lugares.filter(sitio => cortas.every(una => contada(sitio, una))) ?? [];
  const sitio = sitios.find(uno => String(uno.id) === lugarId) ?? sitios[0];
  const valorDe = una => valores[una.renglon_id] ?? String(una.faltan);
  const contarPrimero = Boolean(datos) && sitios.length === 0;
  return <Operacion titulo="No alcanzan las guardadas" descripcion={deCual(ceremonia)} operacion={operacion} cerrar={cerrar} boton="Sumar a la bodega" marcados={[]} listo={Boolean(sitio) && cortas.length > 0}
    alGuardar={() => {
      const leidas = cortas.map(una => [una, validarCantidad(valorDe(una), { cero: true })]);
      const mala = leidas.find(([, leida]) => leida.error);
      if (mala) return fijarError(mala[1].error);
      const prendas = leidas.filter(([, leida]) => leida.valor > 0).map(([una, leida]) => ({ renglon_id: una.renglon_id, cantidad: leida.valor }));
      if (prendas.length === 0) return fijarError('Escribe cuántas conseguiste. Si no conseguiste ninguna, toca «Cancelar».');
      operacion.guardar(`pedidos/${ceremonia.ceremonia_id}/faltantes`, { ubicacion_id: sitio.id, prendas }, { contexto: [enPlural(prenda.nombre), ceremonia.institucion].join(' · '), detalle: 'Ya cuentan para la ceremonia.' });
    }}>
    <AvisoConsulta consulta={consulta} />
    {contarPrimero && <div className="grid gap-3"><p>{datos.lugares.length === 0 ? 'Tu cuenta todavía no tiene un lugar de la bodega. Pídele a Administración que te autorice uno.'
      : `Todavía no se ha contado cuántas ${enPlural(prenda.nombre)} hay guardadas. Cuéntalas primero: puede que sí alcancen.`}</p>
      {datos.lugares.length > 0 && <button type="button" className={primario} onClick={() => irABodega(prenda.nombre)}>Ir a contarlas</button>}</div>}
    {cortas.length === 0 && <p>Ya alcanzan las guardadas. Puedes cerrar esta ventana.</p>}
    {sitio && cortas.map(una => <Contador key={una.renglon_id} id={base + una.renglon_id} nombre={`¿Cuántas ${enPlural(prenda.nombre)}${una.talla ? ' ' + tallaEnFrase(una.talla) : ''} conseguiste?`} valor={valorDe(una)} cero disabled={operacion.bloqueada}
      ayuda={una.faltan === 1 ? 'Falta 1.' : `Faltan ${una.faltan}.`} alCambiar={valor => { fijarValores({ ...valores, [una.renglon_id]: valor }); fijarError(''); operacion.olvidar(); }} />)}
    {sitios.length > 1 && <label className={etiqueta} htmlFor={base + 'l'}>¿Dónde las guardas?
      <select id={base + 'l'} className={control} value={sitio.id} disabled={operacion.bloqueada} onChange={evento => elegirLugar(evento.target.value)}>{sitios.map(uno => <option key={uno.id} value={uno.id}>{uno.nombre}</option>)}</select></label>}
    <ErrorCampo texto={error} />
    {sitio && cortas.length > 0 && <p className="text-muted-foreground">Se suman a la bodega. Si no las consigues, Administración puede cambiar {prenda.tallas.some(una => una.talla) ? 'la talla en el pedido' : 'el pedido'}.</p>}
  </Operacion>;
}

// ---------------------------------------------------------------- Entregar

function Entregar({ actorId, ceremonia, cerrar }) {
  const base = useId();
  const prendas = porPrenda(ceremonia).filter(una => una.entregables > 0);
  const [cambiadas, cambiar] = useState({});
  const [recibe, escribir] = useState('');
  const [errores, fijarErrores] = useState({});
  const operacion = useOperacion(actorId, 'ceremonia-' + ceremonia.ceremonia_id, 'entrega', 'Entregar para la ceremonia', cerrar);
  // * Lo completo sale marcado. Lo incompleto se marca si se quiere entregar lo que ya hay.
  const todasIncompletas = prendas.every(una => !una.completa);
  const marcada = una => cambiadas[una.familia] ?? (una.completa || todasIncompletas);
  const elegidas = prendas.filter(marcada);
  const quedan = porPrenda(ceremonia).some(una => una.pendientes > (elegidas.some(otra => otra.familia === una.familia) ? una.entregables : 0));
  return <Operacion titulo="Entregar para la ceremonia" descripcion={deCual(ceremonia)} operacion={operacion} cerrar={cerrar} boton="Entregar" marcados={['recibe']} listo={prendas.length > 0}
    alGuardar={() => {
      const nombre = recibe.trim();
      const faltan = { ...(elegidas.length ? {} : { prendas: 'Marca al menos una prenda.' }), ...(nombre.length >= 3 ? {} : { recibe: 'Escribe el nombre de quien las recibe.' }) };
      fijarErrores(faltan);
      if (faltan.recibe && !faltan.prendas) document.getElementById(base + 'r')?.focus();
      if (Object.keys(faltan).length) return;
      const cuantas = enLista(elegidas.map(una => contar(una.entregables, una.nombre)));
      operacion.guardar(`pedidos/${ceremonia.ceremonia_id}/entrega`, { recibe: nombre, prendas: elegidas.flatMap(una => una.tallas).filter(una => una.entregables > 0)
        .map(una => ({ renglon_id: una.renglon_id, revision: una.revision, cantidad: una.entregables })) },
      { contexto: [cuantas, ceremonia.institucion].join(' · '), titulo: 'Se entregó: ' + cuantas, detalle: `Recibió ${nombre}.` });
    }}>
    {prendas.length === 0 && <p>Ahora no hay nada listo para entregar en esta ceremonia.</p>}
    {prendas.length > 0 && <fieldset className="grid gap-2"><legend className="mb-2 font-semibold">¿Qué se llevan?</legend>
      {prendas.map(una => <label key={una.familia} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-3 has-[:checked]:border-primary has-[:checked]:bg-muted">
        <input type="checkbox" className="size-7 shrink-0 accent-primary" checked={marcada(una)} disabled={operacion.bloqueada} onChange={evento => { cambiar({ ...cambiadas, [una.familia]: evento.target.checked }); fijarErrores({}); operacion.olvidar(); }} />
        <span className="min-w-0 flex-1"><strong className="block">{una.nombre} <span className="font-normal">{una.vuelve ? '(vuelve)' : '(se queda)'}</span></strong>
          {una.tallas.some(talla => talla.talla) && <span className="block text-muted-foreground">{enLista(una.tallas.filter(talla => talla.entregables > 0).map(talla => `${talla.entregables} de ${tallaEnFrase(talla.talla) || 'sin talla'}`))}</span>}
          {!una.completa && <span className="block text-aviso">Incompleta: se entregan las que ya hay.</span>}</span>
        <strong className="shrink-0 text-lg tabular-nums">{una.completa ? una.entregables : `${una.entregables} de ${una.pendientes}`}</strong></label>)}
      <ErrorCampo texto={errores.prendas} /></fieldset>}
    {prendas.length > 0 && quedan && <p className={aviso + 'bg-aviso-suave text-aviso'}>Lo que falta se entrega después. Sigue anotado como pendiente.</p>}
    {prendas.length > 0 && <label className={etiqueta} htmlFor={base + 'r'}>¿Quién las recibe?
      <input id={base + 'r'} className={control} maxLength={120} autoComplete="off" placeholder="Escribe el nombre" value={recibe} disabled={operacion.bloqueada} aria-invalid={Boolean(errores.recibe || operacion.campos.recibe)} aria-describedby={base + 're'}
        onChange={evento => { escribir(evento.target.value); fijarErrores({}); operacion.olvidar(); }} /><ErrorCampo id={base + 're'} texto={errores.recibe || operacion.campos.recibe} /></label>}
  </Operacion>;
}

// ---------------------------------------------------------------- Recibir

const cuales = (cantidad, una, varias) => `${cantidad} ${cantidad === 1 ? una : varias}`;
const comoVolvieron = ({ bien, danadas, perdidas }) => enLista([bien > 0 && `${bien} bien`, danadas > 0 && cuales(danadas, 'dañada', 'dañadas'), perdidas > 0 && cuales(perdidas, 'perdida', 'perdidas')].filter(Boolean)) || 'ninguna';

function Recibir({ actorId, ceremonia, prenda, cerrar }) {
  const base = useId();
  const tallas = prenda.tallas.filter(una => una.por_volver > 0);
  const [porPartes, abrirPartes] = useState(false);
  const [escritas, escribir] = useState({});
  const [error, fijarError] = useState('');
  const operacion = useOperacion(actorId, 'ceremonia-' + ceremonia.ceremonia_id, 'recepcion-' + prenda.familia, 'Recibir prendas prestadas', cerrar);
  const nombres = enPlural(prenda.nombre);
  /** Las que no se dicen dañadas ni perdidas volvieron bien, hasta que alguien cambia esa cifra. */
  const leer = una => {
    const suyas = escritas[una.renglon_id] ?? {};
    const numero = campo => validarCantidad(suyas[campo] ?? '0', { cero: true }).valor ?? 0;
    const [danadas, perdidas] = [numero('danadas'), numero('perdidas')];
    return { danadas, perdidas, bien: suyas.bien === undefined ? Math.max(0, una.por_volver - danadas - perdidas) : numero('bien') };
  };
  const enviar = partes => operacion.guardar(`pedidos/${ceremonia.ceremonia_id}/recepcion`, { prendas: partes.map(([una, { bien, danadas, perdidas }]) => ({ renglon_id: una.renglon_id, faltaban: una.por_volver, bien, danadas, perdidas })) },
    { contexto: [contar(partes.reduce((suma, [, { bien, danadas, perdidas }]) => suma + bien + danadas + perdidas, 0), prenda.nombre), ceremonia.institucion].join(' · ') });
  const leidas = tallas.map(una => [una, leer(una)]);
  const suma = leidas.reduce((total, [, suyas]) => ({ bien: total.bien + suyas.bien, danadas: total.danadas + suyas.danadas, perdidas: total.perdidas + suyas.perdidas }), { bien: 0, danadas: 0, perdidas: 0 });
  const resto = prenda.por_volver - suma.bien - suma.danadas - suma.perdidas;
  return <Operacion titulo={`Recibir ${nombres}`} descripcion={`${ceremonia.institucion}. ${prenda.por_volver === 1 ? 'Falta 1' : `Faltan ${prenda.por_volver}`} por volver.`} operacion={operacion} cerrar={cerrar} boton="Guardar" listo={porPartes && tallas.length > 0} marcados={[]}
    alGuardar={() => {
      const pasada = leidas.find(([una, { bien, danadas, perdidas }]) => bien + danadas + perdidas > una.por_volver);
      if (pasada) return fijarError(`${pasada[0].talla ? pasada[0].talla + ': entre' : 'Entre'} bien, dañadas y perdidas no pueden sumar más de ${pasada[0].por_volver}.`);
      const partes = leidas.filter(([, { bien, danadas, perdidas }]) => bien + danadas + perdidas > 0);
      if (partes.length === 0) return fijarError('Escribe cuántas volvieron.');
      enviar(partes);
    }}>
    {tallas.length === 0 && <p>Ya no falta ninguna por volver. Puedes cerrar esta ventana.</p>}
    {tallas.length > 0 && !porPartes && !operacion.incierta && <div className="grid gap-3">
      <button type="button" className={primario + ' !min-h-16 text-lg'} disabled={operacion.bloqueada} onClick={() => enviar(tallas.map(una => [una, { bien: una.por_volver, danadas: 0, perdidas: 0 }]))}><CheckCheck aria-hidden="true" />{operacion.ocupada ? 'Guardando…' : `Volvieron todas y bien (${prenda.por_volver})`}</button>
      <button type="button" className={secundario} disabled={operacion.bloqueada} onClick={() => abrirPartes(true)}>Falta alguna o hay dañadas</button></div>}
    {tallas.length > 0 && porPartes && <>
      {leidas.map(([una, suyas]) => {
        const campos = <div className="grid gap-4">{[['bien', 'Volvieron bien', ''], ['danadas', 'Volvieron dañadas', ''], ['perdidas', 'Se perdieron', 'Se cierran como perdidas y Administración recibe el aviso.']].map(([campo, nombre, ayuda]) =>
          <Contador key={campo} id={base + una.renglon_id + campo} nombre={nombre} ayuda={ayuda} valor={escritas[una.renglon_id]?.[campo] ?? String(suyas[campo])} cero maximo={una.por_volver} disabled={operacion.bloqueada}
            alCambiar={valor => { escribir({ ...escritas, [una.renglon_id]: { ...escritas[una.renglon_id], [campo]: valor } }); fijarError(''); operacion.olvidar(); }} />)}</div>;
        return tallas.length === 1 ? <div key={una.renglon_id}>{campos}</div>
          : <Plegable key={una.renglon_id} titulo={`${una.talla ?? 'Sin talla'}: ${comoVolvieron(suyas)}`}>{campos}</Plegable>;
      })}
      <p role="status" className={aviso + (resto < 0 ? 'bg-error-suave text-error' : 'bg-info-suave text-info')}>Vas a anotar: {comoVolvieron(suma)}. {resto > 0 ? `${resto === 1 ? 'Queda 1' : `Quedan ${resto}`} por volver.` : resto === 0 ? 'Ya no falta ninguna.' : `Son más de las ${prenda.por_volver} que faltan.`}</p>
      <ErrorCampo texto={error} /></>}
  </Operacion>;
}
