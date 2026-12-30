import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Trash2 } from 'lucide-react';
import { eliminarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';
import { Button } from '@/shared/ui/button';
import { AccionIcono, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Paginador } from '@/shared/components/paginador';
import { useEstadoConexion } from '@/shared/components/indicador-conexion';
import FormularioAbono from './formulario-abono';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { rutaVendedor } from './consultas-vendedor';
import { conCola, ErrorOperacion, lineasDe, porResolver, resultadoIncierto, sincronizarBorradores } from './sincronizar-borradores';
import { useCopiaDisponible } from './copia-vendedor';

const estados = { borrador: 'Borrador editable', pendiente: 'Pendiente de envío', incierto: 'Resultado por verificar',
  sincronizando: 'Enviando', sincronizado: 'Registrado', error: 'Se puede reintentar', conflicto: 'Requiere revisión' };
const tonos = { borrador: 'neutro', pendiente: 'info', incierto: 'aviso', sincronizando: 'info', sincronizado: 'exito', error: 'aviso', conflicto: 'error' };
const motivos = {
  'paquete-modificado': 'Cambió la revisión del paquete. Revisa el precio vigente antes de confirmar.',
  'paquete-retirado': 'El paquete ya no está disponible. Selecciona otro paquete.',
  'ceremonia-cancelada': 'La ceremonia fue cancelada. Consulta con Administración.',
  'referencia-duplicada': 'La serie y la referencia ya están registradas. Consulta la venta y verifica el recibo.',
  'contenido-distinto': 'El servidor tiene otros datos para este identificador. Revisa el resultado antes de continuar.',
  'cuenta-diferente': 'Inicia sesión con la cuenta que preparó la operación.',
  'importe-rechazado': 'No se aceptó el valor. El primer abono va de la mitad al total y después solo se recibe el saldo completo.',
  paquete_repetido: 'La persona ya tiene ese paquete en esta ceremonia. Busca la venta para registrar el abono.',
  pago_en_camino: 'La persona ya avisó un pago de ese paquete en su portal. Espera la respuesta de Finanzas.',
};

export function useBorradoresComerciales(actorId) {
  const [filas, mostrar] = useState([]);
  const [mensaje, avisar] = useState('');
  const [lecturaDisponible, confirmarLectura] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const numeroLectura = useRef(0);
  const cache = useQueryClient();
  const conexion = useEstadoConexion();
  const habilitado = conexion.red && conexion.identidad?.id === actorId && conexion.identidad.roles.includes('vendedor') &&
    !conexion.identidad.cambio_clave_pendiente;
  const actualizar = useCallback(async (sincronizar = false, automatico = false) => {
    const lectura = ++numeroLectura.current;
    ocupar(true);
    avisar('');
    try {
      const procesadas = sincronizar && habilitado && navigator.onLine ? await sincronizarBorradores(actorId, automatico) : 0;
      const locales = await listarBorradores(actorId);
      if (lectura === numeroLectura.current) {
        mostrar(locales);
        confirmarLectura(true);
      }
      if (procesadas || (sincronizar && !automatico)) void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
    } catch (error) {
      const locales = await listarBorradores(actorId).catch(() => null);
      if (lectura !== numeroLectura.current) return;
      avisar(!locales ? 'El almacenamiento de este dispositivo no está disponible.' : error instanceof ErrorOperacion
        ? error.message : 'Revisa la conexión y vuelve a iniciar sesión si el envío no se pudo completar.');
      if (locales) mostrar(locales);
      confirmarLectura(Boolean(locales));
    } finally { if (lectura === numeroLectura.current) ocupar(false); }
  }, [actorId, cache, habilitado]);
  useEffect(() => {
    const alConectar = () => void actualizar(true, true);
    const alGuardar = evento => {
      const registrada = evento.detail?.sincronizar === true;
      if (registrada) void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
      void actualizar(registrada, true);
    };
    void actualizar(true, true);
    window.addEventListener('focus', alConectar);
    window.addEventListener('online', alConectar);
    window.addEventListener('borrador-comercial', alGuardar);
    return () => {
      numeroLectura.current++;
      window.removeEventListener('focus', alConectar);
      window.removeEventListener('online', alConectar);
      window.removeEventListener('borrador-comercial', alGuardar);
    };
  }, [actualizar, actorId, cache]);
  const ejecutar = async operacion => {
    ocupar(true);
    try { await operacion(); await actualizar(); }
    catch (error) { avisar(error instanceof DOMException ? 'No se pudo actualizar el almacenamiento local.' : error.message); }
    finally { ocupar(false); }
  };
  return { filas, mensaje, ocupado, lecturaDisponible, actualizar, ejecutar, puedeSincronizar: Boolean(habilitado && navigator.locks) };
}

export function VistaBorradoresComerciales({ actorId, borradores }) {
  const { filas, mensaje, ocupado, actualizar, ejecutar, puedeSincronizar } = borradores;
  const copia = useCopiaDisponible();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [parametros, cambiarParametros] = useSearchParams();
  const [abono, seleccionarAbono] = useState(null);
  const [retiro, seleccionarRetiro] = useState(null);
  const [filtro, filtrar] = useState({ tipo: '', pagina: 1 });
  const estado = parametros.get('estado') ?? '';
  const ventas = new Map(filas.filter(f => f.tipo === 'venta').map(f => [f.operationId, f]));
  const vigente = copia?.copia?.vencida ? undefined : copia?.copia;
  const inscripciones = new Map(vigente?.inscripciones.map(fila => [String(fila.id), fila.nombre]));
  const paquetes = new Map(vigente?.paquetes.map(fila => [String(fila.id), fila]));
  const ceremonias = new Map(vigente?.ceremonias.map(fila => [String(fila.id), fila]));
  const pendientes = filas.filter(fila => fila.tipo !== 'alta-operativa' && porResolver(fila));
  const requiereAtencion = fila => porResolver(fila) || fila.estado === 'conflicto';
  const porRevisar = filas.filter(requiereAtencion).length;
  const borradoresEditables = filas.filter(fila => fila.estado === 'borrador').length;
  const resumenBorradores = borradoresEditables === 1 ? '1 borrador editable' : `${borradoresEditables} borradores editables`;
  const resumenEnvios = porRevisar === 1 ? '1 envío pendiente o por revisar' : `${porRevisar} envíos pendientes o por revisar`;
  const filtradas = filas.filter(fila => (!filtro.tipo || fila.tipo === filtro.tipo) &&
    (estado === 'requieren-atencion' ? requiereAtencion(fila) : estado === 'por-resolver' ? porResolver(fila) : !estado || fila.estado === estado))
    .sort((a, b) => b.actualizadaEn - a.actualizadaEn);
  const ultima = Math.max(1, Math.ceil(filtradas.length / 10));
  const pagina = Math.min(filtro.pagina, ultima);
  const inicio = (pagina - 1) * 10;
  function editarFiltro(evento) {
    const { name, value } = evento.target;
    if (name === 'estado') {
      const nuevos = new URLSearchParams(parametros);
      if (value) nuevos.set('estado', value);
      else nuevos.delete('estado');
      cambiarParametros(nuevos, { replace: true, state: ubicacion.state });
    }
    filtrar({ ...filtro, ...(name === 'tipo' ? { tipo: value } : {}), pagina: 1 });
  }
  return <section aria-label="Operaciones de este dispositivo" className="space-y-4 [&_button]:min-h-11 [&_a]:min-h-11">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p role="status" className="text-sm">{ocupado ? 'Revisando operaciones…' : filas.length
        ? resumenBorradores + ' · ' + resumenEnvios
        : 'Este dispositivo aún no tiene operaciones guardadas.'}</p>
      {pendientes.length > 0 && <Button disabled={ocupado || !puedeSincronizar} onClick={() => actualizar(true)}>
        <RefreshCw aria-hidden="true" /> Sincronizar ahora
      </Button>}
    </div>
    {!navigator.locks && <p role="status">Este navegador no permite guardar ni enviar operaciones de este dispositivo.</p>}
    {mensaje && <p role="alert">{mensaje}</p>}
    {(filas.length > 5 || estado) && <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-medium">Tipo de operación
        <select name="tipo" value={filtro.tipo} onChange={editarFiltro} className="campo-base">
          <option value="">Todos los tipos</option><option value="venta">Venta</option><option value="abono">Abono</option>
          <option value="alta-operativa">Registro de graduando</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Estado
        <select name="estado" value={estado} onChange={editarFiltro} className="campo-base">
          <option value="">Todos los estados</option>
          <option value="por-resolver">Envíos por resolver</option>
          <option value="requieren-atencion">Pendientes o por revisar</option>
          {Object.entries(estados).map(([id, estado]) => <option key={id} value={id}>{estado}</option>)}
        </select>
      </label>
    </div>}
    {filas.length > 0 && filtradas.length === 0 && <p role="status">No hay operaciones que coincidan con los filtros.</p>}
    {filtradas.slice(inicio, inicio + 10).map(fila => {
      const padre = ventas.get(fila.dependeDe);
      const ventaId = fila.ventaId ?? padre?.resultado;
      const esVenta = fila.tipo === 'venta';
      const esAlta = fila.tipo === 'alta-operativa';
      const editable = fila.estado === 'borrador';
      const registrada = fila.estado === 'sincronizado';
      const contenidoVenta = esVenta ? fila.contenido : padre?.contenido;
      const nombre = inscripciones.get(contenidoVenta?.registro_id);
      const lineas = lineasDe(contenidoVenta);
      const ceremonia = esAlta ? ceremonias.get(fila.contenido.ceremonia_id) : undefined;
      const estadoAlta = esAlta && editable && fila.contenido.venceEn <= Date.now() ? 'Requiere comprobar la ceremonia' : estados[fila.estado];
      const nombrePaquetes = lineas.map(linea => paquetes.get(linea.paquete_id)?.nombre).filter(Boolean);
      const creada = fechaColombiana(fila.creadaEn);
      const actualizada = fechaColombiana(fila.actualizadaEn);
      const sePuedeEliminar = (!porResolver(fila) || (fila.dependeDe && fila.estado === 'pendiente' && !fila.intentos)) &&
        !filas.some(f => f.dependeDe === fila.operationId && f.estado !== 'sincronizado');
      return <article className="space-y-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]" key={fila.operationId}>
        <header className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 font-heading text-base font-semibold">{esAlta ? 'Registro de graduando' : esVenta ? 'Venta' : 'Abono'}
            {nombre && ' · ' + nombre}{ceremonia && ' · ' + ceremonia.nombre}</h3>
          <EstadoOperativo tono={tonos[fila.estado]}>{estadoAlta}</EstadoOperativo>
        </header>
        <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
          {esAlta ? <div><dt className="text-muted-foreground">Ceremonia</dt>
            <dd>{ceremonia ? [ceremonia.institucion, fechaColombiana(ceremonia.fecha)].join(' · ')
              : 'Comprueba la ceremonia al conectar.'}</dd></div> : esVenta ? <>
            {!nombre && <div><dt className="text-muted-foreground">Graduando</dt><dd>Comprueba el nombre al conectar.</dd></div>}
            <div><dt className="text-muted-foreground">{lineas.length > 1 ? 'Paquetes' : 'Paquete'}</dt>
              <dd>{nombrePaquetes.length === lineas.length && lineas.length > 0 ? nombrePaquetes.join(', ')
                : lineas.length === 1 ? '1 paquete seleccionado' : `${lineas.length} paquetes seleccionados`}</dd></div>
            {lineas.length > 0 && lineas.every(linea => {
              const conocido = paquetes.get(linea.paquete_id);
              return conocido && String(conocido.revision) === linea.revision_paquete;
            }) && <div><dt className="text-muted-foreground">Último total conocido</dt><dd className="font-semibold tabular-nums">{formatoCOP(lineas.reduce((total, linea) => total + BigInt(paquetes.get(linea.paquete_id).precio), 0n).toString())}</dd></div>}
          </> : <>
            <div><dt className="text-muted-foreground">Recibo físico</dt><dd>{fila.contenido.serie} · {fila.contenido.referencia_fisica}</dd></div>
            <div><dt className="text-muted-foreground">Importe del abono</dt><dd className="font-semibold tabular-nums">
              {/^[0-9]+$/.test(fila.contenido.importe_cop) ? formatoCOP(fila.contenido.importe_cop) : 'Revisa el importe'}
            </dd></div>
          </>}
          <div><dt className="text-muted-foreground">En este dispositivo desde</dt><dd>{creada}</dd></div>
          {actualizada !== creada && porResolver(fila) && <div><dt className="text-muted-foreground">Último intento</dt><dd>{actualizada}</dd></div>}
        </dl>
        {motivos[fila.motivo] && <p role="status">{motivos[fila.motivo]}</p>}
        {!fila.motivo && [401, 403, 419].includes(fila.codigo) && <p role="alert">Vuelve a iniciar sesión con la cuenta original para continuar.</p>}
        {fila.codigo === 404 && <p role="alert">La referencia ya no está disponible en tu ámbito. Consulta con Administración.</p>}
        {fila.estado === 'incierto' && <p role="status">Puede haberse registrado. Recupera el resultado antes de repetir la operación.</p>}
        {fila.estado === 'conflicto' && !fila.motivo && fila.codigo !== 404 && <p>No se aceptaron los datos. Revisa la operación antes de volver a prepararla.</p>}
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {esAlta && <Button asChild><Link to={rutaVendedor('ventas', { nueva: 1, alta_operativa: fila.operationId,
            contexto_ceremonia: fila.contenido.ceremonia_id, paquetes: fila.contenido.paquetes.join(',') })}
            state={{ origen: { seccion: 'pendientes', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}>
            {resultadoIncierto(fila) ? 'Recuperar resultado' : registrada ? 'Consultar registro' : 'Completar registro'}
          </Link></Button>}
          {esVenta && fila.resultado && <Button asChild><Link to={rutaVendedor('ventas', { venta_id: fila.resultado })}>Consultar venta</Link></Button>}
          {esVenta && ['borrador', 'conflicto'].includes(fila.estado) && <Button asChild>
            <Link to={rutaVendedor('ventas', { nueva: 1, registro_id: fila.contenido.registro_id,
              paquetes: lineas.map(linea => linea.paquete_id).join(','),
              borrador: editable || fila.motivo === 'paquete-modificado' ? fila.operationId : '' })}>
              {editable ? 'Continuar borrador' : 'Revisar venta'}</Link>
          </Button>}
          {porResolver(fila) && (esVenta || ventaId) &&
            <Button disabled={ocupado || !puedeSincronizar} onClick={() => ejecutar(async () => {
              const respuesta = await sincronizarBorradores(actorId, false, fila.operationId);
              if (respuesta?.resultado) {
                navegar(rutaVendedor('ventas', { venta_id: ventaId ?? respuesta.resultado }));
                await actualizar(true, true);
              }
            })}>{resultadoIncierto(fila) ? 'Recuperar resultado' : fila.estado === 'error' ? 'Reintentar' : 'Enviar operación'}</Button>}
          {!esVenta && !esAlta && ventaId && !porResolver(fila) && <Button asChild>
            <Link to={rutaVendedor('ventas', { venta_id: ventaId, abono: fila.estado === 'borrador' ? fila.operationId : '' })}>
              {fila.estado === 'borrador' ? 'Revisar abono' : 'Consultar venta'}</Link>
          </Button>}
          {!esVenta && !esAlta && !ventaId && <p>Este abono espera el registro de la venta.</p>}
          {!esVenta && !ventaId && editable && padre?.estado === 'borrador' && <Button variant="outline" disabled={ocupado}
            onClick={() => seleccionarAbono(fila.operationId)}>Revisar abono</Button>}
          {esVenta && editable && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarAbono(fila.operationId)}>Agregar abono provisional</Button>}
          {sePuedeEliminar && <AccionIcono icono={Trash2} etiqueta="Eliminar del dispositivo" aria-haspopup="dialog"
            disabled={ocupado} onClick={() => seleccionarRetiro(fila.operationId)} />}
        </div>
        {abono === fila.operationId && <FormularioAbono actorId={actorId} dependeDe={esVenta ? abono : fila.dependeDe}
          borrador={esVenta ? undefined : fila} cerrar={() => seleccionarAbono(null)} />}
      </article>;
    })}
    {filtradas.length > 0 && <Paginador pagina={pagina} ultima={ultima} total={filtradas.length} desde={inicio + 1}
      hasta={Math.min(inicio + 10, filtradas.length)} cambiar={pagina => filtrar({ ...filtro, pagina })} etiqueta="Páginas de operaciones" />}
    {retiro && <ConfirmacionAccion peligro abierta cambiar={abierta => { if (!abierta) seleccionarRetiro(null); }}
      titulo="Eliminar copia del dispositivo"
      descripcion="Las operaciones registradas en el servidor se conservan."
      accion="Eliminar copia" confirmar={() => void ejecutar(() => conCola(actorId, () => eliminarBorrador(actorId, retiro)))} />}
  </section>;
}

export default function BorradoresComerciales({ actorId }) {
  const borradores = useBorradoresComerciales(actorId);
  return <VistaBorradoresComerciales actorId={actorId} borradores={borradores} />;
}
