import { useId, useState, type FormEvent } from 'react';
import { avisar } from '@/shared/utils/avisar';
import { z } from 'zod';
import { celularCompleto, FALTA_CELULAR, soloCelular } from '@/shared/utils/numeros-escritos';
import { fechaLarga, horaCorta } from './fechas';
import { nombreDe, type FilaListado } from './listado-archivo';
import { enviar, useEnvio } from './peticiones-http';
import { AccionesEnvio, Aviso, Boton, Campo, CampoCelular, CampoLista, CampoTexto, Dialogo } from './piezas';
import { useRefrescar, type Portal } from './portal-comun';
import { agrupacion, listadoGuardado, revisionListado, unGraduando, type Decision, type Inscrito, type ListadoGuardado, type ResultadoFila } from './portal-contrato';
import { respuestaSolicitud } from './solicitudes-contrato';

export const tiposDocumento = [['TI', 'Tarjeta de identidad'], ['CC', 'Cédula'], ['CE', 'Cédula de extranjería'], ['PA', 'Pasaporte'], ['PT', 'Permiso (PPT)']] as const;
export type CeremoniaAbierta = { id: number; nombre: string; hora: string | null; fecha: string; sede: string | null };
export const tituloCeremonia = (ceremonia: CeremoniaAbierta) => [ceremonia.nombre, horaCorta(ceremonia.hora), fechaLarga(ceremonia.fecha), ceremonia.sede !== 'Principal' && ceremonia.sede].filter(Boolean).join(' · ');

export function Autorizacion({ valor, cambiar, error }: { valor: boolean; cambiar: (valor: boolean) => void; error?: string }) {
  return <div className="grid gap-2">
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3 text-base hover:border-ring">
      <input type="checkbox" className="size-5 shrink-0 accent-[hsl(var(--primary))]" checked={valor} aria-invalid={Boolean(error)} onChange={evento => cambiar(evento.target.checked)} />
      Tenemos autorización para entregar estos datos. Si hay menores de edad, la dieron sus padres o acudientes.
    </label>
    {error && <p role="alert" className="text-sm font-medium text-error">{error}</p>}
  </div>;
}

