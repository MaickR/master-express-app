import { useEffect, useState, type FormEvent, type MutableRefObject } from 'react';
import { ChevronLeft, ChevronRight, Minus, Pencil, Plus, Save, Send } from 'lucide-react';
import { toast } from 'sonner';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { fechaLarga, hoyEnColombia } from './fechas';
import { Pedido } from './pedido';
import { enviar, useEnvio } from './peticiones-http';
import { Aviso, AyudaModulo, Boton, Campo, CampoFecha, CampoLista, CampoTexto, EstadoConsulta, Vacio } from './piezas';
import { Pasos, Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { agrupacion } from './portal-contrato';
import { respuestaSolicitud, servicios, type DatosSolicitud, type DetalleSolicitud } from './solicitudes-contrato';

type Ceremonia = { nombre: string; hora: string; cuantos: string; programas: string };
export type Formulario = {
  id: number | null; revision: number; paso: number; sede: string; fecha: string; alterna: string; lugar: string; ceremonias: Ceremonia[];
  servicios: string[]; otro: string; contacto: string; celular: string; observaciones: string;
};
type Guardado = MutableRefObject<{ institucion: number; formulario: Formulario } | null>;
const nombresPasos = ['Cuándo', 'Ceremonias', 'Servicios', 'Revisar'];
const ceremoniaVacia: Ceremonia = { nombre: '', hora: '', cuantos: '', programas: '' };

function desde(portal: Portal, borrador?: DetalleSolicitud): Formulario {
  const datos: DatosSolicitud = borrador?.datos ?? {};
  const sedes = portal.institucion.sedes;
  return {
    id: borrador?.id ?? null, revision: borrador?.revision ?? 0, paso: 0, sede: String(datos.sede_id ?? (sedes.length === 1 ? sedes[0].id : '')),
    fecha: datos.fecha ?? '', alterna: datos.fecha_alterna ?? '', lugar: datos.lugar ?? '',
    ceremonias: datos.ceremonias?.map(fila => ({ nombre: fila.nombre ?? '', hora: fila.hora ?? '', cuantos: String(fila.graduandos_previstos ?? ''), programas: fila.programas_previstos ?? '' })) ?? [ceremoniaVacia],
    servicios: datos.servicios ?? [], otro: datos.servicio_otro ?? '', contacto: datos.contacto_nombre ?? '', celular: datos.contacto_celular ?? '', observaciones: datos.observaciones ?? '',
  };
}

const o = (texto: string) => texto.trim() || null;
function comoSolicitud(f: Formulario): DatosSolicitud {
  return {
    ...(f.sede ? { sede_id: Number(f.sede) } : {}), fecha: o(f.fecha), fecha_alterna: o(f.alterna), lugar: o(f.lugar),
    ceremonias: f.ceremonias.map(fila => ({ nombre: o(fila.nombre), hora: o(fila.hora), graduandos_previstos: fila.cuantos ? Number(fila.cuantos) : null, programas_previstos: o(fila.programas) })),
    servicios: f.servicios, servicio_otro: f.servicios.includes('otro') ? o(f.otro) : null, contacto_nombre: o(f.contacto), contacto_celular: o(f.celular), observaciones: o(f.observaciones),
  };
}

/** Lo que falta en cada paso, con el nombre del campo en la solicitud. */
export function faltantes(f: Formulario, paso: number, hoy = hoyEnColombia()): Record<string, string> {
  const faltan: Record<string, string> = {};
  if (paso === 0) {
    if (!f.sede) faltan.sede_id = 'Elige la sede.';
    if (!f.fecha) faltan.fecha = 'Elige la fecha.';
    else if (f.fecha < hoy) faltan.fecha = 'Elige hoy o una fecha futura.';
    if (f.alterna && f.alterna < hoy) faltan.fecha_alterna = 'Elige hoy o una fecha futura.';
    else if (f.alterna && f.alterna === f.fecha) faltan.fecha_alterna = 'La otra fecha debe ser distinta de la primera.';
  }
  if (paso === 1) f.ceremonias.forEach((fila, indice) => {
    const cuantos = Number(fila.cuantos);
    if (!Number.isInteger(cuantos) || cuantos < 1 || cuantos > 5000) faltan[`ceremonias.${indice}.graduandos_previstos`] = 'Escribe cuántos graduandos esperan. Puede ser aproximado.';
  });
  if (paso === 2) {
    if (f.servicios.includes('otro') && !f.otro.trim()) faltan.servicio_otro = 'Cuenta en pocas palabras qué más necesitan.';
    if (f.contacto.trim().length < 2) faltan.contacto_nombre = 'Escribe el nombre de la persona de contacto.';
    if (!/^\d{7,15}$/.test(f.celular.replace(/[\s().+-]/g, ''))) faltan.contacto_celular = 'Escribe un celular, entre 7 y 15 dígitos.';
  }
  return faltan;
}
const pasoDe = (campo: string) => campo.startsWith('ceremonias') ? 1 : ['sede_id', 'fecha', 'fecha_alterna', 'lugar'].includes(campo) ? 0 : 2;
const camposServidor = ['sede_id', 'fecha', 'fecha_alterna', 'lugar', 'servicio_otro', 'contacto_nombre', 'contacto_celular', 'observaciones',
  ...Array.from({ length: 6 }, (_, i) => ['nombre', 'hora', 'graduandos_previstos', 'programas_previstos'].map(campo => `ceremonias.${i}.${campo}`)).flat()].map(campo => 'datos.' + campo);

export function PedirGraduacion({ portal, guardado }: { portal: Portal; guardado: Guardado }) {
  const pedido = portal.valor('pedir');
  const id = /^\d+$/.test(pedido) ? Number(pedido) : null;
  const previo = guardado.current?.institucion === portal.institucion.id && guardado.current.formulario.id === id ? guardado.current.formulario : null;
  const { consulta, vigentes } = useConsulta(portal, '/solicitudes/' + id, respuestaSolicitud, {}, id !== null && !previo);
  if (previo || id === null) return <Asistente portal={portal} guardado={guardado} inicial={previo ?? desde(portal)} />;
  if (!vigentes) return <EstadoConsulta consulta={consulta} cargando="Abriendo tu borrador…" />;
  if (vigentes.data.estado !== 'borrador') return <Vacio titulo="Esta solicitud ya se envió"><Boton onClick={() => portal.ir({ seccion: 'solicitudes', solicitud: id })}>Ver solicitud</Boton></Vacio>;
  return <Asistente key={id} portal={portal} guardado={guardado} inicial={desde(portal, vigentes.data)} />;
}

function Asistente({ portal, guardado, inicial }: { portal: Portal; guardado: Guardado; inicial: Formulario }) {
  const refrescar = useRefrescar(portal);
  const [f, fijar] = useState(inicial);
  const [faltan, marcar] = useState<Record<string, string>>({});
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
  const deCeremonia = (indice: number, campo: keyof Ceremonia, valor: string) => {
    fijar(actual => ({ ...actual, ceremonias: actual.ceremonias.map((fila, posicion) => posicion === indice ? { ...fila, [campo]: valor } : fila) }));
    marcar(({ [`ceremonias.${indice}.graduandos_previstos`]: _, ...resto }) => resto);
  };
  const cuantas = (cantidad: number) => cambiar({ ceremonias: Array.from({ length: cantidad }, (_, indice) => f.ceremonias[indice] ?? ceremoniaVacia) });
  const quieto = envio.ocupado || envio.incierto;
  const ruta = portal.ruta + '/solicitudes';

  function continuar(evento: FormEvent) {
    evento.preventDefault();
    if (f.paso < 3) {
      const pendientes = faltantes(f, f.paso);
      marcar(pendientes);
      if (!Object.keys(pendientes).length) irA(f.paso + 1);
      return;
    }
    const incompleto = [0, 1, 2].find(paso => Object.keys(faltantes(f, paso)).length);
    if (incompleto !== undefined) { marcar(faltantes(f, incompleto)); irA(incompleto); return; }
    const datos = comoSolicitud(f);
    const logrado = ({ data }: { data: DetalleSolicitud }) => {
      guardado.current = null;
      void refrescar();
      toast.success(`Solicitud ${data.numero} enviada.`);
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
      toast.success('Borrador guardado. Lo encuentras en Graduaciones, en «En revisión».');
      portal.ir({ seccion: 'graduaciones', vista: 'revision' });
    };
    if (f.id) void envio.enviarSinClave(() => enviar(`${ruta}/${f.id}`, { revision: f.revision, datos }, respuestaSolicitud, camposServidor), logrado);
    else void envio.enviar({ tipo: 'graduacion', borrador: true, datos }, cuerpo => enviar(ruta, cuerpo, respuestaSolicitud, camposServidor), logrado);
  }

  return <>
    <Boton variante="ghost" icono={ChevronLeft} className="justify-self-start sm:w-auto" disabled={quieto} onClick={() => portal.actualizar({ pedir: '' })}>Volver</Boton>
    <EncabezadoOperativo nivel={1} titulo="Pedir una graduación" referencia={titulo} ayuda={<AyudaModulo id="pedir-graduacion" />} descripcion={`Paso ${f.paso + 1} de 4. Puedes guardar y seguir después.`} />
    <Pasos nombres={nombresPasos} actual={f.paso} />
    <form noValidate onSubmit={continuar} className="grid gap-4">
      <fieldset key={f.paso} disabled={quieto} className="aparece grid min-w-0 gap-4">
        {f.paso === 0 && <Tarjeta titulo="¿Cuándo y dónde?">
          <div className="grid gap-5 md:grid-cols-2">
            {portal.institucion.sedes.length > 1 && <CampoLista etiqueta="Sede" value={f.sede} onChange={evento => cambiar({ sede: evento.target.value }, 'sede_id')} error={faltan.sede_id}>
              <option value="">Elige la sede</option>{portal.institucion.sedes.map(sede => <option key={sede.id} value={sede.id}>{sede.nombre}</option>)}
            </CampoLista>}
            <CampoFecha etiqueta="Fecha" valor={f.fecha} min={hoyEnColombia()} alCambiar={fecha => cambiar({ fecha }, 'fecha')} error={faltan.fecha}
              ayuda={fechaLarga(f.fecha) && `Elegiste ${fechaLarga(f.fecha).toLocaleLowerCase('es-CO')}. La fecha queda firme cuando Master Express la apruebe.`} />
            <CampoFecha etiqueta="Otra fecha que les sirva" opcional valor={f.alterna} min={hoyEnColombia()} alCambiar={alterna => cambiar({ alterna }, 'fecha_alterna')} error={faltan.fecha_alterna} />
            <Campo etiqueta="Lugar, si ya lo saben" ejemplo="Auditorio Central" maxLength={255} value={f.lugar} onChange={evento => cambiar({ lugar: evento.target.value }, 'lugar')} error={faltan.lugar} />
          </div>
        </Tarjeta>}
        {f.paso === 1 && <>
          <Tarjeta titulo="¿Cuántas ceremonias son ese día?">
            <div className="flex items-center gap-4">
              <Boton variante="outline" className="w-14 shrink-0 sm:w-14" aria-label="Una ceremonia menos" disabled={f.ceremonias.length === 1} onClick={() => cuantas(f.ceremonias.length - 1)}><Minus aria-hidden="true" className="size-5" /></Boton>
              <output aria-live="polite" className="min-w-10 text-center font-heading text-3xl font-bold tabular-nums">{f.ceremonias.length}</output>
              <Boton variante="outline" className="w-14 shrink-0 sm:w-14" aria-label="Una ceremonia más" disabled={f.ceremonias.length === 6} onClick={() => cuantas(f.ceremonias.length + 1)}><Plus aria-hidden="true" className="size-5" /></Boton>
              <span className="text-base text-muted-foreground">Máximo seis</span>
            </div>
          </Tarjeta>
          {f.ceremonias.map((fila, indice) => <Tarjeta key={indice} titulo={'Ceremonia ' + (indice + 1)}>
            <div className="grid gap-5 sm:grid-cols-2">
              <Campo etiqueta="Hora, si ya la saben" type="time" value={fila.hora} onChange={evento => deCeremonia(indice, 'hora', evento.target.value)} error={faltan[`ceremonias.${indice}.hora`]} />
              <Campo etiqueta="Cuántos graduandos" type="number" inputMode="numeric" min={1} max={5000} ejemplo="60" value={fila.cuantos} onChange={evento => deCeremonia(indice, 'cuantos', evento.target.value)} error={faltan[`ceremonias.${indice}.graduandos_previstos`]} />
              <Campo etiqueta={agrupa.nombre} opcional ejemplo={agrupa.ejemplo} maxLength={255} value={fila.programas} onChange={evento => deCeremonia(indice, 'programas', evento.target.value)} />
              <Campo etiqueta="Nombre de la ceremonia" opcional ejemplo="Bachilleres de la mañana" maxLength={120} value={fila.nombre} onChange={evento => deCeremonia(indice, 'nombre', evento.target.value)} />
            </div>
          </Tarjeta>)}
        </>}
        {f.paso === 2 && <>
          <Tarjeta titulo="¿Qué necesitan?">
            <p className="text-base text-muted-foreground">Toca todo lo que aplique.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{servicios.map(servicio => <button key={servicio.id} type="button" aria-pressed={f.servicios.includes(servicio.id)} className="opcion-tarjeta min-h-12 place-content-center !p-3 text-center text-base font-semibold"
              onClick={() => cambiar({ servicios: f.servicios.includes(servicio.id) ? f.servicios.filter(uno => uno !== servicio.id) : [...f.servicios, servicio.id] }, 'servicio_otro')}>{servicio.nombre}</button>)}</div>
            {f.servicios.includes('otro') && <Campo etiqueta="¿Qué más?" ejemplo="Sonido" maxLength={120} value={f.otro} onChange={evento => cambiar({ otro: evento.target.value }, 'servicio_otro')} error={faltan.servicio_otro} />}
          </Tarjeta>
          <Tarjeta titulo="¿Con quién hablamos?">
            <div className="grid gap-5 sm:grid-cols-2">
              <Campo etiqueta="Persona de contacto" ejemplo="Marta Gómez" maxLength={150} value={f.contacto} onChange={evento => cambiar({ contacto: evento.target.value }, 'contacto_nombre')} error={faltan.contacto_nombre} />
              <Campo etiqueta="Celular" type="tel" inputMode="tel" ejemplo="300 123 4567" maxLength={30} value={f.celular} onChange={evento => cambiar({ celular: evento.target.value }, 'contacto_celular')} error={faltan.contacto_celular} />
            </div>
            <CampoTexto etiqueta="Algo más que debamos saber" opcional ejemplo="hay dos graduandos en silla de ruedas" maxLength={1000} value={f.observaciones} onChange={evento => cambiar({ observaciones: evento.target.value }, 'observaciones')} error={faltan.observaciones} />
          </Tarjeta>
        </>}
        {f.paso === 3 && <Tarjeta titulo="Revisa antes de enviar">
          <Pedido tipo="graduacion" datos={comoSolicitud(f)} antes={null} sede={portal.institucion.sedes.find(sede => String(sede.id) === f.sede)?.nombre ?? null} agrupa={agrupa.nombre} />
          <div className="grid gap-2 sm:grid-cols-3">{['fecha y lugar', 'ceremonias', 'servicios y contacto'].map((parte, paso) => <Boton key={parte} ancho variante="outline" icono={Pencil} onClick={() => irA(paso)}>Corregir {parte}</Boton>)}</div>
          <Aviso tono="info">Enviar no aparta la fecha. Master Express revisa y te responde aquí y por correo.</Aviso>
        </Tarjeta>}
      </fieldset>
      {envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
      <div className="grid gap-2 sm:flex sm:flex-row-reverse">
        {envio.incierto ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton>
          : f.paso === 3 ? <Boton key="enviar" type="submit" icono={Send} disabled={quieto}>{envio.ocupado ? 'Enviando…' : 'Enviar solicitud'}</Boton>
            : <Boton key={'continuar' + f.paso} type="submit" disabled={quieto}>Continuar<ChevronRight aria-hidden="true" className="size-5" /></Boton>}
        {f.paso > 0 && <Boton key="atras" variante="outline" disabled={quieto} onClick={() => irA(f.paso - 1)}>Atrás</Boton>}
        <Boton key="borrador" variante="ghost" icono={Save} disabled={quieto} className="sm:mr-auto" onClick={guardarBorrador}>Guardar borrador</Boton>
      </div>
    </form>
  </>;
}
