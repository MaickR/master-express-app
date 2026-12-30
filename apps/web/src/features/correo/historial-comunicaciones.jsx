import FichaComunicacion from './ficha-comunicacion';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { solicitar } from '@/features/acceso/cliente-sesion';
import { Button, buttonVariants } from '@/shared/ui/button';
import { Paginador } from '@/shared/components/paginador';
import { useFiltrosAutomaticos } from '@/shared/hooks/usar-filtros-automaticos';
import { CampoFecha } from '@/shared/components/campo-fecha';

const estados = { encolado: 'Encolado', aceptado: 'Aceptado por el transporte', fallido: 'Fallido', procesado_local: 'Procesado en el entorno local', completada: 'Completada' };
const tonos = { encolado: 'aviso', aceptado: 'info', entregado: 'exito', fallido: 'error', completada: 'exito' };
const tipos = { 'otp_registro-institucion': 'Código institucional', 'otp_registro-graduando': 'Código de graduando', 'otp_cambio-correo': 'Cambio de correo', 'otp_cambio-contrasena': 'Código para cambiar la contraseña', 'otp_autorizar-cambio-correo': 'Autorización del correo vigente', activacion: 'Activación institucional', recuperacion: 'Recuperación de acceso',
  cuenta_existente: 'Correo que ya tenía cuenta', pago_reportado: 'Respuesta a un pago', medio_de_pago: 'Cambio de medios de pago', correo_cambiado: 'Aviso de cambio de correo', fotos_listas: 'Fotos listas', ceremonia_cambiada: 'Ceremonia cambiada o cancelada' };

export default function HistorialComunicaciones({ actorId }) {
  const [pagina, cambiar] = useState(1);
  const [filtros, filtrar] = useState({});
  const { formulario, modificado, rangoInvalido } = useFiltrosAutomaticos(nuevos => { filtrar(nuevos); cambiar(1); });
  const consulta = useQuery({
    queryKey: ['comunicaciones', actorId, 'historial', pagina, filtros], gcTime: 0, retry: false, enabled: !rangoInvalido, refetchInterval: 20000,
    queryFn: async ({ signal }) => (await solicitar('/api/administracion/comunicaciones/historial?' + new URLSearchParams({ ...filtros, page: pagina }), signal)).json(),
  });
  return <section className="space-y-3"><h3 className="font-heading text-lg font-semibold">Verificación, activación y recuperación</h3>
    <form aria-label="Filtrar historial de comunicaciones" className="panel-filtros" {...formulario}>
      <label>Tipo<select name="tipo" className="campo-base"><option value="">Todos</option>{Object.entries(tipos).map(([clave,nombre]) => <option key={clave} value={clave}>{nombre}</option>)}</select></label>
      <label>Estado<select name="estado" className="campo-base"><option value="">Todos</option>{Object.entries(estados).map(([clave,nombre]) => <option key={clave} value={clave}>{nombre}</option>)}</select></label>
      <label>Desde<CampoFecha name="desde" /></label><label>Hasta<CampoFecha name="hasta" /></label>
      {modificado && <Button type="reset" variant="outline">Limpiar filtros</Button>}
      {rangoInvalido && <p role="alert" className="text-sm text-error">La fecha final debe ser igual o posterior a la inicial.</p>}
    </form>
    {consulta.isSuccess && consulta.data.disponible === false && <p>Esta consulta todavía no está habilitada en el entorno.</p>}
    {!rangoInvalido && consulta.isPending && <p role="status">Consultando historial…</p>}
    {consulta.isError && <p role="status">No se pudo consultar el historial.{' '}
      <button type="button" className={buttonVariants({ variant: 'link' })} onClick={() => consulta.refetch()}>Reintentar historial</button>
    </p>}
    {!rangoInvalido && consulta.isSuccess && consulta.data.disponible !== false && <>
      {!consulta.data.total && <p className="panel-estado">Sin eventos registrados.</p>}
      <div className="grid gap-3 lg:grid-cols-2">{consulta.data.data.map(fila => <FichaComunicacion key={fila.id}
        titulo={tipos[fila.tipo] ?? 'Verificación'} referencia={'Comunicación ' + fila.id} fecha={fila.created_at}
        estado={fila.estado === 'entregado' ? 'Entregado al buzón' : estados[fila.estado] ?? 'Estado sin registrar'} tono={tonos[fila.estado]}
        detalle={fila.estado === 'aceptado' ? 'El proveedor aceptó el mensaje. La entrega al buzón sigue sin verificar.' : undefined} />)}</div>
      <Paginador pagina={pagina} ultima={consulta.data.last_page} total={consulta.data.total} desde={consulta.data.from} hasta={consulta.data.to} cambiar={cambiar} /></>}
  </section>;
}
