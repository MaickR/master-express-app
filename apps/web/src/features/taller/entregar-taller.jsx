import { useId, useState } from 'react';
import { AlertTriangle, PackageCheck, UserRound, UsersRound } from 'lucide-react';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { TablaAdaptable } from '@/shared/components/tabla-adaptable';
import { Avisos, ContarAqui, cuantas, Desplegado, enLista, esquemas, FormularioCantidades, irA, ListaCustodias, Lugar, volverA } from './bodega-piezas';
import { datosAutorizados, useTaller } from './cliente-taller';
import { Recuperacion, resumirContexto, useEscritura } from './escritura-taller';
import { AvisoConsulta, control, enFrase, etiqueta, Guardado, Plegable, prendas, primario, primarioTarjeta, secundario, secundarioTarjeta, seHizo } from './piezas-taller';

const sitioDe = ({ ubicacion_id: id, ubicacion: nombre }) => ({ id, nombre });
const faltaSalir = fila => Math.max(0, fila.confirmadas - fila.entregadas - fila.prestadas);

// ---------------------------------------------------------------- Entregar o prestar

/** Por qué no se pueden entregar todas. Cada razón sale de las mismas cifras con las que el servidor acepta la entrega. */
function razonesDe(fila) {
  const sinTerminar = fila.de_bodega ? 0 : Math.max(0, fila.confirmadas - fila.listas);
  const razones = [];
  if (sinTerminar > 0) razones.push(`${sinTerminar === 1 ? 'Falta 1' : `Faltan ${sinTerminar}`} por terminar.`);
  const enBodega = fila.por_salir - fila.entregables;
  if (enBodega <= 0) return razones;
  if (fila.ubicaciones.length === 0) return [...razones, 'No tienes permiso para sacar prendas de ningún lugar. Pídeselo a Administración.'];
  if (!fila.articulo_activo) razones.push('Esta prenda ya no se usa en el catálogo. Actívala en Bodega, en Prendas, o consulta con Administración.');
  const ajenas = fila.apartados.filter(apartado => !apartado.autorizada && apartado.pendientes > 0);
  for (const apartado of ajenas) razones.push(`${cuantas(apartado.pendientes, 'está separada', 'están separadas')} en ${apartado.ubicacion}, un lugar que no tienes permitido.`);
  for (const sitio of fila.ubicaciones) {
    if (!sitio.contada) { razones.push(`En ${sitio.ubicacion} todavía no se han contado.`); continue; }
    if (sitio.restriccion === 'otro_trabajo') razones.push(`En ${sitio.ubicacion} hay ${cuantas(sitio.libres - sitio.disponibles, 'que es', 'que son')} de otra ceremonia y no se pueden usar aquí.`);
    if (sitio.restriccion === 'dano') razones.push(`En ${sitio.ubicacion} se dañaron algunas sin saber de qué ceremonia eran, y no se puede asegurar que las demás sean de esta.`);
    if (sitio.separadas_otras > 0) razones.push(`En ${sitio.ubicacion} hay ${cuantas(sitio.separadas_otras, 'separada', 'separadas')} para otras ceremonias.`);
    if (sitio.danadas > 0) razones.push(`En ${sitio.ubicacion} hay ${cuantas(sitio.danadas, 'dañada', 'dañadas')}.`);
    if (sitio.por_revisar > 0) razones.push(`En ${sitio.ubicacion} hay ${sitio.por_revisar} por revisar.`);
  }
  // * Con lugares sin contar no se sabe cuántas faltan de verdad.
  if (fila.sin_contar > 0) return razones;
  return [...razones, `${enBodega === 1 ? 'Falta 1' : `Faltan ${enBodega}`} en la bodega para completar las ${fila.de_bodega ? 'que se necesitan' : 'terminadas'}.`];
}

function PorQueFaltan({ fila }) {
  const razones = razonesDe(fila);
  if (razones.length === 0) return null;
  return <div className="grid gap-2 rounded-lg border border-aviso bg-aviso-suave p-3 text-base">
    <p className="flex items-start gap-2 font-semibold"><AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      {fila.entregables === 0 ? 'Todavía no se puede sacar ninguna' : `De las ${faltaSalir(fila)} que faltan, ahora ${fila.entregables === 1 ? 'se puede sacar 1' : `se pueden sacar ${fila.entregables}`}`}</p>
    <ul className="grid list-disc gap-1 ps-7">{razones.map(razon => <li key={razon}>{razon}</li>)}</ul>
  </div>;
}

