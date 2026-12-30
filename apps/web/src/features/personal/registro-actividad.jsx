import { Activity, CalendarDays, ChevronRight, CircleSlash, KeyRound, Mail, Pencil, Plus, Shield } from 'lucide-react';
import { EstadoOperativo } from '@/shared/components/composicion-operativa';
import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Paginador } from '@/shared/components/paginador';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { etiquetasRoles } from './cliente-personal';
import { CampoFecha } from '@/shared/components/campo-fecha';

const modulos = {
  paquetes: 'Paquetes',
  cuentas: 'Cuentas internas', eventos: 'Eventos', vinculos: 'Vinculación de graduandos',
  asignaciones: 'Asignaciones comerciales', ventas: 'Ventas y recaudos', gastos: 'Gastos',
  instituciones: 'Solicitudes institucionales', comunicaciones: 'Comunicaciones',
};
const acciones = {
  'renovar-activacion': 'Solicitó un nuevo enlace de activación',
  'retirar-paquete': 'Retiró un paquete del catálogo', 'restaurar-paquete': 'Restauró un paquete inactivo',
  crear: 'Creó el registro', editar: 'Actualizó el registro', anular: 'Anuló el registro',
  'crear-cuenta': 'Creó la cuenta', 'solicitar-cambio-correo': 'Solicitó un cambio de correo',
  'restablecer-contrasena': 'Restableció su contraseña', 'preparar-principal-qa': 'Preparó la cuenta principal de pruebas',
  'editar-perfil': 'Actualizó su perfil', 'cambiar-correo': 'Cambió su correo de acceso',
  'corregir-correo': 'Cambió el correo de la cuenta', correo_cambiado: 'Avisó el cambio de correo', 'autorizar-copia': 'Autorizó una segunda copia',
  'cambiar-identificador': 'Actualizó el identificador de acceso',
  'clasificar-sin-buzon': 'Clasificó el identificador como acceso sin buzón',
  'retirar-sin-buzon': 'Retiró la clasificación de identificador sin buzón',
  'cambiar-contrasena': 'Cambió su contraseña', 'restablecer-clave': 'Generó una contraseña temporal',
  'iniciar-recuperacion': 'Solicitó recuperación de contraseña', 'revocar-sesiones': 'Revocó sesiones',
  'cambiar-rol': 'Actualizó el rol', suspender: 'Suspendió la cuenta', reactivar: 'Reactivó la cuenta',
  'editar-cuenta': 'Editó la cuenta',
  'crear-evento': 'Programó el evento', 'cancelar-evento': 'Canceló el evento',
  'corregir-documento': 'Corrigió su documento', 'cambiar-celular': 'Cambió su celular',
  cuenta_existente: 'Avisó que el correo ya tenía cuenta',
  automatico: 'La cuenta se unió sola: coincidían el documento y el correo', confirmado: 'Vinculó una cuenta', anulado: 'Anuló el vínculo', asignar: 'Asignó al vendedor', retirar: 'Retiró la asignación',
  pago_reportado: 'Avisó la respuesta a un pago', medio_de_pago: 'Avisó un cambio de los medios de pago', 'vender-portal': 'Compró un paquete en el portal',
  vender: 'Registró una venta', abonar: 'Registró un recibo', confirmar: 'Confirmó el recaudo', pagar: 'Confirmó el pago del gasto',
  aprobada: 'Aprobó la solicitud', rechazada: 'No aprobó la solicitud',
  'otp_registro-institucion': 'Procesó la verificación institucional', 'otp_registro-graduando': 'Procesó la verificación del graduando',
  'otp_cambio-contrasena': 'Procesó el código para cambiar la contraseña',
  'otp_autorizar-cambio-correo': 'Procesó la autorización del correo vigente',
  'otp_cambio-correo': 'Procesó la verificación del correo nuevo', recuperacion: 'Procesó la recuperación de contraseña',
};
const resultados = {
  aceptado: 'Aceptado por el proveedor', encolado: 'En cola', fallido: 'Fallido',
  entregado: 'Entregado', procesado_local: 'Procesado en entorno local', completada: 'Verificación completada',
  aprobada: 'Aprobada', rechazada: 'No aprobada', confirmado: 'Confirmado',
};

