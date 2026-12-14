# ME-CLOSE-VEN · Cierre técnico del Vendedor

13 de diciembre de 2026, hora de Colombia. El alcance funcional entregado en ME-VEN-01–07 y ME-VEN-08A–D conserva su GO técnico. Esta intervención corrige infraestructura de pruebas y consolida documentación. La auditoría conserva las pruebas históricas con su nivel y sus límites. Finanzas queda [diagnosticado y planificado](../product/ME-FINANZAS.md).

## Preflight y paridad

- Repositorio `MaickR/master-express-app`, rama `feat/vendedor-base`, un solo worktree y árbol limpio al comenzar. HEAD y referencia remota inicial coincidieron en `7c46e2e8d97d1fad59b31663b5d79c5961ac08fb`. El checkpoint de C es `faf151efe39ead18cfac9dcc33ce35cd8509545b`.
- QA de aceptación integral `http://127.0.0.1:5258`, Laravel 8058/8059, MySQL 3358. Los cuatro puertos estaban sin servicio. El manifiesto local de la entrega anterior identifica el SHA `7c46e2e`, `masterexpress_control_test` y Service Worker 5. Los SHA-256 del HTML compilado y del Worker en disco coincidieron con el manifiesto. La comprobación acredita la paridad histórica de los artefactos. La disponibilidad actual de aceptación queda detenida y el estado de la sesión en navegador queda NOT TESTED en este cierre.
- Para la repetición se usó únicamente MySQL 8.4.9 en 3359, esquema `masterexpress_control_test` ya migrado, datadir `qa.local/ven08-integral/mysql-pruebas`, entorno `testing` y correo `array`. Se reutilizaron PHP 8.5.13, PHPUnit 12.5.45 y los ejecutores existentes. Se preservaron datos y datadirs de aceptación y las configuraciones locales privadas. `qa.local` y archivos de entorno siguen excluidos de Git.
- Al inicio y al final de la ejecución focalizada, C disponía de 171,67 y 170,57 GB libres, respectivamente. D se mantuvo en 917,68 GB libres y E no estaba disponible. La evidencia nueva se limita a dos logs de texto en el QA local.

## Contraste de las 91 observaciones

La [matriz canónica ME-VEN-08](ME-VEN-08.md) conserva por ID la observación, requisito, implementación, evidencia, prueba, resultado y límites. El contraste siguiente agrupa IDs contiguos con el mismo contrato y registra la relación con el código y las verificaciones que sustentan el cierre. Los PASS de producto son reutilizados de la entrega funcional. La repetición de concurrencia es nueva.

