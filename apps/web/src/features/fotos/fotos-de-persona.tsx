import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Clock, Eye, ImagePlus, Images, ImageOff, Send, Undo2, Users } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Volver } from '@/features/graduandos/portal-comun';
import { cuantasFotos } from '@/features/graduandos/fotos-contrato';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, mensajeInstitucion, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, Boton, Campo, CampoTexto, Confirmacion, Dialogo, EstadoConsulta, Fila, Opciones, Plegable, Vacio } from '@/features/institucion/piezas';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { AvanceDeSubida, avisarReenvio, consultaViva, EstadoPago, queIncluye, useRefrescarFotos } from './comun';
import { admiteFotos, CLAVE_FOTOS, compartido, MOTIVOS_AVISO, persona as contratoPersona, personas, publicado, reenviado, retirado, RUTA_FOTOS, type FotoDePersona, type Persona } from './contrato';
import { agregarSubidas, useSubidas } from './subidas';
import { FotoPrivada, Visor } from './visor';

const ruta = (foto: { id: number }) => `${RUTA_FOTOS}/${foto.id}/liviana`;

export default function FotosDePersonaVista({ actorId, id, volver, deCeremonia }: { actorId: number; id: number; volver: () => void; deCeremonia: boolean }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const { listas } = useSubidas(actorId, id);
  const consulta = useQuery({
    queryKey: [CLAVE_FOTOS, actorId, 'persona', id], ...consultaViva, queryFn: ({ signal }) => leer(`${RUTA_FOTOS}/personas/${id}`, contratoPersona, signal),
    // Mientras se preparan las versiones se mira más seguido.
    refetchInterval: ({ state }) => state.data?.data.fotos.some(foto => foto.archivo === 'procesando') ? 3000 : 20000,
  });
  const { refetch } = consulta;
  useEffect(() => { if (listas > 0) void refetch(); }, [listas, refetch]);
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const listo = Boolean(datos);
  useEffect(() => { if (listo) { titulo.current?.focus(); window.scrollTo(0, 0); } }, [listo]);
  return <div className="grid gap-5">
    <Volver alVolver={volver}>{deCeremonia ? 'Graduandos de la ceremonia' : 'Fotos'}</Volver>
    <EstadoConsulta consulta={consulta} cargando="Abriendo sus fotos…" />
    {datos && <>
      <EncabezadoOperativo nivel={1} referencia={titulo} titulo={datos.nombre} icono={Images} descripcion={[datos.documento ?? 'Sin documento', datos.programa].filter(Boolean).join(' · ')} acciones={<Subir actorId={actorId} persona={datos} />} />
      <LoComprado persona={datos} />
      <AvanceDeSubida actorId={actorId} registroId={id} />
      <PorPublicar persona={datos} />
      <Publicadas persona={datos} />
      <Historial persona={datos} />
    </>}
  </div>;
}

function Subir({ actorId, persona }: { actorId: number; persona: Persona }) {
  const entrada = useRef<HTMLInputElement>(null);
  return <>
    <input ref={entrada} type="file" multiple accept="image/jpeg,image/png" tabIndex={-1} aria-hidden="true" className="sr-only"
      onChange={evento => { const archivos = Array.from(evento.target.files ?? []); evento.target.value = ''; agregarSubidas(actorId, archivos.map(archivo => ({ archivo, registroId: persona.id, persona: persona.nombre }))); }} />
    <Boton icono={ImagePlus} onClick={() => entrada.current?.click()}>Subir fotos</Boton>
  </>;
}

