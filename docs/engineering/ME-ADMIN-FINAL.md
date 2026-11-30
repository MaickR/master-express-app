# ME-ADMIN-FINAL · Cierre del administrador maestro

## Continuación operativa autorizada

El checkpoint inicial de esta continuación es `bf5570f`. Las secciones históricas de este documento describen el estado anterior a las operaciones siguientes.

### Migración y habilitación del comercio

**PASS** Se verificó MySQL 3328, esquema `masterexpress_control_test`, migraciones 000013 a 000015 y cuenta principal 27. Se tomó un respaldo actualizado cifrado con DPAPI y se restauró en MySQL 3348. El clon ensayó `2026_11_29_000016_crear_operacion_comercial.php` antes del cambio persistente. Se aplicó exclusivamente 000016 y las huellas de los datos previos coincidieron. Se verificaron cuatro tablas, 11 claves foráneas, cuatro claves primarias y dos restricciones únicas.

**PASS** El perfil privado habilitó el comercio y se reiniciaron solo web y API. 5188 y 8008 devolvieron 200. Las consultas de cartera, ventas, panel y gastos devolvieron 200 al resolver los controladores con el actor administrativo y la base persistente. Sin sesión, comercio devuelve 401. Se conservaron Paquetes, Graduandos, Eventos y la cuenta principal. Los fixtures y escrituras de QA se ejecutaron en MySQL 3338.

**PASS** En la reanudación se recuperó la copia exacta del directorio MySQL que estaba en la papelera de Windows. Se verificaron huellas de archivos de MySQL y de ambos respaldos cifrados, se arrancó la instancia existente y se repitieron las lecturas. Web y API devolvieron 200, comercio sin sesión devolvió 401, 000016 sigue aplicada y 000017 sigue pendiente. La recuperación usó el directorio original de datos, sin sembrar ni migrar.

### Contrato adicional y transición de esquema

`2026_11_29_000017_completar_operacion_administrativa.php` agrega tres tablas separadas. La primera audita altas y retiros de asignación con actor, vendedor e inscripción. La segunda conserva un pago efectivo por gasto con confirmador, fecha, medio y referencia. La tercera conserva eventos esenciales de verificación, activación y recuperación sin destinatarios, códigos, tokens ni enlaces. **PASS** restauración privada renovada y ensayo de la migración en 3348. La transición requiere autorización específica de 000017.

| Contrato | Alcance |
| --- | --- |
| `GET/POST /api/comercial/asignaciones` | Administrador consulta inscripciones y asigna o retira vendedores. La operación es idempotente y queda auditada. El retiro conserva ventas y corta el ámbito vigente del vendedor. |
| `GET /api/comercial/gastos/pendientes` y `POST /api/comercial/gastos/{gasto}/pago` | Finanzas verifica un importe ya registrado. Requiere UUID, versión y fecha efectiva en Bogotá. La confirmación es única y protege el importe contra edición o anulación ordinaria. |
| `GET /api/comercial/conciliacion` | Administrador y Finanzas consultan y exportan el corte por período y ámbito. Cada flujo usa su propia fecha. La cartera usa ventas y confirmaciones hasta el final del día de corte. Caja usa recaudos confirmados menos gastos efectivamente pagados. |
| `GET /api/administracion/reportes/{reporte}` | Programación por institución y sede, recaudos por medio de pago, gastos por categoría y paquetes por estado. Las exportaciones agrupadas tienen un máximo explícito de 1000 grupos. |
| `GET /api/administracion/comunicaciones/historial` | Consulta administrativa paginada de eventos esenciales sin contenido privado de seguridad. El historial de decisiones y su reintento usan las rutas previas. |

La fecha de confirmación de un abono atribuye su recaudo. La fecha efectiva de pago atribuye el egreso. Las consultas separan el importe pendiente de confirmación, la cartera y el gasto pendiente. El dinero se agrega como decimal exacto en MySQL. El cierre contable irreversible y las reversiones permanecen reservados a sus contratos.

### QA del flujo de cierre

**PASS** PHPUnit sobre MySQL 3338. La corrida integral y su repetición documentaron 159 pruebas y 3819 aserciones, más 5 pruebas de concurrencia con 85 aserciones. El escenario comercial confirmó 350000 COP vendidos, 250000 COP recaudados, 100000 COP de cartera, 60000 COP registrados de gasto y resultados de caja de 210000 y 190000 COP según el pago efectivo. Se verificaron las fechas cruzadas y la protección del gasto ya pagado. Dos procesos sobre el mismo gasto dejaron un solo pago y una sola auditoría.

