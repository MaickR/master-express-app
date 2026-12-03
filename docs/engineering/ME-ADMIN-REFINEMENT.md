# ME-ADMIN-REFINEMENT · Auditoría humana del Administrador

## Alcance y entornos

Base `8b42e25530b7781939cc160febd7a81c6be03e8d`, rama `feat/admin-maestro-final`. El trabajo continúa en el worktree de Gestión de Gastos. La aceptación persistente usa Web 5188, API 8008 y MySQL 3328, esquema `masterexpress_control_test`. Las escrituras comerciales de ensayo usan MySQL 3338 y credenciales sintéticas. El entorno automatizado mantiene el transporte de correo `array`.

## Checkpoints

- **Preflight PASS.** Se verificaron las migraciones 000013 a 000017, las claves foráneas y la cuenta principal activa. El entorno tenía correo `array`, nueve trabajos históricos en cola y ningún trabajador efectivo para los casos recientes. Instituciones respondía 503 para el buzón real. Graduandos devolvía 202 aunque el trabajo no se procesaba. El buzón autorizado carecía de una cuenta recuperable.
- **Respaldo PASS.** Se cifró un volcado previo con Windows DPAPI. SHA-256 `927E8E27DCEDA2D8674FFAAAA73C93F6B7A28D75B0E4FE1B40D4598579EC0DA9`. Se restauró en MySQL aislado 3348 y coincidieron las sumas de comprobación de 24 tablas estables. Las tablas temporales y el historial de comunicaciones que cambió con el ensayo se excluyeron de esa comparación.
- **Operación PASS.** El arranque persistente verificó las ACL existentes, cargó el perfil privado de SMTPS y supervisó un trabajador dedicado. Se preservaron los nueve trabajos de las colas anteriores. Las dos solicitudes OTP reales se procesaron. Se conservó el directorio de MySQL y las credenciales de la cuenta principal. La causa y el actor del incidente de la papelera permanecen indeterminados según el cierre previo.
- **Aceptación técnica PASS.** Web 5188, API 8008 y MySQL 3328 activos tras el reinicio aprobado. La comprobación de conectividad desde la SPA utiliza el contrato de sesión de Laravel. La ruta privada de actividad respondió 401 sin sesión. La consulta directa de Laravel devolvió 69 entradas de actividad persistidas y 25 en la primera página. La aceptación tenía cinco eventos, once ceremonias, tres paquetes, cinco graduandos, cinco inscripciones y dos solicitudes. Los ceros financieros corresponden a ausencia de ventas, abonos, gastos y pagos en aceptación.
- **Correo externo.** Chrome sobre 5188 obtuvo 202 en el OTP institucional sin sede y en el de graduando. MySQL registró una aceptación de transporte para cada propósito. La consulta en Resend devolvió HTTP 200 y `opened` en ambos. La confirmación directa del buzón está pendiente. El seguimiento de entrega de mensajes generales sigue condicionado a la configuración de un remitente y al destinatario autorizado.

## Contratos y decisiones

| Cambio | Comportamiento |
| --- | --- |
| Correo de aceptación | SMTPS en Sandbox con verificación de TLS, única dirección autorizada, cuatro colas dedicadas y un trabajador supervisado. Las colas heredadas quedan separadas. |
| Mi perfil | El cambio de correo exige contraseña y OTP vinculado al mismo inicio de sesión. Un intento fallido queda contado. Tras confirmar se actualiza la cuenta existente, se registra la auditoría y se cierran las sesiones. |
| Contraseña | El cambio ordinario rechaza la contraseña vigente y conserva reautenticación. La interfaz muestra errores por campo, control de visibilidad y confirmación accesible. |
| Solicitud institucional | Sede opcional. Se conserva el ámbito explícito por sede del modelo y se identifica el ámbito institucional sin sede declarada. Búsqueda y paginación se resuelven en Laravel. |
| Actividad | Consulta paginada de registros ya persistidos. Los roles y nombres se describen como actuales. No se reconstruyen acciones históricas sin evidencia ni se muestran OTP, hashes o tokens. |
| Eventos y paquetes | Nombre y hora de cada ceremonia se pueden indicar durante el alta. La edición preserva identificadores. El retiro de catálogo comprueba referencias bajo bloqueo y es recuperable mediante reactivación. |
| Asignación y vinculación | Asignaciones por inscripción con institución, evento, ceremonia y vendedor visibles. El retiro conserva ventas. Vinculación distingue el acceso a la cuenta y las inscripciones. |
| Finanzas y datos | Filtros automáticos, fechas de Colombia, reportes desde Laravel e importes enteros. La Papelera de Laravel queda indicada como no habilitada. |
| PWA | Indicador global con salud de Laravel, sincronización autorizada acotada y consulta offline de copia vigente. |

