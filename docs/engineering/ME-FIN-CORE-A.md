# ME-FIN-CORE A · Gastos e integridad monetaria

## Alcance y decisión

La rama parte de `origin/develop` en `bd347b7`, squash de ME-REG-QA. Gastos queda deshabilitado por defecto con `ME_GASTOS_HABILITADOS=false`. La API exige MySQL y las dos tablas antes de operar. No se ejecutó la migración financiera en la aceptación ni se importaron filas de Base44. Las operaciones y portales de ventas, recaudo y contabilidad quedan fuera de esta fase.

## ME-REG-QA en aceptación

El árbol de `bd347b7` coincide con `41a2bc8`. Se aplicó ese delta en una copia de `87f4387`; conservó los cambios de Paquetes y Graduandos. En esa copia, PHPUnit sobre MySQL 3376 pasó 96 pruebas y 2.274 aserciones en registro institucional, decisiones, registro y gestión de graduandos, programación, eventos, Paquetes y cuentas internas. Se reiniciaron solo web y API desde esa copia. Web 5188, API 8008 y MySQL 3328 se verificaron con el arranque persistente. La comprobación de identidad conservó la cuenta principal 27 activa, Administrador. Los procesos de prueba y los de aceptación utilizaron bases distintas.

El arranque habitual usa `testing`, `array` y cola `database`. El perfil real privado se preparó como un overlay DPAPI del usuario Windows sobre la configuración persistente. Usa `local`, lista con un único destino autorizado, Resend con SMTP TLS implícito en 465 y Sandbox activo. La comprobación pasiva validó transportes y restricciones. La cola institucional tiene tres OTP fuera de vigencia según `DesafioDeCorreo::vigente`, cero reservados, vigentes, fallidos y trabajos de otro tipo. La regla del trabajador descarta emisiones vencidas o reemplazadas antes de enviar. Los tres trabajos siguen en la cola sin reenviar. La aceptación conserva `array`, el perfil real quedó apagado y no se inició ningún trabajador de correo ni se repitió el OTP confirmado en ME-REG-QA.

El iniciador privado `Iniciar-ME-REG-QA.ps1` usa el perfil habitual por defecto. Para una activación futura autorizada, el inicio explícito con `-ReiniciarWebApi -PerfilCorreoReal` conserva MySQL 3328, comprueba el overlay y exige que la cola histórica carezca de OTP vigentes y otros trabajos. El inicio deja el trabajador detenido. Para procesar únicamente un envío autorizado, volver a auditar la cola en el mismo perfil y ejecutar un trabajador limitado a `php artisan queue:work database --queue=registro-institucion --stop-when-empty`. Volver a iniciar con el perfil habitual al terminar. Las claves y el destinatario se conservan fuera del repositorio.

## Diagnóstico de Base44

| Consumidor anterior | Origen y operación |
| --- | --- |
| Gastos | `Gasto.list('-fecha')`, suma en memoria con `s + (valor || 0)`. Alta y edición con `Number`, borrado físico desde la interfaz. |
| Panel Principal y Recomendaciones | `Gasto.list()` sin orden explícito del módulo. El Panel restaba el total a `Graduando.valor_total`, y Recomendaciones lo comparaba con esa suma. |
| Resumen Financiero | Consultas independientes de `Gasto` y `Graduando`. Restaba gastos de `Graduando.abono`. |
| Reportes | Repetía la suma en React. Los filtros legados afectaban graduandos por evento/ceremonia, mientras el importe de gastos quedaba global. |

La entidad `Gasto` de Base44 declara `valor` como número en COP y contiene `tipo_gasto`, `descripcion` y `fecha`. Carece de relación comercial a evento o ceremonia y de estado de pago. La lectura local de demostración también conserva el tipo de cada valor y aplica su propio orden por defecto. V1 contempla gastos y ME-OPS2B establece pesos enteros para Paquetes. Se adoptaron pesos enteros para los gastos ordinarios nuevos. En el checkout no se encontró una copia del plan maestro con una regla adicional ni un extracto histórico de `Gasto`.

