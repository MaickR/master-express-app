# ME-VEN-07 · Auditoría y cierre técnico de Vendedor

**12 de diciembre de 2026 · Candidato para revisión hacia develop.** GO técnico para el alcance ejecutado en QA local. No constituye aprobación humana, certificación de accesibilidad, prueba física de instalación ni autorización de producción.

## Alcance y puntos de control

1. **Preflight · PASS.** Único worktree en la raíz de MasterExpress, rama `feat/vendedor-base`, árbol limpio y HEAD igual a origin en `5d2c758c26a72eda11ae5d4ed0897d7ebf41e4c7`. Se contrastaron la guía del repositorio, README, diseño, línea base, identidad, estándares, protocolo, aprendizajes, reglas, permisos, PWA y Vendedor con las rutas y contratos efectivos. Se usaron las composiciones documentadas y la evidencia local recuperable, incluida la ficha de ME-VEN-04. No se dispuso de originales independientes de todas las aprobaciones anteriores.
2. **Operación · PASS tras correcciones.** Escrituras limitadas a controladores, middleware y pruebas de API, interfaz y worker de la web, documentación relacionada y archivos de QA locales ignorados. Sin cambios de dependencias ni migraciones, sin acceso a la aceptación privada 3328. Se conservan los datos de pruebas anteriores. La regla del responsable resuelve la pregunta histórica sobre consulta administrativa. Véanse [reglas aprobadas](../product/ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada), [permisos](../product/ME-PERMISOS.md), [Vendedor](../product/ME-VENDEDOR.md), [identidad](../engineering/IDENTIDAD.md) y [decisiones restantes](../product/ME-PREGUNTAS-ERNESTO.md).
3. **Verificación · PASS en el alcance indicado.** Se volvieron a comprobar los rechazos, la conciliación, las fichas y los recorridos afectados. El informe conserva fallos iniciales y límites. Los resultados son del candidato local. El SHA de publicación se comprueba al entregar la rama.

### Entorno y evidencia

Windows, 4 procesadores lógicos, cerca de 8 GB de RAM. Al inicio había 173.858.906.112 bytes libres en C y 952.735.043.584 en D, sin unidad E disponible. Node 26.15.0, npm 11.21.3, PHP 8.5.13, Laravel 13.44.1, MySQL 8.4.9, PHPUnit 12.5.45 y Chrome 159.0.8154.59. Sesiones en base de datos, guard web, correo array. En QA estaban habilitados comercial, catálogo, eventos, graduandos y gastos. Se comprobó el worker en su origen, sin inferir su estado por el archivo fuente.

- UI significa React en Chrome contra Laravel y MySQL reales. API usa solicitudes HTTP autenticadas. PHP corresponde a PHPUnit o ejecución instrumentada de Laravel. SQL indica inspección de la base, incluidas las carreras de procesos. Node identifica pruebas automatizadas aisladas. Visual indica inspección de capturas. Emulación indica cambios de ventana, medios, reloj, tacto o red en Chrome. Las interrupciones de respuesta se provocaron en el cliente después del 201 real.
- El índice local `qa.local/ven07/evidencia/index.html` enlaza las capturas y matrices. Los nombres en las tablas se resuelven en esa carpeta, en `apps/api/tests/MySql`, en `tests` o en `docs/product`. Los archivos binarios, perfiles, credenciales y registros se excluyen de Git. Las filas de casos y los valores de referencia se conservan aquí para revisión remota.
- Aceptación en 5198 con API 8028 y MySQL 3376, esquema `masterexpress_control_test`, claves foráneas activas, 23 migraciones hasta `2026_12_03_000019_preparar_papelera_de_paquetes`. Solo datos ficticios. Los ensayos de concurrencia se separaron en 3338 y los transaccionales en 3339 con estructura equivalente aislada. No ejecutar pruebas que escriben en la base de aceptación.

## Defectos reproducidos y verificación

