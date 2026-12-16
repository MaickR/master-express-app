# Preguntas operativas para Ernesto

Estas decisiones siguen abiertas. El sistema mantiene las reglas vigentes mientras se confirma su alcance.

1. ¿Cuál ha sido la mayor cantidad de ceremonias que Master Express ha atendido en un mismo día?
2. ¿Cuál ha sido la mayor cantidad de ceremonias realizadas para una misma institución en un día?
3. ¿Qué datos necesita consultar antes de atender cada ceremonia?
4. ¿Puede una ceremonia tener diferentes programas académicos?
5. ¿Las ceremonias de un mismo evento pueden realizarse en diferentes auditorios o lugares?
6. ¿Cómo se asignan habitualmente vendedores y colaboradores?
7. ¿Se conoce previamente la cantidad esperada de graduandos?
8. ¿Qué información necesita Ernesto en el registro de actividad?
9. ¿La asignación masiva debe tomar una ceremonia, un programa o una selección de inscripciones? Confirme quién puede ejecutarla, cómo resolver asignaciones parciales y si puede retirar o añadir varios vendedores en la misma operación. ME-VEN-08B implementó una autorización provisional por ceremonia, distinta de la asignación individual, mientras esta pregunta sigue abierta.
10. ¿Qué tipo de baja se autoriza para graduandos que conservan inscripciones, cuentas vinculadas o movimientos? Confirme qué registros pueden volver a operación y cuál será el destino de los marcadores de Base44 que no tienen correspondencia demostrada en Laravel.
11. ¿Cómo se organizan las taloneras y quién autoriza una serie y una referencia física? ME-FIN-05 agregó un folio interno de venta, `V-` y seis dígitos. No es talonario, factura ni referencia bancaria. La serie y la referencia física del recibo siguen pendientes de esta pregunta.
12. ¿Una inscripción puede tener una sola venta o varias, y cada venta uno o varios paquetes? ME-VEN-08C solo autoriza varias líneas de paquetes distintos en una misma venta. Varias ventas por inscripción siguen siendo el comportamiento ya existente y esta pregunta no queda cerrada.
13. ¿Se puede cambiar el paquete de una venta ya registrada y qué ocurre con los abonos ya hechos?
14. ¿Quién corrige un recibo y cómo queda el recibo anterior?
15. ¿Habrá descuentos, devoluciones o anulaciones en V1 y quién las autoriza?
16. ¿Qué medios de pago se capturan y cuáles exigen referencia? No se inventó un campo de referencia bancaria. Si el medio la exige, el procedimiento actual no la puede cotejar y la confirmación sigue dependiendo de los datos ya capturados.
17. ¿Cómo se entrega y concilia el efectivo con Finanzas?
18. La conservación de la autoría y la consulta administrativa están [confirmadas](ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada). Tras una reasignación, ¿qué puede consultar cada vendedor y quién puede seguir registrando abonos en las ventas anteriores?
19. ¿El vendedor puede dar de alta un graduando durante la ceremonia o solo atiende inscripciones ya asignadas? ME-VEN-08B permite un alta operativa provisional dentro de una ceremonia autorizada. No crea cuenta de portal ni confirma el dato ante la institución. La pregunta sigue abierta.
20. Sin conexión, ¿qué datos autorizados debe consultar y durante cuántas horas? Sigue vigente la preparación provisional con contexto mínimo y copia de hasta 24 horas descrita en [ME-PWA](ME-PWA.md#protección-de-datos-y-aceptación). La retención definitiva y cualquier ampliación de datos personales requieren decisión.
21. ¿Qué aviso de pago recibe el graduando y en qué momento: al registrar, al sincronizar o al confirmar Finanzas?
22. ¿Qué dato de la venta pueden consumir después fotografía, producción e inventario?
23. ¿Con qué finalidad se recogería la edad o la fecha de nacimiento del personal interno y quién necesitaría consultarla? La fase ME-VEN-08A omite ese dato.
24. Decidido en ME-VEN-08A. Un administrador clasifica de forma explícita el identificador interno sin buzón. La cuenta no puede reclasificarse sola. Las cuentas existentes permanecen sin esa marca. El contrato está en [identidad](../engineering/IDENTIDAD.md#identidad-operativa-en-me-ven-08a).
25. ¿Qué ventas, recibos, gastos e informes puede ver cada operador de Finanzas? Defina el alcance por institución, sede, equipo o turno si aplica, los permisos de exportación y quién administra las excepciones. ME-FIN-FINAL muestra nombres de institución, evento y ceremonia que ya tienen venta o gasto, para filtrar el corte. No cambia el alcance global ni concede la gestión del catálogo. La pregunta sigue abierta.
26. ¿Qué evidencia exige el pago de un gasto y quién decide una discrepancia o solicita una reversión? ¿Se permite un pago dividido o basta el pago único vigente?
27. ¿Qué períodos, medios y cortes necesita la conciliación? ¿Quién revisa un desfase, una entrega parcial o una confirmación tardía y qué debe conservar el acta o informe resultante? Los selectores de ME-FIN-FINAL solo eligen el ámbito ya autorizado. No definen períodos, medios ni un acta. La pregunta sigue abierta.
28. ¿Cómo se calculan, acreditan y auditan las comisiones si llegan a formar parte del alcance? El núcleo actual carece de liquidación de comisiones.

## Procedimiento acumulativo

Este es el registro canónico. Conservar los números 1–28, incluso las decisiones resueltas. Buscar primero por proceso y ampliar la entrada relacionada sin renumerar ni borrar la historia. Asignar el siguiente entero solo a una decisión distinta. Registrar ID, rol y proceso, contexto, pregunta concreta, regla vigente o alternativa provisional, motivo, riesgo, funcionalidad, momento de revisión y estado. Al resolver, anexar fecha, responsable, decisión y referencia verificable. Actualizar los documentos dependientes sin convertir una solución provisional en aprobación.

Continuar con las reglas vigentes y el menor acceso compatible. Agrupar la revisión por hito. Si una respuesta es indispensable para mover dinero de forma segura, diferir y ocultar únicamente esa acción. Mantener las demás capacidades autorizadas. No pedir a Ernesto una nueva decisión por cada pantalla. Una discrepancia entre fuentes se documenta y se resuelve con el responsable antes de implementar la parte afectada.

## Ampliación de Finanzas en ME-FIN-F0

Las preguntas 11, 14–18, 25–28 conservan sus IDs. En particular, 25 cubre mantener alcance global o limitar por institución, sede, equipo o turno. Por ahora rige la lectura global comercial observada, con las excepciones de [permisos](ME-PERMISOS.md#control-financiero-por-acción). Los filtros no constituyen segmentación. Revisar antes de ampliar visibilidad o exportación. Mientras se resuelven 16, 17, 26 y 27, cotejar con evidencia disponible y abstenerse de confirmar diferencias. No se prescribe documento, aprobación o cierre contable.

### 29. Contexto para localizar movimientos

- **Rol y proceso.** Finanzas, búsqueda de ventas y verificación de gastos.
- **Contexto.** Los recibos incluyen nombre y ceremonia. La consulta histórica de ventas de Finanzas no generaliza estos datos a ventas sin recibo. La lista de pendientes de gasto no entrega responsable ni programación.
- **Pregunta.** ¿Qué identificación mínima del graduando, responsable y programación se puede mostrar o buscar en cada lista para diferenciar homónimos y gastos parecidos?
- **Regla provisional.** Usar la referencia, autor y fecha ya autorizados. Para ventas con recibo consultar su contexto comercial existente. Para gastos ambiguos pedir cotejo a Administración sin pagar.
- **Motivo y riesgo.** Evitar tanto un cruce incorrecto como divulgar datos de personas o de la agenda sin concesión.
- **Funcionalidad y revisión.** V01, V02, G01, G02 y selectores de C01. ME-FIN-FINAL distingue homónimos de evento con fecha, lugar e institución, y de ceremonia con su nombre y la fecha del evento. No agrega datos personales. Revisar antes de añadir campos o filtros P2 junto con 25.
- **Estado.** Abierta.

### 30. Resultado de un pago tras reiniciar

- **Rol y proceso.** Finanzas y Administración, recuperación de pagos de gasto.
- **Contexto.** Tras perder la respuesta y cerrar la sesión, el gasto puede salir de pendientes por pago o anulación. El corte solo acredita agregados.
- **Pregunta.** ¿Puede Finanzas consultar después del reinicio el resultado de sus propios pagos por gasto y fecha, qué campos necesita y quién verifica una operación resuelta por otra cuenta?
- **Regla provisional.** Mantener la misma intención mientras esté disponible en memoria. Sin ella, consultar el estado permitido y pedir verificación a Administración si resulta inconcluso. No repetir el pago a ciegas ni abrir el historial administrativo.
- **Motivo y riesgo.** Evitar atribuir un pago a la cuenta equivocada, repetir un desembolso o revelar auditoría ajena.
- **Funcionalidad y revisión.** G03, G04 y E11. Revisar con 25–27 antes de habilitar consulta individual de pagados o recuperación automática en F3.
- **Aplicación provisional en ME-FIN-F3.** Mientras la intención sigue en memoria, «Recuperar constancia» repite el mismo envío y solo devuelve el resultado propio. Tras recargar o reiniciar se muestra E11 y se pide verificar con Administración. No hay consulta individual de pagados ni recuperación automática.
- **Prioridad registrada en ME-FIN-05.** Evolución posible: una consulta restringida de las constancias de la propia cuenta, sin historial general ni permisos nuevos.
- **Aplicación provisional en ME-FIN-FINAL.** `GET /api/comercial/gastos/propios` devuelve solo pagos con `confirmado_por` igual a la cuenta autenticada. Un identificador ajeno, pendiente o inexistente responde vacío. No hay historial de terceros ni un POST usado como consulta. El alcance comercial definitivo sigue pendiente.
- **Estado.** Abierta.

### 31. Informe de un día con más de mil ventas

- **Rol y proceso.** Finanzas y Administración, entrega del informe de ventas.
- **Contexto.** El archivo actual solo recorta por fechas civiles y admite 1.000 ventas.
- **Pregunta.** ¿Se requiere entregar todas las ventas de un mismo día cuando exceden 1.000 y, de ser así, qué división y destinatarios son aceptables?
- **Regla provisional.** Acotar por fechas cuando sea posible. Si el día solo excede el máximo, conservar la consulta y diferir ese archivo completo.
- **Motivo y riesgo.** Evitar informes parciales presentados como totales y extracciones más amplias que las autorizadas.
- **Funcionalidad y revisión.** I02, revisar con 1, 2 y 25 antes de ampliar exportaciones.
- **Estado.** Abierta.

### 32. Solicitud de un gasto urgente por Finanzas

- **Rol y proceso.** Finanzas y Administración, gastos que aparecen durante la jornada.
- **Contexto.** Finanzas comprueba y registra el pago de un gasto que otra cuenta creó. No crea, edita, anula ni aprueba gastos, tampoco los propios en una cuenta con varios roles.
- **Pregunta.** ¿Finanzas puede solicitar un gasto urgente y quién lo aprueba, de forma independiente de quien después registra el pago?
- **Regla provisional.** No se habilita la solicitud. Administración sigue registrando el gasto. Finanzas solo registra el pago de un gasto ajeno.
- **Motivo y riesgo.** Una solicitud aprobada por quien paga reuniría el registro y el desembolso en la misma cuenta.
- **Funcionalidad y revisión.** G01. Revisar con 26 antes de añadir un flujo de solicitud.
- **Estado.** Abierta.
