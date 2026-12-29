import { useEffect, useState, type FormEvent, type MutableRefObject } from 'react';
import { ChevronLeft, ChevronRight, Minus, Plus, Save, Send } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { celularCompleto, FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { fechaLarga, hoyEnColombia } from './fechas';
import { Pedido } from './pedido';
import { enviar, useEnvio } from './peticiones-http';
import { Aviso, AyudaModulo, Boton, Campo, CampoCantidad, CampoCelular, CampoFecha, CampoHora, CampoLista, CampoTexto, EstadoConsulta, Vacio } from './piezas';
import { Pasos, Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { agrupacion } from './portal-contrato';
import { serviciosDistintos } from './servicios-distintos';
import { nombresServicios, respuestaSolicitud, servicios, type DatosSolicitud, type DetalleSolicitud } from './solicitudes-contrato';

/** `servicios` nulo: usa los del día. */
type Ceremonia = { nombre: string; hora: string; cuantos: string; programas: string; servicios: string[] | null; otro: string };
export type Formulario = {
  id: number | null; revision: number; paso: number; sede: string; fecha: string; lugar: string; ceremonias: Ceremonia[];
  servicios: string[]; otro: string; contacto: string; celular: string; observaciones: string;
  /** La solicitud de la que se copió. */
  copia: string;
};
type Guardado = MutableRefObject<{ institucion: number; formulario: Formulario } | null>;
const nombresPasos = ['El día', 'Ceremonias', 'Servicios', 'Revisar'];
const ceremoniaVacia: Ceremonia = { nombre: '', hora: '', cuantos: '', programas: '', servicios: null, otro: '' };

function desde(portal: Portal, borrador?: DetalleSolicitud): Formulario {
  const datos: DatosSolicitud = borrador?.datos ?? {};
  const sedes = portal.institucion.sedes;
  return {
    id: borrador?.id ?? null, revision: borrador?.revision ?? 0, paso: 0, sede: String(datos.sede_id ?? (sedes.length === 1 ? sedes[0].id : '')),
    fecha: datos.fecha ?? '', lugar: datos.lugar ?? '',
    ceremonias: datos.ceremonias?.map(fila => ({ nombre: fila.nombre ?? '', hora: fila.hora ?? '', cuantos: String(fila.graduandos_previstos ?? ''), programas: fila.programas_previstos ?? '', servicios: fila.servicios ?? null, otro: fila.servicio_otro ?? '' })) ?? [ceremoniaVacia],
    servicios: datos.servicios ?? [], otro: datos.servicio_otro ?? '', contacto: datos.contacto_nombre ?? '', celular: datos.contacto_celular ?? '', observaciones: datos.observaciones ?? '', copia: '',
  };
}

/** Otra fecha u otra sede es otra solicitud. Se copian la sede, los servicios y el contacto; la fecha y las ceremonias, no. */
export function copiaDe(portal: Portal, { id, datos }: DetalleSolicitud): Formulario {
  const nueva = desde(portal);
  return {
    ...nueva, copia: String(id), sede: portal.institucion.sedes.some(sede => sede.id === datos.sede_id) ? String(datos.sede_id) : nueva.sede,
    servicios: datos.servicios ?? [], otro: datos.servicio_otro ?? '', contacto: datos.contacto_nombre ?? '', celular: datos.contacto_celular ?? '',
  };
}

const o = (texto: string) => texto.trim() || null;
const comoServicios = (elegidos: string[], otro: string) => ({ servicios: elegidos, servicio_otro: elegidos.includes('otro') ? o(otro) : null });
function comoSolicitud(f: Formulario): DatosSolicitud {
  // * Con una sola ceremonia, los servicios del día son los suyos.
  const varias = f.ceremonias.length > 1;
  const dia = comoServicios(f.servicios, f.otro);
  return {
    ...(f.sede ? { sede_id: Number(f.sede) } : {}), fecha: o(f.fecha), lugar: o(f.lugar),
    ceremonias: f.ceremonias.map(fila => ({ nombre: o(fila.nombre), hora: o(fila.hora), graduandos_previstos: fila.cuantos ? Number(fila.cuantos) : null, programas_previstos: o(fila.programas), ...(varias && fila.servicios && serviciosDistintos(comoServicios(fila.servicios, fila.otro), dia) ? comoServicios(fila.servicios, fila.otro) : {}) })),
    ...dia, contacto_nombre: o(f.contacto), contacto_celular: o(f.celular), observaciones: o(f.observaciones),
  };
}

/** Lo que falta en cada paso, con el nombre del campo en la solicitud. */
export function faltantes(f: Formulario, paso: number, hoy = hoyEnColombia()): Record<string, string> {
  const faltan: Record<string, string> = {};
  if (paso === 0) {
    if (!f.sede) faltan.sede_id = 'Elige la sede.';
    if (!f.fecha) faltan.fecha = 'Elige la fecha.';
    else if (f.fecha < hoy) faltan.fecha = 'Elige hoy o una fecha futura.';
    if (f.contacto.trim().length < 2) faltan.contacto_nombre = 'Escribe el nombre de la persona de contacto.';
    if (!celularCompleto(f.celular)) faltan.contacto_celular = FALTA_CELULAR;
  }
  if (paso === 1) f.ceremonias.forEach((fila, indice) => {
    const cuantos = Number(fila.cuantos);
    if (!Number.isInteger(cuantos) || cuantos < 1 || cuantos > 5000) faltan[`ceremonias.${indice}.graduandos_previstos`] = 'Escribe cuántos graduandos esperan. Puede ser aproximado.';
  });
  if (paso === 2) {
    if (f.servicios.includes('otro') && !f.otro.trim()) faltan.servicio_otro = 'Cuenta en pocas palabras qué más necesitan.';
    if (f.ceremonias.length > 1) f.ceremonias.forEach((fila, indice) => {
      if (fila.servicios?.includes('otro') && !fila.otro.trim()) faltan[`ceremonias.${indice}.servicio_otro`] = 'Cuenta en pocas palabras qué más necesita esta ceremonia.';
    });
  }
  return faltan;
}
const pasoDe = (campo: string) => /servicio|observaciones/.test(campo) ? 2 : campo.startsWith('ceremonias') ? 1 : 0;
const camposServidor = ['sede_id', 'fecha', 'lugar', 'servicios', 'servicio_otro', 'contacto_nombre', 'contacto_celular', 'observaciones',
  ...Array.from({ length: 6 }, (_, i) => ['nombre', 'hora', 'graduandos_previstos', 'programas_previstos', 'servicios', 'servicio_otro'].map(campo => `ceremonias.${i}.${campo}`)).flat()].map(campo => 'datos.' + campo);

export function PedirGraduacion({ portal, guardado }: { portal: Portal; guardado: Guardado }) {
  const pedido = portal.valor('pedir');
  const id = /^\d+$/.test(pedido) ? Number(pedido) : null;
  const copiar = id === null && /^\d+$/.test(portal.valor('copiar')) ? portal.valor('copiar') : '';
  const escrito = guardado.current?.institucion === portal.institucion.id && guardado.current.formulario.id === id ? guardado.current.formulario : null;
  const previo = copiar && escrito?.copia !== copiar ? null : escrito;
  const { consulta, vigentes } = useConsulta(portal, '/solicitudes/' + (id ?? copiar), respuestaSolicitud, {}, (id !== null || copiar !== '') && !previo);
  if (previo || (id === null && !copiar)) return <Asistente portal={portal} guardado={guardado} inicial={previo ?? desde(portal)} />;
  if (!vigentes) return <EstadoConsulta consulta={consulta} cargando={copiar ? 'Copiando los datos…' : 'Abriendo tu borrador…'} />;
  if (copiar) return <Asistente key={'copia' + copiar} portal={portal} guardado={guardado} inicial={copiaDe(portal, vigentes.data)} />;
  if (vigentes.data.estado !== 'borrador') return <Vacio titulo="Esta solicitud ya se envió"><Boton onClick={() => portal.ir({ seccion: 'solicitudes', solicitud: id ?? undefined })}>Ver solicitud</Boton></Vacio>;
  return <Asistente key={id} portal={portal} guardado={guardado} inicial={desde(portal, vigentes.data)} />;
}

function Asistente({ portal, guardado, inicial }: { portal: Portal; guardado: Guardado; inicial: Formulario }) {
  const refrescar = useRefrescar(portal);
  const [f, fijar] = useState(inicial);
  const [faltan, marcar] = useState<Record<string, string>>({});
  // * Desde Revisar se corrige una parte y se vuelve, sin repasar los demás pasos.
  const [corrigiendo, corregir] = useState(false);
  const envio = useEnvio<{ data: DetalleSolicitud }>(error => {
    const campos = Object.fromEntries(Object.entries(error.mensajes).map(([campo, texto]) => [campo.replace(/^datos\./, ''), texto]));
    if (!Object.keys(campos).length) return false;
    marcar(campos);
    irA(Math.min(...Object.keys(campos).map(pasoDe)));
    return false;
  });
  const agrupa = agrupacion(portal.institucion.tipo);
  const { titulo } = portal;
  useEffect(() => { guardado.current = { institucion: portal.institucion.id, formulario: f }; }, [f, guardado, portal.institucion.id]);
  useEffect(() => { titulo.current?.focus(); }, [f.paso, titulo]);

  const cambiar = (cambios: Partial<Formulario>, campo?: string) => { fijar(actual => ({ ...actual, ...cambios })); if (campo) marcar(({ [campo]: _, ...resto }) => resto); };
  const irA = (paso: number) => fijar(actual => ({ ...actual, paso }));
  const deCeremonia = (indice: number, cambios: Partial<Ceremonia>, campo: string) => {
    fijar(actual => ({ ...actual, ceremonias: actual.ceremonias.map((fila, posicion) => posicion === indice ? { ...fila, ...cambios } : fila) }));
    marcar(({ [`ceremonias.${indice}.${campo}`]: _, ...resto }) => resto);
  };
  const cuantas = (cantidad: number) => cambiar({ ceremonias: Array.from({ length: cantidad }, (_, indice) => f.ceremonias[indice] ?? ceremoniaVacia) });
  const quieto = envio.ocupado || envio.incierto;
  const ruta = portal.ruta + '/solicitudes';

  function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (f.paso < 3) {
      const pendientes = faltantes(f, f.paso);
      marcar(pendientes);
      if (!Object.keys(pendientes).length) { corregir(false); irA(corrigiendo ? 3 : f.paso + 1); }
      return;
    }
    const incompleto = [0, 1, 2].find(paso => Object.keys(faltantes(f, paso)).length);
    if (incompleto !== undefined) { marcar(faltantes(f, incompleto)); irA(incompleto); return; }
    const datos = comoSolicitud(f);
    const logrado = ({ data }: { data: DetalleSolicitud }) => {
      guardado.current = null;
      void refrescar();
      avisar.exito(`Enviamos tu solicitud de graduación del ${fechaLarga(data.fecha)}.`, `Es la número ${data.numero}. Te respondemos aquí y a tu correo.`);
      portal.ir({ seccion: 'solicitudes', solicitud: data.id });
    };
    if (f.id) void envio.enviarSinClave(() => enviar(`${ruta}/${f.id}/envio`, { revision: f.revision, datos }, respuestaSolicitud, camposServidor), logrado);
    else void envio.enviar({ tipo: 'graduacion', datos }, cuerpo => enviar(ruta, cuerpo, respuestaSolicitud, camposServidor), logrado);
  }

  function guardarBorrador() {
    const datos = comoSolicitud(f);
    const logrado = () => {
      guardado.current = null;
      void refrescar();
      avisar.exito('Guardamos tu borrador.', 'Todavía no lo hemos recibido. Ábrelo desde «En revisión» para seguir y enviarlo.');
      portal.ir({ seccion: 'graduaciones', vista: 'revision' });
    };
    if (f.id) void envio.enviarSinClave(() => enviar(`${ruta}/${f.id}`, { revision: f.revision, datos }, respuestaSolicitud, camposServidor), logrado);
    else void envio.enviar({ tipo: 'graduacion', borrador: true, datos }, cuerpo => enviar(ruta, cuerpo, respuestaSolicitud, camposServidor), logrado);
  }

  return <>
    <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start sm:w-auto" disabled={quieto} onClick={() => portal.actualizar({ pedir: '', copiar: '' })}>Volver</Boton>
    <EncabezadoOperativo nivel={1} titulo="Pedir una graduación" referencia={titulo} ayuda={<AyudaModulo id="pedir-graduacion" />} descripcion={`Paso ${f.paso + 1} de 4. Puedes guardar y seguir después.`} />
    <Pasos nombres={nombresPasos} actual={f.paso} />
    <form noValidate onSubmit={continuar} className="grid gap-4">
      <fieldset key={f.paso} disabled={quieto} className="aparece grid min-w-0 gap-4">
        {f.paso === 0 && <><Tarjeta titulo="¿Cuándo y dónde?">
          <p className="text-base text-muted-foreground">{f.copia ? 'Copiamos la sede, los servicios y el contacto de tu otra solicitud. Elige la fecha.' : 'Estos datos valen para todas las ceremonias de ese día. Otra fecha u otra sede se pide aparte.'}</p>
          <div className="grid gap-5 md:grid-cols-2">
            {portal.institucion.sedes.length > 1 && <CampoLista etiqueta="Sede" value={f.sede} onChange={evento => cambiar({ sede: evento.target.value }, 'sede_id')} error={faltan.sede_id}>
              <option value="" className="texto-indicacion">Elige la sede</option>{portal.institucion.sedes.map(sede => <option key={sede.id} value={sede.id}>{sede.nombre}</option>)}
            </CampoLista>}
            <CampoFecha etiqueta="Fecha" valor={f.fecha} min={hoyEnColombia()} alCambiar={fecha => cambiar({ fecha }, 'fecha')} error={faltan.fecha}
              ayuda={fechaLarga(f.fecha) && "La fecha queda firme cuando Master Express la apruebe."} />
            <Campo etiqueta="Lugar, si ya lo saben" indicacion="Escribe el lugar" maxLength={255} value={f.lugar} onChange={evento => cambiar({ lugar: evento.target.value }, 'lugar')} error={faltan.lugar} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="¿Con quién hablamos?">
          <div className="grid gap-5 sm:grid-cols-2">
            <Campo etiqueta="Persona de contacto" indicacion="Escribe el nombre" maxLength={150} value={f.contacto} onChange={evento => cambiar({ contacto: evento.target.value }, 'contacto_nombre')} error={faltan.contacto_nombre} />
            <CampoCelular etiqueta="Celular" value={f.celular} alCambiar={celular => cambiar({ celular }, 'contacto_celular')} error={faltan.contacto_celular} />
          </div>
        </Tarjeta></>}
        {f.paso === 1 && <>
          <Tarjeta titulo="¿Cuántas ceremonias son ese día?">
            <div className="flex items-center gap-4">
              <Boton variante="outline" className="w-14 shrink-0 sm:w-14" aria-label="Una ceremonia menos" disabled={f.ceremonias.length === 1} onClick={() => cuantas(f.ceremonias.length - 1)}><Minus aria-hidden="true" className="size-5" /></Boton>
              <output aria-live="polite" className="min-w-10 text-center font-heading text-3xl font-bold tabular-nums">{f.ceremonias.length}</output>
              <Boton variante="outline" className="w-14 shrink-0 sm:w-14" aria-label="Una ceremonia más" disabled={f.ceremonias.length === 6} onClick={() => cuantas(f.ceremonias.length + 1)}><Plus aria-hidden="true" className="size-5" /></Boton>
              <span className="text-base text-muted-foreground">Máximo seis. Cada una lleva su hora y sus graduandos.</span>
            </div>
          </Tarjeta>
          {f.ceremonias.map((fila, indice) => <Tarjeta key={indice} titulo={'Ceremonia ' + (indice + 1)}>
            <div className="grid gap-5 sm:grid-cols-2">
              <CampoHora etiqueta="Hora, si ya la saben" valor={fila.hora} alCambiar={hora => deCeremonia(indice, { hora }, 'hora')} error={faltan[`ceremonias.${indice}.hora`]} />
              <CampoCantidad etiqueta="Cuántos graduandos" maximo={5000} value={fila.cuantos} alCambiar={cuantos => deCeremonia(indice, { cuantos }, 'graduandos_previstos')} error={faltan[`ceremonias.${indice}.graduandos_previstos`]} />
              <Campo etiqueta={agrupa.nombre} opcional indicacion={agrupa.indicacion} maxLength={255} value={fila.programas} onChange={evento => deCeremonia(indice, { programas: evento.target.value }, 'programas_previstos')} />
              <Campo etiqueta="Nombre de la ceremonia" opcional indicacion="Escribe el nombre" maxLength={120} value={fila.nombre} onChange={evento => deCeremonia(indice, { nombre: evento.target.value }, 'nombre')} />
            </div>
          </Tarjeta>)}
        </>}
        {f.paso === 2 && <>
          <Tarjeta titulo={f.ceremonias.length > 1 ? '¿Qué necesitan para todo el día?' : '¿Qué necesitan?'}>
            <p className="text-base text-muted-foreground">Toca todo lo que aplique.{f.ceremonias.length > 1 && ' Vale para todas las ceremonias, salvo la que necesite algo distinto.'}</p>
            <ElegirServicios elegidos={f.servicios} otro={f.otro} error={faltan.servicio_otro ?? faltan.servicios} alCambiar={(elegidos, otro) => cambiar({ servicios: elegidos, otro }, 'servicio_otro')} />
          </Tarjeta>
          {f.ceremonias.length > 1 && f.ceremonias.map((fila, indice) => <Tarjeta key={indice} titulo={`Ceremonia ${indice + 1}${fila.nombre.trim() && ': ' + fila.nombre.trim()}`}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-base font-semibold hover:border-ring">
              <input type="checkbox" className="size-5 shrink-0 accent-[hsl(var(--primary))]" checked={fila.servicios !== null}
                onChange={evento => deCeremonia(indice, evento.target.checked ? { servicios: f.servicios, otro: f.otro } : { servicios: null, otro: '' }, 'servicio_otro')} />
              Esta ceremonia necesita algo distinto
            </label>
            {fila.servicios ? <>
              <p className="text-base text-muted-foreground">Deja marcado solo lo que necesita esta ceremonia.</p>
              <ElegirServicios elegidos={fila.servicios} otro={fila.otro} error={faltan[`ceremonias.${indice}.servicio_otro`] ?? faltan[`ceremonias.${indice}.servicios`]}
                alCambiar={(elegidos, otro) => deCeremonia(indice, { servicios: elegidos, otro }, 'servicio_otro')} />
            </> : <p className="text-base text-muted-foreground">Usa los del día: {nombresServicios(f.servicios, f.otro) || 'ninguno todavía'}.</p>}
          </Tarjeta>)}
          <Tarjeta titulo="¿Algo más?">
            <CampoTexto etiqueta="Algo más que debamos saber" opcional indicacion="Escribe lo que debamos saber" maxLength={1000} value={f.observaciones} onChange={evento => cambiar({ observaciones: evento.target.value }, 'observaciones')} error={faltan.observaciones} />
          </Tarjeta>
        </>}
        {f.paso === 3 && <Tarjeta titulo="Revisa antes de enviar">
          <Pedido tipo="graduacion" datos={comoSolicitud(f)} antes={null} sede={portal.institucion.sedes.find(sede => String(sede.id) === f.sede)?.nombre ?? null} agrupa={agrupa.nombre}
            corregir={parte => { corregir(true); irA({ dia: 0, contacto: 0, ceremonias: 1, servicios: 2 }[parte]); }} />
          <Aviso tono="info">Enviar no aparta la fecha. Master Express la revisa y te responde aquí y a tu correo.</Aviso>
        </Tarjeta>}
      </fieldset>
      {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
      <div className="acciones flex-row-reverse">
        {envio.incierto ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton>
          : f.paso === 3 ? <Boton key="enviar" type="submit" icono={Send} disabled={quieto}>{envio.ocupado ? 'Enviando…' : 'Enviar solicitud'}</Boton>
            : <Boton key={'continuar' + f.paso} type="submit" disabled={quieto}>{corrigiendo ? 'Volver a revisar' : 'Continuar'}<ChevronRight aria-hidden="true" className="size-5" /></Boton>}
        {f.paso > 0 && !corrigiendo && <Boton key="atras" variante="outline" disabled={quieto} onClick={() => irA(f.paso - 1)}>Atrás</Boton>}
        <Boton key="borrador" variante="ghost" icono={Save} disabled={quieto} onClick={guardarBorrador}>Guardar borrador</Boton>
      </div>
    </form>
  </>;
}

function ElegirServicios({ elegidos, otro, error, alCambiar }: { elegidos: string[]; otro: string; error?: string; alCambiar: (elegidos: string[], otro: string) => void }) {
  return <>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{servicios.map(servicio => <button key={servicio.id} type="button" aria-pressed={elegidos.includes(servicio.id)} className="opcion-tarjeta min-h-12 place-content-center !p-3 text-center text-base font-semibold"
      onClick={() => alCambiar(elegidos.includes(servicio.id) ? elegidos.filter(uno => uno !== servicio.id) : [...elegidos, servicio.id], otro)}>{servicio.nombre}</button>)}</div>
    {elegidos.includes('otro') ? <Campo etiqueta="¿Qué más?" indicacion="Escribe qué necesitan" maxLength={120} value={otro} onChange={evento => alCambiar(elegidos, evento.target.value)} error={error} />
      : error && <p role="alert" className="text-sm font-medium text-error">{error}</p>}
  </>;
}