function LoComprado({ persona: { nombre, ceremonia, compras, aviso } }: { persona: Persona }) {
  const refrescar = useRefrescarFotos();
  const envio = useEnvio<{ data: { en_cola: boolean } }>();
  return <section aria-label="Ceremonia y compra" className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Fila titulo="Institución">{ceremonia.institucion}</Fila><Fila titulo="Ceremonia">{ceremonia.nombre}</Fila><Fila titulo="Fecha">{fechaLarga(ceremonia.fecha)}{ceremonia.cancelada && ' · Cancelada'}</Fila>
      {compras.map(una => <div key={una.venta_id} className="min-w-0 sm:col-span-2 lg:col-span-3"><dt className="text-sm text-muted-foreground">Compra {una.folio}</dt>
        <dd className="mt-1 flex flex-wrap items-center gap-3 text-base font-medium [overflow-wrap:anywhere]">{una.paquetes.join(' y ')}: {queIncluye(una)} <EstadoPago compra={una} /></dd></div>)}
    </dl>
    {!compras.some(admiteFotos) && <Aviso tono="aviso">{compras.length === 0 ? 'No ha comprado.' : 'Su compra no incluye fotos digitales.'} <span className="font-normal">Puedes subirlas, pero solo se publican cuando compre un paquete con fotos.</span></Aviso>}
    {aviso?.estado === 'fallido' && <Aviso tono="error"><div className="grid gap-3"><p>No se pudo avisar que sus fotos están listas. <span className="font-normal">{MOTIVOS_AVISO[aviso.motivo ?? ''] ?? 'El correo no salió.'}</span></p>{envio.aviso && <p className="font-normal">{envio.aviso}</p>}
      <div className="acciones"><Boton variante="outline" className="text-foreground" disabled={envio.ocupado} onClick={() => envio.enviarSinClave(() => enviar(`${RUTA_FOTOS}/avisos/${aviso.id}/reenvio`, {}, reenviado), ({ data }) => { avisarReenvio(data.en_cola, nombre); refrescar(); })}>Volver a avisar</Boton></div></div></Aviso>}
    {aviso && ['pendiente', 'enviando'].includes(aviso.estado) && <p className="text-base text-muted-foreground">El correo «Tus fotos están listas» está en cola.</p>}
  </section>;
}

/** Cada foto se abre grande; la casilla la incluye o la saca de lo que se va a hacer. */
function Cuadricula({ fotos, elegidas, alternar, abrir, children }: { fotos: readonly FotoDePersona[]; elegidas: ReadonlySet<number>; alternar: (id: number) => void; abrir: (indice: number) => void; children?: (foto: FotoDePersona) => ReactNode }) {
  return <ul className="album">{fotos.map((foto, indice) => <li key={foto.id} className="grid content-start gap-1">
    {foto.archivo === 'lista' ? <button type="button" onClick={() => abrir(indice)} aria-label={`Ver grande ${foto.nombre}`} className="album__foto"><FotoPrivada ruta={ruta(foto)} alt="" className="size-full object-cover" /></button>
      : <span role="status" className="album__foto !grid place-content-center justify-items-center gap-1 p-2 text-center text-sm">{foto.archivo === 'procesando' ? <><Clock aria-hidden="true" className="size-6 text-muted-foreground" />Preparando la foto…</> : <><ImageOff aria-hidden="true" className="size-6 text-error" />No se pudo leer. Quítala y súbela otra vez.</>}</span>}
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={elegidas.has(foto.id)} onChange={() => alternar(foto.id)} className="size-5 shrink-0 accent-[hsl(var(--primary))]" /><span className="min-w-0 truncate" title={foto.nombre}>{foto.nombre}</span></label>
    {children?.(foto)}
  </li>)}</ul>;
}