**PASS reproducción sintética.** Con `["5641","654","165"]`, la reducción produce el texto `05641654165`, que el formateador muestra como $5.641.654.165, aunque la suma aritmética de esos tres pesos es $6.460. Una respuesta independiente con $5.641 de gastos y ningún abono produce -$5.641. El formato regional explica la presentación. La concatenación y las fuentes/fórmulas diferentes explican cómo pueden aparecer esos resultados. **BLOCKED atribución histórica exacta** hasta tener el valor bruto, el tipo, el identificador, el orden, el momento y el modo de datos de ambas respuestas observadas. Los ejemplos sintéticos no establecen cuáles fueron esas filas.

## Contrato Laravel y reglas de negocio

Todas las rutas están bajo `/api/administracion/gastos`, con sesión web, CSRF en escrituras, Policy de Administrador habilitado y respuestas privadas `no-store`. El módulo no habilita los portales de Finanzas ni de Vendedor.

| Operación | Ruta y resultado |
| --- | --- |
| Listar | `GET /` devuelve 25 filas, página, última página, conteo y totales general/filtrado. |
| Consultar | `GET /{gasto}` devuelve el recurso por UUID estable. |
| Total | `GET /total` devuelve el par de totales. Admite los mismos filtros cuando la consulta los necesita. |
| Opciones | `GET /opciones` devuelve instituciones, eventos con ceremonias y categorías registradas. |
| Crear | `POST /` devuelve 201 con el nuevo gasto. |
| Editar | `POST /{gasto}` exige revisión y devuelve la siguiente versión. |
| Anular | `POST /{gasto}/anulacion` exige revisión y motivo. Conserva estado, importe y referencia. |

Se guardan concepto, categoría, descripción opcional, fecha, importe, responsable inicial y revisión. Evento directo y ceremonia son excluyentes en persistencia. Con ceremonia, el evento y la institución se derivan de ella. Con evento directo, la institución se deriva del evento. Sin relación, el gasto es general. La API valida pertenencia cuando recibe evento y ceremonia y rechaza atributos de institución, estado o responsable enviados por el cliente.

`importe_cop` acepta un entero JSON o una cadena ASCII canónica entre 1 y 9.223.372.036.854.775.807 COP por gasto. Rechaza cero, signos, fracciones, exponentes, separadores, espacios, desbordamientos y tipos incompatibles. MySQL aplica `CHECK` al importe y la exclusividad de relaciones. El importe y los totales se devuelven como cadenas decimales. Laravel usa `SUM` decimal exacta de MySQL y React formatea el resultado con `BigInt` e `Intl.NumberFormat('es-CO')`. Los resultados negativos legítimos quedan disponibles para una fase futura con fuentes completas.

El patrón de auditoría transaccional de cuentas y vínculos se aplica en `auditoria_gastos` con actor, fecha, acción, motivo de anulación y versión resultante. El UUID de operación por actor y la huella del contenido recuperan el resultado original al reintentar. La reutilización con otros datos y las revisiones desactualizadas devuelven 409. Las escrituras bloquean la cuenta vigente y la fila de gasto cuando existe. La creación, edición y anulación son atómicas con la auditoría. No existe ruta de borrado físico.

## Consistencia y experiencia de uso

`registrados_cop` suma gastos vigentes. `anulados_cop` suma por separado el importe histórico de gastos anulados. El listado distingue ámbito general y filtrado. Los totales se calculan sobre el ámbito completo antes de paginar. El Panel, Resumen y la tarjeta general de Reportes usan el mismo contrato Laravel. Los reportes legados de graduandos quedan identificados como históricos, con sus propios filtros y sin combinar sus valores con Gastos. Se retiran del Panel las proyecciones basadas en la mezcla de graduandos y gastos. Pagos de gastos, ventas registradas, recaudos confirmados, cuentas por cobrar y resultado financiero definitivo quedan pendientes de datos válidos y procesos comerciales aprobados.

TanStack Query invalida el listado, opciones y total del actor al confirmar una mutación, revalida en foco y reconexión y descarta la caché sin observadores. La interfaz bloquea la escritura sin conexión y requiere una acción explícita si el usuario debe reintentar. Si el servidor pudo recibir un cambio, conserva la operación y sus datos para un reintento idempotente. Sin persistencia financiera offline. Quedan pendientes instalación PWA completa, Service Worker, almacenamiento privado, borradores persistentes y pruebas en dispositivos físicos según el contrato PWA.

## Migración, respaldo y conciliación

