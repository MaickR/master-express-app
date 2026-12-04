# ME-OPS2C · Integración con Paquetes y cierre de aceptación

## Preflight y checkpoint local

28 de noviembre de 2026. `origin/develop` avanzó a `5782030` (squash #27 de ME-OPS2C). Su árbol coincide con el commit `e24bfff` publicado en `feat/gestion-graduandos`; el worktree de esa fase permanece limpio y sin cambios.

**PASS.** Se preservaron los 20 archivos locales de ME-OPS2B en `45817c6` (`chore(paquetes): preservar checkpoint local de aceptación`), rama `feat/catalogo-paquetes`, con referencia recuperable `codex/checkpoint-ops2b-20261128`. El commit es exclusivamente local y excluye configuración privada, secretos, respaldos, dependencias y artefactos QA. El archivo original `RegistroGraduando.jsx` conserva íntegramente su cambio de Paquetes, aunque la ruta operativa nueva usa el consumidor Laravel aprobado en ME-OPS2C.

El ensayo se preparó en `C:/Users/Mike/Documents/Development/master-express-integracion-ops2bc`, rama local `codex/integracion-ops2bc`, partiendo del checkpoint y combinando `origin/develop`. No se modificaron `main` o `develop` locales; no se publicaron cambios de Paquetes. La aceptación continúa en el worktree original y conserva el nombre de su rama.

Las rutas escribibles se limitaron a la conciliación de archivos compartidos, sus pruebas focalizadas y este informe. Los cambios de los módulos aprobados se incorporan desde sus respectivos commits, sin reconstruirlos.

## Integración de archivos compartidos

**PASS.** Tres conflictos explícitos: `apps/api/config/cors.php`, `apps/api/routes/api.php` y `tests/qa-admin-core.mjs`. Se conservaron ambas familias de rutas, métodos y autorizaciones, y los modos anteriores de QA. CORS conserva los orígenes explícitos y agrega ambas familias sin comodines de origen. El ejecutor agrega `--integracion`, rechaza seleccionar múltiples suites y mantiene la prohibición de PHPUnit sobre 3328.

`apps/web/src/features/paneles/AdminDashboard.jsx` combinó sin conflicto textual. Se revisó el resultado: `GestionPrecios` recibe la identidad de sesión, `GestionGraduandos` conserva el mismo actor y el indicador de graduandos usa el total Laravel. Se mantuvieron las pantallas y acciones de Paquetes. La lista de rutas aprobadas de la prueba de exposición incluye ahora las cinco rutas de Paquetes, además de las rutas ya aprobadas de Graduandos.

Los dos archivos nuevos de pruebas son `tests/integracion-ops2bc-chrome.mjs` y `tests/soporte-integracion-ops2bc.php`. El soporte solo crea identidades y relaciones ficticias nuevas en MySQL 3338 o en 3328 con autorización explícita de integración por variables de proceso. No modifica usuarios previos ni utiliza la sesión de Ernesto. El recorrido inicia sesiones reales con contraseña sintética aleatoria, CSRF y Policies vigentes. No usa seeders ni PHPUnit en aceptación.

## Respaldo y migración

**PASS.** Perfil de conexión privado DPAPI verificado contra `testing`, conexión `mysql_pruebas`, puerto real 3328, esquema `masterexpress_control_test`, directorio de datos registrado y claves foráneas activas. Se confirmó 000013 aplicada, columnas `referencia`, `componentes` y `revision`, y habilitación de Paquetes.

Respaldo privado: `LOCALAPPDATA/MasterExpress/ops2c-integracion-20261128/antes-000014.sql.dpapi`. Cifrado con DPAPI `CurrentUser`; contraseña de conexión y datos del volcado solo pasan por memoria y stdin. SHA-256: `5A8CE4D3F9C68AC60D3DB550A590124340AF216B4F3F20F85F3B80D2DE2E8049`.

**PASS.** Se descifró y restauró en MySQL aislado 3348, dentro del directorio privado de esta ejecución. Se compararon las huellas de 15 tablas de dominio/identidad. Sobre el clon se ensayó exclusivamente `2026_11_28_000014_completar_graduandos_operativos.php` y volvieron a coincidir todas las huellas previas. La primera corrida se detuvo antes de migrar por una copia de dependencias aún incompleta; se conservó el respaldo, se restauró nuevamente en otro datadir aislado y el ensayo terminó satisfactoriamente. Los motores de restauración quedaron detenidos; no se borraron bases.

La comparación contempla columnas previas y los IDs existentes antes del trabajo; permite distinguir las filas sintéticas posteriores de modificaciones a los registros originales. Incluye `users`, roles, relaciones, eventos, ceremonias, inscripciones, graduandos y todos los campos del catálogo de paquetes. No publica correos, contraseñas, hashes de contraseña ni datos personales. Las tablas volátiles de sesión/caché/cola se conservan en el volcado, pero no se usan como condición de igualdad durante recorridos activos.

**PASS en aceptación.** Se aplicó únicamente 000014 con `php artisan migrate --database=mysql_pruebas --path=database/migrations/2026_11_28_000014_completar_graduandos_operativos.php --force --no-ansi`. La lista posterior de migraciones coincide exactamente con la lista previa más 000014; 000013 permanece aplicada. Las huellas previas volvieron a coincidir antes y después del recorrido y de su cierre.

Se habilitó `ME_GRADUANDOS_HABILITADOS=true` en el perfil privado DPAPI, conservando `ME_CATALOGO_PAQUETES_HABILITADO=true`. La aceptación avanzó mediante `git merge --ff-only codex/integracion-ops2bc` al commit local combinado `d8b3d28`. Se reiniciaron exclusivamente frontend/API con `scripts/aceptacion-local.ps1 -ReiniciarWebApi`. MySQL 3328 no se reinició. No se ejecutó una migración general, seeder ni PHPUnit en ese puerto.

## Backend y controles técnicos

**PASS.** `node tests/qa-admin-core.mjs --integracion --servir --automatizado --chrome --iterar`: MySQL nuevo 3338 y servicios aislados 5189/8018. Suite focalizada: Paquetes, núcleo de Graduandos, exposición de rutas y CORS. **17 pruebas, 399 aserciones**. No se repitieron las suites completas de concurrencia, identidad, OTP, correo o las matrices visuales previas de 48/72 muestras.

**PASS.** Typecheck y compilación combinados. ESLint focalizado en los archivos compartidos y el nuevo ejecutor. Pint en rutas, CORS, soporte PHP y comprobación de exposición. `git diff --check`. Vite conserva los avisos heredados de configuración Base44 y antigüedad de los datos Browserslist; no se instalaron dependencias para silenciarlos.

## Chrome y evidencia HTTP

**PASS aislado.** Chrome 158 confirmó HTTP 200 autenticado para `/api/administracion/paquetes`, `/api/graduandos`, `/api/eventos` y `/api/administracion/cuentas`. Comprobó edición de un paquete sintético, alta/consulta/edición de graduando, inscripción, vínculo por IDs, búsqueda, filtros combinados, paginación, indicador autoritativo, recarga, Colaborador fuera de ámbito 404, escritura institucional 403 y consulta exclusiva de la cuenta de Graduando. El paquete de prueba queda inactivo y el evento sintético se cancela conservando inscripciones.

Evidencia aislada: `C:/Users/Mike/AppData/Local/Temp/me-integracion-ops2bc-58YJhm/chrome/resultado-integracion.json`. **PASS.** El recorrido focalizado de navegación de ambos módulos a 320, 390 y 768 px en Claro y Oscuro completó 12 combinaciones sin desbordamientos. No constituye ensayo en dispositivos físicos ni evaluación integral WCAG.

## Estado y límites

**BLOCKED** para publicación de ME-OPS2B: conciliación histórica Base44 pendiente, sin cambios en ese bloqueo. No se importaron datos históricos, no se trabajó en OTP/Resend, Finanzas, Ventas, Producción ni PWA persistente. **NOT TESTED** dispositivos físicos y módulos excluidos.

## Cierre de aceptación

**GO para cerrar aceptación.** Paquetes y Graduandos funcionan simultáneamente en `http://127.0.0.1:5188/`, API 8008 y esquema persistente de MySQL 3328. El recorrido Chrome real sobre esa instancia, con cuatro roles sintéticos y sin usar credenciales del propietario, terminó **PASS**. Los cuatro endpoints administrativos consultados devolvieron 200. El catálogo mantuvo sus registros previos; los perfiles nuevos conservaron ceros iniciales, edición e inscripciones después de recargar. Las consultas institucionales y de Graduando respetaron el ámbito, y el Colaborador recibió 404 para el perfil ajeno. Se confirmó la ausencia de regresiones 503 en los módulos consultados.

**PASS móvil focalizado.** Ambos módulos se abrieron desde el menú móvil a 320, 390 y 768 px en Claro y Oscuro: 12 combinaciones, sin desbordamiento horizontal. La evidencia persistente está en `LOCALAPPDATA/MasterExpress/ops2c-integracion-20261128/qa-aceptacion/chrome/resultado-integracion.json` (`aceptacion=true`). Navegador: Chrome 158. El primer intento agotó la espera de `Page.navigate` mientras el acceso terminó de cargar; los servicios continuaban en 200. El recorrido focalizado se repitió sin cambiar límites ni protecciones y pasó completo. Las evidencias de iteración se conservan fuera de Git.

**PASS integridad y cierre de sesiones sintéticas.** Las huellas de las 15 tablas anteriores coinciden después de migrar, después del recorrido y después de cerrar sus cuentas. Incluyen todos los campos anteriores de las cuentas, roles y protección principal, las relaciones y el catálogo. `scripts/aceptacion-local.ps1 -SoloComprobar` confirmó la cuenta 27 activa, Administrador y principal, en el almacenamiento autorizado. No se modificaron su ID, correo, contraseña, roles o protección.

Se crearon exclusivamente datos ficticios de dos ejecuciones de navegador. Las ocho cuentas sintéticas nuevas quedaron suspendidas y sus sesiones revocadas mediante la acción existente. Sus dos eventos se cancelaron preservando ceremonias e inscripciones; el paquete sintético quedó inactivo y explícitamente identificado como no comercial. No se borraron históricos ni se alteraron registros anteriores. El cierre se limitó a los IDs registrados en los fixtures privados, verificando correos `example.invalid` y que ninguna cuenta fuera principal.

### Estado Git final

- `feat/catalogo-paquetes`, en el worktree original, contiene el checkpoint local `45817c6` y la integración local `d8b3d28`. El cierre documental se guarda también como commit exclusivamente local. No tiene publicación remota de esta rama.
- `codex/checkpoint-ops2b-20261128` conserva el árbol anterior recuperable. `codex/integracion-ops2bc`, en el worktree de ensayo, conserva el resultado combinado.
- `feat/gestion-graduandos` permanece en `e24bfff`, limpio, sin cambios adicionales; su publicación anterior coincide con el squash `5782030` incorporado por el propietario a `origin/develop`.
- Se revisaron los conflictos y el diff; los archivos propios de Paquetes fuera de los puntos compartidos coinciden con el checkpoint. No se usaron reset, clean ni stash. No se hicieron push, PR, merge de ramas protegidas o deploy.

### Límites y recuperación

**BLOCKED** la publicación de ME-OPS2B por conciliación Base44 pendiente. Este bloqueo no impide el GO de la aceptación combinada autorizado aquí. **NOT TESTED** dispositivos físicos, evaluación integral WCAG, OTP/Resend, módulos excluidos y PWA persistente.

El checkpoint y el respaldo DPAPI permiten recuperación revisable. Si posteriormente se requiere volver al código anterior, debe preservarse la migración aditiva y utilizarse el checkpoint local con revisión explícita; no se debe borrar la base ni ejecutar un rollback destructivo sobre los datos nuevos. Los motores QA 3338/3348 se detuvieron; la aceptación permanece disponible. No se inició otro módulo.
