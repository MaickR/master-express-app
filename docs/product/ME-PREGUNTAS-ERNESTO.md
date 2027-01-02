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

Este es el registro canónico. Conservar todos los números ya asignados, incluidos los históricos 1–38 y las decisiones resueltas. Buscar primero por proceso y ampliar la entrada relacionada sin renumerar ni borrar la historia. Asignar el siguiente entero solo a una decisión distinta. Registrar ID, rol y proceso, contexto, pregunta concreta, regla vigente o alternativa provisional, motivo, riesgo, funcionalidad, momento de revisión y estado. Al resolver, anexar fecha, responsable, decisión y referencia verificable. Actualizar los documentos dependientes sin convertir una solución provisional en aprobación.

Continuar con las reglas vigentes y el menor acceso compatible. Agrupar la revisión por hito. Si una respuesta es indispensable para operar de forma segura, diferir y ocultar únicamente esa acción. Mantener las demás capacidades autorizadas. No pedir a Ernesto una nueva decisión por cada pantalla. Una discrepancia entre fuentes se documenta y se resuelve con el responsable antes de implementar la parte afectada.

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

## Inventario, Taller y Producción en ME-INV-F0

[Especificación y matriz INV-01–17](ME-INVENTARIO.md). Las alternativas son provisionales y sujetas a revisión por hito. Las decisiones previas conservan su alcance y estado.

| ID histórico | Ampliación para Inventario | Regla provisional, riesgo y revisión |
| --- | --- | --- |
| 1–2, 5 | ¿Cuántas ceremonias requieren preparación simultánea y cómo se identifica el lugar particular? | Conservar consulta por nombre, fecha, sede y lugar efectivos. Diferir capacidad por turno o traslado automático. Revisar F1/F3 por carga y cruces. Abiertas. |
| 3, 4, 7 | ¿Quién informa y actualiza el estimado, desde cuándo es útil, y basta programa declarado por inscripción para preparar por grupo? | Consultar conteo real, mantener programa como texto y «Sin programa». Diferir captura persistente del estimado oficial, catálogo de programas y ratios automáticos. Riesgo de confundir total esperado y real. Revisar F1/F3. Abiertas. |
| 6, 9 | ¿Qué puede preparar, contar o entregar un Colaborador, en qué ámbito y quién lo autoriza? | Conservar facultades vigentes. Diferir escrituras de almacén de Colaborador y cualquier concesión deducida de las asignaciones de Vendedor. Riesgo de acceso implícito. Revisar F1/F3. Abiertas. |
| 8 | ¿Qué necesita ver Ernesto en ajuste, despacho, retorno y concesiones, con qué retención y quién más puede revisar? | Diseñar autoría y causa mínimas, con historial acotado. Diferir exportación, auditoría interáreas y política de purga hasta acordarlas. Riesgo de pérdida histórica o divulgación. Revisar F2/F4. Abierta. |
| 10, 19 | ¿Cómo conciliar una inscripción tardía, trasladada o retirada que ya tiene material preparado o prestado? | Mostrar cambios y conservar la custodia y el histórico. Diferir el traslado automático de compromisos. Riesgo de entrega duplicada. Revisar F3. Abiertas. |
| 12–13, 15 | ¿Qué se hace con necesidades ya aceptadas si hubo otra venta, cambio de paquete, devolución comercial o cancelación? | Conservar líneas históricas; señal de diferencia para revisión. Diferir propagación automática y reversión física por evento comercial. Riesgo de contar dos veces o perder inventario trazable. Revisar F3. Abiertas. |
| 20 | ¿Existe una jornada de Inventario que requiera persistir captura sin red, cuál dato y durante cuánto tiempo? | F0 propone consultas en línea y formulario en memoria, sin copia privada persistente ni cola de confirmación. Diferir persistencia local hasta validar operación, riesgo y revocación. Revisar F4. Abierta. |
| 22 | ¿Qué dato mínimo de la venta o señal de elegibilidad, incluida una eventual condición de pago, consume Inventario y para cuál acción? | Cotejo manual sin acceso financiero. Proponer solo proyección autorizada de línea/componente y asociación revisada. Diferir automatismo de entrega y fabricación por venta, recaudo o saldo. Riesgo de divulgar dinero o generar trabajo indebido. Revisar F3. Abierta. |

