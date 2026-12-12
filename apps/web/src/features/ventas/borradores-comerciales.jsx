import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { eliminarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';
import { Button } from '@/shared/ui/button';
import FormularioAbono from './formulario-abono';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Link, useNavigate } from 'react-router-dom';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { rutaVendedor } from './consultas-vendedor';
import { conCola, porResolver, sincronizarBorradores } from './sincronizar-borradores';

const estados = { borrador: 'Borrador', pendiente: 'Envío preparado', incierto: 'Respuesta desconocida', sincronizando: 'Envío en curso', sincronizado: 'Registrado en el servidor',
  error: 'Error recuperable', conflicto: 'Conflicto' };

export function useBorradoresComerciales(actorId) {
  const [filas, mostrar] = useState([]);
  const [mensaje, avisar] = useState('');
  const [ocupado, ocupar] = useState(false);
  const cache = useQueryClient();
  const actualizar = useCallback(async (sincronizar = false, automatico = false) => {
    ocupar(true);
    avisar('');
    try {
      if (sincronizar && navigator.onLine) await sincronizarBorradores(actorId, automatico);
      mostrar(await listarBorradores(actorId));
      if (sincronizar && navigator.onLine) void cache.invalidateQueries({ queryKey: ['comercial', actorId] });
    } catch {
      avisar('Revisa la conexión y vuelve a iniciar sesión si el envío no se pudo completar.');
      mostrar(await listarBorradores(actorId).catch(() => []));
    } finally { ocupar(false); }
  }, [actorId, cache]);
  useEffect(() => {
    const alConectar = () => void actualizar(true, true);
    const alGuardar = evento => void actualizar(evento.detail?.sincronizar === true, true);
    void actualizar(true, true);
    window.addEventListener('focus', alGuardar);
    window.addEventListener('online', alConectar);
    window.addEventListener('borrador-comercial', alGuardar);
    return () => {
      window.removeEventListener('focus', alGuardar);
      window.removeEventListener('online', alConectar);
      window.removeEventListener('borrador-comercial', alGuardar);
    };
  }, [actualizar]);
  const ejecutar = async operacion => {
    ocupar(true);
    try { await operacion(); await actualizar(); }
    catch (error) { avisar(error instanceof DOMException ? 'No se pudo actualizar el almacenamiento local.' : error.message); }
    finally { ocupar(false); }
  };
  return { filas, mensaje, ocupado, actualizar, ejecutar };
}

export function VistaBorradoresComerciales({ actorId, borradores }) {
  const { filas, mensaje, ocupado, actualizar, ejecutar } = borradores;
  const navegar = useNavigate();
  const [abono, seleccionarAbono] = useState(null);
  const [retiro, seleccionarRetiro] = useState(null);
  const ventas = new Map(filas.filter(f => f.tipo === 'venta').map(f => [f.operationId, f.resultado]));
  return <section className="space-y-3 [&_button]:min-h-11"><h2 className="font-heading text-xl font-semibold">Borradores comerciales en este dispositivo</h2>
    <p>Las operaciones locales requieren verificación del servidor.</p>
    <Button variant="outline" disabled={ocupado || !filas.some(porResolver)}
      onClick={() => actualizar(true)}>Sincronizar ahora</Button>
    {mensaje && <p role="alert">{mensaje}</p>}
    {!filas.length && <p>Sin borradores.</p>}
    {filas.slice().sort((a, b) => b.actualizadaEn - a.actualizadaEn).map(fila => {
      const ventaId = fila.ventaId ?? ventas.get(fila.dependeDe);
      return <article className="space-y-2 rounded-lg border p-3 [overflow-wrap:anywhere]" key={fila.operationId}>
        <h3>{fila.tipo === 'venta' ? 'Venta' : 'Abono'} · {estados[fila.estado]}</h3>
        <p className="break-words">{fila.tipo === 'venta'
          ? fechaColombiana(fila.actualizadaEn) + ' · Inscripción ' + fila.contenido.registro_id
          : 'Serie ' + fila.contenido.serie + ' · Recibo ' + fila.contenido.referencia_fisica + ' · ' +
            (/^\d+$/.test(fila.contenido.importe_cop) ? formatoCOP(fila.contenido.importe_cop) : 'Revisa el importe')}</p>
        {[401, 403, 419].includes(fila.codigo) && <p role="alert">Vuelve a iniciar sesión con la cuenta original para continuar.</p>}
        {fila.codigo === 404 && <p role="alert">La referencia ya no está disponible en tu ámbito. Consulta con Administración.</p>}
        {fila.estado === 'incierto' && <p role="status">Puede haberse registrado. Recupera el resultado antes de repetir la operación.</p>}
        {fila.estado === 'conflicto' && <p>Revisa el precio, la referencia y la asignación antes de descartar o registrar una nueva operación.</p>}
        <div className="flex flex-wrap gap-2">
          {fila.tipo === 'venta' && fila.resultado && <Button className="min-h-11" asChild><Link to={rutaVendedor('ventas', { venta_id: fila.resultado })}>Consultar venta</Link></Button>}
          {fila.tipo === 'venta' && ['borrador', 'conflicto'].includes(fila.estado) && <Button className="min-h-11" asChild>
            <Link to={rutaVendedor('ventas', { registro_id: fila.contenido.registro_id, paquete_id: fila.contenido.paquete_id,
              borrador: fila.estado === 'borrador' ? fila.operationId : '' })}>Revisar selección</Link>
          </Button>}
          {porResolver(fila) && (fila.tipo === 'venta' || ventaId) &&
            <Button className="min-h-11" disabled={ocupado || !navigator.onLine} onClick={() => ejecutar(async () => {
              const respuesta = await sincronizarBorradores(actorId, false, fila.operationId);
              if (respuesta?.resultado) {
                navegar(rutaVendedor('ventas', { venta_id: ventaId ?? respuesta.resultado }));
                await actualizar(true, true);
              }
            })}>Recuperar resultado</Button>}
          {fila.tipo === 'abono' && ventaId && <Button asChild variant="outline" className="min-h-11">
            <Link to={rutaVendedor('ventas', { venta_id: ventaId, abono: fila.estado === 'borrador' ? fila.operationId : '' })}>
              {fila.estado === 'borrador' ? 'Revisar abono' : 'Consultar venta'}</Link>
          </Button>}
          {fila.tipo === 'abono' && !ventaId && <p>Registra primero la venta vinculada para revisar y enviar el abono.</p>}
          {fila.tipo === 'venta' && fila.estado === 'borrador' && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarAbono(fila.operationId)}>Agregar abono provisional</Button>}
          {(!porResolver(fila) || (fila.dependeDe && fila.estado === 'pendiente' && !fila.intentos)) && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarRetiro(fila.operationId)}>Eliminar del dispositivo</Button>}
        </div>
        {abono === fila.operationId && <FormularioAbono actorId={actorId} dependeDe={abono} cerrar={() => seleccionarAbono(null)} />}
      </article>;
    })}
    {retiro && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) seleccionarRetiro(null); }}
      titulo="Eliminar borrador de este dispositivo"
      descripcion="Se eliminará la copia local del borrador. Las operaciones registradas en el servidor se conservan."
      accion="Eliminar borrador" confirmar={() => void ejecutar(() => conCola(actorId, () => eliminarBorrador(actorId, retiro)))} />}
  </section>;
}

export default function BorradoresComerciales({ actorId }) {
  const borradores = useBorradoresComerciales(actorId);
  return <VistaBorradoresComerciales actorId={actorId} borradores={borradores} />;
}
