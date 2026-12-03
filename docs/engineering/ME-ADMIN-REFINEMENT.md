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


## Checkpoint ME-ADMIN-ACCEPTANCE-FINAL

- **Preflight PASS.** Rama `feat/admin-maestro-final`, worktree `master-express-gestion-gastos` limpio en la base `bae71cfebfaae5e70a597a397fef7fb981acc181`. Aceptación efectiva Web 5188, API 8008 y MySQL 3328. El ensayo aislado usa una instancia propia y perfiles de navegador desechables.
- **P0 correo.** Chrome completó los pasos públicos de información institucional y representante y reprodujo HTTP 503 en el POST del código para el buzón principal exacto. API y trabajador coincidían con el perfil DPAPI verificado y sin caché de configuración. La lista contenía cinco alias. La comparación exacta excluía el buzón sin alias, por lo que el guardián rechazaba la operación antes de emitir un desafío nuevo. SMTPS, el dominio, el remitente, Reply-To y las colas estaban configurados.
- **Corrección operativa.** Se añadió exclusivamente el buzón principal al perfil DPAPI de aceptación. Se guardó un respaldo cifrado y el lanzador reinició Web, API y trabajador con MySQL activo. Se verificaron seis destinos exactos, cinco alias conservados, Reply-To fuera de la lista, cuatro colas dedicadas y nueve trabajos históricos. QA usa array o sumidero de bucle local. Producción usa la política de cada operación y el control del transporte.
- **Correo real PASS para la emisión institucional inicial.** Chrome repitió el mismo formulario sin interceptar el POST ni sustituir la dirección. Laravel respondió 202 y persistió el nuevo desafío y el estado encolado. El trabajador registró aceptado y dejó vacía la cola dedicada. El listado de metadatos de Resend devolvió delivered para el envío correlacionado. El titular confirmó recepción. Se abrió el formulario público en el navegador integrado para repetir el recorrido manual dentro de su propia sesión.
- **Mi perfil.** Seguridad muestra dos campos y pide la contraseña vigente dentro del diálogo de reautenticación. La UI permite cancelar, devuelve el foco y refleja el rechazo de Laravel de la contraseña vigente reutilizada. Conserva el mínimo, las sesiones revocadas, la invalidación del restablecimiento y el nuevo ingreso.
- **ME-REG-QA-01.** Evidencia visual, simulación de respuestas, pruebas backend, integración real, comprobación externa y aceptación del propietario se registran por separado. La operación del titular determina el estado de la aceptación manual.

### Decisiones de alcance pendientes

- **Paquetes.** Desactivar y retirar modifican el mismo estado `activo`. Retirar verifica referencias, preserva ventas y permite reactivar. Una separación comercial necesita decidir qué se retira, quién puede recuperarlo y si se requiere un estado persistente adicional. No se plantea borrado físico del catálogo referenciado.
- **Papelera básica.** El alcance requiere listado autorizado de bajas lógicas, búsqueda, filtros, paginación de Laravel, restauración validada y auditoría. El componente Base44 es un antecedente y la ruta Laravel actual solo informa que la restauración no está habilitada. Faltan el modelo de baja lógica, el mapeo de marcadores históricos, el criterio de restauración y la autorización de esquema. La descarga de históricos, retención avanzada y cualquier purga quedan fuera de la implementación básica. Una restauración debe revalidar disponibilidad y unicidad, preservar referencias y respetar las incompatibilidades financieras.
- **Ceremonias.** Mantener las preguntas de negocio sobre límite diario, lugar, responsable, previsiones y observaciones por ceremonia.

### Evidencia manual y de servidor

