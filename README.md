# MasterExpress Control

Aplicación web para apoyar la operación de ceremonias de grado. El frontend usa React 18, TypeScript estricto para el código TS/TSX, JSX para el resto de módulos, Vite 6 y Tailwind CSS 3. El backend es Laravel 13 con MySQL. Está en desarrollo: no hay un despliegue de producción registrado en este repositorio.

## Roles y módulos

| Rol | Qué tiene hoy | Origen de los datos |
| --- | --- | --- |
| Administrador | Eventos, paquetes, gastos, resumen financiero, registros, reportes y Excel, cuentas, instituciones, vendedores, vínculos de graduandos, comunicaciones, papelera y supervisión de Taller | Laravel; quedan pantallas heredadas de Base44 |
| Vendedor | Graduandos asignados, ventas de uno o varios paquetes, abonos, recibos y registro sin conexión | Laravel |
| Finanzas | Panel, confirmación de recaudos y de pagos de gastos, ventas, corte y cartera, Excel | Laravel |
| Taller (`inventario`) | Hoy, Ceremonias, Producción y Bodega: preparar, contar, entregar, prestar y recibir | Laravel |
| Graduando | Registro, y portal con su estado y sus ceremonias | Laravel |
| Institución | Solicitud y activación, y portal con sus eventos y la programación propuesta | Laravel |
| Colaborador | Panel y registro de graduandos | Base44 heredado |

El detalle y lo pendiente están en el [alcance V1](docs/product/ME-SCOPE-V1.md), los [permisos](docs/product/ME-PERMISOS.md) y las [preguntas abiertas](docs/product/ME-PREGUNTAS-ERNESTO.md).

```text
apps/web/  Frontend, configuración web y recursos públicos
apps/api/  Backend Laravel y pruebas de la API
base44/    Configuración y esquemas de la integración heredada
docs/      Documentación de producto e ingeniería
tests/     Pruebas de Node y de navegador
scripts/   Arranque local, aceptación y pruebas MySQL
```

## Desarrollo local

Ejecute los comandos desde la raíz, con las dependencias del proyecto disponibles.

| Comando | Propósito |
| --- | --- |
| `npm run dev` | Iniciar Vite con recarga en caliente. |
| `npm run dev:local` | Iniciar Laravel y Vite para trabajar con cuentas y datos ficticios locales. |
| `npm run build` | Compilar el frontend en `dist/` en la raíz del repositorio. |
| `npm run preview` | Servir la compilación localmente. |
| `npm run lint` | Ejecutar ESLint. |
| `npm run typecheck` | Comprobar en modo estricto los archivos TS y TSX bajo `apps/web/src`. |
| `npm run typecheck:legacy` | Ejecutar la revisión heredada con `checkJs` y su alcance original. |

### Lanzador en Windows