**PASS** Chrome 158, con cuentas sintéticas, asignación administrativa, seis modales, venta y abono dependiente desde IndexedDB, reenvío del UUID sin duplicar, confirmación de recaudo y confirmación de gasto. La cola recibió el abono antes que la venta y envió primero la venta. El servidor conservó un solo recibo y su referencia física. Caja de 10000 COP en el escenario de 50000 de recaudo y 40000 de egreso. Se abrieron diez archivos XLSX descargados como Administrador, incluido el agrupado de gastos por categoría, y uno como Finanzas. Se comprobaron ocho anchos en cuatro temas, además de toque emulado y zoom de página al 200%. El modo focalizado se reproduce con `node tests/qa-admin-core.mjs --admin-final --servir --automatizado --chrome --solo-comercio --cierre-admin`. Una repetición agotó la espera inicial del formulario, que se amplió en el ejecutor para el arranque en frío.

### PWA y correo

**PASS** Chrome persistió un borrador y la copia mínima en IndexedDB. El ensayo cerró el navegador, reabrió la pantalla pública offline y verificó el UUID, el aislamiento y el vencimiento simulado de 24 horas. La copia privada requiere una sesión vigente. Los borradores vuelven a estar disponibles tras reautenticación. El modo existente no guarda credenciales y limita las consultas offline a campos mínimos. La política se describe en [ME-PWA](../product/ME-PWA.md).

**PASS** Un cambio real de precio produjo un conflicto sin crear otra venta. Chrome mostró la resolución y eliminó el borrador al confirmar su descarte. Una sesión invalidada recibió 401 y conservó la operación pendiente en IndexedDB. Otra cuenta no pudo leer esa operación. Tras retirar la asignación y volver a iniciar sesión como vendedor, la cola marcó el conflicto y el servidor excluyó del ámbito vigente la venta anterior.

**PASS** perfil Sandbox privado con un único destinatario permitido. Arranque y detención del trabajador en una cola aislada vacía. En 3328 se encontraron tres OTP históricos vencidos, cero vigentes y cero reservados. La aceptación conserva el transporte habitual. **NOT TESTED** recepción en bandeja de los tres mensajes previamente aceptados por Resend.

## Preflight del 29 de noviembre de 2026

La rama `feat/admin-maestro-final` parte de `origin/develop` en `2c8eec7` y usa el worktree de Gastos. El checkout principal permanece en `87f4387`. Se conservan seis worktrees, `45817c6`, `87f4387`, `41a2bc8` y `cb71ac7`. La rama contiene los checkpoints `d4414ad` (Paquetes) y `f4c4469` (núcleo operativo). Paquetes e integración inicial se detallan en [ME-OPS2B](ME-OPS2B.md) y [ME-OPS2C-ACEPTACION](ME-OPS2C-ACEPTACION.md).

## Reglas provisionales autorizadas por el responsable

- Vendedor registra ventas y abonos vinculados a inscripciones asignadas. Finanzas verifica abonos, supervisa cartera y exporta información financiera. Administrador consulta y exporta globalmente. Las correcciones financieras todavía requieren un procedimiento aprobado. Descuentos, sobrepagos, devoluciones y anulación de pagos confirmados quedan fuera del flujo ordinario.
- El recibo tiene un UUID interno y conserva la serie y referencia física, con unicidad bajo ese par. La estructura oficial de taloneras está pendiente de validación con Ernesto. Las operaciones confirmadas se conservan.
- Paquetes y Gastos pueden operar con registros de Laravel desde el inicio independiente autorizado. Queda pendiente la importación del extracto histórico cuando esté disponible.
- El ensayo real autorizado cubre OTP, decisión institucional y activación para un único buzón privado. El transporte probó la emisión de tres mensajes y la activación de un solo uso en una base aislada. El perfil de aceptación conserva el transporte `array`; no se procesaron los tres OTP históricos vencidos.
- Los borradores administrativos y la retención de operaciones privadas desconectadas requieren una política aprobada. La apertura sin conexión muestra una interfaz pública. La cola de prueba usa memoria por identidad.

## Contratos y persistencia