function textoAccion(fila) {
  if (fila.modulo === 'cuentas' && fila.accion.startsWith('crear-')) return 'Creó la cuenta';
  if (fila.modulo === 'cuentas' && fila.accion.startsWith('rol-')) {
    const rol = etiquetasRoles.find(([codigo]) => codigo === fila.accion.slice(4));
    return rol ? 'Cambió el rol a ' + rol[1] : 'Actualizó el rol';
  }
  return acciones[fila.accion] ?? 'Registró una operación en ' + modulos[fila.modulo];
}

function etiquetaAfectada(fila) {
  const etiquetas = {
    cuentas: 'Cuenta afectada', evento: 'Evento programado', cancelacion: 'Evento cancelado',
    paquetes: 'Paquete modificado', vinculos: 'Graduando', instituciones: 'Solicitud institucional', gastos: 'Gasto',
    pagos: 'Gasto', asignaciones: 'Vendedor', ventas: 'Paquete',
  };
  return etiquetas[fila.fuente] ?? 'Registro afectado';
}

function rolActor(fila) {
  const codigos = fila.rol_historico ? [fila.rol_historico] : fila.roles_actuales ?? [];
  const roles = codigos.map(codigo => etiquetasRoles.find(([rol]) => rol === codigo)?.[1] ?? codigo);
  if (!roles.length) return null;
  return (fila.rol_historico ? 'Rol al momento · ' : 'Rol actual · ') + roles.join(', ');
}

function iconoOperacion({ accion, modulo }) {
  if (accion.startsWith('crear')) return Plus;
  if (accion.startsWith('editar')) return Pencil;
  if (accion.includes('correo') || modulo === 'comunicaciones') return Mail;
  if (accion.includes('clave') || accion.includes('contrasena')) return KeyRound;
  if (['anular', 'retirar', 'suspender', 'rechazada'].includes(accion)) return CircleSlash;
  if (modulo === 'cuentas') return Shield;
  if (modulo === 'eventos') return CalendarDays;
  return Activity;
}

function resultado(fila) {
  return fila.resultado ? resultados[fila.resultado] ?? 'Resultado registrado' : 'Operación registrada';
}

