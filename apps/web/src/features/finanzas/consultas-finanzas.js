import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { paneles } from '@/features/acceso/destinos';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';

const pesos = z.string().regex(/^\d+$/);
const cantidad = z.number().int().nonnegative();
const esquemaPanel = z.object({
  hoy: z.string().date(), zona: z.literal('America/Bogota'), generado_en: z.string().datetime({ offset: true }),
  recibos: z.object({ cantidad, por_verificar_cop: pesos, atrasados: cantidad, atrasados_cop: pesos, por_corregir: cantidad, por_corregir_cop: pesos }),
  cartera: z.object({ pendientes: cantidad, saldo_cop: pesos, canceladas: cantidad, saldo_cancelado_cop: pesos }),
  hoy_actividad: z.object({ vendido_cop: pesos, recaudado_cop: pesos }),
  gastos: z.discriminatedUnion('disponible', [
    z.object({ disponible: z.literal(false) }),
    z.object({ disponible: z.literal(true), pendientes: cantidad, pendiente_cop: pesos, resultado_caja_cop: z.string().regex(/^-?\d+$/) }),
  ]),
});

const abono = z.object({
  id: z.string().uuid(), importe_cop: pesos, serie: z.string(), referencia_fisica: z.string(),
  confirmado_en: z.string().nullable(), created_at: z.string(), medio: z.string(),
  vendedor: z.string().nullish(), folio: z.string().nullish(), novedad: z.string().nullish(), parte: cantidad.nullish(), partes: cantidad.nullish(),
});
const venta = z.object({
  id: z.string().uuid(), folio: z.string().nullish(), precio_cop: pesos, saldo_cop: pesos, por_verificar_cop: pesos, abonado_cop: pesos, recaudado_cop: pesos, cancelada: z.boolean(), origen: z.enum(['vendedor', 'portal']),
  pago_reportado: z.object({ cantidad, importe_cop: pesos }).nullish(),
  lineas: z.array(z.object({ nombre_paquete: z.string() })).nonempty(),
});
const porVendedor = z.object({ data: z.array(z.object({ vendedor_id: cantidad, vendedor: z.string(), medio: z.string(), recibos: cantidad, importe_cop: pesos, desde: z.string() })) });
const pagina = fila => z.object({ current_page: cantidad, last_page: cantidad, total: cantidad, data: z.array(fila) });
const detalle = venta.extend({
  maximo_cop: pesos,
  recibos: pagina(abono.extend({ registrado_por: cantidad, registrador: z.string() })),
});

const gastoPendiente = z.object({
  id: z.string().uuid(), concepto: z.string(), categoria: z.string(), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  importe_cop: pesos, revision: z.number().int().positive(), propio: z.boolean(), descripcion: z.string().nullable(),
  registrado_por: z.string().nullable(), ceremonia: z.string().nullable(), graduacion: z.string().nullable(), graduacion_fecha: z.string().nullable(),
});
const pendientes = z.union([z.object({ disponible: z.literal(false) }),
  pagina(gastoPendiente).extend({ from: cantidad.nullable(), to: cantidad.nullable() })]);
const pagoPropio = z.object({
  id: z.string().uuid(), concepto: z.string(), categoria: z.string(), importe_cop: pesos,
  fecha_pago: z.string(), confirmado_en: z.string(), medio: z.string().nullable(), referencia: z.string().nullable(),
  confirmador: z.string(),
});
const propios = z.union([z.object({ disponible: z.literal(false) }), pagina(pagoPropio)]);

function validarRespuesta(recurso, filtros, datos) {
  if (recurso === 'panel-finanzas') return esquemaPanel.parse(datos);
  if (recurso === 'gastos/pendientes') {
    pendientes.parse(datos);
    if (filtros.gasto && datos.disponible !== false && (datos.data.length > 1 || (datos.data[0] && datos.data[0].id !== filtros.gasto))) {
      throw new Error('El gasto no corresponde a la selección.');
    }
    return datos;
  }
  if (recurso === 'gastos/propios') {
    propios.parse(datos);
    if (filtros.gasto && datos.disponible !== false && datos.data.some(fila => fila.id !== filtros.gasto)) {
      throw new Error('La constancia no corresponde a la selección.');
    }
    return datos;
  }
  if (recurso === 'recaudos/por-vendedor') return porVendedor.parse(datos);
  if (recurso === 'recibos') pagina(abono.extend({ venta_id: z.string().uuid() })).parse(datos);
  else if (recurso === 'ventas') pagina(venta).parse(datos);
  else {
    detalle.parse(datos);
    // Ante una respuesta incompatible nunca ofrecer la confirmación de otro movimiento.
    if (recurso !== 'ventas/' + datos.id || (filtros.abono_id && (datos.recibos.data.length !== 1 ||
        datos.recibos.data[0].id !== filtros.abono_id))) throw new Error('El detalle no corresponde a la selección.');
  }
  return datos;
}

export function opcionesConsultaFinanciera(actorId, recurso, filtros, habilitada = true) {
  return {
    queryKey: ['comercial', actorId, 'finanzas', recurso, filtros, habilitada],
    queryFn: async ({ signal }) => {
      const parametros = new URLSearchParams({ ...filtros, cuenta_finanzas: actorId });
      const respuesta = await solicitar('/api/comercial/' + recurso + '?' + parametros, signal);
      return validarRespuesta(recurso, filtros, await respuesta.json());
    },
  };
}

