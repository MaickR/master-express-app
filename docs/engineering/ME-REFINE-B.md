# Checkpoint ME-REFINE-B

## Preflight

**PASS.** Worktree de Gestión de Gastos, rama `feat/admin-maestro-final`, base publicada `a1e080ab22de11144cf20397f1c1922dd4c7afa5` verificada con `git ls-remote`. El worktree ya contenía once cambios de ME-REFINE-A. Se preservaron las rutas de esa fase y sus documentos. Las modificaciones de ME-REFINE-B se limitan al código, contratos y pruebas de las vistas revisadas y a este checkpoint.

QA usa los puertos web 5189, API 8018 y MySQL 3338. La evidencia, los perfiles temporales de Chrome, el datadir sintético y el build se guardan en `E:\Codex-QA\ME-REFINE-B`. Se reaprovecha la evidencia previa de 448 muestras para los componentes que conservan su interfaz. La raíz protegida `E:\CodexQA` y sus respaldos quedan reservados para aceptación persistente.

## Contratos verificados en implementación

| Área | Comportamiento |
| --- | --- |
| Cuentas internas | Editar cuenta permite modificar el nombre o solicitar un cambio de correo. Administrar acceso reúne reemplazo de rol, recuperación, clave temporal, suspensión y revocación. Registro de actividad abre un diálogo con el historial de esa cuenta. El listado usa filtros automáticos y fechas de Colombia con paginación en Laravel. |
| Cambio de correo | Administrador autorizado solicita el cambio para una cuenta interna ajena, con acceso vigente y sin contraseña temporal pendiente. La propuesta no cambia la cuenta. Laravel manda un código al buzón vigente y vincula la autorización al destino, titular y versión de sesión. El titular confirma con su sesión, contraseña vigente y ese código para recibir el OTP del nuevo buzón. Solo la segunda verificación actualiza el correo, conserva el identificador, registra auditoría, borra la recuperación anterior y revoca las sesiones. Laravel mantiene la unicidad con validación y restricción de base. |
| Cuenta principal | Conserva el flujo propio de Mi perfil con contraseña y código del buzón nuevo. La operación administrativa permanece prohibida y los atributos protegidos conservan las reglas vigentes. |
| Perfil y roles | Administrador, Colaborador, Finanzas y la consulta comercial existente de Vendedor usan Mi perfil. El retorno usa el panel habilitado de origen. Con varios roles y sin origen válido, se ofrece la selección de panel. Graduando e Institución conservan sus perfiles autorizados. Inventario se mantiene pendiente de acceso. |
| Actividad | Usa registros persistidos y paginación de 25 en Laravel. El rol al momento se muestra cuando el contrato de escritura identifica un rol exigido. En otros casos se muestra el rol actual disponible. Los filtros usan la misma precedencia que la ficha. El nombre visible se consulta de la cuenta del actor. Los pagos de gastos se muestran una vez, desde su registro de confirmación. |
| Eventos | El detalle separa datos del evento y de la ceremonia. Conserva dos tarjetas en escritorio y selector compacto móvil. El selector de escritorio queda a la derecha. Solo el nombre y la hora se editan por ceremonia. Los programas y graduandos vinculados se derivan de inscripciones en Laravel. |
| Paquetes | Desactivar cambia la disponibilidad. Retirar comprueba referencias de ventas y conserva las operaciones históricas. Ambos usan el estado inactivo y son recuperables mediante Activar. El modelo vigente no tiene un estado de eliminación recuperable diferenciado. Se requiere aprobar esa regla y su esquema si se quiere distinguir ambos estados. |
| Panel | Solicitudes abre Pendientes, Vinculación abre Sin vínculo activo y Eventos abre Próximo. Las ventas con saldo se filtran por saldo confirmado mayor que cero. La consulta de abonos filtra ventas con recibos por confirmar y el detalle muestra esos recibos. El indicador de conexión permanece junto al tema y explica la copia disponible cuando se autoriza para Administrador. |
| Vinculación y asignaciones | La inscripción identifica la participación en una ceremonia. El vínculo de cuenta habilita la consulta de un registro. La asignación comercial selecciona la inscripción y el vendedor. Las confirmaciones identifican principalmente a las personas y la programación, con referencias secundarias cuando ayudan a distinguir eventos o ceremonias. |