function PorPublicar({ persona }: { persona: Persona }) {
  const refrescar = useRefrescarFotos();
  const fotos = persona.fotos.filter(foto => foto.estado === 'borrador');
  // Se guarda lo que se saca, no lo que se incluye: una foto recién subida entra sola a la revisión.
  const [fuera, sacar] = useState<ReadonlySet<number>>(new Set());
  const [abierta, abrir] = useState<number | null>(null);
  const [compartir, elegirFoto] = useState<FotoDePersona | null>(null);
  const [pregunta, preguntar] = useState<'publicar' | 'quitar' | null>(null);
  const [cambio, avisarCambio] = useState('');
  const posibles = persona.compras.filter(admiteFotos);
  const [elegida, elegirCompra] = useState('');
  const compra = posibles.find(una => una.venta_id === elegida) ?? (posibles.length === 1 ? posibles[0] : undefined);
  const envio = useEnvio<unknown>(error => {
    refrescar();
    if (error.codigo !== 'cantidad_distinta') return false;
    avisarCambio(error.aviso);
    preguntar('publicar');
    return true;
  });
  // La que no se pudo leer nunca se publica: solo se puede quitar.
  const incluidas = fotos.filter(foto => !fuera.has(foto.id) && foto.archivo !== 'fallo');
  const sobrantes = fotos.filter(foto => !incluidas.includes(foto)).map(foto => foto.id);
  const elegidas = new Set(incluidas.map(foto => foto.id));
  const visibles = fotos.filter(foto => foto.archivo === 'lista');
  if (fotos.length === 0) return persona.fotos.some(foto => foto.estado === 'publicada') ? null
    : <Vacio icono={ImagePlus} titulo="Todavía no tiene fotos">Sube una o varias, JPG o PNG de hasta 25 MB cada una. Nadie las ve hasta que las publiques.</Vacio>;
  const yaPublicadas = compra ? persona.fotos.filter(foto => foto.estado === 'publicada' && foto.venta_id === compra.venta_id).length : 0;
  const quedarian = yaPublicadas + incluidas.length;
  const diferencia = compra && compra.digitales > 0 ? quedarian - compra.digitales : 0;
  const cuenta = !compra ? '' : compra.digitales === 0 ? 'El paquete de esta compra no dice cuántas fotos trae. Confirma que las incluye.'
    : diferencia === 0 ? `Son las ${compra.digitales} que compró.` : diferencia > 0 ? `${diferencia === 1 ? 'Sobra' : 'Sobran'} ${diferencia}: compró ${compra.digitales} y quedarían ${quedarian}.` : `${diferencia === -1 ? 'Falta' : 'Faltan'} ${-diferencia}: compró ${compra.digitales} y quedarían ${quedarian}.`;
  const distinta = compra !== undefined && quedarian !== compra.digitales;
  // La cámara guarda la fecha. Si no es la de la ceremonia, quizá se mezclaron las memorias.
  const deOtroDia = incluidas.filter(foto => foto.tomada_el && foto.tomada_el !== persona.ceremonia.fecha);
  const listas = incluidas.length > 0 && incluidas.every(foto => foto.archivo === 'lista');
  const ids = incluidas.map(foto => foto.id);
  const alternar = (id: number) => sacar(antes => { const nuevas = new Set(antes); if (!nuevas.delete(id)) nuevas.add(id); return nuevas; });
  const publicar = () => compra && envio.enviar({ venta_id: compra.venta_id, fotos: ids, ...(distinta || cambio ? { confirmo_cantidad: true } : {}) }, cuerpo => enviar(`${RUTA_FOTOS}/personas/${persona.id}/publicacion`, cuerpo, publicado, ['fotos', 'venta_id']), () => {
    avisar.exito(ids.length === 1 ? 'Se publicó 1 foto.' : `Se publicaron ${ids.length} fotos.`, compra.pagada ? `${persona.nombre} ya puede verlas y descargarlas.` : `${persona.nombre} ve la muestra. La descarga se abre al completar el pago.`);
    avisarCambio('');
    refrescar();
  });
  const quitar = () => envio.enviar({ fotos: sobrantes }, cuerpo => enviar(`${RUTA_FOTOS}/personas/${persona.id}/descarte`, cuerpo, publicado, ['fotos']), () => { avisar.exito(sobrantes.length === 1 ? 'Se quitó 1 foto.' : `Se quitaron ${sobrantes.length} fotos.`, 'Nadie las había visto.'); refrescar(); });
  return <section aria-labelledby="por-publicar" className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="por-publicar" className="font-heading text-xl font-semibold">Por publicar ({fotos.length})</h2><EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Nadie las ve</EstadoOperativo></div>
    <p className="text-base">¿Todas son de <strong>{persona.nombre}</strong>? Desmarca la que no. Toca una foto para verla grande.</p>
    <Cuadricula fotos={fotos} elegidas={elegidas} alternar={alternar} abrir={indice => abrir(visibles.indexOf(fotos[indice]))}>{foto => foto.archivo === 'lista' && <button type="button" onClick={() => elegirFoto(foto)} aria-label={foto.personas > 1 ? `${foto.nombre} sale en ${foto.personas} personas` : `Compartir ${foto.nombre} con otra persona`} className="inline-flex min-h-11 items-center gap-2 text-left text-sm font-semibold text-[hsl(var(--interactivo))] underline underline-offset-4"><Users aria-hidden="true" className="size-4 shrink-0" />{foto.personas > 1 ? `Sale en ${foto.personas} personas` : 'Compartir'}</button>}</Cuadricula>
    {posibles.length > 1 && <Opciones etiqueta="¿De qué compra son?" valor={compra?.venta_id ?? ''} alElegir={elegirCompra} opciones={posibles.map(una => ({ valor: una.venta_id, etiqueta: una.paquetes.join(' y '), detalle: `${queIncluye(una)} · ${una.folio}` }))} />}
    {compra && incluidas.length > 0 && <Aviso tono={diferencia === 0 && compra.digitales > 0 ? 'exito' : 'aviso'}>{cuenta}</Aviso>}
    {deOtroDia.length > 0 && <Aviso tono="aviso">{deOtroDia.length === 1 ? `${deOtroDia[0].nombre} se tomó otro día.` : `${deOtroDia.length} fotos se tomaron otro día.`} <span className="font-normal text-foreground">La ceremonia es del {fechaLarga(persona.ceremonia.fecha)}. Revisa que no sean de otra.</span></Aviso>}
    {!persona.ceremonia.ya_paso && <Aviso tono="info">Se publican desde el {fechaLarga(persona.ceremonia.fecha)}, el día de la ceremonia.</Aviso>}
    {!listas && incluidas.length > 0 && <p role="status" className="text-base text-muted-foreground">Estamos preparando las fotos. En un momento podrás publicarlas.</p>}
    {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    <div className="acciones">
      {sobrantes.length > 0 && !envio.incierto && <Boton key="quitar" variante="outline" icono={Undo2} disabled={envio.ocupado} onClick={() => preguntar('quitar')}>{sobrantes.length === 1 ? 'Quitar la que no va' : `Quitar las ${sobrantes.length} que no van`}</Boton>}
      {envio.incierto ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>Volver a intentar</Boton>
        : posibles.length > 0 && persona.ceremonia.ya_paso && <Boton key="publicar" icono={Send} disabled={envio.ocupado || !listas || !compra} onClick={() => { avisarCambio(''); preguntar('publicar'); }}>{envio.ocupado ? 'Publicando…' : `Publicar ${cuantasFotos(ids.length)}`}</Boton>}
    </div>
    <Confirmacion amplia abierta={pregunta === 'publicar'} cambiar={valor => { if (!valor) preguntar(null); }} titulo={`¿Publicar ${cuantasFotos(ids.length)} de ${persona.nombre}?`} accion="Publicar" confirmar={publicar}
      descripcion={`${persona.ceremonia.institucion}, ${persona.ceremonia.nombre}. ${compra?.paquetes.join(' y ') ?? ''}. ${cambio || cuenta} ${compra?.pagada ? 'Podrá descargarlas de una vez.' : 'Debe un saldo: verá una muestra con marca de agua.'}`}
      detalle={<ul aria-label="Fotos que se publican" className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">{incluidas.map(foto => <li key={foto.id} className="album__foto !size-16"><FotoPrivada ruta={ruta(foto)} alt={foto.nombre} className="size-full object-cover" /></li>)}</ul>} />
    <Confirmacion amplia peligro abierta={pregunta === 'quitar'} cambiar={valor => { if (!valor) preguntar(null); }} titulo={`¿Quitar ${cuantasFotos(sobrantes.length)}?`} descripcion={`Dejan de estar en ${persona.nombre}. Si otra persona también las tiene, allá se quedan.`} accion="Quitar" confirmar={quitar} />
    <Visor fotos={visibles} abierta={abierta} cerrar={() => abrir(null)} ruta={ruta} nombre={persona.nombre} acciones={foto => <Boton variante="outline" className="text-foreground" onClick={() => alternar(foto.id)}>{fuera.has(foto.id) ? 'Incluir esta foto' : 'No es de esta persona'}</Boton>} />
    {compartir && <Compartir foto={compartir} persona={persona} cerrar={() => elegirFoto(null)} />}
  </section>;
}

function Publicadas({ persona }: { persona: Persona }) {
  const refrescar = useRefrescarFotos();
  const fotos = persona.fotos.filter(foto => foto.estado === 'publicada');
  const [marcadas, marcar] = useState<ReadonlySet<number>>(new Set());
  const [abierta, abrir] = useState<number | null>(null);
  const [retirando, retirar] = useState(false);
  const [motivo, escribir] = useState('');
  const [falta, avisarFalta] = useState('');
  const envio = useEnvio<{ data: { cantidad: number; vistas: number; descargadas: number } }>(() => { refrescar(); });
  const ids = fotos.filter(foto => marcadas.has(foto.id)).map(foto => foto.id);
  if (fotos.length === 0) return null;
  const visibles = fotos.filter(foto => foto.archivo === 'lista');
  const alternar = (id: number) => marcar(antes => { const nuevas = new Set(antes); if (!nuevas.delete(id)) nuevas.add(id); return nuevas; });
  function confirmar(evento: FormEvent) {
    evento.preventDefault();
    if (motivo.trim().length < 5) { avisarFalta('Escribe por qué se retira. Queda guardado.'); return; }
    envio.enviar({ fotos: ids, motivo: motivo.trim() }, cuerpo => enviar(`${RUTA_FOTOS}/personas/${persona.id}/retiro`, cuerpo, retirado, ['motivo', 'fotos']), ({ data }) => {
      avisar.exito(data.cantidad === 1 ? 'Se retiró 1 foto.' : `Se retiraron ${data.cantidad} fotos.`, data.descargadas > 0 ? `${persona.nombre} ya no las ve, pero había descargado ${data.descargadas}.` : `${persona.nombre} ya no las ve.`);
      marcar(new Set()); retirar(false); escribir(''); refrescar();
    });
  }
  return <section aria-labelledby="publicadas" className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="publicadas" className="font-heading text-xl font-semibold">Publicadas ({fotos.length})</h2><EstadoOperativo tono="exito"><Check aria-hidden="true" />{fotos.filter(foto => foto.vista).length} vistas · {fotos.filter(foto => foto.descargada).length} descargadas</EstadoOperativo></div>
    <p className="text-base">Marca las que quieras retirar.</p>
    <Cuadricula fotos={fotos} elegidas={marcadas} alternar={alternar} abrir={indice => abrir(visibles.indexOf(fotos[indice]))}>{foto => <span className="flex items-center gap-1 text-sm text-muted-foreground">{foto.descargada ? 'La descargó' : foto.vista ? <><Eye aria-hidden="true" className="size-4" />La vio</> : 'Sin ver'}{foto.personas > 1 && ` · Sale en ${foto.personas} personas`}</span>}</Cuadricula>
    <div className="acciones">
      <Boton variante="outline" onClick={() => marcar(ids.length === fotos.length ? new Set() : new Set(fotos.map(foto => foto.id)))}>{ids.length === fotos.length ? 'Desmarcar todas' : 'Marcar todas'}</Boton>
      <Boton variante="destructive" disabled={ids.length === 0} onClick={() => { envio.limpiar(); retirar(true); }}>{ids.length === 0 ? 'Retirar fotos' : `Retirar ${cuantasFotos(ids.length)}`}</Boton>
    </div>
    <Dialogo abierto={retirando} cerrar={() => retirar(false)} bloqueado={envio.ocupado || envio.incierto} titulo={`¿Retirar ${cuantasFotos(ids.length)} de ${persona.nombre}?`} descripcion="Deja de verlas y de descargarlas al instante. El motivo queda guardado con tu nombre.">
      <form noValidate onSubmit={confirmar} className="grid gap-4">
        <CampoTexto etiqueta="¿Por qué se retiran?" indicacion="Escribe el motivo" maxLength={300} value={motivo} error={falta || envio.errores.motivo} onChange={evento => { escribir(evento.target.value); avisarFalta(''); }} />
        <AccionesEnvio envio={envio} accion="Retirar" ocupadoTexto="Retirando…" peligro cancelar={envio.incierto ? undefined : () => retirar(false)} />
      </form>
    </Dialogo>
    <Visor fotos={visibles} abierta={abierta} cerrar={() => abrir(null)} ruta={ruta} nombre={persona.nombre} />
  </section>;
}

/** La misma foto en otra persona de la ceremonia: se guarda una sola vez y cada quien la publica aparte. */
function Compartir({ foto, persona, cerrar }: { foto: FotoDePersona; persona: Persona; cerrar: () => void }) {
  const refrescar = useRefrescarFotos();
  const [buscar, escribir] = useState('');
  const [texto, aplicar] = useState('');
  const [elegidas, elegir] = useState<ReadonlyMap<number, string>>(new Map());
  const envio = useEnvio<{ data: { puestas: number } }>();
  useEffect(() => { const espera = setTimeout(() => aplicar(buscar.trim()), 300); return () => clearTimeout(espera); }, [buscar]);
  const consulta = useQuery({
    queryKey: [CLAVE_FOTOS, 'compartir', persona.ceremonia.id, texto], retry: false, networkMode: 'always', queryFn: ({ signal }) => leer(`${RUTA_FOTOS}/ceremonias/${persona.ceremonia.id}?${parametros({ buscar: texto })}`, personas, signal),
  });
  const filas = consulta.data?.data.filter(una => una.id !== persona.id) ?? [];
  const alternar = (id: number, nombre: string) => elegir(antes => { const nuevas = new Map(antes); if (!nuevas.delete(id)) nuevas.set(id, nombre); return nuevas; });
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="¿Quién más sale en esta foto?" descripcion="La foto no se sube otra vez. Queda por publicar en cada persona que elijas.">
    <form noValidate className="grid gap-4" onSubmit={evento => { evento.preventDefault(); envio.enviarSinClave(() => enviar(`${RUTA_FOTOS}/${foto.id}/personas`, { registros: [...elegidas.keys()] }, compartido, ['registros']), ({ data }) => {
      if (data.puestas === 0) avisar.info('Ya la tenían.', 'No hubo cambios.');
      else avisar.exito(data.puestas === 1 ? 'Quedó en 1 persona más.' : `Quedó en ${data.puestas} personas más.`, 'Abre a cada una para publicarla.');
      refrescar(); cerrar();
    }); }}>
      <div className="flex items-center gap-4"><span className="album__foto !size-20 shrink-0"><FotoPrivada ruta={ruta(foto)} alt={foto.nombre} className="size-full object-cover" /></span>
        <Campo className="flex-1" type="search" etiqueta="Buscar en esta ceremonia" indicacion="Busca por nombre o documento" value={buscar} onChange={evento => escribir(evento.target.value)} /></div>
      {consulta.isError ? <p role="alert" className="text-base text-error">{mensajeInstitucion(consulta.error instanceof ErrorSesion ? consulta.error : null)}</p> : <ul className="grid max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">
        {filas.map(una => <li key={una.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 p-3 text-base"><input type="checkbox" checked={elegidas.has(una.id)} onChange={() => alternar(una.id, una.nombre)} className="size-5 shrink-0 accent-[hsl(var(--primary))]" /><span className="min-w-0 [overflow-wrap:anywhere]"><strong>{una.nombre}</strong><span className="block text-sm text-muted-foreground">{[una.documento, una.programa].filter(Boolean).join(' · ')}</span></span></label></li>)}
        {filas.length === 0 && <li className="p-3 text-base text-muted-foreground">{consulta.isPending ? 'Buscando…' : 'Nadie coincide.'}</li>}
      </ul>}
      {elegidas.size > 0 && <p role="status" className="text-base">Elegiste a {[...elegidas.values()].join(', ')}.</p>}
      <AccionesEnvio envio={envio} accion="Agregar la foto" deshabilitado={elegidas.size === 0} cancelar={cerrar} />
    </form>
  </Dialogo>;
}

const HECHOS: Record<string, [string, string]> = { publicada: ['Publicó', 'exito'], retirada: ['Retiró', 'error'], quitada: ['Quitó sin publicar', 'neutro'] };
function Historial({ persona: { historial } }: { persona: Persona }) {
  if (historial.length === 0) return null;
  return <Plegable titulo={`Historial (${historial.length})`}><ol className="grid gap-3">{historial.map((uno, indice) => <li key={indice} className="text-base [overflow-wrap:anywhere]"><strong>{HECHOS[uno.accion]?.[0] ?? uno.accion} {cuantasFotos(uno.cantidad)}</strong>
    <span className="block text-muted-foreground">{uno.por} · {fechaColombiana(uno.en)}</span>{uno.motivo && <span className="block">Motivo: {uno.motivo}</span>}</li>)}</ol></Plegable>;
}
