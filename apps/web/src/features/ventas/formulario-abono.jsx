import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { avisar as mostrar } from '@/shared/utils/avisar';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { eliminarBorrador } from '@/shared/pwa/deposito-indexeddb';
import { CampoImporte } from '@/shared/components/campo-importe';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { CampoMedio } from './medio-de-pago';
import { rutaVendedor } from './consultas-vendedor';
import { conCola, ErrorOperacion, prepararOperacion } from './sincronizar-borradores';

const campos = [
  ['importe_cop', 'Cuánto paga', 10], ['medio', 'Cómo pagó', 50],
  ['serie', 'Serie del talonario', 40], ['referencia_fisica', 'Número del recibo', 64],
];

const indicaciones = { serie: 'Escribe la serie', referencia_fisica: 'Escribe el número', importe_cop: 'Escribe el valor' };

/** El primer abono va de la mitad al total. Después solo se recibe el saldo completo. El servidor lo vuelve a comprobar. */
export const rangoAbono = (minimo, maximo) => minimo === maximo ? 'Falta por pagar ' + formatoCOP(maximo) + '. Se recibe completo.'
  : 'Puede pagar de ' + formatoCOP(minimo) + ' a ' + formatoCOP(maximo) + '.';

export function validarAbono(datos, maximo, minimo) {
  const errores = {};
  for (const [nombre, , limite] of campos) {
    if (!datos[nombre]) errores[nombre] = 'Completa este campo.';
    else if (datos[nombre].length > limite) errores[nombre] = 'Usa hasta ' + limite + ' caracteres.';
  }
  if (!/^[1-9][0-9]{0,9}$/.test(datos.importe_cop) || BigInt(datos.importe_cop) > 4294967295n) {
    errores.importe_cop = 'Escribe el valor en pesos, sin decimales.';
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
  // Un pago rechazado no llegó a registrarse: al corregirlo se manda uno nuevo y el rechazado se borra del equipo.
  const rechazado = useRef(borrador?.estado === 'conflicto' ? borrador.operationId : null);
  const formulario = useRef(null);
  const maximo = ficha?.maximo_cop;
  const minimo = ficha?.minimo_cop;
  useEffect(() => {
    formulario.current.elements.importe_cop.focus();
  }, []);
  useEffect(() => {
    if (datos && (!disponible || validarAbono(datos, maximo, minimo).importe_cop)) {
      revisar(null);
      avisar('Cambió la conexión o lo que falta por pagar. Revisa el pago.');
    }
  }, [datos, disponible, maximo, minimo]);

  function leerCampos() {
    // Un pago que es parte de un recibo compartido lo sigue siendo al corregirlo.
    const { parte, partes } = borrador?.contenido ?? {};
    return { ...Object.fromEntries(Array.from(new FormData(formulario.current), ([k, v]) => [k, v.trim()])), ...(partes ? { parte, partes } : {}) };
  }

  function editar(evento) {
    const { name, value } = evento.target;
    if (entrada && name) entrada.current[name] = value;
    if (errores[name]) indicar({ ...errores, [name]: validarAbono(leerCampos(), maximo, minimo)[name] });
  }

  function preparar(enviar, alConectar = false) {
    const contenido = leerCampos();
    const problemas = validarAbono(contenido, maximo, minimo);
    indicar(problemas);
    avisar('');
    const primero = Object.keys(problemas)[0];
    if (primero) return formulario.current.elements[primero]?.focus();
    if (enviar) revisar(contenido);
    else void guardar(contenido, alConectar ? 'al-conectar' : false);
  }

  async function guardar(contenido, enviar) {
    if (bloqueo.current || (enviar === true && (!disponible || !navigator.onLine))) return;
    bloqueo.current = true;
    ocupar(true);
    try {
      const fila = await prepararOperacion(actorId, {
        tipo: 'abono', contenido, ventaId: ficha?.id, dependeDe, operationId: rechazado.current ? undefined : borrador?.operationId,
      }, enviar);
      const anterior = rechazado.current;
      rechazado.current = fila.estado === 'conflicto' ? fila.operationId : null;
      if (anterior && anterior !== fila.operationId) await conCola(actorId, () => eliminarBorrador(actorId, anterior));
      if (!formulario.current) return;
      if (['borrador', 'pendiente'].includes(fila.estado) || fila.resultado) {
        mostrar.exito(fila.resultado ? 'Pago registrado' : 'Pago guardado en este equipo', fila.resultado ? 'Finanzas lo confirma. Ya puedes enviarle el recibo.' : fila.estado === 'pendiente' ? 'Se envía solo cuando vuelva internet.' : 'Termínalo en Sin enviar.',
          { duration: 4000 });
        cerrar(Boolean(fila.resultado));
      } else if ([401, 403, 419].includes(fila.codigo)) comprobar();
      else if (fila.codigo === 409) indicar({ referencia_fisica: 'Ese número de recibo ya está usado. Revísalo.' });
      else if (fila.codigo === 422) indicar({ importe_cop: 'No se aceptó ese valor. Mira arriba cuánto se puede abonar ahora.' });
      else avisar('No sabemos si quedó registrado. Míralo antes de repetir el pago.');
    } catch (error) {
      avisar(error instanceof ErrorOperacion ? error.message : 'No pudimos guardar en este equipo.');
    } finally {
      window.dispatchEvent(new Event('borrador-comercial'));
      if (enviar === true) actualizar();
      ocupar(false);
      bloqueo.current = false;
    }
  }

  const revisarEnLinea = Boolean(ficha && disponible);
  return <form ref={formulario} noValidate onChange={editar} onSubmit={evento => { evento.preventDefault(); preparar(revisarEnLinea, ficha && !disponible); }}
    className="space-y-3 rounded-xl border bg-card p-4">
    <h3 className="font-heading text-lg font-semibold">{borrador ? borrador.estado === 'conflicto' ? 'Corregir pago' : 'Terminar pago' : 'Registrar pago'}</h3>
    {ficha && <p aria-live="polite"><strong>{rangoAbono(minimo, maximo)}</strong></p>}
    {!disponible && ficha && <p>No hay internet. Guárdalo y se envía solo cuando vuelva.</p>}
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
          : name === 'medio' ? <CampoMedio defaultValue={props.defaultValue} aria-invalid={props['aria-invalid']} aria-describedby={props['aria-describedby']} /> : <Input {...props} />}
        {errores[name] && <span role="alert" id={'error-' + name} className="text-error">{errores[name]}</span>}
      </label>;
    })}</div>
    {mensaje && <p role="alert">{mensaje} <Link className="underline" to={rutaVendedor('pendientes')}>Ir a Sin enviar</Link></p>}
    <div className="acciones">
      <Button type="submit" disabled={ocupado || (revisarEnLinea && maximo === '0')}>
        {revisarEnLinea ? 'Revisar pago' : 'Guardar pago'}</Button>
      {revisarEnLinea && <Button type="button" variant="outline" disabled={ocupado} onClick={() => preparar(false)}>Guardar sin terminar</Button>}
      <Button type="button" variant="ghost" disabled={ocupado} onClick={() => cerrar(false)}>Cancelar</Button>
    </div>
    {datos && disponible && <ConfirmacionAccion abierta cambiar={valor => { if (!valor) revisar(null); }}
      titulo="¿Registrar este pago?" accion="Registrar pago" confirmar={() => guardar(datos, true)}
      descripcion={<span className="block space-y-2 [overflow-wrap:anywhere]">
        <span className="block">{ficha.inscripcion?.nombre ?? ficha.nombre ?? 'Graduando sin nombre'} · {(ficha.lineas ?? []).map(linea => linea.nombre_paquete).join(', ') || ficha.nombre_paquete}</span>
        <span className="block">Recibo {datos.serie} {datos.referencia_fisica}</span>
        <strong className="block">{datos.medio} · {formatoCOP(datos.importe_cop)}</strong>
      </span>} />}
  </form>;
}