| Capacidad | Implementación |
| --- | --- |
| Paquetes | `/api/administracion/paquetes` conserva GET y POST, revisión, editor y consulta de Colaborador. [ME-OPS2B](ME-OPS2B.md) |
| Eventos y graduandos | Se conservan programación, cancelación, inscripción y ámbitos de sesión. [ME-OPS2A](ME-OPS2A.md) · [ME-OPS2C](ME-OPS2C.md) |
| Gastos | `GET /api/administracion/gastos/informe` usa los filtros, consulta completa y totales exactos del módulo. La exportación exige hasta 1000 filas. [ME-FIN-CORE-A](ME-FIN-CORE-A.md) |
| Comercio | `GET /api/comercial/resumen` y `GET /api/comercial/ventas` admiten fechas de registro de venta en Bogotá. El saldo se calcula contra abonos confirmados. El detalle incluye recibos paginados y la instantánea del paquete. Vendedor consulta inscripciones en `GET /api/comercial/inscripciones` y el catálogo activo. Al retirar una asignación pierde acceso a su venta en ese ámbito. `GET /api/comercial/ventas/informe` exige Administrador o Finanzas. Los POST de venta, abono y confirmación usan UUID por actor, huella de contenido y transacciones con bloqueo. Los recibos conservan ceros iniciales. |
| Panel | `GET /api/administracion/resumen` agrega identidades, programación, catálogo y solicitudes. Seis indicadores accionables comparten las cifras de sus módulos. El resultado de caja requiere egresos efectivamente pagados. |
| Excel | Se reutiliza XLSX. Informes operativos, financieros, de gastos, graduandos y ventas. Importes de más de quince dígitos e identificaciones se conservan como texto exacto. Las celdas de texto carecen de fórmula ejecutable. |
| Comunicaciones | `GET /api/administracion/comunicaciones` consulta decisiones por tipo, estado, referencia y período. El reintento de aviso fallido invoca la ruta autorizada de solicitud. Las plantillas OTP y enlaces permanecen en servidor. [ME-REG-QA](ME-REG-QA.md) |
| PWA | Manifest, iconos derivados de la marca y service worker con cuatro rutas públicas cacheadas. Los endpoints, sesiones y respuestas financieras se excluyen del caché. |

`000013` y `000014` permanecen aplicadas. **PASS** `000015` en 3328, tras respaldo DPAPI y restauración en 3348. Las huellas anteriores coincidieron. **PASS** ensayo en 3348 de `000016`, que agrega asignaciones, ventas, abonos y auditoría comercial. La restauración conservó las huellas de 17 tablas del dominio. La activación del comercio en 3328 depende de la decisión de migración específica.

## Verificación y checkpoint

- **PASS** aceptación Web 5188, API 8008 y MySQL 3328 con scripts privados habituales. Flags de Paquetes y Gastos habilitados. Las policies confirmaron acceso de la cuenta 27 a Paquetes, Gastos, Eventos y Graduandos. Cuenta principal activa, Administrador, con su identidad y credenciales preservadas.
- **PASS** PHPUnit en MySQL 3338. 159 pruebas y 3768 aserciones más 4 pruebas y 74 aserciones de concurrencia. Incluye 5641 + 654 + 165 = 6460 COP en API y exportación, y el ensayo comercial de 350000 COP vendidos, 250000 COP recaudados y 100000 COP pendientes.
- **PASS** lint, TypeScript, build Vite y prueba de lectura de XLSX e aislamiento de cola en memoria. El build emitió advertencias informativas del adaptador Base44 y datos de compatibilidad de navegadores.
- **PASS** Chrome 158 en el recorrido combinado de Paquetes, Graduandos, Eventos y Cuentas. El panel abrió sus destinos y pasó control de desborde, contraste focalizado, Escape y restauración del foco. El ingreso de aceptación se comprobó entre 320 y 1920 px.
- **PASS** recorrido comercial focalizado en Chrome. Vendedor registró una venta de 150000 COP y un recibo físico `00027` por 50000 COP. Finanzas confirmó el recaudo. El archivo descargado `ventas-2026-11-29.xlsx` se abrió con XLSX y conservó el precio, el recaudo de 50000 COP y la cartera de 100000 COP. El ensayo verificó exportación denegada a Vendedor.
- **PASS** Chrome 158 sobre compilado PWA con perfil persistente. El navegador no reportó condiciones de instalación incumplidas. Verificadas dieciséis combinaciones de interfaz offline, ocho anchos en ambos temas del navegador, foco visible por teclado, reconexión y exclusión de la API del caché.
- **PASS** Resend aceptó OTP, rechazo y aprobación con enlace. La activación y la denegación de reutilización pasaron en el ensayo aislado. **NOT TESTED** recepción en bandeja y eventos de entrega del proveedor.
- **FAIL registrado** la primera corrida conjunta dejó fixtures de concurrencia en la base de QA. Se ejecutó después la suite ordinaria antes de concurrencia. Otro intento detectó una expectativa de acceso heredada incompatible con la autorización provisional. La prueba verifica ahora el comportamiento con el indicador activo y apagado. La primera prueba visual tuvo una falla al cargar Vite.
- **NOT TESTED** instalación en Android/iOS físicos, auditoría WCAG integral, preparación de cajas, regularización de históricos y sincronización comercial completa con IndexedDB.