| ID y prioridad | Acción y expectativa | Resultado inicial y causa | Cambio y repetición |
|---|---|---|---|
| 01 · P1 | Localizar ventas de una cuenta retirada | El listado carecía de búsqueda por autor histórico y estado. La actividad por cuenta omitía acciones de otros actores sobre sus asignaciones y ventas | Historial autorizado por nombre actual o ID estable, detalle de registrador y confirmador, actividad por cuenta afectada. G01–G07 PASS |
| 02 · P1 | Suspender durante una desconexión y volver | Una pestaña en segundo plano seguía mostrando identidad y contador local después de conocer el rechazo | El panel oculta la vista y comprueba la sesión al detectar el rechazo. Ambas pestañas volvieron al acceso. G01 PASS |
| 03 · P1 | Rechazar escrituras sin el token de la sesión verificada | El mismo origen permitía omitir la validación del token y llegar al 422 de datos. No se constató escritura ajena | Se exige el token también en el mismo origen para ventas, abonos y confirmación. El resto conserva la política de Laravel. A03 y F03 PASS |
| 04 · P2 | Mantener el abono si cambia la red, limpiar errores resueltos | El cambio entre ficha y captura provisional remontaba el formulario. Permanecían mensajes de campos ya corregidos | Se conserva la entrada mientras la ficha siga abierta, se limpia al cerrar o ante error y se actualiza la validación. E09 y J04 PASS |
| 05 · P2 | Abrir Mi perfil en frío sin conexión | La ruta faltaba entre las entradas del worker y fallaba la navegación | Versión 4 con la misma lista de recursos públicos. H06 y H07 PASS |
| 06 · P2 | Leer sin recorte con fuente grande y cifras máximas | A 320 px el detalle ampliado medía 389 px. El máximo se partía dentro del número aun sin desbordar el documento | Reflujo limitado al panel del vendedor y precio ajustado al ancho de su contenedor. I03 y C03 PASS |
| 07 · P2 | Identificar el diálogo de red y operar controles táctiles | Diálogo sin nombre, acciones de 36 px y cierre de aviso pequeño | Nombre accesible, áreas de activación y repetición en cambio inicial, conectividad y salida de consulta. J03 y J05 PASS |
| 08 · P3 | Entender conflictos y volver desde una ficha | Textos técnicos y detalle comercial difícil de localizar tras abrirlo | Mensajes operativos, filtros con reinicio de página, foco y retorno al activador. D01, G04 y K15 PASS |
| 09 · P2 de pruebas | Verificar el inventario vigente y la paginación comercial | El inventario omitía cinco GET existentes y una prueba de venta dependía de catálogo habilitado externamente | Se verificaron las rutas y se declararon las cinco de forma explícita. Se habilitó catálogo solo en el caso que lo requiere. Sin relajar aserciones |

No se identificaron P0. Los datos históricos permanecen ligados al identificador. El nombre mostrado corresponde al **nombre actual** de la cuenta. Un nombre anterior no registrado no puede reconstruirse. Suspensión, reactivación, sustitución del rol y retiro de una asignación son operaciones distintas. El rol y la cuenta describen el estado actual. La actividad documenta los cambios. Restituir un rol no devuelve las asignaciones retiradas.

## Recorrido y conciliación en pesos colombianos

Se usó la venta de A que comienza por `da72752a`. Se contrastaron panel, detalle e historial, respuestas de Vendedor, Administración y Finanzas, informe de ventas para sus cuatro importes y sumas independientes en MySQL. Cada fila se refiere a la misma venta. La columna de abonos por verificar resta confirmados a registrados. El saldo descuenta solo confirmados y el máximo descuenta todos los registrados.

| Estado | Vendido | Registrado | Confirmado | Por verificar | Saldo | Máximo | Resultado |
|---|---:|---:|---:|---:|---:|---:|---|
| Nueva | 350.000 | 0 | 0 | 0 | 350.000 | 350.000 | PASS |
| Primer recibo | 350.000 | 100.000 | 0 | 100.000 | 350.000 | 250.000 | PASS |
| Primera confirmación | 350.000 | 100.000 | 100.000 | 0 | 250.000 | 250.000 | PASS |
| Segundo recibo | 350.000 | 150.000 | 100.000 | 50.000 | 250.000 | 200.000 | PASS |
| Borrador de 12.000 | 350.000 | 150.000 | 100.000 | 50.000 | 250.000 | 200.000 | PASS |
| Total registrado | 350.000 | 350.000 | 100.000 | 250.000 | 250.000 | 0 | PASS |
| Total confirmado | 350.000 | 350.000 | 350.000 | 0 | 0 | 0 | PASS |

En la rotación se partió de cuentas y asignaciones de prueba ya preparadas. Se ejerció la asignación con el Administrador, la suspensión repetida, la cesión de la inscripción y la reactivación con el mismo ID. El vendido global de ese momento se mantuvo en 4.295.667.295, incluidos los datos sintéticos previos. B recibió 404 en la venta de A. A tampoco pudo abrirla sin recuperar la asignación. El cambio de rol de B se ensayó por separado, incluida su restitución y segundo retiro. Se verificaron tanto la auditoría relacionada como la identidad de quien confirmó.

En otra venta, `19a548b9`, se recuperaron el alta y un abono tras perder cada respuesta. Un 404 después del corte dejó pendiente el resultado hasta que el actor recuperó su ámbito. Después, al caducar la sesión con un envío de 60.000 expresamente confirmado, no se modificaron los dos recibos existentes. La reautenticación del mismo actor reanudó el envío una vez. Quedaron tres recibos, 210.000 registrados y 100.000 confirmados. La ficha `b8bf82d9` queda en el estado de segundo recibo para aceptación.

### Volumen, interfaz y limitaciones

