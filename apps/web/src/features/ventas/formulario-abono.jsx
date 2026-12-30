import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { avisar as mostrar } from '@/shared/utils/avisar';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { CampoImporte } from '@/shared/components/campo-importe';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { rutaVendedor } from './consultas-vendedor';
import { ErrorOperacion, prepararOperacion } from './sincronizar-borradores';

const campos = [
  ['serie', 'Serie o talonera', 40], ['referencia_fisica', 'Número del recibo físico', 64],
  ['medio', 'Medio de pago', 50], ['importe_cop', 'Importe', 10],
];

const indicaciones = { serie: 'Escribe la serie', referencia_fisica: 'Escribe el número', medio: 'Escribe cómo pagó', importe_cop: 'Escribe el importe' };

/** El primer abono va de la mitad al total. Después solo se recibe el saldo completo. El servidor lo vuelve a comprobar. */
export const rangoAbono = (minimo, maximo) => minimo === maximo ? 'Solo se recibe el saldo completo: ' + formatoCOP(maximo) + '.'
  : 'El abono va de ' + formatoCOP(minimo) + ' a ' + formatoCOP(maximo) + '.';

export function validarAbono(datos, maximo, minimo) {
  const errores = {};
  for (const [nombre, , limite] of campos) {
    if (!datos[nombre]) errores[nombre] = 'Completa este campo.';
    else if (datos[nombre].length > limite) errores[nombre] = 'Usa hasta ' + limite + ' caracteres.';
  }
  if (!/^[1-9][0-9]{0,9}$/.test(datos.importe_cop) || BigInt(datos.importe_cop) > 4294967295n) {
    errores.importe_cop = 'Ingresa pesos enteros entre 1 y 4.294.967.295.';
  } else if (maximo != null && (BigInt(datos.importe_cop) > BigInt(maximo) || BigInt(datos.importe_cop) < BigInt(minimo ?? 1))) {
    errores.importe_cop = rangoAbono(minimo, maximo);
  }
  return errores;
}