/** Un solo botón: por dentro guarda lo que falte, separa y entrega o presta, todo en una operación. */
function Entregar({ actorId, fila, ceremonia, alAbrirTrabajo }) {
  const prestamo = fila.salida === 'prestamo';
  const verbo = prestamo ? 'Prestar' : 'Entregar';
  const escritura = useEscritura(actorId, 'renglon-' + fila.id, 'entrega', `${verbo} prendas`);
  const personas = fila.personas.filter(persona => persona.listas > persona.salidas);
  const conGrupo = fila.listas_sin_salida > 0;
  const [destino, fijarDestino] = useState('');
  const [registro, fijarRegistro] = useState('');
  const [lugar, fijarLugar] = useState('');
  const base = useId();
  const paraPersona = personas.length > 0 && (!conGrupo || destino === 'persona');
  const persona = paraPersona ? personas.find(({ registro_id }) => String(registro_id) === registro) ?? (personas.length === 1 ? personas[0] : null) : null;
  const terminadas = paraPersona ? persona ? persona.listas - persona.salidas : 0 : fila.listas_sin_salida;
  const sitios = fila.ubicaciones.filter(sitio => sitio.alcanzan > 0).sort((a, b) => b.alcanzan - a.alcanzan);
  const sitio = sitios.find(({ ubicacion_id }) => String(ubicacion_id) === lugar) ?? sitios[0];
  const maximo = Math.min(terminadas, sitio?.alcanzan ?? 0);
  const nombre = enFrase(fila.articulo);
  const sinContar = fila.ubicaciones.filter(({ contada }) => !contada);
  const cambiar = fijar => valor => { fijar(valor); escritura.olvidar(); };
  const paraQuien = persona ? `${persona.nombre}${persona.programa ? ` (${persona.programa})` : ''}` : `el grupo de «${fila.finalidad}»`;
  const contar = lugarSinContar => <ContarAqui key={lugarSinContar.ubicacion_id} actorId={actorId} articuloId={fila.articulo_id} articulo={fila.articulo} sitio={sitioDe(lugarSinContar)} seHace={fila.produccion} recien={fila.por_ingresar} />;
  if (fila.entregables === 0) {
    return <div data-paso={sinContar.length > 0 && fila.por_salir > 0 ? undefined : 'faltan'} className="grid gap-4">
      <Guardado escritura={escritura} />
      <Recuperacion escritura={escritura} />
      <PorQueFaltan fila={fila} />
      {fila.por_salir > 0 && fila.articulo_activo && sinContar.map(contar)}
      {!fila.de_bodega && fila.listas < fila.confirmadas && alAbrirTrabajo && <button type="button" className={sinContar.length > 0 && fila.por_salir > 0 ? secundarioTarjeta : primarioTarjeta} onClick={() => alAbrirTrabajo(fila.id)}>{fila.produccion ? 'Ir a hacerlas' : 'Ir a alistarlas'}</button>}
    </div>;
  }
  return <div data-paso="entregar" className="grid gap-5">
    {conGrupo && personas.length > 0 && <div className="grid gap-2">
      <p className="text-base font-semibold">¿Para quién?</p>
      <SelectorVistas etiqueta="¿Para quién?" actual={paraPersona ? 'persona' : 'grupo'} alElegir={cambiar(fijarDestino)} className="sm:!w-full [&>button]:min-h-14 [&>button]:flex-1"
        opciones={[{ id: 'grupo', nombre: 'Para el grupo', icono: UsersRound }, { id: 'persona', nombre: 'Para una persona', icono: UserRound }]} />
    </div>}
    {paraPersona && personas.length > 1 && <label className={etiqueta} htmlFor={base + 'persona'}>¿Cuál persona?
      <select id={base + 'persona'} className={control} value={registro} onChange={evento => cambiar(fijarRegistro)(evento.target.value)}>
        <option value="" className="texto-indicacion">Elige la persona</option>
        {personas.map(item => <option key={item.registro_id} value={item.registro_id}>{item.nombre}{item.programa ? ` · ${item.programa}` : ''}{item.distinguible ? '' : ' · nombre repetido'}</option>)}
      </select>
    </label>}
    {persona && personas.length === 1 && <p className="text-base">Es para <strong>{persona.nombre}</strong>{persona.programa ? `, de ${persona.programa}` : ''}.</p>}
    {persona && !persona.distinguible && <p role="alert" className="rounded-lg border border-error p-3 text-base">Hay otra persona con el mismo nombre y programa. Pide a Administración que confirme cuál es antes de {verbo.toLowerCase()}.</p>}
    <Lugar id={base + 'lugar'} nombre="¿De dónde salen?" opciones={sitios.map(item => ({ ...sitioDe(item), alcanzan: item.alcanzan }))} valor={String(sitio.ubicacion_id)} alCambiar={cambiar(fijarLugar)}
      detalle={({ alcanzan }) => `alcanzan ${Math.min(alcanzan, fila.por_salir)}`} />
    {paraPersona && !persona ? <><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></> : persona && !persona.distinguible ? null
      : <FormularioCantidades key={`${persona?.registro_id ?? 'grupo'}-${sitio.ubicacion_id}`} escritura={escritura} principal tope={maximo} excede={`Ahora solo ${maximo === 1 ? `se puede ${verbo.toLowerCase()} 1` : `se pueden ${verbo.toLowerCase()} ${maximo}`}.`}
        contadores={[{ campo: 'cantidad', nombre: `¿Cuántas vas a ${verbo.toLowerCase()}?`, maximo, propuesta: maximo, ayuda: `Puedes ${verbo.toLowerCase()} ${maximo === 1 ? '1' : `hasta ${maximo}`}${sitios.length === 1 ? ` de ${sitio.ubicacion}` : ''}.` }]}
        boton={total => total ? `${verbo} ${total}` : verbo}
        confirmar={(_, total) => ({
          titulo: `¿${verbo} ${prendas(total)} de ${nombre}?`,
          descripcion: `Salen de ${sitio.ubicacion} para ${paraQuien}, en «${ceremonia}».`,
          detalle: <p className={'rounded-lg p-3 text-base font-semibold ' + (prestamo ? 'bg-info-suave text-info' : 'bg-aviso-suave')}>{prestamo
            ? `${total === 1 ? 'Queda prestada' : 'Quedan prestadas'} y ${total === 1 ? 'tiene' : 'tienen'} que volver. Esto no se puede borrar: cuando ${total === 1 ? 'vuelva' : 'vuelvan'}, toca «Recibir».`
            : `${total === 1 ? 'Sale' : 'Salen'} de la bodega y no ${total === 1 ? 'vuelve' : 'vuelven'}. Esto no se puede deshacer.`}</p>,
          accion: `Sí, ${verbo.toLowerCase()} ${total}`,
        })}
        alEnviar={({ cantidad }) => void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id + '/entregas', cuerpo: {
          revision: fila.revision, revision_existencia: sitio.revision, ubicacion_id: sitio.ubicacion_id, cantidad, registro_id: persona?.registro_id ?? null,
        }, contexto: resumirContexto(fila.articulo, prendas(cantidad), ceremonia, 'para ' + paraQuien),
          titulo: prestamo ? seHizo(cantidad, 'Se prestó', 'Se prestaron', fila.articulo) : seHizo(cantidad, 'Se entregó', 'Se entregaron', fila.articulo),
          detalle: `Para ${paraQuien}, en «${ceremonia}».` })} />}
    <PorQueFaltan fila={fila} />
    {sinContar.length > 0 && fila.por_salir > fila.entregables && <Plegable titulo={sinContar.length === 1 ? `Contar en ${sinContar[0].ubicacion}` : 'Contar en otros lugares'}>{() => <div className="grid gap-6">{sinContar.map(contar)}</div>}</Plegable>}
  </div>;
}