| IDs | Requisito y contraste con la implementación | Pruebas y resultado |
| --- | --- | --- |
| A01–A04 | `CuentasInternasController` distingue emisión automática y manual. `User::asignarNombreInterno` y Mi perfil guardan nombres y apellidos. `PanelOperativo` presenta persona y rol y las referencias de autoría usan el ID estable. | `AdminCoreTest`, `IdentificadorSinBuzonTest`, T01–T04, T09–T10 y T23. Chrome `d-perfil`. PASS en sus niveles. |
| A05–A07 | `PruebaDeCambioInicial` usa la prueba del ingreso, renueva esa sesión y revoca las previas. Seguridad de acceso concentra la contraseña actual con la nueva. La clasificación administrativa de identificador sin buzón mantiene el restablecimiento por el administrador y el cambio propio con identidad probada. | `SesionTest`, `AdminCoreTest`, `IdentificadorSinBuzonTest`, `IdentificadorSinBuzonSesionTest`, T04–T16. Chrome `d-primer-ingreso`, `d-perfil` y `d-sesion`. PASS. |
| A08–A10 | `PanelOperativo`, tokens de `index.css` y `input.jsx` mantienen el menú único, regreso con contexto, temas y calendario de fecha civil a la derecha. | T17–T20/T24 y revisión de componentes compartidos. PASS técnico y visual de la muestra. Equipo físico NOT TESTED. |
| B01–B06 | `AsignacionesComercialesController` y las consultas de ámbito unen autorizaciones de ceremonia e inscripciones vigentes. Una autorización incluye incorporaciones tardías, ceremonias vacías y varios vendedores sin duplicar las filas. | `AsignacionCeremoniaTest`, listado real con 250 inscripciones y altas tardías. PASS API, MySQL y recorrido de la asignación. |
| B07–B12 | Laravel deniega ámbito ajeno y acciones administrativas a Vendedor, conserva la asignación individual cuando se retira la ceremonia y protege la auditoría, la suspensión y el doble envío. La paginación es de servidor. | `AsignacionCeremoniaTest`, Chrome `ambito-cuenta`, `ceremonia-cancelada` y página de 26–50 de 259. PASS según nivel. |
| B13–B18 | La selección abre el carrito. `RegistrarAltaOperativa` resuelve el alta provisional, deduplica con documento y bloqueo, y tramita coincidencias ajenas sin exponer su identidad. | `AsignacionCeremoniaTest`, `AltaOperativaConcurrenciaTest` histórica y Chrome `alta-movil`. PASS. |
| B19–B25 | El alta provisional necesita inscripción comercializable. El UUID del alta y la revisión administrativa preservan identidad y autoría. Copia, retirada y suspensión se aplican al ámbito vigente y Finanzas conserva su operación independiente. | `AsignacionCeremoniaTest`, `IdentificadorSinBuzonTest` y Chrome `d-alta-offline`, `d-vigencia`, `ambito-cuenta`, `d-sesion`, `d-finanzas`. B22 y B25 conservan el alcance de B. La evidencia de C27 y D13–D20 cubre respectivamente la confirmación visual y la copia vencida/revocación emulada pendientes. Android/iOS y lector físico NOT TESTED. |
| C01–C08 | `ComercialController` conserva el permiso y los datos históricos. Nueva venta agrega y retira líneas distintas, busca al graduando y conserva carrito al consultar Catálogo o registrar un alta provisional. | `VentaMultipaqueteTest`, `OperacionComercialTest` y Chrome `carrito` / `alta-movil`. PASS en los casos API y UI respectivos. |
| C09–C15 | El servidor verifica revisión, precio y autoría, persiste líneas atómicamente y admite venta sin abono, parcial o completa. El abono registrado conserva UUID y el recaudo espera confirmación de Finanzas. | `VentaMultipaqueteTest` y Chrome `carrito`, `alta-movil`, `pago-completo`. PASS. |
| C16–C20 | La operación comercial es única. El bloqueo protege sobreabonos, referencias y contenido idempotente. Se guardan venta y abono dependiente antes del primer envío y se recuperan resultados desconocidos. | `operaciones-http.json`, Chrome `doble-activacion`, `respuesta-perdida`, `abono-fallido` y MySQL. PASS en concurrencia, recuperación y protección. |
| C21–C28 | `lineas_venta` conserva históricos y los importes se agregan por venta. Ventas y Recibos son consultas paginadas independientes. El recaudo se confirma con otro actor y el vendedor ajeno no accede. | `VentaMultipaqueteTest`, Chrome `recibos` y C27, `conciliacion-mysql.json` y carrera HTTP 200/409. PASS. |
| C29–C35 | IndexedDB conserva formatos de una o varias líneas, UUID y aislamiento. Se revalidan copia, ámbito, precio y revisión. Los cambios compartidos mantienen asignación, identidad, catálogo y venta en móvil y escritorio. | Chrome `offline`, `historico`, `revision-precio`, `paquete-inactivo`, `ambito-cuenta`, `ceremonia-cancelada`, `visual-compartido` y MySQL focal histórico. PASS de los casos ejecutados. Emulación móvil. |
| D01–D05 | `InicioVendedor` usa nombre humano y destinos con filtros. Las próximas ceremonias se consultan paginadas de tres en tres y la sección de atención distingue trabajo local y datos oficiales. Ventas y Recibos conservan contexto y teclado. | `PanelVendedorTest` y Chrome `d-panel` / `recibos`. PASS. |
| D06–D10 | `ImportesVenta` y el agregado del servidor comparten cifras con Administración, Finanzas y Excel. TanStack Query revalida tras una mutación y según foco, conexión y actualización periódica. El recorrido conserva filtros y carrito. | Chrome `d-finanzas`, `d-administracion`, `d-polling`, `carrito` y `alta-movil`, SQL y Excel. PASS. Retraso de 19,805 s en una medición local con sesiones activas. |
| D11–D14 | Operaciones pendientes conserva la intención y ofrece acciones según estado. El alta local guarda solo contexto mínimo, vuelve a autorizar y deduplica en Laravel y requiere resultado comercializable para volver al carrito. | `AsignacionCeremoniaTest` y Chrome `d-alta-offline`, `respuesta-perdida`, `abono-fallido` y `ambito-cuenta`. PASS. |
| D15–D21 | Temas, perfil, sesión, panel adaptable y portales compartidos. Se validan copia vencida, actualización del Worker, reapertura y caída del servicio. Nueva venta y Catálogo respetan el máximo de 20 líneas. | Chrome `d-widths`, `d-texto-ampliado`, `d-sesion`, `d-vigencia`, `d-reinicio-worker`, `d-apertura-sin-red`, `d-portales`, `d-falla-servicio` y `d-limite`. PASS en la muestra. Auditoría exhaustiva de contraste y lector físico NOT TESTED. |

