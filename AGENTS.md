# Guía para agentes de MasterExpress Control

MasterExpress Control apoya la operación de ceremonias de grado: eventos, graduandos, ventas, dinero y prendas. Tiene siete roles. La web es React con Vite; la API es Laravel con MySQL y es la única que escribe datos. Todavía no está en producción.

La instrucción vigente del responsable define el alcance y la autorización. Verifique en el código cualquier afirmación sobre lo que existe.

## Mapa

| Ruta | Qué hay |
| --- | --- |
| `apps/web/src/app` | Entrada, rutas y estilos globales |
| `apps/web/src/features/<módulo>` | Pantallas por módulo |
| `apps/web/src/shared` | Componentes, hooks y utilidades comunes |
| `apps/api` | Laravel: `app/Actions`, `app/Servicios`, `app/Policies`, `routes/api.php`, migraciones y pruebas |
| `tests/` | Pruebas de Node y de navegador |
| `scripts/` | Arranque local, aceptación y pruebas MySQL |
| `docs/` | `product` (negocio), `engineering` (reglas) e `historial` (informes de fase) |
| `base44/` | Archivo de la integración anterior. La aplicación no lo usa: no lo importe |
| `dist/` | Compilación, fuera de Git. Puede estar sirviéndose para la revisión del propietario |

## Comandos

Desde la raíz:

| Para | Comando |
| --- | --- |
| Trabajar en local | `npm run dev:local` (Laravel en 8000 y Vite en 5173) |
| Revisar la web | `npm run lint`, `npm run typecheck`, `npm run build` |
| Probar la API sin SQL | `composer --working-dir=apps/api test` |
| Probar la API con MySQL | `npm run test:mysql`, o `npm run test:mysql -- Taller` para unas clases |
| Probar la lógica de la web | `node --test tests/<archivo>.mjs` |

Los demás, en el [README](README.md#pruebas).

## Modo de trabajo

- Trabaje en modo automático dentro de lo autorizado. Deténgase solo ante una discrepancia del repositorio (rama, commit, cambios ajenos o fuentes que se contradicen) o antes de un paso irreversible.
- Lea lo necesario, haga el cambio más pequeño que resuelva la tarea y reutilice lo que existe. No amplíe funciones.
- Las [reglas visibles de todos los roles](docs/engineering/DESIGN.md#reglas-visibles-de-todos-los-roles) (indicaciones, fecha, hora, avisos, celular, cantidades y botones) se cumplen en cada pantalla, correo y descarga.
- Si falta una decisión comercial, no la invente: siga el [procedimiento de preguntas](docs/product/ME-PREGUNTAS-ERNESTO.md#procedimiento-acumulativo).
- Al terminar, borre lo temporal que usted creó e informe cuánto ocupaba ([ME-REG-STORAGE-01](docs/engineering/STANDARDS.md#me-reg-storage-01)).

## Seguridad y Git

- Conserve los archivos y cambios del usuario. Fuera del alcance autorizado, todo es de solo lectura.
- No lea ni imprima valores de archivos `.env`. Nada de secretos ni datos personales en código, registros o informes. En pruebas, solo datos ficticios.
- No toque las bases MySQL de los puertos 3328 y 3391, los respaldos ni los worktrees.
- Cada una necesita su propia autorización: instalar o cambiar dependencias, migrar, crear ramas, commit, push, PR, merge y despliegue.
- Agregue a Git con rutas explícitas y revise el diff completo antes del commit.

## Cómo se verifica

- Pruebe lo que cambió, con el caso permitido y el denegado. Informe **PASS**, **FAIL**, **BLOCKED** o **NOT TESTED** por requisito, sin ocultar fallos.
- Un cambio de interfaz se mira en el navegador, en la compilación realmente servida ([ME-REG-QA-VERSION-01](.claude/rules/pruebas.md#me-reg-qa-version-01)).
- Use una sola ventana visible y una sola pestaña. Cambie de cuenta cerrando sesión y de tamaño redimensionando.
- El informe final es corto: un resumen sencillo y un [informe técnico para el asesor](docs/engineering/STANDARDS.md#entrega-estructurada-por-fase). Cierre con GO, NO-GO o BLOCKED.

## Cuándo leer cada documento

| Si va a | Lea |
| --- | --- |
| Tocar `apps/web` | [Reglas de la web](.claude/rules/web.md) |
| Crear o cambiar algo visible | [DESIGN](docs/engineering/DESIGN.md) |
| Tocar `apps/api` | [Reglas de la API](.claude/rules/api.md) |
| Escribir o correr pruebas | [Reglas de pruebas](.claude/rules/pruebas.md) |
| Planificar un módulo, cerrar una fase, nombrar algo o preparar un commit | [STANDARDS](docs/engineering/STANDARDS.md) |
| Saber qué existe hoy | [BASELINE](docs/engineering/BASELINE.md) |
| Tocar sesión, contraseñas, correo o datos de cuenta | [AUTENTICACION](docs/engineering/AUTENTICACION.md) e [IDENTIDAD](docs/engineering/IDENTIDAD.md) |
| Recibir un archivo, agregar un servicio externo o publicar | [SEGURIDAD](docs/engineering/SEGURIDAD.md) |
| Aplicar una regla de negocio, de dinero o de permisos | [ME-BUSINESS-RULES](docs/product/ME-BUSINESS-RULES.md) y [ME-PERMISOS](docs/product/ME-PERMISOS.md) |
| Decidir si algo entra en V1 | [ME-SCOPE-V1](docs/product/ME-SCOPE-V1.md) |
| Trabajar en un rol | [Vendedor](docs/product/ME-VENDEDOR.md), [Finanzas](docs/product/ME-FINANZAS.md) o [Taller](docs/product/ME-INVENTARIO.md#rediseño-de-las-pantallas-de-taller) |
| Tocar el modo sin conexión o el Service Worker | [ME-PWA](docs/product/ME-PWA.md) |
| Preparar una entrega para el propietario | [ME-QA-PROTOCOL](docs/engineering/ME-QA-PROTOCOL.md) |
| Investigar un fallo de acceso, dinero, inventario o reintentos | [ME-LESSONS](docs/engineering/ME-LESSONS.md) |
| Saber por qué se decidió algo en una fase | [Historial](docs/historial/README.md) |

Los agentes que no cargan `.claude/rules/` de forma automática deben abrir la regla de la zona antes de tocarla.