// ---------------------------------------------------------------- Más opciones: separar y dejar de separar

function Separar({ actorId, fila, ceremonia }) {
  const escritura = useEscritura(actorId, 'renglon-' + fila.id, 'apartar', 'Separar prendas para la ceremonia');
  const [lugar, fijarLugar] = useState('');
  const base = useId();
  const sitios = fila.ubicaciones.filter(sitio => sitio.contada && sitio.disponibles > 0);
  const sitio = sitios.find(({ ubicacion_id }) => String(ubicacion_id) === lugar) ?? sitios[0];
  const maximo = Math.min(fila.por_cubrir, sitio?.disponibles ?? 0);
  if (!sitio) return <div className="grid gap-3"><p className="text-base">No hay guardadas para separar.{!fila.de_bodega && ` Las terminadas que faltan por guardar se separan solas al ${fila.salida === 'prestamo' ? 'prestarlas' : 'entregarlas'}.`}</p><Guardado escritura={escritura} /><Recuperacion escritura={escritura} /></div>;
  return <FormularioCantidades key={sitio.ubicacion_id} escritura={escritura} tope={maximo} excede={`Ahora solo se pueden separar ${maximo}.`}
    contadores={[{ campo: 'cantidad', nombre: '¿Cuántas quieres separar?', maximo, propuesta: maximo, ayuda: `${fila.por_cubrir === 1 ? 'Falta 1' : `Faltan ${fila.por_cubrir}`} por separar.` }]}
    boton={total => total ? `Separar ${total}` : 'Separar'}
    alEnviar={({ cantidad }) => void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id + '/apartados', cuerpo: { revision: sitio.revision, ubicacion_id: sitio.ubicacion_id, cantidad },
      contexto: resumirContexto(fila.articulo, prendas(cantidad), ceremonia, 'de ' + sitio.ubicacion),
      titulo: seHizo(cantidad, 'Se separó', 'Se separaron', fila.articulo), detalle: `Para «${ceremonia}». ${cantidad === 1 ? 'Sigue' : 'Siguen'} en ${sitio.ubicacion}.` })}>
    <p className="text-base">Separarlas evita que se usen en otra ceremonia. Siguen en {sitios.length === 1 ? sitio.ubicacion : 'la bodega'}. No hace falta para {fila.salida === 'prestamo' ? 'prestarlas' : 'entregarlas'}.</p>
    <Lugar id={base + 'lugar'} nombre="¿Dónde están?" opciones={sitios.map(sitioDe)} valor={String(sitio.ubicacion_id)} alCambiar={fijarLugar} />
  </FormularioCantidades>;
}

