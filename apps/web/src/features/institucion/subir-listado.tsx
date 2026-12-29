import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, CheckCheck, ChevronLeft, ChevronRight, CircleAlert, Columns3, Download, FileSpreadsheet, FileUp, ListChecks, Pencil, Save, ShieldQuestion, Undo2, Users } from 'lucide-react';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { descargarPlantilla, descargarResumen, resultadosFila, type LineaResumen } from './descargas';
import { ArchivoNoLegible, leerListado, type Hoja } from './leer-listado';
import { enOtraCeremonia, fueraDelGrupo } from './en-otra-ceremonia';
import { avisar as avisarArriba } from '@/shared/utils/avisar';
import { campos as todosLosCampos, columnasConDuda, construir, nombreDe, parecidos, porPreguntar, problemaDeColumnas, proponer, unir, type CampoListado, type FilaListado } from './listado-archivo';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, CampoLista, Confirmacion, Dialogo, EstadoConsulta, Plegable, SelectorVistas, Vacio } from './piezas';
import { Pasos, Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { agrupacion, graduandos, listadoGuardado, revisionListado, type ListadoGuardado, type ResultadoFila } from './portal-contrato';
import { Autorizacion, camposDe, CamposDeGraduando, faltasDe, filaDe, textoOpcion, tiposDocumento, tituloCeremonia, type CamposGraduando, type CeremoniaAbierta } from './un-graduando';

const pasos = ['Archivo', 'Columnas', 'Revisar', 'Listo'];
const POR_PAGINA = 20;
type Guardado = { resultado: ListadoGuardado; lineas: LineaResumen[]; fuera: number };

/** Archivo, columnas, revisión y resultado. El archivo no sale de este equipo: solo viajan las columnas elegidas. */
export function SubirListado({ portal }: { portal: Portal }) {
  const { valor, institucion, titulo } = portal;
  const agrupa = agrupacion(institucion.tipo);
  const [paso, irA] = useState(0);
  const [elegida, elegir] = useState(/^\d+$/.test(valor('subir')) ? valor('subir') : '');
  const [archivo, fijarArchivo] = useState<{ nombre: string; hojas: Hoja[] } | null>(null);
  const [hoja, elegirHoja] = useState(0);
  const [columnas, fijarColumnas] = useState<CampoListado[]>([]);
  const [tipo, elegirTipo] = useState<string>(agrupa.documento);
  const [uniones, fijarUniones] = useState<Record<string, string>>({});
  const [filas, fijarFilas] = useState<FilaListado[]>([]);
  const [guardado, guardar] = useState<Guardado | null>(null);
  const opciones = useConsulta(portal, '/graduandos', graduandos, { evento_id: valor('graduacion') });
  const ceremonias: CeremoniaAbierta[] = (opciones.datos?.graduaciones ?? []).filter(fila => !valor('graduacion') || String(fila.id) === valor('graduacion'))
    .flatMap(fila => fila.ceremonias.map(ceremonia => ({ ...ceremonia, fecha: fila.fecha, sede: fila.sede })));
  const ceremonia = ceremonias.find(fila => String(fila.id) === elegida) ?? (ceremonias.length === 1 ? ceremonias[0] : undefined);
  const inscritos = useConsulta(portal, '/graduandos', graduandos, { evento_id: valor('graduacion'), ceremonia_id: ceremonia?.id }, Boolean(ceremonia));
  useEffect(() => { titulo.current?.focus(); }, [paso, titulo]);

  const tabla = archivo?.hojas[hoja]?.tabla;
  const leidas = useMemo(() => tabla ? construir(tabla, columnas, tipo) : [], [tabla, columnas, tipo]);
  const programas = inscritos.vigentes?.programas;
  const grupos = useMemo(() => parecidos(leidas, programas), [leidas, programas]);
  // * Se pregunta solo lo que no se reconoció: una columna, o cuál hoja trae a los graduandos.
  const utiles = archivo?.hojas.filter(una => !problemaDeColumnas(proponer(una.tabla), agrupa.el)).length ?? 0;
  const dudas = useMemo(() => tabla ? columnasConDuda(tabla, proponer(tabla), agrupa.el) : [], [tabla, agrupa.el]);
  const conDuda = utiles > 1 || dudas.length > 0 || porPreguntar(grupos).length > 0;
  const abrirHoja = (hojas: Hoja[], indice: number) => { elegirHoja(indice); fijarColumnas(proponer(hojas[indice].tabla)); fijarUniones({}); };
  const revisar = () => { fijarFilas(unir(leidas, grupos, uniones)); irA(2); };
  const salir = () => portal.actualizar({ subir: '' });

  let cuerpo: ReactNode;
  if (paso === 0) cuerpo = <PasoArchivo portal={portal} ceremonias={ceremonias} ceremonia={ceremonia} elegir={elegir} consulta={opciones.consulta} archivo={archivo?.nombre} leidas={tabla?.filas.length}
    alLeer={(nombre, hojas) => { fijarArchivo({ nombre, hojas }); abrirHoja(hojas, Math.max(0, hojas.findIndex(una => !problemaDeColumnas(proponer(una.tabla), agrupa.el)))); }}
    esperando={Boolean(ceremonia) && inscritos.consulta.isPending} continuar={() => conDuda || !leidas.length ? irA(1) : revisar()} />;
  else if (paso === 1 && archivo && tabla) {
    const problema = problemaDeColumnas(columnas, agrupa.el);
    const preguntadas = dudas;
    const columna = (indice: number) => <CampoLista key={tabla.encabezados[indice] + indice} etiqueta={tabla.encabezados[indice]} value={columnas[indice]}
      ayuda={'En tu archivo: ' + (tabla.filas.map(fila => fila.celdas[indice]).filter(Boolean).slice(0, 2).join(' · ') || 'vacía')}
      onChange={evento => fijarColumnas(actuales => actuales.map((campo, posicion) => posicion === indice ? evento.target.value as CampoListado : campo))}>
      <option value="">No usar esta columna</option>{todosLosCampos.filter(campo => campo !== 'grupo' || institucion.tipo === 'colegio').map(campo => <option key={campo} value={campo}>{nombreCampo(campo, agrupa.nombre)}</option>)}
    </CampoLista>;
    cuerpo = <>
      <Tarjeta titulo={dudas.length ? 'No reconocimos algo. ¿Qué es?' : '¿Está bien cada columna?'}>
        <p className="text-base text-muted-foreground">Encontramos {tabla.filas.length === 1 ? 'una persona' : `${tabla.filas.length} personas`} en «{archivo.nombre}».{dudas.length > 0 && ' Dinos solo qué trae cada una de estas columnas.'}</p>
        {archivo.hojas.length > 1 && <CampoLista etiqueta="Hoja del archivo" value={hoja} onChange={evento => abrirHoja(archivo.hojas, Number(evento.target.value))}>{archivo.hojas.map((una, indice) => <option key={indice} value={indice}>{una.nombre} · {una.tabla.filas.length}</option>)}</CampoLista>}
        {preguntadas.length > 0 && <div className="grid gap-4 md:grid-cols-2">{preguntadas.map(columna)}</div>}
        {preguntadas.length < tabla.encabezados.length && <Plegable key={String(dudas.length > 0)} abierto={!dudas.length} titulo={`Columnas que ya emparejamos (${tabla.encabezados.length - preguntadas.length})`}>
          <div className="grid gap-4 md:grid-cols-2">{tabla.encabezados.map((_, indice) => indice).filter(indice => !preguntadas.includes(indice)).map(columna)}</div>
        </Plegable>}
        {columnas.includes('numero_documento') && <CampoLista etiqueta="Si una fila no dice el tipo de documento, es" value={tipo} onChange={evento => elegirTipo(evento.target.value)}>{tiposDocumento.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}</CampoLista>}
      </Tarjeta>
      {grupos.length > 0 && !problema && <Tarjeta titulo={institucion.tipo === 'colegio' ? 'Estos grados se parecen' : 'Estos programas se parecen'}>
        <p className="text-base text-muted-foreground">Si son el mismo, elige cómo queda escrito.</p>
        <div className="grid gap-4 md:grid-cols-2">{grupos.map(grupo => <CampoLista key={grupo.clave} etiqueta={grupo.nombres.map(uno => uno.nombre).join(' / ')} value={uniones[grupo.clave] ?? grupo.sugerido}
          onChange={evento => fijarUniones(actuales => ({ ...actuales, [grupo.clave]: evento.target.value }))}>
          {grupo.nombres.map(uno => <option key={uno.nombre} value={uno.nombre}>Dejar todos como {uno.nombre}</option>)}<option value="">Son distintos, no unir</option>
        </CampoLista>)}</div>
      </Tarjeta>}
      {problema && <Aviso tono="aviso">{problema}</Aviso>}
      <div className="acciones flex-row-reverse">
        <Boton disabled={Boolean(problema) || !leidas.length} onClick={revisar}>Revisar las filas<ChevronRight aria-hidden="true" className="size-5" /></Boton>
        <Boton variante="outline" onClick={() => irA(0)}>Atrás</Boton>
      </div>
    </>;
  } else if (paso === 2 && ceremonia) cuerpo = <PasoRevisar portal={portal} ceremonia={ceremonia} filas={filas} cambiar={fijarFilas} programas={programas ?? []} atras={() => irA(conDuda ? 1 : 0)} columnas={() => irA(1)} tipoSupuesto={columnas.includes('numero_documento') && !columnas.includes('tipo_documento') ? tiposDocumento.find(([id]) => id === tipo)?.[1] : undefined} alGuardar={dato => { guardar(dato); irA(3); }} />;
  else if (guardado && ceremonia) cuerpo = <PasoListo portal={portal} ceremonia={ceremonia} guardado={guardado} />;

  return <>
    {paso < 3 && <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start sm:w-auto" onClick={salir}>Volver sin subir</Boton>}
    <EncabezadoOperativo nivel={1} titulo="Subir el listado" icono={FileUp} referencia={titulo} ayuda={<AyudaModulo id="subir-listado" />}
      descripcion={ceremonia ? tituloCeremonia(ceremonia) : 'Usa el Excel que ya tengas. No hace falta cambiarle nada.'} />
    <Pasos nombres={pasos} actual={paso} />
    <div key={paso} className="aparece grid gap-4">{cuerpo}</div>
  </>;
}

function nombreCampo(campo: CampoListado, agrupa: string): string {
  switch (campo) {
    case 'nombres': return 'Nombres';
    case 'apellidos': return 'Apellidos';
    case 'nombre': return 'Nombre completo';
    case 'tipo_documento': return 'Tipo de documento';
    case 'numero_documento': return 'Número de documento';
    case 'programa': return agrupa;
    case 'grupo': return 'Grupo, si va aparte';
    case 'correo': return 'Correo';
    case 'telefono': return 'Celular';
    default: return 'No usar esta columna';
  }
}

function PasoArchivo({ portal, ceremonias, ceremonia, elegir, consulta, archivo, leidas, esperando, alLeer, continuar }: {
  portal: Portal; ceremonias: readonly CeremoniaAbierta[]; ceremonia?: CeremoniaAbierta; elegir: (id: string) => void; consulta: Parameters<typeof EstadoConsulta>[0]['consulta'];
  archivo?: string; leidas?: number; esperando: boolean; alLeer: (nombre: string, hojas: Hoja[]) => void; continuar: () => void;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const [leyendo, leer] = useState(false);
  const [error, avisar] = useState('');
  const [encima, marcar] = useState(false);
  async function abrir(elegido?: File) {
    if (!elegido || leyendo) return;
    leer(true);
    avisar('');
    try { alLeer(elegido.name, await leerListado(elegido)); } catch (fallo) {
      avisar(fallo instanceof ArchivoNoLegible ? fallo.message : 'No pudimos leer el archivo. Vuelve a elegirlo.');
    } finally { leer(false); if (entrada.current) entrada.current.value = ''; }
  }
  if (!ceremonias.length) return consulta.isPending || consulta.isError ? <EstadoConsulta consulta={consulta} cargando="Buscando tus ceremonias…" /> : <Vacio icono={Users} titulo="No hay ceremonias que reciban listado">Cuando Master Express programe una graduación, aquí subes su listado.</Vacio>;
  return <>
    <Tarjeta titulo={ceremonias.length > 1 ? 'Elige la ceremonia y el archivo' : 'Elige el archivo'}>
      {ceremonias.length > 1 && <CampoLista etiqueta="Ceremonia" value={ceremonia?.id ?? ''} onChange={evento => elegir(evento.target.value)}>
        <option value="" className="texto-indicacion">Elige la ceremonia</option>{ceremonias.map(fila => <option key={fila.id} value={fila.id}>{tituloCeremonia(fila)}</option>)}
      </CampoLista>}
      <input ref={entrada} type="file" accept=".xlsx,.csv,.txt,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={evento => void abrir(evento.target.files?.[0])} />
      <button type="button" disabled={leyendo} onClick={() => entrada.current?.click()} onDragOver={evento => { evento.preventDefault(); marcar(true); }} onDragLeave={() => marcar(false)}
        onDrop={evento => { evento.preventDefault(); marcar(false); void abrir(evento.dataTransfer.files[0]); }} aria-pressed={encima || Boolean(archivo)}
        className="opcion-tarjeta min-h-40 place-content-center justify-items-center gap-2 border-dashed text-center">
        <FileSpreadsheet aria-hidden="true" className="size-9 text-muted-foreground" />
        <span className="text-lg font-semibold [overflow-wrap:anywhere]">{leyendo ? 'Leyendo el archivo…' : archivo ?? 'Elegir archivo'}</span>
        <span className="text-base text-muted-foreground">{archivo ? `${leidas === 1 ? 'Una fila' : `${leidas} filas`} · Toca para cambiarlo` : 'Excel o CSV, con las columnas que ya uses'}</span>
      </button>
      {error && <Aviso>{error}</Aviso>}
      <div className="grid gap-2 sm:flex sm:items-center"><span className="text-base text-muted-foreground">¿No tienes uno?</span>
        <Boton variante="outline" icono={Download} onClick={() => void descargarPlantilla(portal).catch(() => avisar('No pudimos preparar la plantilla. Vuelve a intentar.'))}>Descargar la plantilla</Boton></div>
    </Tarjeta>
    <div className="acciones flex-row-reverse"><Boton disabled={!archivo || !ceremonia || leyendo || esperando} onClick={continuar}>Continuar<ChevronRight aria-hidden="true" className="size-5" /></Boton></div>
  </>;
}

const grupoDe = (estado: ResultadoFila['estado']) => estado === 'lista' ? 'listas' : estado === 'inscrita' ? 'ya' : estado === 'revision' ? 'revision' : 'resolver';
/** Está dos veces en el archivo o ya estaba en el listado. Se quita de la subida, nunca de la ceremonia. */
const esRepetida = ({ estado, mensaje }: ResultadoFila) => estado === 'inscrita' || (estado === 'confirmar' && mensaje.startsWith('Tiene el mismo nombre que la fila'));
const tonos = { lista: 'exito', inscrita: 'neutro', revision: 'info', error: 'error', correccion: 'aviso', confirmar: 'aviso' } as const;

function PasoRevisar({ portal, ceremonia, filas, cambiar, programas, atras, columnas, tipoSupuesto, alGuardar }: {
  portal: Portal; ceremonia: CeremoniaAbierta; filas: FilaListado[]; cambiar: (cambio: (filas: FilaListado[]) => FilaListado[]) => void; programas: readonly string[]; atras: () => void; columnas: () => void;
  /** El tipo que se puso a los documentos que no lo decían. */ tipoSupuesto?: string; alGuardar: (guardado: Guardado) => void;
}) {
  const refrescar = useRefrescar(portal);
  const [fuera, sacar] = useState<ReadonlySet<number>>(new Set());
  const [vista, ver] = useState('');
  const [pagina, cambiarPagina] = useState(1);
  const [corrigiendo, corregir] = useState<FilaListado | null>(null);
  const [autorizada, autorizar] = useState(false);
  const [falta, marcar] = useState('');
  const [cambio, avisarCambio] = useState(false);
  const [paraTodas, confirmarTodas] = useState<'mover' | 'dos' | null>(null);
  const activas = useMemo(() => filas.filter(fila => !fuera.has(fila.posicion)), [filas, fuera]);
  // * Varias correcciones seguidas se comprueban juntas.
  const [porMirar, mirar] = useState(activas);
  useEffect(() => { const espera = setTimeout(() => mirar(activas), 500); return () => clearTimeout(espera); }, [activas]);
  const ruta = `${portal.ruta}/ceremonias/${ceremonia.id}/listado`;
  const consulta = useQuery({
    queryKey: ['revision-listado', portal.actorId, ceremonia.id, porMirar],
    queryFn: async () => ({ de: porMirar, data: (await enviar(ruta + '/revision', { filas: porMirar }, revisionListado)).data }),
    enabled: porMirar.length > 0, retry: false, networkMode: 'always', gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, placeholderData: previa => previa,
  });
  const envio = useEnvio<{ data: ListadoGuardado }>(error => { if (error.codigo === 'listado_por_resolver') { avisarCambio(true); void consulta.refetch(); return true; } return false; });
  const comprobando = porMirar !== activas || consulta.isPlaceholderData || consulta.isFetching;
  const revisadas = consulta.data && activas.length ? consulta.data.de.map((fila, indice) => ({ fila, resultado: consulta.data.data[indice] })).filter(({ fila, resultado }) => resultado && !fuera.has(fila.posicion)) : [];
  const cuantas = (grupo: string) => revisadas.filter(({ resultado }) => grupoDe(resultado.estado) === grupo).length;
  const [listas, resolver, ya, revision] = ['listas', 'resolver', 'ya', 'revision'].map(cuantas);
  const actual = vista || (resolver ? 'resolver' : 'listas');
  const visibles = actual === 'fuera' ? filas.filter(fila => fuera.has(fila.posicion)).map(fila => ({ fila, resultado: undefined })) : revisadas.filter(({ resultado }) => grupoDe(resultado.estado) === actual);
  const ultima = Math.max(1, Math.ceil(visibles.length / POR_PAGINA));
  const enPagina = Math.min(pagina, ultima);
  const porGuardar = listas + revision;
  const quieto = envio.ocupado || envio.incierto;
  const repetidas = revisadas.filter(({ resultado }) => esRepetida(resultado)).map(({ fila }) => fila.posicion);
  const enOtra = enOtraCeremonia(revisadas);
  const juntas = enOtra.juntas.length;
  const decidirTodas = (decision: 'mover' | 'dos') => {
    const elegidas = new Set(enOtra.juntas);
    cambiar(todas => todas.map(fila => elegidas.has(fila.posicion) ? { ...fila, decision } : fila));
    confirmarTodas(null);
    avisarArriba.exito(decision === 'mover' ? `${juntas} personas pasan a esta ceremonia.` : `${juntas} personas van en las dos ceremonias.`, 'Están en «Listas». Se aplica cuando guardes el listado.');
  };
  const quitar = (posiciones: readonly number[]) => sacar(actuales => new Set([...actuales, ...posiciones]));
  const reemplazar = (nueva: FilaListado) => cambiar(todas => todas.map(fila => fila.posicion === nueva.posicion ? nueva : fila));

  function guardar() {
    if (!autorizada) { marcar('Marca esta casilla para guardar.'); return; }
    avisarCambio(false);
    // * Solo viaja lo que ya está resuelto; Laravel lo revisa otra vez y guarda todo o nada.
    const listasParaIr = revisadas.filter(({ resultado }) => grupoDe(resultado.estado) !== 'resolver');
    const lineas = [
      ...revisadas.map(({ fila, resultado }) => ({ fila, resultado: grupoDe(resultado.estado) === 'resolver' ? 'No se guardó' : resultado.estado === 'lista' ? fila.decision === 'corregir' ? 'Corregida' : fila.decision === 'mover' ? 'Movida a esta ceremonia' : 'Agregada' : resultadosFila[resultado.estado], detalle: resultado.mensaje })),
      ...filas.filter(fila => fuera.has(fila.posicion)).map(fila => ({ fila, resultado: 'No se guardó', detalle: 'Quitaste esta fila antes de guardar.' })),
    ].sort((a, b) => a.fila.posicion - b.fila.posicion);
    void envio.enviar({ filas: listasParaIr.map(({ fila }) => fila), autorizacion: true }, cuerpo => enviar(ruta, cuerpo, listadoGuardado), ({ data }) => {
      void refrescar();
      alGuardar({ resultado: data, lineas, fuera: resolver + fuera.size });
    });
  }

  if (!consulta.data && activas.length) return <><EstadoConsulta consulta={consulta} cargando="Revisando cada fila…" /><Boton variante="outline" className="justify-self-start" onClick={atras}>Atrás</Boton></>;
  return <>
    <section aria-label="Resumen" className="grid gap-1 rounded-xl border border-border bg-card p-4 sm:p-5">
      <p aria-live="polite" className="font-heading text-xl font-semibold">{comprobando ? 'Comprobando…' : porGuardar === 0 ? (ya && !resolver ? 'Todas ya están en el listado' : resolver && enOtra.total === resolver ? `Solo falta decidir qué hacer con ${resolver === 1 ? 'una persona que aparece' : `${resolver} personas que aparecen`} en otra ceremonia` : 'Ninguna está lista todavía') : `${listas} de ${filas.length} ${listas === 1 ? 'está lista' : 'están listas'}`}</p>
      <p className="text-base text-muted-foreground">Lo demás no se guarda hasta resolverlo. Nadie se borra ni se repite.{tipoSupuesto && ` Los documentos sin tipo quedan como ${tipoSupuesto.toLowerCase()}.`}</p>
      <div className="acciones mt-2">
        {repetidas.length > 0 && <Boton variante="outline" icono={Ban} disabled={quieto || comprobando} onClick={() => { quitar(repetidas); avisarArriba.exito(repetidas.length === 1 ? 'Quitamos una fila repetida.' : `Quitamos ${repetidas.length} filas repetidas.`, 'Están en «Quitadas», por si necesitas volver a incluir alguna.'); }}>Quitar todas las repetidas ({repetidas.length})</Boton>}
        <Boton variante="outline" icono={Columns3} disabled={quieto} onClick={columnas}>Cambiar las columnas</Boton>
      </div>
    </section>
    <EstadoConsulta consulta={consulta} cargando="" />
    <fieldset disabled={quieto} className="grid min-w-0 gap-4">
      <SelectorVistas etiqueta="Filas del archivo" actual={actual} alElegir={id => { ver(id); cambiarPagina(1); }} opciones={[
        { id: 'resolver', nombre: 'Por resolver', icono: CircleAlert, cantidad: resolver }, { id: 'listas', nombre: 'Listas', icono: ListChecks, cantidad: listas },
        ...(revision ? [{ id: 'revision', nombre: 'Necesitan revisión', icono: ShieldQuestion, cantidad: revision }] : []),
        ...(ya ? [{ id: 'ya', nombre: 'Ya están', icono: CheckCheck, cantidad: ya }] : []),
        ...(fuera.size ? [{ id: 'fuera', nombre: 'Quitadas', icono: Ban, cantidad: fuera.size }] : []),
      ]} />
      {actual === 'revision' && <Aviso tono="info">Su documento ya existe con otros datos. Al guardar, Master Express las revisa y te responde aquí. No tienes que hacer nada.</Aviso>}
      {actual === 'resolver' && juntas > 1 && <section aria-label="Ya están en otra ceremonia" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="grid gap-1">
          <h3 className="text-lg font-semibold">{juntas} personas ya están en otra ceremonia</h3>
          <p className="text-base text-muted-foreground">Decide por todas de una vez, o una por una más abajo.</p>
        </div>
        <div className="acciones">
          <Boton disabled={comprobando} onClick={() => confirmarTodas('mover')}>Mover todas aquí ({juntas})</Boton>
          <Boton variante="outline" disabled={comprobando} onClick={() => confirmarTodas('dos')}>Todas van en las dos ({juntas})</Boton>
        </div>
        {fueraDelGrupo(enOtra).map(texto => <p key={texto} className="text-base">{texto}</p>)}
      </section>}
      {!visibles.length && <Vacio icono={ListChecks} titulo={actual === 'resolver' ? 'No queda nada por resolver' : 'No hay filas aquí'} />}
      <ul key={actual} className="aparece grid gap-3 lg:grid-cols-2">{visibles.slice((enPagina - 1) * POR_PAGINA, enPagina * POR_PAGINA).map(({ fila, resultado }) => <li key={fila.posicion} className="grid content-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="grid gap-1">
          <EncabezadoTarjeta estado={<span className="text-sm text-muted-foreground">Fila {fila.posicion}</span>}><EstadoOperativo tono={resultado ? tonos[resultado.estado] : 'neutro'}>{resultado ? resultadosFila[resultado.estado] : 'Quitada'}</EstadoOperativo></EncabezadoTarjeta>
          <h3 className="text-base font-semibold [overflow-wrap:anywhere]">{nombreDe(fila) || 'Sin nombre'}</h3>
          <p className="text-base text-muted-foreground [overflow-wrap:anywhere]">{[fila.programa, fila.numero_documento ? `${fila.tipo_documento} ${fila.numero_documento}` : 'Sin documento'].filter(Boolean).join(' · ')}</p>
          {resultado && Object.values(resultado.errores).length > 0 ? [...new Set([resultado.mensaje, ...Object.values(resultado.errores)])].map(texto => <p key={texto} className="text-base font-medium text-error">{texto}</p>)
            : resultado?.estado === 'lista' && (fila.decision === 'mover' || fila.decision === 'dos') ? <p className="text-base font-medium">{fila.decision === 'mover' ? 'Pasa a esta ceremonia.' : 'Va en las dos ceremonias.'}</p>
            : resultado?.mensaje && resultado.estado !== 'revision' && <p className="text-base font-medium">{resultado.mensaje}</p>}
        </div>
        {resultado ? <div className="grid gap-2">
          {resultado.opciones.map(opcion => <Boton key={opcion} ancho variante={resultado.estado === 'inscrita' ? 'outline' : 'default'} disabled={comprobando} onClick={() => reemplazar({ ...fila, decision: opcion })}>{textoOpcion(resultado, opcion)}</Boton>)}
          {resultado.estado === 'lista' && (fila.decision === 'mover' || fila.decision === 'dos') && <Boton ancho variante="outline" icono={Undo2} aria-label={`Volver a decidir la fila ${fila.posicion}`} onClick={() => reemplazar({ ...fila, decision: undefined })}>Volver a decidir</Boton>}
          <div className="grid grid-cols-2 gap-2">
            <Boton ancho variante="outline" icono={Pencil} aria-label={`Corregir la fila ${fila.posicion}`} onClick={() => corregir(fila)}>Corregir</Boton>
            <Boton ancho variante="outline" icono={Ban} aria-label={`Quitar la fila ${fila.posicion}`} onClick={() => quitar([fila.posicion])}>Quitar</Boton>
          </div>
        </div> : <Boton ancho variante="outline" icono={Undo2} aria-label={`Volver a incluir la fila ${fila.posicion}`} onClick={() => sacar(actuales => new Set([...actuales].filter(una => una !== fila.posicion)))}>Volver a incluir</Boton>}
      </li>)}</ul>
      {visibles.length > POR_PAGINA && <Paginador pagina={enPagina} ultima={ultima} total={visibles.length} desde={(enPagina - 1) * POR_PAGINA + 1} hasta={Math.min(enPagina * POR_PAGINA, visibles.length)} ocupado={false} cambiar={cambiarPagina} />}
      {porGuardar > 0 && <Autorizacion valor={autorizada} cambiar={valor => { autorizar(valor); marcar(''); }} error={falta} />}
    </fieldset>
    {cambio && <Aviso tono="aviso">El listado cambió mientras lo revisabas y no se guardó nada. Ya lo revisamos otra vez: mira lo que quedó por resolver.</Aviso>}
    {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    {resolver > 0 && porGuardar > 0 && !comprobando && <p className="text-base text-muted-foreground">{resolver === 1 ? 'Una fila queda por fuera.' : `${resolver} filas quedan por fuera.`} Puedes resolverlas ahora o subirlas después.</p>}
    <div className="acciones flex-row-reverse">
      {envio.incierto ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton>
        : <Boton key="guardar" icono={Save} disabled={quieto || comprobando || consulta.isError || porGuardar === 0} onClick={guardar}>{envio.ocupado ? 'Guardando…' : listas ? `Guardar ${listas} ${listas === 1 ? 'graduando' : 'graduandos'}` : revision ? 'Enviar a revisión' : 'Guardar'}</Boton>}
      <Boton key="atras" variante="outline" disabled={quieto} onClick={atras}>Atrás</Boton>
    </div>
    <Confirmacion abierta={paraTodas !== null} cambiar={abierta => { if (!abierta) confirmarTodas(null); }} titulo={paraTodas === 'mover' ? `¿Mover a ${juntas} personas a esta ceremonia?` : `¿Dejar a ${juntas} personas en las dos ceremonias?`}
      descripcion={paraTodas === 'mover' ? `Salen de la otra ceremonia y quedan solo en «${ceremonia.nombre}». Se aplica cuando guardes el listado.` : `Siguen donde están y también quedan en «${ceremonia.nombre}». Se aplica cuando guardes el listado.`}
      accion={paraTodas === 'mover' ? `Mover a las ${juntas}` : `Dejar a las ${juntas} en las dos`} confirmar={() => { if (paraTodas) decidirTodas(paraTodas); }} />
    {corrigiendo && <CorregirFila portal={portal} fila={corrigiendo} errores={revisadas.find(({ fila }) => fila === corrigiendo)?.resultado.errores ?? {}} programas={[...new Set([...programas, ...filas.flatMap(fila => fila.programa ?? [])])]}
      cerrar={() => corregir(null)} alCorregir={nueva => { reemplazar(nueva); corregir(null); }} />}
  </>;
}

function CorregirFila({ portal, fila, errores, programas, cerrar, alCorregir }: { portal: Portal; fila: FilaListado; errores: Readonly<Record<string, string>>; programas: readonly string[]; cerrar: () => void; alCorregir: (fila: FilaListado) => void }) {
  const agrupa = agrupacion(portal.institucion.tipo);
  const [valores, fijar] = useState<CamposGraduando>(camposDe(fila, agrupa.documento));
  const [marcados, marcar] = useState(errores);
  return <Dialogo abierto amplio cerrar={cerrar} titulo={`Corregir la fila ${fila.posicion}`} descripcion="Tu archivo no cambia: se corrige solo lo que vas a guardar.">
    <form noValidate className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      const faltas = faltasDe(valores, agrupa.el);
      marcar(faltas);
      if (!Object.keys(faltas).length) alCorregir(filaDe(valores, fila.posicion));
    }}>
      <CamposDeGraduando portal={portal} valores={valores} cambiar={cambios => { fijar(actual => ({ ...actual, ...cambios })); marcar({}); }} errores={marcados} programas={programas} conContacto />
      <AccionesEnvio envio={{ ocupado: false, incierto: false, aviso: '', reintentar: () => undefined }} accion="Listo" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

function PasoListo({ portal, ceremonia, guardado }: { portal: Portal; ceremonia: CeremoniaAbierta; guardado: Guardado }) {
  const { resultado, lineas, fuera } = guardado;
  const [error, avisar] = useState('');
  const partes = [['Graduandos agregados', resultado.agregados], ['Corregidos', resultado.corregidos], ['Movidos desde otra ceremonia', resultado.movidos], ['Ya estaban', resultado.ya_estaban], ['En revisión de Master Express', resultado.en_revision], ['No se guardaron', fuera]] as const;
  return <Tarjeta className="mx-auto w-full max-w-2xl">
    <div className="grid justify-items-center gap-2 text-center"><CheckCheck aria-hidden="true" className="size-10 text-exito" /><h2 className="font-heading text-2xl font-bold">Listado guardado</h2><p className="text-base text-muted-foreground">{ceremonia.nombre}</p></div>
    <dl className="grid gap-2">{partes.filter(([, cantidad], indice) => cantidad > 0 || indice === 0).map(([nombre, cantidad]) => <div key={nombre} className="flex items-baseline justify-between gap-4 border-b border-border pb-2 text-base"><dt>{nombre}</dt><dd className="text-xl font-bold tabular-nums">{cantidad}</dd></div>)}</dl>
    {fuera > 0 && <Plegable titulo="Por qué no se guardaron"><ul className="grid gap-2 text-base">{lineas.filter(linea => linea.resultado === 'No se guardó').slice(0, 50).map(({ fila, detalle }) => <li key={fila.posicion}><strong>Fila {fila.posicion}, {nombreDe(fila) || 'sin nombre'}:</strong> {detalle}</li>)}</ul></Plegable>}
    {error && <Aviso>{error}</Aviso>}
    <div className="acciones">
      <Boton icono={Users} onClick={() => portal.actualizar({ subir: '', ceremonia: ceremonia.id, pagina: '', buscar: '', pendiente: '' })}>Ver graduandos</Boton>
      <Boton variante="outline" icono={Download} onClick={() => void descargarResumen(portal, tituloCeremonia(ceremonia), resultado, lineas).catch(() => avisar('No pudimos preparar el resumen. Vuelve a intentar.'))}>Descargar resumen</Boton>
    </div>
  </Tarjeta>;
}
