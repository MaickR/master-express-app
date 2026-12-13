# ME-VEN-08 · Matriz de observaciones

Las fases A y B tienen GO técnico reportado. La fase C implementa la venta multipaquete y el cierre de sus pendientes se registra abajo. La fase D está condicionada al checkpoint de C. La aceptación humana sigue pendiente.

La guía de la fase A está en `qa.local/ven08a/revision.md` y la de la fase B en `qa.local/ven08b/revision.md`. Esas carpetas no entran en Git.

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

## Fase B

La instrucción de ME-VEN-08B es el requisito. La regla provisional está en [negocio](../product/ME-BUSINESS-RULES.md#asignación-por-ceremonia-provisional-de-me-ven-08b). No sustituye una decisión de Ernesto.

| ID | Requisito | Implementación | Prueba | Estado | Pendiente |
| --- | --- | --- | --- | --- | --- |
| B01 | Autorizar un vendedor sobre una ceremonia | `autorizaciones_ceremonia` y auditoría | `AsignacionCeremoniaTest` | PASS | Aceptación humana |
| B02 | Varios vendedores y 250 inscripciones sin 250 asignaciones | Una fila por vendedor y ceremonia | Mismo archivo, volumen 250 | PASS | Aceptación humana |
| B03 | Ceremonia sin inscripciones | La consulta incluye el conteo cero | API y vista Ceremonias | PASS | Aceptación humana |
| B04 | Incorporación posterior | El ámbito lee las inscripciones vigentes | API y cinco altas posteriores en QA | PASS | Aceptación humana |
| B05 | La asignación individual no amplía la ceremonia | Unión de ámbitos, sin conversión | `test_la_asignacion_individual_no_amplia_la_ceremonia` | PASS | Aceptación humana |
| B06 | Dos vendedores consultan la misma ceremonia | Autorización compartida | Primer caso del archivo | PASS | Aceptación humana |
| B07 | Rechazar ceremonia ajena | 404 o total cero | URL, filtro e identificador | PASS | Aceptación humana |
| B08 | El vendedor no administra | 403 en asignación, revisión y alta ajena | Mismo caso | PASS | Aceptación humana |
| B09 | Retiro parcial y auditoría | Conserva la individual y la venta | `test_el_retiro_conserva_la_asignacion_individual_y_la_auditoria` | PASS | Aceptación humana |
| B10 | Suspensión, rol y cancelación | 403, restitución e historial | `test_suspension_rol_y_ceremonia_cancelada_conservan_el_historico` | PASS | Aceptación humana |
| B11 | Doble envío sin duplicar | Transacción e igualdad de estado | `test_la_misma_asignacion_no_se_duplica` | PASS | Aceptación humana |
| B12 | Listados con dos páginas | Paginación de 25 | API página 2 y navegador 26–50 de 259 | PASS | Aceptación humana |
| B13 | Seleccionar no crea venta | La venta exige otra confirmación | API y pantalla con total pendiente | PASS | Aceptación humana |
| B14 | Alta de quien no está en la lista | `RegistrarAltaOperativa` | Navegador, inscripción 548 | PASS | Aceptación humana |
| B15 | No crea cuenta ni verificación institucional | `origen_operativo=provisional` | Conteo de usuarios y origen | PASS | Aceptación humana |
| B16 | Documento, homónimos y dato inválido | Unicidad de documento y nombre distinto | `test_documento_homonimos_reintento_y_falta_de_identificacion` | PASS | Aceptación humana |
| B17 | Dos vendedores a la vez | Bloqueo de ceremonia y documento único | `AltaOperativaConcurrenciaTest` | PASS | Aceptación humana |
| B18 | Coincidencia fuera del ámbito | Revisión sin datos ajenos | Respuesta sin nombre, correo ni ceremonia ajena | PASS | Aceptación humana |
| B19 | Sin identificación suficiente | `comercializable=false` y venta 409 | Mismo caso de documento | PASS | Aceptación humana |
| B20 | Reintento sin duplicar | `operaciones_altas_operativas` | Mismo `operation_id` y conflicto si cambia el contenido | PASS | Aceptación humana |
| B21 | Listado oficial posterior | No fusiona ni cambia el id | `test_la_revision_habilita_sin_cuenta_publica_y_conserva_la_referencia` | PASS | Aceptación humana |
| B22 | Copia, retiro y suspensión | Copia con conteo cero; 403 al suspender | API. Android, iOS y copia vencida en dispositivo NOT TESTED | PASS parcial | Cola del alta en 08C/D |
| B23 | Autoría e importes | Venta, abono y confirmación conservados | `test_la_venta_conserva_autor_importe_y_confirmacion` | PASS | Aceptación humana |
| B24 | Regresión de ME-VEN-08A | Identidad, sesión y consultas | 60 pruebas de identidad y recorrido visual en Sistema, Oscuro y 390 px | PASS | Lectores de pantalla físicos |
| B25 | Admin, Vendedor y datos reales | React en 5248 y MySQL 3348; Finanzas en la prueba HTTP | Recorrido de vendedor y administrador. La confirmación de Finanzas se ejecutó por API | PASS | Recorrido visual de Finanzas |

## Fases posteriores

| Fase | Estado | Pendiente |
| --- | --- | --- |
| C | GO técnico | Carrito multipaquete, pestañas Ventas y Recibos, conciliación, concurrencia y recuperación. Aceptación humana pendiente. |
| D | Pendiente | Refinamiento integral. No iniciado. |

## Cierre técnico de A07

En MySQL 8.4.9 aislado, puerto 3349, esquema `masterexpress_control_test`:

- `IdentificadorSinBuzonTest`, `IdentificadorSinBuzonSesionTest` e `IdentificadorSinBuzonConcurrenciaTest`: 10 pruebas, 190 aserciones, PASS.
- Regresión de `AdminCoreTest`, `SesionTest` y `tests/Feature`: 66 pruebas, PASS, con el flag comercial en su valor de prueba y no en el del entorno QA.
- La carrera de dos identificadores iguales dejó una sola fila. La perdedora respondió 422.

La aceptación humana de A01–A10 sigue pendiente. Este documento no la sustituye.

## Cierre técnico de B

MySQL 8.4 aislado, puerto 3349, esquema `masterexpress_control_test`, migración aditiva `000021`:

- `AsignacionCeremoniaTest`: 13 pruebas, 272 aserciones, PASS.
- `AltaOperativaConcurrenciaTest`: 1 prueba, 13 aserciones, PASS. Dos procesos dejaron una sola persona y una sola inscripción.
- Regresión de consultas, panel y operación comercial, más `SesionTest`, `AdminCoreTest` e identificador sin buzón: PASS en el mismo esquema.
- La revisión visual usó `http://127.0.0.1:5248` contra MySQL 3348. No se creó venta al seleccionar ni al registrar. Android, iOS y lector de pantalla físico quedan NOT TESTED.

## Fase C

La venta puede incluir de 1 a 20 paquetes distintos. `ventas.precio_cop` sigue siendo el total histórico. `lineas_venta` guarda cada paquete con su precio, revisión y componentes del momento. La migración `000022` copia las ventas anteriores como una línea y no reescribe sus columnas. El retroceso de esa migración borra las líneas: una venta de varios paquetes conservaría el total y solo el primer paquete en el encabezado. No ejecutarlo sobre datos nuevos.

El abono sigue siendo otra operación, con su propio `operation_id`, asociada a la venta y no a una línea. Registrarlo no confirma el recaudo. El saldo resta lo confirmado. El máximo de un abono nuevo resta todo lo registrado. Las consultas de dinero agrupan abonos por venta antes de mostrar líneas, para no multiplicar importes.

El alta operativa sin conexión no entra en la cola. Sigue pendiente para ME-VEN-08D. Un borrador local tampoco crea la venta ni el recibo oficial.

| ID | Resultado observado | Evidencia | Dictamen |
| --- | --- | --- | --- |
| C01 | Una línea conserva precio, componentes e identificador al reintentar el mismo UUID | `VentaMultipaqueteTest` y `OperacionComercialTest` | PASS API |
| C02 | Dos paquetes de 350.000 y 150.000 quedan en una venta de 500.000 | Mismo archivo, MySQL 3349 | PASS API |
| C03 | El carrito agrega y retira líneas y conserva las demás | Chrome, caso `carrito` y captura 01 | PASS UI |
| C04 | La interfaz deshabilita el paquete agregado y el servidor rechaza líneas repetidas | Chrome, `carrito`, y MySQL, `VentaMultipaqueteTest` | PASS UI/API |
| C05 | La búsqueda sin filtro de ceremonia selecciona al graduando dentro de Nueva venta | Chrome, `carrito`, tras omitir el valor vacío que provocaba 422 | PASS UI |
| C06 | El alta provisional vuelve a la venta con las líneas existentes si la inscripción es comercializable | Chrome, `alta-movil` y capturas 02–03 | PASS UI/API en 390 px emulados |
| C07 | Una inscripción no comercializable responde 409 y no crea la venta | `test_varias_lineas_conservan_el_total_y_los_historicos` | PASS API |
| C08 | Consultar componentes y agregar desde Catálogo conserva la selección del carrito | Chrome, `carrito`, y alta solo después de la confirmación | PASS UI |
| C09 | Paquete inactivo o revisión distinta responde 409 sin fila nueva | Misma prueba | PASS API |
| C10 | `precio_cop` o `vendedor_id` enviados por el cliente responden 422 | Misma prueba | PASS API |
| C11 | Una línea inválida no deja venta ni operación | Misma prueba, conteo anterior igual | PASS API |
| C12 | La venta puede quedar sin abono | Chrome, `carrito`, y consulta de la venta de 500.000 antes de registrar abonos | PASS UI/API |
| C13 | Abono parcial de 80.000 queda por verificar | Chrome, `alta-movil`, y `VentaMultipaqueteTest` | PASS UI/API |
| C14 | El pago registrado no aparece como recaudo hasta la confirmación | Chrome, `pago-completo`, y conciliación de 200.000 registrados y 120.000 confirmados | PASS UI/API |
| C15 | El reintento del mismo abono devuelve el identificador original | Misma prueba | PASS API |
| C16 | La misma intención recupera el resultado. Dos procesos con el mismo UUID devolvieron la misma venta de dos líneas | `operaciones-http.json`, procesos 8058 y 8059, y Chrome, `doble-activacion` en dos pestañas | PASS UI/API/concurrencia |
| C17 | La referencia repetida da 409. Dos abonos que juntos exceden el máximo dejan uno aceptado y otro 422 | `operaciones-http.json` y Chrome, `abono-fallido` | PASS UI/API/concurrencia |
| C18 | Se pierde la respuesta 201 de la venta persistida y se recupera el resultado con el mismo UUID | Chrome, `respuesta-perdida`, y `VentaMultipaqueteTest` | PASS UI/API |
| C19 | El abono inicial espera a la venta, se conserva al perder la respuesta y el reintento de un abono persistido conserva el identificador | Chrome, `respuesta-perdida` y `abono-fallido`, MySQL y Node | PASS UI/API |
| C20 | Dos sesiones envían el mismo UUID con otras líneas. Una solicitud queda aceptada y la otra recibe 409 | `operaciones-http.json` y `VentaMultipaqueteTest` | PASS API/concurrencia |
| C21 | Una fila histórica sin línea se lee con sus datos y la copia a `lineas_venta` no cambia el total | Misma prueba y migración en 3349 y 3348 | PASS |
| C22 | Cambiar el precio del catálogo no cambia la línea | Misma prueba | PASS API |
| C23 | 500.000, 200.000, 120.000, 80.000, 380.000 y 300.000 coinciden en la ficha | Chrome, captura 04, `VentaMultipaqueteTest` y `conciliacion-mysql.json` | PASS UI/API/MySQL |
| C24 | La suma de la venta no usa el cruce de líneas. Ese cruce sí infla el total y la prueba lo distingue | Misma prueba | PASS API |
| C25 | 26 ventas de una línea ocupan dos páginas | Chrome, `recibos`, y `test_la_venta_de_una_linea_y_los_listados_siguen_paginados` | PASS UI/API |
| C26 | Recibos ocupa una pestaña independiente, con paginación, búsqueda, filtro y enlace a la venta | Chrome, `recibos`, captura 06 y la misma prueba MySQL | PASS UI/API |
| C27 | Finanzas confirma el recibo, baja el saldo y detecta otra confirmación concurrente | Chrome, captura 05, comprobación de la venta y `operaciones-http.json` con 200 / 409 | PASS UI/API/concurrencia |
| C28 | Otro vendedor recibe 404 al consultar o abonar | Prueba multipaquete | PASS API |
| C29 | El borrador de dos líneas sobrevive al corte, espera la confirmación explícita y se registra con su UUID | Chrome, `offline` y captura 07, con cuatro recursos públicos en Cache Storage | PASS UI/PWA emulada |
| C30 | Un borrador histórico con `paquete_id` conserva su contenido y UUID al registrar la venta | Chrome, `historico`, con fila de formato histórico en IndexedDB | PASS UI/API |
| C31 | Una revisión distinta exige confirmar el precio vigente. Un paquete inactivo puede retirarse. Un cambio de ámbito o cancelación bloquea el registro | Chrome, `revision-precio`, `paquete-inactivo`, `ambito-cuenta` y `ceremonia-cancelada` | PASS UI/API |
| C32 | El depósito se aísla por instalación, cuenta y rol. La copia pierde el ámbito revocado | Chrome, `ambito-cuenta`. Inicio inmediato, cierre, cambio de cuenta y recuperación del borrador por el titular | PASS después de corregir el ingreso que se ignoraba mientras concluía el cierre |
| C33 | Asignación por ceremonia y alta provisional no cambiaron de contrato | `AsignacionCeremoniaTest` en la regresión de 3349 | PASS |
| C34 | Identidad, catálogo compartido y ficha de venta en temas y tamaños representativos | `IdentificadorSinBuzonTest`, `PaquetesTest` y Chrome, `visual-compartido`, 320/390/768/1440 y capturas 03–05 y 08–09 | PASS backend y muestra visual. Aceptación visual humana pendiente |
| C35 | Recorrido de escritorio y móvil emulado | Chrome, `carrito`, `alta-movil`, `pago-completo` y `recibos` | PASS UI escritorio y móvil emulado. Android/iOS físicos NOT TESTED |

`VentaMultipaqueteTest`: 2 pruebas, 146 aserciones, PASS en MySQL 3349, esquema `masterexpress_control_test`, datadir `qa.local/ven08a/mysql-pruebas`. La regresión comercial, de paquetes y de identidad pasó en ese esquema. Dos pruebas fallaron primero porque el entorno tenía los flags de QA encendidos; al quitarlos pasaron. No es un defecto del carrito.

### Evidencia del cierre C

- Preflight PASS. Rama `feat/vendedor-base`, HEAD y remoto en `29f6547`. Árbol limpio al inicio. Se usaron puertos y datadirs nuevos bajo `qa.local/ven08-integral`, fuera de Git. Laravel y Chrome se conectaron a MySQL 8.4.9 aislado en 3358. PHPUnit usó el mismo esquema en la instancia 3359. Ambos ejecutaron migraciones aditivas sobre datadirs nuevos.
- Reglas aplicadas. C01–C28 siguen los contratos de [varios paquetes, dinero e idempotencia](../product/ME-BUSINESS-RULES.md#varios-paquetes-en-una-venta). C29–C32 siguen [PWA](../product/ME-PWA.md#borradores-cola-y-sincronización) y C33–C35, [QA](ME-QA-PROTOCOL.md) y [diseño](DESIGN.md#me-reg-design-01).
- Hallazgos corregidos. La búsqueda omitió el filtro de ceremonia vacío. Las líneas indisponibles recibieron una acción de retiro. La venta y su abono inicial quedaron reservados en la misma transacción local antes del primer POST. El abono depende del resultado oficial, preserva su UUID y vuelve a borrador editable si se rechaza la venta. El ingreso espera el cierre y la limpieza de la cuenta anterior. El inventario de rutas incluyó Recibos y prueba que exige sesión.
- Pruebas nuevas. PHPUnit Feature 18 pruebas y 144 aserciones, PASS tras corregir el inventario. PHPUnit MySQL sin las clases de concurrencia 188 pruebas y 5.354 aserciones, PASS. La corrida de todas las clases de concurrencia en 3359 tuvo tres fallos por aserciones de puerto fijo 3338 y una prueba omitida. Alta operativa e identificador sin buzón pasaron en una corrida acotada de dos pruebas y 24 aserciones. Las carreras comerciales de esta etapa pasaron por HTTP en dos procesos independientes.
- Node 13/13, TypeScript, build y Pint PASS. ESLint de la aplicación PASS con `--ignore-pattern 'qa.local/**'`. La ejecución sin esa exclusión falla por tres directivas de herramientas externas en la caché histórica de Vite de QA. Se preservó esa carpeta.
- Evidencia local. `navegador-*.json` separa corridas, `operaciones-http.json` registra las cinco carreras y las capturas 01–09 muestran el recorrido. La evidencia inicial conserva fallos de producto y del ejecutor.
- Checkpoint C → D. GO técnico de C. Las pruebas críticas de interfaz, cartera, concurrencia, revocación y borradores fueron favorables tras las correcciones. El procesamiento en Finanzas requiere su rol y sigue siendo una operación independiente.

Android, iOS y lector de pantalla físico quedan NOT TESTED. La aceptación humana de A, B y C sigue pendiente.