- El conjunto de esta fase contiene 250 personas, 251 inscripciones asignadas, 30 ceremonias con asignaciones y dos instituciones. Se probaron cuatro vendedores con distintos ámbitos y una cuenta vacía adicional. Los totales globales de la base incluyen otros fixtures. Se crearon 26 ventas y 13 abonos en 3.534 ms. El historial de B terminó con 28 ventas. Hubo cinco consultas de Laravel con 25 filas y cinco con tres filas, sin incremento por fila en esa muestra. Los tiempos del controlador fueron 82,55 y 5,72 ms. La segunda página por HTTP tomó 59–109 ms en repeticiones locales. Sin garantías productivas.
- En Chrome con 700 ms de latencia inducida, abrir, paginar y filtrar tomó 2.272 ms. Se observaron tres solicitudes de inscripciones. No se detectó una cadena de reintentos en esa ventana. Los reintentos de otra pestaña y de respuesta perdida se contrastaron con UUID y filas, sin afirmar que toda la red haya sido perfilada.
- Se revisaron acceso, cambio inicial, panel y vacío, menús, programación, fichas, catálogo, selección y confirmación, resultado, listado, detalle, abono, recibos, cola, desconexión, conflicto, perfil, administración y consulta financiera. Claro, oscuro y sistema en ambas preferencias. Anchos de 320, 360, 390, 430, 768, 1024, 1440 y 1920 según vista. Base de 390, 768 y 1440 para vistas principales. Menú móvil solo donde existe y pantalla pública según el sistema. Las 1.228 mediciones incluyen repeticiones y estados intermedios. Miden ancho, tema y presencia de diálogo según corresponda. No son 1.228 aprobaciones visuales.
- Se inspeccionaron capturas claras y oscuras de teléfono y escritorio, muestras estrechas y comparaciones antes y después. Una caja pequeña reportada puede ser el texto de un enlace extendido a una tarjeta, un control con etiqueta o un enlace de salto oculto hasta recibir foco. La casilla heredada **Mostrar solo cartera** de conciliación financiera tiene una etiqueta de 24 px. Se registra fuera del flujo del Vendedor, sin rediseñar Finanzas. La inspección no cubre todos los contrastes ni gestos y teclados nativos.
- La copia de 24 horas se separa por cuenta, rol e instalación. No se presupone cifrado de IndexedDB ni revocación instantánea sin conexión. El cierre restringe la copia y preserva la cola de la identidad. Los borradores requieren revisión. Un envío ya confirmado puede reanudarse tras autenticar y validar de nuevo. No se otorgan permisos para continuar ventas ajenas, editar, anular, transferir autoría o confirmar el propio recaudo.
- Las tareas K se evaluaron con simulación técnica. La selección contextual evita repetir datos. El cambio de contraseña y las confirmaciones añaden pasos justificables. El riesgo principal es confundir saldo con máximo o volver a registrar una operación incierta. Se conservan ambas cifras, estados por recibo y recuperación por UUID. No se midió desempeño de usuarios novatos reales.

## Ejecución y repeticiones

Desde la raíz, `git worktree list`, `git status -sb`, `git ls-remote origin refs/heads/feat/vendedor-base`, `git check-ignore -v` y `git diff --check`. En apps/api se ejecutaron `php artisan route:list --json`, `php vendor/bin/phpunit`, `php vendor/bin/phpunit --configuration phpunit.xml --exclude-filter ConcurrenciaTest tests/MySql` y Pint con `--test` sobre los ocho archivos PHP afectados. Las cuatro clases de concurrencia se evaluaron individualmente por resultado JUnit de la corrida aislada en 3338. No ejecutar estas pruebas contra datos persistentes.

En la raíz se ejecutaron `npm.cmd run build -- --outDir <salida QA aislada>`, `npm.cmd run typecheck`, `npm.cmd run lint` y `node --test tests/consultas-locales-vendedor.mjs tests/operaciones-vendedor.mjs tests/excel-y-cola.mjs`. Integración adicional mediante scripts locales de Chrome, Laravel y procesos PHP concurrentes. PASS final de build, tipos, lint, Node 11/11, Pint y diff. Avisos no bloqueantes de Base44 legado y antigüedad de datos de navegadores. No se actualizaron paquetes.

| Ejecución | Resultado y resolución |
|---|---|
| PHPUnit general | FAIL inicial de inventario. PASS 18 pruebas y 142 aserciones tras verificar las rutas |
| MySQL sobre QA previamente poblada | FAIL 163 pruebas, 5 errores, 27 fallos y 1 omitida. Colisiones de fixtures, conteos previos, indicadores y requisitos del entorno de concurrencia. Sin vaciar esa base |
| MySQL combinado en instancia temporal | FAIL 164 pruebas y 16 fallos. Las clases concurrentes dejan altas confirmadas que alteran supuestos de otras pruebas. También se aisló el catálogo requerido por la prueba de paginación |
| MySQL separado | PASS 160 pruebas y 4.640 aserciones en 3339. PASS de las 5 concurrentes con 85 aserciones de sus cuatro clases en 3338. La corrida combinada sigue registrada como fallida |
| Navegador | FAIL inicial de sesión secundaria, token, ruta fría, validación visual, nombre de diálogo y reflujo. PASS tras correcciones. Se corrigieron en el ejecutor selectores de búsqueda, perfil administrativo, origen y paginación. Una captura de pestaña en segundo plano agotó su tiempo después de persistir. Se repitió en primer plano leyendo la misma venta sin volver a cobrar |
| ESLint | FAIL al incluir dependencias precompiladas de la caché temporal de Vite de QA. Se trasladó únicamente la caché generada al temporal de la máquina. PASS del comando original, sin desactivar reglas |

**Aprendizajes.** Aislar las suites que confirman transacciones, cotejar el resultado incierto antes de permitir otra intención, probar la pérdida de acceso con pestañas ocultas y revisar las cifras máximas en imágenes. El ancho del documento por sí solo no detecta una cifra dividida.

## Matrices de aceptación

