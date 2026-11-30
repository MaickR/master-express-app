import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@/shared/ui/button';
import { consultarEventos } from '@/features/ceremonias/cliente-eventos';
import { listarPaquetes } from '@/features/ventas/cliente-paquetes';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { consultarSesion } from '@/features/acceso/cliente-sesion';
import { guardarConsultaAdministrativa, leerConsultaAdministrativa } from '@/shared/pwa/deposito-indexeddb';

function suscribir(avisar) {
  window.addEventListener('online', avisar);
  window.addEventListener('offline', avisar);
  return () => { window.removeEventListener('online', avisar); window.removeEventListener('offline', avisar); };
}
export const useConexionOperativa = () => useSyncExternalStore(suscribir, () => navigator.onLine);
const etiquetas = { graduandos: 'Graduandos', colaboradores: 'Colaboradores', eventos: 'Eventos', proximos: 'Eventos próximos', ceremonias: 'Ceremonias', paquetes: 'Paquetes' };

export default function ConsultaAdministrativaLocal({ actorId, resumen }) {
  const conectado = useConexionOperativa();
  const [copia, mostrar] = useState(null);
  const [aviso, informar] = useState('');
  const [guardando, ocupar] = useState(false);
  const consultaActiva = useRef(null);
  useEffect(() => () => consultaActiva.current?.abort(), []);
  useEffect(() => {
    let vigente = true;
    if (conectado) return;
    const leer = () => void leerConsultaAdministrativa(actorId).then(datos => {
      if (vigente) mostrar(datos);
    }).catch(() => { if (vigente) mostrar(null); });
    leer();
    const intervalo = window.setInterval(leer, 15000);
    return () => { vigente = false; window.clearInterval(intervalo); };
  }, [actorId, conectado]);

  async function guardar() {
    const control = new AbortController();
    consultaActiva.current = control;
    ocupar(true);
    informar('');
    try {
      const signal = AbortSignal.any([control.signal, AbortSignal.timeout(15000)]);
      const identidad = await consultarSesion(signal);
      if (identidad.id !== actorId || identidad.cambio_clave_pendiente || !identidad.roles.includes('administrador')) throw new Error();
      const [agenda, paquetes] = await Promise.all([
        consultarEventos(1, signal, { vista: 'activa' }),
        listarPaquetes(1, { estado: 'activo' }, signal),
      ]);
      if (signal.aborted) return;
      await guardarConsultaAdministrativa(actorId, resumen, agenda.eventos, paquetes.data);
      informar('Consulta guardada en este dispositivo.');
    } catch { informar('No se pudo guardar la consulta. Revisa la conexión.'); }
    finally { if (consultaActiva.current === control) consultaActiva.current = null; ocupar(false); }
  }

  if (conectado) return <div><Button variant="outline" type="button" disabled={!resumen || guardando} onClick={guardar}>
    {guardando ? 'Guardando…' : 'Preparar consulta sin conexión'}
  </Button>{aviso && <p role="status">{aviso}</p>}</div>;

  return <section className="space-y-3"><h1 className="font-heading text-xl font-semibold">Consulta sin conexión</h1>
    {!copia && <p>Conéctate para preparar una copia autorizada.</p>}
    {copia && <p>Copia del {new Date(copia.sincronizadaEn).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}
      {copia.vencida ? ' · Vencida' : ' · Datos guardados'}</p>}
    {copia && !copia.vencida && <>
      <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(copia.datos).map(([clave, dato]) =>
        <div key={clave} className="rounded-lg border p-3"><dt>{etiquetas[clave]}</dt><dd>{dato}</dd></div>)}</dl>
      <h2 className="font-semibold">Programación básica guardada</h2>
      {copia.agenda?.map((evento, i) => <p key={i}>{evento.fecha} · {evento.institucion} · {evento.sede} · {evento.ceremonias} ceremonias</p>)}
      <h2 className="font-semibold">Catálogo guardado</h2>
      {copia.catalogo?.map(paquete => <p key={paquete.referencia}>{paquete.nombre} · {formatoCOP(String(paquete.precio))}</p>)}
    </>}
  </section>;
}
