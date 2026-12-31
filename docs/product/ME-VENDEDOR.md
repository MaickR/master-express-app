# Vendedor

Especificación vigente de la operación entregada en ME-VEN-01–07 y ME-VEN-08A–D. La [matriz de observaciones](../historial/ME-VEN-08.md) registra su evidencia y el [cierre técnico](../historial/ME-CLOSE-VEN.md) conserva la trazabilidad y los límites de aceptación.

## Prioridad

P1. Panel principal, ceremonias, graduandos, catálogo, ventas y recibos, abonos y cartera básica, operaciones pendientes, historial comercial básico, Mi perfil, y la operación sin conexión. Las confirmaciones, los errores y los estados de sincronización forman parte de esa operación. No son un centro de notificaciones.

P2. Indicadores avanzados, reportes comerciales avanzados e historial ampliado cuando exista regla de reasignación.

P3. Centro de notificaciones.

## Operación vigente desde el 31 de diciembre de 2026

Esta sección prevalece sobre las siguientes donde difieran. El menú es Inicio, Vender, Graduaciones (Ceremonias, Graduandos) y Mis ventas (Ventas y saldos, Recibos, Paquetes, Sin enviar).

| Módulo | Qué hace |
| --- | --- |
| Inicio | Cifras solo de las ventas de esa cuenta y pendientes ordenados por urgencia: recibos por corregir, lo que falta enviar, ventas por cobrar y pagos por confirmar. |
| Vender | Cuatro pasos: a quién, qué lleva, pago y confirmar. Se elige la ceremonia, se marcan hasta 20 personas y se asignan paquetes a todas o a cada una. Se crea una venta por persona. |
| Ventas y saldos | Solo ventas: cobrar, recordar el saldo por WhatsApp y anular. |
| Recibos | Solo recibos: ver, guardar como imagen, enviar y corregir el que Finanzas marcó. |
| Sin enviar | Lo guardado en el equipo que falta terminar o enviar. Lo ya enviado no aparece. |

- **Pago.** Nada, la mitad, todo u otro valor entre la mitad y el total. Sin pago la venta queda «Por pagar»; nunca se presenta como apartada.
- **Un recibo para varias personas.** El mismo número se reparte en partes, una por venta. La suma de las partes es el valor del papel.
- **Graduando que no está.** Se registra dentro de Vender y queda listo para comprar, con documento o sin él. Sin documento se exige el celular. Lo que haya que comprobar queda en la revisión de Administración.
- **Persona repetida.** Si en la ceremonia hay un nombre parecido (tildes, orden, un nombre de menos o una letra cambiada), se muestra antes de registrar y se puede usar esa ficha. Seguir exige decir que es otra persona. Una ceremonia que ya pasó también pide confirmación.
- **Anular.** Solo la venta propia, sin pagos ni avisos de pago por resolver, y con motivo. No se borra: deja de sumar y libera el paquete.
- **Corregir un recibo.** Serie, número y forma de pago mientras no esté confirmado. El valor, solo si Finanzas avisó que no coincide y el recibo es de una sola persona. Queda anotado cómo estaba.

| Método y ruta bajo `/api/comercial` | Quién |
| --- | --- |
| `POST ventas/{venta}/anulacion` | Vendedor en las suyas, Administrador en todas |
| `POST ventas/{venta}/abonos/{abono}/correccion` | Vendedor que lo registró |

## Panel y consultas vigentes

El destino sigue siendo `/comercial/ventas`. El panel reutiliza `PanelOperativo`, el menú de cuenta, el tema, la conexión y Mi perfil. No hay un segundo login ni otro formulario de perfil.

| Destino | Función real |
| --- | --- |
| Panel Principal | Saludo por nombre, métricas con destino, Próximas ceremonias paginadas de tres en tres, trabajo por atender y detalle de cartera. Ofrece Registrar venta cuando hay inscripción atendible y catálogo activo. |
| Ceremonias | La ruta sigue siendo la de ceremonias. Muestra las ceremonias del ámbito vigente, incluidas las autorizadas sin inscripciones. Cada tarjeta indica institución, sede o ámbito, fecha, hora, lugar, estado e inscripciones elegibles. |
| Graduandos | Busca por nombre o documento exacto dentro del ámbito y excluye documento, teléfono y correo de la respuesta. Atender abre el carrito. Con autorización de ceremonia se puede registrar un alta provisional en línea o preparar su contexto con una copia vigente. |
| Catálogo de paquetes | Tarjetas de paquetes activos con referencia, descripción y precio COP. Ver detalle consulta los componentes vigentes. Agregar paquete vuelve a Nueva venta y conserva la inscripción y las demás líneas. |
| Ventas y recibos | Ventas y Recibos son pestañas independientes con filtros y paginación propios. Nueva venta abre un carrito con hasta 20 paquetes distintos, selección integrada de graduando y un abono inicial opcional. El detalle reúne cartera, abonos y recibos oficiales. |
| Operaciones pendientes | Distingue borradores, envíos, resultados inciertos, errores recuperables y conflictos. Las acciones dependen del estado. La cola conserva los UUID de las operaciones y no altera las cifras oficiales. |
| Mi perfil | Pantalla compartida. El regreso usa `/comercial/ventas`. Si la cuenta fue clasificada como identificador sin buzón, el cambio de acceso no pide un código de correo. |
| Cerrar sesión | Acción del panel. |

