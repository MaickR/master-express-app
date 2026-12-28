# ME-ADMIN-FINAL · Cierre del administrador maestro

## Habilitación y auditoría definitiva

Punto de partida `4fe1f4c` en `feat/admin-maestro-final`. Esta sección actualiza el estado de aceptación de los apartados anteriores.

### Migración 000017 y aceptación

**PASS.** Se verificaron el datadir efectivo, el esquema `masterexpress_control_test`, las migraciones 000013 a 000016, las claves foráneas activas y la cuenta principal. Se creó un respaldo actualizado en el almacenamiento privado de Windows con DPAPI. Su huella SHA-256 es `78954B750E39B9670909FEB8762143AE516CDF50DC23C3E16EAB42265CC285B4`. La restauración aislada en 3348 coincidió con las huellas de 21 tablas. Sobre el clon se ensayó 000017 y se repitió la comparación.

**PASS.** Se ejecutó únicamente `2026_11_29_000017_completar_operacion_administrativa.php` en 3328. Las huellas de los datos anteriores se conservaron. Se verificaron las tres tablas nuevas, tres claves primarias, cinco foráneas y diez índices. El reinicio aprobado de web y API dejó 5188 y 8008 en HTTP 200. La consulta anónima de conciliación devolvió 401. La cuenta principal y MySQL 3328 permanecieron activos.

Las consultas de aceptación se ejecutaron en una transacción MySQL de solo lectura. El diagnóstico de Solicitudes usa el controlador con el actor administrativo. En Chrome también se recorrió la interfaz autenticada existente, se obtuvo una búsqueda de asignaciones vacía con un filtro de ensayo, se abrió el detalle de caja y se consultó el historial esencial. El Administrador recibe 403 en la lista operativa de gastos por pagar reservada a Finanzas. Asignar, retirar, pagar y confirmar se ensayaron con datos ficticios en 3338.

### Incidente y aislamiento del datadir

El registro de la papelera identifica la ruta anterior `E:\CodexQA` y la eliminación del 29 de noviembre de 2026 a las 17:47 en Colombia. Se retiró la carpeta superior completa que contenía tanto los ensayos como la instancia persistente. En el repositorio se revisaron los scripts de arranque, cierre y limpieza. El historial de consola consultable carecía de coincidencias y los registros de seguridad y Sysmon no estaban disponibles para este diagnóstico. **Causa y actor indeterminados.**

La instancia conserva el datadir recuperado. El arranque valida cada ancestro como ruta física y `scripts/aceptacion-local.ps1 -ProtegerDatos` compara el perfil con el datadir reportado por MySQL antes de aplicar reglas NTFS. Se restringe la eliminación y el renombrado de la colección, el contenedor de la instancia y el datadir para el usuario Windows de la operación habitual. Estas reglas de carpeta no son una frontera frente a un administrador que cambie ACL ni sustituyen el respaldo de los archivos del motor.

Los perfiles automatizados nuevos usan `%LOCALAPPDATA%\MasterExpress\qa-aislado` por defecto. Se admite una ruta física independiente para evidencia, como `E:\Codex-QA`. El mapa local de aceptación excluye la ruta persistente y cualquier ancestro o descendiente, y el ejecutor comprueba rutas canónicas antes de crear o limpiar. Solo elimina perfiles creados por el propio proceso. **PASS** en directorios sintéticos para tres intentos de movimiento, un borrado de carpeta, el rechazo de un junction y una limpieza autorizada. La prueba confirmó que los archivos operativos conservan su ciclo de escritura y borrado. No se ensayó borrado sobre la instancia real.

### Incidencias de QA y correo

La ejecución combinada de PHPUnit, concurrencia y Chrome dejó un gasto ficticio concurrente dentro del escenario visual, lo que alteró el corte esperado. El ejecutor ahora separa los tres grupos en bases recién creadas. Las repeticiones detectaron carreras de arranque y navegación. El ejecutor espera la salud de web y API, valida el documento nuevo después de recargar y separa el toque de apertura del cierre por teclado.

