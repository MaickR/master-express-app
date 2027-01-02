# Permisos

La interfaz no concede permisos. Laravel autoriza la acción, el recurso y el ámbito. Una cuenta con varios roles necesita una concesión completa para cada acción. Los filtros y los identificadores enviados por el cliente no amplían el alcance.

El acceso de Vendedor y Finanzas está implementado y requiere `comercial.habilitado`. Taller usa el código `inventario` y ve todos los pedidos de prendas, salvo que Administración limite la cuenta. Ese acceso no reutiliza las asignaciones de Vendedor ni abre ventas, dinero o existencias. Esta matriz describe el alcance del código vigente. La validación comercial de la matriz y del ámbito definitivo sigue abierta en [ME-PREGUNTAS-ERNESTO](ME-PREGUNTAS-ERNESTO.md).

| Acción | Administrador | Vendedor | Finanzas |
| --- | --- | --- | --- |
| Entrar a su panel y usar Mi perfil | Implementado | Implementado, si el comercio está habilitado para el ingreso de una cuenta solo Vendedor | Implementado en el mismo sentido |
| Crear la cuenta y reemplazar el rol | Implementado. El servidor asigna el rol | Denegado | Denegado |
| Clasificar un identificador interno sin buzón | Implementado. Otro administrador, con auditoría y revocación de las sesiones del titular. No aplica a la propia cuenta ni a la principal | Denegado | Denegado |
| Cambiar el identificador sin buzón de la propia cuenta | Solo si un administrador ya clasificó esa cuenta. Exige haber ingresado hace poco | Implementado en la cuenta clasificada | Implementado en la cuenta clasificada |
| Cambiar el correo de otra persona que perdió el suyo | Implementado, con motivo y registro. Avisa a los dos correos y cierra sus sesiones | Denegado | Denegado |
| Autorizar una segunda copia del mismo paquete | Implementado, con motivo. Sirve una vez | Denegado | Denegado |
| Asignar o retirar una inscripción | Implementado, con flag comercial y tabla de auditoría | Denegado | Denegado |
| Autorizar o retirar vendedores de una ceremonia | Implementado con el mismo permiso de cuentas y flag comercial. No crea asignaciones individuales | Denegado | Denegado |
| Registrar un graduando en una ceremonia autorizada | Denegado en esa ruta | Provisional, solo con autorización de ceremonia. No edita datos oficiales ni crea cuenta de portal | Denegado |
| Resolver una revisión de identidad operativa | Implementado. Confirmar habilita la venta si hay documento. Corresponder no fusiona ni borra | Denegado | Denegado |
| Consultar inscripciones asignadas y catálogo activo | Catálogo de gestión | Implementado, solo su asignación y eventos no cancelados | No es su flujo de venta |
| Registrar venta de uno o varios paquetes, y su abono | Denegado en el alta de venta | Provisional, dentro del ámbito vigente. No fija precios ni confirma el recaudo | Denegado |
| Anular una venta sin pagos | Con motivo, cualquiera | Con motivo, solo las suyas | Denegado |
| Corregir un recibo sin confirmar | Denegado | Solo el que registró | Denegado. Avisa qué no coincide |
| Confirmar recaudo en servidor | Denegado en esa ruta | Denegado | Provisional. Otra persona confirma |
| Ver una venta fuera del ámbito vigente | Consulta global | Denegado | Consulta de Finanzas |
| Consultar recibos y autoría histórica | Consulta comercial global, con autoría en el detalle histórico de venta | Recibos propios del ámbito. Sin modo histórico administrativo | Consulta comercial global, con autoría en el detalle histórico de venta |
| Exportar ventas y consultar conciliación | Implementado | Denegado | Implementado. Conciliación requiere además Gastos y la tabla de pagos |
| Registrar, editar o anular un gasto | Según la política de Gastos. Un pago registrado bloquea editar o anular | Denegado | Denegado |
| Consultar gastos pendientes y confirmar el pago en servidor | Denegado en el flujo de confirmación | Denegado | Implementado con Gastos habilitado. Confirma una persona distinta de quien registró |
| Leer los reportes operativos de Administración | Según las políticas del informe | Denegado | Denegado sin la concesión de Administración |
| Cambiar instituciones, ceremonias, precios, usuarios o asignaciones | Según su panel | Denegado | Denegado |
| Confirmar dinero únicamente en almacenamiento local | Denegado | Denegado | Denegado |

