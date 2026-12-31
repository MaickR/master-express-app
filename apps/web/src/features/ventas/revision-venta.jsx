import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Package, Search, Trash2 } from 'lucide-react';
import { avisar as mostrar } from '@/shared/utils/avisar';
import { ErrorSesion } from '@/features/acceso/cliente-sesion';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { AvatarIniciales } from '@/shared/components/composicion-operativa';
import { CampoImporte } from '@/shared/components/campo-importe';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { consultarPaqueteActivo, listarPaquetes } from './cliente-paquetes';
import { RegistroOperativo } from './registro-operativo';
import { idsCarrito, leerComercial, maximoPaquetesVenta, rutaVendedor, useConsultaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { contenidoVenta, ErrorOperacion, lineasDe, mismaVenta, porResolver, prepararOperacion } from './sincronizar-borradores';
import { EstadoConsulta } from './vistas-vendedor';
import { rangoAbono, validarAbono } from './formulario-abono';
import { CampoMedio } from './medio-de-pago';
import ImportesVenta from './importes-venta';

export function IdentidadVenta({ registro }) {
  return <div className="flex min-w-0 items-start gap-3">
    <AvatarIniciales nombre={registro.nombre} />
    <div className="min-w-0 space-y-1 break-words text-sm">
      <h3 className="font-heading text-lg font-semibold">{registro.nombre}</h3>
      <p>{[registro.institucion, registro.sede].filter(Boolean).join(' · ')}</p>
      <p>{registro.ceremonia} · {fechaColombiana(registro.fecha)} {horaColombiana(registro.hora)}</p>
      {registro.programa && <p className="text-muted-foreground">{registro.programa}</p>}
      {registro.origen_operativo === 'provisional' && <p>Registro nuevo. Administración comprueba sus datos.</p>}
    </div>
  </div>;
}

export function PaqueteVenta({ nombre, referencia, componentes }) {
  return <div className="min-w-0 space-y-2 break-words">
    <div className="flex flex-wrap items-center gap-2">
      <Package className="size-5" aria-hidden="true" />
      <h3 className="font-heading font-semibold">{nombre}</h3>
      <span className="text-sm text-muted-foreground">{referencia}</span>
    </div>
    <ul className="space-y-1 text-sm">{componentes.map((parte, i) =>
      <li key={i}>{parte.cantidad} × {parte.nombre}</li>)}</ul>
  </div>;
}

export function ResultadoVenta({ ficha, nueva, estado }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current?.focus(); }, [ficha.id]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      {nueva && <CheckCircle2 className="size-5" aria-hidden="true" />}
      <h2 tabIndex={-1} ref={titulo} className="scroll-mt-24 font-heading text-lg font-semibold">{nueva ? 'Venta registrada' : ficha.folio ?? 'Venta'}</h2>
      {estado}
      <span className="text-sm text-muted-foreground">{nueva && ficha.folio ? ficha.folio + ' · ' : ''}{fechaColombiana(ficha.created_at)}</span>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      {ficha.inscripcion ? <IdentidadVenta registro={ficha.inscripcion} />
        : ficha.nombre && <div className="flex min-w-0 items-start gap-3"><AvatarIniciales nombre={ficha.nombre} /><div className="min-w-0 break-words text-sm"><h3 className="font-heading text-lg font-semibold">{ficha.nombre}</h3><p>{ficha.ceremonia}</p></div></div>}
      <div className="space-y-4">{(ficha.lineas?.length ? ficha.lineas : [{
        nombre_paquete: ficha.nombre_paquete, referencia: ficha.referencia, componentes: ficha.componentes, precio_cop: ficha.precio_cop,
      }]).map(linea => <div key={linea.posicion ?? linea.paquete_id ?? linea.nombre_paquete} className="space-y-1">
        <PaqueteVenta nombre={linea.nombre_paquete} referencia={linea.referencia} componentes={linea.componentes ?? []} />
        {ficha.lineas?.length > 1 && <p className="text-sm font-semibold tabular-nums">Subtotal {formatoCOP(linea.precio_cop)}</p>}
      </div>)}</div>
    </div>
    <ImportesVenta venta={ficha} />
  </div>;
}