### A Seguridad y autenticación

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| A01 | Credenciales y clave temporal | Cuenta nueva | Entrar, cambiar, repetir clave anterior y nueva | Exigir cambio y nueva sesión | Se rechazó la anterior y se abrió el panel con la nueva | PASS | UI | cambio-final-390-light.png |
| A02 | Cuenta sin ámbito | Sesión válida | Entrar sin asignaciones | Vacío explícito | Sin inscripciones y sin cifras ajenas | PASS | UI | vacio-390-light.png |
| A03 | CSRF | Sesión activa del mismo origen | POST de venta y de abono sin token, luego operación válida | 419 sin token y alta válida | 419 en ambos y venta persistida con token | PASS | UI | auditar.json |
| A04 | Escalamiento | Vendedor | Pedir cuentas e historial ajeno | 403 o 404 | 403 en cuentas e historial privilegiado y 404 en consulta propia ajena | PASS | API | limites.json |
| A05 | Sesión vencida | Abono revisado | Caducar en MySQL y confirmar | Exigir acceso antes de escribir | Volvió al Login, siguieron dos recibos, reingreso con la misma cuenta produjo exactamente uno adicional | PASS | UI | pestanas.json |
| A06 | Cambio y salida | Dos pestañas | Salir en una y enfocar otra | Ocultar contenido privado | Login en la segunda | PASS | UI | lenta.json |
| A07 | Multirrol | Vendedor con Finanzas | Seleccionar panel y forzar propias en otra venta | Restringir ámbito | 404 en propias y aislamiento de copia | PASS | UI | pwa.json |
| A08 | Flags | Configuración aislada | Deshabilitar accesos en pruebas Laravel | Restricción según contrato | Contrato de comercial y disponibilidad de catálogo en ConsultasVendedorTest ejecutado por suite, sin apagar servicios compartidos | PASS | PHP | OperacionComercialTest |
| A09 | Correo real | Transporte de pruebas | Sin envío externo | Recepción y enlace vigentes | Solo transporte de pruebas | NOT TESTED | Externo | SesionTest |

### B Programación y asignaciones

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| B01 | Programación | Dos instituciones y varias ceremonias | Consultar activa, próxima, histórica y página 2 | Agrupar sin duplicar | 27 activas en fixture de suite, 2 en página 2, cancelada y finalizada en historial | PASS | PHP | ConsultasVendedorTest |
| B02 | Fecha y personas | Inscripciones repetidas | Comparar graduandos, inscripciones y fecha Bogotá | Contar una identidad una vez | Agrupaciones y día operativo verificados, 250 personas y 251 asignaciones en QA integrado | PASS | PHP | medicion.json |
| B03 | Aislamiento | Vendedor diferente | Forzar institución, ceremonia y vendedor ajenos | Ocultar filas | 0 o 404 según recurso. Al retirar la última asignación la copia pierde una ceremonia | PASS | PHP | ConsultasVendedorTest |
| B04 | Búsqueda y contexto | Página 2 y red lenta | Escribir Lucía y recorrer desde ceremonia | Volver a página 1 conservando contexto | Filtro codificado, sin page=2. Tres consultas de inscripción para carga, cambio y filtro | PASS | UI | lenta.json |
| B05 | Vacío | Ceremonia seleccionada | Buscar término inexistente | Mensaje y filtro editable | Sin inscripciones para los filtros, nueva búsqueda permitió continuar | PASS | UI | sin-coincidencias.png |

### C Catálogo

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| C01 | Catálogo disponible | Paquetes de varias revisiones | Paginar, abrir detalle y consultar inactivos | Solo activos disponibles | Listado y ficha con componentes, ocultos los inactivos | PASS | PHP | ConsultasVendedorTest |
| C02 | Retiro y restauración | Paquete con historial | Retirar, restaurar y activar explícitamente | Conservar precio y restaurar inactivo | Se mantuvo el precio histórico y se requirió activación | PASS | PHP | OperacionComercialTest |
| C03 | Precio máximo | VEN07-02 | Cambiar selección en teléfono | Leer 4.294.967.295 completos | Una línea a 320 px, alto 26 px | PASS | UI | maximo-final-320-dark.png |
| C04 | Búsqueda vacía global | Catálogo sin ningún activo | Sin desactivar el catálogo de aceptación | Vacío global | Se ejercitó el filtro sin resultados en Laravel. Falta el catálogo global vacío en Chrome | NOT TESTED | UI | ConsultasVendedorTest |