Los artefactos de QA se conservan fuera de Git en `E:/CodexQA/ME-ADMIN-FINAL`. Las configuraciones privadas y respaldos DPAPI permanecen fuera del repositorio.

`node tests/qa-admin-core.mjs --admin-final --servir --automatizado --chrome` prepara MySQL 3338. Agrega `--solo-chrome --solo-comercio` para repetir el recorrido comercial con una base nueva. `node tests/excel-y-cola.mjs` verifica el libro y la cola en memoria. `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd run build` y Pint verifican la entrega. `pwsh -NoProfile -File scripts/aceptacion-local.ps1 -SoloComprobar` valida la identidad persistente.

El ensayo de comercio encontró un fallo en la lectura del catálogo cuando un registro anterior carecía de fecha de actualización. El recurso ahora conserva ese campo como nulo y el cliente lo acepta. Las referencias y las revisiones permanecen obligatorias.

La prueba visual detectó dos problemas del ejecutor. Chrome requería enviar el carácter de Enter junto con el evento de teclado. Tras la solicitud de recaudo, el ejecutor debía esperar a que apareciera el estado Confirmado. El modo comercial focalizado produjo el XLSX comprobado. Los informes de aceptación, PWA, integración inicial y comercio se guardaron en el directorio QA.

## Pendientes para operación plena

La puesta en servicio del comercio requiere aplicar la migración comercial específica, habilitar su indicador y aprovisionar las asignaciones reales conforme al ámbito autorizado. Los cierres de caja, ajustes y comprobación de egresos pagados requieren sus contratos. La recepción en bandeja externa y las pruebas físicas siguen pendientes.

## Matriz de alcance

| Área | Evidencia y condición de cierre |
| --- | --- |
| Cuentas | **PASS** suite de inicio, perfil, alta interna, cambio inicial, suspensión, reactivación, revocación, filtros y cierre. La comprobación de identidad en 3328 preserva la cuenta principal. |
| Eventos | **PASS** suite de programación, vigencia, historial, actualización, cancelación y conservación de inscripciones. |
| Paquetes | **PASS** catálogo activo en 3328 y CRUD operativo en QA, incluidas revisión, componentes, precio y lectura por Colaborador. **BLOCKED** conciliación del extracto de Base44. El inicio independiente está autorizado. |
| Graduandos | **PASS** alta, inscripción, edición, vinculación, consulta y filtros con verificación de ámbito y concurrencia. |
| Instituciones | **PASS** OTP y límites, decisiones, activación y aislamiento en MySQL aislado. SMTP real aceptó los tres mensajes autorizados. **NOT TESTED** bandeja externa. |
| Gastos | **PASS** validación monetaria, alta, edición, anulación, auditoría, filtros y exportación. Habilitado en aceptación. **BLOCKED** conciliación histórica. |
| Comercio | **PASS** en MySQL aislado para alcance Vendedor/Finanzas, precio histórico, recibos, confirmación, cartera, idempotencia y prohibición de referencia duplicada. **BLOCKED** transición de aceptación hasta la autorización específica de 000016. |
| Resumen y panel | **PASS** conteos operativos y fórmulas de venta y recaudo en QA. La caja depende de egresos efectivamente pagados. |
| Reportes y Excel | **PASS** contratos globales, consultas por período de gastos y ventas y lectura del libro. Faltan agrupaciones detalladas para todos los dominios y verificación de volúmenes reales. |
| Comunicaciones | **PASS** consulta de decisiones e historial esencial de avisos, con reintento controlado. El correo real se probó en un perfil aislado. |
| PWA | **PASS** verificaciones de instalación, caché pública, apertura offline después de reinicio y reconexión en Chrome. **NOT TESTED** dispositivos físicos y sincronización de borradores comerciales persistentes. |
| Calidad | **PASS** build, lint, TypeScript, Pint y diff. **NOT TESTED** auditoría integral WCAG y pruebas físicas de teclado táctil o zoom. |