const estiloSelector = 'campo-base';
const topeCatalogo = 4294967295n;

function sumarPrecios(paquetes) {
  return paquetes.reduce((total, paquete) => total + BigInt(paquete.precio), 0n);
}

export default function RevisionVenta({ actorId, filas = [], abrir }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const { comprobar } = useSesion();
  const parametros = new URLSearchParams(ubicacion.search);
  const registroId = parametros.get('registro_id');
  const borrador = parametros.get('borrador');
  const alta = filas.find(fila => fila.tipo === 'alta-operativa' && fila.operationId === parametros.get('alta_operativa'));
  const ids = idsCarrito(parametros).join(',');
  const paquetesCarrito = ids ? ids.split(',') : [];
  const alLimite = paquetesCarrito.length >= maximoPaquetesVenta;
  const contextoCeremonia = parametros.get('contexto_ceremonia') ?? '';
  const registro = useInscripcionAsignada(actorId, registroId);
  const cargados = useConsultaVendedor(actorId, ['paquetes-carrito', ids], async signal => {
    const filasPaquete = [];
    for (const id of paquetesCarrito) {
      try { filasPaquete.push(await consultarPaqueteActivo(id, signal, actorId)); }
      catch (error) {
        if (!(error instanceof ErrorSesion) || error.estado !== 404) throw error;
        filasPaquete.push(null);
      }
    }
    return filasPaquete;
  }, ids !== '');
  const [mensaje, avisar] = useState('');
  const [confirmacion, revisar] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const bloqueo = useRef(false);
  const vigente = useRef(true);
  useEffect(() => {
    vigente.current = true;
    return () => { vigente.current = false; };
  }, []);
  const [busqueda, cambiarBusqueda] = useState('');
  const [aplicada, aplicar] = useState('');
  const [ceremoniaFiltro, cambiarCeremonia] = useState(contextoCeremonia);
  const [textoCatalogo, cambiarTextoCatalogo] = useState('');
  const [catalogoAplicado, aplicarCatalogo] = useState('');
  const { formulario: filtrosGraduando } = useFiltrosAutomaticos(filtros => aplicar(filtros.buscar ?? ''));
  const { formulario: filtrosCatalogo } = useFiltrosAutomaticos(filtros => aplicarCatalogo(filtros.buscar ?? ''));
  const [pago, cambiarPago] = useState('sin');
  const formulario = useRef(null);
  const ceremonias = useConsultaVendedor(actorId, ['ceremonias', {}, 1],
    signal => leerComercial('ceremonias', signal, { page: 1, cuenta_consulta: actorId }));
  const personas = useConsultaVendedor(actorId, ['graduandos', { buscar: aplicada, ceremonia_id: ceremoniaFiltro }, 1],
    signal => leerComercial('inscripciones', signal, {
      buscar: aplicada, ...(ceremoniaFiltro && { ceremonia_id: ceremoniaFiltro }), page: 1, cuenta_consulta: actorId,
    }), aplicada.trim().length >= 2);
  const catalogo = useConsultaVendedor(actorId, ['catalogo-vendedor', { buscar: catalogoAplicado }, 1],
    signal => listarPaquetes(1, { buscar: catalogoAplicado, estado: 'activo', cuenta_consulta: String(actorId) }, signal));
  const persona = registro.datos;
  const lista = Array.isArray(cargados.datos) ? cargados.datos : [];
  const productos = lista.filter(paquete => paquete?.precio != null);
  const ausentes = paquetesCarrito.filter((_, indice) => lista[indice] === null);
  const completos = paquetesCarrito.length > 0 && productos.length === paquetesCarrito.length;
  const total = completos ? sumarPrecios(productos) : null;
  const mitad = total === null ? '0' : ((total + 1n) / 2n).toString();
  const contenido = registroId && completos ? contenidoVenta(registroId, productos) : null;
  const relacionadas = contenido ? filas.filter(fila => mismaVenta(fila, contenido)) : [];
  const pendiente = relacionadas.find(porResolver);
  const anterior = relacionadas.filter(f => f.resultado).sort((a, b) => b.actualizadaEn - a.actualizadaEn)[0];
  const local = filas.find(f => f.operationId === borrador);
  const cambio = local && contenido && mismaVenta(local, contenido) && lineasDe(local.contenido).some(linea => {
    const vigente = productos.find(paquete => String(paquete.id) === linea.paquete_id);
    return vigente && String(vigente.revision) !== linea.revision_paquete;
  });
  const origen = { seccion: 'ventas', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state };
  function actualizar(cambios) {
    const siguientes = new URLSearchParams(ubicacion.search);
    for (const [clave, valor] of Object.entries(cambios)) {
      if (valor) siguientes.set(clave, String(valor));
      else siguientes.delete(clave);
    }
    siguientes.set('seccion', 'ventas');
    navegar(ubicacion.pathname + '?' + siguientes, { replace: true, state: ubicacion.state });
  }
  function fijarPaquetes(listaIds) {
    actualizar({ paquetes: listaIds.join(','), paquete_id: '' });
  }
  function quitarPaquete(id) {
    fijarPaquetes(paquetesCarrito.filter(paquete => paquete !== String(id)));
  }
  function leerRecibo() {
    if (pago === 'sin' || !formulario.current || total === null) return null;
    const datos = Object.fromEntries(Array.from(new FormData(formulario.current), ([clave, valor]) => [clave, String(valor).trim()]));
    if (pago === 'completo') datos.importe_cop = total.toString();
    const problemas = validarAbono(datos, total.toString(), mitad);
    if (Object.keys(problemas).length) {
      avisar(Object.values(problemas)[0]);
      return false;
    }
    return datos;
  }
  async function guardar(confirmar) {
    if (bloqueo.current || !completa || (confirmar && (!disponible || !navigator.onLine)) ||
      (!disponible && Date.now() >= (registro.local?.venceEn ?? 0))) return;
    const recibo = confirmar ? confirmacion?.recibo ?? null : leerRecibo();
    if (recibo === false) return;
    bloqueo.current = true;
    ocupar(true);
    avisar('');
    let sincronizar = false;
    try {
      const fila = await prepararOperacion(actorId, { tipo: 'venta', operationId: borrador || undefined, contenido },
        confirmar, confirmar ? confirmacion.anterior : anterior?.operationId, recibo);
      const abono = fila.abono;
      sincronizar = Boolean(fila.resultado || abono?.resultado);
      if (!vigente.current) return;
      if (fila.resultado) {
        abrir(fila.resultado, {
          registrada: true,
          pedidosCerrados: fila.pedidosCerrados,
          abonoPendiente: Boolean(recibo) && !abono?.resultado,
          abono: abono && !abono.resultado && abono.estado === 'borrador' ? abono.operationId : '',
        });
      } else if (fila.estado === 'borrador') {
        mostrar.exito('Guardamos la venta sin terminar', 'Búscala en Sin enviar cuando quieras seguir.',
          { duration: 4000 });
        navegar(rutaVendedor('pendientes'));
      } else if ([401, 403, 419].includes(fila.codigo)) {
        comprobar();
      } else if (fila.estado === 'conflicto') {
        revisar(null);
        avisar(['paquete_repetido', 'pago_en_camino'].includes(fila.motivo) ? fila.aviso : fila.aviso === 'Cambió la revisión del paquete.' ? 'El paquete cambió. Revisa el nuevo total antes de confirmar.'
          : fila.aviso === 'El evento de la inscripción fue cancelado.' ? 'La ceremonia fue cancelada.'
          : fila.aviso === 'Paquete no disponible.' ? 'El paquete ya no está disponible. Elige otro.'
          : fila.aviso === 'La operación tiene otro contenido.' ? 'Esta venta ya se había registrado con otros datos. Mírala en Ventas y saldos.'
          : 'No se pudo registrar. Revisa la persona y el paquete en Sin enviar.');
        await Promise.all([registro.refetch(), cargados.refetch()]);
      } else avisar('No sabemos si quedó registrada. Compruébalo en Sin enviar antes de repetirla.');
    } catch (error) {
      if (vigente.current && error instanceof ErrorOperacion && error.message.includes('ya fue registrado') && confirmacion) {
        avisar('La venta o el recibo ya estaban registrados. Revisa el resultado antes de continuar.');
      } else if (vigente.current) avisar(error instanceof ErrorOperacion ? error.message : 'No pudimos guardar en este equipo. Mira en Sin enviar antes de continuar.');
    } finally {
      window.dispatchEvent(new CustomEvent('borrador-comercial', { detail: { sincronizar } }));
      bloqueo.current = false;
      ocupar(false);
    }
  }
  const ventaBloqueada = persona?.comercializable === false;
  const suyos = productos.map(paquete => ({ paquete, uno: (persona?.paquetes_comprados ?? []).filter(uno => String(uno.paquete_id) === String(paquete.id)) }));
  const vendidos = suyos.flatMap(({ paquete, uno }) => uno.filter(una => una.estado === 'vendido' && !una.copia_autorizada).slice(0, 1).map(una => ({ ...una, nombre: paquete.nombre })));
  const enCamino = suyos.filter(({ uno }) => uno.some(una => una.estado === 'pago_avisado')).map(({ paquete }) => paquete.nombre);
  const pedidos = suyos.filter(({ uno }) => uno.some(una => una.estado === 'pedido')).map(({ paquete }) => paquete.nombre);
  const repetida = vendidos.length + enCamino.length > 0;
  const totalValido = total !== null && total <= topeCatalogo;
  const completa = Boolean(persona && contenido && totalValido && !ventaBloqueada && !repetida && paquetesCarrito.length <= maximoPaquetesVenta);
  const firma = productos.map(paquete => paquete.id + ':' + paquete.revision + ':' + paquete.precio).join();
  const solicitudVigente = Boolean(confirmacion && confirmacion.firma === firma && confirmacion.total === total?.toString());
  const disponible = registro.disponible && (ids === '' || cargados.disponible);
  useEffect(() => {
    if (confirmacion && (!solicitudVigente || !disponible)) {
      revisar(null);
      avisar('La selección o la conexión cambió. Revisa los datos antes de confirmar.');
    }
  }, [confirmacion, solicitudVigente, disponible]);
  const vencida = [registro.estado, cargados.estado, ceremonias.estado].some(estado => [401, 419].includes(estado));
  function prepararConfirmacion() {
    const recibo = leerRecibo();
    if (recibo === false) return;
    revisar({ firma, total: total.toString(), anterior: anterior?.operationId, recibo, pago });
  }
  const opcionesCeremonia = ceremonias.datos?.data ?? [];
  const enCarrito = new Set(ids ? ids.split(',') : []);
  return <section aria-label="Nueva venta" className="space-y-3">
    <div className="grid min-w-0 gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.7fr)]">
      <div className="min-w-0 space-y-4">
        <div className="space-y-3">
          <h2 className="font-heading text-lg font-semibold">Graduando</h2>
          {persona ? <IdentidadVenta registro={persona} /> : registroId
            ? <EstadoConsulta consulta={registro} cargando="Buscando a la persona…" />
            : <form className="grid gap-3 sm:grid-cols-2" onSubmit={filtrosGraduando.onSubmit}>
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">Buscar por nombre, apellido o documento
                <Input name="buscar" type="search" placeholder="Busca por nombre o documento" value={busqueda} onChange={evento => {
                  cambiarBusqueda(evento.target.value);
                  filtrosGraduando.onChange({ currentTarget: evento.target.form, target: evento.target });
                }} maxLength={150} className="min-h-11" />
              </label>
              <label className="grid gap-1 text-sm font-medium">Ceremonia
                <select className={estiloSelector} value={ceremoniaFiltro} onChange={evento => cambiarCeremonia(evento.target.value)}>
                  <option value="">Todas tus ceremonias</option>
                  {opcionesCeremonia.map(ceremonia => <option key={ceremonia.id} value={ceremonia.id}>{[ceremonia.nombre, fechaColombiana(ceremonia.fecha)].filter(Boolean).join(" · ")}</option>)}
                </select>
              </label>
              <div className="flex items-end"><Button type="submit" className="min-h-11"><Search aria-hidden="true" />Buscar</Button></div>
            </form>}
          {persona ? <Button type="button" variant="outline" className="min-h-11" onClick={() => actualizar({ registro_id: '' })}>Cambiar graduando</Button>
            : <>
              {aplicada.trim().length >= 2 && <EstadoConsulta consulta={personas} cargando="Buscando graduandos…" vacio="No hay graduandos para esta búsqueda." />}
              <ul className="space-y-2">{(personas.datos?.data ?? []).map(inscripcion => <li key={inscripcion.id}>
                <button type="button" className="opcion-tarjeta" disabled={inscripcion.comercializable === false}
                  onClick={() => actualizar({ registro_id: inscripcion.id, contexto_ceremonia: inscripcion.ceremonia_id || ceremoniaFiltro })}>
                  <span className="block font-semibold">{inscripcion.nombre}</span>
                  <span className="block text-sm text-muted-foreground">{inscripcion.ceremonia}{inscripcion.programa ? ' · ' + inscripcion.programa : ''}</span>
                  {inscripcion.comercializable === false && <span className="block text-sm">Administración lo está revisando.</span>}
                </button>
              </li>)}</ul>
              <RegistroOperativo key={alta?.operationId ?? 'registro'} actorId={actorId} alta={alta}
                paquetes={paquetesCarrito} ceremonias={opcionesCeremonia} ceremoniaId={ceremoniaFiltro} enLinea={ceremonias.disponible}
                alRegistrar={resultado => {
                  if (resultado.registro_id && resultado.comercializable === true) {
                    actualizar({ registro_id: resultado.registro_id, alta_operativa: '' });
                  } else if (alta) actualizar({ alta_operativa: '' });
                }} />
            </>}
        </div>
        <div className="space-y-3 border-t pt-4">
          <h2 className="font-heading text-lg font-semibold">Paquetes</h2>
          {alLimite && <p role="status" className="text-sm">Puedes incluir hasta {maximoPaquetesVenta} paquetes en una venta.</p>}
          {ids !== '' && !completos && <EstadoConsulta consulta={cargados} cargando="Comprobando paquetes…" />}
          {ausentes.length > 0 && <p role="alert">{cargados.disponible
            ? 'Hay un paquete que ya no está disponible. Quítalo para continuar.'
            : 'Hay paquetes que necesitan internet para mostrarse.'}</p>}
          {ausentes.map(id => <div key={id} className="rounded-xl border p-3">
            <Button type="button" variant="outline" className="min-h-11" onClick={() => quitarPaquete(id)}>
              <Trash2 aria-hidden="true" />Quitar paquete no disponible
            </Button>
          </div>)}
          {productos.map(paquete => <article key={paquete.id} className="space-y-2 rounded-xl border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <PaqueteVenta {...paquete} />
              <p className="font-semibold tabular-nums">{formatoCOP(String(paquete.precio))}</p>
            </div>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => quitarPaquete(paquete.id)}>
              <Trash2 aria-hidden="true" />Quitar
            </Button>
          </article>)}
          <form className="panel-busqueda" onSubmit={filtrosCatalogo.onSubmit}>
            <label>Buscar paquete
              <Input name="buscar" type="search" placeholder="Busca por nombre" value={textoCatalogo} onChange={evento => {
                cambiarTextoCatalogo(evento.target.value);
                filtrosCatalogo.onChange({ currentTarget: evento.target.form, target: evento.target });
              }} maxLength={120} className="min-h-11" />
            </label>
            <Button type="submit" variant="outline"><Search aria-hidden="true" />Buscar</Button>
          </form>
          <EstadoConsulta consulta={catalogo} cargando="Consultando catálogo…" vacio="No hay paquetes activos para esta búsqueda." />
          <ul className="space-y-2">{(catalogo.datos?.data ?? []).map(paquete => <li key={paquete.id} className="rounded-xl border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold">{paquete.nombre}</p>
                <p className="text-sm text-muted-foreground">{paquete.referencia} · {formatoCOP(String(paquete.precio))}</p>
                <details className="mt-1 text-sm"><summary className="min-h-11 cursor-pointer">Ver qué trae</summary>
                  <ul>{paquete.componentes.map((parte, indice) => <li key={indice}>{parte.cantidad} × {parte.nombre}</li>)}</ul>
                </details>
              </div>
              <Button type="button" variant="outline" className="min-h-11" disabled={alLimite || enCarrito.has(String(paquete.id))}
                onClick={() => fijarPaquetes([...paquetesCarrito, String(paquete.id)])}>
                <Package aria-hidden="true" />{enCarrito.has(String(paquete.id)) ? 'Agregado' : 'Agregar paquete'}
              </Button>
            </div>
          </li>)}</ul>
          <Button asChild variant="outline" className="min-h-11"><Link to={rutaVendedor('catalogo', {
            registro_id: registroId, paquetes: ids, borrador, nueva: 1, contexto_ceremonia: contextoCeremonia, alta_operativa: alta?.operationId,
          })} state={{ origen }}>Abrir catálogo</Link></Button>
        </div>
      </div>
      <div className="min-w-0 space-y-3 self-start rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]">
        <div className="[container-type:inline-size]"><h2 className="text-sm font-medium">{disponible ? 'Total de la venta' : 'Total con el último precio'}</h2>
          <p className="break-words font-heading text-[length:min(1.875rem,10cqi)] font-bold leading-tight tabular-nums">{total !== null ? formatoCOP(total.toString()) : '—'}</p></div>
        {ventaBloqueada && <p role="status" className="text-sm">Administración está revisando a esta persona. Todavía no se le puede vender.</p>}
        {total !== null && total > topeCatalogo && <p role="alert" className="text-sm">El total supera el límite del catálogo.</p>}
        {vendidos.map(uno => <div key={uno.paquete_id} role="status" className="space-y-2 rounded-lg bg-card p-3 text-sm text-card-foreground">
          <p><strong>Ya tiene «{uno.nombre}» en la venta {uno.folio}.</strong> {uno.venta_id ? 'Ábrela para registrar el pago.' : uno.origen === 'portal' ? 'La compró en su portal y la paga desde allí.' : 'La registró otra persona del equipo.'} Si necesita otra copia, pide a Administración que la autorice.</p>
          {uno.venta_id && <Button type="button" className="min-h-11" onClick={() => abrir(uno.venta_id)}>Abrir la venta {uno.folio}</Button>}
        </div>)}
        {enCamino.length > 0 && <p role="status" className="text-sm"><strong>Ya pidió «{enCamino.join('», «')}» en su portal y avisó un pago.</strong> Finanzas lo está verificando. Espera su respuesta antes de vender ese paquete.</p>}
        {pedidos.length > 0 && !repetida && <p role="status" className="text-sm">Pidió «{pedidos.join('», «')}» en su portal y no lo ha pagado. Al registrar esta venta, ese pedido se cierra.</p>}
        {!completa && !ventaBloqueada && !repetida && <p className="text-sm">Selecciona el graduando y al menos un paquete.</p>}
        {cambio && !mensaje && <p role="status">Un paquete cambió desde que guardaste el borrador. Revisa el total.</p>}
        <fieldset className="space-y-2 text-sm" disabled={!completa || Boolean(pendiente)}>
          <legend className="font-medium">Pago de hoy</legend>
          {[['sin', 'No paga hoy'], ['parcial', 'Paga la mitad o más'], ['completo', 'Paga todo']].map(([valor, etiqueta]) =>
            <label key={valor} className="flex min-h-11 items-center gap-2"><input type="radio" name="pago" value={valor} checked={pago === valor} onChange={() => cambiarPago(valor)} />{etiqueta}</label>)}
        </fieldset>
        {pago !== 'sin' && completa && <form ref={formulario} className="grid gap-2 text-sm" onSubmit={evento => evento.preventDefault()}>
          {[['serie', 'Serie del talonario', 40, 'Escribe la serie'], ['referencia_fisica', 'Número del recibo', 64, 'Escribe el número']].map(([nombre, etiqueta, limite, indicacion]) =>
            <label key={nombre} className="grid gap-1 font-medium">{etiqueta}<Input name={nombre} placeholder={indicacion} maxLength={limite} required /></label>)}
          <label className="grid gap-1 font-medium">Cómo pagó<CampoMedio /></label>
          {pago === 'parcial' && <label className="grid gap-1 font-medium">Cuánto paga
            <CampoImporte name="importe_cop" placeholder="Escribe el valor" required maxLength={10} cambiar={(valor, campo) => { campo.value = valor; }} />
            <span className="font-normal">{rangoAbono(mitad, total.toString())}</span>
          </label>}
          {pago === 'completo' && <p>Se registrará {formatoCOP(total.toString())}. Finanzas confirma el pago.</p>}
        </form>}
        {mensaje && <p role="alert">{mensaje}</p>}
        {vencida && <Button className="min-h-11" onClick={comprobar}>Iniciar sesión</Button>}
        {anterior && <Button variant="link" className="min-h-11" onClick={() => abrir(anterior.resultado)}>Ver venta anterior</Button>}
        {pendiente || mensaje ? <Button asChild className="min-h-11" variant={pendiente ? 'default' : 'outline'}>
          <Link to={rutaVendedor('pendientes')}>Ir a Sin enviar</Link>
        </Button> : null}
        {pendiente && <p role="status">Esta venta ya está en Sin enviar. Termínala allí.</p>}
        {completa && !pendiente && <>
          {(registro.local || cargados.local) && <p className="text-sm">Cuando vuelva internet se comprueba el precio antes de registrar.</p>}
          {disponible && <Button className="min-h-11 w-full" disabled={ocupado || registro.isFetching || cargados.isFetching} onClick={prepararConfirmacion}>
            {ocupado ? 'Procesando…' : anterior ? 'Registrar otra venta' : 'Registrar venta'}
          </Button>}
          <Button className="min-h-11 w-full" variant={disponible ? 'outline' : 'default'} disabled={ocupado} onClick={() => guardar(false)}>Guardar sin terminar</Button>
        </>}
      </div>
    </div>
    {solicitudVigente && disponible && <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) revisar(null); }}
      titulo={confirmacion.recibo ? 'Confirmar venta y pago' : 'Confirmar venta'} accion="Confirmar"
      descripcion={<span className="block space-y-2">
        <span className="block">{(confirmacion.anterior ? 'Ya existe una venta con estos paquetes. Se registrará otra venta de ' : 'Se registrará la venta de ') + productos.map(paquete => paquete.nombre).join(', ') + ' para ' + persona.nombre + ' por ' + formatoCOP(confirmacion.total) + '.'}</span>
        <span className="block">{confirmacion.recibo ? 'Paga hoy ' + formatoCOP(confirmacion.recibo.importe_cop) + '. Finanzas lo confirma.' : 'No paga hoy: la venta queda por pagar.'}</span>
      </span>} confirmar={() => guardar(true)} />}
  </section>;
}