export function useConsultaFinanciera(actorId, recurso, filtros, habilitada = true) {
  const { comprobar } = useSesion();
  const [esperando, esperar] = useState(false);
  const consulta = useQuery({
    ...opcionesConsultaFinanciera(actorId, recurso, filtros, habilitada),
    enabled: habilitada && !esperando, retry: false, gcTime: 0, refetchInterval: 20000,
    refetchOnWindowFocus: 'always', refetchOnReconnect: 'always',
  });
  const denegada = [401, 403, 419].includes(consulta.error?.estado);
  useEffect(() => {
    if (denegada) void comprobar();
  }, [denegada, comprobar]);
  useEffect(() => {
    if (consulta.error?.estado !== 429) return;
    esperar(true);
    const fin = setTimeout(() => esperar(false), (consulta.error.espera ?? 60) * 1000);
    return () => { clearTimeout(fin); esperar(false); };
  }, [consulta.error]);
  return { ...consulta, esperando };
}

export function rutaFinanzas(vista, filtros = {}) {
  const parametros = new URLSearchParams();
  if (vista !== 'panel') parametros.set('vista', vista);
  for (const nombre of ['estado', 'atencion', 'desde', 'hasta', 'page', 'informe', 'foco', 'lista', 'buscar', 'medio']) {
    if (filtros[nombre]) parametros.set(nombre, filtros[nombre]);
  }
  return paneles.finanzas.ruta + (parametros.size ? '?' + parametros : '');
}

function filtrosPublicos(params, vista) {
  const filtros = {};
  for (const campo of ['desde', 'hasta']) {
    if (z.string().date().safeParse(params.get(campo)).success) filtros[campo] = params.get(campo);
  }
  const pagina = Number(params.get('page'));
  if (Number.isInteger(pagina) && pagina > 1 && pagina <= 1000000) filtros.page = pagina;
  if (vista === 'recaudos') filtros.estado = ['confirmado', 'historial', 'por-corregir'].includes(params.get('estado')) ? params.get('estado') : 'por-verificar';
  if (vista === 'recaudos' && params.get('medio') && params.get('medio').length <= 50) filtros.medio = params.get('medio');
  if (vista === 'gastos') {
    if (params.get('lista') === 'propios') filtros.lista = 'propios';
    const buscar = params.get('buscar');
    if (buscar && buscar.length <= 150) filtros.buscar = buscar;
  }
  const atencion = params.get('atencion');
  if (vista === 'ventas' && ['saldo-pendiente', 'abonos-por-confirmar', 'pagada', 'en-canceladas', 'anuladas'].includes(atencion)) filtros.atencion = atencion;
  return filtros;
}

// Solo el identificador opaco de la entrada llega al historial del navegador.
// La sesión limpia el cliente de consultas al salir, perder roles o cambiar de cuenta.
export function useNavegacionFinanciera(actorId) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const cliente = useQueryClient();
  const params = new URLSearchParams(ubicacion.search);
  const vista = ['ventas', 'recaudos', 'pagos', 'gastos', 'conciliacion'].includes(params.get('vista')) ? params.get('vista') : 'panel';
  const clave = ubicacion.state?.finanzas ?? ubicacion.key;
  const llave = id => ['contexto-finanzas', actorId, id];
  const contexto = cliente.getQueryData(llave(clave));
  const filtros = contexto?.filtros ?? filtrosPublicos(params, vista);
  const perdido = !contexto && !!ubicacion.state?.finanzas;
  if (perdido) delete filtros.page;
  const seleccion = contexto?.seleccion;
  const informe = vista === 'ventas' && params.get('informe') === '1';

  function guardar(cambios) {
    cliente.setQueryData(llave(clave), { ...contexto, filtros, ...cambios });
  }
  function cambiar(nuevos, cambios = {}) {
    guardar({ filtros: nuevos, retorno: null, ...cambios });
    navegar(rutaFinanzas(vista, nuevos), { replace: true, state: { finanzas: clave } });
  }
  function abrir(destino, detalle, activador, archivo = false) {
    guardar({ retorno: { activador, y: window.scrollY } });
    const id = crypto.randomUUID();
    const fechas = archivo ? { desde: filtros.desde, hasta: filtros.hasta, informe: 1 } : {};
    const omitidos = archivo ? Object.keys(filtros).filter(campo => ['buscar', 'vendedor', 'atencion', 'folio'].includes(campo)) : [];
    cliente.setQueryData(llave(id), { seleccion: detalle, confirmados: filtros.estado === 'confirmado', origen: seleccion?.abono ? 'recibo' : vista, filtros: fechas, omitidos });
    navegar(rutaFinanzas(destino, fechas), { state: { finanzas: id } });
  }
  function volver() {
    if (contexto?.origen) navegar(-1);
    else navegar(rutaFinanzas(vista), { replace: true });
  }
  const fechaCorte = params.get('foco');
  return { actorId, vista, filtros, contexto, seleccion, informe, perdido, clave, fechaCorte,
    cambiar, abrir, volver, ir: destino => navegar(rutaFinanzas(destino)), guardar };
}