Los refinamientos usan el esquema aplicado. Ninguna migración nueva se aplicó en aceptación. Los datos particulares de una ceremonia que aún no están formalizados se mantienen en [Preguntas operativas](../product/ME-PREGUNTAS-ERNESTO.md). La reactivación de paquetes reutiliza el estado inactivo. La revisión y el actor vigentes registran la última modificación de catálogo.

## QA y límites

La evidencia de PHP, Chrome, Excel y almacenamiento se guarda en el directorio local de auditoría fuera de Git. Se validó el formato de fecha civil, el cambio de día a medianoche de Colombia y la presentación de una hora proveniente de MySQL. Chrome 158.0.8127.88 completó 128 combinaciones en aceptación para cuatro pantallas públicas, ocho anchos y cuatro apariencias, con el control de visibilidad de contraseña por teclado y sin excepciones de JavaScript.

PHPUnit cerró con 163 pruebas y 4027 aserciones. La corrida de concurrencia independiente cerró con 5 pruebas y 85 aserciones. Chrome aislado verificó alta de cuenta, búsqueda, contraseña temporal, cambio inicial y ordinario, revocación, reingreso y avisos de cierre. El escenario financiero de Chrome verificó 350.000 COP vendidos, 250.000 COP recaudados, 100.000 COP de cartera, 60.000 COP en gastos registrados y caja de 210.000 y 190.000 COP después de los pagos efectivos. Los once XLSX del escenario se descargaron y se leyeron con parser después de corregir la descarga de datos anteriores.

La repetición integral de Chrome terminó en **PASS**. Se verificaron los seis modales, 448 combinaciones de catorce pantallas con ocho anchos y cuatro apariencias, zoom de página de 200 %, toque emulado, el historial de actividad, recuperación de un error de comunicaciones y creación automática de la copia acotada en IndexedDB. El ensayo comercial confirmó el orden de sincronización, la recuperación de borradores, los conflictos por precio y ámbito, la revocación y la reasignación sin duplicados. Se verificó la conservación de las ventas históricas y la eliminación confirmada del conflicto local.

El recorrido específico de Paquetes terminó en **PASS**. Creación, edición, cero inicial, componentes, estado, errores recuperables, búsqueda al borrar, paginación y actualización entre dos sesiones se comprobaron por navegador y API. Las 64 muestras de catálogo y editor registraron contraste mínimo 5,28 a 1. La segunda sesión se actualizó en 15,4 segundos.

El recorrido específico de Eventos terminó en **PASS**. Verificó alta con horario, selección individual de ceremonia, edición, recarga, filtros por sede, cancelación e historial, recuperación tras error, Escape y toque emulado. Las 128 muestras visuales cerraron sin fallos de contraste o desbordamiento. Se ajustó el ejecutor para esperar el control táctil tras navegar y para admitir el arranque en frío de Vite.

- `node tests/qa-admin-core.mjs --admin-final` comprobó la API y MySQL aislado.
- `node tests/qa-admin-core.mjs --admin-final --solo-concurrencia` usó una instancia desechable independiente.
- `node tests/qa-admin-core.mjs --admin-final --servir --automatizado --chrome --solo-chrome --solo-comercio --cierre-admin` ejecutó Chrome, controles de acceso, finanzas, Excel y PWA.
- `node tests/excel-y-cola.mjs` verificó protección de fórmulas y ámbito de la cola.

El ensayo aislado detectó un uso incorrecto de la ruta interna de salud desde un origen distinto. El indicador usa la ruta de sesión autorizada para la SPA. También se corrigió una referencia incorrecta al actor en el informe de Finanzas. La prueba de Excel detectó que la vista ya confirmaba un recaudo mientras el informe aún usaba el resultado previo. La descarga consulta a Laravel con los filtros vigentes y una confirmación invalida la vista del informe. Se actualizaron los recorridos de Chrome para que pulsen los nuevos diálogos de confirmación.

