# Permisos

La interfaz no concede permisos. Laravel autoriza la acción, el recurso y el ámbito. Una cuenta con varios roles necesita una concesión completa para cada acción. Los filtros y los identificadores enviados por el cliente no amplían el alcance.

El acceso de Vendedor y Finanzas está implementado y requiere `comercial.habilitado`. Esta matriz describe el alcance del código vigente. La validación comercial de la matriz y del ámbito definitivo sigue abierta en [ME-PREGUNTAS-ERNESTO](ME-PREGUNTAS-ERNESTO.md).

| Acción | Administrador | Vendedor | Finanzas |
| --- | --- | --- | --- |
| Entrar a su panel y usar Mi perfil | Implementado | Implementado, si el comercio está habilitado para el ingreso de una cuenta solo Vendedor | Implementado en el mismo sentido |
| Crear la cuenta y reemplazar el rol | Implementado. El servidor asigna el rol | Denegado | Denegado |
| Clasificar un identificador interno sin buzón | Implementado. Otro administrador, con auditoría y revocación de las sesiones del titular. No aplica a la propia cuenta ni a la principal | Denegado | Denegado |
| Cambiar el identificador sin buzón de la propia cuenta | Solo si un administrador ya clasificó esa cuenta. Exige contraseña actual o prueba de identidad vigente | Implementado en la cuenta clasificada | Implementado en la cuenta clasificada |
| Asignar o retirar una inscripción | Implementado, con flag comercial y tabla de auditoría | Denegado | Denegado |
| Autorizar o retirar vendedores de una ceremonia | Implementado con el mismo permiso de cuentas y flag comercial. No crea asignaciones individuales | Denegado | Denegado |
| Registrar un graduando en una ceremonia autorizada | Denegado en esa ruta | Provisional, solo con autorización de ceremonia. No edita datos oficiales ni crea cuenta de portal | Denegado |
| Resolver una revisión de identidad operativa | Implementado. Confirmar habilita la venta si hay documento. Corresponder no fusiona ni borra | Denegado | Denegado |
| Consultar inscripciones asignadas y catálogo activo | Catálogo de gestión | Implementado, solo su asignación y eventos no cancelados | No es su flujo de venta |
| Registrar venta de uno o varios paquetes, y su abono | Denegado en el alta de venta | Provisional, dentro del ámbito vigente. No fija precios ni confirma el recaudo | Denegado |
| Confirmar recaudo en servidor | Denegado en esa ruta | Denegado | Provisional. Otra persona confirma |
| Ver una venta fuera del ámbito vigente | Consulta global | Denegado | Consulta de Finanzas |
| Consultar recibos y autoría histórica | Consulta comercial global, con autoría en el detalle histórico de venta | Recibos propios del ámbito. Sin modo histórico administrativo | Consulta comercial global, con autoría en el detalle histórico de venta |
| Exportar ventas y consultar conciliación | Implementado | Denegado | Implementado. Conciliación requiere además Gastos y la tabla de pagos |
| Registrar, editar o anular un gasto | Según la política de Gastos. Un pago registrado bloquea editar o anular | Denegado | Denegado |
| Consultar gastos pendientes y confirmar el pago en servidor | Denegado en el flujo de confirmación | Denegado | Implementado con Gastos habilitado. Confirma una persona distinta de quien registró |
| Leer los reportes operativos de Administración | Según las políticas del informe | Denegado | Denegado sin la concesión de Administración |
| Cambiar instituciones, ceremonias, precios, usuarios o asignaciones | Según su panel | Denegado | Denegado |
| Confirmar dinero únicamente en almacenamiento local | Denegado | Denegado | Denegado |

Graduando e Institución no reciben facultades nuevas. Inventario sigue sin destino operativo.

## Historial y acceso vigente

La recuperación de un alta operativa requiere el rol Vendedor, la cuenta autora y la autorización vigente de la misma ceremonia. Una preparación del dispositivo solo conserva el contexto para retomar la tarea.

La [regla de rotación](ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada) confirma la consulta histórica autorizada. Administración consulta la actividad de cuentas y asignaciones. Administración y Finanzas pueden buscar ventas por autor y consultar sus recibos. Solo Finanzas confirma recaudos y debe ser una persona diferente de quien registró el abono.

En Cuentas internas, suspender o reemplazar el rol revoca sesiones. Reactivar conserva la identidad y los roles existentes. Restituir el rol exige seleccionar Vendedor de nuevo. Las asignaciones permanecen hasta su retiro explícito. Antes de restituir el acceso, revise las asignaciones vigentes. El reemplazo sustituye todos los roles internos del destinatario y no admite cuentas con roles externos ni la principal.

El vendedor conserva únicamente las ventas propias con asignación vigente. El reemplazo no hereda las ventas del anterior. La pregunta 18 identifica las posibles excepciones aún sin aprobar.