| ID nuevo | Rol, contexto y pregunta | Avance provisional, acción diferida, motivo y riesgo | Revisión y estado |
| --- | --- | --- | --- |
| 33 | Administración e Inventario. ¿Quién asigna y revoca ceremonias y ubicaciones por operador, y quién supervisa o cubre una ausencia? | F1 aplica una concesión nominativa por ceremonia, otorgada y revocada solo por Administración con la facultad vigente de cuentas. No hay acceso global por tener el rol, ni turno, ni sede, ni supervisión excepcional. La ubicación física sigue diferida. | F1, INV-01/02/14. Abierta. Pendiente de validación operativa. |
| 34 | Inventario y Taller. ¿Qué referencias se prestan, se entregan o se consumen? ¿Cuáles necesitan talla, color, medidas o personalización, y quién provee y valida esos datos? | Empezar con modalidades y unidades de piezas confirmadas. Diferir mediciones corporales y especificaciones individuales. Evita capturar datos sensibles o confundir variantes. | F1/F3, INV-03/09. Abierta. |
| 35 | Inventario y Administración. ¿En qué ubicaciones se guarda material, cómo se verifica el conteo inicial y en qué unidad se controla cada referencia? | Diseñar saldo por ubicación y condición sin cargar existencia inicial supuesta. Diferir alta inicial no verificada, traslados y conversiones. Riesgo de saldo ficticio y unidad inconsistente. | F2, INV-05/06. Abierta. |
| 36 | Inventario y Taller. ¿Qué se selecciona, repara, confecciona, ensambla o personaliza, y quién valida la especificación y registra el resultado? | Proponer tarea manual de preparación a partir de necesidad validada. Diferir recetas, fabricación con consumo de insumos y cierres por lote. Riesgo de dobles entradas y órdenes indebidas. | F3, INV-09. Abierta. |
| 37 | Inventario y responsable de ceremonia. ¿Cuándo se compromete, quién entrega/recibe, cuándo pasa a custodia o se consume, y cómo se manejan retornos parciales y sobrantes? | Usar comparación de necesidades y disponibilidad sin efecto, y proponer registro manual con enlace al original. Diferir compromiso, consumo o entrega definitivos que carezcan de política y reservas automáticas. Riesgo de descontar dos veces. | F2/F3, INV-05/12. Abierta. |
| 38 | Inventario y Administración. ¿Quién decide una corrección, una baja por daño/pérdida o una liberación por cancelación, y qué evidencia y motivo exige? | Proponer incidencia sin efecto y cotejo del original. Diferir ajustes definitivos y cobros. Riesgo de alterar custodia o existencias sin autoridad. | F2/F3, INV-11/13. Abierta. |

## Refinamiento ME-TAL-F0A

Los IDs 1–38 conservan sus decisiones. Taller es el nombre visible acordado del rol `inventario`. Producción transversal es P0 por decisión del propietario. Estas dos decisiones no amplían permisos ni cierran las preguntas siguientes. [Plan Taller](ME-INVENTARIO.md)