El clon se apagó. La revisión automática del entorno rechazó eliminar el directorio aislado de restauración. Se cifraron sus 205 archivos con el certificado EFS existente y se verificó el atributo de cifrado de cada archivo. El clon queda fuera de Git bajo la ACL privada del propietario de Windows y SYSTEM. La huella del respaldo DPAPI siguió coincidiendo.

## Dictamen

**NO-GO para el cierre definitivo de aceptación humana.** La aplicación local está disponible. Falta confirmar la recepción directamente desde el buzón, completar el registro y la activación institucional con correo real y repetir los recorridos autenticados en 5188 con una cuenta QA autorizada. La inspección en teléfonos y tabletas físicos queda como NOT TESTED.

| Hallazgo de auditoría | Implementación | Evidencia en aceptación | Estado de aceptación |
| --- | --- | --- | --- |
| Institución recibe 503 | Perfil Resend, enrutamiento y trabajador dedicado | 202, aceptación SMTP y `opened` en Resend | PASS en solicitud y transporte |
| Graduando recibe 202 sin correo | Verificación previa y trabajador dedicado | 202, aceptación SMTP y `opened` en Resend | PASS en solicitud y transporte |
| Recuperación sin correo | Enlace vigente, perfil contextual y cola supervisada | Buzón autorizado sin una cuenta recuperable | BLOCKED en envío real |
| Nombre y correo en Mi perfil | Edición y cambio de correo con reautenticación, OTP y revocación | Integridad de la cuenta principal | NOT TESTED en recorrido autenticado |
| Contraseña en Mi perfil | Errores de campo, validación inmediata y confirmación Radix | Visibilidad pública por puntero y teclado | NOT TESTED en cambio autenticado |
| Sede institucional opcional | Ámbito explícito al aprobar | Chrome solicitó OTP con sede vacía | PASS en formulario y solicitud |
| Panel y PWA | Seis indicadores y copia acotada con estado real de Laravel | Salud y CORS verificados | NOT TESTED en sesión privada |
| Eventos y ceremonias | Dos tarjetas, modal con selector, nombre y hora al crear, filtro de sede | Cinco eventos y once ceremonias verificados por lectura | NOT TESTED en escritura real |
| Búsqueda y retiro de paquetes | Limpieza automática y retiro recuperable con revisión | Tres paquetes verificados por lectura | NOT TESTED en retiro real |
| Cuentas y registro de actividad | Acciones agrupadas, búsqueda, filtros, tarjetas y unión paginada | Actividad consultable con política de Administrador en Laravel | PASS en lectura directa |
| Asignación y vinculación | Selección por contexto, confirmación, auditoría y referencias comprensibles | Sin asignaciones comerciales persistentes durante el ensayo | NOT TESTED en escritura real |
| Finanzas, informes y Excel | Períodos automáticos, fechas civiles y datos vigentes en descargas | Ceros legítimos verificados en SQL | PASS en lectura de datos base |
| Comunicaciones | Historial filtrado, reintentos institucionales y estados del transporte | Siete eventos registrados y dos OTP aceptados | PASS en trazabilidad de los OTP |
| Papelera de Laravel | Indica su disponibilidad | Funcionalidad aplazada | N/A por alcance |

## Checkpoint ME-REFINE-A

