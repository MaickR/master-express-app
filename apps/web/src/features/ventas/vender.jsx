import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, Check, CircleAlert, CircleCheck, CloudOff, Clock3, Plus, Receipt, ShoppingBag, UsersRound, X } from 'lucide-react';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { Aviso } from '@/shared/components/aviso';
import { AyudaModulo } from '@/shared/components/bienvenida-rol';
import { BotonWhatsApp } from '@/shared/components/boton-whatsapp';
import { CampoImporte } from '@/shared/components/campo-importe';
import { EncabezadoOperativo, EstadoOperativo } from '@/shared/components/composicion-operativa';
import { SelectorVistas } from '@/shared/components/selector-vistas';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { avisar } from '@/shared/utils/avisar';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { consultarCatalogoActivo } from './cliente-paquetes';
import { leerComercial, rutaVendedor, useConsultaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { CampoMedio } from './medio-de-pago';
import { ElegirCeremonia, ElegirPersonas } from './personas-vender';
import { RegistroOperativo } from './registro-operativo';
import { contenidoVenta, ErrorOperacion, mismaVenta, prepararOperacion } from './sincronizar-borradores';
import { listaFotos } from './tarjeta-paquete';
import { mitadDe, numerosRepetidos, pagoDe, paquetesDe, recibosDe, sumar, totalDe, yaLoTiene } from './venta-grupal';
import { EstadoConsulta, VolverAlOrigen } from './vistas-vendedor';

const pasos = [['personas', 'A quién'], ['paquetes', 'Qué lleva'], ['pago', 'Pago'], ['confirmar', 'Confirmar']];
const personasTexto = cuantas => cuantas === 1 ? '1 persona' : `${cuantas} personas`;
const primerNombre = nombre => nombre.trim().split(/\s+/u)[0];

function Pasos({ actual, ir }) {
  const lugar = pasos.findIndex(([id]) => id === actual);
  return <ol className="pasos" aria-label="Pasos de la venta">{pasos.map(([id, nombre], indice) => <li key={id}>
    {indice < lugar ? <button type="button" className="paso" data-estado="hecho" onClick={() => ir(id)}><span><Check aria-hidden="true" className="me-1 inline size-4" />{nombre}</span></button>
      : <span className="paso" data-estado={indice === lugar ? 'actual' : 'falta'} aria-current={indice === lugar ? 'step' : undefined}>{indice + 1}. {nombre}</span>}
  </li>)}</ol>;
}

function Titulo({ children, detalle }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  return <div><h2 ref={titulo} tabIndex={-1} className="font-heading text-xl font-semibold outline-none">{children}</h2>
    {detalle && <p className="text-sm text-muted-foreground">{detalle}</p>}</div>;
}

function Barra({ resumen, detalle, atras, children }) {
  return <div className="barra-decision">
    <div className="min-w-0 [overflow-wrap:anywhere]"><strong className="block text-lg tabular-nums">{resumen}</strong>{detalle && <span className="block text-sm text-muted-foreground">{detalle}</span>}</div>
    <div className="flex w-full gap-2 sm:w-auto">
      {atras && <Button type="button" variant="outline" className="min-h-11 !w-auto shrink-0" onClick={atras} aria-label="Volver al paso anterior"><ArrowLeft aria-hidden="true" /><span className="hidden min-[390px]:inline">Atrás</span></Button>}
      <div className="flex flex-1 gap-2 [&>*]:min-h-11 [&>*]:flex-1">{children}</div>
    </div>
  </div>;
}

function PaqueteElegible({ paquete, elegido, alternar, sinEl, bloqueado, abrirVenta }) {
  const marcado = elegido && !bloqueado;
  return <li className={'tarjeta rounded-xl border bg-card p-4 ' + (marcado ? 'border-primary shadow-[inset_0_0_0_1px_hsl(var(--primary))]' : 'border-border')}>
    <h3 className="font-heading text-lg font-semibold [overflow-wrap:anywhere]">{paquete.nombre}</h3>
    <p className="font-heading text-2xl font-bold tabular-nums">{formatoCOP(String(paquete.precio))}</p>
    <ul className="my-3 space-y-1 text-sm">{paquete.componentes.map((parte, indice) => <li key={indice} className="flex gap-2 [overflow-wrap:anywhere]"><Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-exito" />{parte.cantidad > 1 ? parte.cantidad + ' × ' : ''}{parte.nombre}</li>)}
      {listaFotos(paquete).map(texto => <li key={texto} className="flex gap-2"><Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-exito" />{texto}</li>)}</ul>
    <div className="pie-tarjeta space-y-2">
      {bloqueado ? <div className="space-y-2">
        <Aviso tono="info" className="text-sm">{bloqueado.estado === 'pago_avisado' ? 'Ya avisó un pago de este paquete en su portal. Finanzas lo está comprobando.' : `Ya lo tiene en la venta ${bloqueado.folio}.`}</Aviso>
        {bloqueado.venta_id && <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => abrirVenta(bloqueado.venta_id)}>Abrir esa venta</Button>}
      </div> : <>
        {sinEl.length > 0 && <p className="text-sm text-muted-foreground">Ya lo {sinEl.length === 1 ? 'tiene' : 'tienen'} {sinEl.join(', ')}. No se {sinEl.length === 1 ? 'le' : 'les'} vende otra vez.</p>}
        <Button type="button" variant={marcado ? 'default' : 'outline'} aria-pressed={marcado} className="min-h-11 w-full" onClick={alternar}>
          {marcado ? <><Check aria-hidden="true" />Elegido</> : <><Plus aria-hidden="true" />Elegir</>}<span className="sr-only"> {paquete.nombre}</span></Button>
      </>}
    </div>
  </li>;
}

const formas = [['mitad', 'Paga la mitad', 'Queda apartado.'], ['todo', 'Paga todo', 'No queda debiendo.'], ['otro', 'Otro valor', 'De la mitad en adelante.'], ['nada', 'No paga hoy', 'La venta queda por pagar.']];

function Pago({ ventas, pago, cambiar, errores }) {
  const { forma, valores, compartido, serie, numeros, medios, medio, numero } = pago;
  const pagan = ventas.filter(venta => (pagoDe(venta.total, forma, valores[venta.id]) ?? '1') !== '0');
  const varios = ventas.length > 1;
  const total = sumar(ventas.map(venta => venta.total)).toString();
  const mitades = sumar(ventas.map(venta => mitadDe(venta.total))).toString();
  const unRecibo = compartido && pagan.length > 1;
  const importes = { mitad: mitades, todo: total };
  const error = clave => errores[clave] && <span role="alert" className="font-normal text-error">{errores[clave]}</span>;
  return <div className="space-y-5">
    <div role="group" aria-label="Cuánto paga hoy" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-3">{formas.map(([id, nombre, nota]) =>
      <button key={id} type="button" className="opcion-tarjeta content-start gap-1" aria-pressed={forma === id} onClick={() => cambiar({ forma: id })}>
        <span className="font-semibold">{nombre}</span>
        {importes[id] && <span className="font-heading text-xl font-bold tabular-nums">{formatoCOP(importes[id])}</span>}
        <span className="text-sm text-muted-foreground">{nota}</span>
      </button>)}</div>
    {forma === 'nada' && <Aviso tono="info">El paquete todavía no queda apartado. <span className="font-normal">Se aparta cuando pague la mitad. Puedes cobrarle después en «Ventas y saldos».</span></Aviso>}
    {forma !== 'nada' && <>
      {pagan.length > 1 && <SelectorVistas etiqueta="Cómo son los recibos" actual={compartido ? 'uno' : 'cada'} alElegir={valor => cambiar({ compartido: valor === 'uno' })}
        opciones={[{ id: 'cada', nombre: 'Un recibo por persona', icono: Receipt }, { id: 'uno', nombre: 'Un solo recibo para todos', icono: UsersRound }]} />}
      <div className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-3">
        <label className="grid content-start gap-1.5 text-sm font-medium">Serie del talonario
          <Input name="serie" placeholder="Escribe la serie" maxLength={40} value={serie} aria-invalid={Boolean(errores.serie)} onChange={evento => cambiar({ serie: evento.target.value })} />{error('serie')}</label>
        {unRecibo && <label className="grid content-start gap-1.5 text-sm font-medium">Número del recibo
          <Input name="numero" placeholder="Escribe el número" maxLength={64} value={numero} aria-invalid={Boolean(errores.numero)} onChange={evento => cambiar({ numero: evento.target.value })} />{error('numero')}</label>}
        <label className="grid content-start gap-1.5 text-sm font-medium">Cómo {varios ? 'pagaron' : 'pagó'}
          <CampoMedio defaultValue={medio} aria-invalid={Boolean(errores.medio)} cambiar={valor => cambiar({ medio: valor })} />{error('medio')}</label>
        {!varios && <label className="grid content-start gap-1.5 text-sm font-medium">Número del recibo
          <Input name="numero" placeholder="Escribe el número" maxLength={64} value={numeros[ventas[0].id] ?? ''} aria-invalid={Boolean(errores['numero-' + ventas[0].id])}
            onChange={evento => cambiar({ numeros: { ...numeros, [ventas[0].id]: evento.target.value } })} />{error('numero-' + ventas[0].id)}</label>}
      </div>
      {(varios || forma === 'otro') && <ul className="grid gap-3">{ventas.map(venta => {
        const importe = pagoDe(venta.total, forma, valores[venta.id]);
        return <li key={venta.id} className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)] md:items-start">
          <div className="min-w-0 [overflow-wrap:anywhere]"><p className="font-semibold">{venta.persona.nombre}</p>
            <p className="text-sm tabular-nums text-muted-foreground">Total {formatoCOP(venta.total)}{forma !== 'otro' && importe ? <> · paga <strong className="text-foreground">{formatoCOP(importe)}</strong></> : null}</p></div>
          <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
            {forma === 'otro' && <label className="grid content-start gap-1.5 text-sm font-medium">Cuánto paga
              <CampoImporte placeholder="Escribe el valor" maxLength={10} value={valores[venta.id] ?? ''} aria-invalid={Boolean(errores['valor-' + venta.id])}
                cambiar={valor => cambiar({ valores: { ...valores, [venta.id]: valor.replace(/\D/g, '') } })} />
              {error('valor-' + venta.id) || <span className="font-normal text-muted-foreground">De {formatoCOP(mitadDe(venta.total))} a {formatoCOP(venta.total)}.{varios ? ' Vacío si no paga hoy.' : ''}</span>}</label>}
            {varios && !unRecibo && importe !== '0' && <>
              <label className="grid content-start gap-1.5 text-sm font-medium">Número del recibo
                <Input placeholder="Escribe el número" maxLength={64} value={numeros[venta.id] ?? ''} aria-invalid={Boolean(errores['numero-' + venta.id])}
                  onChange={evento => cambiar({ numeros: { ...numeros, [venta.id]: evento.target.value } })} />{error('numero-' + venta.id)}</label>
              <label className="grid content-start gap-1.5 text-sm font-medium">Cómo pagó
                <CampoMedio key={medio} defaultValue={medios[venta.id] ?? medio} aria-invalid={Boolean(errores['medio-' + venta.id])}
                  cambiar={valor => cambiar({ medios: { ...medios, [venta.id]: valor } })} />{error('medio-' + venta.id)}</label></>}
          </div>
        </li>;
      })}</ul>}
    </>}
  </div>;
}

