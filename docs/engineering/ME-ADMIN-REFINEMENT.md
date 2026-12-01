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