**PASS** para 160 pruebas y 3864 aserciones ordinarias. En otra base aislada se ejecutaron cinco pruebas de concurrencia con 85 aserciones. El escenario financiero confirma COP 350.000 en ventas, COP 250.000 de recaudo, COP 100.000 de cartera y COP 60.000 de gastos registrados. El resultado de caja es COP 210.000 al pagar COP 40.000 y COP 190.000 al pagar COP 60.000. Los cortes cruzados usan la fecha financiera de cada flujo y permiten un resultado negativo legítimo de COP -20.000.

**PASS** para ESLint, TypeScript, Vite, `git diff --check`, Pint sobre los PHP modificados y la comprobación XLSX. El Pint general conserva hallazgos de estilo en `PrepararAdministradorPrincipal.php` y `apps/api/tests/soporte-admin-core.php`, fuera de los archivos PHP modificados. Vite mantiene los avisos heredados de Base44 y Browserslist.

**PASS** en Chrome para el escenario financiero completo. La API y las pantallas mostraron los montos esperados y el parser abrió once XLSX de las cuentas de Administrador y Finanzas. Se comprobaron 448 combinaciones sin desbordamiento horizontal sobre catorce pantallas, ocho anchos y cuatro apariencias. Se añadió un reintento de consulta al historial esencial. Un bloqueo controlado de su solicitud reprodujo el mensaje de error y, al retirar el bloqueo, el mismo botón recuperó el historial. Después de retirar la asignación, la misma venta dejó de ser visible para el vendedor. Repetir la reasignación restauró el ámbito y mantuvo los dos movimientos históricos sin duplicarlos.

**PASS** en la regresión independiente de Chrome para Paquetes, Graduandos, Eventos y Cuentas, con captura, edición, inscripción, vinculación, persistencia, filtros, paginación, indicadores y cuatro identidades sintéticas.

**PASS** en Chrome real para las condiciones de instalación, Service Worker e IndexedDB. Se cerró y reabrió un perfil persistente offline, se recuperó el borrador sintético y se verificaron vencimiento simulado, aislamiento por cuenta y exclusión de la API del Cache Storage. **NOT TESTED** en dispositivos físicos.

**PASS** para el perfil privado Resend Sandbox con un único destino y el arranque y finalización del trabajador sobre una cola SQLite nueva y vacía. La aceptación mantiene `array`. No se emitieron mensajes externos adicionales. El módulo administrativo utiliza Laravel y la pantalla heredada de EmailJS queda fuera de su ruta. **NOT TESTED** para entrega, rebotes e identificación de los mensajes en el proveedor y recepción en el buzón.

### Comandos de verificación