- **PASS circuito público sin sede hasta la solicitud pendiente.** Tras abrir la página inicial en el navegador integrado, la persona titular recorrió los pasos manuales. Laravel registró la verificación completada, el desafío consumido y la solicitud sin sede en estado pendiente. Resend reportó dos emisiones institucionales entregadas durante la ventana observada. Se preservó un fallo intermedio de envío. El trabajo registra una razón genérica por seguridad y la causa específica no está demostrada. La solicitud posterior fue exitosa.
- **PASS PHPUnit aislado.** 166 pruebas y 4.157 aserciones en MySQL 3348. Cubren registro institucional con y sin sede, decisiones y activación, registro del graduando, correo, recuperación, autorización, contratos operativos y cálculos. La aceptación 3328 conserva datos y separa sus pruebas manuales.
- **Pendiente de aceptación.** La solicitud manual permanece pendiente de decisión. Falta el recorrido externo con sede, aprobación, rechazo independiente, activación e ingreso, graduando, recuperación y cambios de correo. Se solicitó una sola creación de Administrador QA con un alias autorizado desde la interfaz.


### Matriz individual de aceptación

La evidencia visual previa de pantallas conservadas corresponde al checkpoint Visual Local con respuestas ficticias. ME-REFINE-B refiere integración histórica de rutas que conservan sus contratos. La aceptación de credenciales en 3328 depende de una cuenta QA. N/A indica un nivel que no interviene en el requisito.

