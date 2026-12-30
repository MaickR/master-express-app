import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, MessageCircle, QrCode } from 'lucide-react';
import { z } from 'zod';
import type { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { CampoImagen, ImagenPrivada, type ImagenElegida } from '@/features/graduandos/imagenes';
import { accesoPerdido, enviar, leer, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, Campo, CampoCelular, Dialogo, EstadoConsulta, Fila, Opciones, Plegable } from '@/features/institucion/piezas';
import { Tarjeta } from '@/features/institucion/portal-comun';
import CampoContrasena from '@/features/acceso/campo-contrasena';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { FALTA_CELULAR, celularCompleto } from '@/shared/utils/numeros-escritos';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const RUTA = '/api/administracion/medios-de-pago';
const CLAVE = 'medios-de-pago';
const medio = z.object({
  id: z.number().int(), tipo: z.enum(['cuenta', 'enlace', 'whatsapp']), activo: z.boolean(), banco: z.string().nullable(), tipo_cuenta: z.enum(['ahorros', 'corriente']).nullable(), numero: z.string().nullable(),
  titular: z.string().nullable(), con_qr: z.boolean(), enlace: z.string().nullable(), por: z.string(), en: z.string(),
});
type Medio = z.infer<typeof medio>;
const contrato = z.object({ data: z.object({ cuenta: medio.nullable(), enlace: medio.nullable(), whatsapp: medio.nullable(), historial: z.array(medio) }) });
const guardado = z.object({ data: z.object({ id: z.number().int() }) });
const campos = ['banco', 'tipo_cuenta', 'numero', 'titular', 'qr', 'imagen', 'enlace', 'current_password'];
const cuentaDicha = (uno: Medio) => `${uno.tipo_cuenta === 'corriente' ? 'Corriente' : 'Ahorros'} ${uno.numero}, ${uno.banco}`;
const conEspacios = (numero: string | null) => (numero ?? '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
const NOMBRES: Record<Medio['tipo'], string> = { cuenta: 'QR y cuenta', enlace: 'Enlace', whatsapp: 'WhatsApp' };
const resumenDe = (uno: Medio) => ({ cuenta: () => `${cuentaDicha(uno)}, a nombre de ${uno.titular}${uno.con_qr ? ', con QR' : ', sin QR'}`, enlace: () => uno.enlace, whatsapp: () => conEspacios(uno.numero) }[uno.tipo]());
type Edicion = { tipo: Medio['tipo']; activo: boolean; anterior: Medio | null };

const Estado = ({ activo }: { activo?: boolean }) => activo ? <EstadoOperativo tono="exito">Activo</EstadoOperativo> : <EstadoOperativo>Apagado</EstadoOperativo>;

export default function MediosDePago({ actorId }: { actorId: number }) {
  const [edicion, editar] = useState<Edicion | null>(null);
  const cliente = useQueryClient();
  const refrescar = () => void cliente.invalidateQueries({ queryKey: [CLAVE, actorId] });
  const consulta = useQuery({ queryKey: [CLAVE, actorId], queryFn: ({ signal }) => leer(RUTA, contrato, signal), retry: false, networkMode: 'always', refetchInterval: 60000, refetchOnWindowFocus: 'always' });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const cuenta = datos?.cuenta ?? null;
  const enlace = datos?.enlace ?? null;
  const whatsapp = datos?.whatsapp ?? null;
  return <div className="space-y-6">
    <EncabezadoOperativo nivel={1} titulo="Medios de pago" icono={QrCode} ayuda={<AyudaModulo id="medios-de-pago" />} descripcion="Lo que ve el graduando cuando toca «Pagar»." />
    <EstadoConsulta consulta={consulta} cargando="Buscando los medios de pago…" />
    {datos && <>
      {!cuenta?.activo && !enlace?.activo && <Aviso tono="aviso">Ningún medio está activo. <span className="font-normal">Los graduandos ven su saldo, pero todavía no pueden pagar desde el portal.</span></Aviso>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Tarjeta>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl font-semibold">QR y cuenta</h2><Estado activo={cuenta?.activo} /></div>
          {cuenta ? <>
            {cuenta.con_qr ? <ImagenPrivada key={cuenta.id} ruta={`${RUTA}/${cuenta.id}/qr`} clave={[actorId, cuenta.id]} alt="Código QR que ven los graduandos" className="mx-auto w-full max-w-52 p-2" /> : <p className="text-base text-muted-foreground">Sin QR. El graduando ve solo la cuenta.</p>}
            <dl className="grid gap-4 sm:grid-cols-2"><Fila titulo="Cuenta">{cuentaDicha(cuenta)}</Fila><Fila titulo="A nombre de">{cuenta.titular}</Fila><Fila titulo="Último cambio">{fechaColombiana(cuenta.en)}, {cuenta.por}</Fila></dl>
          </> : <p className="text-base">Agrega la cuenta donde Master Express recibe el dinero y, si lo tienes, su QR.</p>}
          <div className="acciones">
            {cuenta?.activo && <Boton variante="outline" onClick={() => editar({ tipo: 'cuenta', activo: false, anterior: cuenta })}>Apagar</Boton>}
            <Boton onClick={() => editar({ tipo: 'cuenta', activo: true, anterior: cuenta })}>{!cuenta ? 'Agregar QR y cuenta' : cuenta.activo ? 'Cambiar QR o cuenta' : 'Revisar y encender'}</Boton>
          </div>
        </Tarjeta>
        <Tarjeta>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl font-semibold">Enlace para tarjeta</h2><Estado activo={enlace?.activo} /></div>
          <p className="text-base">Opcional. Se crea en la app del proveedor y se pega aquí. Tiene comisión.</p>
          {enlace && <dl className="grid gap-4"><Fila titulo="Enlace">{enlace.enlace}</Fila><Fila titulo="Último cambio">{fechaColombiana(enlace.en)}, {enlace.por}</Fila></dl>}
          <div className="acciones">
            {enlace?.activo && <Boton variante="outline" onClick={() => editar({ tipo: 'enlace', activo: false, anterior: enlace })}>Apagar</Boton>}
            <Boton variante={enlace?.activo ? 'default' : 'outline'} icono={CreditCard} onClick={() => editar({ tipo: 'enlace', activo: true, anterior: enlace })}>{!enlace ? 'Agregar el enlace' : enlace.activo ? 'Cambiar el enlace' : 'Revisar y encender'}</Boton>
          </div>
        </Tarjeta>
        <Tarjeta>
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl font-semibold">WhatsApp</h2><Estado activo={whatsapp?.activo} /></div>
          <p className="text-base">Opcional. Con él, el graduando ve «Escribir por WhatsApp» con el valor y la referencia ya escritos. No reemplaza el aviso de pago.</p>
          {whatsapp && <dl className="grid gap-4"><Fila titulo="Número">{conEspacios(whatsapp.numero)}</Fila><Fila titulo="Último cambio">{fechaColombiana(whatsapp.en)}, {whatsapp.por}</Fila></dl>}
          <div className="acciones">
            {whatsapp?.activo && <Boton variante="outline" onClick={() => editar({ tipo: 'whatsapp', activo: false, anterior: whatsapp })}>Apagar</Boton>}
            <Boton variante={whatsapp?.activo ? 'default' : 'outline'} icono={MessageCircle} onClick={() => editar({ tipo: 'whatsapp', activo: true, anterior: whatsapp })}>{!whatsapp ? 'Agregar el número' : whatsapp.activo ? 'Cambiar el número' : 'Revisar y encender'}</Boton>
          </div>
        </Tarjeta>
      </div>
      <Aviso tono="info">Un cambio aquí se avisa a los demás administradores. <span className="font-normal">Pide tu contraseña y queda en el historial.</span></Aviso>
      {datos.historial.length > 0 && <Plegable titulo="Historial de cambios"><ul className="divide-y divide-border">{datos.historial.map(uno => <li key={uno.id} className="grid gap-1 py-3 text-base [overflow-wrap:anywhere]">
        <span><strong>{NOMBRES[uno.tipo]}{uno.activo ? '' : ', apagado'}</strong> · {resumenDe(uno)}</span>
        <span className="text-muted-foreground">{fechaColombiana(uno.en)}, {uno.por}</span></li>)}</ul></Plegable>}
    </>}
    {edicion && <Editor key={`${edicion.tipo}-${edicion.activo}`} edicion={edicion} cerrar={() => editar(null)} refrescar={refrescar} />}
  </div>;
}

function Editor({ edicion, cerrar, refrescar }: { edicion: Edicion; cerrar: () => void; refrescar: () => void }) {
  const { tipo, activo, anterior } = edicion;
  const [banco, cambiarBanco] = useState(anterior?.banco ?? '');
  const [clase, cambiarClase] = useState<'ahorros' | 'corriente' | ''>(anterior?.tipo_cuenta ?? '');
  const [numero, cambiarNumero] = useState(anterior?.numero ?? '');
  const [titular, cambiarTitular] = useState(anterior?.titular ?? '');
  const [qr, cambiarQr] = useState<'conservar' | 'quitar' | 'nuevo'>(anterior?.con_qr ? 'conservar' : 'nuevo');
  const [imagen, cambiarImagen] = useState<ImagenElegida | null>(null);
  const [enlace, cambiarEnlace] = useState(anterior?.enlace ?? '');
  const [clave, cambiarClave] = useState('');
  const envio = useEnvio<unknown>((error: ErrorSesion) => { if (error.estado === 409) refrescar(); });
  const quieto = envio.ocupado || envio.incierto;
  const deCuenta = tipo === 'cuenta' && activo;
  // Elegir «nuevo» sin subir una imagen es dejar la cuenta sin QR.
  const queHacer = qr === 'nuevo' && !imagen ? 'quitar' : qr;
  const escribe = (cambiar: (valor: string) => void, campo: string) => (evento: { target: { value: string } }) => { cambiar(evento.target.value); envio.quitarError(campo); };
  const titulo = activo ? { cuenta: 'QR y cuenta', enlace: 'Enlace para tarjeta', whatsapp: 'WhatsApp para graduandos' }[tipo] : { cuenta: '¿Apagar el QR y la cuenta?', enlace: '¿Apagar el enlace?', whatsapp: '¿Apagar el WhatsApp?' }[tipo];
  const [faltaNumero, marcarNumero] = useState('');
  return <Dialogo abierto amplio={deCuenta} cerrar={cerrar} bloqueado={quieto} titulo={titulo}
    descripcion={activo ? tipo === 'whatsapp' ? 'Compruébalo dos veces: a este número escriben los graduandos.' : 'Revísalo dos veces: a esto le pagan los graduandos.' : 'Los graduandos dejan de verlo. Los datos se guardan para volver a encenderlo.'}>
    <form noValidate className="grid gap-5" onSubmit={evento => {
      evento.preventDefault();
      if (tipo === 'whatsapp' && activo && !celularCompleto(numero)) { marcarNumero(FALTA_CELULAR); return; }
      void envio.enviarSinClave(() => enviar(RUTA, {
        tipo, activo, anterior_id: anterior?.id ?? null, current_password: clave,
        ...(deCuenta ? { banco, tipo_cuenta: clase, numero, titular, qr: queHacer, ...(queHacer === 'nuevo' && imagen ? { imagen: imagen.base64 } : {}) } : !activo ? {} : tipo === 'whatsapp' ? { numero } : { enlace: enlace.trim() }),
      }, guardado, campos, imagen ? 90000 : undefined), () => {
        avisar.exito(activo ? 'Medio de pago guardado' : 'Medio de pago apagado', activo ? 'Los graduandos ya lo ven. Avisamos a los demás administradores.' : 'Los graduandos ya no lo ven. Avisamos a los demás administradores.');
        refrescar();
        cerrar();
      });
    }}>
      {deCuenta && <fieldset disabled={quieto} className="grid min-w-0 gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo etiqueta="Banco" indicacion="Escribe el nombre del banco" value={banco} maxLength={80} error={envio.errores.banco} onChange={escribe(cambiarBanco, 'banco')} />
          <Campo etiqueta="Número de la cuenta" indicacion="Escribe el número" inputMode="numeric" value={numero} maxLength={30} error={envio.errores.numero} onChange={escribe(cambiarNumero, 'numero')} />
        </div>
        <Opciones etiqueta="Tipo de cuenta" valor={clase} error={envio.errores.tipo_cuenta} opciones={[{ valor: 'ahorros', etiqueta: 'Ahorros' }, { valor: 'corriente', etiqueta: 'Corriente' }]} alElegir={valor => { cambiarClase(valor); envio.quitarError('tipo_cuenta'); }} />
        <Campo etiqueta="A nombre de quién está" indicacion="Escribe el titular como sale en el banco" value={titular} maxLength={150} error={envio.errores.titular} onChange={escribe(cambiarTitular, 'titular')} />
        {anterior?.con_qr && <Opciones etiqueta="El QR" valor={qr} opciones={[{ valor: 'conservar', etiqueta: 'Dejar el que está' }, { valor: 'nuevo', etiqueta: 'Subir otro' }, { valor: 'quitar', etiqueta: 'Quitarlo' }]} alElegir={valor => { cambiarQr(valor); envio.quitarError('imagen'); }}
          error={qr === 'nuevo' ? undefined : envio.errores.imagen} />}
        {qr === 'nuevo' && <CampoImagen etiqueta={anterior?.con_qr ? 'Subir el QR nuevo' : 'Subir el QR (opcional)'} detalle="La imagen que da el banco. JPG o PNG, hasta 5 MB" elegida={imagen} disabled={quieto} error={envio.errores.imagen} alCambiar={nueva => { cambiarImagen(nueva); envio.quitarError('imagen'); }} />}
      </fieldset>}
      {tipo === 'whatsapp' && activo && <CampoCelular etiqueta="Número de WhatsApp" value={numero} disabled={quieto} error={faltaNumero || envio.errores.numero} alCambiar={valor => { cambiarNumero(valor); marcarNumero(''); envio.quitarError('numero'); }} />}
      {tipo === 'enlace' && activo && <Campo etiqueta="Enlace" type="url" indicacion="Escribe o pega el enlace" value={enlace} maxLength={500} disabled={quieto} error={envio.errores.enlace} ayuda="Debe empezar por https://" onChange={escribe(cambiarEnlace, 'enlace')} />}
      <div className="grid gap-2"><label htmlFor="clave-medios" className="text-base font-semibold">Tu contraseña</label>
        <CampoContrasena id="clave-medios" etiqueta="tu contraseña" autoComplete="current-password" maxLength={1024} disabled={quieto} value={clave} aria-invalid={Boolean(envio.errores.current_password)}
          aria-describedby={envio.errores.current_password ? 'falta-clave-medios' : undefined} onChange={escribe(cambiarClave, 'current_password')} />
        {envio.errores.current_password && <p id="falta-clave-medios" role="alert" className="text-sm font-medium text-error">{envio.errores.current_password}</p>}
      </div>
      <AccionesEnvio envio={envio} accion={activo ? 'Guardar' : 'Apagar'} peligro={!activo} cancelar={cerrar} />
    </form>
  </Dialogo>;
}