### D Ventas

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| D01 | Selección | Inscripción asignada | Entrar desde panel, ceremonia, graduandos y catálogo | Conservar selección y poder volver | Cambio de paquete y Atrás conservaron inscripción. La ruta directa del catálogo permitió elegir graduando | PASS | UI | ultima.json |
| D02 | Revisión | Selección completa | Cancelar y después confirmar dos veces | Cancelar sin venta y crear una por intención | Escape devolvió foco y no escribió. Doble activación produjo un alta | PASS | UI | dinero.json |
| D03 | Dos pestañas | Borrador compartido | Confirmar dos veces en ambas pestañas | Una sola venta | Total pasó de cuatro a cinco. Un resultado SQL para la operación | PASS | UI | pestanas.json |
| D04 | Respuesta perdida | API confirmó 201 | Cortar respuesta, retirar ámbito y recuperar | Conservar incertidumbre y UUID | 404 no cambió el UUID. Tras restituir se obtuvo el mismo ID y una operación | PASS | UI | perdida.json |
| D05 | Manipulación | Venta conocida | Reusar UUID con otros datos y fijar precio desde el cliente | Conflicto o rechazo | 409 por contenido y 422 por precio | PASS | API | limites.json |
| D06 | Disponibilidad | Inscripción o paquete dejan de ser válidos | Enviar con revisión o asignación inválida | No crear venta | Rechazos por ámbito y revisión comprobados en transacción | PASS | PHP | OperacionComercialTest |
| D07 | Almacenamiento | IndexedDB inaccesible en pestaña | Intentar confirmar | No enviar sin persistencia | Aviso local y cuatro ventas antes y después | PASS | UI | almacen.json |
| D08 | Cambio de revisión | Venta con abono local | Editar precio de 145.000 a 155.000 y confirmar | Revisión explícita sin perder el hijo | Intento anterior conservado, nueva intención y mismo abono de 55.000 | PASS | UI | conflicto.json |

### E Abonos y recibos

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| E01 | Validación | Máximo disponible 200.000 | Enviar 0, negativo, decimal, 200.001, 4.294.967.296, medio vacío o de 51 caracteres | 422 sin asiento | Siete rechazos, dos recibos originales | PASS | API | limites.json |
| E02 | Identidad | Serie y referencia con ceros | Guardar y recuperar 00708 y 00001 | Conservar texto | Detalle y SQL conservan el recibo y su identidad | PASS | UI | detalle-venta-final-390-light.png |
| E03 | Abono compartido | Mismo borrador en dos pestañas | Doble activación en ambas | Un solo abono | Un resultado de operación y dos recibos tras agregar el segundo | PASS | UI | pestanas.json |
| E04 | Duplicación | Operaciones simultáneas | Competir por referencia, importe y confirmación | Una aceptación por recurso | 201/409 referencia, 201/422 exceso y 200/409 confirmación | PASS | SQL | concurrencia.json |
| E05 | Idempotencia | UUID reutilizado | Enviar en paralelo y alterar contenido | Mismo ID para la repetición y 409 para alteración | Dos 201 para el mismo resultado, 409 al variar recibo | PASS | SQL | concurrencia.json |
| E06 | Pérdida de respuesta | Recibo persistido | Interrumpir 201 y recuperar | Mismo recibo | Mismo UUID y misma fila antes y después | PASS | UI | perdida.json |
| E07 | Separación | Abono registrado | Intentar confirmar como vendedor y como registrador multirrol | Prohibir autoconfirmación | 403. Finanzas independiente confirmó desde su interfaz | PASS | PHP | OperacionComercialTest |
| E08 | Paginación | Más de una página | Consultar detalle con abonos fuera de la primera | Totales completos | El agregado incluye recibos fuera de página | PASS | PHP | OperacionComercialTest |
| E09 | Corte durante captura | Formulario con cuatro valores | Perder y recuperar red | Conservar datos sin enviar | Volvieron serie, número, medio y 60.000 intactos | PASS | UI | limites.json |

### F Integridad financiera

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| F01 | Conciliación | Venta de 350.000 | Registrar, confirmar y completar | Seis cortes iguales en cada fuente aplicable | Coincidieron los seis vectores de la tabla de conciliación | PASS | UI | dinero.json |
| F02 | Provisionalidad | Cartera parcial | Guardar 12.000 localmente | No afectar cifras oficiales | Mismo vector del segundo abono | PASS | UI | dinero.json |
| F03 | Confirmación | Recibo pendiente de otro actor | Confirmar en Finanzas | Disminuir saldo según recaudo | De 155.000 se confirmaron 55.000 y quedaron 100.000 | PASS | UI | finanzas.json |
| F04 | Cortes e informes | Ventas, confirmaciones y gastos en distintas fechas | Consultar informe, cortes y páginas | Sumar antes de paginar y respetar fechas | Cortes separados y conciliación de caja superaron aserciones | PASS | PHP | OperacionComercialTest |

### G Rotación e historial

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| G01 | Suspensión doble | A con dos recibos, una pestaña sin red | Suspender dos veces y reconectar | Invalidar acceso, conservar historial | 401, ambas pestañas al Login, mismo vendedor y dos recibos | PASS | UI | dinero.json |
| G02 | Reasignación | A suspendida | Retirar, conceder a B, reactivar A | No transferir venta ni permiso anterior | 404 para B y para A sin asignación. Total global intacto. Misma cuenta tras reactivación | PASS | API | dinero.json |
| G03 | Cambio de rol | B con ventas | Cambiar a Colaborador, restituir y retirar nuevamente | Revocar sesión y mantener identidad | 401, después 403 sin rol y 404 tras restitución sin asignación | PASS | API | retiro.json |
| G04 | Historia consultable | B con nombre actualizado | Filtrar por Arce y cuenta, abrir recibos y limpiar | Encontrar autor aunque ya no venda | 28 ventas en dos páginas, consulta por Administración y Finanzas | PASS | UI | retirado-390-light.png |
| G05 | Acciones | Cuenta 95 | Abrir actividad por cuenta | Incluir acciones y operaciones sobre la cuenta | 52 entradas, cambios de rol y retiro de asignación visibles | PASS | UI | actividad-admin.png |
| G06 | Relaciones | Datos QA | Consultar claves foráneas y verificar tras rotación | No perder referencias | 14 relaciones RESTRICT en cinco tablas examinadas | PASS | SQL | medicion.json |
| G07 | Roles externos | Venta con recibo | Pedir historial y ficha con roles Institución y Graduando | 403 sin datos | Ambos bloqueados en los dos recursos | PASS | PHP | HistorialVendedorTest |