function revisarPago(ventas, pago) {
  const errores = {};
  const importes = ventas.map(venta => [venta.id, pagoDe(venta.total, pago.forma, pago.valores[venta.id])]);
  for (const [id, importe] of importes) if (importe === null) errores['valor-' + id] = 'Escribe un valor entre la mitad y el total.';
  const pagan = importes.filter(([, importe]) => importe !== '0');
  if (pago.forma === 'otro' && pagan.length === 0) for (const [id] of importes) errores['valor-' + id] = 'Escribe cuánto paga o elige «No paga hoy».';
  if (pagan.length === 0) return errores;
  const unRecibo = pago.compartido && pagan.length > 1;
  if (!pago.serie.trim()) errores.serie = 'Escribe la serie del talonario.';
  if (unRecibo || ventas.length === 1) { if (!pago.medio.trim()) errores.medio = 'Elige cómo pagó.'; }
  if (unRecibo) { if (!pago.numero.trim()) errores.numero = 'Escribe el número del recibo.'; } else {
    const repetidos = numerosRepetidos(pagan.map(([id]) => pago.numeros[id] ?? ''));
    for (const [id] of pagan) {
      const numero = (pago.numeros[id] ?? '').trim();
      if (!numero) errores['numero-' + id] = 'Escribe el número del recibo.';
      else if (repetidos.includes(numero.toUpperCase())) errores['numero-' + id] = 'Este número está repetido. Si es un solo recibo, elige «Un solo recibo para todos».';
      if (ventas.length > 1 && !(pago.medios[id] ?? pago.medio).trim()) errores['medio-' + id] = 'Elige cómo pagó.';
    }
  }
  return errores;
}