En escritorio se presentan dos tarjetas por fila para las ceremonias cuando hay espacio. En teléfono hay una tarjeta por fila. Se reutilizan el panel y el encabezado operativos, el avatar de iniciales, los controles de acción, el paginador y los formatos colombianos. Los listados aplican los filtros y la paginación en Laravel. La búsqueda espera 300 ms y los filtros reinician la página. React Router conserva la vista, los filtros, la página y los identificadores seleccionados. El regreso contextual recupera el listado de origen. Las fichas muestran los nombres y las referencias comerciales.

### Alcance y contratos de consulta

El ámbito empieza en la asignación vigente del vendedor autenticado y sigue la relación con la inscripción, la ceremonia, el evento, la institución y la sede. El nombre viene de la identidad operativa del graduando y el programa de la inscripción. Los homónimos y las distintas inscripciones de una misma persona conservan sus registros separados. Las respuestas excluyen documento, teléfono y correo.

| GET | Parámetros y respuesta |
| --- | --- |
| `/api/comercial/ceremonias` | `buscar` (hasta 150 caracteres), `institucion_id`, `programacion` (`activa` por defecto, `historica` o `proxima` para el inicio), `desde` y `hasta` inclusivos en `AAAA-MM-DD`, `page`, `por_pagina` (3 o 25) y `opciones=1` para el selector de instituciones. Cada fila devuelve `id`, `nombre`, `institucion_id`, `institucion`, `sede`, `fecha`, `hora`, `lugar`, `lugar_particular`, `estado` e `inscripciones_asignadas`. |
| `/api/comercial/ceremonias/{ceremonia}` | Devuelve la ficha con el mismo esquema de una fila. Devuelve 404 tras retirar la última asignación del vendedor a esa ceremonia. |
| `/api/comercial/inscripciones` | Conserva `id`, `nombre` y `ceremonia`. Agrega `ceremonia_id`, `institucion_id`, `institucion`, `sede`, `fecha`, `hora` y `programa`. Acepta `buscar` por nombre (hasta 150 caracteres), `institucion_id`, `ceremonia_id`, `page` y `opciones=1` para los selectores autorizados. |
| `/api/comercial/inscripciones/{registro}` | Devuelve la ficha con el mismo esquema de una fila. Devuelve 404 si corresponde a un evento cancelado, es ajena o se retiró la asignación. |
| `/api/administracion/paquetes` y `/api/administracion/paquetes/{paquete}` | Contratos existentes de `PaquetePolicy`, `PaquetesController` y `PaqueteResource`. La vista solicita `estado=activo`, `buscar` por nombre o referencia y `page`. Conserva `id` y `revision` para el formulario existente. La cuenta ordinaria de Vendedor solo puede consultar paquetes activos y vigentes. |

Los listados devuelven por defecto 25 registros por página. El total y el rango provienen de Laravel. En los contratos comerciales, `opciones` contiene instituciones con `id` y `nombre`. En inscripciones también devuelve las ceremonias autorizadas para la institución seleccionada con `id`, `nombre`, `fecha` e `institucion`. Las rutas de consulta de Vendedor requieren cuenta activa, cambio inicial completado y `comercial.habilitado`. El catálogo conserva su flag y su Policy.

Programación activa incluye eventos desde el día operativo de Bogotá y excluye cancelados. Historial incluye eventos anteriores o cancelados con asignaciones aún vigentes. La fecha no impide consultar inscripciones de eventos sin cancelación. Las próximas ceremonias se ordenan por fecha y hora. La consulta excluye las horas ya transcurridas del día operativo. Cuando hay un lugar particular se etiqueta como lugar de la ceremonia. En los demás casos se usa el lugar general del evento. Las fechas y horas son valores civiles.

### Conectividad