### H PWA y conectividad

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| H01 | Desarrollo | Vite 5199 | Entrar y desconectar | Sin registro de producción | 0 workers, API y aviso offline activos | PASS | UI | dev.json |
| H02 | Identidad de la aplicación | Compilación local 5198 | Inspeccionar manifest y worker | Scope raíz y caché pública | Standalone, 192 y 512, pantalla pública e iconos con manifest | PASS | UI | pwa.json |
| H03 | Privacidad | Sesión con copia | Revisar IndexedDB, Local y Session Storage y cerrar offline | Sin respuestas privadas en caché ni secretos en cola | 24 h, copia retirada al salir, cola aislada al cambiar cuenta | PASS | UI | pwa.json |
| H04 | Sin servidor | Red disponible | Interrumpir origen QA, restituirlo | Diferenciar servicio y red | Servidor no disponible y recuperación | PASS | UI | servicio.png |
| H05 | Vigencia | Copia guardada | Desconectar y adelantar reloj 25 h | No usar datos vencidos | Aviso de vencimiento | PASS | Emulación | vencida.png |
| H06 | Inicio en frío | Origen inaccesible | Abrir ventas y perfil con parámetros | Solo pantalla pública | Ventas y perfil sin información privada | PASS | UI | perfil-frio.png |
| H07 | Actualización | Ocho operaciones | Pasar de SW 3 a 4 | Conservar UUID y sustituir caché | Ocho iguales y solo caché pública 4 | PASS | UI | actualizacion.json |
| H08 | Reinicio real | Cola de 12 entradas | Salir, cerrar Chrome y reiniciar el perfil | Conservar UUID, tipo y estado | 12 coincidencias, dos borradores y un conflicto | PASS | UI | reinicio.json |
| H09 | Web Locks | Bloqueo no disponible | Intentar envío | No preparar ni enviar | Prueba Node de protección superada | PASS | Node | operaciones-vendedor.mjs |
| H10 | Instalación y apertura autónoma | Chrome con ventana o dispositivo | Sin instalar en el equipo del titular | Comprobar icono y apertura standalone | Se verificó manifest y worker en navegador, instalación pendiente | NOT TESTED | Externo | pwa.json |
| H11 | Android real | Equipo y HTTPS | Pendiente de dispositivo | Recorrido físico completo | Solo emulación en Chrome | BLOCKED | Físico | movil-offline.png |
| H12 | iOS real | Equipo y HTTPS | Pendiente de dispositivo | Safari y pantalla de inicio | Sin Safari físico | BLOCKED | Físico | ME-PWA.md |

### I Diseño visual y adaptación

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| I01 | Anchos y temas | Aplicación ejecutándose | Cambiar viewport y preferencia | Tema correcto, ancho sin desborde y diálogos presentes | Resultados individuales y capturas en el índice. Casos intermedios separados de repeticiones | PASS | Emulación | matriz-aceptar.mjs.json |
| I02 | Inspección visual | Claro móvil y oscuro escritorio | Comparar jerarquía, tarjetas, importes y acciones | Información legible en las vistas principales | Se corrigieron partición del precio y estados de error obsoletos | PASS | Visual | aceptacion-390-light.png |
| I03 | Texto grande | 320 px | Aumentar fuente raíz al 200 % | Sin desplazamiento horizontal | Documento 305 px en panel, nueva venta y detalle, antes 389 en detalle | PASS | Emulación | detalle-zoom.png |
| I04 | Orientación | Panel abierto en móvil | Rotar y abrir conectividad | Contenido desplazable | 251 px visibles, contenido 344, desplazamiento automático | PASS | Emulación | pwa.json |

### J Accesibilidad

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| J01 | Contraste | Panel con dos temas | Medir enlace, cifra y acción | Al menos 4,5 a 1 | Claro 5,49 / 17,76 / 5,28 y oscuro 10,36 / 14,73 / 10,67 | PASS | UI | cierre.json |
| J02 | Teclado | Menú, fichas y confirmación | Tab, Enter, Espacio y Escape | Operación y retorno del foco | Retorno a Menú de cuenta y Registrar venta | PASS | UI | ultima.json |
| J03 | Nombres | Popover y controles | Consultar árbol accesible | Diálogo identificado | Nombre de conectividad disponible en la repetición | PASS | UI | matriz-pwa.mjs.json |
| J04 | Errores | Abono vacío | Revisar, completar y comprobar aria-invalid | Error asociado y retirada al corregir | Sin marcas inválidas residuales | PASS | UI | abono-corregido.png |
| J05 | Objetivos táctiles | Cambio inicial y aviso | Medir controles y revisar pseudoelementos | Acción a 44 px | Botones a 44, aviso con área ampliada. No se certificó todo el producto | PASS | UI | cambio-final-390-light.png |
| J06 | Lectores y teclado móvil | Dispositivos y tecnologías asistivas | Sin VoiceOver ni TalkBack | Lectura, foco y teclado nativo | Pendiente físico, sin certificación WCAG | NOT TESTED | Físico | ME-PWA.md |