const problemas = {
  'Cambió la revisión del paquete.': 'El paquete cambió de precio o de contenido. Revísalo en Sin enviar.',
  'Paquete no disponible.': 'El paquete ya no se vende. Elige otro.',
  'El evento de la inscripción fue cancelado.': 'La ceremonia fue cancelada.',
};
const estadosResultado = {
  lista: ['exito', 'Vendido', CircleCheck], 'sin-pago': ['aviso', 'Falta el pago', CircleAlert], guardada: ['info', 'Sale con internet', CloudOff],
  'sin-confirmar': ['aviso', 'Por comprobar', Clock3], no: ['error', 'No se vendió', CircleAlert], enviando: ['info', 'Enviando…', Clock3],
};

function leerResultado(fila, recibo) {
  if (fila.resultado) return recibo && !fila.abono?.resultado
    ? { estado: 'sin-pago', venta: fila.resultado, texto: fila.abono?.codigo === 409 ? 'La venta quedó, pero ese número de recibo ya estaba usado. Corrígelo en Sin enviar.' : 'La venta quedó, pero el pago no. Termínalo en Sin enviar.' }
    : { estado: 'lista', venta: fila.resultado, texto: fila.pedidosCerrados > 0 ? 'También cerramos el pedido sin pagar que tenía en su portal.' : '' };
  if (fila.estado === 'conflicto') return { estado: 'no', texto: problemas[fila.aviso] ?? (['paquete_repetido', 'pago_en_camino'].includes(fila.motivo) ? fila.aviso : fila.codigo === 404 ? 'Ya no tienes asignada a esta persona. Pregunta en Administración.' : fila.aviso || 'Revisa los datos en Sin enviar.') };
  if (fila.estado === 'pendiente' || fila.estado === 'error') return { estado: 'guardada', texto: 'Quedó guardada en este equipo y se envía sola cuando haya internet.' };
  return { estado: 'sin-confirmar', texto: 'No sabemos si llegó. Compruébalo en Sin enviar, sin volver a venderla.' };
}

