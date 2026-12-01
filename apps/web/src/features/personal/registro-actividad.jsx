import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Paginador } from '@/features/ventas/consulta-comercial';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { fechaColombiana } from '@/shared/utils/fecha-colombiana';
import { etiquetasRoles } from './cliente-personal';

const modulos = {
  cuentas: 'Cuentas internas', eventos: 'Eventos', vinculos: 'Vinculación de graduandos',
  asignaciones: 'Asignaciones comerciales', ventas: 'Ventas y recaudos', gastos: 'Gastos',
  instituciones: 'Solicitudes institucionales', comunicaciones: 'Comunicaciones',
};
const acciones = {
  crear: 'Creó el registro', editar: 'Actualizó el registro', anular: 'Anuló el registro',
  'crear-cuenta': 'Creó la cuenta', 'solicitar-cambio-correo': 'Solicitó un cambio de correo',
  'restablecer-contrasena': 'Restableció su contraseña', 'preparar-principal-qa': 'Preparó la cuenta principal de pruebas',
  'editar-perfil': 'Actualizó su perfil', 'cambiar-correo': 'Cambió su correo de acceso',
  'cambiar-contrasena': 'Cambió su contraseña', 'restablecer-clave': 'Generó una contraseña temporal',
  'iniciar-recuperacion': 'Solicitó recuperación de contraseña', 'revocar-sesiones': 'Revocó sesiones',
  'cambiar-rol': 'Actualizó el rol', suspender: 'Suspendió la cuenta', reactivar: 'Reactivó la cuenta',
  'editar-cuenta': 'Editó la cuenta',
  'crear-evento': 'Programó el evento', 'cancelar-evento': 'Canceló el evento',
  confirmado: 'Vinculó una cuenta', anulado: 'Anuló el vínculo', asignar: 'Asignó al vendedor', retirar: 'Retiró la asignación',
  vender: 'Registró una venta', abonar: 'Registró un recibo', confirmar: 'Confirmó el recaudo', pagar: 'Confirmó el pago del gasto',
  aprobada: 'Aprobó la solicitud', rechazada: 'Rechazó la solicitud',
  'otp_registro-institucion': 'Procesó la verificación institucional', 'otp_registro-graduando': 'Procesó la verificación del graduando',
  'otp_autorizar-cambio-correo': 'Procesó la autorización del correo vigente',
  'otp_cambio-correo': 'Procesó la verificación del correo nuevo', recuperacion: 'Procesó la recuperación de contraseña',
};
const resultados = {
  aceptado: 'Aceptado por el proveedor', encolado: 'En cola', fallido: 'Fallido',
  procesado_local: 'Procesado en entorno local', completada: 'Verificación completada',
  aprobada: 'Aprobada', rechazada: 'Rechazada', confirmado: 'Confirmado',
};

function textoAccion(fila) {
  if (fila.modulo === 'cuentas' && fila.accion.startsWith('crear-')) return 'Creó la cuenta';
  if (fila.modulo === 'cuentas' && fila.accion.startsWith('rol-')) return 'Actualizó el rol';
  return acciones[fila.accion] ?? 'Registró una operación en ' + modulos[fila.modulo];
}

function textoActor(fila) {
  const codigos = fila.rol_historico ? [fila.rol_historico] : fila.roles_actuales;
  const roles = codigos.map(codigo => etiquetasRoles.find(([rol]) => rol === codigo)?.[1] ?? codigo);
  const origen = fila.rol_historico ? 'Rol al momento' : 'Rol actual';
  return (fila.actor ?? 'Actor sin registrar') + (roles.length ? ' · ' + origen + ': ' + roles.join(', ') : '');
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
    retry: false, gcTime: 0,
  });
  const selector = 'block min-h-11 w-full min-w-0 rounded-md border border-input bg-background px-2';
  return <section className="space-y-4" aria-label="Registro de actividad">
    <form aria-label="Filtrar actividad" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" {...formulario}>
      <label>Actor<Input name="actor" maxLength={120} type="search" /></label>
      <label>Rol del actor<select name="rol" className={selector}><option value="">Todos</option>
        {etiquetasRoles.map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Módulo<select name="modulo" className={selector}><option value="">Todos</option>
        {Object.entries(modulos).map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Acción<select name="accion" className={selector}><option value="">Todas</option>
        {Object.entries(acciones).map(([codigo, etiqueta]) => <option key={codigo} value={codigo}>{etiqueta}</option>)}
      </select></label>
      <label>Entidad o referencia<Input name="referencia" maxLength={120} type="search" /></label>
      <label>Desde<Input name="desde" type="date" /></label>
      <label>Hasta<Input name="hasta" type="date" aria-invalid={rangoInvalido} /></label>
      {modificado && <Button type="reset" variant="outline" className="self-end">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isPending && <p role="status">Consultando actividad…</p>}
    {consulta.isError && <p role="alert">No se pudo consultar la actividad. <Button variant="outline" onClick={() => consulta.refetch()}>Reintentar</Button></p>}
    {consulta.data && <>
      <p className="text-sm text-muted-foreground">{consulta.data.total ? consulta.data.total + ' operaciones registradas' : 'Sin actividad para estos filtros.'}</p>
      <ul className="space-y-2">
        {consulta.data.data.map(fila => <li key={fila.fuente + '-' + fila.id}>
          <button type="button" className="w-full space-y-1 break-words rounded-lg border p-3 text-left hover:bg-muted"
            aria-haspopup="dialog" onClick={evento => { activadorDetalle.current = evento.currentTarget; abrirDetalle(fila); }}>
            <span className="block font-semibold">{textoAccion(fila)}</span>
            <span className="block text-sm">{textoActor(fila)}{fila.entidad && ' · ' + fila.entidad}</span>
            <time className="block text-sm text-muted-foreground">{fechaColombiana(fila.fecha)}</time>
          </button>
        </li>)}
      </ul>
      <Paginador pagina={pagina} ultima={consulta.data.last_page} cambiar={cambiarPagina} />
    </>}
    <Dialog open={Boolean(detalle)} onOpenChange={abierto => { if (!abierto) abrirDetalle(null); }}>
      {detalle && <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto break-words rounded-lg"
        onCloseAutoFocus={evento => { evento.preventDefault(); activadorDetalle.current?.focus(); }}>
        <DialogHeader className="pr-6">
          <DialogTitle>{textoAccion(detalle)}</DialogTitle>
          <DialogDescription>{modulos[detalle.modulo]} · {fechaColombiana(detalle.fecha)}</DialogDescription>
        </DialogHeader>
        <dl className="space-y-2">
          <div><dt className="font-medium">Actor</dt><dd>{textoActor(detalle)}</dd></div>
          {detalle.entidad && <div><dt className="font-medium">Entidad</dt><dd>{detalle.entidad}</dd></div>}
          {detalle.referencia && <div><dt className="font-medium">Referencia</dt><dd>{detalle.referencia}</dd></div>}
          <div><dt className="font-medium">Resultado</dt><dd>{detalle.resultado
            ? resultados[detalle.resultado] ?? detalle.resultado : 'Operación registrada'}</dd></div>
        </dl>
      </DialogContent>}
    </Dialog>
  </section>;
}
