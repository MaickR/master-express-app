import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { eliminarBorrador, guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { sincronizarBorradores } from './sincronizar-borradores';

const estados = { borrador: 'Borrador', pendiente: 'Pendiente', sincronizando: 'Sincronizando', sincronizado: 'Sincronizado',
  error: 'Error recuperable', conflicto: 'Conflicto' };
const campos = [['serie', 'Serie', 40], ['referencia_fisica', 'Referencia física', 64], ['medio', 'Medio de pago', 50], ['importe_cop', 'Importe COP', 10]];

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
    const alGuardar = () => void actualizar();
    void actualizar(true, true);
    window.addEventListener('online', alConectar);
    window.addEventListener('borrador-comercial', alGuardar);
    return () => {
      window.removeEventListener('online', alConectar);
      window.removeEventListener('borrador-comercial', alGuardar);
    };
  }, [actualizar]);
  const ejecutar = async operacion => {
    ocupar(true);
    try { await operacion(); await actualizar(); }
    catch (error) { avisar(error.message); }
    finally { ocupar(false); }
  };
  return { filas, mensaje, ocupado, actualizar, ejecutar };
}

export function VistaBorradoresComerciales({ actorId, borradores }) {
  const { filas, mensaje, ocupado, actualizar, ejecutar } = borradores;
  const [abono, seleccionarAbono] = useState(null);
  const [retiro, seleccionarRetiro] = useState(null);
  return <section className="space-y-3"><h2 className="font-heading text-xl font-semibold">Borradores comerciales en este dispositivo</h2>
    <p>Las operaciones locales requieren verificación del servidor.</p>
    <Button variant="outline" disabled={ocupado || !filas.some(fila => ['pendiente', 'error', 'sincronizando'].includes(fila.estado))}
      onClick={() => actualizar(true)}>Sincronizar ahora</Button>
    {mensaje && <p role="alert">{mensaje}</p>}
    {!filas.length && <p>Sin borradores.</p>}
    {filas.map(fila => <article className="space-y-2 rounded-lg border p-3" key={fila.operationId}>
      <h3>{fila.tipo === 'venta' ? 'Venta provisional' : 'Abono provisional'} · {estados[fila.estado]}</h3>
      <p className="break-words">{fila.tipo === 'venta' ? 'Guardada en este dispositivo hasta sincronizar.' : 'Recibo ' + fila.contenido.referencia_fisica}</p>
      {fila.estado === 'conflicto' && <p>Revisa el precio, la referencia y la asignación antes de descartar o registrar una nueva operación.</p>}
      <div className="flex flex-wrap gap-2">
        {fila.estado === 'borrador' && <Button disabled={ocupado} onClick={() => ejecutar(() => guardarBorrador(actorId, { ...fila, estado: 'pendiente' }))}>Preparar envío</Button>}
        {fila.tipo === 'venta' && fila.estado !== 'sincronizado' && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarAbono(fila.operationId)}>Agregar abono provisional</Button>}
        <Button variant="outline" disabled={ocupado} onClick={() => seleccionarRetiro(fila.operationId)}>Eliminar del dispositivo</Button>
      </div>
    </article>)}
    {abono && <form className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2" onSubmit={evento => {
      evento.preventDefault();
      const contenido = Object.fromEntries(new FormData(evento.currentTarget));
      void ejecutar(async () => {
        await guardarBorrador(actorId, { tipo: 'abono', estado: 'borrador', operationId: crypto.randomUUID(), dependeDe: abono, contenido });
        seleccionarAbono(null);
      });
    }}>
      {campos.map(([name, titulo, maxLength]) => <label key={name}>{titulo}<Input name={name} maxLength={maxLength}
        pattern={name === 'importe_cop' ? '[1-9][0-9]{0,9}' : undefined} required /></label>)}
      <Button type="submit" disabled={ocupado}>Guardar abono provisional</Button>
      <Button type="button" variant="outline" onClick={() => seleccionarAbono(null)}>Cancelar</Button>
    </form>}
    {retiro && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) seleccionarRetiro(null); }}
      titulo="Eliminar borrador de este dispositivo"
      descripcion="Se eliminará la copia local del borrador. Las operaciones registradas en el servidor se conservan."
      accion="Eliminar borrador" confirmar={() => void ejecutar(() => eliminarBorrador(actorId, retiro))} />}
  </section>;
}

export default function BorradoresComerciales({ actorId }) {
  const borradores = useBorradoresComerciales(actorId);
  return <VistaBorradoresComerciales actorId={actorId} borradores={borradores} />;
}
