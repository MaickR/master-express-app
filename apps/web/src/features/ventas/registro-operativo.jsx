import { useRef, useState } from 'react';
import { UserRoundPlus } from 'lucide-react';
import { ErrorSesion, solicitar } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const campos = ['nombres', 'apellidos', 'tipo_documento', 'numero_documento', 'correo', 'ceremonia_id'];
const estilo = 'min-h-11 w-full rounded-md border border-input bg-background px-2 text-sm';

const vacio = ceremonia => ({
  nombres: '', apellidos: '', tipo_documento: '', numero_documento: '', correo: '', ceremonia_id: ceremonia ? String(ceremonia) : '',
});

export function RegistroOperativo({ ceremonias, ceremoniaId, enLinea, alRegistrar }) {
  const [abierto, abrir] = useState(false);
  const [formulario, editar] = useState(() => vacio(ceremoniaId));
  const [mensaje, avisar] = useState('');
  const [invalidos, marcar] = useState([]);
  const [ocupado, ocupar] = useState(false);
  const operacion = useRef(crypto.randomUUID());
  const bloqueo = useRef(false);
  const autorizadas = (ceremonias ?? []).filter(ceremonia => ceremonia.autorizacion === 'ceremonia');
  const seleccionada = autorizadas.find(ceremonia => String(ceremonia.id) === formulario.ceremonia_id);

  function cambiar(evento) {
    const campo = evento.target;
    editar(actual => ({ ...actual, [campo.name]: campo.value }));
    marcar(actual => actual.filter(nombre => nombre !== campo.name));
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (bloqueo.current) return;
    avisar('');
    marcar([]);
    if (!navigator.onLine) {
      avisar('El registro requiere conexión con el servicio. No quedó guardado en este dispositivo.');
      return;
    }
    if (!evento.currentTarget.checkValidity()) {
      evento.currentTarget.reportValidity();
      return;
    }
    bloqueo.current = true;
    ocupar(true);
    const cuerpo = {
      operation_id: operacion.current,
      ceremonia_id: Number(formulario.ceremonia_id),
      nombres: formulario.nombres,
      apellidos: formulario.apellidos,
      ...(formulario.tipo_documento && formulario.numero_documento ? {
        tipo_documento: formulario.tipo_documento,
        numero_documento: formulario.numero_documento,
      } : {}),
      ...(formulario.correo.trim() ? { correo: formulario.correo.trim() } : {}),
    };
    try {
      const signal = AbortSignal.timeout(16000);
      await solicitar('/sanctum/csrf-cookie', signal);
      const respuesta = await solicitar('/api/comercial/inscripciones/alta-operativa', signal, cuerpo, campos);
      const resultado = await respuesta.json();
      if (resultado.resultado === 'revision') {
        avisar(resultado.mensaje);
        return;
      }
      operacion.current = crypto.randomUUID();
      editar(vacio(ceremoniaId));
      abrir(false);
      alRegistrar(resultado);
    } catch (error) {
      if (error instanceof ErrorSesion) {
        marcar(error.campos);
        avisar(error.estado === 0
          ? 'El registro requiere conexión con el servicio. No quedó guardado en este dispositivo.'
          : error.aviso || (error.estado === 409
            ? 'La operación no se confirmó. Conserva estos datos y vuelve a intentar con la misma solicitud.'
            : error.estado === 422 ? 'Revisa los datos. No se creó la inscripción.'
            : error.estado === 404 ? 'La ceremonia ya no está en tu ámbito.'
            : 'No se pudo registrar al graduando.'));
      } else {
        avisar('No se pudo registrar al graduando.');
      }
    } finally {
      bloqueo.current = false;
      ocupar(false);
    }
  }

  return <>
    <Button type="button" className="min-h-11" onClick={() => { avisar(''); abrir(true); editar(actual => ({ ...actual, ceremonia_id: actual.ceremonia_id || (ceremoniaId ? String(ceremoniaId) : '') })); }}>
      <UserRoundPlus aria-hidden="true" />Registrar graduando
    </Button>
    {abierto && <Dialog open onOpenChange={siguiente => { if (!siguiente && !ocupado) abrir(false); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar graduando</DialogTitle>
          <DialogDescription>
            {enLinea ? 'La inscripción queda pendiente de revisión y no registra una venta.' : 'Esta acción solo se confirma con el servicio.'}
          </DialogDescription>
        </DialogHeader>
        {!enLinea || !navigator.onLine ? <p role="status">El registro requiere conexión. No queda guardado en este dispositivo.</p>
          : autorizadas.length === 0 ? <p>El registro de un graduando nuevo requiere autorización de la ceremonia. Las asignaciones individuales se atienden desde el listado.</p>
          : <form className="grid gap-3" onSubmit={enviar} noValidate={false}>
            <label className="grid gap-1 text-sm font-medium">Nombres
              <Input name="nombres" value={formulario.nombres} onChange={cambiar} required maxLength={150} autoComplete="given-name" aria-invalid={invalidos.includes('nombres')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Apellidos
              <Input name="apellidos" value={formulario.apellidos} onChange={cambiar} required maxLength={150} autoComplete="family-name" aria-invalid={invalidos.includes('apellidos')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Tipo de documento
              <select name="tipo_documento" value={formulario.tipo_documento} onChange={cambiar} className={estilo} aria-invalid={invalidos.includes('tipo_documento')}>
                <option value="">Sin documento</option>
                <option value="CC">Cédula de ciudadanía</option>
                <option value="TI">Tarjeta de identidad</option>
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">Número de identificación
              <Input name="numero_documento" value={formulario.numero_documento} onChange={cambiar} inputMode="numeric" maxLength={30}
                pattern="[0-9]{1,30}" required={Boolean(formulario.tipo_documento)} aria-invalid={invalidos.includes('numero_documento')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Correo de contacto
              <Input name="correo" type="email" value={formulario.correo} onChange={cambiar} maxLength={254} autoComplete="email" aria-invalid={invalidos.includes('correo')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Ceremonia
              <select name="ceremonia_id" value={formulario.ceremonia_id} onChange={cambiar} required className={estilo} aria-invalid={invalidos.includes('ceremonia_id')}>
                <option value="">Selecciona una ceremonia</option>
                {autorizadas.map(ceremonia => <option key={ceremonia.id} value={ceremonia.id}>
                  {[ceremonia.nombre, ceremonia.institucion, fechaColombiana(ceremonia.fecha)].filter(Boolean).join(' · ')}
                </option>)}
              </select>
            </label>
            {seleccionada && <p className="text-sm text-muted-foreground">{seleccionada.institucion} · {seleccionada.nombre}</p>}
            {mensaje && <p role="alert">{mensaje}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => abrir(false)}>Cancelar</Button>
              <Button type="submit" className="min-h-11" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar graduando'}</Button>
            </div>
          </form>}
        {(enLinea && autorizadas.length > 0) ? null : mensaje && <p role="alert">{mensaje}</p>}
      </DialogContent>
    </Dialog>}
  </>;
}
