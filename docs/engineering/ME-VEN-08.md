# ME-VEN-08 · Matriz de observaciones

Versión de cierre de la fase A. Las fases B, C y D permanecen planificadas y no tienen implementación en este checkpoint. El repositorio no contiene un desglose aprobado de observaciones para esas fases.

La guía de revisión local, con URL y cuentas ficticias, está en `qa.local/ven08a/revision.md`. Esa carpeta no entra en Git.

## Reglas que cubre la fase A

| Regla | Fuente |
| --- | --- |
| ME-REG-UX-01 | [STANDARDS](STANDARDS.md#lenguaje-operativo-navegación-e-integridad) |
| ME-REG-PERSONA-01 | [STANDARDS](STANDARDS.md#lenguaje-operativo-navegación-e-integridad) y [IDENTIDAD](IDENTIDAD.md#identidad-operativa-en-me-ven-08a) |
| ME-REG-REUSE-01 | [STANDARDS](STANDARDS.md#lenguaje-operativo-navegación-e-integridad) |
| ME-REG-DESIGN-01 | [DESIGN](DESIGN.md#me-reg-design-01) |
| ME-REG-QA-HANDOFF-01 | [ME-QA-PROTOCOL](ME-QA-PROTOCOL.md) |

## Fase A

| ID | Observación original | Requisito | Regla | Estado | Evidencia | Prueba | Pendiente |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | El alta pedía un solo nombre y escondía la contraseña automática. | Nombres y apellidos, y elección explícita de la temporal. | ME-REG-UX-01 | Implementado y probado | Cuentas internas y `AdminCoreTest` | T01–T03 | Aceptación humana |
| A02 | La cuenta interna solo guardaba `name`. | Reusar `nombres` y `apellidos` y derivar `name`. | ME-REG-PERSONA-01 | Implementado y probado | `User::asignarNombreInterno` | T09–T10 | Ninguno técnico |
| A03 | La cabecera mezclaba nombre y rol. | Mostrarlos por separado. | ME-REG-DESIGN-01 | Implementado y probado | `PanelOperativo` | T04, T17 | Aceptación humana |
| A04 | La edición trataba el nombre como un solo campo. | Guardar las dos partes sin cambiar el ID ni la autoría. | ME-REG-PERSONA-01 | Implementado y probado | Perfil y auditoría | T10, T23 | Ninguno técnico |
| A05 | El primer ingreso repetía la temporal y cerraba la sesión al guardar. | Una prueba de diez minutos y una sesión renovada. | ME-REG-UX-01 | Implementado y probado | `PruebaDeCambioInicial`, `SesionTest` | T04–T08 | Aceptación humana |
| A06 | La contraseña actual estaba en otro diálogo. | Mismo formulario de Seguridad de acceso. | ME-REG-UX-01 | Implementado y probado | `mi-perfil.tsx` | T11–T12 | Aceptación humana |
| A07 | No había forma explícita de decir que el correo interno no tiene buzón. | Clasificación administrativa, cambio de identificador sin OTP y recuperación temporal. | ME-REG-PERSONA-01 | Implementado y probado en este cierre | Migración `000020`, `IdentificadorSinBuzonTest` | T14–T16 | Aceptación humana del recorrido |
| A08 | El vendedor repetía Cuenta en el menú. | Acciones de cuenta en la cabecera y regreso al origen. | ME-REG-REUSE-01 | Implementado y probado | `PanelOperativo` | T17, T24 | Aceptación humana |
| A09 | El tema claro fijaba un fondo carbón en la barra. | Tokens de Claro, Oscuro y Sistema. | ME-REG-DESIGN-01 | Implementado y probado | `index.css` | T18 | Aceptación humana |
| A10 | El calendario nativo quedaba junto al texto. | Icono al extremo derecho y fecha civil. | ME-REG-DESIGN-01 | Implementado y probado | `input.jsx` | T19 | Equipo móvil físico |

## Casos T01–T25

| ID | Qué se comprueba | Fase | Estado en este cierre | Prueba |
| --- | --- | --- | --- | --- |
| T01 | Alta automática y temporal oculta | A | PASS reutilizado. El alta no cambió ese contrato. | `AdminCoreTest` |
| T02 | Alta manual, formato y unicidad | A | PASS reutilizado | `AdminCoreTest` |
| T03 | Permiso y cuenta principal | A | PASS reutilizado y ampliado: la propia cuenta no se clasifica | `AdminCoreTest`, `IdentificadorSinBuzonTest` |
| T04 | Primer ingreso al panel del rol | A | PASS reutilizado. Esta cierre no modificó el destino. | `SesionTest` |
| T05 | Sesión pendiente sin panel ni perfil | A | PASS reutilizado | `SesionTest`, `AdminCoreTest` |
| T06 | Temporal repetida, CSRF y prueba vencida | A | PASS reutilizado. El identificador también exige CSRF. | `SesionTest`, `IdentificadorSinBuzonSesionTest` |
| T07 | Concurrencia del cambio inicial | A | PASS reutilizado. No se repitió la carrera del cambio inicial. | `SesionTest` |
| T08 | Renovar la sesión actual y revocar las otras | A | PASS nuevo para el identificador | `IdentificadorSinBuzonSesionTest` |
| T09 | Nombre legado y portales | A | PASS reutilizado | `AdminCoreTest` |
| T10 | Edición de nombre, ID e historial | A | PASS reutilizado. El identificador tampoco mueve ventas. | `IdentificadorSinBuzonTest` |
| T11 | Contraseña en el mismo formulario | A | PASS reutilizado | `AdminCoreTest`, `SesionTest` |
| T12 | Rechazo sin contraseña válida | A | PASS nuevo para el identificador | `IdentificadorSinBuzonTest` |
| T13 | Temporal administrativa y principal protegida | A | PASS nuevo: la temporal sigue disponible sin buzón | `IdentificadorSinBuzonTest` |
| T14 | Cambio de identificador sin OTP ficticio | A | PASS. Antes BLOCKED. | `IdentificadorSinBuzonTest`, `IdentificadorSinBuzonSesionTest` |
| T15 | Duplicado, formato y mayúsculas | A | PASS para el identificador. El OTP de las demás cuentas se conserva. | `IdentificadorSinBuzonTest`, `SesionTest` |
| T16 | Graduando, institución y cuentas históricas | A | PASS. No hay reclasificación automática. | `IdentificadorSinBuzonTest` |
| T17 | Menú, teclado y regreso | A | PASS reutilizado. No se cambió el menú. | Revisión Chrome previa |
| T18 | Claro, Oscuro y Sistema | A | PASS reutilizado. No se cambiaron los tokens. | Revisión Chrome previa |
| T19 | Fechas civiles | A | PASS reutilizado | Revisión Chrome previa |
| T20 | Anchos y texto ampliado | A | PASS reutilizado del perfil. El diálogo nuevo reutiliza los mismos controles. | Revisión Chrome previa. Lector de pantalla físico NOT TESTED |
| T21 | Recorrido de alta y vendedor poblado | A | PASS reutilizado. El identificador queda para la revisión humana. | Guía `qa.local/ven08a/revision.md` |
| T22 | PWA y corte de red | A | PASS reutilizado. No se cambió la cola. | Revisión Chrome previa. Android/iOS NOT TESTED |
| T23 | Venta, recibos y autoría | A | PASS nuevo: el cambio de identificador conserva los IDs | `IdentificadorSinBuzonTest` |
| T24 | Portales y permisos | A | PASS reutilizado más denegación de clasificación | `SesionTest`, `IdentificadorSinBuzonTest` |
| T25 | Esquema y cuentas previas | A | PASS. La migración `000020` es aditiva y no reescribe filas. | MySQL 3349 y 3348 |

## Fases posteriores

| Fase | Estado | Pendiente |
| --- | --- | --- |
| B | Planificada | Sin observaciones aprobadas en el repositorio. No implementada. |
| C | Planificada | Sin observaciones aprobadas en el repositorio. No implementada. |
| D | Planificada | Sin observaciones aprobadas en el repositorio. No implementada. |

## Cierre técnico de A07

En MySQL 8.4.9 aislado, puerto 3349, esquema `masterexpress_control_test`:

- `IdentificadorSinBuzonTest`, `IdentificadorSinBuzonSesionTest` e `IdentificadorSinBuzonConcurrenciaTest`: 10 pruebas, 190 aserciones, PASS.
- Regresión de `AdminCoreTest`, `SesionTest` y `tests/Feature`: 66 pruebas, PASS, con el flag comercial en su valor de prueba y no en el del entorno QA.
- La carrera de dos identificadores iguales dejó una sola fila. La perdedora respondió 422.

La aceptación humana de A01–A10 sigue pendiente. Este documento no la sustituye.
