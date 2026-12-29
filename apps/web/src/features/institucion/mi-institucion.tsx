import { useState, type FormEvent } from 'react';
import { Building2, CalendarDays, MapPin, Pencil, Plus, UserPlus } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { AvatarIniciales, EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { celularCompleto, FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { cn } from '@/shared/lib/utils';
import { fechaLarga } from './fechas';
import { avisoNit, leerNit } from './nit';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, AyudaModulo, Boton, Campo, CampoCelular, CampoTexto, Dialogo, EstadoConsulta, Fila, Opciones } from './piezas';
import { Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { datosInstitucion } from './portal-contrato';
import { respuestaSolicitud, type DetalleSolicitud } from './solicitudes-contrato';
import { nombreTipoInstitucion } from './tipos';

export function MiInstitucion({ portal }: { portal: Portal }) {
  const [abierto, abrir] = useState<'correccion' | 'sede' | 'representante' | { sede: Sede } | null>(null);
  const { consulta, vigentes } = useConsulta(portal, '/datos', datosInstitucion);
  const datos = vigentes?.data;
  const principal = datos?.nivel === 'principal';
  const cerrar = () => abrir(null);
  const enviada = (solicitud: DetalleSolicitud) => { cerrar(); avisar.exito('Enviamos tu solicitud.', `Es la número ${solicitud.numero}. Te respondemos aquí y a tu correo.`); };
  return <>
    <EncabezadoOperativo nivel={1} titulo="Mi institución" icono={Building2} referencia={portal.titulo} ayuda={<AyudaModulo id="mi-institucion" />} descripcion="Sus datos, sus sedes y quién la representa." />
    <EstadoConsulta consulta={consulta} cargando="Abriendo los datos…" />
    {datos && <>
      <Tarjeta>
        <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          <span aria-hidden="true" className="grid size-14 place-items-center rounded-xl bg-[hsl(var(--primary-suave))] text-[hsl(var(--primary-suave-foreground))]"><Building2 className="size-7" /></span>
          <div className="min-w-0"><h2 className="font-heading text-2xl font-bold leading-tight [overflow-wrap:anywhere]">{datos.nombre}</h2>
            <p className="text-base text-muted-foreground">{[nombreTipoInstitucion(datos.tipo), datos.ciudad ?? 'Falta la ciudad', datos.nit ? 'NIT ' + datos.nit : 'Falta el NIT'].join(' · ')}</p></div>
          <Boton variante="outline" icono={Pencil} onClick={() => abrir('correccion')}>Pedir una corrección</Boton>
        </div>
      </Tarjeta>

      <section aria-label={principal ? 'Sedes' : 'Tus sedes'} className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-semibold">{principal ? 'Sedes' : 'Tus sedes'}</h2>
          {principal && <Boton variante="outline" icono={Plus} onClick={() => abrir('sede')}>Agregar sede</Boton>}
        </div>
        <ul className={cn('grid gap-4', datos.sedes.length > 1 && 'md:grid-cols-2', datos.sedes.length > 2 && 'xl:grid-cols-3')}>{datos.sedes.map(sede => <li key={sede.id} className="grid content-between gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="grid gap-4">
            <div className="flex items-center gap-3"><MapPin aria-hidden="true" className="size-6 shrink-0 text-[hsl(var(--interactivo))]" /><h3 className="min-w-0 font-heading text-lg font-semibold [overflow-wrap:anywhere]">{sede.nombre}</h3></div>
            <dl className={cn('grid grid-cols-2 gap-3', datos.sedes.length === 1 && 'lg:grid-cols-4')}>
              {([['Próximas graduaciones', sede.graduaciones], ['Graduandos', sede.graduandos]] as const).map(([nombre, cantidad]) => <div key={nombre} className="flex flex-col-reverse justify-end rounded-lg bg-muted p-3">
                <dt className="text-sm text-muted-foreground">{nombre}</dt><dd className="font-heading text-2xl font-bold tabular-nums">{cantidad}</dd></div>)}
              <div className={cn('col-span-2 grid gap-3', datos.sedes.length === 1 && 'lg:grid-cols-2 lg:items-center')}>
                <Fila titulo="La más cercana">{sede.proxima ? fechaLarga(sede.proxima) : 'Nada programado'}</Fila>
                <Fila titulo={sede.encargados.length > 1 ? 'Encargados' : 'Encargado'}>{sede.encargados.join(', ') || 'Nadie todavía'}</Fila>
              </div>
            </dl>
          </div>
          <div className="acciones">
            <Boton variante="outline" icono={CalendarDays} aria-label={'Ver las graduaciones de ' + sede.nombre} onClick={() => portal.ir({ seccion: 'graduaciones', sede: datos.sedes.length > 1 ? sede.id : '' })}>Ver graduaciones</Boton>
            {principal && <Boton variante="outline" icono={Pencil} aria-label={'Cambiar el nombre de ' + sede.nombre} onClick={() => abrir({ sede })}>Renombrar</Boton>}
          </div>
        </li>)}</ul>
      </section>

      <section aria-label="Representantes" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-semibold">Representantes</h2>
          {principal && <Boton variante="outline" icono={UserPlus} onClick={() => abrir('representante')}>Proponer representante</Boton>}
        </div>
        <ul className="grid gap-4 md:grid-cols-2">{datos.representantes.map(fila => <li key={fila.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-card p-4">
          <AvatarIniciales nombre={fila.nombre} />
          <div className="grid min-w-0 gap-2 text-base [overflow-wrap:anywhere]">
            <p><strong className="block font-semibold">{fila.nombre}{fila.soy_yo && ' (tú)'}</strong>
              <span className="text-muted-foreground">{[fila.cargo, fila.nivel === 'principal' ? 'Toda la institución' : 'Solo ' + (fila.sedes.join(', ') || 'su sede')].filter(Boolean).join(' · ')}</span></p>
            <div className="flex flex-wrap gap-2"><EstadoOperativo tono={fila.nivel === 'principal' ? 'exito' : 'neutro'}>{fila.nivel === 'principal' ? 'Principal' : 'Apoyo'}</EstadoOperativo>
              {!fila.activo && <EstadoOperativo tono="aviso">Falta que active su cuenta</EstadoOperativo>}</div>
          </div>
        </li>)}</ul>
      </section>
      {abierto === 'correccion' && <Correccion portal={portal} actual={datos} cerrar={cerrar} alEnviar={enviada} />}
      {abierto === 'sede' && <NombreSede portal={portal} cerrar={cerrar} />}
      {abierto !== null && typeof abierto === 'object' && <NombreSede portal={portal} actual={abierto.sede} cerrar={cerrar} />}
      {abierto === 'representante' && <Representante portal={portal} sedes={datos.sedes} cerrar={cerrar} alEnviar={enviada} />}
    </>}
  </>;
}

type Sede = { id: number; nombre: string };
type AlEnviar = (solicitud: DetalleSolicitud) => void;

function Correccion({ portal, actual, cerrar, alEnviar }: { portal: Portal; actual: { nombre: string; nit: string | null; ciudad: string | null }; cerrar: () => void; alEnviar: AlEnviar }) {
  const refrescar = useRefrescar(portal);
  const [inicial] = useState({ nombre: actual.nombre, nit: actual.nit ?? '', ciudad: actual.ciudad ?? '' });
  const [datos, cambiar] = useState({ ...inicial, mensaje: '' });
  const [faltas, marcar] = useState<Record<string, string>>({});
  const envio = useEnvio<{ data: DetalleSolicitud }>();
  const fijar = (campo: keyof typeof datos) => (evento: { target: { value: string } }) => { cambiar(previo => ({ ...previo, [campo]: evento.target.value })); marcar({}); envio.limpiar(); };
  const error = (campo: string) => faltas[campo] ?? envio.errores['datos.' + campo];
  const nit = avisoNit(datos.nit);
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const cambio: Record<string, string> = {};
    for (const campo of ['nombre', 'nit', 'ciudad'] as const) if (datos[campo].trim() && datos[campo].trim() !== inicial[campo]) cambio[campo] = datos[campo].trim();
    const lectura = cambio.nit ? leerNit(cambio.nit) : null;
    if (lectura?.error) { marcar({ nit: lectura.error }); return; }
    if (!Object.keys(cambio).length && datos.mensaje.trim().length < 5) { marcar({ mensaje: 'Escribe el dato correcto o cuéntanos qué está mal.' }); return; }
    if (datos.mensaje.trim()) cambio.mensaje = datos.mensaje.trim();
    void envio.enviar({ tipo: 'correccion', datos: cambio }, cuerpo => enviar(portal.ruta + '/solicitudes', cuerpo, respuestaSolicitud, ['nombre', 'nit', 'ciudad', 'mensaje'].map(campo => 'datos.' + campo)),
      respuesta => { void refrescar(); alEnviar(respuesta.data); });
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Pedir una corrección" descripcion="Cambia solo lo que esté mal. Master Express lo revisa antes de guardarlo.">
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5">
        <Campo etiqueta="Nombre" indicacion="Escribe el nombre" maxLength={200} value={datos.nombre} onChange={fijar('nombre')} error={error('nombre')} />
        <Campo etiqueta="NIT" indicacion="Escribe el NIT" maxLength={20} value={datos.nit} onChange={fijar('nit')} error={error('nit') ?? (nit.tono === 'error' ? nit.texto : undefined)} />
        <Campo etiqueta="Ciudad" indicacion="Escribe la ciudad" maxLength={100} value={datos.ciudad} onChange={fijar('ciudad')} error={error('ciudad')} />
        <CampoTexto etiqueta="¿Algo más?" opcional indicacion="Escribe lo que debamos saber" maxLength={1000} value={datos.mensaje} onChange={fijar('mensaje')} error={error('mensaje')} />
      </fieldset>
      <AccionesEnvio envio={envio} accion="Enviar solicitud" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

const sedeCreada = z.object({ data: z.object({ id: z.number().int(), nombre: z.string() }) });

function NombreSede({ portal, actual, cerrar }: { portal: Portal; actual?: Sede; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const [nombre, escribir] = useState(actual?.nombre ?? '');
  const [falta, marcar] = useState('');
  const envio = useEnvio<z.infer<typeof sedeCreada>>();
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (nombre.trim().length < 2) { marcar('Escribe el nombre de la sede.'); return; }
    void envio.enviarSinClave(() => enviar(`${portal.ruta}/sedes${actual ? '/' + actual.id : ''}`, { nombre: nombre.trim() }, sedeCreada, ['nombre']), () => { void refrescar(); if (actual) avisar.exito('Cambiamos el nombre de la sede.', 'Master Express ya la ve con el nombre nuevo.'); else avisar.exito('Agregamos la sede.', 'Ya puedes pedir graduaciones en ella.'); cerrar(); });
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={actual ? 'Cambiar el nombre de la sede' : 'Agregar sede'} descripcion={actual ? 'Sus graduaciones y su listado no cambian.' : 'Después puedes pedir graduaciones para ella.'}>
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <Campo etiqueta="Nombre de la sede" indicacion="Escribe el nombre de la sede" maxLength={150} value={nombre} disabled={envio.ocupado || envio.incierto} onChange={evento => { escribir(evento.target.value); marcar(''); envio.limpiar(); }} error={falta || envio.errores.nombre} />
      <AccionesEnvio envio={envio} accion={actual ? 'Guardar' : 'Agregar sede'} cancelar={cerrar} />
    </form>
  </Dialogo>;
}

const niveles = [{ valor: 'principal', etiqueta: 'Toda la institución', detalle: 'Principal' }, { valor: 'apoyo', etiqueta: 'Solo algunas sedes', detalle: 'Apoyo' }] as const;

function Representante({ portal, sedes, cerrar, alEnviar }: { portal: Portal; sedes: readonly { id: number; nombre: string }[]; cerrar: () => void; alEnviar: AlEnviar }) {
  const refrescar = useRefrescar(portal);
  const [datos, cambiar] = useState({ nombre: '', cargo: '', email: '', telefono: '' });
  const [nivel, elegirNivel] = useState<'principal' | 'apoyo' | ''>('');
  const [elegidas, elegir] = useState<number[]>([]);
  const [faltas, marcar] = useState<Record<string, string>>({});
  const envio = useEnvio<{ data: DetalleSolicitud }>();
  const fijar = (campo: keyof typeof datos) => (evento: { target: { value: string } }) => { cambiar(previo => ({ ...previo, [campo]: evento.target.value })); marcar(({ [campo]: _, ...resto }) => resto); envio.quitarError('datos.' + campo); };
  const error = (campo: string) => faltas[campo] ?? envio.errores['datos.' + campo];
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const vacios: Record<string, string> = {};
    if (datos.nombre.trim().length < 2) vacios.nombre = 'Escribe el nombre.';
    if (!/^\S+@\S+\.\S+$/.test(datos.email.trim())) vacios.email = 'Escribe un correo válido.';
    if (datos.telefono && !celularCompleto(datos.telefono)) vacios.telefono = FALTA_CELULAR;
    if (!nivel) vacios.nivel = 'Elige qué va a manejar.';
    if (nivel === 'apoyo' && !elegidas.length) vacios.sedes = 'Elige al menos una sede.';
    marcar(vacios);
    if (Object.keys(vacios).length) return;
    const cuerpo = { nombre: datos.nombre.trim(), cargo: datos.cargo.trim() || null, email: datos.email.trim(), telefono: datos.telefono.trim() || null, nivel, sedes: nivel === 'apoyo' ? elegidas : [] };
    void envio.enviar({ tipo: 'representante', datos: cuerpo }, listo => enviar(portal.ruta + '/solicitudes', listo, respuestaSolicitud, ['nombre', 'cargo', 'email', 'telefono', 'nivel', 'sedes'].map(campo => 'datos.' + campo)),
      respuesta => { void refrescar(); alEnviar(respuesta.data); });
  }
  return <Dialogo abierto amplio cerrar={cerrar} bloqueado={envio.ocupado} titulo="Proponer representante" descripcion="Master Express comprueba quién es antes de darle acceso.">
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <Campo etiqueta="Nombre completo" indicacion="Escribe el nombre completo" maxLength={150} value={datos.nombre} onChange={fijar('nombre')} error={error('nombre')} />
        <Campo etiqueta="Cargo" opcional indicacion="Escribe el cargo" maxLength={100} value={datos.cargo} onChange={fijar('cargo')} error={error('cargo')} />
        <Campo etiqueta="Correo" type="email" inputMode="email" indicacion="Escribe el correo" maxLength={254} value={datos.email} onChange={fijar('email')} error={error('email')} />
        <CampoCelular etiqueta="Celular" opcional value={datos.telefono} alCambiar={telefono => fijar('telefono')({ target: { value: telefono } })} error={error('telefono')} />
        <div className="sm:col-span-2"><Opciones etiqueta="¿Qué va a manejar?" opciones={niveles} valor={nivel} alElegir={valor => { elegirNivel(valor); marcar(({ nivel: _, sedes: __, ...resto }) => resto); }} error={error('nivel')} /></div>
        {nivel === 'apoyo' && <fieldset className="aparece min-w-0 sm:col-span-2"><legend className="mb-2 text-base font-semibold">¿Cuáles sedes?</legend>
          <div className="grid gap-2 sm:grid-cols-2">{sedes.map(sede => <button key={sede.id} type="button" aria-pressed={elegidas.includes(sede.id)} className="opcion-tarjeta place-content-center !p-3 text-center text-base font-semibold"
            onClick={() => { elegir(previas => previas.includes(sede.id) ? previas.filter(una => una !== sede.id) : [...previas, sede.id]); marcar(({ sedes: _, ...resto }) => resto); }}>{sede.nombre}</button>)}</div>
          {error('sedes') && <p role="alert" className="mt-2 text-sm font-medium text-error">{error('sedes')}</p>}
        </fieldset>}
      </fieldset>
      <AccionesEnvio envio={envio} accion="Enviar solicitud" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}