function DejarDeSeparar({ actorId, fila, ceremonia, apartado }) {
  const escritura = useEscritura(actorId, 'apartado-' + apartado.id, 'liberar', 'Dejar de separar prendas');
  if (!apartado.autorizada) return <p role="status" className="text-base">Hay {cuantas(apartado.pendientes, 'separada', 'separadas')} en {apartado.ubicacion}. Ya no tienes permiso para ese lugar: pídeselo a Administración.</p>;
  return <FormularioCantidades escritura={escritura} tope={apartado.pendientes} excede={`Solo hay ${cuantas(apartado.pendientes, 'separada', 'separadas')}.`}
    contadores={[{ campo: 'cantidad', nombre: '¿Cuántas ya no se separan?', maximo: apartado.pendientes, ayuda: `Hay ${cuantas(apartado.pendientes, 'separada', 'separadas')} en ${apartado.ubicacion}.` }]}
    texto={{ campo: 'motivo', nombre: '¿Por qué?', indicacion: 'Escribe por qué ya no se separan', falta: 'Escribe por qué ya no se separan.' }}
    boton={total => total ? `Dejar de separar ${total}` : 'Dejar de separar'}
    alEnviar={cuerpo => void escritura.enviar.mutate({ ruta: '/api/taller/apartados/' + apartado.id + '/liberacion', cuerpo: { revision: apartado.revision, ...cuerpo },
      contexto: resumirContexto(fila.articulo, prendas(cuerpo.cantidad), ceremonia, apartado.ubicacion),
      titulo: seHizo(cuerpo.cantidad, 'Se dejó de separar', 'Se dejaron de separar', fila.articulo), detalle: `${cuerpo.cantidad === 1 ? 'Estaba separada' : 'Estaban separadas'} para «${ceremonia}» en ${apartado.ubicacion}.` })}>
    <p className="text-base">Se podrán usar en otras ceremonias. Las que ya salieron no cambian.</p>
  </FormularioCantidades>;
}

