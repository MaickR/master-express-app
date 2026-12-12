import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { eliminarBorrador, guardarBorrador, listarBorradores } from '@/shared/pwa/deposito-indexeddb';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Link, useNavigate } from 'react-router-dom';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { rutaVendedor } from './consultas-vendedor';
import { conCola, porResolver, sincronizarBorradores } from './sincronizar-borradores';

const estados = { borrador: 'Borrador', pendiente: 'Envío preparado', incierto: 'Respuesta desconocida', sincronizando: 'Envío en curso', sincronizado: 'Confirmado por el servidor',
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
  return <section className="space-y-3 [&_button]:min-h-11"><h2 className="font-heading text-xl font-semibold">Borradores comerciales en este dispositivo</h2>
    <p>Las operaciones locales requieren verificación del servidor.</p>
    <Button variant="outline" disabled={ocupado || !filas.some(porResolver)}
      onClick={() => actualizar(true)}>Sincronizar ahora</Button>
    {mensaje && <p role="alert">{mensaje}</p>}
    {!filas.length && <p>Sin borradores.</p>}
    {filas.slice().sort((a, b) => b.actualizadaEn - a.actualizadaEn).map(fila => <article className="space-y-2 rounded-lg border p-3" key={fila.operationId}>
      <h3>{fila.tipo === 'venta' ? 'Venta' : 'Abono'} · {estados[fila.estado]}</h3>
      <p className="break-words">{fila.tipo === 'venta' ? fechaColombiana(fila.actualizadaEn) + ' · Inscripción ' + fila.contenido.registro_id : 'Recibo ' + fila.contenido.referencia_fisica}</p>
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
        {fila.tipo === 'venta' && porResolver(fila) &&
          <Button className="min-h-11" disabled={ocupado || !navigator.onLine} onClick={() => ejecutar(async () => {
            const respuesta = await sincronizarBorradores(actorId, false, fila.operationId);
            if (respuesta?.resultado) {
              navegar(rutaVendedor('ventas', { venta_id: respuesta.resultado }));
              await actualizar(true, true);
            }
          })}>Recuperar resultado</Button>}
        {fila.tipo === 'abono' && fila.estado === 'borrador' && <Button disabled={ocupado} onClick={() => ejecutar(() => conCola(actorId, async () => {
          const actual = (await listarBorradores(actorId)).find(item => item.operationId === fila.operationId);
          if (actual?.estado === 'borrador') await guardarBorrador(actorId, { ...actual, estado: 'pendiente' });
        }))}>Preparar envío</Button>}
        {fila.tipo === 'venta' && fila.estado === 'borrador' && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarAbono(fila.operationId)}>Agregar abono provisional</Button>}
        {(!porResolver(fila) || (fila.dependeDe && fila.estado === 'pendiente' && !fila.intentos)) && <Button variant="outline" disabled={ocupado} onClick={() => seleccionarRetiro(fila.operationId)}>Eliminar del dispositivo</Button>}
      </div>
    </article>)}
    {abono && <form className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2" onSubmit={evento => {
      evento.preventDefault();
      const contenido = Object.fromEntries(new FormData(evento.currentTarget));
      void ejecutar(async () => {
        await conCola(actorId, async () => {
          const venta = (await listarBorradores(actorId)).find(item => item.operationId === abono);
          if (venta?.estado !== 'borrador') throw new Error('La venta cambió. Revisa su estado.');
          await guardarBorrador(actorId, { tipo: 'abono', estado: 'borrador', operationId: crypto.randomUUID(), dependeDe: abono, contenido });
        });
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
      accion="Eliminar borrador" confirmar={() => void ejecutar(() => conCola(actorId, () => eliminarBorrador(actorId, retiro)))} />}
  </section>;
}

export default function BorradoresComerciales({ actorId }) {
  const borradores = useBorradoresComerciales(actorId);
  return <VistaBorradoresComerciales actorId={actorId} borradores={borradores} />;
}
