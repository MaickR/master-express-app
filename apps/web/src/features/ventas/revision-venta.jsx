import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Package, UsersRound } from 'lucide-react';
import { toast } from 'sonner';
import { useSesion } from '@/features/acceso/contexto-sesion';
import { formatoCOP } from '@/features/finanzas/cliente-gastos';
import { AvatarIniciales } from '@/shared/components/composicion-operativa';
import ConfirmacionAccion from '@/shared/components/confirmacion-accion';
import { Button } from '@/shared/ui/button';
import { fechaColombiana, horaColombiana } from '@/shared/utils/fecha-colombiana';
import { consultarPaqueteActivo } from './cliente-paquetes';
import { rutaVendedor, useConsultaVendedor, useInscripcionAsignada } from './consultas-vendedor';
import { ErrorOperacion, mismaVenta, porResolver, prepararOperacion } from './sincronizar-borradores';
import { EstadoConsulta } from './vistas-vendedor';

export function IdentidadVenta({ registro }) {
  return <div className="flex min-w-0 items-start gap-3">
    <AvatarIniciales nombre={registro.nombre} />
    <div className="min-w-0 space-y-1 break-words text-sm">
      <h3 className="font-heading text-lg font-semibold">{registro.nombre}</h3>
      <p>{[registro.institucion, registro.sede].filter(Boolean).join(' · ')}</p>
      <p>{registro.ceremonia} · {fechaColombiana(registro.fecha)} {horaColombiana(registro.hora)}</p>
      <p className="text-muted-foreground">Inscripción {registro.id} {registro.programa && '· ' + registro.programa}</p>
      {registro.origen_operativo === 'provisional' && <p>Alta operativa pendiente de revisión administrativa. No es una confirmación de la institución.</p>}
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

export function ResultadoVenta({ ficha, nueva }) {
  const titulo = useRef(null);
  useEffect(() => { titulo.current?.focus(); }, [ficha.id]);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      {nueva && <CheckCircle2 className="size-5" aria-hidden="true" />}
      <h2 tabIndex={-1} ref={titulo} className="scroll-mt-24 font-heading text-lg font-semibold">{nueva ? 'Venta registrada' : 'Detalle de venta'}</h2>
      <span className="text-sm text-muted-foreground">{fechaColombiana(ficha.created_at)} · Venta {ficha.id.slice(0, 8)}</span>
    </div>
    <div className="grid gap-4 md:grid-cols-2">
      {ficha.inscripcion && <IdentidadVenta registro={ficha.inscripcion} />}
      <PaqueteVenta nombre={ficha.nombre_paquete} referencia={ficha.referencia} componentes={ficha.componentes} />
    </div>
    <dl className="grid min-[380px]:grid-cols-2 gap-3 rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))] sm:grid-cols-3">
      {[['Total de la venta', ficha.precio_cop], ['Recaudo confirmado', ficha.recaudado_cop],
        ['Saldo por recaudar', ficha.saldo_cop], ['Abonos registrados', ficha.abonado_cop],
        ['Abonos por verificar', ficha.por_verificar_cop], ['Máximo para otro abono', ficha.maximo_cop]].map(([texto, valor]) =>
        <div key={texto}><dt className="text-xs sm:text-sm">{texto}</dt><dd className="break-words text-base font-bold tabular-nums sm:text-lg">{formatoCOP(valor)}</dd></div>)}
    </dl>
  </div>;
}

export default function RevisionVenta({ actorId, filas = [], abrir }) {
  const ubicacion = useLocation();
  const navegar = useNavigate();
  const { comprobar } = useSesion();
  const parametros = new URLSearchParams(ubicacion.search);
  const registroId = parametros.get('registro_id');
  const paqueteId = parametros.get('paquete_id');
  const borrador = parametros.get('borrador');
  const seleccion = { registro_id: registroId, paquete_id: paqueteId, borrador };
  const valido = id => /^[1-9]\d{0,19}$/.test(id ?? '');
  const registro = useInscripcionAsignada(actorId, registroId);
  const paquete = useConsultaVendedor(actorId, ['paquete-activo', paqueteId],
    signal => consultarPaqueteActivo(paqueteId, signal, actorId), valido(paqueteId));
  const [mensaje, avisar] = useState('');
  const [confirmacion, revisar] = useState(null);
  const [ocupado, ocupar] = useState(false);
  const bloqueo = useRef(false);
  const vigente = useRef(true);
  useEffect(() => {
    vigente.current = true;
    return () => { vigente.current = false; };
  }, []);
  const persona = registro.datos;
  const producto = paquete.datos;
  const contenido = { registro_id: registroId, paquete_id: paqueteId, revision_paquete: String(producto?.revision) };
  const relacionadas = filas.filter(fila => mismaVenta(fila, contenido));
  const pendiente = relacionadas.find(porResolver);
  const anterior = relacionadas.filter(f => f.resultado).sort((a, b) => b.actualizadaEn - a.actualizadaEn)[0];
  const local = filas.find(f => f.operationId === borrador);
  const cambio = local && local.contenido.paquete_id === paqueteId && local.contenido.revision_paquete !== contenido.revision_paquete;
  const origen = { seccion: 'ventas', url: ubicacion.pathname + ubicacion.search, estado: ubicacion.state };
  const enlace = (seccion, texto, Icono) => <Button asChild variant="outline" className="min-h-11">
    <Link to={rutaVendedor(seccion, seleccion)} state={{ origen }}><Icono aria-hidden="true" />{texto}</Link>
  </Button>;
  async function guardar(confirmar) {
    if (bloqueo.current || !completa || (confirmar && (!disponible || !navigator.onLine)) ||
      (!disponible && Date.now() >= (registro.local?.venceEn ?? 0))) return;
    bloqueo.current = true;
    ocupar(true);
    avisar('');
    let sincronizar = false;
    try {
      const fila = await prepararOperacion(actorId, { tipo: 'venta', operationId: borrador || undefined, contenido },
        confirmar, confirmar ? confirmacion.anterior : anterior?.operationId);
      sincronizar = Boolean(fila.resultado);
      if (!vigente.current) return;
      if (fila.resultado) {
        abrir(fila.resultado, true);
      } else if (fila.estado === 'borrador') {
        toast.success('Borrador guardado en este dispositivo.', {
          position: 'top-center', duration: 2200, style: { marginTop: '3rem', pointerEvents: 'none' },
        });
        navegar(rutaVendedor('pendientes'));
      } else if ([401, 403, 419].includes(fila.codigo)) {
        comprobar();
      } else if (fila.estado === 'conflicto') {
        revisar(null);
        avisar(fila.aviso === 'Cambió la revisión del paquete.' ? 'El paquete cambió. Revisa el nuevo total antes de confirmar.'
          : fila.aviso === 'El evento de la inscripción fue cancelado.' ? 'La ceremonia fue cancelada.'
          : fila.aviso === 'Paquete no disponible.' ? 'El paquete ya no está disponible. Elige otro.'
          : fila.aviso === 'La operación tiene otro contenido.' ? 'La operación ya está asociada a otros datos. Revisa las ventas antes de continuar.'
          : 'La operación entró en conflicto. Verifica la asignación y el paquete en Operaciones pendientes.');
        await Promise.all([registro.refetch(), paquete.refetch()]);
      } else avisar('No se confirmó el resultado. Recupera la operación guardada en este dispositivo.');
    } catch (error) {
      if (vigente.current) avisar(error instanceof ErrorOperacion ? error.message : 'No se pudo verificar el almacenamiento local. Revisa Operaciones pendientes antes de continuar.');
    } finally {
      window.dispatchEvent(new CustomEvent('borrador-comercial', { detail: { sincronizar } }));
      bloqueo.current = false;
      ocupar(false);
    }
  }
  const ventaBloqueada = persona?.comercializable === false;
  const completa = persona && producto && !ventaBloqueada;
  const solicitudVigente = completa && confirmacion?.revision === producto.revision;
  const disponible = registro.disponible && paquete.disponible;
  useEffect(() => {
    if (confirmacion && (!solicitudVigente || !disponible)) {
      revisar(null);
      avisar('La selección o la conexión cambió. Revisa los datos antes de confirmar.');
    }
  }, [confirmacion, solicitudVigente, disponible]);
  const vencida = [registro.estado, paquete.estado].some(estado => [401, 419].includes(estado));
  return <section aria-label="Nueva venta" className="space-y-3">
    <div className="grid min-w-0 gap-4 rounded-xl border bg-card p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.6fr)]">
      <div className="min-w-0 divide-y">
        <div className="space-y-3 pb-4">
          {persona ? <IdentidadVenta registro={persona} /> : registroId && !valido(registroId) ? <p role="alert">Inscripción no disponible.</p> : registroId && <EstadoConsulta consulta={registro} cargando="Comprobando inscripción…" />}
          {enlace('graduandos', persona ? 'Cambiar graduando' : 'Elegir graduando', UsersRound)}
        </div>
        <div className="space-y-3 pt-4">
          {producto ? <PaqueteVenta {...producto} /> : paqueteId && !valido(paqueteId) ? <p role="alert">Paquete no disponible.</p> : paqueteId && <EstadoConsulta consulta={paquete} cargando="Comprobando paquete…" />}
          {enlace('catalogo', producto ? 'Cambiar paquete' : 'Elegir paquete', Package)}
        </div>
      </div>
      <div className="min-w-0 space-y-3 self-start rounded-xl bg-[hsl(var(--primary-suave))] p-4 text-[hsl(var(--primary-suave-foreground))]">
        <div className="[container-type:inline-size]"><h2 className="text-sm font-medium">{disponible ? 'Total de la venta' : 'Último precio conocido'}</h2>
          <p className="break-words font-heading text-[length:min(1.875rem,10cqi)] font-bold leading-tight tabular-nums">{producto ? formatoCOP(String(producto.precio)) : '—'}</p></div>
        {ventaBloqueada && <p role="status" className="text-sm">Esta inscripción está pendiente de revisión administrativa. No se puede registrar una venta.</p>}
        {!completa && !ventaBloqueada && <p className="text-sm">Selecciona la inscripción y el paquete para revisar la venta.</p>}
        {cambio && producto && !mensaje && <p role="status">El paquete cambió desde que guardaste el borrador.</p>}
        {mensaje && <p role="alert">{mensaje}</p>}
        {vencida && <Button className="min-h-11" onClick={comprobar}>Iniciar sesión</Button>}
        {anterior && <Button variant="link" className="min-h-11" onClick={() => abrir(anterior.resultado)}>Ver venta anterior</Button>}
        {pendiente || mensaje ? <Button asChild className="min-h-11" variant={pendiente ? 'default' : 'outline'}>
          <Link to={rutaVendedor('pendientes')}>Operaciones pendientes</Link>
        </Button> : null}
        {pendiente && <p role="status">Hay un envío sin resolver para esta selección.</p>}
        {completa && !pendiente && <>
          {registro.local && <p className="text-sm">
            <span className="block">Copia local · {fechaColombiana(registro.local.sincronizadaEn)}</span>
            Al reconectarte, se verificarán la asignación y el precio antes de registrar la venta.
          </p>}
          {disponible && <Button className="min-h-11 w-full" disabled={ocupado || registro.isFetching || paquete.isFetching}
            onClick={() => revisar({ revision: producto.revision, anterior: anterior?.operationId })}>
            {ocupado ? 'Procesando…' : anterior ? 'Registrar otra venta' : 'Registrar venta'}
          </Button>}
          <Button className="min-h-11 w-full" variant={disponible ? 'outline' : 'default'} disabled={ocupado} onClick={() => guardar(false)}>Guardar borrador</Button>
        </>}
      </div>
    </div>
    {solicitudVigente && disponible &&
      <ConfirmacionAccion abierta cambiar={abierta => { if (!abierta) revisar(null); }} titulo="Confirmar venta"
        descripcion={(confirmacion.anterior ? 'Ya registraste este paquete. ¿Registrar otra venta de ' : '¿Registrar ') +
          producto.nombre + ' para ' + persona.nombre + ' por ' + formatoCOP(String(producto.precio)) + '?'}
        accion="Confirmar venta" confirmar={() => guardar(true)} />}
  </section>;
}
