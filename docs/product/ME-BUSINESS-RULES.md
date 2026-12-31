# Reglas de negocio

El [alcance V1](ME-SCOPE-V1.md) aprueba siete roles y la ausencia de MFA. ME-VEN-07 incorpora la decisión de Ernesto sobre rotación.

La clasificación del identificador de acceso no modifica ventas, recibos, asignaciones ni autoría. El contrato está en [identidad](../engineering/IDENTIDAD.md#identidad-operativa-en-me-ven-08a).

## Rotación de vendedores aprobada

Administración puede suspender o reactivar la misma cuenta y sustituir o restituir el rol Vendedor. Suspender bloquea la cuenta. Cambiar el rol sustituye los permisos internos. Revocar sesiones exige un nuevo ingreso. Retirar una asignación cambia la atención de esa inscripción. Ninguna de estas acciones elimina la identidad, traslada ventas o modifica el precio histórico, las fechas, los recibos o las confirmaciones.

Administración y quien tenga permiso de consulta comercial deben poder localizar los movimientos por su autor original, incluso después de retirar la última asignación. El registro del abono y la confirmación del recaudo conservan responsables independientes. Los cambios de acceso, rol y asignación quedan en la auditoría administrativa. El alcance de cada consulta consta en [Permisos](ME-PERMISOS.md).

## Cadena

Institución, sede o ámbito, evento, ceremonia, identidad operativa del graduando, inscripción, asignación de vendedor, venta, paquete histórico, abono y confirmación de Finanzas.

La cuenta pública de Graduando no es la identidad operativa. Se unen solas cuando coinciden correo verificado, tipo y número de documento con una sola persona del listado; lo demás lo decide un administrador. Institución opera con rol y vínculo activo, dentro de sus sedes.

## Regla provisional vigente

Mientras Ernesto no cierre las preguntas abiertas:

- El vendedor registra ventas y abonos de inscripciones que tiene asignadas.
- Finanzas confirma el recaudo. Quien registró el abono no lo confirma.
- Administrador consulta y exporta. El vendedor no exporta el informe de ventas.
- Descuentos y devoluciones quedan fuera del flujo ordinario.
- Una venta sin pagos se puede anular con motivo. La anulan quien vendió o Administración, que todavía no tiene el botón en su pantalla. No se borra, no suma y conserva paquete, revisión y componentes para Taller.
- Un recibo sin confirmar lo corrige quien lo registró. Su valor cambia solo si Finanzas avisó que no coincide y cumple la regla de pago.
- Un recibo físico puede pagar las compras de varias personas. Cada venta lleva su parte.
- Una venta sin pago está «Por pagar» y no aparta nada. Es provisional: la eligió el equipo, no Ernesto.
- La serie y la referencia física identifican un solo recibo; se repiten solo entre sus partes. La talonera oficial sigue pendiente.
- Retirar una asignación conserva la venta en la base y quita el ámbito vigente del vendedor. No se inventa un historial visible para el vendedor después del retiro.

## Institución, provisional

Mientras Ernesto responde las [preguntas 54 a 64](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-institución):

- La institución pide y Administración decide. Una solicitud no aparta fecha, prendas ni vendedores.
- La fecha vigente no se mueve hasta que se apruebe el cambio. El listado se puede cambiar hasta el día de la ceremonia.
- Un graduando del listado de la institución se puede vender aunque no tenga documento, porque la institución responde por él. Desde el 31 de diciembre de 2026 también, si lo agrega un vendedor con su celular: Administración completa el documento después.
- Quitar a alguien con venta, prenda o cuenta unida exige una solicitud. Aprobarla tampoco borra una venta.
- La institución declara que tiene la autorización de los datos al subir el listado, y queda quién y cuándo.
- La institución no ve precios, ventas, pagos ni prendas.

## Graduando, provisional

Mientras Ernesto responde las [preguntas 67 a 78](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-graduando):

- Una cuenta tiene un graduando. La excepción es la misma persona repetida con el mismo número de documento, y solo la une Administración. Un par separado o descartado no vuelve a unirse solo.
- Un pago avisado no es un abono: no cambia el saldo, lo abonado, lo pendiente por verificar ni el máximo. Está en verificación, le falta un dato, se confirmó o no llegó.
- El mismo comprobante no se acepta dos veces para el mismo medio, ni contra otro aviso vigente ni contra un abono registrado. Espacios, guiones y mayúsculas no lo hacen distinto.
- Finanzas responde «Sí llegó», «Ya estaba registrado», «Falta un dato» o «No llegó». «Sí llegó» exige escribir el valor visto en la cuenta. Crea el abono a nombre de quien avisó y lo confirma en el mismo paso, hasta el máximo de la venta, aunque llegue menos del mínimo. Lo que sobra queda anotado como excedente por resolver.
- Un pago avisado antes de cancelar la ceremonia todavía se puede confirmar. En una ceremonia cancelada no se ofrece pagar.
- Un pedido guarda nombre, precio y contenido durante cinco días y no es una venta: no aparece en cartera, reportes ni Taller. Con un pago en verificación no vence. El primer pago confirmado lo convierte en venta una sola vez, con el precio guardado.
- La venta del portal no tiene vendedor. Se muestra como «Portal» en Finanzas, Administración, reportes y Excel, y no aparece en Vendedor.
- El aviso de pago lleva siempre la foto o el PDF del comprobante. Administración lo consulta sin poder decidir; solo Finanzas confirma.
- Un graduando con pedido abierto o pago sin resolver cuenta como comprometido: solo Administración lo quita o lo mueve.
- Las cantidades de fotos se guardan en la venta con el resto del contenido. En paquetes y ventas anteriores están sin definir, que no es cero.

## Fotos, envíos y Ayuda

Decisión del propietario del 29 de diciembre de 2026. Laravel la aplica en cada lectura y escritura; el detalle está en el [plan del rol](ME-GRADUANDO.md#cambios-de-la-segunda-parte).

- Solo Administración sube, publica y retira. Nada se publica sin revisar las fotos junto al nombre, la ceremonia y el paquete.
- Se publica en compras que incluyen fotos digitales y desde el día de la ceremonia. Con cantidad distinta o sin definir hay que confirmarlo.
- Con saldo, el graduando ve una muestra con marca de agua. La descarga se abre con la compra pagada y confirmada por Finanzas, compra por compra, y no vuelve a cerrarse.
- Retirar exige motivo, surte efecto al instante y queda registrado. No borra lo que la persona ya descargó.
- Las impresas se piden con la compra pagada. La forma de recibirlas se corrige hasta «Enviado», y otra vez si el envío se devuelve. No se cobra envío.
- Cambiar a alguien de ceremonia conserva sus fotos. No se puede quitar un registro con fotos.
- Un mensaje de Ayuda tiene número y estado: Enviada, Respondida o Resuelta. «Un pago no aparece» exige el número del recibo.
- «Tus fotos están listas» sale una vez al día como máximo. Lo que no cabe en el límite diario del correo sale después.

## Compra y pago

Decisión del propietario del 29 de diciembre de 2026. Laravel la aplica en cada escritura (`ReglaDePago` y `CompraUnica`); la pantalla solo la muestra.

**Cuánto se paga.** Vale igual para el pedido, la venta del portal y la del vendedor.

| Lo registrado | Mínimo | Máximo |
| --- | --- | --- |
| Nada | La mitad del total, hacia arriba | El total |
| Menos de la mitad, porque Finanzas vio menos | Lo que falta para la mitad | El saldo |
| La mitad o más | El saldo completo | El saldo completo |

**Un paquete no se repite** para la misma persona, reconocida por su documento, en la misma ceremonia. Cuentan las ventas y los pedidos abiertos.

- En el portal dice «Ya lo tienes» y lleva a pagarlo.
- El vendedor ve la venta que ya existe y, si es suya, la abre para abonar.
- Si vende un paquete con pedido abierto y sin pago avisado, el pedido se cierra. Con pago avisado, la venta se bloquea hasta que Finanzas responda.
- Solo Administración autoriza una segunda copia, con motivo. La autorización sirve una vez.
- Dos intentos a la vez dejan una sola compra.

**Origen.** Cada venta dice si es de un vendedor o de Portal. Administración y Finanzas ven por origen lo vendido, avisado, registrado, confirmado y el saldo. No se calculan comisiones ([pregunta 76](ME-PREGUNTAS-ERNESTO.md#preguntas-del-rol-graduando)).

## Asignación por ceremonia, provisional de ME-VEN-08B

Ernesto no ha cerrado las preguntas 9 y 19. Esta fase adopta una regla provisional:

- El ámbito vigente de un vendedor es la unión de sus asignaciones individuales y sus autorizaciones de ceremonia. Una asignación individual no autoriza el resto de la ceremonia ni se convierte sola en autorización de ceremonia.
- Una ceremonia puede autorizar a varios vendedores antes de tener inscripciones. Las inscripciones que se incorporen después entran en ese ámbito sin crear una asignación individual por graduando.
- Retirar la autorización de ceremonia no retira las asignaciones individuales que sigan vigentes, ni borra ventas, recibos ni confirmaciones. Si todavía queda otra asignación vigente, la retirada no se presenta como revocación total.
- La autorización de ceremonia no concede administración, no transfiere ventas y no permite ver ni abonar ventas de otro vendedor. Finanzas sigue confirmando el recaudo.
- El alta operativa crea identidad e inscripción provisionales. No crea cuenta de portal ni presenta la inscripción como verificación de la institución. Con documento válido y sin duplicado, la inscripción puede usarse en la venta y queda pendiente de revisión. Sin documento suficiente, o si el documento coincide con una persona fuera del ámbito, no se habilita la venta y no se revelan datos ajenos. No se fusionan registros por el nombre.
- El reintento del alta usa un identificador de operación distinto del de una venta. El servidor conserva el resultado y no duplica la persona.
- La preparación del alta sin conexión conserva únicamente el contexto autorizado. Registrar o recuperar el alta exige conexión y vuelve a comprobar la ceremonia. La venta requiere una inscripción comercializable, incluso cuando el alta proviene de una preparación local.

## Comportamiento observado, no aprobado como cardinalidad

`asignaciones_comerciales` admite varios vendedores por inscripción. Una inscripción puede tener otra venta con un paquete distinto; [el mismo paquete no se repite](#compra-y-pago). Eso no decide si una inscripción debería limitarse a una sola venta. Esa parte de la pregunta 12 sigue abierta.

## Varios paquetes en una venta

ME-VEN-08C autoriza una o varias líneas de paquetes distintos dentro de la misma venta. El tope de 20 líneas es técnico. No autoriza repetir el mismo paquete, descuentos, devoluciones ni redistribuir abonos. El precio de cada línea y el total de la venta se copian al registrar. Un cambio posterior del catálogo no los reescribe. El abono pertenece a la venta. Finanzas confirma el recaudo.

## Dinero

El total histórico en pesos enteros es la suma de las líneas de la venta. En una venta de un solo paquete coincide con el precio de la línea. Los abonos por verificar son los registrados menos los confirmados. El saldo financiero resta solo abonos confirmados y el máximo de un abono nuevo resta todos los registrados. El mínimo sale de [Compra y pago](#compra-y-pago). Mantenga la precisión entera en interfaz, API, SQL e informes. Agregue los abonos por venta antes de combinar importes con otras relaciones.

El abono es una operación independiente de la confirmación de recaudo. La confirmación exige una persona distinta de quien registró el abono y el permiso vigente de Finanzas. Laravel valida mínimo, saldo, referencia y concurrencia antes de aceptar movimientos. La confirmación de pago de un gasto exige también un actor de Finanzas distinto de quien registró el gasto. El flujo ordinario conserva el recibo confirmado y bloquea editar o anular un gasto ya pagado. La política de correcciones, reversión y cierre sigue abierta en [las preguntas de Ernesto](ME-PREGUNTAS-ERNESTO.md).

## Idempotencia

`operation_id` es único por actor. El reintento con el mismo contenido devuelve el resultado guardado. Otro contenido con el mismo identificador responde conflicto. El reintento exige sesión y autorización vigentes. No debe revelar el resultado de un ámbito que ya fue revocado. En ME-VEN-03, la lectura y el reintento de una venta aceptada antes del retiro devuelven 404 al vendedor sin asignación. La fila y su operación se conservan.

La venta y su abono inicial expresamente confirmado se preparan juntos en el dispositivo antes del primer envío. Cada operación conserva su propio UUID. El abono espera a que el servidor confirme el identificador de la venta. Un rechazo definitivo de la venta devuelve el abono todavía sin enviar a borrador editable.

## Criterios de corte y verificación financiera

El informe de ventas selecciona por fecha de venta y muestra abonos actuales. La conciliación selecciona flujos por su propia fecha. Recaudo por confirmación, abono por registro y egreso por fecha efectiva de pago. La cartera al corte incluye saldo previo. Regla provisional ([pregunta 71](ME-PREGUNTAS-ERNESTO.md)): el saldo de una venta cuya ceremonia está cancelada no es cartera; va aparte como «En ceremonias canceladas» en Finanzas, Administrador, Vendedor, conciliación y Excel. Lo vendido, lo recaudado y los abonos por verificar no cambian, y un corte anterior a la cancelación conserva su cifra. La fecha civil del gasto determina su grupo de registrados. El resultado de caja resta gastos pagados a ingresos confirmados del período y admite signo negativo. El [contrato de Finanzas](ME-FINANZAS.md#arquitectura-y-contratos-de-construcción) fija campos, ejemplos y criterios de comparación.

Un abono cubre parte de una venta solo como [primer pago](#compra-y-pago). La confirmación afecta el recibo completo. El pago de gasto deja constancia del importe completo registrado por Administración. Ante evidencia discrepante, la propuesta conservadora es dejar pendiente la acción y pedir cotejo sin alterar el registro. Las preguntas 11, 14–18 y 25–31 permanecen en el [registro acumulativo](ME-PREGUNTAS-ERNESTO.md#procedimiento-acumulativo). No se presume un soporte obligatorio, un cierre contable o una autorización de ajuste.

### Constancia de pago de gasto

Registrar el pago deja constancia de un desembolso ya realizado por el importe completo vigente. No transfiere dinero, no autoriza el gasto ni admite otro valor. Si el valor pagado difiere o el gasto cambió, no se registra y se coteja con Administración. La fecha efectiva del pago es civil de Bogotá, hasta hoy y sin exigir posterioridad frente a la fecha del gasto. El instante de confirmación es otro dato. La constancia procede de la transacción que inserta el pago, incrementa la revisión y audita. Pagar un gasto no modifica ventas, abonos, recaudo, saldo ni máximo registrable. Afecta los gastos pendientes, los gastos pagados por fecha efectiva y la caja del período de esa fecha. La desaparición de un gasto de pendientes no prueba el pago. [Recorrido F3](ME-FINANZAS.md#entrega-de-me-fin-f3).

### Constancia de confirmación de recaudo

Confirmar el recibo completo conserva importe, referencia y registrador. La constancia usa el confirmador efectivo y la fecha persistida por el servidor en la misma transacción que su auditoría. El mismo actor e intención compatible recuperan su resultado bajo autorización vigente. Una lectura posterior identifica a la persona que realmente confirmó, incluso cuando otra cuenta inició un intento. Para comprobaciones históricas de operaciones anteriores prevalecen el recibo y sus datos existentes. [Recorrido F2](ME-FINANZAS.md#entrega-de-me-fin-f2).
