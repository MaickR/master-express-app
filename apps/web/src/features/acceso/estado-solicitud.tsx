import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import AvisoAcceso from './aviso-acceso';
import Button from './BotonAcceso';
import { ErrorSesion, mensajeSesion, solicitar } from './cliente-sesion';
import { MarcoAcceso } from './Home';

const RUTA = '/estado-solicitud';
const contrato = z.object({ data: z.object({
  id: z.number().int(),
  estado: z.enum(['pendiente', 'aprobada', 'rechazada']),
  razon_social: z.string(),
  creada_en: z.string().nullable(),
  decidida_en: z.string().nullable(),
  motivo: z.string().nullable(),
  falta_activar: z.boolean(),
}) });
const contratoRecibo = z.object({ data: z.object({ id: z.number().int(), clave: z.string() }) });
type Estado = z.infer<typeof contrato>['data'];

/** La clave viaja en el fragmento: el navegador no la manda al servidor ni la deja en sus registros. */
export function enlaceDeSeguimiento(recibo: unknown): string {
  const lectura = contratoRecibo.safeParse(recibo);
  return lectura.success ? `${RUTA}#${new URLSearchParams({ solicitud: String(lectura.data.data.id), clave: lectura.data.data.clave })}` : '';
}

const ENLACE_INVALIDO = 'Este enlace no sirve. Ábrelo desde el correo que te enviamos.';

function leerEnlace() {
  const fragmento = new URLSearchParams(location.hash.slice(1));
  const solicitud = Number(fragmento.get('solicitud'));
  const clave = fragmento.get('clave') ?? '';
  return Number.isInteger(solicitud) && solicitud > 0 && /^[A-Za-z0-9]{64}$/.test(clave) ? { solicitud, clave } : null;
}

const textos = {
  pendiente: { titulo: 'La estamos revisando', tono: 'informacion' },
  aprobada: { titulo: 'Tu solicitud fue aprobada', tono: 'confirmacion' },
  rechazada: { titulo: 'No pudimos aprobarla', tono: 'advertencia' },
} as const;

function explicacion(datos: Estado) {
  if (datos.estado === 'pendiente') return 'Master Express comprueba los datos y te escribe al correo que registraste. No hace falta enviarla otra vez.';
  if (datos.estado === 'rechazada') return datos.motivo || 'Escríbenos si necesitas más información.';
  return datos.falta_activar
    ? 'Falta un paso: abre el correo que te enviamos y crea tu contraseña. Revisa también el correo no deseado.'
    : 'Ya puedes entrar con tu correo y tu contraseña.';
}

export default function EstadoSolicitud() {
  const [enlace, establecerEnlace] = useState(leerEnlace);
  const [datos, establecerDatos] = useState<Estado | null>(null);
  const [aviso, establecerAviso] = useState('');
  const [intento, reintentar] = useState(0);
  const titulo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const alCambiar = () => establecerEnlace(leerEnlace());
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  useEffect(() => {
    if (!enlace) return;
    const control = new AbortController();
    const consultar = async () => {
      try {
        await solicitar('/sanctum/csrf-cookie', control.signal);
        const respuesta = await solicitar('/api/registro-institucion/estado', control.signal, enlace);
        const lectura = contrato.safeParse(await respuesta.json().catch(() => null));
        if (!lectura.success) throw new ErrorSesion(0);
        establecerDatos(lectura.data.data);
        establecerAviso('');
      } catch (error) {
        if (control.signal.aborted) return;
        if (error instanceof ErrorSesion && [404, 422].includes(error.estado)) {
          establecerDatos(null);
          establecerAviso(ENLACE_INVALIDO);
          return;
        }
        establecerAviso(mensajeSesion(error));
      }
    };
    void consultar();
    const alVolver = () => { if (document.visibilityState === 'visible') void consultar(); };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      control.abort();
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [enlace, intento]);

  const texto = datos && textos[datos.estado];
  const mensaje = enlace ? aviso : ENLACE_INVALIDO;
  useEffect(() => titulo.current?.focus(), [datos?.estado, mensaje]);

  return (
    <MarcoAcceso>
      <h1 ref={titulo} tabIndex={-1} className="acceso__titulo">{texto?.titulo ?? 'Cómo va tu solicitud'}</h1>
      {datos && texto ? (
        <div className="aparece mt-4 grid gap-4">
          <AvisoAcceso tono={texto.tono}>{explicacion(datos)}</AvisoAcceso>
          <dl className="grid gap-3 rounded-lg border border-border bg-background p-4 text-sm">
            <div><dt className="font-medium">Institución</dt><dd className="text-muted-foreground [overflow-wrap:anywhere]">{datos.razon_social}</dd></div>
            {datos.creada_en && <div><dt className="font-medium">Enviada</dt><dd className="text-muted-foreground">{fechaColombiana(datos.creada_en)}</dd></div>}
            {datos.decidida_en && <div><dt className="font-medium">Respondida</dt><dd className="text-muted-foreground">{fechaColombiana(datos.decidida_en)}</dd></div>}
          </dl>
        </div>
      ) : mensaje ? null : <p role="status" className="mt-4 text-sm text-muted-foreground">Consultando tu solicitud…</p>}
      {mensaje && <div className="mt-4"><AvisoAcceso tono="advertencia">{mensaje}</AvisoAcceso></div>}
      {mensaje && mensaje !== ENLACE_INVALIDO && (
        <Button type="button" className="acceso__accion mt-4 min-h-12 w-full" onClick={() => reintentar(valor => valor + 1)}>Volver a intentar</Button>
      )}
      <Link to="/" className="acceso__enlace mt-3 inline-flex min-h-11 items-center text-sm">
        {datos?.estado === 'aprobada' && !datos.falta_activar ? 'Iniciar sesión' : 'Volver al inicio'}
      </Link>
    </MarcoAcceso>
  );
}