export default function RegistroActividad({ actorId, cuenta }) {
  const [pagina, cambiarPagina] = useState(1);
  const [filtros, cambiarFiltros] = useState({});
  const [detalle, abrirDetalle] = useState(null);
  const activadorDetalle = useRef(null);
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => {
    cambiarFiltros(nuevos);
    cambiarPagina(1);
  });
  const consulta = useQuery({
    queryKey: ['registro-actividad', actorId, cuenta?.id, pagina, filtros],
    queryFn: async ({ signal }) => (await solicitar('/api/administracion/actividad?' + new URLSearchParams({
      ...filtros, ...(cuenta && { cuenta: cuenta.id }), page: pagina,
    }), signal)).json(),
    retry: false, gcTime: 0, enabled: !rangoInvalido,
  });
  const selector = 'campo-base';
  return <section className="space-y-4" aria-label="Registro de actividad">
    <form aria-label="Filtrar actividad" className="panel-filtros xl:!grid-cols-3" {...formulario}>
      <label>Responsable<Input placeholder="Busca por nombre" name="actor" maxLength={120} type="search" /></label>
      <label>Rol del responsable<select name="rol" className={selector}><option value="">Todos</option>
        {etiquetasRoles.map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Módulo<select name="modulo" className={selector}><option value="">Todos</option>
        {Object.entries(modulos).map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Acción<select name="accion" className={selector}><option value="">Todas</option>
        {Object.entries(acciones).map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Registro o referencia operativa<Input placeholder="Busca por referencia" name="referencia" maxLength={120} type="search" /></label>
      <label>Desde<CampoFecha name="desde" /></label>
      <label>Hasta<CampoFecha name="hasta" aria-invalid={rangoInvalido} /></label>
      {modificado && <Button type="reset" variant="outline" className="self-end">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {!rangoInvalido && consulta.isPending && <p role="status">Consultando actividad…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar la actividad. <Button variant="outline" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {!rangoInvalido && consulta.data && <>
      <p className="text-sm text-muted-foreground">{consulta.data.total ? consulta.data.total + ' operaciones registradas' : 'Sin actividad para estos filtros.'}</p>
      <ul className="space-y-2">
        {consulta.data.data.map(fila => {
          const Icono = iconoOperacion(fila);
          return <li key={fila.fuente + '-' + fila.id}>
            <button type="button" className="flex w-full items-start gap-3 rounded-lg border bg-card p-3 text-left transition duration-150 hover:border-ring hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:items-center"
              aria-haspopup="dialog" onClick={evento => { activadorDetalle.current = evento.currentTarget; abrirDetalle(fila); }}>
              <span className="panel-indicador__icono shrink-0"><Icono aria-hidden="true" className="size-4" /></span>
              <span className="grid min-w-0 flex-1 gap-1.5 break-words sm:grid-cols-[1fr_auto] sm:gap-3">
                <span>
                  <span className="block font-semibold">{textoAccion(fila)}</span>
                  <span className="block text-sm">{fila.actor ?? 'Responsable sin registrar'}</span>
                  {rolActor(fila) && <span className="block text-xs text-muted-foreground">{rolActor(fila)}</span>}
                  {fila.entidad && <span className="mt-1 block text-xs text-muted-foreground">{etiquetaAfectada(fila)} · {fila.entidad}</span>}
                </span>
                <span className="flex flex-wrap items-start gap-1.5 sm:flex-col sm:items-end">
                  <time dateTime={fila.fecha ?? undefined} className="block text-xs text-muted-foreground">{fechaColombiana(fila.fecha)}</time>
                  <EstadoOperativo tono={fila.resultado === 'fallido' ? 'error' : fila.resultado === 'encolado' ? 'aviso' : 'info'}>{resultado(fila)}</EstadoOperativo>
                </span>
              </span>
              <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground sm:mt-0" aria-hidden="true" />
            </button>
          </li>;
        })}
      </ul>
      <Paginador pagina={pagina} ultima={consulta.data.last_page} total={consulta.data.total} desde={consulta.data.from} hasta={consulta.data.to} cambiar={cambiarPagina} />
    </>}
    <Dialog open={Boolean(detalle)} onOpenChange={abierto => { if (!abierto) abrirDetalle(null); }}>
      {detalle && <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto break-words rounded-lg"
        onCloseAutoFocus={evento => { evento.preventDefault(); activadorDetalle.current?.focus(); }}>
        <DialogHeader className="pr-6">
          <DialogTitle>{textoAccion(detalle)}</DialogTitle>
          <DialogDescription>{modulos[detalle.modulo]} · {fechaColombiana(detalle.fecha)}</DialogDescription>
        </DialogHeader>
        <dl className="space-y-2">
          <div><dt className="font-medium">Responsable</dt><dd>{detalle.actor ?? 'Responsable sin registrar'}{rolActor(detalle) && <span className="block text-sm text-muted-foreground">{rolActor(detalle)}</span>}</dd></div>
          {detalle.entidad && <div><dt className="font-medium">{etiquetaAfectada(detalle)}</dt><dd>{detalle.entidad}</dd></div>}
          {['ventas', 'paquetes'].includes(detalle.fuente) && detalle.referencia && <div><dt className="font-medium">Referencia</dt><dd>{detalle.referencia}</dd></div>}
          <div><dt className="font-medium">Resultado</dt><dd>{resultado(detalle)}</dd></div>
        </dl>
      </DialogContent>}
    </Dialog>
  </section>;
}