| Requisito | Implementación | QA visual | QA backend | Integración real | Aceptación | Evidencia | Resultado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| POST institucional al buzón principal | Lista privada exacta; 503 antes y 202 después | PASS | PASS | PASS | PASS | Chrome 5188, correo-antes/despues | PASS |
| Destinos restringidos | Cinco alias más el titular; Reply-To excluido | N/A | PASS | PASS | PASS | API y trabajador efectivos | PASS |
| SMTPS y dominio | TLS con verificación; perfil verificado sin caché | N/A | PASS | PASS | PASS | Auditoría del perfil y TLS 1.3 | PASS |
| Desafío persistido | Bifásico y ligado a la sesión | N/A | PASS | PASS | PASS | MySQL, estados sin secretos | PASS |
| Trabajo institucional encolado | Cola dedicada y evidencia de emisión | N/A | PASS | PASS | PASS | MySQL; nueve trabajos heredados | PASS |
| Procesamiento institucional | Trabajador registrado procesó las dos emisiones entregadas | N/A | PASS | PASS | PASS | Historial MySQL y Resend | PASS |
| Fallo de una emisión intermedia | Excepción genérica protegida; posterior solicitud exitosa | N/A | PASS | FAIL | PASS | Trabajo fallido de 15:38:40 y posterior desafío consumido | FAIL |
| Entrega institucional en proveedor | Dos coincidencias exactas con delivered | N/A | N/A | PASS | N/A | GET de metadatos Resend | PASS |
| Recepción por titular | Titular confirmó el mensaje | N/A | N/A | PASS | PASS | Intervención humana | PASS |
| Verificación institucional | Código de la sesión manual validado | PASS | PASS | PASS | PASS | Desafío consumido e historial completada | PASS |
| Solicitud sin sede | Formulario manual y fila pendiente con sede vacía | PASS | PASS | PASS | PASS | Aceptación 3328 | PASS |
| Solicitud con sede | Campos y validación existentes | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroInstitucionTest | BLOCKED |
| Lectura administrativa y otra sesión | Listado Laravel con actualización periódica | PASS (visual previo) | PASS | PASS (navegación y geometría) | BLOCKED | Solicitud persistida; sesión QA pendiente | BLOCKED |
| Aprobar solicitud | Decisión y cola institucional | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroInstitucionTest | BLOCKED |
| Rechazar solicitud diferente | Motivo obligatorio y sin concesión de acceso | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroInstitucionTest | BLOCKED |
| Activar cuenta institucional | Token de activación y verificación | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroInstitucionTest | BLOCKED |
| Ingresar como institución | Sesión Laravel según rol | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest, RegistroInstitucionTest | BLOCKED |
| Registrar graduando | Alta y validación existentes | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroGraduandoTest | BLOCKED |
| Verificar graduando | Desafío y código en su propia sesión | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroGraduandoTest | BLOCKED |
| Ingresar como graduando | Panel con rol verificado | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Recuperar desde perfil | Se conserva diálogo contextual | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | Mi perfil, SesionTest | BLOCKED |
| Recuperar desde login | Respuesta neutra y límite por solicitud | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Vencimiento del enlace | Rechazo controlado por Laravel | N/A | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Uso único del enlace | Token consumido tras restablecer | N/A | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Límite de intentos de recuperación | Rate limiter de Laravel | N/A | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Reingreso tras recuperación | Nueva credencial y revocación | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Recuperación aislada de la principal | Procedimiento Windows custodiado, preserva identidad | N/A | PASS | N/A | N/A | AdminCoreTest | PASS |
| Cambio de correo personal | Reautentica y verifica buzones según cuenta | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | RegistroInstitucionTest | BLOCKED |
| Cambio de correo administrativo | Vigencia, titular y confirmación de ambos buzones | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | BLOCKED |
| Identidad visual del perfil | Avatar, nombre, correo, rol y dos pestañas | PASS | N/A | PASS | NOT TESTED | Captura y matriz de perfil | PASS |
| Edición de nombre | Mutación de perfil conservada | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | AdminCoreTest | PASS |
| Acción de correo y rol | Vista personal conserva edición de correo y rol legible | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | Diseño y render previo | PASS (visual previo) |
| Dos campos y visibilidad | Nueva y confirmación en vista principal | PASS | N/A | PASS | NOT TESTED | Chrome de perfil | PASS |
| Contraseña actual contextual | Modal separado y foco de credencial | PASS | PASS | PASS | BLOCKED | Chrome de perfil y AdminCoreTest | PASS |
| Mínimo y confirmación inmediata | Validaciones con mensajes específicos | PASS | PASS | PASS | BLOCKED | Chrome de perfil | PASS |
| Identidad incorrecta | La credencial vigente incorrecta se rechaza | PASS | PASS | PASS | BLOCKED | Chrome y Laravel aislados | PASS |
| Contraseña vigente repetida | Laravel la compara y la interfaz enfoca el campo | PASS | PASS | PASS | BLOCKED | Chrome y Laravel aislados | PASS |
| Revocación y nuevo ingreso | Se revocan sesiones y se invalida el restablecimiento | PASS | PASS | PASS | BLOCKED | AdminCoreTest y Chrome | PASS |
| Seis indicadores | Datos y diálogo de cada indicador | PASS (visual previo) | PASS | PASS | NOT TESTED | Chrome Integrado y Panel previo | PASS |
| Corte y fechas humanas | Conciliación y fecha de Colombia | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | OperacionComercialTest y UI previa | PASS |
| Destinos filtrados | Pendientes muestran icono, cantidad y filtro | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | ME-REFINE-B y controlador | PASS (integración previa) |
| Wi-Fi junto a selector | Popover accesible en cabecera | PASS (visual previo) | N/A | PASS | NOT TESTED | Chrome y Pantalla previa | PASS |
| Copia offline autorizada | Consulta limitada en IndexedDB | PASS (visual previo) | PASS | PASS | NOT TESTED | Chrome y ME-PWA | PASS |
| Eventos dos columnas | Cuadrícula adaptable y tarjeta estructurada | PASS (visual previo) | N/A | PASS (navegación y geometría) | NOT TESTED | Captura previa y dimensiones actuales | PASS (visual previo) |
| Evento de una ceremonia | Alta y consulta de una ceremonia real de QA | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | EventosTest y ME-REFINE-B | PASS |
| Evento de dos ceremonias | Conversión y orden de dos horarios | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | EventosTest y ME-REFINE-B | PASS |
| Evento de seis ceremonias | Límite vigente, respuesta y persistencia | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | EventosTest y ME-REFINE-B | PASS |
| Selector de ceremonia | Panel a la derecha; opción única visible por vez | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | Detalle previo y contrato | PASS (integración previa) |
| Edición individual de nombre y hora | Persiste en entidad Ceremonia | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | EventosTest y ME-REFINE-B | PASS |
| Programas y graduandos derivados | Consultas autorizadas por inscripción | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | Laravel y contrato de inscripción | PASS |
| Búsqueda de eventos | Debounce y restablecimiento de página | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | ME-REFINE-B y EventosTest | PASS (integración previa) |
| Filtros e historial de eventos | Ámbito y estado en Laravel | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | EventosTest | PASS |
| Paginación de eventos | Orden estable por fecha e ID | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | EventosTest | PASS |
| Tarjetas de paquetes | Precio, componentes, estado, iconos y ayudas | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | Captura previa y ME-REFINE-B | PASS (integración previa) |
| Búsqueda de paquetes y limpieza | Carga automática al digitar y al borrar | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | ME-REFINE-B y PaquetesTest | PASS (integración previa) |
| Filtros y paginación de paquetes | Estado y página de Laravel | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | PaquetesTest y evidencia previa | PASS |
| Precio sin COP redundante | Formato de interfaz y moneda conservada en contrato | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | Captura previa | PASS (visual previo) |
| Cero inicial reemplazable | CampoImporte y valor entero | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | ME-REFINE-B | PASS (integración previa) |
| Importe negativo rechazado | Reglas React y Laravel | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | PaquetesTest | PASS |
| Retiro y reactivación | Estado activo conservando identidad e historial | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | OperacionComercialTest y ME-REFINE-B | PASS |
| Eliminación diferenciada | Regla y estado comercial por decidir | N/A | BLOCKED | BLOCKED | BLOCKED | Decisión de esquema documentada | BLOCKED |
| Tarjetas de cuentas | Identidad, estado, rol, acceso, alta y tres acciones | PASS (visual previo) | PASS | PASS | NOT TESTED | Captura, foco y contraste | PASS (visual previo) |
| Alta de cuenta QA | API y entrega única de contraseña temporal | PASS (visual previo) | PASS | PASS | BLOCKED | Alta sintética, filtro y exclusión de duplicado en Chrome; AdminCoreTest | BLOCKED |
| Editar cuenta | Nombre y solicitud de correo en diálogo | PASS (visual previo) | PASS | PASS (integración previa) | BLOCKED | AdminCoreTest y ME-REFINE-B | PASS |
| Cambiar rol | Validación y revocación | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | PASS |
| Suspender cuenta | Revoca el acceso | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | PASS |
| Reactivar cuenta | Restablece acceso según permisos | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | PASS |
| Revocar sesiones desde cobertura administrativa | Usa la versión de sesión de Laravel | PASS (visual previo) | PASS | NOT TESTED | BLOCKED | SesionTest | PASS |
| Proteger principal | Operaciones ajenas restringidas | N/A | PASS | PASS | PASS | Comprobación de identidad y pruebas aisladas | PASS |
| Actividad con actor y roles | Rol histórico disponible y actual etiquetado | PASS (visual previo) | PASS | PASS (navegación y geometría) | NOT TESTED | Auditoría Laravel y render de actividad | PASS (visual previo) |
| Actividad, entidad y resultado | Acciones comprensibles, fecha humana, resultado | PASS (visual previo) | PASS | PASS (navegación y geometría) | NOT TESTED | Actores y eventos registrados | PASS |
| Detalle de actividad | Abre modal y devuelve foco | PASS (visual previo) | PASS | PASS | NOT TESTED | Chrome y Laravel | PASS |
| Búsqueda, filtros y página de actividad | Consulta autoritativa | PASS (visual previo) | PASS | PASS | NOT TESTED | Chrome y Laravel | PASS |
| Contexto de asignación | Institución, evento, ceremonia, inscripción y vendedor | PASS (visual previo) | PASS | PASS | NOT TESTED | Inscripción ficticia en Chrome real | PASS |
| Asignar vendedor existente | Operación de Administrador auditada | PASS (visual previo) | PASS | PASS | NOT TESTED | Contrato Laravel y Chrome | PASS |
| Retirar asignación | Conserva ventas históricas | PASS (visual previo) | PASS | PASS | NOT TESTED | OperacionComercialTest | PASS |
| Reasignar y revocar permiso | Revalida visibilidad por asignación | PASS (visual previo) | PASS | PASS | NOT TESTED | OperacionComercialTest y Chrome | PASS |
| Diferenciar identidades y relaciones | Vínculo de cuenta, inscripción y asignación separados | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | Contrato y ficha | PASS |
| Coincidencias en vinculación | Sin inferencia automática por nombre | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | VinculacionGraduandosTest | PASS |
| Confirmaciones y duplicados de vínculo | Confirmación y restricciones Laravel | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | VinculacionGraduandosTest | PASS |
| Corrección autorizada de vínculo | Conserva identidad, inscripciones e historial | PASS (visual previo) | PASS | PASS (integración previa) | NOT TESTED | VinculacionGraduandosTest | PASS |
| Gastos: importes, estado y contexto | Tarjetas y cifras exactas | PASS (visual previo) | PASS | PASS (navegación y geometría) | NOT TESTED | GastosTest y UI previa | PASS |
| Gastos: filtros y paginación | Resultados autoritativos de Laravel | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | GastosTest | PASS |
| Gastos: alta | Registro autoritativo y auditado | PASS (visual previo) | PASS | PASS | NOT TESTED | GastosTest y alta HTTP 201 aislada | PASS |
| Gastos: edición | Valida versión y permisos | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | GastosTest | PASS |
| Gastos: anulación | Conserva el rastro y protege pagos | PASS (visual previo) | PASS | NOT TESTED | NOT TESTED | GastosTest y OperacionComercialTest | PASS |
| Resumen de caja destacado | Reutiliza agregados de Laravel | PASS (visual previo) | PASS | PASS | NOT TESTED | Captura previa y corte | PASS |
| Ventas, recaudos y cartera | 350000, 250000 y 100000 | PASS (visual previo) | PASS | PASS | NOT TESTED | HTTP, UI y comprobación SQL | PASS |
| Gastos registrados | 60000 | PASS (visual previo) | PASS | PASS | NOT TESTED | HTTP y comprobación SQL | PASS |
| Primer pago y caja | 40000 pagados, caja 210000 | PASS (visual previo) | PASS | PASS | NOT TESTED | HTTP, UI y comprobación SQL | PASS |
| Segundo pago y caja | 60000 pagados, caja 190000 | PASS (visual previo) | PASS | PASS | NOT TESTED | HTTP, UI y comprobación SQL | PASS |
| Informes de graduandos | Filtros por autorización y paginación | PASS (visual previo) | PASS | PASS (navegación y geometría) | NOT TESTED | Laravel y vistas administrativas | PASS |
| Reportes y filtros automáticos | Vistas, totales y resultados paginados | PASS (visual previo) | PASS | PASS (navegación y geometría) | NOT TESTED | Reportes de Laravel | PASS |
| Once exportaciones | Excel analizado con parser y totales exactos | PASS (visual previo) | PASS | PASS | NOT TESTED | Archivos sintéticos 3338 | PASS |
| Comunicaciones: aviso y detalle | El estado distingue aceptación SMTP de entrega | PASS (visual previo) | PASS | PASS | NOT TESTED | Trabajador y metadatos Resend | PASS |
| Comunicaciones: filtro y paginación | Consulta Laravel del historial | PASS (visual previo) | PASS | PASS | NOT TESTED | RegistroInstitucionTest y Chrome | PASS |
| Papelera básica: listado, búsqueda y filtros | Ruta informativa; contrato pendiente | N/A | BLOCKED | BLOCKED | BLOCKED | Decisión de baja lógica | BLOCKED |
| Papelera básica: paginación | Endpoint Laravel pendiente | N/A | BLOCKED | BLOCKED | BLOCKED | Contrato de lista pendiente | BLOCKED |
| Papelera básica: restauración | Validación de alcance, referencias y elegibilidad pendiente | N/A | BLOCKED | BLOCKED | BLOCKED | Decisión de esquema | BLOCKED |
| Papelera básica: permisos y auditoría | Policy y evento de restauración pendientes | N/A | BLOCKED | BLOCKED | BLOCKED | Decisión de restauración | BLOCKED |
| Papelera: funciones avanzadas | Retención, purga y restauración masiva aplazadas | N/A | N/A | N/A | N/A | Fuera del alcance básico | N/A |

