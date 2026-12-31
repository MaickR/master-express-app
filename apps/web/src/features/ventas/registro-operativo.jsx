import { useEffect, useRef, useState } from 'react';
import { UserRoundPlus } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { escribirDocumento, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { enviarAltaOperativa, prepararAltaLocal, recuperarAltaLocal } from './altas-operativas-locales';
import { useCopiaDisponible } from './copia-vendedor';
import { ErrorOperacion } from './sincronizar-borradores';

const estilo = 'campo-base';

const vacio = ceremonia => ({
  nombres: '', apellidos: '', tipo_documento: '', numero_documento: '', correo: '', ceremonia_id: ceremonia ? String(ceremonia) : '',
});

export function RegistroOperativo({ actorId, ceremonias, ceremoniaId, enLinea, alRegistrar, alta, paquetes = [] }) {
  const [abierto, abrir] = useState(Boolean(alta));
  const [formulario, editar] = useState(() => vacio(alta?.contenido.ceremonia_id ?? ceremoniaId));
  const [mensaje, avisar] = useState('');
  const [invalidos, marcar] = useState([]);
  const [ocupado, ocupar] = useState(false);
  const [revision, revisar] = useState(null);
  const altaActual = useRef(alta);
  altaActual.current = alta;
  const altaId = alta?.operationId;
  const operacion = useRef(crypto.randomUUID());
  const bloqueo = useRef(false);
  const copia = useCopiaDisponible();
  const disponible = enLinea && navigator.onLine;
  const autorizadas = (disponible ? ceremonias ?? [] : copia?.datos?.ceremonias ?? [])
    .filter(ceremonia => ceremonia.autorizacion === 'ceremonia');
  const seleccionada = autorizadas.find(ceremonia => String(ceremonia.id) === formulario.ceremonia_id);
  const actualizarCola = () => window.dispatchEvent(new CustomEvent('borrador-comercial'));

  useEffect(() => {
    if (!altaId || !abierto || !disponible) return;
    const control = new AbortController();
    recuperarAltaLocal(actorId, altaActual.current, control.signal).then(resultado => {
      if (!control.signal.aborted) revisar({ id: altaId, resultado });
    }).catch(error => {
      if (!control.signal.aborted) revisar({ id: altaId, error });
    });
    return () => control.abort();
  }, [actorId, abierto, altaId, disponible]);

  function terminar(resultado) {
    operacion.current = crypto.randomUUID();
    editar(vacio(ceremoniaId));
    revisar(null);
    abrir(false);
    if (alta) actualizarCola();
    alRegistrar(resultado);
  }

  async function preparar(evento) {
    evento.preventDefault();
    if (bloqueo.current || !seleccionada) return;
    bloqueo.current = true;
    ocupar(true);
    try {
      await prepararAltaLocal(actorId, copia?.datos, formulario.ceremonia_id, paquetes);
      avisar('Preparación guardada. Continúa desde Operaciones pendientes al recuperar la conexión.');
      actualizarCola();
    } catch (error) {
      avisar(error instanceof ErrorOperacion ? error.message : 'No pudimos guardar la preparación en este dispositivo.');
    } finally {
      bloqueo.current = false;
      ocupar(false);
    }
  }

  function cambiar(evento) {
    const campo = evento.target;
    editar(actual => ({ ...actual, [campo.name]: campo.name === 'numero_documento' ? escribirDocumento(actual.tipo_documento, campo.value) : campo.value }));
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
      operation_id: alta?.operationId ?? operacion.current,
      ceremonia_id: Number(alta?.contenido.ceremonia_id ?? formulario.ceremonia_id),
      nombres: formulario.nombres,
      apellidos: formulario.apellidos,
      ...(formulario.tipo_documento && formulario.numero_documento ? {
        tipo_documento: formulario.tipo_documento,
        numero_documento: formulario.numero_documento,
      } : {}),
      ...(formulario.correo.trim() ? { correo: formulario.correo.trim() } : {}),
    };
    try {
      const resultado = await enviarAltaOperativa(actorId, cuerpo, alta);
      if (resultado.comercializable !== true) {
        revisar({ id: altaId, resultado });
        return;
      }
      terminar(resultado);
    } catch (error) {
      if (error instanceof ErrorSesion) {
        marcar(error.campos);
        avisar(error.estado === 0
          ? 'No se confirmó el resultado. Recupera la misma solicitud cuando vuelva la conexión.'
          : error.aviso || (error.estado === 409
            ? 'La operación no se confirmó. Conserva estos datos y vuelve a intentar con la misma solicitud.'
            : error.estado === 422 ? 'Revisa los datos. No se creó la inscripción.'
            : error.estado === 404 ? 'Ya no tienes asignada esta ceremonia.'
            : 'No se pudo registrar al graduando.'));
      } else {
        avisar(error instanceof ErrorOperacion ? error.message : 'No se pudo comprobar el registro del graduando.');
      }
    } finally {
      bloqueo.current = false;
      ocupar(false);
      if (alta) actualizarCola();
    }
  }

  return <>
    <Button type="button" className="min-h-11" onClick={() => { avisar(''); abrir(true); editar(actual => ({ ...actual, ceremonia_id: actual.ceremonia_id || (ceremoniaId ? String(ceremoniaId) : '') })); }}>
      <UserRoundPlus aria-hidden="true" />{alta ? 'Continuar preparación' : disponible ? 'Registrar graduando' : 'Preparar registro'}
    </Button>
    {abierto && <Dialog open onOpenChange={siguiente => { if (!siguiente && !ocupado) abrir(false); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{disponible ? 'Registrar graduando' : 'Preparar registro de graduando'}</DialogTitle>
          <DialogDescription>
            {disponible ? 'La inscripción queda pendiente de revisión administrativa.' : 'Guarda la ceremonia y completa la identificación cuando tengas conexión.'}
          </DialogDescription>
        </DialogHeader>
        {!disponible ? alta ? <p role="status">Conéctate para comprobar la ceremonia y continuar.</p>
          : autorizadas.length > 0 ? <form className="grid gap-3" onSubmit={preparar}>
            <label className="grid gap-1 text-sm font-medium">Ceremonia
              <select name="ceremonia_id" value={formulario.ceremonia_id} onChange={cambiar} required className={estilo}>
                <option value="" className="texto-indicacion">Selecciona una ceremonia</option>
                {autorizadas.map(c => <option key={c.id} value={c.id}>{c.nombre} · {c.institucion}</option>)}
              </select>
            </label>
            <Button type="submit" className="min-h-11" disabled={ocupado || !seleccionada}>Guardar preparación</Button>
          </form> : <p role="status">Conéctate para actualizar las ceremonias autorizadas.</p>
          : alta && revision?.id !== altaId ? <p role="status">Comprobando la ceremonia y el resultado de la solicitud…</p>
          : alta && revision?.error ? <p role="alert">{[404, 409].includes(revision.error.estado)
            ? 'La ceremonia ya no está disponible para este registro.' : 'No pudimos verificar el resultado. Vuelve a abrir la preparación.'}</p>
          : revision?.resultado ? <div className="space-y-3">
            <p role="status">{revision.resultado.mensaje}</p>
            <Button className="min-h-11" onClick={() => terminar(revision.resultado)}>
              {revision.resultado.comercializable ? 'Continuar venta' : 'Cerrar'}
            </Button>
          </div>
          : !alta && autorizadas.length === 0 ? <p>El registro de un graduando nuevo requiere autorización de la ceremonia. Las asignaciones individuales se atienden desde el listado.</p>
          : <form className="grid gap-3" onSubmit={enviar} noValidate={false}>
            <label className="grid gap-1 text-sm font-medium">Nombres
              <Input name="nombres" placeholder="Escribe los nombres" value={formulario.nombres} onChange={cambiar} required maxLength={150} autoComplete="given-name" aria-invalid={invalidos.includes('nombres')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Apellidos
              <Input name="apellidos" placeholder="Escribe los apellidos" value={formulario.apellidos} onChange={cambiar} required maxLength={150} autoComplete="family-name" aria-invalid={invalidos.includes('apellidos')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Tipo de documento
              <select name="tipo_documento" value={formulario.tipo_documento} onChange={cambiar} className={estilo} aria-invalid={invalidos.includes('tipo_documento')}>
                <option value="">Sin documento</option>
                {tiposDocumentoIdentidad.map(tipo => <option key={tipo.codigo} value={tipo.codigo}>{tipo.nombre}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">Número de identificación
              <Input name="numero_documento" placeholder="Escribe el número" value={formulario.numero_documento} onChange={cambiar} inputMode={formulario.tipo_documento === 'PA' ? 'text' : 'numeric'} maxLength={30}
                pattern={formulario.tipo_documento === 'PA' ? '[A-Z0-9]{1,30}' : '[0-9]{1,30}'} required={Boolean(formulario.tipo_documento)} aria-invalid={invalidos.includes('numero_documento')} className="min-h-11" />
            </label>
            <label className="grid gap-1 text-sm font-medium">Correo de contacto
              <Input name="correo" placeholder="Escribe el correo" type="email" value={formulario.correo} onChange={cambiar} maxLength={254} autoComplete="email" aria-invalid={invalidos.includes('correo')} className="min-h-11" />
            </label>
            {!alta && <label className="grid gap-1 text-sm font-medium">Ceremonia
              <select name="ceremonia_id" value={formulario.ceremonia_id} onChange={cambiar} required className={estilo} aria-invalid={invalidos.includes('ceremonia_id')}>
                <option value="" className="texto-indicacion">Selecciona una ceremonia</option>
                {autorizadas.map(ceremonia => <option key={ceremonia.id} value={ceremonia.id}>
                  {[ceremonia.nombre, ceremonia.institucion, fechaColombiana(ceremonia.fecha)].filter(Boolean).join(' · ')}
                </option>)}
              </select>
            </label>}
            {seleccionada && <p className="text-sm text-muted-foreground">{seleccionada.institucion} · {seleccionada.nombre}</p>}
            <div className="acciones">
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => abrir(false)}>Cancelar</Button>
              <Button type="submit" className="min-h-11" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar graduando'}</Button>
            </div>
          </form>}
        {mensaje && <p role="status">{mensaje}</p>}
      </DialogContent>
    </Dialog>}
  </>;
}
