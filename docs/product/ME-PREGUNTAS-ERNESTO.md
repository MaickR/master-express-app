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
11. ¿Cómo se organizan las taloneras y quién autoriza una serie y una referencia física?
12. ¿Una inscripción puede tener una sola venta o varias, y cada venta uno o varios paquetes? ME-VEN-08C solo autoriza varias líneas de paquetes distintos en una misma venta. Varias ventas por inscripción siguen siendo el comportamiento ya existente y esta pregunta no queda cerrada.
13. ¿Se puede cambiar el paquete de una venta ya registrada y qué ocurre con los abonos ya hechos?
14. ¿Quién corrige un recibo y cómo queda el recibo anterior?
15. ¿Habrá descuentos, devoluciones o anulaciones en V1 y quién las autoriza?
16. ¿Qué medios de pago se capturan y cuáles exigen referencia?
17. ¿Cómo se entrega y concilia el efectivo con Finanzas?
18. La conservación de la autoría y la consulta administrativa están [confirmadas](ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada). Tras una reasignación, ¿qué puede consultar cada vendedor y quién puede seguir registrando abonos en las ventas anteriores?
19. ¿El vendedor puede dar de alta un graduando durante la ceremonia o solo atiende inscripciones ya asignadas? ME-VEN-08B permite un alta operativa provisional dentro de una ceremonia autorizada. No crea cuenta de portal ni confirma el dato ante la institución. La pregunta sigue abierta.
20. Sin conexión, ¿qué datos autorizados debe consultar y durante cuántas horas? Sigue vigente la preparación provisional con contexto mínimo y copia de hasta 24 horas descrita en [ME-PWA](ME-PWA.md#protección-de-datos-y-aceptación). La retención definitiva y cualquier ampliación de datos personales requieren decisión.
21. ¿Qué aviso de pago recibe el graduando y en qué momento: al registrar, al sincronizar o al confirmar Finanzas?
22. ¿Qué dato de la venta pueden consumir después fotografía, producción e inventario?
23. ¿Con qué finalidad se recogería la edad o la fecha de nacimiento del personal interno y quién necesitaría consultarla? La fase ME-VEN-08A omite ese dato.
24. Decidido en ME-VEN-08A. Un administrador clasifica de forma explícita el identificador interno sin buzón. La cuenta no puede reclasificarse sola. Las cuentas existentes permanecen sin esa marca. El contrato está en [identidad](../engineering/IDENTIDAD.md#identidad-operativa-en-me-ven-08a).
25. ¿Qué ventas, recibos, gastos e informes puede ver cada operador de Finanzas? Defina el alcance por institución, sede, equipo o turno si aplica, los permisos de exportación y quién administra las excepciones.
26. ¿Qué evidencia exige el pago de un gasto y quién decide una discrepancia o solicita una reversión? ¿Se permite un pago dividido o basta el pago único vigente?
27. ¿Qué períodos, medios y cortes necesita la conciliación? ¿Quién revisa un desfase, una entrega parcial o una confirmación tardía y qué debe conservar el acta o informe resultante?
28. ¿Cómo se calculan, acreditan y auditan las comisiones si llegan a formar parte del alcance? El núcleo actual carece de liquidación de comisiones.
