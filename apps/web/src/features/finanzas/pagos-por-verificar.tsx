import { useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Banknote, Check, ChevronRight, CircleCheck, Clock, FileQuestion, Landmark, X } from 'lucide-react';
import { z } from 'zod';
import type { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { ComprobantePrivado } from '@/features/graduandos/imagenes';
import { MEDIOS } from '@/features/graduandos/compras-contrato';
import { Volver } from '@/features/graduandos/portal-comun';
import { fechaLarga } from '@/features/institucion/fechas';
import { accesoPerdido, enviar, leer, parametros, useEnvio } from '@/features/institucion/peticiones-http';
import { AccionesEnvio, Aviso, AyudaModulo, Boton, CampoTexto, CampoValor, Confirmacion, Dialogo, EstadoConsulta, Fila, Opciones, SelectorVistas, Vacio } from '@/features/institucion/piezas';
import { Filtros, Tarjeta } from '@/features/institucion/portal-comun';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { Metrica as MetricaJs } from '@/shared/components/metrica';
import { Paginador } from '@/shared/components/paginador';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from './cliente-gastos';

const RUTA = '/api/comercial/pagos-reportados';
export const CLAVE_PAGOS = 'pagos-reportados';
const Metrica = MetricaJs as unknown as React.ComponentType<{ etiqueta: string; valor: string | number; icono?: typeof Check; className?: string }>;
const pesos = z.string().regex(/^\d+$/);
const resumen = z.object({
  id: z.number().int(), valor_cop: pesos, graduando: z.string(), folio: z.string(), medio: z.enum(['qr', 'transferencia', 'consignacion', 'enlace']), comprobante: z.string(),
  estado: z.enum(['en_verificacion', 'falta_dato', 'confirmado', 'no_llego']), resolucion: z.enum(['llego', 'ya_registrado', 'no_llego']).nullable(),
  excedente_cop: pesos, enviado_en: z.string(), resuelto_en: z.string().nullable(),
});
type Resumen = z.infer<typeof resumen>;
const listado = z.object({
  data: z.array(resumen), current_page: z.number(), last_page: z.number(), total: z.number(), from: z.number().nullable(), to: z.number().nullable(),
  conteos: z.object({ por_verificar: z.number(), falta_dato: z.number(), resueltos: z.number() }), suman_cop: pesos, resueltos_hoy: z.number(),
});
const abono = z.object({ id: z.string(), folio: z.string(), fecha: z.string(), importe_cop: pesos, medio: z.string(), recibo: z.string(), confirmado: z.boolean(), registro: z.string().nullable(), unido: z.boolean() });
const ficha = z.object({ data: resumen.extend({
  celular: z.string().nullable(), quien_pago: z.string(), fecha_pago: z.string(), con_foto: z.boolean(), es_pdf: z.boolean(), revision: z.number().int(), motivo: z.string().nullable(), importe_visto_cop: pesos.nullable(),
  ceremonia: z.object({ nombre: z.string(), institucion: z.string(), fecha: z.string(), cancelada: z.boolean() }),
  compra: z.object({ es_pedido: z.boolean(), paquetes: z.array(z.string()), total_cop: pesos, pagado_cop: pesos, saldo_cop: pesos, maximo_cop: pesos, minimo_cop: pesos, falta_cop: pesos, origen: z.enum(['vendedor', 'portal']) }),
  abonos: z.array(abono), parecidos: z.array(z.object({ folio: z.string(), medio: z.string(), valor_cop: pesos, es: z.enum(['abono', 'aviso']) })),
}) });
type Ficha = z.infer<typeof ficha>['data'];
const respuesta = z.object({ data: z.object({ respuesta: z.string(), folio: z.string().optional(), registrado_cop: pesos.optional(), excedente_cop: pesos.optional(), falta_cop: pesos.optional(), abono_confirmado: z.boolean().optional() }) });
type Respuesta = z.infer<typeof respuesta>['data'];

/** Cuántos esperan respuesta. Sale en el Panel Principal. */
export function usePagosPorVerificar(actorId: number, activa = true) {
  return useQuery({
    queryKey: [CLAVE_PAGOS, actorId, 'por_verificar', '', 1], queryFn: ({ signal }) => leer(RUTA + '?vista=por_verificar', listado, signal), enabled: activa,
    retry: false, networkMode: 'always', refetchInterval: 20000, refetchOnWindowFocus: 'always',
  });
}

function EstadoPago({ pago }: { pago: Resumen }) {
  switch (pago.estado) {
    case 'en_verificacion': return <EstadoOperativo tono="info"><Clock aria-hidden="true" />En verificación</EstadoOperativo>;
    case 'falta_dato': return <EstadoOperativo tono="aviso"><FileQuestion aria-hidden="true" />Falta un dato</EstadoOperativo>;
    case 'confirmado': return <EstadoOperativo tono="exito"><Check aria-hidden="true" />{pago.resolucion === 'ya_registrado' ? 'Ya estaba registrado' : 'Confirmado'}</EstadoOperativo>;
    case 'no_llego': return <EstadoOperativo tono="error"><X aria-hidden="true" />No llegó</EstadoOperativo>;
  }
}

/** Con `soloLectura`, Administración mira los avisos y sus comprobantes. Solo Finanzas responde. */
export default function PagosPorVerificar({ actorId, soloLectura = false }: { actorId: number; soloLectura?: boolean }) {
  const [direccion, fijar] = useSearchParams();
  const pago = Number(direccion.get('pago'));
  const ir = (cambios: Record<string, string | number | undefined>) => fijar(new URLSearchParams(parametros({ ...(soloLectura ? { seccion: 'pagos-avisados' } : { vista: 'pagos' }), ...cambios })));
  const estado = ['falta_dato', 'resueltos'].includes(direccion.get('estado') ?? '') ? direccion.get('estado') as 'falta_dato' | 'resueltos' : 'por_verificar';
  const buscar = direccion.get('buscar') ?? '';
  const lista = { estado: estado === 'por_verificar' ? undefined : estado, buscar };
  return pago > 0 ? <Detalle key={pago} actorId={actorId} id={pago} soloLectura={soloLectura} volver={() => ir(lista)} abrir={id => ir({ ...lista, pago: id })} />
    : <Lista actorId={actorId} soloLectura={soloLectura} vista={estado} buscar={buscar} pagina={Math.max(1, Number(direccion.get('page')) || 1)} ir={ir} />;
}

function Lista({ actorId, soloLectura, vista, buscar, pagina, ir }: { actorId: number; soloLectura: boolean; vista: 'por_verificar' | 'falta_dato' | 'resueltos'; buscar: string; pagina: number; ir: (cambios: Record<string, string | number | undefined>) => void }) {
  const estado = vista === 'por_verificar' ? undefined : vista;
  const consulta = useQuery({
    queryKey: [CLAVE_PAGOS, actorId, vista, buscar, pagina], queryFn: ({ signal }) => leer(`${RUTA}?${parametros({ vista, buscar, page: pagina })}`, listado, signal),
    placeholderData: keepPreviousData, retry: false, networkMode: 'always', refetchInterval: 20000, refetchOnWindowFocus: 'always',
  });
  const datos = accesoPerdido(consulta.error) ? undefined : consulta.data;
  const filas = consulta.isPlaceholderData ? undefined : datos?.data;
  return <>
    {soloLectura ? <EncabezadoOperativo nivel={1} titulo="Pagos avisados" icono={Landmark} ayuda={<AyudaModulo id="pagos-avisados" />} descripcion="Lo que avisaron los graduandos y en qué va. Responde Finanzas." />
      : <EncabezadoOperativo nivel={1} titulo="Pagos por verificar" icono={Landmark} ayuda={<AyudaModulo id="pagos-por-verificar" />} descripcion="Búscalos en el banco. Solo cuenta el dinero que ya llegó." />}
    <EstadoConsulta consulta={consulta} cargando="Buscando los pagos que avisaron…" />
    {datos && <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metrica etiqueta="Por verificar" valor={datos.conteos.por_verificar} /><Metrica etiqueta="Resueltos hoy" valor={datos.resueltos_hoy} className="sm:order-last" />
        <Metrica etiqueta="Suman" valor={formatoCOP(datos.suman_cop)} className="col-span-2 sm:col-span-1" />
      </div>
      <SelectorVistas etiqueta="Estado de los pagos" actual={vista} alElegir={id => ir({ estado: id === 'por_verificar' ? undefined : id, buscar })} opciones={[
        { id: 'por_verificar', nombre: 'Por verificar', icono: Clock, cantidad: datos.conteos.por_verificar },
        { id: 'falta_dato', nombre: 'Falta un dato', icono: FileQuestion, cantidad: datos.conteos.falta_dato },
        { id: 'resueltos', nombre: 'Resueltos', icono: CircleCheck, cantidad: datos.conteos.resueltos },
      ]} />
      <Filtros key={vista} etiqueta="Buscar pagos" buscar="Buscar" indicacion="Busca por nombre, compra o comprobante" valorBuscar={buscar} aplicados={0} alCambiar={valores => ir({ estado, buscar: valores.buscar })} />
      {!filas ? <p role="status" className="text-base text-muted-foreground">Buscando…</p>
        : filas.length === 0 ? <Vacio icono={Banknote} titulo={buscar ? 'Nada coincide con esa búsqueda' : { por_verificar: 'No hay pagos por verificar', falta_dato: 'Nadie tiene un dato pendiente', resueltos: 'Todavía no hay pagos resueltos' }[vista]}>
          {!buscar && vista === 'por_verificar' && 'Cuando un graduando avise que pagó, lo verás aquí.'}</Vacio>
          : <ul className="grid gap-3">{filas.map(fila => <li key={fila.id}>
            <button type="button" onClick={() => ir({ estado, buscar, pago: fila.id })} className="opcion-tarjeta grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg"><span className="tabular-nums">{formatoCOP(fila.valor_cop)}</span> · {fila.graduando}</strong>
                <span className="block text-base text-muted-foreground">{fila.folio} · {MEDIOS[fila.medio]} · Comprobante {fila.comprobante}</span>
                <span className="block text-base text-muted-foreground">Avisó el {fechaColombiana(fila.enviado_en)}{fila.excedente_cop !== '0' && ` · Sobran ${formatoCOP(fila.excedente_cop)}`}</span></span>
              {vista === 'por_verificar' && !soloLectura ? <span className="inline-flex items-center gap-1 text-base font-semibold text-[hsl(var(--interactivo))]">Revisar<ChevronRight aria-hidden="true" className="size-5" /></span> : <EstadoPago pago={fila} />}
            </button></li>)}</ul>}
      {filas && <Paginador pagina={datos.current_page} ultima={datos.last_page} desde={datos.from} hasta={datos.to} total={datos.total} cambiar={page => ir({ estado, buscar, page })} etiqueta="Páginas de pagos" />}
    </>}
  </>;
}

function Detalle({ actorId, id, soloLectura, volver, abrir }: { actorId: number; id: number; soloLectura: boolean; volver: () => void; abrir: (id: number) => void }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const consulta = useQuery({
    queryKey: [CLAVE_PAGOS, actorId, 'detalle', id], queryFn: ({ signal }) => leer(`${RUTA}/${id}`, ficha, signal),
    retry: false, networkMode: 'always', gcTime: 0, refetchInterval: 20000, refetchOnWindowFocus: 'always',
  });
  const pago = accesoPerdido(consulta.error) ? undefined : consulta.data?.data;
  const cola = usePagosPorVerificar(actorId, !soloLectura).data;
  const lugar = cola?.data.findIndex(uno => uno.id === id) ?? -1;
  const siguiente = cola?.data[lugar + 1] ?? (lugar > 0 ? cola?.data[0] : undefined);
  const listo = Boolean(pago);
  useEffect(() => { if (listo) { titulo.current?.focus(); window.scrollTo(0, 0); } }, [listo]);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2"><Volver alVolver={volver}>{soloLectura ? 'Pagos avisados' : 'Pagos por verificar'}</Volver>
      {!soloLectura && siguiente && siguiente.id !== id && <Boton variante="outline" onClick={() => abrir(siguiente.id)}>Siguiente pago<ChevronRight aria-hidden="true" /></Boton>}</div>
    <EstadoConsulta consulta={consulta} cargando="Abriendo el pago…" />
    {pago && <>
      <EncabezadoOperativo nivel={1} referencia={titulo} titulo={'Pago de ' + formatoCOP(pago.valor_cop)} descripcion={`${pago.graduando} · ${pago.folio}`} />
      {pago.ceremonia.cancelada && <Aviso tono="aviso">La ceremonia de esta compra fue cancelada. {!soloLectura && <span className="font-normal">Si el dinero llegó, regístralo igual: queda en su compra para resolver la devolución.</span>}</Aviso>}
      {pago.parecidos.length > 0 && <Aviso tono="aviso">Ese número de comprobante ya aparece en otro lugar: <span className="font-normal">{pago.parecidos.map(uno => `${uno.es === 'abono' ? 'pago' : 'aviso'} de ${formatoCOP(uno.valor_cop)} en ${uno.folio}, ${uno.medio}`).join('; ')}. Comprueba que no sea el mismo pago.</span></Aviso>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <LoReportado actorId={actorId} pago={pago} />
        <div className="grid min-w-0 gap-4">
          {!['en_verificacion', 'falta_dato'].includes(pago.estado) ? <Resuelto pago={pago} />
            : soloLectura ? <Aviso tono="info">Finanzas todavía no responde. <span className="font-normal">Solo Finanzas confirma si el dinero llegó.</span></Aviso> : <Responder key={pago.revision} actorId={actorId} pago={pago} volver={volver} />}
          <LaCompra pago={pago} />
        </div>
      </div>
    </>}
  </>;
}

const LoReportado = ({ actorId, pago }: { actorId: number; pago: Ficha }) => <Tarjeta>
  <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-heading text-xl font-semibold">Busca esto en el banco</h2><EstadoPago pago={pago} /></div>
  <dl className="grid grid-cols-2 gap-4">
    <Fila titulo="Valor"><strong className="font-heading text-xl tabular-nums">{formatoCOP(pago.valor_cop)}</strong></Fila><Fila titulo="Día del pago">{fechaLarga(pago.fecha_pago)}</Fila>
    <Fila titulo="Comprobante">{pago.comprobante}</Fila><Fila titulo="Cómo pagó">{MEDIOS[pago.medio]}</Fila>
    <Fila titulo="Quién pagó">{pago.quien_pago}</Fila><Fila titulo="Avisó el">{fechaColombiana(pago.enviado_en)}</Fila>
  </dl>
  {pago.motivo && <Aviso tono={pago.estado === 'no_llego' ? 'error' : 'aviso'}>{pago.estado === 'no_llego' ? 'Motivo: ' : 'Le pedimos: '}<span className="font-normal">{pago.motivo}</span></Aviso>}
  {pago.con_foto ? <ComprobantePrivado esPdf={pago.es_pdf} ruta={`${RUTA}/${pago.id}/comprobante`} clave={[actorId, pago.revision]} alt={'Foto del comprobante ' + pago.comprobante} className="max-h-[28rem] w-full" />
    : <p className="text-base text-muted-foreground">No agregó la foto del comprobante.</p>}
  <BotonWhatsApp celular={pago.celular} nombre={pago.graduando} etiqueta="Escribir por WhatsApp" className="min-h-12 text-base"
    texto={`Hola ${pago.graduando.split(' ')[0]}. Te escribimos de Master Express por el pago de ${formatoCOP(pago.valor_cop)} que avisaste, comprobante ${pago.comprobante}.\n${pago.estado === 'no_llego' ? 'No lo encontramos en el banco. ¿Nos envías otra vez el comprobante?' : pago.estado === 'confirmado' ? 'Ya lo confirmamos. Gracias.' : 'Lo estamos buscando en el banco. ¿Nos confirmas desde qué cuenta lo hiciste?'}`} />
</Tarjeta>;

function LaCompra({ pago }: { pago: Ficha }) {
  const { compra } = pago;
  return <Tarjeta>
    <div><h2 className="font-heading text-xl font-semibold">{compra.es_pedido ? 'El pedido' : 'La compra'}</h2>
      <p className="text-base">{compra.paquetes.join(' y ')}</p>
      <p className="text-base text-muted-foreground">{pago.ceremonia.institucion} · {pago.ceremonia.nombre}, {fechaLarga(pago.ceremonia.fecha)}</p></div>
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3">
      {([['Total', compra.total_cop], ['Pagó', compra.pagado_cop], ['Le falta', compra.saldo_cop]] as const).map(([nombre, valor], indice) =>
        <div key={nombre} className={'bg-card p-3 ' + (indice === 0 ? 'col-span-2 sm:col-span-1' : '')}><dt className="text-base text-muted-foreground">{nombre}</dt><dd className="font-heading text-lg font-bold tabular-nums">{formatoCOP(valor)}</dd></div>)}
    </dl>
    {compra.es_pedido && <p className="text-base">Al confirmar, el pedido se convierte en una venta del portal.</p>}
    {!compra.es_pedido && <p className="text-base">La vendió {compra.origen === 'portal' ? 'el portal' : 'un vendedor'}.</p>}
    {compra.falta_cop !== '0' && <Aviso tono="aviso">Lo que ha pagado no completa la mitad. <span className="font-normal">Faltan {formatoCOP(compra.falta_cop)}.</span></Aviso>}
    {!compra.es_pedido && compra.maximo_cop !== compra.saldo_cop && <p className="text-base">Tiene pagos sin confirmar. Todavía puede pagar <strong className="tabular-nums">{formatoCOP(compra.maximo_cop)}</strong>.</p>}
    <div className="grid gap-2"><h3 className="text-base font-semibold">{compra.es_pedido ? 'Pagos de sus otras compras' : 'Pagos que ya tiene'}</h3>
      {pago.abonos.length === 0 ? <p className="text-base text-muted-foreground">Todavía no tiene pagos.</p>
        : <ul className="divide-y divide-border">{pago.abonos.map(uno => <li key={uno.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-base tabular-nums">{formatoCOP(uno.importe_cop)}</strong>
            <span className="block text-base text-muted-foreground">{fechaLarga(uno.fecha)} · {uno.medio} · {uno.recibo}</span>
            <span className="block text-base text-muted-foreground">{compra.es_pedido ? uno.folio + ' · ' : ''}Registró {uno.registro ?? 'una cuenta anterior'}</span></span>
          {uno.confirmado ? <EstadoOperativo tono="exito"><Check aria-hidden="true" />Confirmado</EstadoOperativo> : <EstadoOperativo tono="aviso"><Clock aria-hidden="true" />Por confirmar</EstadoOperativo>}
        </li>)}</ul>}
      {pago.abonos.length > 0 && <p className="text-base text-muted-foreground">Revisa que el vendedor no lo haya registrado antes.</p>}
    </div>
  </Tarjeta>;
}

const Resuelto = ({ pago }: { pago: Ficha }) => <Tarjeta titulo="Respuesta">
  <p className="text-base">{pago.resolucion === 'llego' ? `Llegaron ${formatoCOP(pago.importe_visto_cop ?? '0')} y quedaron en ${pago.folio}.${pago.excedente_cop !== '0' ? ` Sobran ${formatoCOP(pago.excedente_cop)} por devolver o aplicar.` : ''}`
    : pago.resolucion === 'ya_registrado' ? `Era un pago que ya estaba en ${pago.folio}. No se anotó otro.` : 'No se encontró el dinero. Sigue debiendo lo mismo.'}</p>
  {pago.resuelto_en && <p className="text-base text-muted-foreground">Respondido el {fechaColombiana(pago.resuelto_en)}.</p>}
</Tarjeta>;

type Pregunta = 'llego' | 'ya_registrado' | 'falta_dato' | 'no_llego' | 'sobra';

function Responder({ actorId, pago, volver }: { actorId: number; pago: Ficha; volver: () => void }) {
  const cliente = useQueryClient();
  const [valor, cambiarValor] = useState('');
  const [visto, marcarVisto] = useState(false);
  const [errores, marcar] = useState<{ valor?: string; visto?: string; motivo?: string; abono?: string }>({});
  const [pregunta, preguntar] = useState<Pregunta | null>(null);
  const [motivo, escribir] = useState('');
  const [abonoElegido, elegir] = useState('');
  const envio = useEnvio<{ data: Respuesta }>((error: ErrorSesion) => {
    if (error.codigo === 'sin_saldo') { preguntar('sobra'); return true; }
    if (error.estado === 409) void cliente.invalidateQueries({ queryKey: [CLAVE_PAGOS, actorId] });
  });
  const compra = pago.compra;
  const faltan = pago.compra.falta_cop === '0' ? pago.compra.minimo_cop : pago.compra.falta_cop;
  const cortos = /^\d+$/.test(valor) && BigInt(valor) < BigInt(faltan) ? (BigInt(faltan) - BigInt(valor)).toString() : null;
  const sobran = /^\d+$/.test(valor) && BigInt(valor) > BigInt(compra.maximo_cop) ? (BigInt(valor) - BigInt(compra.maximo_cop)).toString() : null;
  const libres = pago.abonos.filter(uno => !uno.unido);
  const alGuardar = ({ data }: { data: Respuesta }) => {
    preguntar(null);
    // El abono nuevo también mueve recaudos, cartera y panel.
    void cliente.invalidateQueries({ queryKey: [CLAVE_PAGOS, actorId] });
    void cliente.invalidateQueries({ queryKey: ['comercial', actorId] });
    if (data.respuesta === 'llego') avisar.exito('Pago confirmado', `Quedó en ${data.folio}.${data.excedente_cop && data.excedente_cop !== '0' ? ` Sobran ${formatoCOP(data.excedente_cop)} y están anotados.` : data.falta_cop && data.falta_cop !== '0' ? ` Faltan ${formatoCOP(data.falta_cop)} para la mitad: el graduando ya lo ve.` : ' El graduando ya ve su saldo nuevo.'}`);
    else if (data.respuesta === 'ya_registrado') avisar.exito('Unido al pago que ya existía', data.abono_confirmado ? 'No se anotó otro pago.' : 'Falta confirmar ese recibo en Recaudos.');
    else if (data.respuesta === 'falta_dato') avisar.exito('Le pedimos el dato', 'Lo verá en su portal y por correo.');
    else avisar.exito('Quedó como no recibido', 'Sigue debiendo lo mismo. Verá el motivo en su portal y por correo.');
    volver();
  };
  const responder = (cuerpo: Record<string, unknown>) => void envio.enviar({ revision: pago.revision, ...cuerpo }, dato => enviar(`${RUTA}/${pago.id}/respuesta`, dato, respuesta, ['valor', 'visto_en_cuenta', 'abono_id', 'motivo']), alGuardar);
  const quieto = envio.ocupado || envio.incierto;
  const llego = { respuesta: 'llego', valor, visto_en_cuenta: true };
  function revisar() {
    const faltan = { valor: /^[1-9]\d{0,9}$/.test(valor) ? undefined : 'Escribe el valor que llegó.', visto: visto ? undefined : 'Marca que lo viste en la cuenta.' };
    marcar(faltan);
    if (!faltan.valor && !faltan.visto) preguntar('llego');
  }
  const abrir = (cual: Pregunta) => { marcar({}); escribir(''); elegir(libres.length === 1 ? libres[0].id : ''); envio.limpiar(); preguntar(cual); };
  const conDialogo = pregunta === 'falta_dato' || pregunta === 'no_llego' || pregunta === 'ya_registrado';
  return <Tarjeta>
    <h2 className="font-heading text-xl font-semibold">¿Llegó el dinero?</h2>
    {pago.estado === 'falta_dato' && <p className="text-base">Estamos esperando que corrija el dato. Si ya encontraste el dinero, puedes responder.</p>}
    <fieldset disabled={quieto} className="grid min-w-0 gap-4">
      <CampoValor className="max-w-md" etiqueta="Valor que ves en el banco" valor={valor} error={errores.valor ?? envio.errores.valor} disabled={quieto} alCambiar={nuevo => { cambiarValor(nuevo); marcar(actual => ({ ...actual, valor: undefined })); }} />
      {valor !== pago.valor_cop && <Boton variante="outline" className="max-w-md" onClick={() => { cambiarValor(pago.valor_cop); marcar(actual => ({ ...actual, valor: undefined })); }}>Es igual al que avisó: {formatoCOP(pago.valor_cop)}</Boton>}
      <div className="grid gap-2"><label className="flex min-h-12 cursor-pointer items-start gap-3 text-base">
        <input type="checkbox" checked={visto} onChange={evento => { marcarVisto(evento.target.checked); marcar(actual => ({ ...actual, visto: undefined })); }} className="mt-0.5 size-6 shrink-0 accent-[hsl(var(--primary))]" aria-invalid={Boolean(errores.visto)} />
        <span>Lo vi en la cuenta de Master Express. El comprobante no basta.</span></label>
        {errores.visto && <p role="alert" className="text-sm font-medium text-error">{errores.visto}</p>}</div>
    </fieldset>
    {!conDialogo && envio.aviso && <Aviso tono={envio.incierto ? 'aviso' : 'error'}>{envio.aviso}</Aviso>}
    <div className="grid gap-3 sm:flex sm:flex-wrap sm:justify-end">
      {envio.incierto && !conDialogo ? <Boton disabled={envio.ocupado} onClick={envio.reintentar}>{envio.ocupado ? 'Comprobando…' : 'Volver a intentar'}</Boton> : <>
        <Boton icono={Check} className="sm:order-last" disabled={quieto} onClick={revisar}>{envio.ocupado ? 'Guardando…' : 'Sí llegó'}</Boton>
        {libres.length > 0 && <Boton variante="outline" disabled={quieto} onClick={() => abrir('ya_registrado')}>Ya estaba registrado</Boton>}
        {pago.estado !== 'falta_dato' && <Boton variante="outline" disabled={quieto} onClick={() => abrir('falta_dato')}>Falta un dato</Boton>}
        <Boton variante="outline" disabled={quieto} onClick={() => abrir('no_llego')}>No llegó</Boton>
      </>}
    </div>
    <Confirmacion abierta={pregunta === 'llego'} cambiar={abierta => { if (!abierta) preguntar(null); }} titulo={`¿Confirmar ${formatoCOP(valor || '0')}?`} accion="Confirmar pago" confirmar={() => responder(llego)}
      descripcion={[`Queda como pago de ${pago.graduando} en ${pago.folio}.`, valor !== pago.valor_cop && `Avisó ${formatoCOP(pago.valor_cop)}, se anota lo que llegó.`, cortos && `Quedan faltando ${formatoCOP(cortos)} y el graduando lo verá.`, sobran && `Sobran ${formatoCOP(sobran)} y quedan anotados.`].filter(Boolean).join(' ')} />
    <Confirmacion abierta={pregunta === 'sobra'} cambiar={abierta => { if (!abierta) preguntar(null); }} titulo="Esta venta ya tiene todo su valor registrado" accion="Es otro pago: anotar que sobra"
      descripcion={`Mira si el vendedor ya registró este mismo pago. Si es el mismo, cancela y responde «Ya estaba registrado». Si es otro dinero, los ${formatoCOP(valor || '0')} quedan anotados como sobrante.`} confirmar={() => responder({ ...llego, todo_excedente: true })} />
    <Dialogo abierto={conDialogo} cerrar={() => preguntar(null)} bloqueado={quieto}
      titulo={pregunta === 'ya_registrado' ? '¿Cuál pago es?' : pregunta === 'falta_dato' ? '¿Qué dato falta?' : '¿El dinero no llegó?'}
      descripcion={pregunta === 'ya_registrado' ? 'Unimos el aviso con el pago que ya existe. No se anota otro.' : pregunta === 'falta_dato' ? 'Lo verá en su portal y por correo.' : 'Sigue debiendo lo mismo. Verá el motivo en su portal y por correo.'}>
      <form className="grid gap-4" onSubmit={evento => {
        evento.preventDefault();
        if (pregunta === 'ya_registrado') { if (abonoElegido) responder({ respuesta: 'ya_registrado', abono_id: abonoElegido }); else marcar({ abono: 'Elige el pago.' }); return; }
        if (motivo.trim().length < 5) { marcar({ motivo: pregunta === 'falta_dato' ? 'Escribe qué debe corregir.' : 'Escribe por qué no se encontró.' }); return; }
        responder({ respuesta: pregunta, motivo: motivo.trim() });
      }}>
        {pregunta === 'ya_registrado' ? <Opciones etiqueta="Pagos de esta persona" valor={abonoElegido} error={errores.abono} alElegir={id => { elegir(id); marcar({}); }}
          opciones={libres.map(uno => ({ valor: uno.id, etiqueta: formatoCOP(uno.importe_cop), detalle: `${fechaLarga(uno.fecha)} · ${uno.medio} · ${uno.recibo}` }))} />
          : <CampoTexto etiqueta={pregunta === 'falta_dato' ? 'Mensaje' : 'Motivo'} indicacion={pregunta === 'falta_dato' ? 'Escribe qué debe corregir' : 'Escribe por qué no se encontró'} value={motivo} maxLength={300} disabled={quieto}
            error={errores.motivo ?? envio.errores.motivo} onChange={evento => { escribir(evento.target.value); marcar({}); }} />}
        <AccionesEnvio envio={envio} accion={pregunta === 'ya_registrado' ? 'Es este pago' : pregunta === 'falta_dato' ? 'Pedir el dato' : 'No llegó'} peligro={pregunta === 'no_llego'} cancelar={() => preguntar(null)} />
      </form>
    </Dialogo>
  </Tarjeta>;
}