La migración `2026_11_28_000015_crear_gastos.php` incorpora `gastos`, `auditoria_gastos`, claves foráneas, restricciones monetarias y de cardinalidad. Su número evita superposición con las migraciones de Paquetes y Graduandos. Se aplicó sobre la base combinada aislada con las migraciones previas. Se respaldó un estado ficticio con `mysqldump --single-transaction --no-tablespaces` y se restauró en MySQL 3377. La restauración mostró siete gastos, nueve auditorías, 5.641.659.841 COP de suma sin exclusión de anulados y las dos restricciones de gastos. Se guardó también un respaldo lógico reciente de 3328 fuera de Git, cifrado con DPAPI y verificado byte a byte al descifrar en memoria. Se restauró desde memoria en MySQL 3379 sobre una ubicación EFS, separada de QA. Se verificaron la cuenta principal 27, las migraciones combinadas y que 000015 no forma parte de la aceptación. El proceso de restauración quedó detenido. Antes de aplicar a aceptación se requiere autorización específica y actualizar el respaldo si hay cambios. Para retirar la interfaz en un corte posterior, primero desactivar el flag y conservar las tablas y su historial.

Para conciliar, conservar intactos el extracto y sus metadatos (entidad, ID y fechas de extracción y registro, original de `valor` con tipo y unidad, tipo de gasto, descripción y fecha). Entregar por separado un mapa aprobado de relaciones Base44/Laravel y la política de identidad responsable para los históricos. Validar privacidad y acceder solo a los extractos autorizados. Preparar informe de duplicados, filas inválidas, decisiones de concepto/categoría y falta de referencias. Comparar conteos y sumas exactas por fecha, categoría y ámbito, documentar excepciones y resolverlas explícitamente. Pactar ventana con un único escritor, conciliación de delta y criterios de reversión antes de habilitar. La implementación no contiene importador ni equivalencias ficticias.

## Verificación y puntos de control

- **PASS preflight.** Preservados `45817c6`, `87f4387`, los worktrees previos y el trabajo local de Paquetes. Los cambios de Gastos se limitan a la rama independiente y los ensayos a rutas privadas.
- **PASS operaciones aisladas.** PHPUnit de Gastos cubre altas, edición, lectura, límites monetarios, campos ajenos al contrato, filtros combinados, paginación, totales, asociaciones, roles, auditoría, anulación y reintentos. La suite final de la rama, en MySQL 3378, pasó 95 pruebas y 2.361 aserciones. Una prueba independiente sobre dos procesos reales de Laravel confirma alta duplicada 201/201 para la misma operación, edición simultánea 200/409 y una sola auditoría por cambio confirmado.
- **PASS integración A.** La suite ampliada de 96 pruebas y 2.274 aserciones pasó en MySQL aislado. La primera preparación detectó una ruta de dependencias compartida y un catálogo de roles sin sembrar. Se aisló la carga de PHP y se sembró exclusivamente el catálogo sintético antes de repetir.
- **PASS Chrome.** Dos contextos de navegador con administradores ficticios verificaron altas, rechazos, edición, filtros, paginación, anulación, persistencia tras recargar y revalidación tras recuperar foco y red. Los importes coincidieron de forma exacta en Gastos, Panel Principal, Resumen y Reportes. La anulación esperó confirmación explícita. La matriz de 320, 390, 425, 768, 1024 y 1440 px en Claro, Oscuro y Sistema pasó 18 combinaciones, con toque emulado en móvil/tableta, foco de error, Tab, Escape y retorno al activador. El contraste de texto base sobre fondo del diálogo fue de al menos 16,26:1.
- **PASS** TypeScript, build Vite, ESLint focalizado, Pint focalizado y `git diff --check`. El primer guardado de evidencia Chrome falló por espacio insuficiente. Se recuperó espacio trasladando artefactos propios al volumen auxiliar y se repitió el recorrido completo.
- **FAIL heredado** ESLint global por seis imports sin uso en cuatro archivos ajenos a esta fase. ESLint focalizado cubre los archivos React/TypeScript tocados.
- **PASS infraestructura local.** La aceptación anterior sigue activa. No se aplicó 000015 en 3328. El perfil real de correo está preparado, validado y apagado.
- **NOT TESTED** dispositivos físicos, WCAG integral y entrega nueva por Resend. **BLOCKED** habilitación operativa de Gastos y cierre del resumen hasta la conciliación y las fuentes comerciales pendientes.

El informe final registra resultados de QA, evidencia y estado Git al cierre.