### K Facilidad de uso

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| K01 | Primer ingreso | Clave temporal | Llenar dos campos y enviar | Guía de cambio | Obligación visible, sin navegación privada anticipada | PASS | UI | cambio-final-390-light.png |
| K02 | Cambiar clave | Cambio obligatorio | Completar tres campos, guardar y reingresar | Explicar el nuevo inicio | Nueva sesión obligatoria y clave anterior inválida | PASS | UI | vacio-390-light.png |
| K03 | Próxima ceremonia | Panel | Leer tarjeta y abrir ceremonia | Fecha y sede directas | Visible sin pedir identificadores | PASS | UI | panel-final-390-light.png |
| K04 | Graduando | Mis graduandos | Buscar y atender | Distinguir homónimos | Ceremonia e inscripción distinguen coincidencias | PASS | UI | graduandos-390-light.png |
| K05 | Paquete | Catálogo | Buscar por referencia y seleccionar | Mantener graduando | Selección contextual preservada | PASS | UI | ultima.json |
| K06 | Componentes | Tarjeta | Abrir ficha y volver | Ver cantidades y precio | Dos componentes visibles y retorno con Escape | PASS | UI | detalle-catalogo-390-light.png |
| K07 | Vender | Selección completa | Registrar y confirmar | Evitar altas accidentales | Se conserva la segunda decisión y la cancelación | PASS | UI | confirmacion-390-light.png |
| K08 | Resultado | Venta aceptada | Leer detalle automático | Reconocer persistencia | Resultado y recibos en la misma ficha | PASS | UI | resultado-final-390-light.png |
| K09 | Abonar | Venta con máximo | Abrir, diligenciar cuatro campos, revisar y confirmar | Corregir sin perder contexto | Errores en campo y revisión con serie, importe y medio | PASS | UI | revisar-abono-final-390-light.png |
| K10 | Diferenciar recaudo | Recibos mixtos | Leer estados | Evitar confundir registro y confirmación | Etiquetas y fechas distintas | PASS | UI | aceptacion-390-light.png |
| K11 | Venta anterior | Ventas y recibos | Filtrar y consultar | Identificar registro | Listado con fecha, graduando, importe y referencia corta | PASS | UI | historial-final-390-light.png |
| K12 | Saldo | Detalle | Comparar dos cifras | Evitar sobreabono | 250.000 por recaudar y 200.000 disponibles | PASS | UI | aceptacion-390-light.png |
| K13 | Guardar sin red | Copia vigente | Guardar borrador | Identificar provisionalidad | Último precio conocido y consulta de pendientes | PASS | UI | offline-final-390-light.png |
| K14 | Recuperar | Respuesta desconocida | Abrir pendientes y recuperar | Evitar repetir intención | UUID original y misma operación tras recuperar acceso | PASS | UI | perdida.json |
| K15 | Conflicto | Cambio de precio | Revisar y volver a confirmar | Requerir decisión informada | Se conserva el intento previo y su abono asociado | PASS | UI | conflicto-390-light.png |
| K16 | Mi perfil | Menú de cuenta | Ver perfil y volver | Conservar identidad | Información y seguridad disponibles | PASS | UI | perfil-390-light.png |
| K17 | Cerrar sesión | Panel | Abrir cuenta y salir | Proteger datos | Login y aislamiento de copia | PASS | UI | lenta.json |
| K18 | Uso por el propietario | Candidato disponible | Recorrido propuesto de 20 minutos | Validación funcional y estética | Simulación técnica completada, juicio humano pendiente | NOT TESTED | Externo | index.html |

### L Integración y regresión

| ID | Requisito | Precondición | Acción | Esperado | Observado | Estado | Entorno | Evidencia |
|---|---|---|---|---|---|---|---|---|
| L01 | Administrador | Sesión QA | Abrir panel, eventos, paquetes, asignaciones, cuentas, reportes y resumen | Mantener navegación | Títulos esperados y sin alertas de error en la muestra, perfil y cierre en repetición | PASS | UI | regresion.json |
| L02 | Volumen | 28 ventas retiradas | Comparar página 1 y 2 del controlador | Consultas independientes del número de filas | Cinco consultas en ambas, con 25 y 3 ventas | PASS | SQL | medicion.json |
| L03 | Regresión | MySQL aislado | Ejecutar suites por grupos de aislamiento | Sin fallos en los grupos válidos | 18 generales, 160 transaccionales y 5 concurrentes | PASS | PHP | pruebas.html |
| L04 | Exportación | Contrato existente | Ejecutar pruebas automatizadas de Excel y cola | Archivo seguro y aislamiento | Prueba Node superada, sin abrir Excel manualmente | PASS | Node | excel-y-cola.mjs |
| L05 | Circuito completo | Datos de QA preparados | Combinar pruebas de alta y vinculación con operación integrada | Relaciones autorizadas y persistencia | Suites de vínculo y comercial independientes. No se reconstruyó cada alta previa en una sesión de navegador | PASS | PHP | pruebas.html |
| L06 | Combinatoria de estados | Todas las vistas | Sin cruce exhaustivo de cada excepción por pantalla | Cada estado en cada vista | Se muestrearon límites, vacío, lentitud, corte y conflictos. Faltan respuesta malformada y todos los cruces por vista | NOT TESTED | UI | index.html |

