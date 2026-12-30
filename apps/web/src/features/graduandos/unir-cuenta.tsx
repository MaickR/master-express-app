import { useState, type FormEvent } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { EncabezadoOperativo } from '@/shared/components/composicion-operativa';
import { avisar } from '@/shared/utils/avisar';
import { documentoValido, escribirDocumento, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { FALTA_CELULAR, celularCompleto } from '@/shared/utils/numeros-escritos';
import { useSesion } from '@/features/acceso/contexto-sesion';
import SelectorTema from '@/shared/components/selector-tema';
import { resumenAutorizacion } from '@/features/acceso/autorizacion-datos';
import { enviar, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Boton, Campo, CampoCelular, CampoLista, Opciones } from '@/features/institucion/piezas';
import { recibido } from './portal-contrato';
import { Volver, type Portal } from './portal-comun';

const CAMPOS = ['tipo_documento', 'numero_documento', 'mayor_de_edad', 'acudiente_nombre', 'acudiente_celular', 'autoriza_datos', 'version_autorizacion', 'institucion', 'ciudad', 'programa'];
type Errores = Record<string, string | undefined>;
const codigoDe = (registro: string) => tiposDocumentoIdentidad.find(tipo => tipo.registro === registro)?.codigo ?? '';
export const nombreDeDocumento = (registro: string | null) => tiposDocumentoIdentidad.find(tipo => tipo.registro === registro)?.nombre ?? '';

/** Lleva el foco al primer campo con error y dice si hay alguno. */
function conErrores(errores: Errores, marcar: (errores: Errores) => void, formulario: HTMLFormElement) {
  marcar(errores);
  const hay = Object.values(errores).some(Boolean);
  if (hay) requestAnimationFrame(() => formulario.querySelector<HTMLElement>('[aria-invalid="true"], [data-error="true"] button')?.focus());
  return hay;
}

function faltaDocumento(tipo: string, numero: string): Errores {
  return {
    tipo_documento: tipo ? undefined : 'Selecciona el tipo de documento.',
    numero_documento: numero && documentoValido(codigoDe(tipo), numero) ? undefined : tipo === 'pasaporte' ? 'El pasaporte solo lleva letras y números.' : 'Escribe tu documento, sin puntos.',
  };
}

function CamposDocumento({ tipo, numero, errores, alCambiar }: { tipo: string; numero: string; errores: Errores; alCambiar: (tipo: string, numero: string) => void }) {
  return <div className="grid gap-4 sm:grid-cols-2">
    <CampoLista etiqueta="Tipo de documento" value={tipo} error={errores.tipo_documento} onChange={evento => alCambiar(evento.target.value, '')}>
      <option value="">Selecciona un tipo</option>
      {tiposDocumentoIdentidad.map(opcion => <option key={opcion.registro} value={opcion.registro}>{opcion.nombre}</option>)}
    </CampoLista>
    <Campo etiqueta="Número de documento" indicacion="Escribe el número" maxLength={30} inputMode={tipo === 'pasaporte' ? 'text' : 'numeric'} value={numero} error={errores.numero_documento}
      onChange={evento => { const valor = escribirDocumento(codigoDe(tipo), evento.target.value); if (!valor || documentoValido(codigoDe(tipo), valor)) alCambiar(tipo, valor); }} />
  </div>;
}

/** Las cuentas anteriores a la autorización la aceptan aquí, una sola vez. Ocupa toda la pantalla: nada más se puede hacer antes. */
export function PedirAutorizacion({ portal }: { portal: Portal }) {
  const { cerrar } = useSesion();
  const { autorizacion } = portal.inicio;
  const [mayor, decir] = useState<'si' | 'no' | ''>('');
  const [acudiente, escribirAcudiente] = useState('');
  const [celular, escribirCelular] = useState('');
  const [documento, cambiarDocumento] = useState({ tipo: '', numero: '' });
  const [acepta, aceptar] = useState(false);
  const [faltan, marcar] = useState<Errores>({});
  const envio = useEnvio<unknown>();
  const errores: Errores = { ...faltan, ...envio.errores };
  const menor = mayor === 'no';

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (conErrores({
      ...(autorizacion.falta_documento ? faltaDocumento(documento.tipo, documento.numero) : {}),
      mayor_de_edad: mayor ? undefined : 'Dinos si ya cumpliste 18 años.',
      acudiente_nombre: menor && acudiente.trim().length < 3 ? 'Escribe el nombre completo de tu acudiente.' : undefined,
      acudiente_celular: menor && !celularCompleto(celular) ? FALTA_CELULAR : undefined,
      autoriza_datos: acepta ? undefined : 'Marca la autorización para continuar.',
    }, marcar, evento.currentTarget)) return;
    const cuerpo = {
      ...(autorizacion.falta_documento ? { tipo_documento: documento.tipo, numero_documento: documento.numero } : {}),
      mayor_de_edad: !menor, ...(menor ? { acudiente_nombre: acudiente.trim(), acudiente_celular: celular } : {}),
      autoriza_datos: true, version_autorizacion: autorizacion.version,
    };
    envio.enviarSinClave(() => enviar('/api/mi-graduacion/autorizacion', cuerpo, recibido, CAMPOS), () => {
      avisar.exito('Guardamos tu autorización.', 'Ya puedes usar tu portal.');
      portal.refrescar();
    });
  }

  return <div className="portal-institucional flex min-h-dvh flex-col bg-background text-foreground">
    <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 sm:px-6">
      <span className="flex min-w-0 items-center gap-3 font-semibold"><img src="/master-express.png" alt="" width="40" height="40" /><span className="truncate">MasterExpress Control</span></span>
      <span className="flex shrink-0 items-center gap-1"><SelectorTema className="size-[44px]" />
        <Boton variante="ghost" icono={LogOut} className="!w-auto" onClick={() => void cerrar()}><span className="sr-only sm:not-sr-only">Cerrar sesión</span></Boton></span>
    </header>
    <main className="flex flex-1 flex-col gap-5 p-4 sm:p-6 lg:p-8">
    <EncabezadoOperativo nivel={1} titulo="Antes de seguir" referencia={portal.titulo} icono={ShieldCheck} descripcion="Necesitamos tu autorización para usar tus datos. Se pide una sola vez." />
    <form noValidate onSubmit={guardar} className="grid flex-1 content-between gap-6 rounded-xl border border-border bg-card p-4 sm:p-6 lg:p-8">
     <div className="grid content-start gap-6 lg:grid-cols-2 lg:gap-10">
      <div className="grid content-start gap-6">
      {autorizacion.falta_documento && <CamposDocumento {...documento} errores={errores} alCambiar={(tipo, numero) => { cambiarDocumento({ tipo, numero }); marcar({}); envio.quitarError('numero_documento'); }} />}
      <div data-error={Boolean(errores.mayor_de_edad)}>
        <Opciones etiqueta="¿Ya cumpliste 18 años?" valor={mayor} error={errores.mayor_de_edad} alElegir={valor => { decir(valor); aceptar(false); marcar({}); }}
          opciones={[{ valor: 'si', etiqueta: 'Sí' }, { valor: 'no', etiqueta: 'No, soy menor' }]} />
      </div>
      {menor && <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Nombre de tu acudiente" indicacion="Escribe el nombre completo" maxLength={150} value={acudiente} error={errores.acudiente_nombre} onChange={evento => escribirAcudiente(evento.target.value)} />
        <CampoCelular etiqueta="Celular de tu acudiente" value={celular} error={errores.acudiente_celular} alCambiar={escribirCelular} />
      </div>}
      </div>
      <div className="grid content-start gap-3 border-t border-border pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-base">
          <input type="checkbox" checked={acepta} aria-invalid={Boolean(errores.autoriza_datos)} aria-describedby="texto-autorizacion" onChange={evento => { aceptar(evento.target.checked); marcar({ ...faltan, autoriza_datos: undefined }); }} className="mt-0.5 size-6 shrink-0 accent-primary" />
          <span className="font-medium">{resumenAutorizacion(menor)}</span>
        </label>
        <p id="texto-autorizacion" className="text-base text-muted-foreground">{autorizacion.texto}</p>
        {errores.autoriza_datos && <p role="alert" className="text-sm font-medium text-error">{errores.autoriza_datos}</p>}
      </div>
     </div>
      <AccionesEnvio envio={envio} accion="Guardar y continuar" />
    </form>
    </main>
  </div>;
}