// ---------------------------------------------------------------- Prendas de una ceremonia

/** Lo único que se ofrece es lo que hoy se puede hacer con esa prenda. */
function accionDe(fila, cancelada) {
  const recibir = fila.pendientes_devolucion > 0 ? { id: 'recibir', nombre: 'Recibir' } : null;
  if (cancelada) return recibir;
  if (fila.entregables > 0) return { id: 'abrir', nombre: fila.salida === 'prestamo' ? 'Prestar' : 'Entregar' };
  if (fila.por_salir > 0) return { id: 'abrir', nombre: fila.sin_contar > 0 ? 'Contar' : 'Ver qué falta' };
  if (!fila.de_bodega && fila.listas < fila.confirmadas) return { id: 'hacer', nombre: 'Terminar primero' };
  return recibir;
}

function EstadoPrenda({ fila, cancelada }) {
  const falta = faltaSalir(fila);
  if (cancelada) return <EstadoOperativo tono="error">Cancelada</EstadoOperativo>;
  if (falta === 0) return <EstadoOperativo tono="exito">{fila.salida === 'prestamo' ? 'Ya se prestaron' : 'Ya se entregaron'}</EstadoOperativo>;
  if (fila.entregables >= falta) return <EstadoOperativo tono="info">Listas para {fila.salida === 'prestamo' ? 'prestar' : 'entregar'}</EstadoOperativo>;
  if (fila.entregables > 0) return <EstadoOperativo tono="info">Se pueden sacar {fila.entregables}</EstadoOperativo>;
  if (fila.por_salir > 0) return <EstadoOperativo tono="aviso">{fila.sin_contar > 0 ? 'Falta contarlas' : 'No hay en la bodega'}</EstadoOperativo>;
  return <EstadoOperativo>Falta terminarlas</EstadoOperativo>;
}