### Para roles futuros

- Reutilizar `CampoContrasena` para visibilidad y autocompletado. Reutilizar `CampoImporte` con importe entero y volver a validar rango y precisión en Laravel.
- Reutilizar `ConfirmacionAccion` o los diálogos accesibles existentes para cambios de acceso y operaciones sensibles. Verificar foco inicial, Escape, regreso al activador y acciones táctiles con nombre accesible. Las ayudas breves de escritorio deben estar disponibles por teclado. En toque, mantener comprensible y ejecutable la acción sin depender del tooltip.
- Usar filtros automáticos y paginación autoritativa en Laravel. Interpretar límites de calendario en Colombia. Presentar fechas y horas con `fechaColombiana` y `horaColombiana`.
- Integrar `IndicadorConexion` junto a `SelectorTema`. La copia local y la escritura sin conexión dependen de los permisos vigentes para cada rol. Dar acceso a Mi perfil únicamente mediante la autorización existente y conservar el origen validado del panel.
- Registrar el actor al escribir. Al consultar, identificar un rol histórico solo con evidencia de la operación. Identificar expresamente los roles actuales si son la única fuente disponible.
- La búsqueda de `alert`, `confirm` y `prompt` no encontró diálogos nativos en las rutas activas del Administrador. Los encontrados pertenecen al registro del Colaborador y a vistas de gestión heredadas que el Administrador actual no monta.

### Decisiones y límites

- Conservar las [preguntas para Ernesto](../product/ME-PREGUNTAS-ERNESTO.md) sobre lugar, responsable, previsión y observaciones de cada ceremonia. El máximo sigue en seis.
- Las cuentas internas suspendidas, con cambio inicial pendiente o sin control del correo vigente requieren resolver su acceso o validar un procedimiento específico antes de un cambio administrativo de dirección.
- Se conserva el mecanismo de recuperación de paquetes vigente. La eliminación física de paquetes con historial queda excluida.
- No se agregó una migración. La operación de QA usa buzones ficticios y transporte `array`. Las verificaciones de entrega a buzones reales y el cierre humano siguen sujetos a la disponibilidad del entorno y del perfil autorizado.

## QA focalizada

La copia candidata se construyó desde el árbol publicado y las 33 rutas de esta fase, con las dependencias instaladas copiadas a E:. Ese recorte excluye los cambios locales de ME-REFINE-A.

| Verificación | Comando o alcance | Resultado |
| --- | --- | --- |
| PHPUnit | `node E:/Codex-QA/ME-REFINE-B/ejecutor.mjs --admin-final --servir --automatizado --chrome --solo-chrome --refine-b-phpunit --iterar`. La selección ejecuta `SesionTest`, `OperacionComercialTest`, `EventosTest`, `PaquetesTest`, `VinculacionGraduandosTest` e `IdentidadSinExposicionTest` en MySQL 3338. | **PASS** · 57 pruebas y 1.646 aserciones en la copia candidata. |
| Chrome | Chrome local con Playwright, transporte de correo array y datos ficticios. Flujos mediante ejecutor aislado y repeticiones focalizadas con el comando interactivo chrome. | **PASS** · Flujos operativos y 36 muestras sin desbordamientos ni excepciones en la matriz final. |
| TypeScript | `npm.cmd run typecheck` en la copia candidata. | **PASS** |
| ESLint | `node node_modules/eslint/bin/eslint.js --quiet` con las rutas frontend de esta fase. | **PASS** |
| Pint | `php vendor/bin/pint --test` con los PHP modificados y agregados, sin plantillas Blade. Las plantillas se ejercitaron con el transporte de pruebas. | **PASS** |
| Build | `npm.cmd run build -- --outDir E:/Codex-QA/ME-REFINE-B/build-entrega`. | **PASS**. Avisos heredados por Base44 sin ID en el build local y datos de navegadores desactualizados. |
| Aceptación persistente | `scripts/aceptacion-local.ps1 -SoloComprobar` y comprobaciones HTTP de 5188 y 8008. | **PASS** por lectura. El iniciador verificó MySQL 3328, su esquema registrado y la cuenta principal activa con rol Administrador. Los dos servicios respondieron HTTP 200. |

