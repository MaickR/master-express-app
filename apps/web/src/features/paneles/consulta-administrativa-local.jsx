import { useCallback, useEffect, useRef, useState } from 'react';
import { consultarEventos } from '@/features/ceremonias/cliente-eventos';
import { listarPaquetes } from '@/features/ventas/cliente-paquetes';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { consultarSesion } from '@/features/acceso/cliente-sesion';
import { guardarConsultaAdministrativa, leerConsultaAdministrativa } from '@/shared/pwa/deposito-indexeddb';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';

const etiquetas = { graduandos: 'Graduandos', colaboradores: 'Colaboradores', eventos: 'Eventos', proximos: 'Eventos próximos', ceremonias: 'Ceremonias', paquetes: 'Paquetes' };
const INTERVALO_ACTUALIZACION = 6 * 60 * 60 * 1000;
const INTERVALO_REINTENTO = 15 * 60 * 1000;

export function useCopiaAdministrativa(actorId, conectado, resumen) {
  const [lectura, mostrar] = useState();
  const [fallo, informar] = useState(false);
  const [guardando, ocupar] = useState(false);
  const consultaActiva = useRef(null);
  const ultimoIntento = useRef(0);
  const copia = lectura?.actorId === actorId ? lectura.copia : undefined;

  useEffect(() => {
    ultimoIntento.current = 0;
    return () => consultaActiva.current?.abort();
  }, [actorId]);
  useEffect(() => {
    let vigente = true;
    const leer = () => void leerConsultaAdministrativa(actorId).catch(() => null).then(datos => {
      if (vigente) mostrar({ actorId, copia: datos });
    });
    leer();
    const intervalo = window.setInterval(leer, conectado ? 60000 : 15000);
    return () => { vigente = false; window.clearInterval(intervalo); };
  }, [actorId, conectado]);

  const guardar = useCallback(async () => {
    if (!resumen || !conectado || consultaActiva.current) return;
    ultimoIntento.current = Date.now();
    const control = new AbortController();
    consultaActiva.current = control;
    ocupar(true);
    informar(false);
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
      const copiaActualizada = await leerConsultaAdministrativa(actorId);
      if (!control.signal.aborted) mostrar({ actorId, copia: copiaActualizada });
    } catch { if (!control.signal.aborted) informar(true); }
    finally { if (consultaActiva.current === control) consultaActiva.current = null; ocupar(false); }
  }, [actorId, conectado, resumen]);

  useEffect(() => {
    if (copia === undefined || !conectado || !resumen || guardando) return;
    const vencidaParaRenovar = !copia || Date.now() - copia.sincronizadaEn >= INTERVALO_ACTUALIZACION;
    if (vencidaParaRenovar && Date.now() - ultimoIntento.current >= INTERVALO_REINTENTO) void guardar();
  }, [copia, conectado, resumen, guardando, guardar]);

  return { copia, guardando, fallo, guardar, disponible: Boolean(resumen) };
}

export default function ConsultaAdministrativaLocal({ copia }) {
  return <section className="space-y-3"><h1 className="font-heading text-xl font-semibold">Consulta sin conexión</h1>
    {!copia && <p>La copia se prepara automáticamente cuando Laravel está disponible.</p>}
    {copia && <p>Copia del {fechaColombiana(copia.sincronizadaEn)}
      {copia.vencida ? ' · Vencida' : ' · Datos guardados'}</p>}
    {copia && !copia.vencida && <>
      <dl className="grid gap-2 sm:grid-cols-2">{Object.entries(copia.datos).map(([clave, dato]) =>
        <div key={clave} className="rounded-lg border p-3"><dt>{etiquetas[clave]}</dt><dd>{dato}</dd></div>)}</dl>
      <h2 className="font-semibold">Programación básica guardada</h2>
      {copia.agenda?.map((evento, i) => <p key={i}>{fechaColombiana(evento.fecha)} · {evento.institucion} · {evento.sede} · {evento.ceremonias} ceremonias</p>)}
      <h2 className="font-semibold">Catálogo guardado</h2>
      {copia.catalogo?.map(paquete => <p key={paquete.referencia}>{paquete.nombre} · {formatoCOP(String(paquete.precio))}</p>)}
    </>}
  </section>;
}