/** abrirId abre de una vez una prenda. Solo puede abrir una fila que la consulta autorizada haya traído. */
export function PrendasFisicas({ actorId, ceremoniaId, ceremonia, alAbrirTrabajo, abrirId = '' }) {
  const consulta = useTaller(actorId, 'ceremonias/' + ceremoniaId + '/inventario', {}, Boolean(ceremoniaId), esquemas.ceremonia);
  const datos = datosAutorizados(consulta);
  const [abierta, fijarAbierta] = useState(() => Number(abrirId) || null);
  const [prestamo, fijarPrestamo] = useState({ id: '', vez: 0 });
  const base = useId();
  const filas = datos?.data.filter(fila => fila.admite_inventario) ?? [];
  const cancelada = Boolean(datos?.cancelada);
  const sinLugares = filas.length > 0 && filas[0].ubicaciones.length === 0;
  const prestamos = filas.flatMap(fila => fila.custodias);
  // * Con un solo préstamo se abre su formulario de una vez. Con varios, la persona elige en la lista cuál recibe.
  const recibirDe = fila => {
    if (fila.custodias.length === 1) fijarPrestamo(({ vez }) => ({ id: fila.custodias[0].id, vez: vez + 1 }));
    else irA('titulo-prestamos-ceremonia');
  };
  const pulsar = (accion, fila) => {
    if (accion.id === 'recibir') recibirDe(fila);
    else if (accion.id === 'hacer') alAbrirTrabajo(fila.id);
    else fijarAbierta(fila.id);
  };
  return <section className="grid gap-4" aria-labelledby="titulo-prendas-fisicas">
    <h2 id="titulo-prendas-fisicas" className="flex scroll-mt-20 items-center font-heading text-xl font-semibold">Entregar y recibir<AyudaModulo id="prendas-ceremonia-taller" /></h2>
    <AvisoConsulta consulta={consulta} />
    {datos && filas.length === 0 && <p className="rounded-xl border bg-card p-4 text-base">Esta ceremonia todavía no tiene prendas para entregar. Anótalas en «Qué prendas».</p>}
    {abrirId && datos && !filas.some(fila => String(fila.id) === abrirId) && <p role="alert" className="rounded-lg border border-error p-4 text-base">Esa prenda ya no está en esta ceremonia o no tienes permiso para verla.</p>}
    {sinLugares && <p role="status" className="rounded-lg border border-aviso bg-aviso-suave p-4 text-base">Todavía no puedes sacar prendas de ningún lugar. Pide a Administración que te dé permiso para la bodega.</p>}
    {filas.length > 0 && <TablaAdaptable amplia etiqueta="Prendas de la ceremonia"
      columnas={[['Prenda'], ['Cómo van'], [cancelada ? 'Se necesitaban' : 'Se necesitan', true], ['Terminadas', true], ['Entregadas', true], ['Prestadas por recibir', true], ['']]}
      filas={filas.map(fila => ({ ...fila, clave: fila.id }))}
      presentar={fila => {
        const accion = accionDe(fila, cancelada);
        const abre = accion?.id === 'abrir';
        // * Abierta, la fila no repite botones: el panel de abajo trae los suyos.
        const visible = abierta !== fila.id;
        return [
          <div key="p"><strong className="block text-base">{fila.articulo}</strong>{fila.finalidad !== fila.articulo && <span className="block text-base text-muted-foreground">{fila.finalidad}</span>}</div>,
          <EstadoPrenda key="e" fila={fila} cancelada={cancelada} />, fila.confirmadas, fila.de_bodega ? 'Ya vienen hechas' : fila.listas, fila.entregadas, fila.pendientes_devolucion,
          <div key="b" className="grid gap-2">
            {visible && accion && <button id={abre ? base + fila.id : undefined} type="button" className={primarioTarjeta} aria-expanded={abre ? false : undefined} aria-label={accion.nombre + ' ' + fila.articulo + ' de ' + fila.finalidad} onClick={() => pulsar(accion, fila)}>{accion.nombre}</button>}
            {visible && !abre && <button id={base + fila.id} type="button" className={secundarioTarjeta} aria-expanded={false} aria-label={'Ver ' + fila.articulo + ' de ' + fila.finalidad} onClick={() => fijarAbierta(fila.id)}>Ver</button>}
          </div>,
        ];
      }}
      detalle={fila => fila.id === abierta && <Desplegado id={base + 'panel' + fila.id} titulo={fila.articulo} subtitulo={resumirContexto(fila.finalidad !== fila.articulo && fila.finalidad, ceremonia)}
        alCerrar={() => { fijarAbierta(null); volverA(base + fila.id); }}>
        <DetallePrenda actorId={actorId} fila={fila} ceremonia={ceremonia} cancelada={cancelada} alAbrirTrabajo={alAbrirTrabajo} alRecibir={() => recibirDe(fila)} />
      </Desplegado>} />}
    {prestamos.length > 0 && <>
      <h3 id="titulo-prestamos-ceremonia" className="scroll-mt-20 font-heading text-lg font-semibold">Prestadas por recibir</h3>
      <ListaCustodias key={prestamo.vez} actorId={actorId} custodias={prestamos} abrirId={prestamo.id} />
    </>}
    <Avisos filas={datos?.incidencias} />
  </section>;
}