Las pruebas fuente de la entrega D incluyen 188 casos MySQL y 5.378 aserciones, 18 pruebas Feature y 145 aserciones, 13 pruebas Node, TypeScript, build, ESLint acotado a fuentes y Pint. Los cinco casos de carrera por HTTP cubrieron UUID idéntico, mismo UUID con contenido distinto, sobreabono concurrente, referencia repetida y doble confirmación. La triangulación de la venta de control en UI, API, MySQL y Excel quedó en 500.000 vendidos, 200.000 registrados, 120.000 confirmados, 80.000 por verificar, 380.000 de saldo y 300.000 COP adicionales registrables. Las fuentes locales están en `qa.local/ven08-integral`, incluidos `resultados-integrales.json`, `operaciones-http.json`, `conciliacion-mysql.json`, `actualizacion-panel.json` y `ventas-integral.xlsx`.

## Concurrencia focalizada

| Hallazgo y gravedad | Fallo reproducido antes del cambio | Repetición después del cambio |
| --- | --- | --- |
| Puerto fijo, media. Dos casos de `GestionGraduandosConcurrenciaTest`. | FAIL con MySQL válido en 3359. Las guardas exigían 3338 antes de preparar datos. | PASS con procesos independientes y las aserciones originales sobre alta, concurrencia y persistencia. |
| Puerto fijo, media. Un caso de `PagoGastoConcurrenciaTest`. | FAIL en la comprobación inicial de 3338. El hijo también tenía ese puerto literal. | PASS. Dos actores llegan a la adquisición del bloqueo del gasto. Respuestas 200/409, un pago y una entrada de auditoría. |

El commit `2c4db72d42ba8aa76571eb8768a7649021ec69f8` verifica la instancia en padre e hijos con `MySqlConcurrente`. Las comprobaciones incluyen modo `testing`, loopback, puerto explícito, puerto efectivo, datadir canónico, claves foráneas, esquema dedicado y falta de acceso al esquema de desarrollo. Se conserva el bloqueo contra el puerto de aceptación persistente 3328. En el pago de gastos, la señal de preparación se emite al llegar al `SELECT … FOR UPDATE` mientras el padre conserva el bloqueo. Se mantienen las aserciones de resultado y se aplica la misma configuración efectiva a cada hijo.

```powershell
$env:ME_REGISTRO_MYSQL_TEMPORAL = (Resolve-Path qa.local/ven08-integral/mysql-pruebas).Path
pwsh -NoProfile -File qa.local/ven08-integral/entorno.ps1 -Accion Pruebas -Filtro 'GestionGraduandosConcurrenciaTest|PagoGastoConcurrenciaTest'
```

- **PASS** MySQL 3359, 3 pruebas y 47 aserciones. La corrida previa conservó 3 FAIL y 4 aserciones.
- **PASS** Control negativo. Al declarar el directorio local `web` como datadir esperado y filtrar `PagoGastoConcurrenciaTest`, la prueba devolvió el error previsto de aislamiento antes de escribir. La instancia y su datadir real permanecieron intactos durante el control.
- **PASS** Pint focalizado en las tres clases afectadas. La intervención carece de cambios en runtime, dependencias o migraciones.
- Resultados locales de repetición en `me-close-ven-concurrencia.log` y `me-close-ven-aislamiento-negativo.log`. Se conservan las limitaciones de las demás pruebas históricas. Este cierre no repite suites masivas.