| ID | Pregunta, contexto y función | Alternativas, riesgo y avance provisional | Revisión |
| --- | --- | --- | --- |
| 3, 4, 7, 10, 19 | ¿Quién confirma estimación, inclusión de provisionales, cambio de programa o alta tardía y cómo se coteja con necesidades ya aceptadas? | Estimación declarada por fuente confiable o sin estimación. Conteo por estado vigente y diferencia visible. Diferir cambios automáticos de necesidad, reasignaciones y renombrar programas sin autoridad. Evita producir para datos no confirmados. | F1/F2, TAL-03/04/10. Abiertas. |
| 6, 8, 9, 33 | ¿Quién concede ámbito de Taller, supervisión de Administración o colaboración puntual, y qué deben ver de las revisiones? | Concesión nominativa mínima, auditoría de autor y causa y supervisión de lectura. Evaluar concesión temporal o ámbito estable. Diferir colaboración y acceso global. Riesgo de exposición y autoría ambigua. | F1/F2, TAL-01/10. Abiertas. |
| 20, 22 | ¿Qué datos, si alguno, necesitan persistir sin red? ¿Qué señal física de venta y regla de correspondencia se aceptan? | Captura en memoria y cotejo manual en línea. Diferir persistencia y proyección comercial hasta autorización. No inferir stock, fabricación o entrega a partir de pago. Riesgo de fuga o de necesidad duplicada. | F2–F4, INV-08/15 y TAL-05/12. Abiertas. |
| 34, 36 | ¿Qué variantes confirmar, cuáles requieren especificación por prenda, quién valida bordado o medida, quién registra avance y quién decide retrabajo? | Campos acotados por artículo, revisión y avance desde necesidad manual confirmada. Evaluar responsable de Taller o aprobación independiente para el cambio sensible. Diferir medidas corporales, asignación individual dudosa y fabricación con consumo integrado. Riesgo de fabricar con una revisión equivocada. | F2, TAL-04–07. Abiertas. |
| 35, 37, 38 | ¿Qué ubicación, conteo, saldo, custodia y condición hacen válido un compromiso, consumo, retorno o corrección? | Preparación separada de movimiento. Registro físico explícito tras verificación, incidencia sin ajuste automático. Evaluar responsable único o verificación separada según riesgo. Diferir disposiciones definitivas sin política. | F3, TAL-11. Abiertas. |
| 39 | Taller y Administración. Si nombre, ceremonia y programa coinciden o faltan, ¿qué dato mínimo autoriza confirmar a cuál inscripción pertenece la prenda? | F1 muestra nombre y programa. Si el programa distingue, la persona queda identificada en la consulta. Si nombre y programa coinciden o faltan, la interfaz no elige una inscripción ni muestra documento, correo, teléfono o UUID. El vínculo individual de una prenda queda diferido. | F1/F2, TAL-03/05. Abierta. Pendiente de validación operativa. |
| 40 | Taller y Administración. ¿Quién fija plazo y prioridades, qué capacidades y jornadas se pueden configurar y qué umbrales de aviso sirven en la práctica? | Evaluar capacidad declarada por grupo y calendario explícito o método histórico con muestra suficiente. Si carece de datos, mostrar «Sin estimación» y ordenar por plazo confirmado. Diferir productividad inferida y umbrales obligatorios. 7/3/2 días son ejemplos. Riesgo de falsa confianza o doble asignación de capacidad. | F2, TAL-08/09. Abierta. |

F2 aplicó, sin cerrarlas, estas alternativas provisionales: la 22 no proyecta ventas hacia prendas; la 33 mantiene la concesión nominativa y la supervisión de Administración es solo lectura; la 34 usa color, talla, medida de la prenda, bordado y texto, nunca medidas corporales; la 36 abre el trabajo solo al confirmar la necesidad y el avance lo registra quien tiene la ceremonia; la 39 sigue sin elegir un homónimo indistinguible; la 40 exige plazo y jornadas declaradas, y si faltan muestra «Sin estimación». Ninguna queda aprobada por Ernesto.

## Avance provisional en ME-TAL-F3

[Entrega de F3](../historial/ME-TAL-F3.md). F3 aplica estas alternativas conservadoras. Ninguna queda aprobada por Ernesto y todas se revisan en F4.

