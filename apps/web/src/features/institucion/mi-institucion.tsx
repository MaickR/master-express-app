import { useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus, UserPlus } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { EncabezadoOperativo, EncabezadoTarjeta, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { celularCompleto, FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { avisoNit, leerNit } from './nit';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, AyudaModulo, Boton, Campo, CampoCelular, CampoTexto, Dialogo, EstadoConsulta, Opciones } from './piezas';
import { Tarjeta, useConsulta, useRefrescar, type Portal } from './portal-comun';
import { datosInstitucion } from './portal-contrato';
import { respuestaSolicitud, type DetalleSolicitud } from './solicitudes-contrato';
import { nombreTipoInstitucion } from './tipos';

export function MiInstitucion({ portal }: { portal: Portal }) {
  const [abierto, abrir] = useState<'correccion' | 'sede' | 'representante' | null>(null);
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
        <EncabezadoTarjeta estado={<EstadoOperativo>{nombreTipoInstitucion(datos.tipo)}</EstadoOperativo>}><h2 className="font-heading text-xl font-semibold">{datos.nombre}</h2></EncabezadoTarjeta>
        <dl className="divide-y divide-border">{[['NIT', datos.nit], ['Ciudad', datos.ciudad]].map(([nombre, dato]) => <div key={nombre} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 py-3 text-base">
          <dt className="text-muted-foreground">{nombre}</dt><dd className="font-semibold [overflow-wrap:anywhere]">{dato ?? 'Falta este dato'}</dd></div>)}</dl>
        <p className="text-base text-muted-foreground">El nombre y el NIT los corrige Master Express.</p>
        <Boton ancho variante="outline" icono={Pencil} onClick={() => abrir('correccion')}>Pedir una corrección</Boton>
      </Tarjeta>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Tarjeta titulo={principal ? 'Sedes' : 'Tus sedes'}>
          <ul className="divide-y divide-border border-y border-border">{datos.sedes.map(sede => <li key={sede.id} className="py-3 text-base font-semibold [overflow-wrap:anywhere]">{sede.nombre}</li>)}</ul>
          {principal && <Boton ancho variante="outline" icono={Plus} onClick={() => abrir('sede')}>Agregar sede</Boton>}
        </Tarjeta>
        <Tarjeta titulo="Representantes">
          <ul className="divide-y divide-border border-y border-border">{datos.representantes.map(fila => <li key={fila.id} className="flex items-center justify-between gap-3 py-3 text-base">
            <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block font-semibold">{fila.nombre}{fila.soy_yo && ' (tú)'}</strong>
              <span className="text-muted-foreground">{[fila.cargo, fila.nivel === 'principal' ? 'Toda la institución' : 'Solo ' + (fila.sedes.join(', ') || 'su sede'), !fila.activo && 'Falta que active su cuenta'].filter(Boolean).join(' · ')}</span></span>
            <EstadoOperativo tono={fila.nivel === 'principal' ? 'exito' : 'neutro'}>{fila.nivel === 'principal' ? 'Principal' : 'Apoyo'}</EstadoOperativo>
          </li>)}</ul>
          {principal && <Boton ancho variante="outline" icono={UserPlus} onClick={() => abrir('representante')}>Proponer representante</Boton>}
        </Tarjeta>
      </div>
      {abierto === 'correccion' && <Correccion portal={portal} actual={datos} cerrar={cerrar} alEnviar={enviada} />}
      {abierto === 'sede' && <NuevaSede portal={portal} cerrar={cerrar} />}
      {abierto === 'representante' && <Representante portal={portal} sedes={datos.sedes} cerrar={cerrar} alEnviar={enviada} />}
    </>}
  </>;
}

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
        <Campo etiqueta="Nombre" ejemplo="Colegio San Telmo" maxLength={200} value={datos.nombre} onChange={fijar('nombre')} error={error('nombre')} />
        <Campo etiqueta="NIT" ejemplo="900.123.456-8" maxLength={20} value={datos.nit} onChange={fijar('nit')} error={error('nit') ?? (nit.tono === 'error' ? nit.texto : undefined)} />
        <Campo etiqueta="Ciudad" ejemplo="Barranquilla" maxLength={100} value={datos.ciudad} onChange={fijar('ciudad')} error={error('ciudad')} />
        <CampoTexto etiqueta="¿Algo más?" opcional ejemplo="Cambiamos de nombre en enero" maxLength={1000} value={datos.mensaje} onChange={fijar('mensaje')} error={error('mensaje')} />
      </fieldset>
      <AccionesEnvio envio={envio} accion="Enviar solicitud" ocupadoTexto="Enviando…" cancelar={cerrar} />
    </form>
  </Dialogo>;
}

const sedeCreada = z.object({ data: z.object({ id: z.number().int(), nombre: z.string() }) });

function NuevaSede({ portal, cerrar }: { portal: Portal; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const [nombre, escribir] = useState('');
  const [falta, marcar] = useState('');
  const envio = useEnvio<z.infer<typeof sedeCreada>>();
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (nombre.trim().length < 2) { marcar('Escribe el nombre de la sede.'); return; }
    void envio.enviarSinClave(() => enviar(portal.ruta + '/sedes', { nombre: nombre.trim() }, sedeCreada, ['nombre']), () => { void refrescar(); avisar.exito('Agregamos la sede.', 'Ya puedes pedir graduaciones en ella.'); cerrar(); });
  }
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo="Agregar sede" descripcion="Después puedes pedir graduaciones para ella.">
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <Campo etiqueta="Nombre de la sede" ejemplo="Sede Centro" maxLength={150} value={nombre} disabled={envio.ocupado || envio.incierto} onChange={evento => { escribir(evento.target.value); marcar(''); envio.limpiar(); }} error={falta || envio.errores.nombre} />
      <AccionesEnvio envio={envio} accion="Agregar sede" cancelar={cerrar} />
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
        <Campo etiqueta="Nombre completo" ejemplo="Julián Peña" maxLength={150} value={datos.nombre} onChange={fijar('nombre')} error={error('nombre')} />
        <Campo etiqueta="Cargo" opcional ejemplo="Coordinador" maxLength={100} value={datos.cargo} onChange={fijar('cargo')} error={error('cargo')} />
        <Campo etiqueta="Correo" type="email" inputMode="email" ejemplo="nombre@colegio.edu.co" maxLength={254} value={datos.email} onChange={fijar('email')} error={error('email')} />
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