function DetallePrenda({ actorId, fila, ceremonia, cancelada, alAbrirTrabajo, alRecibir }) {
  const separadas = fila.apartados.filter(apartado => apartado.pendientes > 0);
  const separables = !cancelada && fila.articulo_activo && fila.por_cubrir > 0 && fila.ubicaciones.some(sitio => sitio.contada);
  const salieron = fila.salida === 'prestamo' ? cuantas(fila.prestadas, 'prestada', 'prestadas') + (fila.devueltas > 0 ? ` y ${fila.devueltas === 1 ? 'volvió 1' : `volvieron ${fila.devueltas}`}` : '') : cuantas(fila.entregadas, 'entregada', 'entregadas');
  const falta = faltaSalir(fila);
  const hay = enLista([
      !fila.de_bodega && cuantas(fila.listas, 'terminada', 'terminadas'), fila.prestadas + fila.entregadas > 0 && salieron, fila.apartadas > 0 && cuantas(fila.apartadas, 'separada', 'separadas'),
  ]);
  return <>
    <p className="text-base">{cancelada ? `Se necesitaban ${fila.confirmadas}` : fila.confirmadas === 1 ? 'Se necesita 1' : `Se necesitan ${fila.confirmadas}`}.{hay && ` Hay ${hay}.`}</p>
    {!cancelada && falta > 0 && <Entregar actorId={actorId} fila={fila} ceremonia={ceremonia} alAbrirTrabajo={alAbrirTrabajo} />}
    {!cancelada && falta === 0 && <p role="status" className="confirma flex items-start gap-2 rounded-lg bg-exito-suave p-3 text-base font-semibold text-exito"><PackageCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{fila.salida === 'prestamo' ? 'Ya se prestaron todas.' : 'Ya se entregaron todas.'}</p>}
    {cancelada && <p role="status" className="text-base">La ceremonia está cancelada: ya no se entrega ni se presta. Lo prestado sí se puede recibir.</p>}
    <div className="acciones">
      {fila.pendientes_devolucion > 0 && <button type="button" className={(cancelada || falta === 0 ? primario : secundario) + ' max-sm:w-full'} onClick={alRecibir}>Recibir las prestadas</button>}
      {alAbrirTrabajo && <button type="button" className={secundario + ' max-sm:w-full'} onClick={() => alAbrirTrabajo(fila.id)}>{fila.de_bodega ? 'Ver nombres e historial' : 'Ver el trabajo'}</button>}
    </div>
    {(separables || separadas.length > 0) && <Plegable titulo="Más opciones">{() => <div className="grid gap-6">
      {separables && <section className="grid gap-3" aria-label="Separar para esta ceremonia"><h4 className="text-lg font-semibold">Separar para esta ceremonia</h4><Separar actorId={actorId} fila={fila} ceremonia={ceremonia} /></section>}
      {separadas.map(apartado => <section key={apartado.id} className="grid gap-3" aria-label={'Dejar de separar las de ' + apartado.ubicacion}><h4 className="text-lg font-semibold">Dejar de separar</h4>
        <DejarDeSeparar actorId={actorId} fila={fila} ceremonia={ceremonia} apartado={apartado} /></section>)}
    </div>}</Plegable>}
  </>;
}

// ---------------------------------------------------------------- De Producción a la bodega

/** Qué hacer con las que pueden salir: entregarlas de una vez o, si se hicieron aquí, guardarlas para después. Nada entra ni sale solo. */
export function Terminadas({ actorId, trabajo, alEntregar }) {
  const consulta = useTaller(actorId, 'ceremonias/' + trabajo.ceremonia_id + '/inventario', {}, true, esquemas.ceremonia);
  const fila = datosAutorizados(consulta)?.data.find(item => item.id === trabajo.id);
  const base = useId();
  if (fila?.de_bodega && !fila.admite_inventario) return <p role="status" className="rounded-xl border bg-card p-4 text-base">Esta prenda se cuenta en «{fila.unidad}» y la bodega solo lleva la cuenta de piezas. Para prestarla o entregarla desde aquí, agrégala en Bodega como «pieza».</p>;
  if (!fila || !fila.admite_inventario || (!fila.de_bodega && fila.listas === 0)) return null;
  const verbo = fila.salida === 'prestamo' ? 'Prestarlas' : 'Entregarlas';
  const guardar = fila.produccion && fila.por_ingresar > 0;
  const entregar = !fila.cancelada && fila.por_salir > 0;
  if (!guardar && !entregar) {
    return fila.de_bodega && !fila.cancelada ? <p role="status" className="flex items-start gap-2 rounded-xl border border-exito bg-exito-suave p-4 text-base font-semibold text-exito"><PackageCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{fila.salida === 'prestamo' ? 'Ya se prestaron todas.' : 'Ya se entregaron todas.'}</p> : null;
  }
  return <div className="grid items-start gap-4 lg:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
    {entregar && <section className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby={base + 'entregar'}>
      <h2 id={base + 'entregar'} className="font-heading text-xl font-semibold">{verbo}</h2>
      <p className="text-base">{fila.de_bodega ? `${fila.por_salir === 1 ? 'Falta 1' : `Faltan ${fila.por_salir}`} de ${fila.confirmadas} por salir para la ceremonia.`
        : `Hay ${cuantas(fila.por_salir, 'terminada', 'terminadas')} que todavía no ${fila.por_salir === 1 ? 'ha' : 'han'} salido para la ceremonia.`}</p>
      <button type="button" className={trabajo.saldos.pendientes > 0 ? secundarioTarjeta : primarioTarjeta} onClick={() => alEntregar(trabajo)}>{fila.entregables > 0 ? verbo : fila.sin_contar > 0 ? 'Contar y ' + verbo.toLowerCase() : 'Ver qué falta para ' + verbo.toLowerCase()}</button>
    </section>}
    {guardar && <GuardarEnBodega actorId={actorId} trabajo={trabajo} fila={fila} />}
  </div>;
}

