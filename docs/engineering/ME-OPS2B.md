# ME-OPS2B · Catálogo comercial de paquetes

En ME-ADMIN-REFINEMENT, `POST /api/administracion/paquetes/{id}/retiro` exige la revisión vigente, comprueba referencias a ventas dentro de una transacción y deja el paquete inactivo, reactivable y con actor y revisión de la última modificación. Las ventas conservan sus instantáneas. El retiro utiliza el mismo estado de catálogo que la desactivación.

## Preflight y alcance

- **PASS** · El árbol inicial estaba limpio. `git fetch origin --prune` y `git merge --ff-only origin/develop` avanzaron `develop` de `1bb2597` a `f0658831fb7818dfa157cf6a333803bb89ef4139`. Esta base incorpora ME-ADMIN-CORE (#25) y ME-OPS2A (#26). Se creó `feat/catalogo-paquetes` desde ese SHA.
- **PASS** · Se comprobó la exclusión de archivos de entorno, dependencias y compilaciones. Las rutas de trabajo se limitan al catálogo Laravel y su integración de API, la pantalla administrativa, el QA focalizado y este documento.
- **BLOCKED** · El plan operativo trazable en Git está distribuido entre [alcance V1](../product/ME-SCOPE-V1.md), [dominio V1](../product/ME-DOMINIO-V1.md) y [ME-OPS2A](ME-OPS2A.md). La búsqueda en Git y GitHub no encontró un cruce con el código o la rama solicitados ni una fuente aprobada para productos, servicios y cantidades. Se requiere el modelo para cerrar esa parte de la fase.

## Fuentes y consumidores

| Consumidor | Fuente observada | Estado en ME-OPS2B |
| --- | --- | --- |
| Gestión de Paquetes del Administrador | Base44 `Configuracion` para los tres precios fijos y `PaquetePersonalizado` para nombre, descripción y precio. El adaptador de desarrollo guarda muestras por navegador. | Lee y escribe exclusivamente el catálogo Laravel sobre MySQL cuando está habilitado. El catálogo empieza vacío en un esquema nuevo. |
| Registro heredado de Colaborador | Base44 `Configuracion` y las claves `digital`, `fisico` y `fisico_digital`. El flujo está condicionado a un perfil operativo local. | Conserva su contrato heredado. Su transición requiere conciliar las claves y aprobar el consumo en servidor. |
| Consulta de graduandos, reportes, correo y exportación | Lee `paquete`, importe u otros campos del registro histórico heredado. | Las lecturas históricas conservan sus datos. |
| Ventas, Producción y Finanzas operativa | Los contratos de consumo del catálogo Laravel quedan pendientes. | La API de esta fase se limita a Administrador. |

La configuración heredada declara precios predeterminados de 50.000, 100.000 y 120.000 COP. El código antiguo mostraba esos valores aunque faltara configuración. Para habilitar el catálogo con datos comerciales se requiere revisar un extracto autorizado de las dos entidades, cuantificar filas y precios válidos, resolver duplicados o valores fuera de rango y conservar el vínculo entre claves legadas y referencias Laravel. La migración crea el esquema vacío. Los datos de Base44 conservan sus identificadores y almacenamiento.

El modelo Base44 describe el contenido estándar en texto y carece de componentes relacionados. El detalle administrativo puede consultar esa descripción. La gestión estructurada de componentes, sus identificadores y cantidades queda pendiente del modelo aprobado.

## Entidad y contrato

`paquetes` conserva ID autoincremental, referencia textual única, nombre, descripción, precio, estado, revisión, fechas y referencias de creación y última modificación. La referencia permanece estable junto con el ID y preserva ceros iniciales. La referencia admite hasta 40 caracteres ASCII alfanuméricos, guiones y guiones bajos, con inicio alfanumérico. La unicidad utiliza la intercalación de MySQL. El nombre admite 120 caracteres y la descripción opcional admite 1.000.

La API usa la sesión Laravel y CSRF. La Policy exige Administrador activo con cambio inicial completado y revalida la sesión y el permiso dentro de las transacciones de escritura. Las respuestas satisfactorias usan `Cache-Control: no-store`. La tabla y el permiso se verifican antes de acceder al catálogo.

| Método y ruta | Contrato |
| --- | --- |
| `GET /api/administracion/paquetes` | Listado paginado a 25 filas. Admite `buscar` por nombre o referencia, `estado=activo\|inactivo` y `page`. Devuelve `data`, `links` y `meta`. |
| `GET /api/administracion/paquetes/{id}` | Devuelve `data` con `id` textual, referencia, nombre, descripción, precio entero, moneda `COP`, disponibilidad, revisión y fecha UTC de actualización. |
| `POST /api/administracion/paquetes` | Recibe referencia, nombre, descripción opcional y precio. Alta activa con revisión 1. Una referencia duplicada se rechaza con 422, incluida una colisión entre solicitudes concurrentes. |
| `POST /api/administracion/paquetes/{id}` | Recibe nombre, descripción opcional, precio y revisión vigente. La transacción compara la revisión bajo bloqueo antes de modificar. Una revisión anterior devuelve 409. |
| `POST /api/administracion/paquetes/{id}/estado` | Recibe `activo` booleano y revisión. El cambio conserva el ID y todos los datos del paquete. Una confirmación sin cambio mantiene la revisión. |

El precio se guarda como entero sin signo de MySQL con rango inclusivo de 0 a 4.294.967.295 COP. El contrato recibe un entero JSON o un texto de hasta diez dígitos ASCII. Se rechazan negativos, fracciones, notación científica y separadores internos. Cero se acepta como precio explícito. El cliente valida la cadena antes de enviarla y presenta los importes con formato `es-CO`. Laravel valida las solicitudes directas.

Las operaciones futuras de Ventas deben conservar una instantánea inmutable con ID y referencia del paquete, revisión, nombre, moneda, precio aplicado y los componentes que se aprueben, con su tipo, nombre o referencia y cantidad. Al confirmar, Laravel debe validar autorización y disponibilidad y comparar la revisión contra la versión vigente dentro de la misma transacción que registra la operación. Una discrepancia de precio o disponibilidad debe abrir un conflicto que requiera confirmación explícita. La consulta histórica debe usar la instantánea original. Esta fase no crea tablas de ventas ni una ruta de eliminación de paquetes.

## Actualización y PWA

La consulta de TanStack Query se identifica por cuenta, página y filtros. Invalida el catálogo de esa cuenta después de una escritura y revalida al recuperar foco o conexión. La vista activa consulta cada 15 segundos en primer plano. Al salir de la vista, el listado deja de conservarse en memoria. Si se pierde la conexión con una lista abierta, se identifica como posiblemente desactualizada, se presenta la fecha de última consulta y se bloquean escrituras.

El [contrato PWA aprobado](../product/ME-PWA.md) sigue pendiente de infraestructura. La fase no incorpora Service Worker, almacenamiento privado en IndexedDB ni cola de ventas. El identificador, la revisión, la fecha y la disponibilidad de cada paquete permiten diseñar la futura sincronización. La copia autorizada requerirá separación por usuario y dispositivo, fecha de sincronización, vencimiento y revalidación al reconectar.

## Migración y aceptación

`2026_11_28_000013_crear_catalogo_de_paquetes.php` crea una tabla y agrega dos claves foráneas anulables a `users.id` para la referencia del actor. No cambia las filas ni estructuras existentes de identidad, eventos o inscripciones. La reversión de la migración retira la tabla completa y requiere preservar su contenido si ya se utilizó.

La aceptación conserva frontend 5188, API 8008 y MySQL 3328. Aplicar la migración requiere autorización específica y un respaldo actual verificado. La habilitación posterior usa `ME_CATALOGO_PAQUETES_HABILITADO=true`, después de resolver la conciliación legada. Hasta entonces, Laravel responde con una indisponibilidad controlada a la cuenta autorizada.

## Evidencia de QA

- **PASS** · `node tests/qa-admin-core.mjs --paquetes` aplicó las migraciones en una instancia nueva MySQL 3338 y ejecutó 4 pruebas de PHPUnit con 173 aserciones. Cubrió alta, edición, activación, desactivación, persistencia, permisos, revisión, búsqueda literal, paginación, entradas inválidas y límites monetarios por solicitudes directas.
- **PASS** · `node tests/qa-admin-core.mjs --paquetes --servir --automatizado --chrome` verificó en Chrome 158 el alta válida, rechazos de frontend, edición de precio, recarga, cambio de estado, filtro, búsqueda, paginación, confirmación, recuperación ante errores, Escape y devolución del foco. La segunda sesión, con otra identidad Administradora, reflejó el precio en 15,33 s. El ensayo comprobó revalidación al recuperar foco y conexión, bloqueo de escrituras desconectadas y cero registros de Service Worker o Cache Storage.
- **PASS** · Chrome comprobó listado y editor a 320, 390, 425, 768, 1024 y 1440 px en Claro, Oscuro y Sistema con ambas preferencias del dispositivo. Las 48 combinaciones quedaron sin desbordamiento horizontal y el contraste mínimo de las muestras medidas fue 5,28:1. El detalle abrió con toque emulado sobre un control de 44 px. El ejecutor escribió el resultado JSON, las muestras de contraste y la captura móvil en un directorio temporal fuera de Git.
- **PASS** · Typecheck, build, ESLint focalizado, Pint y comprobación de espacios del diff, incluidos archivos nuevos. Vite informó avisos sobre la configuración heredada de Base44 y antigüedad de los datos de compatibilidad.
- **PASS** · Comprobación HTTP de 5188 y 8008. `scripts/aceptacion-local.ps1 -SoloComprobar` verificó MySQL 3328 y la cuenta principal 27 activa y Administradora. La migración se aplicó exclusivamente en QA aislado.
- **BLOCKED** · El entorno de ejecución rechazó el comando propuesto para crear y restaurar un respaldo nuevo de aceptación. El respaldo recuperable descrito en ME-OPS2A corresponde a su propio cierre.
- **NOT TESTED** · Dispositivos físicos, uso PWA persistente, flujo comercial heredado de Colaborador en navegador, consumidores comerciales futuros, OTP y defectos financieros.

La primera corrida de Chrome detectó que las rutas nuevas faltaban en la configuración CORS. Se agregaron al alcance de orígenes ya configurado. Un intento intermedio del ensayo confundió la opción «Inactivos» del filtro con el badge de la fila. El ensayo final esperó el cierre del diálogo, el estado registrado y la disponibilidad del objetivo antes del clic.

## Archivos y estado Git

- API en `apps/api`: `app/Http/Controllers/PaquetesController.php`, `app/Http/Requests/{GuardarPaquete,ListarPaquetes}.php`, `app/Http/Resources/PaqueteResource.php`, `app/Models/Paquete.php`, `app/Policies/PaquetePolicy.php`, `routes/api.php`, `config/{catalogo,cors}.php` y la migración 000013.
- Web en `apps/web/src`: `features/ventas/{GestionPrecios.jsx,editor-paquete.jsx,cliente-paquetes.ts}` y `features/paneles/AdminDashboard.jsx`.
- QA y documentación: `apps/api/tests/MySql/PaquetesTest.php`, `tests/{qa-admin-core,paquetes-chrome}.mjs` y `docs/engineering/ME-OPS2B.md`.

El HEAD local conserva el SHA base `f0658831fb7818dfa157cf6a333803bb89ef4139`. Los cambios quedan en el árbol de trabajo de `feat/catalogo-paquetes`. La rama remota aún no existe, y el índice está vacío.

**NO-GO para PR** mientras esté pendiente la definición de los componentes comerciales y la transición del origen legado.

## Desbloqueo autorizado del 28 de noviembre

Este apartado actualiza los bloqueos iniciales. El responsable autorizó componentes configurables y la migración exclusiva de ME-OPS2B con respaldo recuperable.

**PASS** La configuración efectiva tenía `catalogo.habilitado=false` y MySQL carecía de `paquetes`. La Policy produce el 503 controlado. Los registros Laravel consultados no mostraron un fallo SQL asociado a esta condición.

**PASS** Se reutilizó el procedimiento de ME-OPS2A. El respaldo DPAPI nuevo se restauró en MySQL aislado 3338 y coincidieron las huellas y los conteos. Archivo privado en `LOCALAPPDATA/MasterExpress/ops2b-cierre-1795896791/antes-000013.sql.dpapi`, SHA-256 `292A68ABD1220F11245C2283EBE26B97F57D2BBCE77050DAE0C18E8C361F396E`.

**PASS** Se aplicó exclusivamente la migración 000013 en aceptación. Incluye componentes JSON anulables en la tabla nueva. Las huellas de los datos previos coincidieron después de migrar. Se habilitó el catálogo en el perfil privado y se reiniciaron los servicios registrados. Una petición HTTP real con la sesión existente autorizada devolvió 200 y total 0. Se conservaron las credenciales.

Los componentes configurables tienen tipo producto o servicio, nombre de hasta 120 caracteres y cantidad entera positiva entre 1 y 1.000.000. El límite técnico es de 50 componentes por paquete. Se guardan atómicamente con el paquete y comparten su revisión. Los límites son decisiones técnicas de esta implementación. El Administrador configura sus composiciones.

Colaborador puede consultar paquetes activos, con filtro en servidor y escritura restringida al Administrador. Su formulario consulta Laravel recorriendo la paginación. Se retiraron sus precios predeterminados y la lectura de Configuracion.

**PASS** PHPUnit actualizado completó 5 pruebas y 191 aserciones en MySQL aislado, incluidos componentes, cantidades y permisos de Colaborador.

**BLOCKED** La conciliación requiere las filas efectivas de Configuracion y PaquetePersonalizado. Los esquemas contienen definiciones y valores predeterminados. El adaptador local guarda filas por navegador. El catálogo Laravel vacío no acredita ausencia de filas en ese origen. Falta obtener el extracto para detectar incompatibilidades y preservar referencias. Los registros históricos conservan sus valores.

La infraestructura PWA persistente sigue pendiente. Se conserva compatibilidad por revisiones y revalidación. El estado Git continúa con cambios locales pendientes de publicación hasta satisfacer la conciliación y el QA final.

**PASS** QA final de Chrome 158 con componentes configurados, persistencia y edición. Las 48 combinaciones responsive conservaron contraste mínimo 5,28:1. Actualización entre sesiones 15,69 s. Evidencia privada en `C:/Users/Mike/AppData/Local/Temp/me-ops2b-Ou5jID`. Typecheck y ESLint focalizado pasaron. Una corrida intermedia encontró una codificación inválida en el texto sintético de una prueba y se corrigió. Otra corrida no alcanzó a abrir el acceso durante el arranque. La corrida final completó todos los flujos.

**NO-GO para PR** por conciliación pendiente. La migración y la disponibilidad HTTP de aceptación están verificadas.

## Revisión final de fuentes y cierre condicionado

**PASS** Se revisaron los esquemas originales Configuracion y PaquetePersonalizado, nombres de exportaciones en el repositorio y Descargas, y archivos del directorio privado MasterExpress. Los esquemas definen campos y valores predeterminados. Los respaldos autorizados identificados pertenecen a MySQL Laravel. No se encontró un extracto de filas Base44 entre esas fuentes. Se conservaron respaldos y datos existentes.

**PASS** Frontend 5188 y salud de API 8008 respondieron HTTP 200. La ventana autorizada de Brave mostró Gestión de Paquetes y un paquete existente con acciones de detalle, edición y desactivación. Esa observación acredita disponibilidad del catálogo actual. Su nombre o precio no acreditan procedencia comercial. Se reutiliza el QA previo de 5 pruebas, 191 aserciones y 48 combinaciones visuales porque esta revisión solo modifica documentación.

**BLOCKED** La lectura del almacenamiento original no pudo completarse. La herramienta identifica la ventana autorizada, pero los clics devuelven `coordinate input geometry is unavailable`, incluso tras restaurar la ventana. Se detuvo la búsqueda. No se accedió a archivos del perfil del navegador, cookies, tokens ni credenciales. Se desconoce si existen filas comerciales reales, filas de demostración o ninguna fila en el origen anterior.

### Intervención mínima requerida

En el mismo navegador y perfil donde se utilizó la aplicación anterior, abrir su URL original. Si se utilizó el adaptador local, abrir las herramientas de desarrollo, Application, Local Storage y el origen exacto de aquella URL, incluido el puerto. Filtrar individualmente las claves `master-express:local:Configuracion` y `master-express:local:PaquetePersonalizado`. Copiar únicamente el valor JSON de cada clave a `Configuracion.json` y `PaquetePersonalizado.json`. Registrar URL de origen, fecha de extracción y si se trataba de demostración o uso comercial. Si la clave no existe, informar su ausencia. Un arreglo vacío debe conservarse como `[]`.

Si se utilizó la aplicación alojada en Base44 con datos del servidor, abrir el editor de ese proyecto, sección Data, y exportar las filas completas de Configuracion y PaquetePersonalizado en JSON o CSV. Conservar ID, referencia si existe, nombre, descripción, precio, estado y fechas disponibles. En Configuracion conservar ID y los tres campos de precio. Entregar solamente esas dos entidades y la identificación del proyecto de origen. No se requiere exportación general ni HAR.

**NOT TESTED** Conciliación e importación de registros originales. Al disponer del extracto se validarán tipos, rangos, referencias, duplicados e incompatibilidades antes de preparar una importación idempotente revisable. La modificación de datos comerciales reales requiere autorización del responsable.

**PASS** STANDARDS exige compatibilidad entre frontend, API, esquema, configuración efectiva y aceptación persistente, y continuidad de módulos disponibles. La consulta offline persistente permanece pendiente de la infraestructura PWA aprobada.

**NO-GO para PR y publicación** por fuente de datos heredados pendiente de recuperar. Rama `feat/catalogo-paquetes`, HEAD `f0658831fb7818dfa157cf6a333803bb89ef4139`, cambios locales sin staging. La intervención mínima consiste en entregar los dos extractos o confirmar las ausencias observadas y la naturaleza de los datos del origen original.
