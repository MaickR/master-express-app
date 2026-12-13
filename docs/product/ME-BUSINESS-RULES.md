# Reglas de negocio

El [alcance V1](ME-SCOPE-V1.md) aprueba siete roles y la ausencia de MFA. ME-VEN-07 incorpora la decisión de Ernesto sobre rotación.

La clasificación del identificador de acceso no modifica ventas, recibos, asignaciones ni autoría. El contrato está en [identidad](../engineering/IDENTIDAD.md#identidad-operativa-en-me-ven-08a).

## Rotación de vendedores aprobada

Administración puede suspender o reactivar la misma cuenta y sustituir o restituir el rol Vendedor. Suspender bloquea la cuenta. Cambiar el rol sustituye los permisos internos. Revocar sesiones exige un nuevo ingreso. Retirar una asignación cambia la atención de esa inscripción. Ninguna de estas acciones elimina la identidad, traslada ventas o modifica el precio histórico, las fechas, los recibos o las confirmaciones.

Administración y quien tenga permiso de consulta comercial deben poder localizar los movimientos por su autor original, incluso después de retirar la última asignación. El registro del abono y la confirmación del recaudo conservan responsables independientes. Los cambios de acceso, rol y asignación quedan en la auditoría administrativa. El alcance de cada consulta consta en [Permisos](ME-PERMISOS.md).

## Cadena

Institución, sede o ámbito, evento, ceremonia, identidad operativa del graduando, inscripción, asignación de vendedor, venta, paquete histórico, abono y confirmación de Finanzas.

La cuenta pública de Graduando no es la identidad operativa. El vínculo lo confirma un administrador. Institución opera con rol y vínculo activo.

## Regla provisional vigente

Mientras Ernesto no cierre las preguntas abiertas:

- El vendedor registra ventas y abonos de inscripciones que tiene asignadas.
- Finanzas confirma el recaudo. Quien registró el abono no lo confirma.
- Administrador consulta y exporta. El vendedor no exporta el informe de ventas.
- Descuentos, devoluciones, anulaciones y corrección de recibos quedan fuera del flujo ordinario.
- La serie y la referencia física son únicas en pareja. La talonera oficial sigue pendiente.
- Retirar una asignación conserva la venta en la base y quita el ámbito vigente del vendedor. No se inventa un historial visible para el vendedor después del retiro.

## Comportamiento observado, no aprobado como cardinalidad

`asignaciones_comerciales` admite varios vendedores por inscripción. `ventas` no impide otra venta de la misma inscripción. `OperacionComercialTest` crea una segunda venta del mismo registro con otro paquete. Eso no decide la pregunta de varios paquetes.

## Dinero

El precio de la venta se copia del paquete activo en la revisión enviada. Un cambio posterior del catálogo no reescribe esa fila. El saldo financiero resta solo abonos confirmados. El máximo de un abono nuevo resta todos los abonos ya registrados. Los importes viajan como enteros en pesos, sin punto flotante.

## Idempotencia

`operation_id` es único por actor. El reintento con el mismo contenido devuelve el resultado guardado. Otro contenido con el mismo identificador responde conflicto. El reintento exige sesión y autorización vigentes. No debe revelar el resultado de un ámbito que ya fue revocado. En ME-VEN-03, la lectura y el reintento de una venta aceptada antes del retiro devuelven 404 al vendedor sin asignación. La fila y su operación se conservan.
