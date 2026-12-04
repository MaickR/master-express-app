# Reglas de negocio

Las reglas aprobadas están en el [alcance V1](ME-SCOPE-V1.md): siete roles y ausencia de MFA. Lo demás de esta página es comportamiento observado o regla provisional. Una propuesta no queda aprobada por estar escrita aquí.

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

`operation_id` es único por actor. El reintento con el mismo contenido devuelve el resultado guardado. Otro contenido con el mismo identificador responde conflicto. El reintento exige sesión y autorización vigentes. No debe revelar el resultado de un ámbito que ya fue revocado. La lectura posterior al retiro responde 404 en la prueba existente. No se declara aquí un defecto nuevo sobre el reintento después de la revocación: no se volvió a reproducir en ME-VEN-01 y el controlador no se modificó.
