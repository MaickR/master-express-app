# ME-VEN-08 · Matriz de observaciones

Las fases A y B tienen GO técnico reportado. C cerró en `faf151efe39ead18cfac9dcc33ce35cd8509545b` y D en `7c46e2e8d97d1fad59b31663b5d79c5961ac08fb`. [ME-CLOSE-VEN](ME-CLOSE-VEN.md) contrasta las 91 observaciones con la evidencia vigente. Los límites históricos de B22 y B25 se complementan con C27 y D13–D20 para confirmación en interfaz, revocación y copia vencida en Chrome. Android/iOS, lector físico y aceptación humana conservan sus dictámenes independientes.

La guía de la fase A está en `qa.local/ven08a/revision.md` y la de la fase B en `qa.local/ven08b/revision.md`. Esas carpetas no entran en Git.

## Reglas que cubre la fase A

| Regla | Fuente |
| --- | --- |
| ME-REG-UX-01 | [STANDARDS](../engineering/STANDARDS.md#dónde-vive-cada-regla) |
| ME-REG-PERSONA-01 | [STANDARDS](../engineering/STANDARDS.md#dónde-vive-cada-regla) y [IDENTIDAD](../engineering/IDENTIDAD.md#identidad-operativa-en-me-ven-08a) |
| ME-REG-REUSE-01 | [STANDARDS](../engineering/STANDARDS.md#dónde-vive-cada-regla) |
| ME-REG-DESIGN-01 | [DESIGN](../engineering/DESIGN.md#me-reg-design-01) |
| ME-REG-QA-HANDOFF-01 | [ME-QA-PROTOCOL](../engineering/ME-QA-PROTOCOL.md) |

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
| T04 | Primer ingreso al panel del rol | A | PASS reutilizado. Se conserva el destino del rol. | `SesionTest` |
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
| D | GO técnico | Panel, cartera, navegación, operaciones pendientes y preparación de altas sin conexión. Aceptación humana pendiente. |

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

ME-VEN-08C dejó el alta operativa sin conexión para D. Los borradores comerciales requieren el servidor para registrar la venta y el recibo oficial.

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
- Reglas aplicadas. C01–C28 siguen los contratos de [varios paquetes, dinero e idempotencia](../product/ME-BUSINESS-RULES.md#varios-paquetes-en-una-venta). C29–C32 siguen [PWA](../product/ME-PWA.md#borradores-cola-y-sincronización) y C33–C35, [QA](../engineering/ME-QA-PROTOCOL.md) y [diseño](../engineering/DESIGN.md#me-reg-design-01).
- Hallazgos corregidos. La búsqueda omitió el filtro de ceremonia vacío. Las líneas indisponibles recibieron una acción de retiro. La venta y su abono inicial quedaron reservados en la misma transacción local antes del primer POST. El abono depende del resultado oficial, preserva su UUID y vuelve a borrador editable si se rechaza la venta. El ingreso espera el cierre y la limpieza de la cuenta anterior. El inventario de rutas incluyó Recibos y prueba que exige sesión.
- Pruebas nuevas. PHPUnit Feature 18 pruebas y 144 aserciones, PASS tras corregir el inventario. PHPUnit MySQL sin las clases de concurrencia 188 pruebas y 5.354 aserciones, PASS. La corrida de todas las clases de concurrencia en 3359 tuvo tres fallos por aserciones de puerto fijo 3338 y una prueba omitida. Alta operativa e identificador sin buzón pasaron en una corrida acotada de dos pruebas y 24 aserciones. Las carreras comerciales de esta etapa pasaron por HTTP en dos procesos independientes.
- Node 13/13, TypeScript, build y Pint PASS. ESLint de la aplicación PASS con `--ignore-pattern 'qa.local/**'`. La ejecución sin esa exclusión falla por tres directivas de herramientas externas en la caché histórica de Vite de QA. Se preservó esa carpeta.
- Evidencia local. `navegador-*.json` separa corridas, `operaciones-http.json` registra las cinco carreras y las capturas 01–09 muestran el recorrido. La evidencia inicial conserva fallos de producto y del ejecutor.
- Checkpoint C → D. GO técnico de C. Las pruebas críticas de interfaz, cartera, concurrencia, revocación y borradores fueron favorables tras las correcciones. El procesamiento en Finanzas requiere su rol y sigue siendo una operación independiente.

Android, iOS y lector de pantalla físico quedan NOT TESTED. La aceptación humana de A, B y C sigue pendiente.

## Fase D

| ID | Observación y requisito | Regla | Implementación | Prueba y evidencia | Resultado y límite |
| --- | --- | --- | --- | --- | --- |
| D01 | Saludo humano y textos breves en el Panel Principal | ME-REG-PERSONA-01, ME-REG-LENGUAJE-01 | `nombreHumano` y encabezado de `InicioVendedor` | Chrome `d-panel`; captura 10 | PASS UI |
| D02 | Métricas claras con destinos y alcance | ME-REG-NAVEGACION-01, ME-REG-INTEGRIDAD-01 | Indicadores enlazan a Ceremonias, Graduandos, Ventas y recibos filtrados | Chrome `d-panel`; API `PanelVendedorTest` | PASS UI/API |
| D03 | Hasta tres ceremonias ordenadas con paginación, lugar opcional y cantidad autorizada | ME-REG-DESIGN-01, ME-REG-INTEGRIDAD-01 | `ceremonias?programacion=proxima&por_pagina=3`, copia y `Paginador` | Chrome `d-panel`, 10–11 y `PanelVendedorTest` | PASS UI/API; Android/iOS físicos NOT TESTED |
| D04 | Trabajo por atender distingue borradores, envíos, abonos y ventas con saldo | ME-REG-LENGUAJE-01 | Panel mezcla accesos a vistas sin mezclar importes. Cuenta real de abonos agregada en MySQL | Chrome `d-panel`; `PanelVendedorTest` | PASS UI/API |
| D05 | Ventas y Recibos tienen navegación y filtros propios | ME-REG-NAVEGACION-01, ME-REG-DESIGN-01 | Pestañas con teclado, filtros automáticos y retorno a la consulta de origen | Chrome `d-panel` y `recibos`; captura 06 | PASS UI y teclado en las pestañas |
| D06 | Distinguir vendido, registrado, confirmado, por verificar, saldo y máximo | ME-REG-FINANCE-01 | `ImportesVenta`, `conImportes`, importes por venta | `conciliacion-mysql.json`, capturas 04 y 16; Chrome `d-finanzas` | PASS UI de Vendedor y Finanzas, API y MySQL |
| D07 | Cotejar 500.000/200.000/120.000/80.000/380.000/300.000 COP | ME-REG-FINANCE-01 | Ficha de control con dos líneas y dos abonos en QA | `d-finanzas` lee el mismo ID con tres roles. Conciliación y SQL | PASS |
| D08 | Administración, Finanzas e informes conservan las mismas cifras | ME-REG-FINANCE-01, ME-REG-CROSSROLE-01 | Detalle compartido y dos columnas añadidas al final de Excel | Chrome `d-finanzas` y `d-administracion`; captura 20 y `ventas-integral.xlsx` | PASS UI/API y lectura de los seis importes del Excel generado desde la interfaz |
| D09 | Actualización periódica y revalidación contextual | ME-REG-INTEGRIDAD-01, ME-REG-EFFICIENCY-01 | TanStack Query, invalidación tras mutación y consulta periódica de 20 s | Chrome `d-polling`: 19.805 ms tras la confirmación en otra sesión | PASS, una medición local en primer plano |
| D10 | Ceremonias, Graduandos, Catálogo y Nueva venta conservan el contexto | ME-REG-UX-01, ME-REG-NAVEGACION-01 | Búsqueda automática, acción de catálogo explícita y retorno al carrito | Chrome `carrito`, `alta-movil`; capturas 01–03, 08–09 | PASS en la repetición D |
| D11 | Estados locales comprensibles con acciones proporcionales y UUID estable | ME-REG-CONTRACT-01, ME-REG-OFFLINE-01 | `VistaBorradoresComerciales`, Web Locks, estados existentes y acciones de recuperación | Chrome `d-alta-offline`, `respuesta-perdida`, `abono-fallido`; captura 13 | PASS de las acciones probadas |
| D12 | Preparar alta sin PII nueva en almacenamiento local | ME-REG-OFFLINE-01, ME-REG-PERSONA-01 | UUID, ceremonia, paquetes y vigencia en IndexedDB | Chrome `d-alta-offline`, inspección de campos; capturas 12–13 | PASS Chrome. Persistencia de identificación offline fuera de la capacidad aprobada |
| D13 | Verificar el ámbito, duplicados e identidad antes de vender | ME-REG-CROSSROLE-01, ME-REG-CONTRACT-01 | Consulta de recuperación por actor y ceremonia, alta transaccional y verificación de comercialización | `AsignacionCeremoniaTest`, Chrome `d-alta-offline` y `ambito-cuenta` | PASS UI/API |
| D14 | Recuperar un alta persistida y conservar el carrito | ME-REG-CONTRACT-01, ME-REG-UX-01 | Recuperación del UUID y retorno al carrito cuando la inscripción es comercializable | Chrome `d-alta-offline`, corte de respuesta 200, captura 14 | PASS UI/PWA emulada |
| D15 | Reflujo, temas, navegación móvil y texto ampliado | ME-REG-DESIGN-01, ME-REG-QA-01 | Tokens de tema, composición adaptable, controles táctiles y foco | `d-widths` 320–1920, `d-texto-ampliado` al 200 %, `visual-compartido`, 08–11, 15 y 19 | PASS en la muestra. Lector físico y auditoría exhaustiva de contraste NOT TESTED |
| D16 | Primer ingreso, perfil, sesión, suspensión y regreso | ME-REG-PERSONA-01, ME-REG-CROSSROLE-01 | Guard de sesión y menú compartido | `SesionTest`, `d-primer-ingreso`, `d-perfil` y `d-sesion`; capturas 17–18 | PASS primer ingreso, perfil, caducidad, revocación, suspensión y cierre. Cuenta de primer ingreso reservada |
| D17 | Una copia vencida impide preparar un alta | ME-REG-OFFLINE-01 | Comprobación de vigencia y autorización de ceremonia | Chrome `d-vigencia` con reloj emulado y corte de red | PASS |
| D18 | Worker público, actualización y recuperación después de reiniciar | ME-REG-OFFLINE-01, ME-REG-QA-01 | Service Worker 5 activa tras completar la nueva caché pública. Los borradores conservan su formato | Chrome `d-reinicio-worker` y `d-apertura-sin-red`, captura 21 | PASS actualización 4 → 5, retiro de caché anterior, reinicio real y apertura pública en frío. Instalaciones físicas NOT TESTED |
| D19 | Las vistas compartidas conservan el acceso de Institución y Graduando | ME-REG-CROSSROLE-01, ME-REG-DESIGN-01 | Rutas vigentes y autorización por rol | Chrome `d-portales`, vistas reales a 390 px con intento de consultar panel de Vendedor | PASS en la muestra de acceso y ancho. Se usaron vínculos y correos ficticios válidos |
| D20 | La caída del servicio permite consultar la copia autorizada y revalidar al recuperarlo | ME-REG-OFFLINE-01, ME-REG-CROSSROLE-01 | La sesión abierta de Vendedor conserva la copia ante 502/504. Se conserva el cierre ante rechazo de autorización | Chrome `d-falla-servicio`, respuesta de pasarela inducida | PASS tras reproducir y corregir la salida del panel ante un 502 |
| D21 | Hacer visible el máximo vigente de paquetes del carrito | ME-REG-UX-01, ME-REG-CONTRACT-01 | Nueva venta y Catálogo impiden agregar un paquete número 21 y conservan el retiro | Chrome `d-limite` | PASS UI |

### Hallazgos corregidos en el recorrido

| Hallazgo | Gravedad | Causa y corrección | Repetición |
| --- | --- | --- | --- |
| C05 | Media | La búsqueda enviaba el filtro de ceremonia vacío y Laravel respondía 422. La consulta omite el filtro sin selección | `carrito` |
| C18–C19 | Alta | Se preparaba el abono inicial después de recibir la venta. La preparación atómica de ambas filas preserva cada UUID aunque se pierda la respuesta | `respuesta-perdida`, `abono-fallido`, Node y MySQL |
| C31 | Alta | El carrito mostraba un error para un paquete inactivo y omitía su acción de retiro. Se añadió retiro localizado | `paquete-inactivo` |
| C32 | Media | La nueva sesión se ignoraba durante la limpieza de la anterior. El inicio espera a que termine el cierre | `ambito-cuenta`, `d-perfil` |
| D18 | Media | La versión nueva del Worker esperaba a los clientes anteriores pese a renovar solo recursos públicos. La activación se inicia cuando termina la precarga | `d-reinicio-worker`, `d-apertura-sin-red` |
| D20 | Alta | Un 502 desarmaba el panel abierto aunque la copia seguía vigente. Se conserva la sesión abierta de Vendedor y se revalida el servicio | `d-falla-servicio` |
| D21 | Media | La interfaz permitía armar una venta fuera del máximo y fallaba al guardarla. El carrito y el catálogo aplican la misma política de 20 líneas del contrato | `d-limite` |

### Revalidación y entrega QA

- API y autorización. Se reutilizó la tabla de operaciones de alta con sus referencias a inscripción y revisión. GET `/api/comercial/inscripciones/alta-operativa/{operacion}` devuelve la resolución para la cuenta autora y la ceremonia autorizada. La consulta y el alta usan sesión vigente y comprueban el evento. El servidor mantiene la comercialización como condición de la venta.
- Integridad monetaria. La confirmación sigue siendo de Finanzas. El panel suma las ventas autorizadas y cuenta sus recibos por verificar después de agrupar por venta. Los abonos iniciales mantienen el vínculo al UUID de venta en el depósito hasta que se obtiene su identificador oficial.
- QA del código. PHP Feature 18 pruebas y 145 aserciones, MySQL integral 188 y 5.378, MySQL focal 23 y 978, Node 13/13, compilación, TypeScript, ESLint acotado a fuentes y Pint PASS en las corridas de D. MySQL corrió en 3359, separado de los datos de aceptación.
- Regresiones A–D. Las pruebas vigentes de identidad, sesión, asignación, alta, cartera y contratos comerciales pasaron en MySQL. En Chrome se reejecutaron el primer ingreso, perfil, revocación, alta en carrito, navegación en Catálogo, paginación de Recibos, confirmación de Finanzas y acceso de Institución y Graduando. Se conservaron las evidencias anteriores de APIs y flujos ajenos al cambio con sus límites originales.
- Entorno. `http://127.0.0.1:5258` sirve React compilado con Laravel en 8058 y 8059 y MySQL 8.4.9 en 3358. La guía local `qa.local/ven08-integral/revision.md` identifica las cuentas, DPAPI, inicio y recuperación. La versión servida se registra junto a la evidencia.
- Checkpoint de verificación. La revisión de los casos críticos terminó en GO técnico. El entorno conserva un primer ingreso sin consumir y una venta de control para cotejar los importes. Las instalaciones en Android/iOS, el uso de lectores de pantalla físicos y la aprobación visual del propietario siguen pendientes.
- Permanecen abiertas las decisiones sobre cantidad y repetición de ventas y paquetes, taloneras, devoluciones y anulaciones, comisiones, autoría después de rotación y política definitiva de retención offline. La revisión humana y cualquier decisión de producción se registran aparte. [Preguntas para Ernesto](../product/ME-PREGUNTAS-ERNESTO.md)

### Repetición focalizada en ME-CLOSE-VEN

Las tres pruebas de concurrencia que fallaron en C por el puerto fijo volvieron a reproducir ese fallo antes de la corrección. Después de usar el destino aislado efectivo y verificarlo también en los hijos, las tres pasaron en MySQL 3359 con 47 aserciones. El resultado histórico se conserva arriba. [Causa, comando y control negativo](ME-CLOSE-VEN.md#concurrencia-focalizada)