- **Preflight PASS.** Worktree existente de Gestión de Gastos, `feat/admin-maestro-final`, base publicada `a1e080a`. Se autorizó trabajar en autenticación, correo y documentación de la fase. La primera consulta de identidad falló mientras MySQL 3328 estaba detenido. Se recuperó el arranque en el datadir registrado y el lanzador habitual comprobó Web 5188, API 8008 y el esquema `masterexpress_control_test`.
- **Operación PASS en Sandbox.** El transporte efectivo exigió SMTPS con verificación de certificado. La conexión directa negoció TLS 1.3. El remitente era `onboarding@resend.dev`, había un solo destino autorizado, el lanzador registró el trabajador y las cuatro colas dedicadas estaban vacías sin fallidos. Los nueve trabajos históricos conservaron sus IDs, cola y cero intentos. Resend volvió a reportar los dos OTP como `opened` y MySQL conservó su aceptación de transporte. La confirmación directa del buzón sigue pendiente.
- **Aprovisionamiento de QA y DNS.** La única cuenta Administrador existente era la principal. Las solicitudes QA existentes 1 y 2 ya estaban aprobadas y tenían sede. Los cinco alias autorizados pasan la validación de sintaxis, conservan el signo `+` al normalizarse y estaban libres. El Sandbox los rechazó de forma esperada. El dominio exclusivo autorizado `notificaciones.masterexpress.com.co` se registró en Resend con recepción y seguimiento de enlaces desactivados. Resend devolvió estado `not_started` y cuatro registros. La consulta DNS identificó Hostinger y los cuatro nombres aún no resolvían. El titular conserva la operación de su zona DNS y el alta del Administrador QA en Chrome.
- **Implementación.** El perfil DPAPI para dominio verificado es local y optativo. El transporte separa los perfiles Sandbox y verificado, valida el origen y la instancia, limita los destinatarios por coincidencia exacta y reutiliza las colas dedicadas. El lanzador identifica el trabajador también por PID e inicio y falla si el proceso previo no puede identificarse. El proveedor de sesión elimina su suscripción de reconexión al desmontarse. Se documentó la recuperación local de la principal, que queda sin ejecutar durante esta fase.
- **QA focalizado.** PHPUnit en 3338 completó 22 pruebas de sesión y 612 aserciones, y 58 pruebas de registro y correo con 1.384 aserciones. La ejecución directa de correo transaccional, con configuración de pruebas SQLite en memoria y sin acceso a 3328, completó 7 pruebas y 62 aserciones. Chrome en 5188 confirmó una consulta inicial a 8008 y cero 401 periódicos en cinco rutas públicas durante 35 segundos. El primer intento de Chrome aislado no completó el ingreso. La repetición superó edición de nombre, visibilidad de contraseña, confirmación Radix, rechazo de la clave vigente como nueva, rechazo de clave actual incorrecta, cambio válido, revocación en una segunda sesión y reingreso. La repetición no envió correo. El control de Chrome visible de Codex se detuvo porque no pudo verificar la URL de la ventana. El ingreso manual del titular puede hacerse desde Chrome en la URL de aceptación.
- **Verificación del lanzador PASS.** El arranque habitual de Windows rechazó un cmdlet no disponible en esa sesión. Se reemplazó por SHA-256 de .NET. Dos arranques consecutivos reutilizaron el mismo trabajador registrado y conservaron los nueve trabajos históricos. El arranque final quedó en Sandbox.
- **Evidencia y espacio.** La evidencia de la fase usa `E:\Codex-QA\ME-REFINE-A`, ruta hermana de la raíz protegida `E:\CodexQA`. Se conservaron los 80 artefactos inventariados de C, 3.840.538 bytes, al excluir datadirs, configuraciones privadas, enlaces, perfiles y restauraciones protegidas. Se conservaron 14 archivos de evidencia de la fase, 502.449 bytes, más temporales separados. Espacio recuperado por eliminación de artefactos anteriores: 0 bytes. C libre inicial: 13.602.332.672 bytes. E libre inicial: 246.911.176.704 bytes. La medición al verificar este punto fue C 12.460.081.152 bytes y E 246.034.178.048 bytes.

| Operación | QA aislado | Aceptación | Correo real | Bloqueo |
| --- | --- | --- | --- | --- |
| Arranque, TLS, colas y OTP históricos | PASS de configuración | PASS Sandbox | `opened` en Resend | Confirmación de buzón pendiente |
| Institución sin sede, consulta, aprobación, rechazo y activación | PASS backend | BLOCKED | BLOCKED | DNS, verificación y cuenta QA |
| Registro de graduando y acceso | PASS backend | BLOCKED | BLOCKED | Dominio pendiente |
| Perfil, credenciales y sesiones | PASS backend focalizado y Chrome sin correo tras repetir | BLOCKED en privado | BLOCKED | Alta QA y destinatario nuevo habilitado |
| Recuperación, vencimiento y uso único | PASS backend | BLOCKED | BLOCKED | Cuenta QA y dominio verificado |
| Sesión pública | N/A | PASS Chrome en 5188 | N/A | Ninguno |

