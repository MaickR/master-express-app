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
import { rutaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { conCola, ErrorOperacion, lineasDe, porResolver, resultadoIncierto, sincronizarBorradores } from './sincronizar-borradores';
import { useCopiaDisponible } from './copia-vendedor';

const estados = { borrador: 'Sin terminar', pendiente: 'Espera internet', incierto: 'Por comprobar',
  sincronizando: 'Enviando', sincronizado: 'Registrada', error: 'No salió', conflicto: 'Por corregir' };
const tonos = { borrador: 'neutro', pendiente: 'info', incierto: 'aviso', sincronizando: 'info', sincronizado: 'exito', error: 'aviso', conflicto: 'error' };
const motivos = {
  'paquete-modificado': 'El paquete cambió. Revisa el precio de ahora antes de confirmar.',
  'paquete-retirado': 'El paquete ya no está disponible. Selecciona otro paquete.',
  'ceremonia-cancelada': 'La ceremonia fue cancelada. Pregunta en Administración.',
  'referencia-duplicada': 'Ese número de recibo ya está usado. Revísalo y vuelve a registrar el pago.',
  'contenido-distinto': 'Esta venta ya se había registrado con otros datos. Revísala antes de continuar.',
  'cuenta-diferente': 'Entra con la cuenta que hizo esta venta.',
  'importe-rechazado': 'Ese valor no se puede recibir. El primer pago va de la mitad al total y el segundo completa lo que falta.',
  paquete_repetido: 'La persona ya tiene ese paquete en esta ceremonia. Busca esa venta para registrar el pago.',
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
      avisar(!locales ? 'Este navegador no deja guardar datos en el equipo.' : error instanceof ErrorOperacion
        ? error.message : 'No se pudo enviar. Revisa tu internet y vuelve a intentar.');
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
    catch (error) { avisar(error instanceof DOMException ? 'No pudimos guardar en este equipo.' : error.message); }
    finally { ocupar(false); }
  };
  return { filas, mensaje, ocupado, lecturaDisponible, actualizar, ejecutar, puedeSincronizar: Boolean(habilitado && navigator.locks) };
}

