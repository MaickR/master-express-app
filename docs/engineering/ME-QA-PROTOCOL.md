# Protocolo de QA

El detalle de niveles, resultados y almacenamiento está en [ME-REG-QA-01](../../.claude/rules/pruebas.md#me-reg-qa-01) y [ME-REG-STORAGE-01](STANDARDS.md#me-reg-storage-01). Este documento fija cómo se aplica.

- Una comprobación acredita solo su nivel. PASS de PHPUnit no es aceptación humana ni fidelidad visual. El código fuente tampoco acredita lo que el navegador ejecuta: aplique [ME-REG-QA-VERSION-01](../../.claude/rules/pruebas.md#me-reg-qa-version-01) sobre la URL entregada. `node tests/entrega-servida.mjs` con `ME_WEB_QA` rechaza un bundle que todavía contenga la interfaz retirada. La legibilidad de un estado se acredita midiendo que el texto queda en una línea, no solo comprobando que la página no desborda.
- Aplique los dictámenes independientes de [ME-REG-CLOSE-01](STANDARDS.md#dónde-vive-cada-regla).
- Se reutiliza la evidencia del código que no cambió. No se repiten matrices completas del Administrador, exportaciones masivas ni suites ajenas al cambio.
- Un cambio solo documental no ejecuta suites funcionales.
- La integración de una fase con interfaz se recorre en React, Laravel y MySQL aislados. MySQL 3328 de aceptación persistente no recibe fixtures, seeders ni resets de QA.
- Antes de escribir, compruebe el puerto efectivo, el esquema y la cuenta restringida. En pruebas multiproceso, declare el puerto y el datadir de la instancia QA y revalide la instancia desde cada proceso. Estas pruebas pueden confirmar datos ficticios para compartirlos entre conexiones y requieren un esquema desechable o reservado a pruebas automatizadas. Un puerto fijo o el nombre del esquema por sí solos no identifican la base.
- Las cuentas de prueba son ficticias. No se reutilizan cuentas reales ni se modifican credenciales del titular.
- **ME-REG-QA-HANDOFF-01.** Deje un recorrido corto con resultados esperados, una cuenta de primer ingreso sin consumir y cuentas sintéticas pobladas con registros que se puedan cotejar entre roles. Entregue el acceso por el almacén local protegido y documente origen, SHA servido, esquema, flags, inicio y recuperación. Registre la disponibilidad al cierre y los límites de la evidencia. Por ejemplo, pruebe el cambio inicial con una cuenta distinta de la reservada para el titular.
- La matriz versionada de ME-VEN-08 está en [ME-VEN-08](../historial/ME-VEN-08.md). Documentar una observación no la implementa, y una función implementada no queda aprobada hasta su prueba.
- El total de una venta se coteja en la fila de la venta. No se acredita una suma calculada después de unir esa fila con sus líneas o sus recibos.
- Registre por separado la operación que persistió y la respuesta que llegó al dispositivo. Para una respuesta perdida, coteje el UUID de cada operación, el resultado recuperado y la ausencia de duplicados en MySQL.
- Una operación visible para otro rol se acredita con el recorrido permitido y con un caso denegado de la misma operación. Compartir un componente no acredita la sesión del otro rol.
- Al comprobar aislamiento local, use dos cuentas en el mismo perfil de navegador y observe la copia, la cola y la sesión después del cambio. Para comprobar actualización entre sesiones activas, mida el intervalo observado y registre cualquier foco, reconexión o recarga que lo haya provocado. En Finanzas el intervalo de una consulta visible es de 20 segundos. No lo llame tiempo real.
- Las reglas de [ME-FIN-05](../historial/ME-FIN-05.md) se demuestran con la prueba nombrada en cada una. Una etiqueta COP, un UUID abreviado como referencia o un archivo sin el período en el nombre son fallos de la fase, aunque la cifra sea correcta.
- Android e iOS reales quedan para la aceptación de la PWA. Chrome de escritorio no los sustituye.
- Identifique las cuentas ficticias consumidas. La evidencia visual distingue resolución emulada, reflujo con texto ampliado, revisión por teclado y uso físico de lector de pantalla. Revise la composición renderizada además de su geometría.
- En encabezados, compruebe la relación entre el título, el icono de ayuda, la descripción y las acciones. Hágalo en tableta y en teléfono, con títulos cortos y largos, y no acredite toda la matriz con una sola medición de ancho.
- Aplique el presupuesto y la limpieza de [ME-REG-STORAGE-01](STANDARDS.md#me-reg-storage-01). Entregue resultados estructurados por requisito, límites y una muestra visual vinculada a los casos. Antes de limpiar perfiles, cachés y compilaciones verifique qué pasos del handoff los usan y conserve la evidencia única de los defectos y de la aceptación pendiente.

## Aceptación de Finanzas

La [matriz FN01–FN32](../product/ME-FINANZAS.md#matriz-de-aceptación) separa requisitos, escenarios y niveles. Vincular cada prueba visual al ID de composición y su versión aprobada. La maqueta aislada acredita únicamente la referencia renderizada. Registrar por separado geometría, fidelidad tras construir, teclado, lector, equipos físicos y aceptación del propietario.

Para dinero cotejar una venta por ID en UI, respuesta, SQL y Excel con el mismo criterio temporal. Probar persistencia sin respuesta, ausencia de persistencia, repetición idéntica, contenido cambiado, revocación entre intentos y dos actores concurrentes. Conservar evidencia de autor, hora, conteo y resultado sin divulgar datos privados. Revisar la paridad de operaciones previas en cada transición, incluso con Gastos no disponible. Reservar el primer ingreso del propietario en un entorno separado antes del handoff.

En F1 se observaron totales ajenos a las pruebas en un esquema sintético ya poblado. Para pruebas que presuponen conteos globales, comprobar también los datos iniciales, además del esquema y las migraciones. Usar un entorno desechable limpio, separado de la revisión. No vaciar la base encontrada. Distinguir en el informe los fallos iniciales, la repetición limpia, las respuestas simuladas y los recorridos con Laravel real. [Resultados F1](../product/ME-FINANZAS.md#entrega-de-me-fin-f1).

### Evidencia de concurrencia y pérdida de respuesta

En F3 la base transaccional limpia solo recibe pruebas que revierten. Las pruebas multiproceso y la integración en Chrome usan otra base, y la revisión del titular una tercera. Los guiones de integración crean sus propios registros para poder repetirse. Una respuesta controlada solo acredita la presentación del estado. Para exportaciones, abrir el archivo descargado y compararlo con la respuesta y una consulta SQL independiente. [Evidencia F3](../product/ME-FINANZAS.md#entrega-de-me-fin-f3).

Para una confirmación en línea, arranque dos procesos que alcancen el bloqueo del mismo recurso. Verifique los estados, el único autor, el único asiento de auditoría y la repetición bajo autorización actual. Corte una segunda respuesta después del commit, compruebe la escritura con una lectura independiente y cuente el número de POST al comprobar el estado. Use un escenario separado para pérdida antes del envío. Reproduzca el cambio de cuenta con respuesta tardía en dos pestañas y distinga el cambio de tema y reflujo en Chrome de la revisión física. [Evidencia F2](../product/ME-FINANZAS.md#entrega-de-me-fin-f2).