La primera pasada de PHPUnit mostró que el bit de identidad principal se guarda como `NULL` para cuentas ordinarias y que el nuevo endpoint necesitaba actualizar la lista explícita de rutas autorizadas. Se corrigieron ambos puntos. La preparación del primer Chrome falló al omitir `sede_nombre` del dato institucional ficticio. La preparación de QA ahora entrega explícitamente el valor vacío que admite el esquema vigente. Chrome también encontró un aviso de retiro que se enviaba a un proveedor de notificaciones que el panel no monta. Eventos y Paquetes ahora confirman sus operaciones con estados accesibles en el módulo. La repetición verificó el cierre con Escape y el retiro con reactivación y ventas conservadas.

## Archivos de esta fase

- `apps/api/app/Actions` contiene `CorreoInterno.php`.
- `apps/api/app/Http/Controllers` contiene `ActividadAdministrativaController.php`, `AsignacionesComercialesController.php`, `ComercialController.php`, `CuentasInternasController.php`, `MiPerfilController.php`.
- `apps/api/app/Http/Requests` contiene `CambiarCorreoPropio.php`, `OperacionDeCuenta.php`.
- `apps/api/app/Jobs` contiene `EnviarCodigoDeRegistro.php`.
- `apps/api/resources/views/correo` contiene `verificacion-texto.blade.php`, `verificacion.blade.php`.
- `apps/api/routes` contiene `api.php`.
- `apps/api/tests/Feature` contiene `IdentidadSinExposicionTest.php`.
- `apps/api/tests/MySql` contiene `OperacionComercialTest.php`, `SesionTest.php`.
- `apps/web/src/app` contiene `App.tsx`, `pages.config.ts`.
- `apps/web/src/features/ceremonias` contiene `GestionEventos.jsx`.
- `apps/web/src/features/finanzas` contiene `ResumenFinanciero.jsx`.
- `apps/web/src/features/paneles` contiene `AdminDashboard.jsx`, `VinculacionGraduandos.jsx`.
- `apps/web/src/features/personal` contiene `GestionCuentasInternas.tsx`, `cliente-personal.ts`, `correo-mi-perfil.tsx`, `mi-perfil.tsx`, `registro-actividad.jsx`.
- `apps/web/src/features/ventas` contiene `GestionPrecios.jsx`, `asignaciones-comerciales.jsx`, `consulta-comercial.jsx`.
- `apps/web/src/shared/components` contiene `PanelOperativo.jsx`, `indicador-conexion.jsx`.
- `apps/api/app/Actions/Autenticacion` contiene `CorreoVigente.php`.


## Verificación final

- **PASS Chrome en los flujos afectados.** Panel con sus cinco destinos y filtros, copia administrativa offline, actividad paginada, confirmación de los dos buzones ficticios, retornos de perfil por rol, alta y edición individual de ceremonias, datos derivados de Laravel, selección y confirmación de asignaciones, filtros y retiro recuperable de Paquetes. La revisión de vinculación incluye el filtro desde el panel y la suite de Laravel autorizada.
- **PASS Chrome en la matriz focalizada.** 390, 768 y 1440 px en Claro y Oscuro para Cuentas internas, Actividad, detalle de evento, Paquetes, Asignaciones y Mi perfil. Se comprobó la cuadrícula de Eventos, la posición del selector, el activador del tema, las ayudas de Paquetes por teclado y el acceso táctil al control. Se reutilizó la evidencia anterior para los demás componentes.
- **PASS integridad del candidato.** Los 32 archivos de código y pruebas coinciden por SHA-256 con la copia evaluada. Se verificaron el índice, las exclusiones y git diff --check. Los once cambios previos de ME-REFINE-A quedan fuera del commit. Se conservó la evidencia en E: sin eliminar artefactos anteriores y se apagaron exclusivamente los servicios de QA.
- **NOT TESTED** recepción en buzones reales y validación física en teléfonos o tabletas. Los OTP se procesaron con el transporte array y el ingreso de la cuenta principal en aceptación se reservó al titular.

**GO técnico** para publicar el commit de ME-REFINE-B en la rama de trabajo. Las decisiones comerciales pendientes y la aceptación humana siguen abiertas.