Laravel resuelve las consultas en línea. Durante una sesión autorizada, [la copia vigente](ME-PWA.md#consulta-y-recuperación-comercial-en-me-ven-05) permite consultar programación, filtrar inscripciones, abrir sus fichas y seleccionar paquetes para un borrador.

## ME-VEN-03 · Registro y recuperación

Desde Nueva venta se busca al graduando dentro del carrito. Si hace falta, el registro rápido en una ceremonia autorizada conserva las líneas al regresar. Atender conserva la inscripción, incluso si se llegó desde Ceremonias. El catálogo conserva el contexto al agregar o consultar paquetes. El detalle recupera las líneas históricas, los recibos, el recaudo confirmado y el saldo. La identificación del graduando se consulta solo en el ámbito vigente del vendedor.

- Guardar borrador conserva en IndexedDB el UUID, la inscripción y las líneas con su revisión. El lector admite el formato anterior de un paquete. Desde Operaciones pendientes se revisa y confirma el borrador. Cambiar de inscripción o paquete exige resolver antes los abonos vinculados.
- Confirmar venta prepara el envío y espera el cierre de la transacción local. El bloqueo por cuenta coordina pestañas de la misma instalación. Las operaciones preparadas, en curso o con error recuperable admiten hasta tres intentos automáticos en total. La respuesta desconocida se recupera manualmente con el contenido original. Una operación sin resolver bloquea otra equivalente.
- Un conflicto de revisión exige consultar otra vez el paquete y confirmar el nuevo total. Ante retiro de asignación, Laravel oculta el resultado. Si ya se perdió una respuesta, el 404 no demuestra que la venta no se registró.
- El detalle se vuelve a consultar en Laravel. Registrar otra venta es una decisión explícita. El aviso de venta anterior usa los resultados de este dispositivo y no impone cardinalidad global. Borrar los datos del sitio elimina esa protección local.

## ME-VEN-04 · Abonos, recibos y cartera básica

El listado abre sin formulario. Nueva venta y los accesos desde graduandos, catálogo y panel conservan la revisión de ME-VEN-03. Consultar venta abre el detalle con el origen del listado. El regreso y Atrás conservan la búsqueda, los filtros y la página. La confirmación de alta y la consulta histórica tienen títulos distintos.

El Vendedor solicita `GET /api/comercial/ventas` con `propias=1` para aplicar su ámbito incluso si tiene otro rol. Acepta `buscar` por graduando, `institucion_id`, `ceremonia_id`, `opciones=1`, `page` y `atencion` con `saldo-pendiente`, `abonos-por-confirmar` o `pagada`. Los dos primeros estados pueden coincidir. El nombre y la programación usan la inscripción autorizada. Si el evento fue cancelado, la ficha de inscripción puede faltar. La venta conserva la regla vigente.

El listado y `GET /api/comercial/ventas/{venta}?propias=1` devuelven cadenas de pesos enteros. El listado y los recibos se paginan de 25 en 25. Los importes incluyen todos los recibos de la venta.

`GET /api/comercial/recibos?propias=1` busca por graduando, serie o referencia mediante `buscar`. Filtra por `estado=por-verificar|confirmado`, fecha de registro en Bogotá (`desde` y `hasta`) y `page`.

| Campo | Valor |
| --- | --- |
| `precio_cop` | Total histórico de la venta |
| `abonado_cop` | Suma de abonos registrados por Laravel |
| `recaudado_cop` | Suma de abonos confirmados por Finanzas |
| `por_verificar_cop` | Registrado menos confirmado |
| `saldo_cop` | Precio menos confirmado |
| `maximo_cop` | Precio menos registrado |

Registrar abono admite serie de hasta 40 caracteres, número físico de hasta 64, medio libre de hasta 50 e importe en pesos enteros. El primer abono va de la mitad del total al total y el siguiente es el saldo completo ([Compra y pago](ME-BUSINESS-RULES.md#compra-y-pago)). Serie y número conservan ceros iniciales. El vendedor revisa los datos antes del envío. Laravel vuelve a validar la asignación, la referencia y el disponible bajo bloqueo. Con máximo cero se conserva la consulta de recibos. Solo otra persona con permiso de Finanzas puede confirmar.

Guardar borrador conserva el UUID y los datos mínimos en IndexedDB. Un abono inicial expresamente confirmado se prepara junto a la venta y espera su registro oficial para enviarse. Un abono guardado como borrador editable se confirma desde Operaciones pendientes. Una respuesta desconocida se recupera con el UUID y contenido originales. Las cifras oficiales solo cambian con operaciones aceptadas por Laravel.

Siguen pendientes de Ernesto las taloneras y medios definitivos, las correcciones y anulaciones, los descuentos y devoluciones, la cardinalidad de ventas y paquetes, los permisos de ambos vendedores tras reasignación, los abonos después de cancelar el evento y los avisos al graduando. La aprobación estética y la aceptación humana siguen pendientes.

## ME-VEN-05 · Operación sin conexión

Revisar venta usa el último precio conocido y permite Guardar borrador al perder conectividad. Los abonos provisionales se conservan con la venta local de la que dependen. Si la conexión se pierde con el formulario de abono abierto, este conserva en memoria el último máximo conocido. Consultar el detalle histórico requiere volver a Laravel.

Operaciones pendientes permite revisar, eliminar cuando corresponde y resolver envíos originales. Los abonos dependientes conservan su UUID y esperan el identificador oficial de la venta. Si Laravel rechaza una venta de forma concluyente por cambio de revisión del mismo paquete, confirmar el precio vigente crea una intención con UUID nuevo y conserva el intento previo. Los abonos editables se vinculan a la nueva intención en la misma transacción local. Un envío de resultado desconocido conserva su UUID, incluso si el ámbito revocado produce un 404.

## ME-VEN-06 · Panel Principal, cartera e historial

ME-VEN-06 estableció los indicadores, el contrato de cartera y el acceso a Preparar venta desde una copia vigente. [ME-VEN-08D](#panel-cartera-y-operación-local-de-me-ven-08d) define su presentación actual.

`GET /api/comercial/panel-vendedor` requiere el rol Vendedor y `comercial.habilitado`. Entrega `programacion` y `cartera` con `Cache-Control: no-store, private`. Laravel fuerza autoría y asignación vigente en la consulta comercial, incluso si la cuenta tiene otro rol. Se mantienen los contratos de `/api/comercial/resumen` y del listado global de Administración y Finanzas. El panel calcula todo el ámbito autorizado y se actualiza al volver a la vista, reenfocar o reconectar y cada 20 segundos con la vista abierta.

| Indicador | Fuente y cálculo |
| --- | --- |
| Ceremonias activas asignadas | Una vez por ceremonia autorizada de un evento sin cancelar desde el día operativo de Bogotá. Incluye la ceremonia autorizada que todavía no tiene inscripciones. Una asignación solo individual sigue contando la ceremonia de esa inscripción. |
| Graduandos asignados | Personas únicas en inscripciones asignadas de eventos sin cancelar. El número de inscripciones atendibles se muestra aparte. |
| Próximas ceremonias | Ceremonias asignadas y sin cancelar desde el instante operativo, ordenadas por fecha, hora, orden e identificador. Una ceremonia de hoy sin hora queda fuera de Próximas ceremonias. El campo histórico `proxima_ceremonia` sigue disponible en el contrato del panel. |
| Ventas registradas | Conteo de ventas propias con asignación vigente. |
| Valor vendido | Total de precios históricos de esas ventas. |
| Abonos registrados | Total de abonos que Laravel aceptó para esas ventas. |
| Recaudo confirmado | Total de esos abonos confirmados por Finanzas. |
| Abonos por verificar | Abonos registrados menos recaudo confirmado. |
| Saldo por recaudar | Valor vendido menos recaudo confirmado. |
| Falta por registrar | Valor vendido menos abonos registrados. |

Las sumas salen de MySQL en cadenas de pesos enteros, antes de paginar. Las ventas con abonos por verificar y las ventas con saldo pendiente son conteos independientes sobre filtros del historial y se pueden solapar. Borradores y envíos por resolver pertenecen a esta instalación y se consultan mediante filtros de la cola. El panel conserva las asignaciones retiradas fuera de la consulta y la base conserva sus ventas históricas. El tratamiento vigente de ventas y abonos de eventos ya cancelados se mantiene mientras Ernesto define la regla.

Los indicadores de ventas, ceremonias y graduandos y las filas de atención abren sus módulos. Los accesos a Ventas y Recibos aplican el estado correspondiente. Los filtros de fecha de ventas acotan **la fecha de registro de la venta en America/Bogota**. Los importes por venta incluyen sus abonos de cualquier fecha. El acceso conserva filtros, página y regreso al abrir el detalle. Cada próxima ceremonia abre su ficha y devuelve el foco al botón al cerrarla.

Sin red o sin respuesta del servicio, una copia vigente aporta programación previamente sincronizada e inscripciones de la copia. El contrato local carece del identificador de persona requerido para deduplicar graduandos. El panel oculta las cifras oficiales y la cartera hasta revalidar el acceso. El historial, los recibos y los importes agregados siguen excluidos de la copia. Con copia vencida, sesión expirada o un rechazo de acceso se informa el estado correspondiente.

### Evidencia técnica de ME-VEN-06

`tests/MySql/PanelVendedorTest.php` verificó programación, cancelación, ámbito multirrol, idempotencia, retiro de asignación, copia, cifras y paginación real. El escenario de volumen distribuyó 250 asignaciones sintéticas entre cuatro vendedores. El escenario de paginación verificó 26 ventas en dos páginas y un total consolidado para el mismo ámbito. Las comprobaciones se ejecutaron en MySQL 8.4.9 aislado con el esquema existente y sin aplicar migraciones.

Chrome con React, Laravel y MySQL verificó seis sesiones de QA y comparó UI, API y SQL para la venta de $350.000, con $150.000 registrados y $100.000 confirmados. Los otros tres importes fueron $50.000 por verificar, $250.000 por recaudar y $200.000 de máximo registrable. Un borrador local de $50.000 dejó las seis cifras iguales. Tras confirmar el abono pendiente, la UI, la API y SQL mostraron $150.000 confirmados, $0 por verificar, $200.000 por recaudar y $200.000 de máximo registrable. La aceptación humana, la aprobación estética y las pruebas de instalación en dispositivos reales siguen pendientes.

## ME-VEN-07 · Consulta histórica autorizada

En Resumen Financiero o en Consulta comercial, busque por el nombre actual del vendedor en Ventas y recibos. El filtro afecta solo el listado y conserva la paginación del servidor. La ficha identifica a quien vendió, registró cada recibo y confirmó cada recaudo. En Cuentas internas, Registro de actividad incluye las asignaciones y los movimientos en los que la cuenta fue la afectada. El responsable de cada acción sigue siendo quien la ejecutó.

Los contratos de listado y detalle de ventas admiten `historial=1` para Administración y Finanzas. El listado acepta `vendedor` y `vendedor_id`. El modo histórico es incompatible con `propias`. El número de cuenta no sale en pantalla: `vendedor_id` queda solo en el contrato. El nombre y el estado se consultan al momento de la lectura. No se reconstruyen nombres anteriores ni roles previos ausentes de la auditoría.

## Panel, cartera y operación local de ME-VEN-08D

El panel saluda por el nombre de la persona y enlaza sus asignaciones, ventas y pagos con el filtro correspondiente. Las próximas ceremonias se ordenan por fecha y hora y muestran hasta tres por página. Cada tarjeta informa las inscripciones que ese vendedor tiene autorizadas. La métrica de graduandos cuenta personas únicas según el ámbito de la consulta.

El panel distingue borradores, envíos pendientes o por revisar, abonos por verificar y ventas con saldo por recaudar. El detalle y los informes usan los importes del servidor. Las vistas comerciales se revalidan al volver al foco, al recuperar conexión y después de escrituras de la propia sesión. El panel consulta cada 20 segundos mientras está visible. Consulte el entorno y la medición de cierre en [ME-VEN-08](../historial/ME-VEN-08.md).

El registro provisional puede prepararse sin conexión conforme a [ME-PWA](ME-PWA.md#preparación-de-registros-de-graduandos-en-me-ven-08d). La inscripción comercializable se obtiene mediante una respuesta autorizada de Laravel.

## Riesgos documentados

- La copia privada cubre la programación activa previamente autorizada. Los historiales y la consulta del detalle de ventas siguen en línea.
- El saldo financiero resta abonos confirmados. El máximo para un abono nuevo resta todos los abonos registrados.
- Un paquete inactivo o con otra revisión responde conflicto y no crea otra venta con el mismo `operation_id`.
- Retirar la asignación oculta la venta al vendedor y la conserva en la base.
- Una referencia física repetida en la misma serie responde conflicto.
- Una venta nueva se rechaza si el evento fue cancelado. El efecto de un abono sobre una venta de un evento cancelado después no tiene regla aprobada.
- La [rotación](ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada) conserva el historial administrativo. Los permisos posteriores de los vendedores siguen sujetos a la pregunta 18.
- El reintento idempotente queda sujeto a la sesión y al ámbito vigentes. No debe devolver datos de un ámbito revocado.

## Contratos vigentes de escritura

Alta de venta de un paquete: `operation_id`, `registro_id`, `paquete_id`, `revision_paquete`.

Alta de varios paquetes: `operation_id`, `registro_id` y `lineas` con `paquete_id` y `revision_paquete`. No se envían precios ni totales. El mismo identificador con otro contenido responde conflicto.

Abono: `operation_id`, `serie`, `referencia_fisica`, `medio`, `importe_cop`.

El flag `comercial.habilitado` sigue siendo el interruptor del módulo. Habilitar al vendedor no agrega permisos a Finanzas, Administrador ni a otros roles.