function GuardarEnBodega({ actorId, trabajo, fila }) {
  const escritura = useEscritura(actorId, 'renglon-' + trabajo.id, 'ingreso', 'Guardar prendas terminadas en la bodega');
  const [lugar, fijarLugar] = useState('');
  const base = useId();
  const contadas = fila.ubicaciones.filter(({ contada }) => contada);
  const sitio = contadas.find(({ ubicacion_id }) => String(ubicacion_id) === lugar) ?? contadas[0];
  const { por_ingresar: maximo } = fila;
  return <section data-paso="guardar" className="grid gap-4 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby={base + 'titulo'}>
    <h2 id={base + 'titulo'} className="font-heading text-xl font-semibold">Guardar en la bodega</h2>
    <p className="text-base">{fila.ingresadas > 0 ? `De las ${fila.listas} terminadas, ${fila.ingresadas === 1 ? '1 ya se guardó' : `${fila.ingresadas} ya se guardaron`} y ${maximo === 1 ? '1 no' : `${maximo} no`}.` : `${maximo === 1 ? 'Hay 1 terminada' : `Hay ${maximo} terminadas`} sin guardar.`} Es opcional: al {fila.salida === 'prestamo' ? 'prestarlas' : 'entregarlas'} se anota solo.</p>
    {fila.ubicaciones.length === 0 && <p role="status" className="rounded-lg border border-aviso bg-aviso-suave p-3 text-base">Todavía no tienes permiso para guardar en ningún lugar. Pídeselo a Administración.</p>}
    {!sitio && fila.ubicaciones.map(item => <ContarAqui key={item.ubicacion_id} actorId={actorId} articuloId={fila.articulo_id} articulo={fila.articulo} sitio={sitioDe(item)} seHace recien={maximo} />)}
    {sitio && <FormularioCantidades key={sitio.ubicacion_id} escritura={escritura} tope={maximo} excede={`Solo hay ${cuantas(maximo, 'terminada', 'terminadas')} sin guardar.`}
      contadores={[{ campo: 'cantidad', nombre: '¿Cuántas vas a guardar?', maximo, propuesta: maximo, ayuda: `Hay ${maximo} sin guardar.` }]}
      boton={total => total ? `Guardar ${total}` : 'Guardar'}
      alEnviar={({ cantidad }) => void escritura.enviar.mutate({ ruta: '/api/taller/renglones/' + fila.id + '/ingresos', cuerpo: { revision: fila.revision, ubicacion_id: sitio.ubicacion_id, cantidad },
        contexto: resumirContexto(fila.articulo, prendas(cantidad), trabajo.ceremonia, 'en ' + sitio.ubicacion),
        titulo: seHizo(cantidad, 'Se guardó', 'Se guardaron', fila.articulo), detalle: `En ${sitio.ubicacion}. ${cantidad === 1 ? 'Es' : 'Son'} para «${trabajo.ceremonia}».` })}>
      {contadas.length === 1 ? <p className="text-base">Se guardan en <strong>{sitio.ubicacion}</strong>.</p>
        : <Lugar id={base + 'lugar'} nombre="¿Dónde las guardas?" opciones={contadas.map(sitioDe)} valor={String(sitio.ubicacion_id)} alCambiar={fijarLugar} />}
    </FormularioCantidades>}
  </section>;
}