### Integración y controles de esta versión

- **PASS Perfil contra Laravel y MySQL 3338.** Dos campos visibles en la pestaña. Una credencial incorrecta y la reutilización de la vigente produjeron 422. El caso válido produjo 204, la consulta siguiente de sesión produjo 401 y el reingreso con la nueva contraseña funcionó. Se verificaron foco, cancelación y nueve combinaciones de ancho y tema. La inspección encontró texto de poco contraste en los botones secundarios de Perfil y se corrigió usando la variante outline del componente existente.
- **PASS Integración operativa en 3338.** Chrome comprobó seis modales, IndexedDB acotado, conectividad, asignación, retirada, revocación y reasignación, histórico de ventas y detalle de auditoría. Verificó además 448 combinaciones de presencia y geometría. La evidencia estética sigue siendo independiente.
- **PASS Conciliación y once Excel.** API, UI y SQL coincidieron en 350.000 vendidos, 250.000 recaudados, 100.000 de cartera y 60.000 de gastos registrados. Con 40.000 pagados, la caja fue 210.000. Con 60.000 pagados, fue 190.000. Se abrieron y validaron diez archivos de Administrador y uno de Finanzas.
- **FAIL preservado en la suite general de navegador.** Una ejecución perdió los servicios al preparar el perfil y otra detectó falta de la identidad sintética que usa el ensayo. Se corrigió la preparación. Un recorrido posterior completó el alta y la prueba de duplicado y falló al cerrar mediante toque el aviso de sesión. Se configuró la emulación táctil explícita. El recorrido separado de reautenticación pasó. La repetición completa de dicho aviso sigue pendiente.
- **PASS controles estáticos.** Typecheck, ESLint, build, Pint focalizado, pruebas de Excel y cola e índice de Git sin errores. Los avisos heredados del build se conservan.
- **BLOCKED limpieza.** La protección de ejecución impidió eliminar un datadir sintético identificado; se preservaron los temporales fuera de Git. Los artefactos representativos están en `E:\Codex-QA\ME-ADMIN-ACCEPTANCE-FINAL`.

- **PASS concurrencia aislada.** Cinco pruebas y 85 aserciones en MySQL 3338. Las pruebas de 3348 y 3338 usaron datadirs propios. La comprobación visual posterior de la variante secundaria reutilizó el componente real y los tokens de 5188 y midió 17,01 en Claro y 16,26 en Oscuro.
- **Espacio libre.** C pasó de 15.077.228.544 a 15.599.710.208 bytes. E pasó de 252.795.269.120 a 251.062.587.392 bytes. El núcleo de evidencia del recorrido comercial conserva 18 archivos y 447.740 bytes. La limpieza del datadir sintético de un intento fue rechazada por la política de ejecución.
- **Dictamen NO-GO del cierre del Administrador.** El 503 del buzón principal quedó corregido y la solicitud manual sin sede está pendiente en 5188. Quedan la aceptación autenticada con Administrador QA, los circuitos externos pendientes y las decisiones de Papelera y retiro diferenciado.