| ID | Regla provisional aplicada en F3 | Estado |
| --- | --- | --- |
| 22 | El inventario no lee ventas, abonos ni saldos. Apartar, entregar y prestar son acciones manuales a partir de la necesidad confirmada. | Abierta |
| 33 | Administración crea las ubicaciones y concede cada una, con nombre, a una cuenta Taller. Concederla no abre ceremonias, y conceder una ceremonia no abre ubicaciones. Revocar no borra lo registrado. Administración supervisa en lectura y no registra movimientos físicos. | Abierta |
| 34 | La modalidad del artículo decide la salida: lo reutilizable se presta con custodia; lo elaborado, personalizado o terminado se entrega; lo consumible solo se consume. | Abierta |
| 35 | El saldo existe por artículo y ubicación. «Sin conteo inicial» es distinto de un cero verificado. El conteo inicial se registra una sola vez y separa aptas, dañadas y por inspeccionar. Solo se controlan piezas enteras; otra unidad queda fuera del inventario. Sin traslados ni conversiones. | Abierta |
| 36 | Una prenda elaborada o personalizada entra solo desde su trabajo, con «Llevar al inventario», y nunca más de lo listo. No entra por entrada manual. No hay consumo automático de insumos. | Abierta |
| 37 | Se aparta solo lo disponible y a petición, parcial y con faltante visible. Se despacha solo lo apartado y preparado. La devolución puede ser parcial y por condición. Si la ceremonia se cancela, no se aparta ni despacha, pero se puede devolver. | Abierta |
| 38 | El daño separa las piezas y deja una incidencia; la diferencia solo deja la incidencia. Bajas, pérdidas, correcciones de saldo, reparaciones y cobros quedan diferidos y sin acción en pantalla. | Abierta |
| 39 | Una salida individual exige una persona con prenda lista que se distinga por el programa. Si hay un homónimo indistinguible, la salida se rechaza. | Abierta |
| 40 | Sin cambios en F3. | Abierta |

| ID nuevo | Rol, contexto y pregunta | Avance provisional, riesgo y revisión | Estado |
| --- | --- | --- | --- |
| 41 | Taller. ¿Qué artículos se prestan y cuáles se entregan? ¿Una misma referencia puede prestarse en una ceremonia y entregarse en otra? | Se decide por la modalidad del artículo, no por ceremonia. Si la misma referencia debe salir de las dos formas, hay que crear dos artículos. Riesgo: una devolución esperada que nunca llega o una prenda regalada por error. F4. | Abierta |
| 42 | Taller y Administración. Una prenda personalizada (con nombre o bordado), ¿puede apartarse desde lo que otro trabajo llevó al inventario? | Solo con lo que su propio trabajo llevó a esa misma ubicación, descontando las piezas separadas por daño en ella. Riesgo: entregar el bordado de otra persona. F4. | Abierta |
| 43 | Taller. ¿Lo prestado vuelve siempre a la ubicación de donde salió? | Sí; no hay traslados. Riesgo: un saldo en una ubicación distinta de donde está la prenda. F4. | Abierta |
| 44 | Administración. ¿Quién da de baja una prenda dañada o perdida, quién decide repararla y con qué evidencia? | Queda separada como dañada y con incidencia; la baja y la reparación quedan diferidas. Riesgo: dañadas acumuladas sin resolver. F4. | Abierta |
| 45 | Taller y Administración. Si el conteo físico no coincide con el saldo, ¿quién corrige y con qué evidencia? | Se reporta como diferencia y el saldo no cambia. La corrección queda diferida. Riesgo: un saldo distinto del real mientras no se resuelva. F4. | Abierta |
| 46 | Taller. Si se daña o se pierde una prenda personalizada, ¿cuál era y de qué trabajo? ¿Hay que seguir cada pieza o el lote por trabajo? | El inventario cuenta piezas por artículo y ubicación y no sigue piezas individuales: el apartado se limita a lo que el trabajo ingresó en esa ubicación. Como un daño no dice a qué trabajo pertenecía la pieza, de forma provisional se descuenta de lo que cada trabajo puede asegurar. Riesgo: rechazar piezas que sí eran del trabajo; los conteos, las entradas por producción y los daños no bastan para decidirlo. F4. | Abierta |

## Decisiones abiertas tras ME-TAL-F4A

No hay regla aprobada para estos casos. Mientras tanto rige el comportamiento provisional.