## Decisiones y revisión del propietario

- **Aprobado en el alcance entregado.** Conservación de la autoría e historial administrativo al rotar, clasificación administrativa del identificador sin buzón y varios paquetes distintos en una venta. Los snapshots y movimientos vigentes conservan el registro original.
- **Provisional.** Autorización por ceremonia, alta operativa sin cuenta pública, copia de hasta 24 horas con preparación mínima, y separación operativa vigente de registro y confirmación. Consulte [reglas de negocio](../product/ME-BUSINESS-RULES.md), [permisos](../product/ME-PERMISOS.md) y [PWA](../product/ME-PWA.md).
- **Abierto.** Taloneras, medios y efectivo, cardinalidad de ventas y paquetes, correcciones, descuentos, devoluciones, anulaciones, comisiones, alcance tras reasignación, retención definitiva y avisos. Para Finanzas faltan también ámbito y exportación, evidencias de gastos y cortes. [Decisiones de Ernesto](../product/ME-PREGUNTAS-ERNESTO.md)
- **Recorrido local reservado.** `qa.local/ven08-integral/revision.md` contiene inicio y recuperación, cuentas sintéticas, copia de credenciales por DPAPI y el recorrido con la venta de control. El entorno estaba detenido y la cuenta de primer ingreso no se usó en esta intervención. El titular puede iniciar el QA preparado, recorrer Administración–Vendedor–Finanzas y registrar su aceptación funcional y estética en la versión revisada. Complete por separado las pruebas físicas que quiera acreditar.
- **Antes de integrar e iniciar Finanzas.** Revisar el eventual PR y comprobar su base remota vigente. Acordar los recorridos, la matriz de permisos, los soportes y los cortes de F0 antes de construir nuevas capacidades. Registrar de forma independiente cualquier autorización de integración o de producción.

## Borrador del eventual PR de Vendedor

**Título sugerido** · Cierra el rol Vendedor y consolida su evidencia de aceptación

**Ramas** · `feat/vendedor-base` hacia `develop`. Al verificar el preflight, `origin/develop` estaba en `89fb4e4fc1f2374de7c0902c89dec92a92cdc007` y era ancestro del checkpoint `7c46e2e` (16 commits de Vendedor por delante). Volver a comprobar la base al preparar la integración.

- **Cambios.** Identidad, alta y sesión inicial, asignaciones por ceremonia, alta provisional, carrito multipaquete, ventas, recibos, cartera, confirmación por Finanzas y recuperación PWA. ME-CLOSE-VEN corrige el ejecutor de tres pruebas y documenta los contratos vigentes y la preparación del siguiente rol.
- **Evidencia.** Matriz [ME-VEN-08](ME-VEN-08.md), contraste A–D anterior, cinco carreras HTTP, recorrido integrado en Chrome y control de seis importes conciliados. Las tres pruebas heredadas pasan ahora en 3359 con 47 aserciones.
- **Riesgos de integración.** Confirmar flags, esquema y migraciones aditivas de las fases de Vendedor en un entorno autorizado. La reversión de la migración de líneas pierde el desglose de las ventas multipaquete. Confirmar el plan de preservación antes de autorizar una integración con datos persistentes.
- **Pendientes.** Revisión humana y estética, Android/iOS físicos, lector de pantalla físico y decisiones comerciales abiertas. El roadmap de Finanzas se entrega como propuesta.

| Dictamen | Resultado |
| --- | --- |
| Vendedor | GO técnico del alcance aprobado |
| Integridad y seguridad | GO técnico de los controles verificados, incluidas autorización, separación de actores, idempotencia, aislamiento y concurrencia |
| Preparación técnica para PR | READY FOR PR. Borrador y evidencias disponibles |
| Aceptación humana | Pendiente del propietario |
| Aceptación estética | Pendiente del propietario |
| Android/iOS físicos y lector físico | NOT TESTED |
| Producción | Sin autorización |
