import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { consultarSesion, ErrorSesion, leerCsrf, solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { opcionesConsultaFinanciera } from './consultas-finanzas';
import { fasesOcupadas, invalidarFinanzas, useIntencionesFinancieras, verificarCuenta } from './intenciones-financieras';

export const camposPago = ['fecha_pago', 'medio', 'referencia'];

const constancia = z.object({ data: z.object({
  gasto_id: z.string().uuid(), fecha_pago: z.string().date(), confirmado_por: z.number().int().positive(),
  confirmado_en: z.string(), importe_cop: z.string().regex(/^\d+$/), revision: z.number().int().positive(),
  medio: z.string().nullable(), referencia: z.string().nullable(),
  concepto: z.string().optional(), categoria: z.string().optional(), confirmador: z.string().optional(),
}) });

const mensajes = {
  incierto: 'No pudimos comprobar el resultado del pago. Verifica el movimiento antes de intentar registrarlo nuevamente.',
  interrumpido: 'Se interrumpió la conexión antes del envío. El pago no se registró. Revisa los datos e intenta nuevamente.',
  reintentar: 'El gasto sigue pendiente con los mismos datos. Si coinciden con el pago realizado, puedes intentar el registro nuevamente. Si el primer intento llegó, no se registrará dos veces.',
  recuperable: 'El gasto ya no figura entre los pendientes. Repetir el mismo registro envía otra vez la operación: completa el pago si no había llegado, o devuelve la misma constancia si ya se guardó. No crea otro pago.',
  ajeno: 'El gasto ya no figura entre los pendientes. Pudo registrarse en otra sesión o anularse en Administración. Solicita a Administración que lo verifique antes de continuar.',
  cambio: 'Comprueba el importe vigente antes de continuar. Conservamos los datos del formulario.',
  sinGastos: 'Gastos no está disponible en este momento. Verifica el movimiento antes de intentar registrarlo nuevamente.',
  espera: 'Hay muchas solicitudes. Espera antes de consultar el gasto.',
  acceso: 'Revisa tu acceso a Finanzas. El pago no se registró.',
};

/** Cuerpo normalizado igual que Laravel: textos recortados y opcionales vacíos como null. */
export function contenidoPago(revision, valores) {
  const texto = valor => (valor ?? '').trim() || null;
  return { revision, fecha_pago: (valores.fecha_pago ?? '').trim(), medio: texto(valores.medio), referencia: texto(valores.referencia) };
}

const mismoContenido = (a, b) => camposPago.concat('revision').every(campo => a?.[campo] === b?.[campo]);

/**
 * Registro de pago de gasto con intención en memoria por cuenta y gasto.
 * La desaparición de pendientes no prueba el pago. Solo la respuesta del servidor acredita la constancia.
 */
export function usePagoGasto(actorId, revocada) {
  const { estados, alcance, reservar } = useIntencionesFinancieras(actorId, revocada);
  const cache = useQueryClient();
  const { comprobar } = useSesion();

  function estado(gastoId) {
    return estados.current.get(gastoId);
  }

  function olvidar(gastoId) {
    const previa = estados.current.get(gastoId);
    if (previa && (previa.fase === 'volver-a-cotejar' || (!previa.enviada && !fasesOcupadas.includes(previa.fase)))) {
      estados.current.delete(gastoId);
    }
  }

  async function actuar(gasto, accion, contenido) {
    if (!alcance.current || !navigator.onLine || gasto.propio) return;
    const previa = estados.current.get(gasto.id);
    if (fasesOcupadas.includes(previa?.fase) || previa?.hasta > Date.now()) return;
    const permitida = {
      nueva: [undefined, 'interrumpido', 'rechazado', 'volver-a-cotejar'],
      reintentar: ['reintentar'], consultar: ['incierto'], recuperar: ['ausente', 'reintentar', 'incierto'],
    }[accion];
    // Recuperar repite la misma intención ya enviada cuando el gasto dejó de figurar entre los pendientes.
    if (!permitida?.includes(previa?.fase) || (accion === 'recuperar' && (previa.final || !previa.enviada))) return;
    const reutilizar = accion !== 'nueva' || (previa?.fase === 'interrumpido' && mismoContenido(previa.cuerpo, contenido));
    const cuerpo = reutilizar ? previa.cuerpo : { ...contenido, operation_id: crypto.randomUUID() };
    // Una intención que ya salió del navegador solo admite lectura o el mismo envío hasta conocer su resultado.
    const yaEnviada = reutilizar && Boolean(previa?.enviada);
    const reserva = reservar(gasto.id, cuerpo, accion === 'consultar' ? 'consultando' : 'enviando');
    const { sigue, senal } = reserva;
    let enviado = false;
    let respondido = false;
    const cambiar = (fase, extra = {}) => reserva.cambiar(fase, { enviada: yaEnviada || enviado, ...extra });
    cambiar(accion === 'consultar' ? 'consultando' : 'enviando');
    const lectura = opcionesConsultaFinanciera(actorId, 'gastos/pendientes', { gasto: gasto.id });

    async function verificar() {
      verificarCuenta(await consultarSesion(senal()), actorId);
      if (!sigue() || !navigator.onLine) throw new ErrorSesion(0);
    }
    async function releer({ rechazado = false } = {}) {
      await verificar();
      await cache.cancelQueries({ queryKey: lectura.queryKey, exact: true });
      const respuesta = await lectura.queryFn({ signal: senal() });
      if (!sigue()) return;
      cache.setQueryData(lectura.queryKey, respuesta);
      if (respuesta.disponible === false) return cambiar('incierto', { mensaje: mensajes.sinGastos });
      const vigente = respuesta.data[0];
      if (!vigente) {
        // Un rechazo explícito demuestra que esta intención no escribió el pago.
        return cambiar('ausente', rechazado ? { final: true, mensaje: mensajes.ajeno } : { mensaje: mensajes.recuperable });
      }
      if (vigente.revision !== cuerpo.revision || rechazado) return cambiar('volver-a-cotejar', { vigente, mensaje: mensajes.cambio });
      cambiar('reintentar', { mensaje: mensajes.reintentar });
    }

    try {
      if (accion === 'consultar') {
        await releer();
        return;
      }
      await solicitar('/sanctum/csrf-cookie', senal());
      const csrf = leerCsrf();
      await verificar();
      enviado = true;
      const respuesta = await solicitar('/api/comercial/gastos/' + gasto.id + '/pago?cuenta_finanzas=' + actorId,
        senal(), cuerpo, camposPago, csrf);
      const { data } = constancia.parse(await respuesta.json());
      if (!sigue()) return;
      if (data.gasto_id !== gasto.id || data.confirmado_por !== actorId) throw new ErrorSesion(502);
      respondido = true;
      // Una respuesta tardía solo se presenta si la sesión sigue siendo la de quien registró.
      await verificar();
      cambiar('pagado', { constancia: data });
      invalidarFinanzas(cache, actorId);
    } catch (error) {
      if (!sigue()) return;
      const codigo = error instanceof ErrorSesion ? error.estado : 502;
      if ([401, 403, 419].includes(codigo)) void comprobar();
      if (respondido) {
        invalidarFinanzas(cache, actorId);
        return cambiar('incierto', { mensaje: 'La sesión cambió antes de mostrar la constancia. Ingresa con la cuenta que registró el pago y consulta su estado.' });
      }
      if (!enviado && !yaEnviada) {
        return cambiar(accion === 'consultar' ? 'incierto' : 'interrumpido', {
          mensaje: accion === 'consultar' ? mensajes.incierto : mensajes.interrumpido,
        });
      }
      if (!enviado) return cambiar(previa.fase === 'ausente' ? 'ausente' : 'incierto', { mensaje: previa.mensaje ?? mensajes.incierto });
      if (codigo === 429) {
        return cambiar('incierto', { mensaje: mensajes.espera, hasta: Date.now() + Math.min(error.espera ?? 60, 3600) * 1000 });
      }
      if (!yaEnviada && codigo === 422) {
        return cambiar('rechazado', { enviada: false, campos: error.campos, mensaje: error.campos.length
          ? 'Revisa los datos marcados. El pago no se registró.' : 'No se aceptó la solicitud. Vuelve a cotejar el gasto. El pago no se registró.' });
      }
      if (!yaEnviada && codigo === 403) return cambiar('rechazado', { enviada: false, campos: [], mensaje: mensajes.acceso });
      cambiar('consultando');
      try {
        // Con el mismo identificador, 409 y 404 prueban que esta intención no escribió. El resto puede haber escrito.
        await releer({ rechazado: [404, 409].includes(codigo) });
      } catch (lecturaFallida) {
        if (!sigue()) return;
        if ([401, 403, 419].includes(lecturaFallida.estado)) void comprobar();
        cambiar(accion === 'recuperar' ? 'ausente' : 'incierto', { mensaje: mensajes.incierto });
      }
    }
  }

  return { actuar, estado, olvidar };
}