/** La copia del equipo solo guarda las próximas ceremonias. Las demás personas se consultan. */
function NombreGraduando({ actorId, registro }) {
  const nombre = useInscripcionAsignada(actorId, String(registro)).datos?.nombre;
  return nombre ? ' · ' + nombre : null;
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
  const resumenBorradores = `${borradoresEditables} sin terminar`;
  const resumenEnvios = `${porRevisar} por enviar o corregir`;
  const filtradas = filas.filter(fila => (!filtro.tipo || fila.tipo === filtro.tipo) &&
    (estado === 'requieren-atencion' ? requiereAtencion(fila) : estado === 'por-resolver' ? porResolver(fila) : estado ? fila.estado === estado : fila.estado !== 'sincronizado'))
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
  return <section aria-label="Guardado en este equipo" className="space-y-4 [&_button]:min-h-11 [&_a]:min-h-11">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
      <p role="status" className="text-sm">{ocupado ? 'Revisando…' : borradoresEditables + porRevisar > 0
        ? resumenBorradores + ' · ' + resumenEnvios
        : 'No tienes nada por enviar. Todo lo que vendiste ya quedó registrado.'}</p>
      {pendientes.length > 0 && <Button disabled={ocupado || !puedeSincronizar} onClick={() => actualizar(true)}>
        <RefreshCw aria-hidden="true" /> Enviar ahora
      </Button>}
    </div>
    {!navigator.locks && <p role="status">Este navegador no permite vender sin internet. Usa uno actualizado.</p>}
    {mensaje && <p role="alert">{mensaje}</p>}
    {(filas.length > 5 || estado) && <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1.5 text-sm font-medium">Qué ver
        <select name="tipo" value={filtro.tipo} onChange={editarFiltro} className="campo-base">
          <option value="">Todo</option><option value="venta">Ventas</option><option value="abono">Pagos</option>
          <option value="alta-operativa">Graduandos por registrar</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Estado
        <select name="estado" value={estado} onChange={editarFiltro} className="campo-base">
          <option value="">Falta terminar o enviar</option>
          <option value="por-resolver">Por enviar</option>
          <option value="requieren-atencion">Por enviar o corregir</option>
          {Object.entries(estados).map(([id, estado]) => <option key={id} value={id}>{estado}</option>)}
        </select>
      </label>
    </div>}
    {filas.length > 0 && filtradas.length === 0 && <p role="status">{estado || filtro.tipo ? 'No hay nada con esos filtros.' : ''}</p>}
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
      const estadoAlta = esAlta && editable && fila.contenido.venceEn <= Date.now() ? 'Comprobar ceremonia' : estados[fila.estado];
      const nombrePaquetes = lineas.map(linea => paquetes.get(linea.paquete_id)?.nombre).filter(Boolean);
      const creada = fechaColombiana(fila.creadaEn);
      const actualizada = fechaColombiana(fila.actualizadaEn);
      const sePuedeEliminar = (!porResolver(fila) || (fila.dependeDe && fila.estado === 'pendiente' && !fila.intentos)) &&
        !filas.some(f => f.dependeDe === fila.operationId && f.estado !== 'sincronizado');
      return <article className="space-y-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]" key={fila.operationId}>
        <header className="flex items-start justify-between gap-2">
          <h3 className="min-w-0 font-heading text-base font-semibold">{esAlta ? 'Graduando por registrar' : esVenta ? 'Venta' : 'Pago'}
            {nombre ? ' · ' + nombre : contenidoVenta?.registro_id && <NombreGraduando actorId={actorId} registro={contenidoVenta.registro_id} />}{ceremonia && ' · ' + ceremonia.nombre}</h3>
          <EstadoOperativo tono={tonos[fila.estado]}>{estadoAlta}</EstadoOperativo>
        </header>
        <dl className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
          {esAlta ? <div><dt className="text-muted-foreground">Ceremonia</dt>
            <dd>{ceremonia ? [ceremonia.institucion, fechaColombiana(ceremonia.fecha)].join(' · ')
              : 'Se ve cuando haya internet.'}</dd></div> : esVenta ? <>
            <div><dt className="text-muted-foreground">{lineas.length > 1 ? 'Paquetes' : 'Paquete'}</dt>
              <dd>{nombrePaquetes.length === lineas.length && lineas.length > 0 ? nombrePaquetes.join(', ')
                : lineas.length === 1 ? '1 paquete' : `${lineas.length} paquetes`}</dd></div>
            {lineas.length > 0 && lineas.every(linea => {
              const conocido = paquetes.get(linea.paquete_id);
              return conocido && String(conocido.revision) === linea.revision_paquete;
            }) && <div><dt className="text-muted-foreground">Total</dt><dd className="font-semibold tabular-nums">{formatoCOP(lineas.reduce((total, linea) => total + BigInt(paquetes.get(linea.paquete_id).precio), 0n).toString())}</dd></div>}
          </> : <>
            <div><dt className="text-muted-foreground">Recibo</dt><dd>{fila.contenido.serie} {fila.contenido.referencia_fisica}{fila.contenido.partes ? ` · parte ${fila.contenido.parte} de ${fila.contenido.partes}` : ''}</dd></div>
            <div><dt className="text-muted-foreground">Valor</dt><dd className="font-semibold tabular-nums">
              {/^[0-9]+$/.test(fila.contenido.importe_cop) ? formatoCOP(fila.contenido.importe_cop) : 'Revisa el valor'}
            </dd></div>
          </>}
          <div><dt className="text-muted-foreground">Guardado el</dt><dd>{creada}</dd></div>
          {actualizada !== creada && porResolver(fila) && <div><dt className="text-muted-foreground">Último intento</dt><dd>{actualizada}</dd></div>}
        </dl>
        {motivos[fila.motivo] && <p role="status">{motivos[fila.motivo]}</p>}
        {!fila.motivo && [401, 403, 419].includes(fila.codigo) && <p role="alert">Entra otra vez con la cuenta que hizo esta venta.</p>}
        {fila.codigo === 404 && <p role="alert">Ya no tienes asignada a esta persona. Pregunta en Administración.</p>}
        {fila.estado === 'incierto' && <p role="status">Puede que ya esté registrada. Toca «Comprobar» y no la hagas otra vez.</p>}
        {fila.estado === 'conflicto' && !fila.motivo && fila.codigo !== 404 && <p>Hay un dato que no se aceptó. Ábrela para corregirla.</p>}
        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {esAlta && <Button asChild><Link to={rutaVendedor('ventas', { nueva: 1, alta_operativa: fila.operationId,
            contexto_ceremonia: fila.contenido.ceremonia_id, paquetes: fila.contenido.paquetes.join(',') })}
            state={{ origen: { seccion: 'pendientes', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state } }}>
            {resultadoIncierto(fila) ? 'Comprobar' : registrada ? 'Ver registro' : 'Completar registro'}
          </Link></Button>}
          {esVenta && fila.resultado && <Button asChild><Link to={rutaVendedor('ventas', { venta_id: fila.resultado })}>Ver la venta</Link></Button>}
          {esVenta && ['borrador', 'conflicto'].includes(fila.estado) && <Button asChild>
            <Link to={rutaVendedor('ventas', { nueva: 1, registro_id: fila.contenido.registro_id,
              paquetes: lineas.map(linea => linea.paquete_id).join(','),
              borrador: editable || fila.motivo === 'paquete-modificado' ? fila.operationId : '' })}>
              {editable ? 'Terminar venta' : 'Corregir venta'}</Link>
          </Button>}
          {porResolver(fila) && (esVenta || ventaId) &&
            <Button disabled={ocupado || !puedeSincronizar} onClick={() => ejecutar(async () => {
              const respuesta = await sincronizarBorradores(actorId, false, fila.operationId);
              if (respuesta?.resultado) {
                navegar(rutaVendedor('ventas', { venta_id: ventaId ?? respuesta.resultado }));
                await actualizar(true, true);
              }
            })}>{resultadoIncierto(fila) ? 'Comprobar' : fila.estado === 'error' ? 'Volver a enviar' : 'Enviar'}</Button>}
          {!esVenta && !esAlta && ventaId && !porResolver(fila) && <Button asChild>
            <Link to={rutaVendedor('ventas', { venta_id: ventaId, abono: ['borrador', 'conflicto'].includes(fila.estado) ? fila.operationId : '' })}>
              {fila.estado === 'borrador' ? 'Terminar pago' : fila.estado === 'conflicto' ? 'Corregir pago' : 'Ver la venta'}</Link>
          </Button>}
          {!esVenta && !esAlta && !ventaId && <p>Se envía junto con su venta.</p>}
          {!esVenta && !ventaId && editable && padre?.estado === 'borrador' && <Button variant="outline" disabled={ocupado}
            onClick={() => seleccionarAbono(fila.operationId)}>Corregir pago</Button>}
          {esVenta && editable && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarAbono(fila.operationId)}>Agregar pago</Button>}
          {sePuedeEliminar && <AccionIcono icono={Trash2} etiqueta="Borrar de este equipo" aria-haspopup="dialog"
            disabled={ocupado} onClick={() => seleccionarRetiro(fila.operationId)} />}
        </div>
        {abono === fila.operationId && <FormularioAbono actorId={actorId} dependeDe={esVenta ? abono : fila.dependeDe}
          borrador={esVenta ? undefined : fila} cerrar={() => seleccionarAbono(null)} />}
      </article>;
    })}
    {filtradas.length > 0 && <Paginador pagina={pagina} ultima={ultima} total={filtradas.length} desde={inicio + 1}
      hasta={Math.min(inicio + 10, filtradas.length)} cambiar={pagina => filtrar({ ...filtro, pagina })} etiqueta="Páginas de lo guardado" />}
    {retiro && <ConfirmacionAccion peligro abierta cambiar={abierta => { if (!abierta) seleccionarRetiro(null); }}
      titulo="¿Borrar de este equipo?"
      descripcion="Si todavía no se envió, se pierde. Lo que ya quedó registrado no se borra."
      accion="Borrar" confirmar={() => void ejecutar(() => conCola(actorId, () => eliminarBorrador(actorId, retiro)))} />}
  </section>;
}

export default function BorradoresComerciales({ actorId }) {
  const borradores = useBorradoresComerciales(actorId);
  return <VistaBorradoresComerciales actorId={actorId} borradores={borradores} />;
}