function mensajeVenta(venta, recibo) {
  const falta = (BigInt(venta.total) - BigInt(venta.importe)).toString();
  return [`Hola ${primerNombre(venta.persona.nombre)}. Te escribimos de Master Express.`, `Registramos tu compra: ${venta.paquetes.map(paquete => paquete.nombre).join(', ')}.`,
    `Total: ${formatoCOP(venta.total)}.`, recibo ? `Pagaste hoy: ${formatoCOP(recibo.importe_cop)} (${recibo.medio}, recibo ${recibo.serie} ${recibo.referencia_fisica}).` : '',
    falta === '0' ? 'No queda saldo pendiente.' : `Te falta: ${formatoCOP(falta)}.`].filter(Boolean).join('\n');
}

const pagoInicial = { forma: 'mitad', valores: {}, compartido: false, serie: '', numero: '', numeros: {}, medio: '', medios: {} };

/** Una venta de principio a fin: a quién, qué lleva, cuánto paga y listo. Cada persona conserva su propia venta. */
export default function Vender({ actorId, filas = [] }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const { comprobar } = useSesion();
  const parametros = new URLSearchParams(ubicacion.search);
  const [elegidas, elegir] = useState(() => new Map());
  const [comunes, elegirComunes] = useState(() => parametros.get('paquete') ? [parametros.get('paquete')] : []);
  const [propios, elegirPropios] = useState({});
  const [quien, ver] = useState('todos');
  const [pago, fijarPago] = useState(pagoInicial);
  const [errores, marcar] = useState({});
  const [resultados, anotar] = useState(null);
  const [enviando, enviar] = useState(false);
  const [nueva, anotarNueva] = useState('');
  const bloqueo = useRef(false);
  const tomada = useRef(false);

  const ceremoniaId = /^[1-9]\d{0,19}$/.test(parametros.get('ceremonia') ?? '') ? parametros.get('ceremonia') : '';
  const porPersona = parametros.get('buscar_en') === 'todas';
  const pedido = parametros.get('paso') ?? 'personas';
  const paso = elegidas.size === 0 || !pasos.some(([id]) => id === pedido) ? 'personas' : pedido;
  const ceremonia = useConsultaVendedor(actorId, ['ceremonia', ceremoniaId], signal => leerComercial('ceremonias/' + ceremoniaId, signal, { cuenta_consulta: actorId }), Boolean(ceremoniaId));
  const catalogo = useConsultaVendedor(actorId, ['catalogo-completo'], signal => consultarCatalogoActivo(signal, actorId));
  const inicial = useInscripcionAsignada(actorId, parametros.get('registro_id'));
  const paquetes = useMemo(() => [...(catalogo.datos ?? [])].sort((a, b) => a.precio - b.precio), [catalogo.datos]);
  const enLinea = catalogo.disponible && navigator.onLine;

  function ir(cambios, reemplazar = false) {
    const siguientes = new URLSearchParams(ubicacion.search);
    for (const [clave, valor] of Object.entries(cambios)) valor ? siguientes.set(clave, String(valor)) : siguientes.delete(clave);
    navegar(ubicacion.pathname + '?' + siguientes, { replace: reemplazar, state: ubicacion.state });
  }
  // Quien llega con una persona ya elegida (desde Graduandos) empieza en los paquetes.
  useEffect(() => {
    const persona = inicial.datos;
    if (!persona || tomada.current) return;
    tomada.current = true;
    if (persona.comercializable === false) return;
    elegir(new Map([[String(persona.id), persona]]));
    ir({ registro_id: '', ceremonia: persona.ceremonia_id, paso: 'paquetes' }, true);
  }, [inicial.datos]);

  const personas = [...elegidas.values()];
  const idsDe = persona => propios[persona.id] ?? comunes;
  const ventas = personas.map(persona => {
    const suyos = paquetesDe(persona, idsDe(persona), paquetes);
    const total = totalDe(suyos);
    return { id: String(persona.id), persona, paquetes: suyos, total, importe: suyos.length ? pagoDe(total, pago.forma, pago.valores[persona.id]) ?? '0' : '0' };
  });
  const sinPaquete = ventas.filter(venta => venta.paquetes.length === 0);
  const total = sumar(ventas.map(venta => venta.total)).toString();
  const hoy = sumar(ventas.map(venta => venta.importe)).toString();
  const recibos = recibosDe(ventas.map(venta => ({ persona: venta.id, importe: venta.importe, numero: pago.compartido ? pago.numero : pago.numeros[venta.id] ?? '', medio: pago.compartido ? pago.medio : venta.id in pago.medios && ventas.length > 1 ? pago.medios[venta.id] : pago.medio })), pago.serie, pago.compartido);

  function alternar(persona) {
    elegir(actuales => {
      const nuevas = new Map(actuales);
      const id = String(persona.id);
      if (nuevas.has(id)) nuevas.delete(id); else nuevas.set(id, persona);
      return nuevas;
    });
    if (quien === String(persona.id)) ver('todos');
  }
  function alternarPaquete(id) {
    const cambiar = lista => lista.includes(id) ? lista.filter(uno => uno !== id) : [...lista, id];
    if (quien === 'todos') { elegirComunes(cambiar); elegirPropios({}); } else elegirPropios(actuales => ({ ...actuales, [quien]: cambiar(actuales[quien] ?? comunes) }));
  }
  async function alRegistrar(resultado) {
    if (!resultado.registro_id || resultado.comercializable === false) return;
    try {
      const persona = await leerComercial('inscripciones/' + resultado.registro_id, AbortSignal.timeout(12000), { cuenta_consulta: actorId });
      elegir(actuales => new Map(actuales).set(String(persona.id), persona));
      if (resultado.resultado === 'existente') avisar.info(persona.nombre + ' ya estaba en la lista', 'La dejamos elegida para que le vendas.');
      else anotarNueva(persona.nombre);
      window.dispatchEvent(new CustomEvent('borrador-comercial', { detail: { sincronizar: true } }));
    } catch { avisar.info('El registro quedó listo', 'Busca a la persona por su nombre para venderle.'); }
  }
  function cambiarPago(cambios) {
    fijarPago(actual => ({ ...actual, ...cambios }));
    marcar({});
  }
  function revisar() {
    const encontrados = revisarPago(ventas, pago);
    marcar(encontrados);
    if (Object.keys(encontrados).length === 0) ir({ paso: 'confirmar' });
    else requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus());
  }

  async function vender() {
    if (bloqueo.current) return;
    bloqueo.current = true;
    enviar(true);
    document.body.dataset.operacion = 'activa';
    const hechas = {};
    const decir = (id, resultado) => { hechas[id] = resultado; anotar({ ...hechas }); };
    try {
      for (const venta of ventas) {
        decir(venta.id, { estado: 'enviando', texto: '' });
        const contenido = contenidoVenta(venta.id, venta.paquetes);
        const recibo = recibos.get(venta.id);
        const anterior = filas.filter(fila => fila.resultado && mismaVenta(fila, contenido)).sort((a, b) => b.actualizadaEn - a.actualizadaEn)[0]?.operationId;
        try {
          const fila = await prepararOperacion(actorId, { tipo: 'venta', contenido }, enLinea && navigator.onLine ? true : 'al-conectar', anterior, recibo);
          if ([401, 419].includes(fila.codigo)) void comprobar();
          decir(venta.id, leerResultado(fila, recibo));
        } catch (error) {
          decir(venta.id, { estado: 'no', texto: error instanceof ErrorOperacion ? error.message : 'No pudimos guardar en este equipo. Revisa el espacio del navegador y vuelve a intentar.' });
        }
      }
    } finally {
      delete document.body.dataset.operacion;
      bloqueo.current = false;
      enviar(false);
      window.dispatchEvent(new CustomEvent('borrador-comercial', { detail: { sincronizar: Object.values(hechas).some(uno => uno.venta) } }));
    }
  }
  function otraVenta() {
    anotarNueva('');
    elegir(new Map());
    elegirComunes([]);
    elegirPropios({});
    ver('todos');
    fijarPago({ ...pagoInicial, serie: pago.serie });
    anotar(null);
    navegar(rutaVendedor('vender', { ceremonia: ceremoniaId }), { replace: true });
  }
  const abrirVenta = id => navegar(rutaVendedor('ventas', { venta_id: id }), { state: { origen: { seccion: 'vender', url: ubicacion.pathname + ubicacion.search } } });

  const encabezado = <EncabezadoOperativo nivel={1} titulo="Vender" icono={ShoppingBag} ayuda={<AyudaModulo id="vender" />}
    descripcion={resultados ? undefined : 'A una persona o a varias a la vez.'} acciones={!resultados && ubicacion.state?.origen?.seccion !== 'panel' && <VolverAlOrigen origen={ubicacion.state?.origen} />} />;

  if (resultados) {
    const cuantas = Object.values(resultados).filter(uno => uno.estado === 'lista').length;
    const pendientes = !enviando && Object.values(resultados).some(uno => ['sin-pago', 'guardada', 'sin-confirmar', 'no'].includes(uno.estado));
    return <>{encabezado}<section className="space-y-4" aria-live="polite">
      <Titulo detalle={enviando ? 'No cierres esta pantalla.' : hoy !== '0' && cuantas > 0 ? 'Finanzas confirma cada pago. Mientras tanto dice «Por confirmar».' : undefined}>
        {enviando ? 'Guardando la venta…' : cuantas === ventas.length ? 'Listo, venta registrada' : Object.values(resultados).every(uno => uno.estado === 'guardada') ? 'Venta guardada en este equipo' : cuantas === 0 ? 'Revisa el resultado' : `${cuantas} de ${ventas.length} ventas registradas`}</Titulo>
      <ul className="grid gap-3">{ventas.map(venta => {
        const resultado = resultados[venta.id];
        const [tono, nombre, Icono] = estadosResultado[resultado?.estado ?? 'enviando'];
        return <li key={venta.id} className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
            <h3 className="font-heading text-lg font-semibold">{venta.persona.nombre}</h3>
            <p className="text-sm text-muted-foreground">{venta.paquetes.map(paquete => paquete.nombre).join(', ')}</p>
            <p className="text-sm tabular-nums">Total {formatoCOP(venta.total)}{venta.importe !== '0' ? ' · pagó ' + formatoCOP(venta.importe) : ' · por pagar'}</p></div>
            {resultado ? <EstadoOperativo tono={tono}><Icono aria-hidden="true" />{nombre}</EstadoOperativo> : <EstadoOperativo>En espera</EstadoOperativo>}</div>
          {resultado?.texto && <p className="text-sm">{resultado.texto}</p>}
          {resultado?.venta && !enviando && <div className="acciones">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => abrirVenta(resultado.venta)}>Ver la venta</Button>
            {resultado.estado === 'lista' && <BotonWhatsApp celular={venta.persona.celular} nombre={venta.persona.nombre} texto={mensajeVenta(venta, recibos.get(venta.id))} etiqueta="Enviar por WhatsApp" />}
          </div>}
        </li>;
      })}</ul>
      {!enviando && <div className="acciones">
        {pendientes && <Button asChild variant="outline" className="min-h-11"><Link to={rutaVendedor('pendientes')}>Ir a Sin enviar</Link></Button>}
        <Button type="button" className="min-h-11" onClick={otraVenta}><Plus aria-hidden="true" />Hacer otra venta</Button>
      </div>}
    </section></>;
  }

  return <>{encabezado}
    <Pasos actual={paso} ir={id => ir({ paso: id })} />
    {paso === 'personas' && <section className="space-y-4" aria-label="A quién">
      {parametros.get('registro_id') && !inicial.datos && <EstadoConsulta consulta={inicial} cargando="Buscando a la persona…" />}
      {!ceremoniaId && !porPersona ? <>
        <div className="flex flex-wrap items-center justify-between gap-3"><Titulo detalle="Después eliges a las personas de esa ceremonia.">Elige la ceremonia</Titulo>
          <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => ir({ buscar_en: 'todas' })}><UsersRound aria-hidden="true" />Buscar por persona</Button></div>
        <ElegirCeremonia actorId={actorId} elegir={una => ir({ ceremonia: una.id })} />
      </> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Titulo key={ceremoniaId || 'todas'} detalle={ceremonia.datos ? [ceremonia.datos.institucion, fechaColombiana(ceremonia.datos.fecha)].join(' · ') : 'Marca a una persona o a varias.'}>
            {porPersona ? 'Elige a la persona' : ceremonia.datos?.nombre ?? 'Elige a la persona'}</Titulo>
          <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => ir({ ceremonia: '', buscar_en: '' })}><CalendarDays aria-hidden="true" />{porPersona ? 'Buscar por ceremonia' : 'Cambiar ceremonia'}</Button>
        </div>
        {ceremonia.datos?.estado === 'finalizado' && <Aviso tono="aviso">Esta ceremonia ya pasó. <span className="font-normal">Puedes vender y cobrar, pero comprueba que sea la correcta.</span></Aviso>}
        {ceremoniaId && ceremonia.isError && <EstadoConsulta consulta={ceremonia} cargando="" />}
        {nueva && <Aviso tono="exito">{nueva} quedó en la lista. <span className="font-normal">Ya está en tu selección: toca «Continuar» para elegir su paquete.</span></Aviso>}
        <ElegirPersonas key={ceremoniaId || 'todas'} actorId={actorId} ceremonia={ceremoniaId ? { id: ceremoniaId } : null} elegidas={elegidas} alternar={alternar} cobrar={abrirVenta}
          registro={<RegistroDesdeVenta actorId={actorId} ceremoniaId={ceremoniaId} alRegistrar={alRegistrar} />} />
      </>}
      {elegidas.size > 0 && <Barra resumen={personasTexto(elegidas.size)} detalle={personas.map(una => primerNombre(una.nombre)).slice(0, 4).join(', ') + (personas.length > 4 ? ` y ${personas.length - 4} más` : '')}>
        <Button type="button" variant="outline" onClick={() => { elegir(new Map()); elegirPropios({}); }}><X aria-hidden="true" />Quitar</Button>
        <Button type="button" onClick={() => ir({ paso: 'paquetes' })}>Continuar<ArrowRight aria-hidden="true" /></Button>
      </Barra>}
    </section>}

    {paso === 'paquetes' && <section className="space-y-4" aria-label="Qué lleva">
      <Titulo detalle={personas.length > 1 ? 'Lo que elijas en «Todos» vale para cada persona. Toca un nombre si alguien lleva algo distinto.' : undefined}>
        {personas.length > 1 ? 'Qué llevan' : 'Qué lleva ' + personas[0].nombre}</Titulo>
      {personas.length > 3 ? <label className="grid gap-1.5 text-sm font-medium">Para quién
        <select className="campo-base" value={quien} onChange={evento => ver(evento.target.value)}><option value="todos">Todos</option>
          {ventas.map(venta => <option key={venta.id} value={venta.id}>{venta.persona.nombre} ({venta.paquetes.length === 1 ? '1 paquete' : venta.paquetes.length + ' paquetes'})</option>)}</select></label>
        : personas.length > 1 && <SelectorVistas etiqueta="Para quién" actual={quien} alElegir={ver} opciones={[{ id: 'todos', nombre: 'Todos', icono: UsersRound },
        ...ventas.map(venta => ({ id: venta.id, nombre: venta.persona.nombre, icono: venta.paquetes.length ? CircleCheck : CircleAlert, cantidad: venta.paquetes.length }))]} />}
      <EstadoConsulta consulta={catalogo} cargando="Buscando los paquetes…" />
      {catalogo.datos?.length === 0 && <p role="status" className="rounded-xl border bg-card p-4">No hay paquetes para vender. Pide a Administración que los active.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{paquetes.map(paquete => {
        const una = quien === 'todos' ? (personas.length === 1 ? personas[0] : null) : elegidas.get(quien);
        const lista = una ? idsDe(una) : comunes;
        return <PaqueteElegible key={paquete.id} paquete={paquete} elegido={lista.includes(String(paquete.id))} alternar={() => alternarPaquete(String(paquete.id))} abrirVenta={abrirVenta}
          bloqueado={una ? yaLoTiene(una, paquete) : personas.every(persona => yaLoTiene(persona, paquete)) ? yaLoTiene(personas[0], paquete) : null}
          sinEl={una ? [] : personas.filter(persona => yaLoTiene(persona, paquete)).map(persona => primerNombre(persona.nombre))} />;
      })}</ul>
      {total !== '0' && sinPaquete.length > 0 && <Aviso tono="aviso">{sinPaquete.map(venta => venta.persona.nombre).join(', ')} {sinPaquete.length === 1 ? 'no lleva' : 'no llevan'} nada.
        <span className="block font-normal">Elige un paquete para {sinPaquete.length === 1 ? 'esa persona' : 'esas personas'} o deja la venta sin {sinPaquete.length === 1 ? 'ella' : 'ellas'}.</span>
        <Button type="button" variant="outline" className="mt-2 min-h-11 text-foreground" onClick={() => elegir(new Map(ventas.filter(venta => venta.paquetes.length > 0).map(venta => [venta.id, venta.persona])))}>Seguir sin {sinPaquete.length === 1 ? primerNombre(sinPaquete[0].persona.nombre) : 'ellas'}</Button></Aviso>}
      <Barra resumen={formatoCOP(total)} detalle={personasTexto(personas.length)} atras={() => ir({ paso: '' })}>
        <Button type="button" disabled={total === '0' || sinPaquete.length > 0} onClick={() => ir({ paso: 'pago' })}>Continuar<ArrowRight aria-hidden="true" /></Button>
      </Barra>
    </section>}

    {paso === 'pago' && (total === '0' || sinPaquete.length > 0 ? <section className="space-y-4"><Titulo>Falta elegir los paquetes</Titulo><Button type="button" className="min-h-11" onClick={() => ir({ paso: 'paquetes' })}>Elegir paquetes</Button></section>
      : <section className="space-y-4" aria-label="Pago">
        <Titulo detalle="Anota lo que recibiste y el recibo que entregaste.">Cuánto {ventas.length > 1 ? 'pagan' : 'paga'} hoy</Titulo>
        <Pago ventas={ventas} pago={pago} cambiar={cambiarPago} errores={errores} />
        <Barra resumen={'Hoy ' + formatoCOP(hoy)} detalle={'De un total de ' + formatoCOP(total)} atras={() => ir({ paso: 'paquetes' })}>
          <Button type="button" onClick={revisar}>Revisar<ArrowRight aria-hidden="true" /></Button>
        </Barra>
      </section>)}

    {paso === 'confirmar' && (Object.keys(revisarPago(ventas, pago)).length > 0 || total === '0' ? <section className="space-y-4"><Titulo>Falta completar el pago</Titulo><Button type="button" className="min-h-11" onClick={() => ir({ paso: 'pago' })}>Completar el pago</Button></section>
      : <section className="space-y-4" aria-label="Confirmar">
        <Titulo detalle="Léelo con la persona antes de guardar.">Revisa la venta</Titulo>
        {!enLinea && <Aviso tono="aviso">No hay internet. <span className="font-normal">La venta queda guardada en este equipo y se envía sola cuando vuelva. No cierres tu sesión hasta entonces.</span></Aviso>}
        <ul className="grid gap-3 md:grid-cols-2">{ventas.map(venta => {
          const recibo = recibos.get(venta.id);
          return <li key={venta.id} className="tarjeta gap-3 rounded-xl border bg-card p-4 [overflow-wrap:anywhere]">
            <div><h3 className="font-heading text-lg font-semibold">{venta.persona.nombre}</h3><p className="text-sm text-muted-foreground">{venta.persona.ceremonia}</p></div>
            <ul className="space-y-1 text-sm">{venta.paquetes.map(paquete => <li key={paquete.id} className="flex justify-between gap-3"><span>{paquete.nombre}</span><span className="tabular-nums">{formatoCOP(String(paquete.precio))}</span></li>)}</ul>
            <dl className="mt-auto grid gap-1 border-t pt-3 text-sm tabular-nums [&>div]:flex [&>div]:justify-between [&>div]:gap-3">
              <div><dt>Total</dt><dd className="font-semibold">{formatoCOP(venta.total)}</dd></div>
              <div><dt>Paga hoy</dt><dd className="font-semibold">{formatoCOP(venta.importe)}</dd></div>
              <div><dt>Le falta</dt><dd className="font-semibold">{formatoCOP((BigInt(venta.total) - BigInt(venta.importe)).toString())}</dd></div>
              {recibo && <div><dt>Recibo</dt><dd>{recibo.serie} {recibo.referencia_fisica} · {recibo.medio}</dd></div>}
            </dl>
          </li>;
        })}</ul>
        <Barra resumen={'Hoy ' + formatoCOP(hoy)} detalle={`Total ${formatoCOP(total)} · ${personasTexto(ventas.length)}`} atras={() => ir({ paso: 'pago' })}>
          <Button type="button" disabled={enviando} onClick={() => void vender()}><Check aria-hidden="true" />{enLinea ? 'Registrar venta' : 'Guardar venta'}</Button>
        </Barra>
      </section>)}
  </>;
}

/** Quien no está en la lista se registra sin salir de la venta. */
function RegistroDesdeVenta({ actorId, ceremoniaId, alRegistrar }) {
  const opciones = useConsultaVendedor(actorId, ['graduandos', { por_pagina: 10 }, 1], signal => leerComercial('inscripciones', signal, { por_pagina: 10, opciones: 1, cuenta_consulta: actorId }));
  return <RegistroOperativo key={ceremoniaId} actorId={actorId} ceremonias={opciones.datos?.opciones?.ceremonias} ceremoniaId={ceremoniaId} enLinea={opciones.disponible}
    alRegistrar={alRegistrar} variante="outline" etiqueta="No está en la lista" />;
}
