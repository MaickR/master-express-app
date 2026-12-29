import { useState } from 'react';
import { ClipboardCheck, ShieldQuestion } from 'lucide-react';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { enviar, useEnvio } from './peticiones-http';
import { Aviso, Boton, Confirmacion } from './piezas';
import { useRefrescar, type Portal } from './portal-comun';
import { graduacion as contratoGraduacion, type DetalleGraduacion } from './portal-contrato';

const cuantos = (cantidad: number) => cantidad === 1 ? 'un graduando' : `${cantidad} graduandos`;

/** Quién confirmó, cuándo y cuántos. Un cambio posterior pide confirmar otra vez y no detiene nada. */
export function ConfirmarListado({ portal, graduacion }: { portal: Portal; graduacion: DetalleGraduacion }) {
  const refrescar = useRefrescar(portal);
  // * Se confirma lo que la persona estaba viendo; si cambió, Laravel lo dice.
  const [vista, pedir] = useState<{ huella: string; cantidad: number } | null>(null);
  const envio = useEnvio<{ data: DetalleGraduacion }>(() => { void refrescar(); });
  const { listado, inscritos, esperados, revisiones } = graduacion;
  const confirmado = listado.estado === 'confirmado';
  const faltan = esperados === null ? 0 : esperados - inscritos;
  const quien = listado.cantidad !== null && `${listado.quien} lo confirmó con ${cuantos(listado.cantidad)} el ${fechaColombiana(listado.fecha)}`;
  const pendientes = revisiones.filter(fila => fila.estado === 'pendiente');
  const descartadas = revisiones.filter(fila => fila.estado === 'descartada');

  function confirmar() {
    if (!vista) return;
    const huella = vista.huella;
    pedir(null);
    void envio.enviar({ huella }, cuerpo => enviar(`${portal.ruta}/graduaciones/${graduacion.id}/confirmacion`, cuerpo, contratoGraduacion), () => { void refrescar(); avisar.exito('Confirmamos el listado.', 'Master Express ya sabe que está completo. Si cambias algo, confírmalo otra vez.'); });
  }

  return <>
    {(listado.abierto || quien) && <section aria-label="Estado del listado" className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5">
      <div className="grid gap-1">
        <h2 className="text-base font-semibold">{confirmado ? 'Listado confirmado' : listado.estado === 'cambio' ? 'Cambió después de confirmar' : inscritos ? 'Listado sin confirmar' : 'Todavía no hay graduandos'}</h2>
        <p className="text-base text-muted-foreground">{quien} {!confirmado && listado.abierto && (inscritos ? 'Cuando esté completo, confírmalo para que Master Express lo sepa.' : 'Súbelos en Excel o agrégalos uno por uno.')}</p>
      </div>
      {!confirmado && listado.abierto && inscritos > 0 && (envio.incierto
        ? <Boton key="reintentar" disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton>
        : <Boton key="confirmar" icono={ClipboardCheck} disabled={envio.ocupado} onClick={() => pedir({ huella: listado.huella, cantidad: inscritos })}>{envio.ocupado ? 'Confirmando…' : 'Confirmar listado'}</Boton>)}
      {envio.aviso && <div className="sm:col-span-2"><Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso></div>}
    </section>}
    {pendientes.length > 0 && <section aria-label="Necesitan revisión" className="grid gap-2 rounded-xl bg-info-suave p-4 text-info">
      <h2 className="inline-flex items-center gap-2 text-base font-semibold"><ShieldQuestion aria-hidden="true" className="size-5 shrink-0" />{pendientes.length === 1 ? 'Una persona necesita' : `${pendientes.length} personas necesitan`} revisión de Master Express</h2>
      <p className="text-base">{pendientes.slice(0, 10).map(fila => fila.nombre).join(', ')}{pendientes.length > 10 && ` y ${pendientes.length - 10} más`}. {pendientes.length === 1 ? 'Entra al listado cuando se resuelva' : 'Entran al listado cuando se resuelvan'}; no tienes que hacer nada.</p>
    </section>}
    {descartadas.length > 0 && <section aria-label="No se agregaron" className="grid gap-2 rounded-xl bg-aviso-suave p-4 text-aviso">
      <h2 className="text-base font-semibold">Master Express no agregó a {descartadas.length === 1 ? 'una persona' : `${descartadas.length} personas`}</h2>
      <ul className="grid gap-1 text-base">{descartadas.map(fila => <li key={fila.id}><strong>{fila.nombre}:</strong> {fila.respuesta}</li>)}</ul>
    </section>}
    <Confirmacion amplia abierta={vista !== null} cambiar={abierta => { if (!abierta) pedir(null); }} titulo="¿Confirmar el listado?" accion="Confirmar listado" confirmar={confirmar}
      descripcion={`Queda escrito que tú lo confirmaste hoy con ${cuantos(vista?.cantidad ?? 0)}.${faltan > 0 ? ` Se esperaban ${esperados}.` : ''} Si después cambia algo, lo confirmas otra vez.`} />
  </>;
}