## Aceptación local en 20 minutos

Ejecutar en PowerShell 7 desde la raíz `pwsh -File .\qa.local\ven07\revisar.ps1`. El script usa `aceptacion.ps1` para recuperar servicios ausentes, verifica el esquema de QA y abre Chrome con el perfil aislado que contiene los borradores. El origen es http://127.0.0.1:5198/ y el estado está en http://127.0.0.1:5198/api/salud. Otra instalación u otro puerto no comparten la cola. Si el origen no corresponde al ambiente indicado, detener la revisión. No ingresar datos reales.

1. **Minutos 0–3.** Usar la cuenta activa identificada en la entrega. Cambiar tema y revisar próxima ceremonia, graduandos e inscripciones. Abrir el indicador de conexión y comprobar la vigencia. Las fechas dependen del día de revisión.
2. **Minutos 3–6.** Ir a Mis graduandos, buscar Morales, contrastar inscripciones, elegir una y seleccionar VEN07-01. Verificar componentes y precio de 350.000. Abrir la revisión y cancelar para preservar los ejemplos.
3. **Minutos 6–10.** Abrir Ventas y recibos y la venta b8bf82d9. Comprobar serie 00710, recibos 00061 y 00062, registrados 150.000, confirmados 100.000, por verificar 50.000, saldo 250.000 y máximo 200.000. Intentar revisar 200.001 y cancelar. Comparar con la venta pagada da72752a.
4. **Minutos 10–13.** Abrir Operaciones pendientes. Filtrar borradores y conflictos, revisar la venta local y volver sin confirmar. Verificar que la cifra oficial no cambie. Para repetir sin conexión, usar solo el modo offline de la pestaña con copia vigente y restaurarlo al terminar.
5. **Minutos 13–17.** Salir y entrar como Administración. En Cuentas internas buscar Samuel Arce QA y abrir Registro de actividad. En Resumen Financiero, Ventas y recibos, filtrar cuenta 95. Comprobar las dos páginas, la etiqueta Sin rol Vendedor y fechas y autores de recibos. Limpiar el filtro. Este filtro no modifica indicadores globales.
6. **Minutos 17–20.** Entrar como Finanzas, filtrar cuenta 94 y comparar la ficha parcial. Para conservar el ejemplo no confirmar el segundo recibo. Cerrar y entrar con la cuenta sin asignaciones. Debe aparecer el estado vacío sin la cola de otra persona.

Las credenciales se consultan únicamente en el equipo de QA mediante el procedimiento privado de la entrega. No se publican en este archivo.

### Aceptación física pendiente

En un origen HTTPS de QA autorizado y accesible desde cada equipo, verificar manifest, iconos y alcance. En Android usar Chrome e Instalar aplicación. En iOS usar Safari, Compartir y Agregar a pantalla de inicio. Abrir desde el icono y comprobar presentación, navegación Atrás, rotación, teclado, foco, lector de pantalla y áreas seguras. Preparar la copia de la cuenta ficticia, desconectar solo el equipo de prueba, guardar venta y abono provisional y comprobar que no modifican recaudo. Cerrar y abrir en frío sin red, esperar la pantalla pública, reconectar, autenticar y revisar la operación por UUID. Confirmar una vez, contrastar con servidor, repetir con cambio de precio y retirar autorización desde otra sesión. Cerrar sesión y comprobar aislamiento con una segunda cuenta. Registrar modelo, versión, origen, resultado y capturas sin credenciales. El loopback de la computadora no sirve como origen del teléfono.

## Propuesta de PR hacia develop

**Título propuesto** · Cerrar el flujo de Vendedor y preservar la autoría comercial durante la rotación.

**Descripción** · Amplía consultas y actividad existentes con autoría histórica para Administración y Finanzas según permisos. Refuerza la validación de sesión en escrituras, conserva la entrada del abono cuando cambia la red, corrige el arranque público del perfil y ajusta legibilidad, interacción y mensajes. Sin cambios de esquema, dependencias ni habilitación de producción.

**Plan de pruebas** · Revisar permisos y la proyección histórica con cuentas activas, suspendidas, sin rol y externas. Repetir A–G en MySQL aislado y la conciliación anterior. Probar H–K en el navegador y completar las pruebas físicas pendientes. Verificar Login, panel administrativo y reportes según L. Repetir las suites con separación de concurrencia, Node, tipos, lint, build, Pint y diff. Adjuntar solo evidencia sintética revisada y registrar por separado la aceptación del propietario.

**Decisiones abiertas** · Ernesto debe precisar el acceso de ambos vendedores tras la reasignación y quién puede seguir abonando, las ventas múltiples, el tratamiento de cancelaciones posteriores y las reglas finales de medios y correcciones. Se conserva la política restrictiva vigente y la separación entre registro y confirmación. El PR, merge y despliegue requieren autorización posterior.
