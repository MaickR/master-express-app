# ME-ADMIN-FINAL · Integración del administrador

## Preflight y recuperación

El 29 de noviembre de 2026 se actualizó `origin/develop` a `2c8eec7`. Su árbol coincide con `cb71ac7` de Gastos e incluye ME-REG-QA. La rama `feat/admin-maestro-final` usa el worktree limpio de Gastos. El checkout principal permanece en `87f4387`. Se conservaron los seis worktrees, la referencia `45817c6` y el trabajo local del checkout combinado de aceptación. Las exclusiones cubren configuración local, dependencias y compilados.

**PASS** conciliación de Paquetes a partir del delta `5782030..87f4387`. Se resolvieron los dos conflictos de CORS y del panel conservando las rutas y el actor de Gastos y Paquetes. Contratos previos en [Paquetes](ME-OPS2B.md), [Graduandos](ME-OPS2C-ACEPTACION.md), [Gastos](ME-FIN-CORE-A.md) y [Registro institucional](ME-REG-QA.md).

**PASS** arranque de la aceptación compatible con el iniciador privado habitual, correo en memoria y sin trabajador de correo. Los tres puertos estaban cerrados al inicio. El volumen E aloja la base persistente y las nuevas bases aisladas. No se utilizaron las credenciales del administrador principal.

**BLOCKED** conciliación de históricos, numeración de recibos, responsables de confirmación de ventas y abonos, exportación de datos personales y retención offline. [Dominio V1](../product/ME-DOMINIO-V1.md) mantiene decisiones expresamente pendientes. Las métricas dependientes requieren fuentes comerciales aprobadas.

## Checkpoint de integración

El QA aislado usa MySQL 3338 y datos sintéticos. La restauración privada usa 3348. La migración financiera en aceptación requiere verificar por separado el respaldo, su restauración y la integridad previa. La habilitación comercial sigue sujeta a la decisión sobre históricos.