| Nº | Pregunta | Comportamiento provisional | Alternativas y recomendación | Estado |
| --- | --- | --- | --- | --- |
| 47 | DEC-02. Hay que rehacer una prenda personalizada que ya entró al inventario. ¿Qué pasa con la pieza mala y con la nueva? | La corrección se bloquea y la pantalla pide avisar a Administración. | A) Sacarla como dañada e incidencia y reabrir una unidad en producción. B) Confirmar una necesidad adicional. Se recomienda A: conserva un solo trabajo y explica la pieza; requiere antes la regla de baja (pregunta 44). | Abierta |
| 48 | DEC-03. Si al cerrar sesión queda una operación sin confirmar en un equipo compartido, ¿se conserva y por cuánto tiempo? | Se avisa antes de cerrar; se conserva en el navegador, visible solo para su cuenta, sin vencimiento. | A) Conservarla y guardar solo identificadores, sin nombres. B) Borrarla al cerrar: riesgo de registrar dos veces. C) Vencerla en un plazo que fije el propietario. Se recomienda A. | Abierta |
| 49 | DEC-04. ¿Los materiales se cuentan siempre en piezas y el consumo se liga a un trabajo? | Solo piezas enteras; otra unidad se muestra sin movimientos. El consumo no se liga a un trabajo. | A) Mantenerlo. B) Definir unidades (metros, conos) y consumo por trabajo, con nueva migración. Se recomienda A hasta que la operación muestre qué materiales mide. | Abierta |
| 50 | Taller. ¿Se puede marcar una prenda como terminada sin haberla marcado antes como empezada? | Sí, desde el diseño aprobado de Taller y producción: se anota cuántas se terminaron, sin marcar cuándo se empezó. | A) Mantener los dos pasos, que permiten saber qué está en marcha. B) Permitir terminar de una vez y registrar ambos pasos juntos en el historial. Se recomienda B si en la práctica solo se anota al final. | Abierta |
| 51 | Taller. Si hay prendas recién terminadas y otras iguales ya guardadas, ¿cuáles salen primero al entregar? | Las que ya están guardadas. De las recién terminadas solo se guardan y salen las que falten para completar la cantidad. | A) Mantenerlo: mueve lo mínimo. B) Que salgan primero las terminadas para esa ceremonia, y las guardadas queden para otras. Se recomienda B si cada trabajo se empaca aparte. | Abierta |
| 52 | Taller. ¿Cómo se corrige una entrega o un préstamo anotado por error? | No se deshace. La confirmación lo advierte. Un préstamo por error se cierra recibiéndolo; una entrega por error se avisa con «Avisar que no cuadra». | A) Mantenerlo y que Administración lo resuelva por fuera. B) Permitir a Administración anular una salida con motivo, dejando ambos registros. Se recomienda B, con permiso y regla propios. | Abierta |
| 53 | Taller. ¿Alguna prenda que se presta o que llega hecha necesita preparación antes de salir, como lavarla, plancharla, ajustarla o marcarla? | No. Sale directo de lo contado en la bodega, sin «Empecé» ni «Terminé». Una que no se puede usar se anota como dañada o por revisar y deja de estar disponible. | A) Mantenerlo. B) Decir por prenda cuáles se preparan y pedir ese paso solo a esas. Se recomienda A; B si Ernesto nombra prendas concretas. Riesgo de A: prestar una sin alistar. | Abierta |

## Preguntas del rol Institución