export default function FormularioAbono({ actorId, ficha, dependeDe, borrador, entrada, disponible, cerrar, actualizar }) {
  const { comprobar } = useSesion();
  const [errores, indicar] = useState({});
  const [mensaje, avisar] = useState('');
  const [datos, revisar] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const bloqueo = useRef(false);
  const formulario = useRef(null);
  const maximo = ficha?.maximo_cop;
  const minimo = ficha?.minimo_cop;
  useEffect(() => {
    formulario.current.elements.serie.focus();
  }, []);
  useEffect(() => {
    if (datos && (!disponible || validarAbono(datos, maximo, minimo).importe_cop)) {
      revisar(null);
      avisar('Cambió la conexión o lo que se puede abonar. Revisa el abono.');
    }
  }, [datos, disponible, maximo, minimo]);

  function leerCampos() {
    return Object.fromEntries(Array.from(new FormData(formulario.current), ([k, v]) => [k, v.trim()]));
  }

  function editar(evento) {
    const { name, value } = evento.target;
    if (entrada) entrada.current[name] = value;
    if (errores[name]) indicar({ ...errores, [name]: validarAbono(leerCampos(), maximo, minimo)[name] });
  }

  function preparar(enviar) {
    const contenido = leerCampos();
    const problemas = validarAbono(contenido, maximo, minimo);
    indicar(problemas);
    avisar('');
    const primero = Object.keys(problemas)[0];
    if (primero) return formulario.current.elements[primero].focus();
    if (enviar) revisar(contenido);
    else void guardar(contenido, false);
  }

  async function guardar(contenido, enviar) {
    if (bloqueo.current || (enviar && (!disponible || !navigator.onLine))) return;
    bloqueo.current = true;
    ocupar(true);
    try {
      const fila = await prepararOperacion(actorId, {
        tipo: 'abono', contenido, ventaId: ficha?.id, dependeDe, operationId: borrador?.operationId,
      }, enviar);
      if (!formulario.current) return;
      if (fila.estado === 'borrador' || fila.resultado) {
        mostrar.exito(fila.resultado ? 'Abono registrado.' : 'Borrador guardado en este dispositivo.', fila.resultado ? 'Finanzas lo verifica y después cuenta como pagado.' : 'Envíalo desde Operaciones pendientes.',
          { duration: 4000 });
        cerrar(Boolean(fila.resultado));
      } else if ([401, 403, 419].includes(fila.codigo)) comprobar();
      else if (fila.codigo === 409) indicar({ referencia_fisica: 'La serie y el número ya están registrados o la operación cambió.' });
      else if (fila.codigo === 422) indicar({ importe_cop: 'No se aceptó ese valor. Mira arriba cuánto se puede abonar ahora.' });
      else avisar('Revisa el resultado en Operaciones pendientes antes de repetir el abono.');
    } catch (error) {
      avisar(error instanceof ErrorOperacion ? error.message : 'No se pudo verificar el almacenamiento de este dispositivo.');
    } finally {
      window.dispatchEvent(new Event('borrador-comercial'));
      if (enviar) actualizar();
      ocupar(false);
      bloqueo.current = false;
    }
  }

  const revisarEnLinea = Boolean(ficha && disponible);
  return <form ref={formulario} noValidate onChange={editar} onSubmit={evento => { evento.preventDefault(); preparar(revisarEnLinea); }}
    className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-heading text-lg font-semibold">{revisarEnLinea && !borrador ? 'Registrar abono' : 'Abono provisional'}</h3>
    {ficha && <p aria-live="polite">{!disponible && 'Último dato conocido. '}<strong>{rangoAbono(minimo, maximo)}</strong></p>}
    {!disponible && ficha && <p>Sin conexión. Puedes guardar un borrador. El valor se comprueba al enviar.</p>}
    <div className="grid gap-3 sm:grid-cols-2">{campos.map(([name, titulo, limite]) => {
      const props = { name, required: true, placeholder: indicaciones[name], maxLength: limite, defaultValue: entrada?.current[name] ?? borrador?.contenido[name] ?? (name === 'importe_cop' && maximo && minimo === maximo ? maximo : undefined), 'aria-invalid': !!errores[name],
        'aria-describedby': errores[name] ? 'error-' + name : undefined };
      return <label key={name} className="grid min-w-0 content-start gap-1.5 text-sm font-medium">{titulo}
        {name === 'importe_cop'
          ? <CampoImporte {...props} onPaste={evento => {
            if (evento.clipboardData.getData('text').length > limite) {
              evento.preventDefault();
              evento.currentTarget.value = '';
              if (entrada) entrada.current.importe_cop = '';
              indicar({ importe_cop: 'El importe supera los 10 dígitos.' });
            }
          }} cambiar={(valor, campo) => { campo.value = valor; }} />
          : <Input {...props} />}
        {errores[name] && <span role="alert" id={'error-' + name} className="text-error">{errores[name]}</span>}
      </label>;
    })}</div>
    {mensaje && <p role="alert">{mensaje} <Link className="underline" to={rutaVendedor('pendientes')}>Operaciones pendientes</Link></p>}
    <div className="acciones">
      <Button type="submit" disabled={ocupado || (revisarEnLinea && maximo === '0')}>
        {revisarEnLinea ? 'Revisar abono' : 'Guardar abono provisional'}</Button>
      {revisarEnLinea && <Button type="button" variant="outline" disabled={ocupado} onClick={() => preparar(false)}>Guardar borrador</Button>}
      <Button type="button" variant="ghost" disabled={ocupado} onClick={() => cerrar(false)}>Cancelar</Button>
    </div>
    {datos && disponible && <ConfirmacionAccion abierta cambiar={valor => { if (!valor) revisar(null); }}
      titulo="Confirmar abono" accion="Confirmar abono" confirmar={() => guardar(datos, true)}
      descripcion={<span className="block space-y-2 [overflow-wrap:anywhere]">
        <span className="block">{ficha.inscripcion?.nombre ?? 'Inscripción ' + ficha.registro_id} · {(ficha.lineas ?? []).map(linea => linea.nombre_paquete).join(', ') || ficha.nombre_paquete}</span>
        <span className="block">Serie {datos.serie} · Recibo {datos.referencia_fisica}</span>
        <strong className="block">{datos.medio} · {formatoCOP(datos.importe_cop)}</strong>
      </span>} />}
  </form>;
}