Haga doble clic en [Iniciar MasterExpress.cmd](./Iniciar%20MasterExpress.cmd) desde el Explorador. Con Node.js, npm y PHP en el PATH y el entorno local preparado, el lanzador abre el navegador predeterminado en [MasterExpress Control](http://127.0.0.1:5173/) cuando Vite y la API ya responden.

Para usarlo desde el escritorio, haga clic derecho en el archivo y elija **Mostrar más opciones → Enviar a → Escritorio (crear acceso directo)**. Para detener ambos servicios, presione **Enter en la consola que abrió el lanzador**.

Si MasterExpress ya está activo, use la consola de la primera instancia. Si otro programa ocupa el puerto 5173 u 8000, el lanzador indica cuál está ocupado. Revise ese programa y libere el puerto antes de volver a iniciar.

### Arranque desde terminal

También puede ejecutar desde la raíz con PHP disponible en el PATH y con el entorno local de Laravel preparado:

```powershell
npm run dev:local
```

Abra [MasterExpress Control](http://127.0.0.1:5173/) cuando la terminal confirme que ambos servicios están listos. Laravel responde en `127.0.0.1:8000`. El comando avisa si alguno de estos puertos está ocupado. Presione Ctrl+C en la misma terminal para detener los dos procesos. Si cambia la configuración de Laravel, reinicie el comando.

Use cuentas ficticias de Laravel. El modo local de Base44 conserva únicamente los datos operativos ficticios del navegador. Vite limita las variables públicas a la configuración de Base44. Consulte el [contrato de autenticación](docs/engineering/AUTENTICACION.md) para conocer el alcance de la operación de Colaborador.

### Backend Laravel

La base se verificó con Laravel 13.44.1, PHP 8.3.14 y Composer 2.8.4. Desde la raíz, en PowerShell:

```powershell
Set-Location apps/api
composer install
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
    php artisan key:generate
}
php artisan serve --host=127.0.0.1 --port=8000
```

Si Composer informa que falta soporte para descomprimir paquetes en Windows, use una herramienta de extracción ya disponible o cargue la extensión ZIP de PHP para esa ejecución. Con Composer Setup y `php_zip.dll` disponibles, el equivalente es `php -d extension=zip (Join-Path (Split-Path (Get-Command composer.bat).Source) 'composer.phar') install`.

Desde otra terminal, ejecute `curl.exe -i http://127.0.0.1:8000/api/salud`. La respuesta esperada es HTTP 200 con `{"estado":"correcto","servicio":"masterexpress-api"}`. La plantilla usa `APP_DEBUG=false` y habilita CORS para los endpoints de sesión desde `http://127.0.0.1:5173`.

El entorno de desarrollo usa `masterexpress_control_dev` en MySQL local. En `apps/api/.env`, configure `DB_CONNECTION=mysql`, `DB_HOST=127.0.0.1`, `DB_PORT`, `DB_DATABASE=masterexpress_control_dev`, `DB_USERNAME` y `DB_PASSWORD`. Guarde las credenciales locales únicamente en el entorno excluido de Git. La instalación con Composer y la ruta de salud funcionan sin MySQL. React usa Laravel para la sesión y conserva Base44 para los módulos operativos heredados.

Desde `apps/api/`, ejecute `php artisan auth:crear-cuenta-prueba` para aprovisionar una cuenta ficticia interactiva. Consulte la [configuración y el contrato de autenticación](docs/engineering/AUTENTICACION.md).

### Módulos que se encienden por configuración

Se definen en `apps/api/.env`; la [plantilla](apps/api/.env.example) trae los valores por defecto. Encender un módulo no concede permisos: Laravel sigue exigiendo rol y ámbito. Aplique antes las migraciones y reinicie la API.

| Variable | Qué abre | Por defecto |
| --- | --- | --- |
| `ME_EVENTOS_HABILITADOS` | Instituciones, eventos y ceremonias | `false` |
| `ME_GRADUANDOS_HABILITADOS` | Registros de graduandos | `false` |
| `ME_CATALOGO_PAQUETES_HABILITADO` | Catálogo de paquetes | `false` |
| `ME_COMERCIAL_HABILITADO` | Vendedor, Finanzas, asignaciones y ventas | `false` |
| `ME_GASTOS_HABILITADOS` | Gastos, sus pagos y la conciliación | `false` |
| `ME_TALLER_HABILITADO` | Taller | `true` |

Para preparar una instalación nueva, un aprovisionador autorizado verifica que los dos esquemas estén libres, los crea y asigna cuentas locales distintas con permisos por esquema. Aplique las migraciones desde `apps/api/` con permisos DDL temporales y solo tras confirmar servidor y esquema. Retire esos permisos al finalizar.

```powershell
php artisan migrate --database=mysql --env=local --seed
php artisan migrate --database=mysql_pruebas --env=testing --seed
```

## Pruebas

Desde la raíz:

| Comando | Qué comprueba |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` | Código y compilación del frontend |
| `composer --working-dir=apps/api test` | API sin SQL |
| `npm run test:mysql` | API con MySQL: cada clase sobre una base temporal recién sembrada |
| `npm run test:mysql -- Taller` | Solo las clases cuyo nombre contiene ese texto |
| `node --test tests/taller-pendientes.mjs tests/consultas-locales-vendedor.mjs tests/operaciones-vendedor.mjs tests/moneda-visible.mjs tests/referencias-visibles.mjs tests/finanzas-excel.mjs tests/excel-y-cola.mjs` | Lógica del frontend, sin navegador |

`npm run test:mysql` necesita PHP y los programas de MySQL 8.4, no un servidor encendido ni un `.env.testing`. Crea instancias propias en puertos libres y en la carpeta temporal, siembra, corre y las borra al terminar; no se conecta a ninguna instancia existente. Si no encuentra `mysqld`, indique su carpeta en `ME_MYSQL_BIN`. `ME_PRUEBAS_CARRILES` cambia cuántas instancias corren a la vez.

### Pruebas en navegador

Consulte el [contrato de identidad y roles](docs/engineering/IDENTIDAD.md) para las reglas de asignación y los pendientes de ME-AUTH1.

Ejecute cada comando con la ruta al ejecutable de Chrome o Edge. Las suites usan datos ficticios y aíslan Base44. Para autenticación, inicie Vite en `127.0.0.1:5173` con `VITE_BASE44_DATOS_LOCALES=true`. Sirva Laravel en `127.0.0.1:8000` con `--env=testing`, `DB_CONNECTION=mysql_pruebas`, `SESSION_DRIVER=database` y `CACHE_LIMITER=database`. Use una `APP_KEY` exclusiva de QA compartida por la API y el trabajador de correo, y configure los orígenes locales de CORS y Sanctum descritos en el [contrato de autenticación](docs/engineering/AUTENTICACION.md). La suite crea y elimina cuentas ficticias en MySQL aislado y utiliza un sumidero SMTP local.

Verifique que el proceso HTTP use `masterexpress_control_test` antes de ejecutar la suite. El lanzador habitual usa la base de desarrollo y las cuentas creadas por la suite quedan en la base de pruebas. El endpoint de salud comprueba que Laravel responde. Compruebe además que `/sanctum/csrf-cookie` devuelve `204` para validar que la instancia puede emitir cookies. Reserve la cola de recuperación para la ejecución de QA y mantenga la misma clave de cifrado hasta que terminen sus trabajos.

```text
node tests/papelera-graduandos.mjs "<ruta al navegador>"
node tests/vinculo-ceremonias.mjs "<ruta al navegador>"
node tests/interfaz-base.mjs "<ruta al navegador>" "<carpeta de capturas>"
node tests/autenticacion.mjs "<ruta al navegador>" "<carpeta de capturas>"
```

Consulte la [línea base técnica](docs/engineering/BASELINE.md), el [alcance V1](docs/product/ME-SCOPE-V1.md), los [estándares de ingeniería](docs/engineering/STANDARDS.md) y la [guía para agentes](AGENTS.md).