export type CamposGraduando = { nombres: string; apellidos: string; tipo: string; numero: string; programa: string; correo: string; telefono: string };
export function CamposDeGraduando({ portal, valores, cambiar, errores, programas, conContacto, ayudaDocumento, identidad = true }: {
  portal: Portal; valores: CamposGraduando; cambiar: (cambios: Partial<CamposGraduando>) => void; errores: Readonly<Record<string, string>>; programas: readonly string[]; conContacto: boolean; ayudaDocumento?: string; identidad?: boolean;
}) {
  const lista = useId();
  const agrupa = agrupacion(portal.institucion.tipo);
  return <div className="grid gap-5 sm:grid-cols-2">
    {identidad && <>
      <Campo etiqueta="Nombres" indicacion="Escribe los nombres" maxLength={150} value={valores.nombres} onChange={evento => cambiar({ nombres: evento.target.value })} error={errores.nombres ?? errores.nombre} />
      <Campo etiqueta="Apellidos" indicacion="Escribe los apellidos" maxLength={150} value={valores.apellidos} onChange={evento => cambiar({ apellidos: evento.target.value })} error={errores.apellidos} />
      <CampoLista etiqueta="Tipo de documento" value={valores.tipo} onChange={evento => cambiar({ tipo: evento.target.value })} error={errores.tipo_documento}>
        {!tiposDocumento.some(([id]) => id === valores.tipo) && <option value={valores.tipo}>Elige el tipo</option>}{tiposDocumento.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
      </CampoLista>
      <Campo etiqueta="Número de documento" indicacion="Escribe el número" inputMode={valores.tipo === 'PA' ? 'text' : 'numeric'} maxLength={40} value={valores.numero} onChange={evento => cambiar({ numero: evento.target.value })} error={errores.numero_documento}
        ayuda={ayudaDocumento ?? 'Si no lo tienes, puedes completarlo después.'} />
    </>}
    <Campo className="sm:col-span-2" etiqueta={agrupa.nombre} indicacion={agrupa.indicacion} maxLength={255} list={lista} value={valores.programa} onChange={evento => cambiar({ programa: evento.target.value })} error={errores.programa} />
    <datalist id={lista}>{programas.map(programa => <option key={programa} value={programa} />)}</datalist>
    {conContacto && <>
      <Campo etiqueta="Correo" opcional type="email" indicacion="Escribe el correo" maxLength={254} value={valores.correo} onChange={evento => cambiar({ correo: evento.target.value })} error={errores.correo} />
      <CampoCelular etiqueta="Celular" opcional value={valores.telefono} alCambiar={telefono => cambiar({ telefono })} error={errores.telefono} />
    </>}
  </div>;
}

export const camposDe = (fila: FilaListado, tipo: string): CamposGraduando => ({
  nombres: fila.nombres ?? (fila.apellidos ? '' : fila.nombre ?? ''), apellidos: fila.apellidos ?? '', tipo: fila.tipo_documento ?? tipo, numero: fila.numero_documento ?? '',
  programa: fila.programa ?? '', correo: fila.correo ?? '', telefono: soloCelular(fila.telefono),
});
export function filaDe(valores: CamposGraduando, posicion: number): FilaListado {
  const fila: FilaListado = { posicion };
  for (const [campo, valor] of [['nombres', valores.nombres], ['apellidos', valores.apellidos], ['numero_documento', valores.numero], ['programa', valores.programa], ['correo', valores.correo], ['telefono', valores.telefono]] as const) if (valor.trim()) fila[campo] = valor.trim();
  if (fila.numero_documento) fila.tipo_documento = valores.tipo;
  return fila;
}
export function faltasDe(valores: CamposGraduando, el: string): Record<string, string> {
  return { ...(valores.nombres.trim() || valores.apellidos.trim() ? {} : { nombres: 'Escribe los nombres.' }), ...(valores.programa.trim() ? {} : { programa: `Escribe ${el}.` }), ...(valores.telefono && !celularCompleto(valores.telefono) ? { telefono: FALTA_CELULAR } : {}) };
}
/** Cómo se lee cada decisión según lo que preguntó Laravel. */
export function textoOpcion(resultado: ResultadoFila, opcion: Decision) {
  switch (opcion) {
    case 'corregir': return /¿Cambia a /.test(resultado.mensaje) ? 'Sí, cambiar' : 'Es la misma persona: actualizar';
    case 'mover': return 'Mover a esta';
    case 'dos': return 'Va en las dos';
    case 'otra': return 'Es otra persona';
  }
}

export function AgregarGraduando({ portal, ceremonias, elegida, programas, cerrar }: { portal: Portal; ceremonias: readonly CeremoniaAbierta[]; elegida: string; programas: readonly string[]; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const agrupa = agrupacion(portal.institucion.tipo);
  const [ceremonia, elegir] = useState(ceremonias.some(fila => String(fila.id) === elegida) ? elegida : ceremonias.length === 1 ? String(ceremonias[0].id) : '');
  const [valores, fijar] = useState(camposDe({ posicion: 1 }, agrupa.documento));
  const [autorizada, autorizar] = useState(false);
  const [errores, marcar] = useState<Record<string, string>>({});
  const [duda, dudar] = useState<ResultadoFila | null>(null);
  const envio = useEnvio<{ data: ListadoGuardado }>(error => {
    if (error.codigo !== 'listado_por_resolver') return false;
    const [fila] = revisionListado.shape.data.catch([]).parse(error.datos.filas);
    if (!fila) return false;
    marcar(fila.errores);
    dudar(fila.estado === 'error' ? null : fila);
    return true;
  });
  const cambiar = (cambios: Partial<CamposGraduando>) => { fijar(actual => ({ ...actual, ...cambios })); marcar({}); dudar(null); };

  function mandar(decision?: Decision) {
    void envio.enviar({ filas: [{ ...filaDe(valores, 1), ...(decision ? { decision } : {}) }], autorizacion: true }, cuerpo => enviar(`${portal.ruta}/ceremonias/${ceremonia}/listado`, cuerpo, listadoGuardado), ({ data }) => {
      const nombre = nombreDe(filaDe(valores, 1));
      if (data.ya_estaban) { envio.avisar(`${nombre} ya está en el listado.`); return; }
      void refrescar();
      if (data.en_revision) avisar.info(`${nombre} necesita revisión de Master Express.`, 'Entra al listado cuando se resuelva. No tienes que hacer nada.');
      else if (data.movidos) avisar.exito(`Movimos a ${nombre} a esta ceremonia.`, 'Ya no aparece en la otra. Revisa los dos listados y confírmalos.');
      else avisar.exito(data.corregidos ? `Corregimos los datos de ${nombre}.` : `Agregamos a ${nombre}.`, 'Ya aparece en el listado. Cuando esté completo, confírmalo.');
      cerrar();
    });
  }
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const faltas = { ...faltasDe(valores, agrupa.el), ...(ceremonia ? {} : { ceremonia: 'Elige la ceremonia.' }), ...(autorizada ? {} : { autorizacion: 'Marca esta casilla para guardar.' }) };
    marcar(faltas);
    dudar(null);
    if (!Object.keys(faltas).length) mandar();
  }
  return <Dialogo abierto amplio cerrar={cerrar} bloqueado={envio.ocupado} titulo="Agregar un graduando" descripcion={ceremonias.length === 1 ? tituloCeremonia(ceremonias[0]) : undefined}>
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <fieldset disabled={envio.ocupado || envio.incierto} className="grid min-w-0 gap-5">
        {ceremonias.length > 1 && <CampoLista etiqueta="Ceremonia" value={ceremonia} onChange={evento => { elegir(evento.target.value); marcar({}); dudar(null); }} error={errores.ceremonia}>
          <option value="" className="texto-indicacion">Elige la ceremonia</option>{ceremonias.map(fila => <option key={fila.id} value={fila.id}>{tituloCeremonia(fila)}</option>)}
        </CampoLista>}
        <CamposDeGraduando portal={portal} valores={valores} cambiar={cambiar} errores={errores} programas={programas} conContacto />
        <Autorizacion valor={autorizada} cambiar={valor => { autorizar(valor); marcar(({ autorizacion: _, ...resto }) => resto); }} error={errores.autorizacion} />
        {duda && <div className="grid gap-3"><Aviso tono="aviso">{duda.mensaje}</Aviso>
          <div className="acciones">{duda.opciones.map(opcion => <Boton key={opcion} variante="outline" onClick={() => mandar(opcion)}>{textoOpcion(duda, opcion)}</Boton>)}</div></div>}
      </fieldset>
      <AccionesEnvio envio={envio} accion="Agregar" cancelar={cerrar} deshabilitado={duda !== null} />
    </form>
  </Dialogo>;
}

export function CorregirGraduando({ portal, inscrito, programas, cerrar }: { portal: Portal; inscrito: Inscrito; programas: readonly string[]; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const agrupa = agrupacion(portal.institucion.tipo);
  const [base] = useState(inscrito);
  const [valores, fijar] = useState<CamposGraduando>({ nombres: base.nombres ?? (base.apellidos ? '' : base.nombre), apellidos: base.apellidos ?? '', tipo: base.documento?.tipo ?? agrupa.documento, numero: '', programa: base.programa ?? '', correo: '', telefono: '' });
  const [errores, marcar] = useState<Record<string, string>>({});
  const [cambio, avisarCambio] = useState(false);
  const envio = useEnvio<{ data: Inscrito }>(error => { if (error.codigo === 'graduando_cambio') { avisarCambio(true); void refrescar(); } return false; });
  function guardar(evento: FormEvent) {
    evento.preventDefault();
    const faltas = faltasDe(valores, agrupa.el);
    marcar(faltas);
    if (Object.keys(faltas).length) return;
    const limpios = filaDe(valores, 1);
    const cuerpo = {
      revision: base.revision, programa: limpios.programa,
      ...(base.identidad_editable ? { nombres: limpios.nombres ?? limpios.apellidos, apellidos: limpios.nombres ? limpios.apellidos ?? null : null, ...(limpios.numero_documento ? { tipo_documento: valores.tipo, numero_documento: limpios.numero_documento } : {}) } : {}),
    };
    void envio.enviarSinClave(() => enviar(`${portal.ruta}/graduandos/${base.id}`, cuerpo, unGraduando, ['nombres', 'apellidos', 'tipo_documento', 'numero_documento', 'programa']),
      () => { void refrescar(); avisar.exito('Corregimos los datos.', 'Master Express ya los ve igual que tú.'); cerrar(); });
  }
  return <Dialogo abierto amplio cerrar={cerrar} bloqueado={envio.ocupado} titulo={'Corregir a ' + base.nombre} descripcion={base.ceremonia.nombre}>
    <form noValidate className="grid gap-5" onSubmit={guardar}>
      <fieldset disabled={envio.ocupado || envio.incierto || cambio} className="grid min-w-0 gap-5">
        {!base.identidad_editable && <Aviso tono="info">Esta persona ya tiene cuenta o está en otra institución. Su nombre y su documento los corrige Master Express: escríbenos desde Solicitudes.</Aviso>}
        <CamposDeGraduando portal={portal} valores={valores} cambiar={cambios => { fijar(actual => ({ ...actual, ...cambios })); marcar({}); }} errores={{ ...envio.errores, ...errores }} programas={programas} conContacto={false} identidad={base.identidad_editable}
          ayudaDocumento={base.documento ? `Hoy termina en ${base.documento.terminacion}. Escríbelo completo solo si está mal.` : 'Todavía no lo tiene.'} />
      </fieldset>
      {cambio ? <div className="grid gap-3"><Aviso tono="aviso">{envio.aviso}</Aviso><Boton onClick={cerrar}>Ver los datos nuevos</Boton></div> : <AccionesEnvio envio={envio} accion="Guardar" cancelar={cerrar} />}
    </form>
  </Dialogo>;
}

/** Sin nada en marcha se quita de una vez. Si ya tiene algo, se le pide a Master Express en el mismo paso. */
export function QuitarGraduando({ portal, inscrito, cerrar }: { portal: Portal; inscrito: Inscrito; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const [porSolicitud, pasar] = useState(false);
  const [motivo, escribir] = useState('');
  const [falta, marcar] = useState('');
  const retiro = useEnvio<undefined>(error => { if (error.codigo !== 'retiro_por_solicitud') return false; pasar(true); return true; });
  const solicitud = useEnvio<z.infer<typeof respuestaSolicitud>>();
  function quitar(evento: FormEvent) {
    evento.preventDefault();
    if (!porSolicitud) {
      void retiro.enviarSinClave(() => enviar(`${portal.ruta}/graduandos/${inscrito.id}/retiro`, {}, z.undefined()), () => { void refrescar(); avisar.exito(`Quitamos a ${inscrito.nombre} del listado.`, 'Si fue un error, puedes incluir a esta persona otra vez.'); cerrar(); });
      return;
    }
    if (motivo.trim().length < 5) { marcar('Cuéntanos por qué.'); return; }
    void solicitud.enviar({ tipo: 'retiro', datos: { registro_id: inscrito.id, mensaje: motivo.trim() } }, cuerpo => enviar(portal.ruta + '/solicitudes', cuerpo, respuestaSolicitud, ['datos.mensaje']),
      ({ data }) => { void refrescar(); avisar.exito(`Enviamos tu solicitud para quitar a ${inscrito.nombre}.`, `Es la número ${data.numero}. Te respondemos en Solicitudes.`); cerrar(); });
  }
  const envio = porSolicitud ? solicitud : retiro;
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={porSolicitud ? 'Pedir el retiro del listado' : `¿Quitar a ${inscrito.nombre}?`}
    descripcion={porSolicitud ? `${inscrito.nombre} ya tiene algo en marcha con Master Express. Lo revisamos y te respondemos.` : `Sale del listado de ${inscrito.ceremonia.nombre}. Si fue un error, puedes incluir a esta persona otra vez.`}>
    <form noValidate className="grid gap-4" onSubmit={quitar}>
      {porSolicitud && <CampoTexto etiqueta="¿Por qué sale del listado?" indicacion="Escribe el motivo" maxLength={1000} value={motivo} disabled={envio.ocupado || envio.incierto} onChange={evento => { escribir(evento.target.value); marcar(''); }} error={falta || solicitud.errores['datos.mensaje']} />}
      <AccionesEnvio key={String(porSolicitud)} envio={envio} accion={porSolicitud ? 'Enviar solicitud' : 'Quitar'} ocupadoTexto={porSolicitud ? 'Enviando…' : 'Quitando…'} cancelar={cerrar} peligro />
    </form>
  </Dialogo>;
}

/** Cambia de ceremonia a un inscrito. Con venta, prendas o cuenta se le pide a Master Express, igual que al quitarlo. */
export function MoverGraduando({ portal, inscrito, destinos, cerrar }: { portal: Portal; inscrito: Inscrito; destinos: readonly CeremoniaAbierta[]; cerrar: () => void }) {
  const refrescar = useRefrescar(portal);
  const [destino, elegir] = useState(destinos.length === 1 ? String(destinos[0].id) : '');
  const [porSolicitud, pasar] = useState(false);
  const [mensaje, escribir] = useState('');
  const [falta, marcar] = useState('');
  const cambio = useEnvio<{ data: Inscrito }>(error => { if (error.codigo !== 'traslado_por_solicitud') return false; pasar(true); return true; });
  const solicitud = useEnvio<z.infer<typeof respuestaSolicitud>>();
  const elegida = destinos.find(fila => String(fila.id) === destino);
  function mover(evento: FormEvent) {
    evento.preventDefault();
    if (!elegida) { marcar('Elige la ceremonia.'); return; }
    if (!porSolicitud) {
      void cambio.enviarSinClave(() => enviar(`${portal.ruta}/graduandos/${inscrito.id}/ceremonia`, { ceremonia_id: elegida.id }, unGraduando, ['ceremonia_id']),
        () => { void refrescar(); avisar.exito(`Movimos a ${inscrito.nombre} a ${elegida.nombre}.`, 'Master Express ya lo ve igual que tú.'); cerrar(); });
      return;
    }
    void solicitud.enviar({ tipo: 'traslado', datos: { registro_id: inscrito.id, ceremonia_id: elegida.id, mensaje: mensaje.trim() || null } }, cuerpo => enviar(portal.ruta + '/solicitudes', cuerpo, respuestaSolicitud, ['datos.mensaje', 'datos.ceremonia_id']),
      ({ data }) => { void refrescar(); avisar.exito(`Enviamos tu solicitud para mover a ${inscrito.nombre}.`, `Es la número ${data.numero}. Te respondemos en Solicitudes.`); cerrar(); });
  }
  const envio = porSolicitud ? solicitud : cambio;
  const quieto = envio.ocupado || envio.incierto;
  return <Dialogo abierto cerrar={cerrar} bloqueado={envio.ocupado} titulo={porSolicitud ? 'Pedir el cambio de ceremonia' : `Mover a ${inscrito.nombre}`}
    descripcion={porSolicitud ? `${inscrito.nombre} ya tiene algo en marcha con Master Express. Lo revisamos y te respondemos.` : `Hoy está en ${inscrito.ceremonia.nombre}, el ${fechaLarga(inscrito.evento.fecha)}.`}>
    <form noValidate className="grid gap-4" onSubmit={mover}>
      {porSolicitud ? <>
        <p className="text-base">Pasaría a <strong>{elegida && tituloCeremonia(elegida)}</strong>.</p>
        <CampoTexto etiqueta="¿Algo que debamos saber?" opcional indicacion="Escribe lo que debamos saber" maxLength={1000} value={mensaje} disabled={quieto} onChange={evento => escribir(evento.target.value)} error={solicitud.errores['datos.mensaje'] ?? solicitud.errores['datos.ceremonia_id']} />
      </> : <CampoLista etiqueta="¿A cuál ceremonia pasa?" value={destino} disabled={quieto} onChange={evento => { elegir(evento.target.value); marcar(''); }} error={falta || cambio.errores.ceremonia_id}>
        <option value="" className="texto-indicacion">Elige la ceremonia</option>{destinos.map(fila => <option key={fila.id} value={fila.id}>{tituloCeremonia(fila)}</option>)}
      </CampoLista>}
      <AccionesEnvio key={String(porSolicitud)} envio={envio} accion={porSolicitud ? 'Enviar solicitud' : 'Mover'} ocupadoTexto={porSolicitud ? 'Enviando…' : 'Moviendo…'} cancelar={cerrar} />
    </form>
  </Dialogo>;
}
