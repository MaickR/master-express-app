import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { opcionesConsultaFinanciera } from './consultas-finanzas';

const ocupadas = ['enviando', 'consultando'];

function verificarCuenta(sesion, actorId) {
  if (sesion.id !== actorId || sesion.cambio_clave_pendiente || !sesion.roles.includes('finanzas')) {
    throw new ErrorSesion(403);
  }
}

export function useConfirmacionRecaudo(actorId, revocada) {
  const estados = useRef(new Map());
  const alcance = useRef(null);
  const [, actualizar] = useReducer(n => n + 1, 0);
  const cache = useQueryClient();
  const { comprobar } = useSesion();
  useLayoutEffect(() => {
    alcance.current = revocada ? null : new AbortController();
    return () => {
      alcance.current?.abort();
      alcance.current = null;
      estados.current.clear();
    };
  }, [actorId, revocada]);

  // El plazo solo habilita una lectura manual. Nunca programa un POST.
  const espera = Math.min(...Array.from(estados.current.values(), e => e.hasta ?? Infinity)
    .filter(hasta => hasta > Date.now()));
  useEffect(() => {
    if (espera === Infinity) return;
    const timer = setTimeout(actualizar, Math.max(0, espera - Date.now()));
    return () => clearTimeout(timer);
  }, [espera]);

  function invalidar() {
    for (const recurso of ['comercial', 'conciliacion', 'informe-autoritativo']) {
      void cache.invalidateQueries({ queryKey: [recurso, actorId] });
    }
  }

  async function actuar(venta, recibo, accion) {
    const autorizacion = alcance.current;
    if (!autorizacion || !navigator.onLine || recibo.confirmado_en || recibo.registrado_por === actorId) return;
    const clave = venta.id + '/' + recibo.id;
    const previa = estados.current.get(clave);
    if (ocupadas.includes(previa?.fase) || previa?.hasta > Date.now()) return;
    if ((accion === 'nueva' && previa?.fase !== undefined && previa.fase !== 'volver-a-cotejar') ||
        (accion === 'reintentar' && previa?.fase !== 'reintentar') ||
        (accion === 'consultar' && previa?.fase !== 'incierto')) return;
    const cuerpo = accion === 'nueva' ? { operation_id: crypto.randomUUID() } : previa.cuerpo;
    const faseInicial = accion === 'consultar' ? 'consultando' : 'enviando';
    const sigue = () => alcance.current === autorizacion && !autorizacion.signal.aborted;
    function cambiar(fase, extra = {}) {
      if (!sigue()) return;
      estados.current.set(clave, { fase, cuerpo, ...extra });
      actualizar();
    }

    // Se reserva antes del primer await, incluso si el diálogo todavía no se ha desmontado.
    cambiar(faseInicial);
    const recurso = 'ventas/' + venta.id;
    const filtros = { historial: 1, abono_id: recibo.id };
    const lectura = opcionesConsultaFinanciera(actorId, recurso, filtros);
    function senal() {
      return AbortSignal.any([autorizacion.signal, AbortSignal.timeout(15000)]);
    }
    async function verificar() {
      verificarCuenta(await consultarSesion(senal()), actorId);
      if (!sigue() || !navigator.onLine) throw new ErrorSesion(0);
    }
    async function releer(conflicto = false) {
      await verificar();
      await cache.cancelQueries({ queryKey: lectura.queryKey, exact: true });
      const ficha = await lectura.queryFn({ signal: senal() });
      if (!sigue()) return;
      const oficial = ficha.recibos.data[0];
      cache.setQueryData(lectura.queryKey, ficha);
      if (oficial.confirmado_en) {
        cambiar('confirmado');
        invalidar();
      } else if (conflicto) {
        cambiar('volver-a-cotejar', { mensaje: 'El recibo sigue pendiente. Vuelve a cotejarlo antes de confirmar.' });
      } else {
        cambiar(accion === 'consultar' ? 'reintentar' : 'incierto');
      }
    }

    let enviado = false;
    let intentoLeer = accion === 'consultar';
    try {
      if (intentoLeer) {
        await releer();
        return;
      }
      await solicitar('/sanctum/csrf-cookie', senal());
      const csrf = leerCsrf();
      await verificar();
      enviado = true;
      await solicitar('/api/comercial/' + recurso + '/abonos/' + recibo.id + '/confirmacion?cuenta_finanzas=' + actorId,
        senal(), cuerpo, [], csrf);
      cambiar('consultando');
      intentoLeer = true;
      await releer();
    } catch (error) {
      if (!sigue()) return;
      const codigo = error.estado;
      if ([401, 403, 419].includes(codigo)) void comprobar();
      if ([403, 404, 409].includes(codigo) && enviado && !intentoLeer) {
        cambiar('consultando');
        try {
          await releer(codigo === 409);
          return;
        } catch (lecturaFallida) {
          if (!sigue()) return;
          if ([401, 403, 419].includes(lecturaFallida.estado)) void comprobar();
        }
      }
      const mensajes = {
        401: 'Vuelve a ingresar para consultar el recibo.',
        403: 'Revisa tu acceso a Finanzas y consulta el recibo.',
        404: 'El recibo ya no está disponible en esta venta.',
        409: 'El recibo cambió. Consulta su estado antes de continuar.',
        419: 'La protección de la sesión venció. Consulta el recibo antes de continuar.',
        422: 'No se aceptó la solicitud. Vuelve a cotejar el recibo.',
        429: 'Hay muchas solicitudes. Espera antes de consultar el recibo.',
      };
      if (codigo === 422 && enviado && !intentoLeer && !previa) {
        cambiar('volver-a-cotejar', { mensaje: mensajes[422] });
      } else {
        cambiar('incierto', {
          mensaje: mensajes[codigo] ?? (enviado || previa
            ? 'No pudimos comprobar el resultado. Consulta el recibo antes de intentar nuevamente.'
            : 'Se interrumpió la conexión antes del envío. Consulta el recibo para continuar.'),
          hasta: codigo === 429 ? Date.now() + Math.min(error.espera ?? 60, 3600) * 1000 : undefined,
        });
      }
      if (codigo === 404) invalidar();
    }
  }

  return { actuar, estado: (venta, recibo) => estados.current.get(venta.id + '/' + recibo.id) };
}