**BLOCKED para el cierre ME-REFINE-A.** La aceptación sigue disponible en Sandbox. Faltan el alta del Administrador QA, los DNS y la verificación del dominio, y la participación del titular del buzón para completar los OTP y enlaces reales. El perfil verificado permanece sin activar. Cambios locales pendientes de QA crítico antes de commit y push. PR, merge y deploy quedan fuera de alcance.

## Checkpoint ME-ADMIN-VISUAL-LOCAL

- **Preflight PASS.** La carpeta inicial correspondía a otra rama. La intervención se hizo en el worktree existente `master-express-gestion-gastos`, rama `feat/admin-maestro-final`, con base local y remota `c7e8e61e978f0803cc6aef2151437549b7944544`. Vite apuntaba a ese directorio y la configuración transformada del cliente indicaba API 8008. El lanzador en modo de comprobación validó MySQL 3328, el esquema de aceptación y la cuenta principal. Chrome cargó el módulo de Administrador por Vite y recibió la conexión HMR. En un perfil descartable, Laravel requirió sesión y Chrome no tuvo registro ni controlador de Service Worker.
- **Causa.** La rama servida estaba en un commit de configuración de correo, lanzadores y documentación. Las vistas de React conservaban la composición anterior de esa rama.
- **Implementación.** Se incorporaron encabezados, estados, avatares y acciones compartidas. Perfil, Cuentas, Actividad, Panel, Eventos, Paquetes, Solicitudes, Asignaciones, Vinculaciones, Gastos, Resumen financiero y las rutas habilitadas de Datos siguen las composiciones de [ME-REG-DESIGN-01](DESIGN.md#composición-del-administrador-en-me-admin-visual-local). Las vistas previas de los informes de Graduandos y Ventas usan los listados paginados de Laravel. Sus archivos Excel conservan los endpoints de exportación y el límite vigente. Los totales de cuentas usan consultas por estado con el total del servidor y el estado de pago de gastos consume el corte oficial.
- **Protecciones.** El diff corresponde a React y documentación. Los contratos API, las fórmulas, las migraciones, las colas, las identidades, el almacenamiento local y el datadir quedaron fuera del cambio. Los ensayos visuales con datos ficticios usan respuestas en un perfil desechable. Las operaciones de correo en aceptación quedan fuera de estos ensayos.

- **QA focalizado PASS.** Chrome en 5188 con respuestas ficticias en perfil desechable completó 126 combinaciones en 390, 768 y 1440 px con Claro, Oscuro y Sistema. Se abrieron los seis indicadores, detalles, confirmaciones, filtros y paginación. Se verificaron toque, teclado y devolución de foco en Mi perfil, búsqueda y recuperación del catálogo al borrar, cambio de ceremonia y exportación de Ventas. El XLSX se abrió y conservó el importe de prueba. Se inspeccionaron capturas representativas de jerarquía, espaciado, legibilidad y estados. Typecheck, ESLint, build, `node tests/excel-y-cola.mjs`, `git diff --check` y carga de módulos en 5188 dieron PASS. Pint no aplica por alcance y PHPUnit queda como NOT TESTED en esta intervención.
- **Aceptación PASS para revisión humana.** Se observó el Panel y Comunicaciones en la sesión autenticada de Brave bajo 5188. HMR mantuvo el trabajo visible sin reiniciar procesos. El lanzador en modo ordinario confirmó el perfil de dominio verificado y los nueve trabajos históricos. Se reutilizó el mismo trabajador y no se enviaron correos. El recorrido autenticado exhaustivo de los demás destinos y la aprobación visual del propietario quedan pendientes.
- **Evidencia y espacio.** Capturas sintéticas y resultados de navegador en `E:\Codex-QA\ME-ADMIN-VISUAL-LOCAL`. C libre inicial 12.599.988.224 bytes, al cierre de QA 12.678.418.432 bytes. E libre inicial 244.580.163.584 bytes, al cierre de QA 244.049.018.880 bytes. La política de ejecución bloqueó la limpieza de temporales, incluidos perfiles y compilación de QA. La Papelera continúa fuera del alcance funcional.
