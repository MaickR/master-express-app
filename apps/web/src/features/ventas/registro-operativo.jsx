import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, UserRoundPlus } from 'lucide-react';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { Button } from '@/shared/ui/button';
import { Aviso } from '@/shared/components/aviso';
import { CampoCelular } from '@/shared/components/campo-numerico';
import { FALTA_CELULAR } from '@/shared/utils/numeros-escritos';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { escribirDocumento, tiposDocumentoIdentidad } from '@/shared/utils/documento-identidad';
import { enviarAltaOperativa, prepararAltaLocal, recuperarAltaLocal } from './altas-operativas-locales';
import { useCopiaDisponible } from './copia-vendedor';
import { ErrorOperacion } from './sincronizar-borradores';

const estilo = 'campo-base';

const vacio = ceremonia => ({
  nombres: '', apellidos: '', tipo_documento: '', numero_documento: '', correo: '', telefono: '', ceremonia_id: ceremonia ? String(ceremonia) : '',
});

export function RegistroOperativo({ actorId, ceremonias, ceremoniaId, enLinea, alRegistrar, alta, paquetes = [], variante = 'default', etiqueta = 'Registrar graduando' }) {
  const [abierto, abrir] = useState(Boolean(alta));
  const [formulario, editar] = useState(() => vacio(alta?.contenido.ceremonia_id ?? ceremoniaId));
  const [mensaje, avisar] = useState('');
  const [invalidos, marcar] = useState({});
  // Lo que hay que preguntar antes de crear a alguien: si ya está en la lista o si la ceremonia ya pasó.
  const [pregunta, preguntar] = useState(null);
  const respuestas = useRef({});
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
    preguntar(null);
    respuestas.current = {};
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
      avisar('Quedó anotado. Cuando tengas internet, complétalo en Sin enviar.');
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
    marcar(({ [campo.name]: _corregido, ...resto }) => resto);
    respuestas.current = {};
  }

  function responder(clave) {
    respuestas.current = { ...respuestas.current, [clave]: true };
    preguntar(null);
    void enviar();
  }

  async function enviar(evento) {
    evento?.preventDefault();
    if (bloqueo.current) return;
    avisar('');
    marcar({});
    if (!navigator.onLine) {
      avisar('Para registrar a alguien necesitas internet. No se guardó nada.');
      return;
    }
    if (evento && !evento.currentTarget.checkValidity()) {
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
      ...(formulario.telefono ? { telefono: formulario.telefono } : {}),
      ...respuestas.current,
    };
    try {
      const resultado = await enviarAltaOperativa(actorId, cuerpo, alta);
      if (resultado.comercializable !== true) {
        revisar({ id: altaId, resultado });
        return;
      }
      terminar(resultado);
    } catch (error) {
      if (error instanceof ErrorSesion && ['persona_parecida', 'ceremonia_pasada'].includes(error.codigo)) {
        preguntar({ codigo: error.codigo, mensaje: error.aviso, personas: error.datos.personas ?? [] });
      } else if (error instanceof ErrorSesion) {
        marcar(error.mensajes);
        avisar(error.estado === 0
          ? 'No sabemos si quedó registrado. Cuando vuelva internet, toca otra vez el botón: no se repite.'
          : error.aviso || (error.estado === 409
            ? 'No se pudo registrar. Vuelve a intentar.'
            : error.estado === 422 ? 'Revisa lo marcado en rojo. Todavía no se registró.'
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

  const campo = (nombre, titulo, control, ayuda) => <label className="grid min-w-0 content-start gap-1.5 text-sm font-medium">{titulo}{control}
    {invalidos[nombre] ? <span role="alert" className="font-normal text-error">{invalidos[nombre]}</span> : ayuda && <span className="font-normal text-muted-foreground">{ayuda}</span>}
  </label>;
  const sinDocumento = !formulario.tipo_documento;

  return <>
    <Button type="button" variant={variante} className="min-h-11" onClick={() => { avisar(''); preguntar(null); abrir(true); editar(actual => ({ ...actual, ceremonia_id: actual.ceremonia_id || (ceremoniaId ? String(ceremoniaId) : '') })); }}>
      <UserRoundPlus aria-hidden="true" />{alta ? 'Completar registro' : etiqueta}
    </Button>
    {abierto && <Dialog open onOpenChange={siguiente => { if (!siguiente && !ocupado) abrir(false); }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Registrar graduando</DialogTitle>
          <DialogDescription>
            {disponible ? 'Para quien no está en la lista. Apenas lo registres puedes venderle.' : 'Sin internet solo puedes anotar la ceremonia. Escribe sus datos cuando vuelva la conexión.'}
          </DialogDescription>
        </DialogHeader>
        {!disponible ? alta ? <p role="status">Conéctate a internet para terminar el registro.</p>
          : autorizadas.length > 0 ? <form className="grid gap-3" onSubmit={preparar}>
            <label className="grid gap-1.5 text-sm font-medium">Ceremonia
              <select name="ceremonia_id" value={formulario.ceremonia_id} onChange={cambiar} required className={estilo}>
                <option value="" className="texto-indicacion">Elige la ceremonia</option>
                {autorizadas.map(c => <option key={c.id} value={c.id}>{c.nombre} · {c.institucion}</option>)}
              </select>
            </label>
            <Button type="submit" className="min-h-11" disabled={ocupado || !seleccionada}>Anotar para después</Button>
          </form> : <p role="status">Conéctate a internet para ver tus ceremonias.</p>
          : alta && revision?.id !== altaId ? <p role="status">Buscando este registro…</p>
          : alta && revision?.error ? <p role="alert">{[404, 409].includes(revision.error.estado)
            ? 'Esa ceremonia ya no está disponible para ti.' : 'No pudimos comprobar el registro. Ciérralo y vuelve a abrirlo.'}</p>
          : revision?.resultado ? <div className="space-y-3">
            <p role="status">{revision.resultado.mensaje}</p>
            <Button className="min-h-11 w-full" onClick={() => terminar(revision.resultado)}>
              {revision.resultado.comercializable ? <><ShoppingBag aria-hidden="true" />Venderle</> : 'Cerrar'}
            </Button>
          </div>
          : pregunta?.codigo === 'persona_parecida' ? <div className="aparece space-y-4">
            <div><h3 className="font-heading text-lg font-semibold">¿Es esta persona?</h3>
              <p className="text-sm text-muted-foreground">En la ceremonia ya hay alguien con un nombre parecido a «{formulario.nombres} {formulario.apellidos}».</p></div>
            <ul className="grid gap-2">{pregunta.personas.map(persona => <li key={persona.registro_id}>
              <button type="button" className="opcion-tarjeta" disabled={ocupado}
                onClick={() => terminar({ resultado: 'existente', registro_id: persona.registro_id, comercializable: true, mensaje: 'Ya estaba en la lista.' })}>
                <span className="font-semibold [overflow-wrap:anywhere]">{persona.nombre}</span>
                <span className="text-sm text-muted-foreground">{[persona.programa, persona.documento_final ? 'Documento terminado en ' + persona.documento_final : 'Sin documento'].filter(Boolean).join(' · ')}</span>
                <span className="mt-1 text-sm font-semibold text-[hsl(var(--interactivo))]">Sí, es esta persona</span>
              </button></li>)}</ul>
            <div className="acciones">
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => preguntar(null)}>Corregir el nombre</Button>
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => responder('es_otra_persona')}>No, es otra persona</Button>
            </div>
          </div>
          : pregunta?.codigo === 'ceremonia_pasada' ? <div className="aparece space-y-4">
            <Aviso tono="aviso">Esta ceremonia ya pasó. <span className="font-normal">{seleccionada && `${seleccionada.nombre} fue el ${fechaColombiana(seleccionada.fecha)}.`} ¿Es la correcta?</span></Aviso>
            <div className="acciones">
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => preguntar(null)}>Elegir otra</Button>
              <Button type="button" className="min-h-11" disabled={ocupado} onClick={() => responder('ya_paso')}>Sí, es la correcta</Button>
            </div>
          </div>
          : !alta && autorizadas.length === 0 ? <p>Todavía no tienes una ceremonia en la que puedas registrar personas. Pide a Administración que te asigne la ceremonia completa.</p>
          : <form className="grid gap-3 sm:grid-cols-2" onSubmit={enviar} noValidate={false}>
            {!alta && <div className="sm:col-span-2">{campo('ceremonia_id', 'Ceremonia', <select name="ceremonia_id" value={formulario.ceremonia_id} onChange={cambiar} required className={estilo} aria-invalid={Boolean(invalidos.ceremonia_id)}>
              <option value="" className="texto-indicacion">Elige la ceremonia</option>
              {autorizadas.map(ceremonia => <option key={ceremonia.id} value={ceremonia.id}>
                {[ceremonia.nombre, ceremonia.institucion, fechaColombiana(ceremonia.fecha)].filter(Boolean).join(' · ')}
              </option>)}
            </select>)}</div>}
            {alta && seleccionada && <p className="text-sm text-muted-foreground sm:col-span-2">{seleccionada.institucion} · {seleccionada.nombre}</p>}
            {campo('nombres', 'Nombres', <Input name="nombres" placeholder="Escribe los nombres" value={formulario.nombres} onChange={cambiar} required maxLength={150} autoComplete="off" aria-invalid={Boolean(invalidos.nombres)} />)}
            {campo('apellidos', 'Apellidos', <Input name="apellidos" placeholder="Escribe los apellidos" value={formulario.apellidos} onChange={cambiar} required maxLength={150} autoComplete="off" aria-invalid={Boolean(invalidos.apellidos)} />)}
            {campo('tipo_documento', 'Tipo de documento', <select name="tipo_documento" value={formulario.tipo_documento} onChange={cambiar} className={estilo} aria-invalid={Boolean(invalidos.tipo_documento)}>
              <option value="">No lo tiene a mano</option>
              {tiposDocumentoIdentidad.map(tipo => <option key={tipo.codigo} value={tipo.codigo}>{tipo.nombre}</option>)}
            </select>)}
            {!sinDocumento && campo('numero_documento', 'Número de documento', <Input name="numero_documento" placeholder="Escribe el número" value={formulario.numero_documento} onChange={cambiar} inputMode={formulario.tipo_documento === 'PA' ? 'text' : 'numeric'} maxLength={30}
              pattern={formulario.tipo_documento === 'PA' ? '[A-Z0-9]{1,30}' : '[0-9]{1,30}'} required aria-invalid={Boolean(invalidos.numero_documento)} />)}
            {campo('telefono', sinDocumento ? 'Celular' : 'Celular (si lo tiene)', <CampoCelular name="telefono" value={formulario.telefono} onChange={cambiar} required={sinDocumento} pattern="[0-9]{10}" title={FALTA_CELULAR} aria-invalid={Boolean(invalidos.telefono)} />,
              sinDocumento ? 'Sin documento lo necesitamos para encontrar a la persona.' : undefined)}
            {campo('correo', 'Correo (si lo tiene)', <Input name="correo" placeholder="Escribe el correo" type="email" value={formulario.correo} onChange={cambiar} maxLength={254} autoComplete="off" aria-invalid={Boolean(invalidos.correo)} />)}
            <div className="acciones sm:col-span-2">
              <Button type="button" variant="outline" className="min-h-11" disabled={ocupado} onClick={() => abrir(false)}>Cancelar</Button>
              <Button type="submit" className="min-h-11" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar'}</Button>
            </div>
          </form>}
        {mensaje && <p role="status" className="text-sm">{mensaje}</p>}
      </DialogContent>
    </Dialog>}
  </>;
}