```powershell
node tests/qa-admin-core.mjs --admin-final
node tests/qa-admin-core.mjs --admin-final --solo-concurrencia
node tests/qa-admin-core.mjs --admin-final --servir --automatizado --chrome --solo-chrome --solo-comercio --cierre-admin
node tests/excel-y-cola.mjs
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

### Matriz de cierre

#### Inventario de recorridos

| Recorrido | Controles funcionales revisados | Efecto comprobado |
| --- | --- | --- |
| Ingreso y perfil | Correo, contraseña, mostrar clave, sesión recordada, recuperación, menú de cuenta, perfil y aviso de salida | Autenticación, vencimiento, revocación y edición de campos permitidos. |
| Cuentas internas | Crear, consultar auditoría, buscar, filtrar por rol, estado, acceso y fecha, acciones de cuenta y paginador | Alta, cambio inicial, edición, suspensión, reactivación, revocación y protección de la cuenta principal. |
| Eventos y ceremonias | Crear, buscar, institución, estado y fechas, limpiar filtros, detalle, edición, cancelación e historial | Programación validada, cambio mediante revisión y conservación de inscripciones. |
| Paquetes | Nuevo, búsqueda, estado, paginador, edición de componentes, precio y cambio de estado | Revisiones y precios vigentes en catálogo. Las ventas anteriores conservan su precio. |
| Graduandos | Registrar, editar, buscar, filtros de vínculo, institución, sede, evento y ceremonia, detalle y confirmar inscripción | Persistencia, identificador como texto, prevención de duplicados y permisos. |
| Vinculación | Buscar graduando y cuenta, estado de vínculo y confirmación | Vínculo, auditoría, corrección y revocación por ámbito. |
| Solicitudes | Estado, búsqueda de la página, paginación, detalle, aprobación, rechazo con motivo y activación | OTP vigente, decisión auditada, activación de un solo uso y acceso institucional delimitado. |
| Gastos | Crear, editar, anular, concepto, referencia, fechas, asociaciones, categoría, estado y paginación | Importes exactos y auditoría. Finanzas confirma el pago efectivo con fecha y responsable. |
| Asignaciones y comercio | Filtro de inscripción, selector de vendedor, asignar, retirar, venta, recibo, abono y confirmación | Idempotencia, revocación inmediata, reasignación, históricos y recaudo confirmado por Finanzas. |
| Resumen financiero | Período, ámbito, consulta de corte, selector de cartera y modales | Totales exactos, resultado de caja, cartera al corte y diferencias visibles por separar registros y confirmaciones. |
| Panel principal | Seis indicadores con modal, cuatro accesos rápidos, pendientes de atención y preparación offline | Navegación, foco, Escape, datos reales y actualización tras la operación. |
| Reportes y Excel | Selector de informe, filtros, consultas y botones de descarga | Agrupaciones, autorizaciones y archivos XLSX abiertos con parser. |
| Comunicaciones | Tipo, estado, referencia, período, paginación, consultar historial y reintentar | Historial local visible y recuperable. Reintento del aviso sujeto al estado permitido, con protección de OTP y tokens. |
| PWA | Manifest, pantalla de desconexión, preparación de consulta, borradores, sincronización y descarte | Persistencia real, vencimiento, aislamiento, conflictos, revocación y recuperación tras reconectar. |

#### Criterios de aceptación

La implementación de los 42 criterios corresponde a la rama `feat/admin-maestro-final`. La aceptación comprueba disponibilidad, permisos, lecturas y navegación sobre los datos existentes. Las escrituras, escenarios financieros y fallos controlados se ejecutan en aislamiento. También se reutiliza la evidencia de los recorridos aprobados en [Identidad y cuentas](ME-ADMIN-CORE.md), [Eventos](ME-OPS2A.md), [Paquetes](ME-OPS2B.md), [Graduandos](ME-OPS2C.md) y [Registro institucional](ME-REG-QA.md).

| N.º | Criterio | QA aislado y evidencia | Aceptación persistente | Resultado |
| --- | --- | --- | --- | --- |
| 01 | Inicio de sesión | Ingreso, acceso indebido y sesión con QA autenticado | Sesión existente visible y anónimo 401 | PASS |
| 02 | Mi perfil | Cambio, validación y auditoría de la identidad sintética | Consulta con cuenta administrativa | PASS |
| 03 | Cuentas internas | Alta, temporal, cambio inicial, filtros, paginación y estados | Lista y auditoría consultables | PASS |
| 04 | Protección de Ernesto | Acciones restringidas y protección del administrador principal | Cuenta 27 activa, rol e integridad previa | PASS |
| 05 | Eventos | Alta, edición, fechas, filtros y cancelación | Consulta y navegación | PASS |
| 06 | Ceremonias | Programación, detalle y conservación de inscripciones | Programación y datos existentes | PASS |
| 07 | Historial | Eventos finalizados y cancelados, filtro y detalle | Consulta autorizada | PASS |
| 08 | Paquetes | CRUD autorizado, componentes, precio, estado, filtros y revisiones | Catálogo existente consultado | PASS |
| 09 | Graduandos | Altas, edición, inscripción, documento, búsqueda y paginación | Lista y datos existentes | PASS |
| 10 | Vinculaciones | Alta, duplicados, ámbito, auditoría y revocación | Lista, acceso rápido y pendientes | PASS |
| 11 | Solicitudes institucionales | Alta, aprobación, rechazo y ámbitos con transporte local | Pantalla y consulta autorizada | PASS |
| 12 | OTP y activación | Vigencia, uso único y acceso institucional en transporte local | Rutas existentes. Correo externo en verificación | PASS |
| 13 | Gastos | Alta, edición, anulación, importes, fechas, filtros y agrupaciones | Lista y total activos | PASS |
| 14 | Gasto pagado | Pago Finanzas, auditoría, doble confirmación y protección | Esquema activo. Administrador recibe 403 en la cola de Finanzas | PASS |
| 15 | Asignaciones | Alta, retiro, reasignación, duplicados y ámbitos | Edición habilitada y búsqueda vacía comprobada | PASS |
| 16 | Ventas | Registro, histórico y UUID idempotente | Lista y exportación disponibles | PASS |
| 17 | Recibos | Referencia física, unicidad y orden después de venta | Consulta por contratos con esquema activo | PASS |
| 18 | Abonos | Provisional, persistencia, saldo y verificación de servidor | Consultas habilitadas | PASS |
| 19 | Recaudos | Confirmación separada por Finanzas y agrupación por medio | Reporte disponible | PASS |
| 20 | Cartera | Saldo exacto al corte, filtros y XLSX | Lectura de corte y resumen | PASS |
| 21 | Resumen financiero | Ventas, abonos, saldos y gastos con fuente MySQL | Corte disponible y detalle visible | PASS |
| 22 | Resultado de caja | Pago efectivo, fecha Bogotá y resultado negativo legítimo | Modal de caja y consulta | PASS |
| 23 | Conciliación | Período, filtros, ámbito, corte y reporte | Consulta autorizada, zona Bogotá | PASS |
| 24 | Seis indicadores | Validación individual y fuente de ingresos | Seis tarjetas visibles | PASS |
| 25 | Modales | Apertura individual, foco, Escape y toque emulado | Detalle de resultado de caja | PASS |
| 26 | Accesos rápidos | Navegación y lector de destinos | Cuatro accesos comprobados | PASS |
| 27 | Pendientes | Navegación a la operación que requiere atención | Pendiente de vinculación abre su destino | PASS |
| 28 | Reportes | Agrupaciones, filtros, valores y permisos | Cuatro consultas de grupos | PASS |
| 29 | Excel | Descargas reales, parser, encabezados, filas, fórmulas y valores | Consultas de exportación habilitadas | PASS |
| 30 | Comunicaciones | Auditoría, paginación, fechas, privacidad y reintento local | Historial consultable. Entrega externa sin confirmar | PASS |
| 31 | Instalación PWA | Chrome sin errores de instalabilidad | Manifest disponible. Dispositivos físicos sin ensayo | PASS |
| 32 | Service Worker | Actualización, reapertura offline y caché pública acotada | Recursos compilados y configuración disponibles | PASS |
| 33 | IndexedDB | Reapertura, aislamiento, vencimiento y descarte | Capacidad habilitada en la interfaz | PASS |
| 34 | Consulta offline | Copias mínimas y fecha de sincronización | Acción de preparación visible | PASS |
| 35 | Cola comercial | Persistencia de venta y abono dependiente en Chrome real | Escrituras sintéticas confinadas a 3338 | PASS |
| 36 | Sincronización | Orden, UUID, conflictos, revocación e invalidación | Contratos autorizados activos | PASS |
| 37 | Seguridad | Pruebas de acceso, privacidad, mínimo privilegio y datadir sintético | 401/403 y ACL activas | PASS |
| 38 | Responsive | Ocho anchos y toque emulado con evidencia de Chrome | Interfaz autenticada revisada | PASS |
| 39 | Temas | Claro, Oscuro y Sistema con ambas preferencias | Tema de la sesión existente visible | PASS |
| 40 | QA integral | Suites aisladas y recorrido de cierre | Lecturas y navegación en 3328 | PASS |
| 41 | Aceptación persistente | Restauración e integridad previa y posterior | Web, API, SQL y migración verificados | PASS |
| 42 | Publicación Git | Staging por rutas y cambios revisados | Rama exacta autorizada | PASS |

**GO OPERATIVO DEL ADMINISTRADOR MAESTRO en aceptación local.** Los recorridos que cambian datos se verificaron en el esquema aislado con las mismas migraciones. La capa persistente se verificó con la sesión existente, consultas autorizadas, controles de permisos y el procedimiento de arranque. El correo externo y las pruebas físicas conservan el estado informado en sus apartados.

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
