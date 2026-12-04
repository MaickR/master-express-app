# Vendedor

Especificación operativa. Las prioridades no obligan a construir el módulo completo en la primera fase. Lo marcado como habilitado en ME-VEN-01 es lo que el panel muestra porque ya tiene función. El resto permanece propuesto.

## Prioridad

P1. Panel principal, ceremonias, graduandos, catálogo, ventas y recibos, abonos y cartera básica, operaciones pendientes, historial comercial básico, Mi perfil, y la operación sin conexión. Las confirmaciones, los errores y los estados de sincronización forman parte de esa operación. No son un centro de notificaciones.

P2. Indicadores avanzados, reportes comerciales avanzados e historial ampliado cuando exista regla de reasignación.

P3. Centro de notificaciones.

## Habilitado en ME-VEN-01

El destino sigue siendo `/comercial/ventas`. El panel reutiliza `PanelOperativo`, el menú de cuenta, el tema, la conexión y Mi perfil. No hay un segundo login ni otro formulario de perfil.

| Destino | Función real |
| --- | --- |
| Panel Principal | Bienvenida, rol Vendedor, estado de inscripciones asignadas y estado de conexión. Sin cifras financieras nuevas. |
| Ventas y recibos | La consulta comercial existente: inscripción, paquete activo, registro, listado y abono dentro del detalle. |
| Operaciones pendientes | Cola local existente. |
| Mi perfil | Pantalla compartida. El regreso usa `/comercial/ventas`. |
| Cerrar sesión | Acción del panel. |

Mis ceremonias, Mis graduandos y Catálogo no tienen pantalla propia en esta fase. Se consultan al registrar la venta. Abonos y cartera no tienen tablero aparte: el abono se registra en el detalle y no se calculan indicadores nuevos. El historial básico es el listado de ventas del ámbito vigente. El historial después de retirar la asignación no se muestra al vendedor.

## Fases siguientes

- ME-VEN-02. Ceremonias, graduandos y catálogo como consultas propias, en línea y con el hueco offline explícito.
- ME-VEN-03. Recorrido de venta en pasos y protección contra un segundo `operation_id` para la misma intención. Esta protección es obligatoria antes de cerrar esa fase. Hoy «Guardar borrador» puede crear un UUID distinto del envío en línea. Es un riesgo observado en el código, no un defecto reproducido en ME-VEN-01, y no se corrige aquí.
- ME-VEN-04. Abonos, saldo financiero y máximo para registrar, con nombres distintos.
- ME-VEN-05. Cola, conflictos, reinicio y copia mínima autorizada.
- ME-VEN-06. Indicadores y historial ampliado, solo con fórmulas y regla de reasignación confirmadas.
- ME-VEN-07. QA de cierre.

## Riesgos documentados

No se declaran defectos reproducidos en ME-VEN-01. No se resuelven en esta fase.

- El `operation_id` del formulario en línea vive en el estado de la pantalla y se pierde al recargar.
- Un reintento con respuesta ambigua debe reutilizar ese identificador. En la cola local sí se conserva. En el formulario, guardar borrador genera otro.
- Esa diferencia puede producir otra venta si la inscripción admite más de una. La protección queda para ME-VEN-03.
- La consulta offline autorizada de ceremonias, graduandos y catálogo no está implementada. La cola no sustituye esa consulta.
- El saldo financiero resta abonos confirmados. El máximo para un abono nuevo resta todos los abonos registrados.
- Un paquete inactivo o con otra revisión responde conflicto y no crea otra venta con el mismo `operation_id`.
- Retirar la asignación oculta la venta al vendedor y la conserva en la base.
- Una referencia física repetida en la misma serie responde conflicto.
- Una venta nueva se rechaza si el evento fue cancelado. El efecto de un abono sobre una venta de un evento cancelado después no tiene regla aprobada.
- El historial visible tras la reasignación espera la decisión de Ernesto.
- El reintento idempotente queda sujeto a la sesión y al ámbito vigentes. No debe devolver datos de un ámbito revocado.

## Contratos que no cambian en ME-VEN-01

Alta de venta: `operation_id`, `registro_id`, `paquete_id`, `revision_paquete`.

Abono: `operation_id`, `serie`, `referencia_fisica`, `medio`, `importe_cop`.

El flag `comercial.habilitado` sigue siendo el interruptor del módulo. Habilitar al vendedor no agrega permisos a Finanzas, Administrador ni a otros roles.