Salen del [plan del rol](ME-INSTITUCION.md#preguntas-para-ernesto). La columna «Mientras tanto» es lo que la aplicación hace hoy; ninguna está aprobada por Ernesto.

| Nº | Pregunta | Mientras tanto | Estado |
| --- | --- | --- | --- |
| 54 | ¿Quién puede representar a un colegio o universidad y cómo lo comprueba usted? | Administración aprueba y escribe cómo lo comprobó. | Abierta |
| 55 | ¿Las instituciones le pagan algo directamente a Master Express, o solo pagan las familias? | La institución no ve precios ni pagos. | Abierta |
| 56 | ¿Con cuántos días de anticipación se puede pedir una graduación? | Cualquier fecha desde hoy. Administración decide. | Abierta |
| 57 | ¿Hasta cuándo puede la institución cambiar la fecha o el listado? | La fecha, siempre con aprobación. El listado, hasta el día de la ceremonia, incluido: agregar, corregir, mover y quitar. Riesgo: un cambio de última hora cuando Taller ya preparó. | Abierta |
| 58 | ¿Qué pasa si se cancela cuando ya hay ventas o prendas preparadas? | Se pide como solicitud y Administración ve lo que ya está en marcha antes de decidir. | Abierta |
| 59 | ¿Quién confirma el listado final y qué datos exige: documento, correo, celular? | Confirma el representante. Obligatorios: nombre y programa o grado. El documento se pide, pero no bloquea. | Abierta |
| 60 | ¿Se le puede vender a un graduando del listado que no tiene documento? | Sí, porque la institución responde por él. Hoy, si lo agrega un vendedor sin documento, no se puede. | Abierta |
| 61 | ¿Qué servicios pide normalmente una institución? | Fotografía, togas, birretes, estolas y otro. | Abierta |
| 62 | ¿Qué número de WhatsApp atiende a las instituciones y en qué horario? | El botón no aparece hasta tener el número. | Abierta |
| 63 | ¿Quién consigue la autorización para usar datos de estudiantes menores? | La institución declara que la tiene al subir el listado, y queda registrado quién y cuándo. | Abierta |
| 64 | ¿Hay colegios distintos que usan el mismo NIT, por ejemplo de una misma comunidad? | Se registra una institución y cada colegio como sede. | Abierta |
| 65 | ¿Qué correo recibe los avisos de Master Express en producción: registro de institución, graduación nueva, cambio de fecha y cancelación? ¿Uno solo o varios? | Uno solo, en `ME_CORREO_AVISOS_ADMIN`. Sin él no sale ningún aviso y la solicitud sigue en Administración. Riesgo: nadie se entera si no entra a la aplicación. Se revisa antes del despliegue. | Abierta |
| 66 | Si mueven de ceremonia a un graduando que ya compró, ¿lo sigue atendiendo el mismo vendedor? | La venta, los recibos y las prendas van con la persona. El acceso del vendedor no cambia solo: Administración lo revisa en Asignaciones. Riesgo: que el vendedor de la ceremonia nueva no conozca la venta. | Abierta |

La 63 debe revisarla un abogado antes de cargar estudiantes reales: la Ley 1581 de 2012, artículo 7, restringe de forma especial el uso de datos de menores.

## Preguntas del rol Graduando

Salen del [plan del rol](ME-GRADUANDO.md#preguntas-para-ernesto). La columna «Mientras tanto» es lo que la aplicación hace hoy; ninguna está aprobada por Ernesto.

| Nº | Pregunta | Mientras tanto | Estado |
| --- | --- | --- | --- |
| 67 | ¿A qué cuenta y con qué QR se paga? ¿Quiere también un enlace para tarjeta? | Administración escribe los medios de pago y cada cambio avisa a los demás administradores. Sin medios, el portal explica que todavía no se puede pagar. En «Probar MasterExpress» hay uno de ejemplo que no recibe dinero. | Abierta |
| 68 | ¿Cuántas fotos digitales e impresas trae cada paquete y cuánto pesa cada foto? | Administración escribe las cantidades en cada paquete. Los anteriores quedan «sin definir». Con cantidad sin definir se puede publicar, confirmándolo. Cada foto pesa hasta 25 MB. | Abierta |
| 69 | ¿Quién revisa que las fotos sean de la persona correcta? | Quien publica, en Administración. Queda su nombre y la fecha. | Abierta |
| 70 | ¿Quién autoriza el uso de datos y fotos de un menor? | Su acudiente, al crear la cuenta o al entrar con una anterior. Quedan nombre, celular, fecha y versión del texto. La aplicación no comprueba que esa persona sea el acudiente. | Abierta |
| 71 | ¿Qué se hace con el dinero si se cancela la ceremonia, pagan de más o se arrepienten? | Se conserva la compra y el portal pide escribir a Master Express, sin prometer devolución. Lo que llega de más queda anotado en el reporte como excedente por resolver. Desde el 30 de diciembre de 2026 y de forma provisional, el saldo de las ventas de ceremonias canceladas no suma en la cartera por cobrar: se muestra aparte, «En ceremonias canceladas», con la misma cifra en todos los roles y en Excel. No se borra ni cambia ninguna venta o abono. | Abierta |
| 72 | ¿Qué número de WhatsApp atiende a los graduandos y en qué horario? | Administración escribe el número en Medios de pago y el botón sale en la pantalla de pago. Sin número no aparece. Falta el número real y el horario. | Abierta |
| 73 | ¿Cómo se corrige una venta hecha a la persona equivocada? | Sin pagos, quien la hizo o Administración la anula con motivo y se vende de nuevo. Con pagos no se anula ni se traslada: Master Express lo resuelve por fuera. | Abierta |
| 74 | ¿Quién paga el envío, con qué transportadora y cuánto tarda? | Administración registra transportadora y guía. No se cobra envío ni se promete un plazo. | Abierta |
| 75 | ¿En cuánto tiempo se revisa un pago y quién lo hace el fin de semana? | El portal dice «un día hábil». Finanzas ve primero los más antiguos. | Abierta |
| 76 | ¿Las ventas del portal le dan comisión a algún vendedor? | No se calcula ninguna comisión. La venta del portal no tiene vendedor y se muestra como «Portal». Administración y Finanzas ven los totales por origen, para decidir con cifras. | Abierta |
| 77 | Si una venta es del portal o de otro vendedor, ¿puede el vendedor de la ceremonia recibirle un pago en efectivo? | No. El vendedor ve que la compra existe y a quién corresponde. La del portal se paga en el portal. Riesgo: que la familia lleve efectivo el día de la ceremonia y nadie lo pueda registrar. | Abierta |
| 78 | ¿Dónde, en qué horario y hasta cuándo se recogen las fotos impresas? | La persona elige «Las recojo» y el portal le dice que pregunte por Ayuda. Administración escribe quién las recibió. | Abierta |

La 70 y la 71 debe revisarlas un abogado antes de cargar estudiantes reales.

## Preguntas de Vendedor y Finanzas

Del 31 de diciembre de 2026. Los números 79 a 109 están reservados para las preguntas de Colaborador y legales del documento de la reunión.

| Nº | Pregunta | Mientras tanto | Estado |
| --- | --- | --- | --- |
| 110 | Si Finanzas dice que un pago no llegó y nunca llega, ¿quién anula ese recibo y esa venta? | El recibo queda «Por corregir», sin confirmar. La venta con recibos no se anula. | Abierta |
| 111 | ¿Cada vendedor tiene su propio talonario, con serie y números entregados? | El vendedor escribe la serie y el número. La aplicación solo impide repetirlos. | Abierta |
| 112 | ¿Hay paquetes que se venden solo en algunas ceremonias? | Todos los paquetes activos se venden en todas. | Abierta |
| 113 | ¿Una venta sin pago aparta el paquete o la prenda? | No. Queda «Por pagar» y sin apartar. | Abierta |

## Pedidos de prendas

Del 31 de diciembre de 2026, con el [diseño de Taller y producción](ME-TALLER-PRODUCCION.md).

| Nº | Pregunta | Mientras tanto | Estado |
| --- | --- | --- | --- |
| 114 | ¿Cuántos días antes de la ceremonia deben estar listas las prendas? | Dos días antes. | Abierta |
| 115 | ¿Cuántos días queda ocupada una toga o un birrete antes y después de la ceremonia, mientras se lleva, vuelve y se lava? | Tres días antes y tres después. | Abierta |
| 116 | Cuando alguien compra un paquete con toga o estola, ¿debe pedirse solo o lo revisa Administración? | Se propone a Administración, que decide y lo envía. Una venta sin pagos también se propone. Una venta anulada no. | Abierta |
| 117 | ¿Todas las personas de Taller pueden ver todos los pedidos? | Sí, salvo las cuentas que Administración limite a algunas ceremonias. | Abierta |

## Decisión de alojamiento

29 de diciembre de 2026, tomada por Mike. En producción todo va en Railway: la web, la API, MySQL y el trabajador de la cola. El correo sale por la API web de Resend, desde `no-reply@notificaciones.masterexpress.com.co`.

El despliegue es un trabajo aparte y necesita su propia autorización. Laravel todavía no sirve la web: falta decidir si la sirve él o un servicio propio.
