# Protocolo de QA

El detalle de niveles, resultados y almacenamiento está en [ME-REG-QA-01](STANDARDS.md#me-reg-qa-01) y [ME-REG-STORAGE-01](STANDARDS.md#me-reg-storage-01). Este documento fija cómo se aplica.

- Una comprobación acredita solo su nivel. PASS de PHPUnit no es aceptación humana ni fidelidad visual.
- El cierre separa GO técnico, aceptación humana, fidelidad visual y preparación para PR.
- Se reutiliza la evidencia del código que no cambió. No se repiten matrices completas del Administrador, exportaciones masivas ni suites ajenas al cambio.
- Un cambio solo documental no ejecuta suites funcionales.
- La integración de una fase con interfaz se recorre en React, Laravel y MySQL aislados. MySQL 3328 de aceptación persistente no recibe fixtures, seeders ni resets de QA.
- Antes de escribir en una base, se verifica que la instancia es la aislada prevista.
- Las cuentas de prueba son ficticias. No se reutilizan cuentas reales ni se modifican credenciales del titular.
- **ME-REG-QA-HANDOFF-01.** Deje un recorrido corto con resultados esperados, una cuenta nueva sin consumir y otra poblada con cifras o estados que se puedan cotejar. Entregue el acceso por un almacén local protegido verificado y documente origen, esquema, flags y reinicio. Anote la evidencia técnica y la aceptación humana por separado. Por ejemplo, compruebe alta, primer ingreso y cambio propio en Chrome y reserve otro primer ingreso para el propietario.
- La matriz versionada de ME-VEN-08 está en [ME-VEN-08](ME-VEN-08.md). Documentar una observación no la implementa, y una función implementada no queda aprobada hasta su prueba.
- El total de una venta se coteja en la fila de la venta. No se acredita una suma calculada después de unir esa fila con sus líneas o sus recibos.
- Registre por separado la operación que persistió y la respuesta que llegó al dispositivo. Para una respuesta perdida, coteje el UUID de cada operación, el resultado recuperado y la ausencia de duplicados en MySQL.
- Al comprobar aislamiento local, use dos cuentas en el mismo perfil de navegador y observe la copia, la cola y la sesión después del cambio. Para comprobar actualización entre sesiones activas, mida el intervalo observado y registre cualquier foco, reconexión o recarga que lo haya provocado.
- Android e iOS reales quedan para la aceptación de la PWA. Chrome de escritorio no los sustituye.
- Identifique las cuentas ficticias consumidas en las pruebas de primer ingreso y reserve otra para el titular. La evidencia visual distingue resolución emulada, reflujo con texto ampliado, revisión por teclado y uso físico de lector de pantalla.
- La evidencia nueva es compacta: resultado, limitación y, si hace falta, una captura del fallo. No se generan vídeos ni series de capturas por tema y ancho.