Las facultades de [Graduando](#graduando) y de [Institución](#institución) están en su sección. Taller está en su [sección](#taller).

Desde ME-TAL-F3, Taller registra movimientos físicos en todos los lugares o, si la cuenta está limitada, solo en los que Administración le concede con nombre: conteo inicial, entradas, ingreso desde producción, consumo, daño, inspección, diferencia, apartado, liberación, entrega, préstamo y devolución. Con la concesión de ubicación no se abren ceremonias, y con la de ceremonia no se abren ubicaciones; apartar y despachar exigen las dos. Administración crea, edita e inactiva ubicaciones, concede y revoca su acceso, agrega prendas y corrige el conteo. Los demás movimientos físicos no los hace (403). Vendedor, Finanzas, Colaborador, Graduando e Institución no ven el inventario (403). La [entrega de ME-TAL-F3](../historial/ME-TAL-F3.md) precisa el contrato.

## Taller

El acceso se decide en una sola función (`AmbitoTaller`), que usan lecturas, escrituras y reintentos. El [diseño de Taller y producción](ME-TALLER-PRODUCCION.md) manda en los casos límite.

| Acción | Administrador | Taller sin límite | Taller limitado | Otras cuentas |
| --- | --- | --- | --- | --- |
| Ver pedidos y avance | Todos | Toda ceremonia que tenga pedido | Solo las ceremonias elegidas | Denegado |
| Armar, cambiar o quitar un pedido | Sí | No | No | Denegado |
| Ver qué lleva cada graduando: nombre y grupo | Sí | Sí | Solo en sus ceremonias | Denegado |
| Anotar y corregir terminadas, entregar, recibir y marcar visto | No | Sí | Solo en sus ceremonias y lugares | Denegado |
| Ver la bodega | Toda | Toda | Solo sus lugares | Denegado |
| Corregir el conteo | Sí | Sí | Solo en sus lugares | Denegado |
| Agregar una prenda con sus tallas | Sí | Una por una, en su lista de prendas | Una por una, en su lista de prendas | Denegado |
| Sumar las que llegaron, apartar dañadas, arreglar y dar de baja | No | Sí | Solo en sus lugares | Denegado |
| Administrar lugares, decir qué prenda trae un paquete y limitar cuentas | Sí | No | No | Denegado |

- Sin límite no hacen falta concesiones. Una cuenta limitada conserva las concesiones de ceremonia y de lugar que ya tenía.
- Una cuenta que además tiene otro rol no gana ni pierde nada en ese otro rol.
- Taller no recibe teléfono, correo, documento ni precios. Institución y Graduando no ven prendas ni su avance: las rutas de Taller les responden 403.

## Institución

El rol `institucion` no alcanza por sí solo: hace falta un vínculo activo con la institución. Laravel resuelve institución y sede en cada lectura, conteo, descarga, escritura y reintento (`AmbitoInstitucional`). Lo ajeno y lo inexistente reciben el mismo mensaje. Las reglas salen del [plan del rol](ME-INSTITUCION.md) y siguen provisionales en las [preguntas 54 a 66](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-institución).

| Acción | Principal | Apoyo | Administración |
| --- | --- | --- | --- |
| Ver graduaciones, graduandos y solicitudes | Toda la institución | Solo sus sedes | Todas |
| Pedir una graduación o un cambio, responder y retirar lo pedido | Sí | En sus sedes | Decide: aprueba, pide un dato o no aprueba |
| Pedir la cancelación | Sí | No | Decide |
| Agregar y renombrar sedes, y proponer representantes | Sí | No | Crea y renombra sedes, invita y aprueba |
| Agregar, corregir, mover de ceremonia, quitar, subir y confirmar el listado | Sí | En sus sedes | Decide las filas en revisión |
| Mover o quitar a quien tiene venta, prenda o cuenta | Se pide como solicitud | Se pide como solicitud | Decide |
| Cambiar nombre, NIT o ciudad | Se pide como solicitud | Se pide como solicitud | Sí |
| Crear una institución o suspender, limitar y reactivar un acceso | No | No | Sí. Aplica en la siguiente consulta |
| Ver ventas, saldos, pagos, prendas, responsable, observaciones, correo o teléfono | No | No | Según su matriz |

El documento de un graduando le llega a la institución con solo los últimos cuatro números. Cada dato tiene un dueño: la programación es de Administración, el listado de la institución, las ventas de Vendedor y Finanzas, y las prendas de Taller. La tabla completa está en [Quién manda sobre cada dato](ME-INSTITUCION.md#quién-manda-sobre-cada-dato).

Al aprobar una segunda cuenta para una institución que ya existe, Administración debe escribir cómo comprobó a la persona.

## Graduando

El rol `graduando` no alcanza por sí solo: hace falta una unión activa con una persona del listado y la autorización de uso de datos aceptada. Laravel lo comprueba en cada lectura, escritura y archivo (`PortalGraduando`). Lo ajeno y lo inexistente reciben el mismo mensaje. Las reglas salen del [plan del rol](ME-GRADUANDO.md) y siguen provisionales en las [preguntas 67 a 78](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-graduando).

| Acción | Graduando | Administración | Finanzas | Vendedor |
| --- | --- | --- | --- | --- |
| Ver sus ceremonias, su compra, su saldo y sus abonos | Solo lo suyo | Consulta comercial | Consulta comercial | Solo sus ventas |
| Buscar su graduación | Sí. La respuesta es siempre la misma | Compara y decide | No | No |
| Unir, separar o descartar una cuenta | No | Sí, con historial | No | No |
| Cambiar celular, correo y contraseña | Los suyos, con códigos | El correo, con motivo y registro | No | No |
| Cambiar nombre, documento o datos de la graduación | No. Solo los lee | Sí | No | No |
| Pedir un paquete del portal | Sí, si no lo tiene ya | Autoriza una segunda copia | No | No |
| Avisar un pago, corregirlo y ver su comprobante | Los suyos, con archivo obligatorio | Los ve con su comprobante, sin decidir | Ve y responde | Solo ve que hay un pago avisado en su venta |
| Decidir sobre un pago avisado | No | No | Sí. No puede ser quien lo avisó | No |
| Definir los medios de pago | Los ve para pagar | Sí, con identidad confirmada e historial | No | No |
| Subir, publicar y retirar fotos | No | Sí, con historial | No | No |
| Ver y descargar fotos | Las suyas publicadas. Con saldo, solo la muestra | Las ve para revisarlas | No | No |
| Decir cómo recibe las impresas | Sí, con la compra pagada y hasta «Enviado» | Marca enviado, entregado o devuelto | No | No |
| Escribir por Ayuda | Sí, y lee la respuesta | Responde y resuelve | No | No |

Institución, Taller y Colaborador tampoco ven fotos, envíos ni mensajes. Ninguna respuesta del portal trae prendas, notas internas, vendedor, comisiones ni datos de otra persona.

## Historial y acceso vigente

La recuperación de un alta operativa requiere el rol Vendedor, la cuenta autora y la autorización vigente de la misma ceremonia. Una preparación del dispositivo solo conserva el contexto para retomar la tarea.

La [regla de rotación](ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada) confirma la consulta histórica autorizada. Administración consulta la actividad de cuentas y asignaciones. Administración y Finanzas pueden buscar ventas por autor y consultar sus recibos. Solo Finanzas confirma recaudos y debe ser una persona diferente de quien registró el abono.

En Cuentas internas, suspender o reemplazar el rol revoca sesiones. Reactivar conserva la identidad y los roles existentes. Restituir el rol exige seleccionar Vendedor de nuevo. Las asignaciones permanecen hasta su retiro explícito. Antes de restituir el acceso, revise las asignaciones vigentes. El reemplazo sustituye todos los roles internos del destinatario y no admite cuentas con roles externos ni la principal.

El vendedor conserva únicamente las ventas propias con asignación vigente. El reemplazo no hereda las ventas del anterior. La pregunta 18 identifica las posibles excepciones aún sin aprobar.

En ME-TAL-F4A, quien opera Taller y ve la ceremonia puede corregir o quitar la asignación individual que todavía no está lista. Administración no escribe producción. Una ceremonia cancelada no admite preparación ni despacho nuevos.

## Control financiero por acción

Matriz de `041a982` actualizada en ME-FIN-F1. A representa Administración, F Finanzas y V Vendedor, cada uno sin roles adicionales. El grupo Otras cuentas incluye Colaborador, Graduando, Institución e Inventario sin concesión financiera. Una cuenta suspendida, sesión revocada o cambio de clave pendiente no puede operar. Cada lectura exige autorización vigente.

| Acción y recurso | Ámbito | A | F | V | Otras cuentas | Multirrol habilitado |
| --- | --- | --- | --- | --- | --- | --- |
| Entrar en `/comercial/finanzas` y consultar `panel-finanzas` | Propia sesión, Comercial | No | Sí | No | No | Solo con F |
| Consultar ventas y recibos | Global comercial para A/F, provisional para F | Sí | Sí | Solo autor y ámbito vigente | No | En modo propio exigir V y ámbito propio, en histórico A o F |
| Seleccionar `abono_id` en el detalle histórico | Solo si coincide con la venta solicitada | No | Sí | No | No | Solo con F y sin modo propio ni página |
| Consultar autores, incluso tras rotación | Historial de ventas y recibos | Sí | Sí | Sin historial administrativo | No | A o F, sin combinar historial con propias |
| Registrar venta o abono | Asignación vigente, venta propia al abonar | No | No | Sí | No | Solo con V y su ámbito |
| Confirmar recibo | Abono existente de esa venta, sin confirmar | No | Sí, otra cuenta | No | No | F y actor distinto de registrado_por, incluso con V |
| Crear, editar o anular gasto | Gestión administrativa según Policy, pagado protegido | Sí | No | No | No | Solo con A |
| Consultar pendientes comerciales y registrar pago | Global provisional, Gastos y tabla de pagos | No | Sí, pago solo por otra cuenta | No | No | F, para pago actor distinto de responsable_id incluso con A |
| Consultar pagado individual | Gestión de gastos y, desde ME-FIN-FINAL, constancias propias | Según Policy | Solo `GET /api/comercial/gastos/propios`, pagos con `confirmado_por` de la cuenta. Un gasto ajeno, pendiente o inexistente devuelve una página vacía | No | No | F activo. No abre el historial administrativo ni constancias de terceros |
| Consultar y exportar corte o cartera | Global filtrable, con Gastos y pagos | Sí | Sí | No | No | A o F |
| Descargar ventas | Global por fecha de venta, hasta 1.000 | Sí | Sí | No | No | A o F |
| Reportes administrativos y registro de actividad | Gate y políticas administrativas | Según acción | No | No | No | Solo con concesión administrativa completa |
| Confirmar sin servidor o revertir | Ninguno en el flujo ordinario | No | No | No | No | No |

La separación se comprueba con la identidad estable de la cuenta. Cambiar de panel no cambia ese ID. No afirmar detección automática de dos cuentas distintas de una misma persona. Filtrar por institución, turno, sede o equipo no crea un permiso. La decisión 25 sigue abierta. El acceso global observado no autoriza ampliar datos, acciones o exportaciones.

**FN03 verificado en F1.** `recibos` parte de `ventasVisibles`. Sin Vendedor vigente, una asignación residual ya no basta. Comercial apagado impide la consulta. La comprobación opcional de `cuenta_finanzas` rechaza discordancia con la sesión o falta de rol F. Omitirla conserva las reglas propias del recurso. Véase [pruebas de F1](ME-FINANZAS.md#entrega-de-me-fin-f1).

### Confirmación de recaudos en F2

La cuenta con Finanzas activa puede confirmar un recibo de la venta indicada si otra cuenta lo registró y si sigue pendiente. El registro y la confirmación se asocian a IDs de cuenta, también en multirrol. Comprobar sesión y autorización otra vez dentro de la transacción. El cliente F2 adjunta `cuenta_finanzas` en la consulta de la solicitud para impedir que un cambio de cuenta entre comprobación y envío atribuya el POST a otro actor. El middleware valida ese dato contra la sesión. La consulta exacta tiene la misma concesión de Finanzas que en F1. Administración conserva lectura y auditoría y requiere Finanzas para confirmar. Véase [contrato y evidencias](ME-FINANZAS.md#entrega-de-me-fin-f2).

### Pago de gastos en F3

La bandeja de pendientes indica con `propio` si la cuenta actual es responsable del gasto, sin devolver su nombre ni su identificador. La lectura de un pendiente por `gasto` usa la misma concesión y el mismo predicado. Una respuesta vacía no revela si hubo pago, anulación o inexistencia. El pago exige Finanzas vigente, cuenta activa, sin cambio pendiente, versión de sesión, `cuenta_finanzas` igual a la sesión, token CSRF de esa sesión incluso desde el mismo origen y responsable distinto, también en cuentas con Administración y Finanzas. El cuerpo no admite importe, actor, confirmador, estado, responsable ni cuenta. Administración consulta el corte y no la bandeja ni el pago. Vendedor y las demás cuentas reciben 403. No existe consulta individual de pagados para Finanzas. La constancia se entrega solo a quien registró el pago. Véase [F3](ME-FINANZAS.md#entrega-de-me-fin-f3).