/** Pide lo que la persona sabe. La respuesta es siempre la misma, aparezca o no en un listado. */
export function BuscarGraduacion({ portal }: { portal: Portal }) {
  const { cuenta, busqueda } = portal.inicio;
  const [datos, cambiar] = useState({ institucion: busqueda?.institucion ?? '', ciudad: busqueda?.ciudad ?? '', programa: busqueda?.programa ?? '', tipo_documento: cuenta.tipo_documento ?? '', numero_documento: cuenta.numero_documento ?? '' });
  const [faltan, marcar] = useState<Errores>({});
  const envio = useEnvio<unknown>();
  const errores: Errores = { ...faltan, ...envio.errores };
  const volver = () => portal.ir({});
  const campo = (clave: 'institucion' | 'ciudad' | 'programa') => ({
    value: datos[clave], error: errores[clave], maxLength: clave === 'ciudad' ? 120 : 200,
    onChange: (evento: { target: { value: string } }) => { cambiar({ ...datos, [clave]: evento.target.value }); marcar({ ...faltan, [clave]: undefined }); envio.quitarError(clave); },
  });

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (conErrores({
      institucion: datos.institucion.trim() ? undefined : 'Escribe el nombre de tu colegio o universidad.',
      ciudad: datos.ciudad.trim() ? undefined : 'Escribe la ciudad donde estudias.',
      programa: datos.programa.trim() ? undefined : 'Escribe tu grado o programa.', ...faltaDocumento(datos.tipo_documento, datos.numero_documento),
    }, marcar, evento.currentTarget)) return;
    envio.enviarSinClave(() => enviar('/api/mi-graduacion/busqueda', datos, recibido, CAMPOS), () => {
      avisar.exito('Recibimos tus datos.', 'Aquí verás tu graduación cuando esté lista.');
      portal.refrescar();
      volver();
    });
  }

  return <>
    <Volver alVolver={volver}>Inicio</Volver>
    <EncabezadoOperativo nivel={1} titulo="Buscar mi graduación" referencia={portal.titulo} descripcion="Escribe los datos como aparecen en tu institución." />
    <form noValidate onSubmit={guardar} className="grid max-w-2xl gap-5 rounded-xl border border-border bg-card p-4 sm:p-6">
      <Campo etiqueta="Institución" indicacion="Escribe tu colegio o universidad" {...campo('institucion')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo etiqueta="Ciudad" indicacion="Escribe la ciudad" {...campo('ciudad')} />
        <Campo etiqueta="Grado o programa" indicacion="Escribe tu grado o programa" {...campo('programa')} />
      </div>
      <CamposDocumento tipo={datos.tipo_documento} numero={datos.numero_documento} errores={errores}
        alCambiar={(tipo, numero) => { cambiar({ ...datos, tipo_documento: tipo, numero_documento: numero }); marcar({}); envio.quitarError('numero_documento'); }} />
      <AccionesEnvio envio={envio} accion="Enviar mis datos" ocupadoTexto="Enviando…" cancelar={volver} />
    </form>
  </>;
}
