# MasterExpress Control

Aplicación web para apoyar la operación de ceremonias de grado. El frontend usa React 18, TypeScript estricto para el código TS/TSX, JSX para el resto de módulos, Vite 6 y Tailwind CSS 3. El backend es Laravel 13 con MySQL. Está en desarrollo: no hay un despliegue de producción registrado en este repositorio.

## Roles y módulos

| Rol | Qué tiene hoy |
| --- | --- |
| Administrador | Eventos, paquetes, gastos, resumen financiero, registros, reportes y Excel, cuentas, instituciones con sus sedes y representantes, solicitudes y listados por revisar, vendedores, vínculos de graduandos, comunicaciones, papelera de paquetes y supervisión de Taller |
| Vendedor | Graduandos asignados, ventas de uno o varios paquetes, abonos, recibos y registro sin conexión |
| Finanzas | Panel, confirmación de recaudos y de pagos de gastos, ventas, corte y cartera, Excel |
| Taller (`inventario`) | Inicio, Ceremonias, Producción, Entregas y Bodega: preparar, contar, entregar, prestar y recibir |
| Graduando | Registro, y portal con sus ceremonias, su compra, pagos avisados, paquetes y su perfil |
| Institución | Registro o invitación, y portal para pedir graduaciones, seguir la respuesta, subir y confirmar el listado, y manejar sedes y representantes |
| Colaborador | Consulta y registro de graduandos e inscripciones |

Todos los roles leen y escriben en Laravel. La carpeta `base44/` guarda la integración anterior como referencia y la aplicación no la usa.

El detalle y lo pendiente están en el [alcance V1](docs/product/ME-SCOPE-V1.md), los [permisos](docs/product/ME-PERMISOS.md) y las [preguntas abiertas](docs/product/ME-PREGUNTAS-ERNESTO.md).

```text
apps/web/  Frontend, configuración web y recursos públicos
apps/api/  Backend Laravel y pruebas de la API
base44/    Archivo de la integración anterior; no se compila
docs/      Producto, ingeniería e historial de fases
.claude/   Reglas por zona para agentes de IA
tests/     Pruebas de Node y de navegador
scripts/   Arranque local, aceptación y pruebas MySQL
```

## Desarrollo local

Ejecute los comandos desde la raíz, con las dependencias del proyecto disponibles.

| Comando | Propósito |
| --- | --- |
| `npm run dev` | Iniciar Vite con recarga en caliente. |
| `npm run dev:local` | Iniciar Laravel, Vite, el buzón de prueba y el trabajador de correo, con cuentas y datos ficticios locales. |
| `npm run build` | Compilar el frontend en `dist/` en la raíz del repositorio. |
| `npm run preview` | Servir la compilación localmente. |
| `npm run lint` | Ejecutar ESLint. |
| `npm run typecheck` | Comprobar en modo estricto los archivos TS y TSX bajo `apps/web/src`. |
| `npm run typecheck:legacy` | Revisar también JS y JSX con `checkJs`. Tiene errores heredados y no bloquea. |

### Probar en Windows, sin preparar nada

Haga doble clic en [Probar MasterExpress.cmd](./Probar%20MasterExpress.cmd). Requiere Node.js y PHP en el PATH, las dependencias del proyecto y MySQL 8.4 instalado; si está en otra carpeta, indíquela en `ME_MYSQL_BIN`.

- Enciende un MySQL propio en `127.0.0.1:3399`, la API, la web, el buzón de prueba y el trabajador de correo, y abre el navegador. **Enter** en esa ventana cierra todo.
- La primera vez crea la base, `apps/api/.env` con los módulos encendidos, las cuentas de los siete roles y datos ficticios de una operación completa. Tarda cerca de dos minutos. Después conserva los datos y aplica las migraciones nuevas.
- Agrega una sola vez datos de ejemplo, sin tocar lo que ya haya: un colegio, una universidad con dos sedes y un apoyo, un graduando unido a su registro, diez más, uno por cada momento del portal, y un colaborador, con graduaciones, solicitudes en cada estado, listados, ventas, recaudos, gastos y prendas. Las fechas se cuentan desde el día en que se cargan. Lo hace `php artisan datos:cargar-ejemplo`, por las mismas rutas de la aplicación y solo en esta base.
- Los datos y las claves quedan en `%LOCALAPPDATA%\MasterExpress-Pruebas`, fuera del repositorio. `CLAVES DE PRUEBA.txt` empieza con una cuenta por rol y sigue con las demás: apoyo de una sede y un graduando por cada momento del portal. El equipo usa `@equipo.masterexpress.com.co`; las instituciones y los graduandos, `@personas.masterexpress.com.co`. La aplicación nunca envía correo a esos dominios.
- La cuenta bancaria va en ceros, el QR no se puede leer y no hay número de WhatsApp. Los datos reales se ponen en Administrador, **Medios de pago**.
- Una base con los datos de ejemplo anteriores no recibe los nuevos: la ventana pide abrir desde cero.
- La primera vez pregunta si quiere recibir correos reales. Con su correo de pruebas y una clave de Resend, los mensajes para ese correo y sus alias `+admin`, `+institucion`, `+rechazo`, `+graduando` y `+colaborador` llegan a su buzón. Los correos ficticios (`@example.invalid`, `@equipo.masterexpress.com.co` y `@personas.masterexpress.com.co`) siguen en el buzón del equipo. Enter sigue sin correo real.
- [Cambiar correo de pruebas.cmd](./Cambiar%20correo%20de%20pruebas.cmd) cambia o quita el correo y la clave. Windows guarda la clave cifrada para su usuario en `correo.json`, en la misma carpeta.
- [Probar MasterExpress desde cero.cmd](./Probar%20MasterExpress%20desde%20cero.cmd) pide escribir `BORRAR`, borra solo esa base y vuelve a abrir con las mismas cuentas y claves.

Nunca abre la instancia de aceptación. Si `apps/api/.env` existe y no lo creó este lanzador, se detiene sin cambiarlo.

#### Probar con correo real

Registro, código, «ya tienes cuenta», recuperación y cambio de correo o contraseña usan el mismo envío por Resend. Cada uno pasa por una cola propia (`registro-graduando`, `registro-institucion`, `recuperacion` y `cambio-correo`), y el trabajador que enciende el lanzador atiende las cuatro.

1. Cierre «Probar MasterExpress» con **Enter** y abra [Cambiar correo de pruebas.cmd](./Cambiar%20correo%20de%20pruebas.cmd). Escriba su correo de pruebas y su clave de Resend. La clave queda cifrada en Windows; no se escribe en el repositorio ni hay que enviársela a nadie.
2. Abra otra vez [Probar MasterExpress.cmd](./Probar%20MasterExpress.cmd).
3. En «Crear cuenta», regístrese como graduando con el alias `+graduando` de ese correo. Debe llegar el código. Con el mismo correo, un segundo registro recibe «Ya tienes cuenta».
4. Cierre sesión y use «¿Olvidaste tu contraseña?». Debe llegar el enlace; ábralo en este equipo.
5. Entre y vaya a **Mi cuenta → Correo y contraseña**. Para cambiar el correo use otro alias de la lista: llega un código al actual, otro al nuevo y un aviso al anterior.

Si algo no llega, mire la ventana del lanzador, la carpeta de correo no deseado y **Comunicaciones** en Administrador. Los correos ficticios nunca salen: se leen en el buzón del equipo.

### Lanzador en Windows

Este otro lanzador no enciende MySQL: necesita la base ya encendida.


Haga doble clic en [Iniciar MasterExpress.cmd](./Iniciar%20MasterExpress.cmd) desde el Explorador. Con Node.js, npm y PHP en el PATH y el entorno local preparado, el lanzador abre el navegador predeterminado en [MasterExpress Control](http://127.0.0.1:5173/) cuando Vite y la API ya responden.

Para usarlo desde el escritorio, haga clic derecho en el archivo y elija **Mostrar más opciones → Enviar a → Escritorio (crear acceso directo)**. Para detener ambos servicios, presione **Enter en la consola que abrió el lanzador**.

Si MasterExpress ya está activo, use la consola de la primera instancia. Si otro programa ocupa el puerto 5173 u 8000, el lanzador indica cuál está ocupado. Revise ese programa y libere el puerto antes de volver a iniciar.

### Arranque desde terminal

También puede ejecutar desde la raíz con PHP disponible en el PATH y con el entorno local de Laravel preparado:

```powershell
npm run dev:local
```

Abra [MasterExpress Control](http://127.0.0.1:5173/) cuando la terminal confirme que ambos servicios están listos. Laravel responde en `127.0.0.1:8000`. El comando avisa si alguno de estos puertos está ocupado. Presione Ctrl+C en la misma terminal para detener los dos procesos. Si cambia la configuración de Laravel, reinicie el comando.

Use cuentas ficticias de Laravel. La única variable que Vite entrega al navegador es `VITE_API_LOCAL_PORT`, que cambia el puerto local de la API (8000 por defecto).

El comando muestra la dirección del buzón de prueba (`http://127.0.0.1:8026/` si el puerto está libre). Ahí llegan los códigos y los enlaces de los correos `@example.invalid`; ningún mensaje sale del equipo con este comando. Ctrl+C cierra también el buzón y el trabajador.

Si el equipo tiene registrada la instancia de aceptación, `npm run dev:local` la abre en su lugar. Para forzar el entorno de desarrollo, agregue `-- --desarrollo`.

### Backend Laravel

Requiere PHP 8.4.1 o posterior y Composer 2. Desde la raíz, en PowerShell:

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

El entorno de desarrollo usa `masterexpress_control_dev` en MySQL local. En `apps/api/.env`, configure `DB_CONNECTION=mysql`, `DB_HOST=127.0.0.1`, `DB_PORT`, `DB_DATABASE=masterexpress_control_dev`, `DB_USERNAME` y `DB_PASSWORD`. Guarde las credenciales locales únicamente en el entorno excluido de Git. La instalación con Composer y la ruta de salud funcionan sin MySQL.

Desde `apps/api/`, ejecute `php artisan auth:crear-cuenta-prueba` para aprovisionar una cuenta ficticia interactiva. Consulte la [configuración y el contrato de autenticación](docs/engineering/AUTENTICACION.md).

### Módulos que se encienden por configuración

Se definen en `apps/api/.env`; la [plantilla](apps/api/.env.example) trae los valores por defecto. Encender un módulo no concede permisos: Laravel sigue exigiendo rol y ámbito. Aplique antes las migraciones y reinicie la API.

| Variable | Qué abre | Por defecto |
| --- | --- | --- |
| `ME_EVENTOS_HABILITADOS` | Instituciones, eventos y ceremonias | `false` |
| `ME_GRADUANDOS_HABILITADOS` | Registros de graduandos | `false` |
| `ME_CATALOGO_PAQUETES_HABILITADO` | Catálogo de paquetes | `false` |
| `ME_COMERCIAL_HABILITADO` | Vendedor, Finanzas, asignaciones y ventas | `false` |
| `ME_ARCHIVOS_DISCO` | Almacén privado de los QR, los comprobantes y las fotos: `local` o `r2` | `local` |
| `ME_GASTOS_HABILITADOS` | Gastos, sus pagos y la conciliación | `false` |
| `ME_TALLER_HABILITADO` | Taller | `true` |
| `ME_CORREO_AVISOS_ADMIN` | Correo que recibe los avisos a Master Express: registro de institución, graduación nueva, cambio de fecha y cancelación | Vacío: no se envían |
| `ME_WHATSAPP_INSTITUCIONES` | Botón de WhatsApp en las solicitudes de la institución. Es el número, solo dígitos y con el 57 | Vacío: el botón no sale |

### Almacén de archivos

Con `ME_ARCHIVOS_DISCO=local` todo queda en `apps/api/storage/app/private`. No hace falta abrir ninguna cuenta. Con `r2` va a un depósito privado de Cloudflare R2 y estas variables son obligatorias:

| Variable | Qué es |
| --- | --- |
| `ME_R2_CUENTA` | Identificador de la cuenta de Cloudflare |
| `ME_R2_DEPOSITO` | Nombre del depósito, sin acceso público |
| `ME_R2_LLAVE` y `ME_R2_SECRETO` | Clave de R2 con lectura y escritura solo en ese depósito |

El navegador sube cada foto directo al depósito, así que el depósito debe aceptar la dirección de la web. Guarde esta regla como `cors.json`, con la dirección real, y aplíquela con `npx wrangler r2 bucket cors set <depósito> --file cors.json`, o péguela en el panel de Cloudflare:

```json
[
  {
    "AllowedOrigins": ["https://la-direccion-de-la-web"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

Cambiar de almacén no mueve los archivos que ya existen.

Las fotos necesitan las extensiones `gd`, `zip` y `exif` de PHP. Si falta alguna, el lanzador dice cuál y cómo encenderla. Fuera del lanzador hacen falta tres procesos además de la API, desde `apps/api`:

| Proceso | Comando |
| --- | --- |
| Correos | `php artisan queue:work database --queue=<colas de correo> --tries=1 --timeout=30` |
| Fotos | `php -d memory_limit=1024M artisan queue:work fotos --queue=fotos --tries=2 --timeout=600 --memory=1024` |
| Agenda | `php artisan schedule:work` |

Las colas de correo están en [dev-local.mjs](scripts/dev-local.mjs).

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
| `node --test tests/reglas-visibles.mjs tests/taller-pendientes.mjs tests/taller-pedidos.mjs tests/taller-tareas.mjs tests/consultas-locales-vendedor.mjs tests/operaciones-vendedor.mjs tests/moneda-visible.mjs tests/referencias-visibles.mjs tests/finanzas-excel.mjs tests/excel.mjs tests/nit.mjs tests/institucion.mjs tests/listado-institucion.mjs tests/correo-de-pruebas.mjs tests/graduando-portal.mjs tests/pagos-portal.mjs tests/fotos.mjs` | Lógica del frontend, sin navegador |

`npm run test:mysql` necesita PHP y los programas de MySQL 8.4, no un servidor encendido ni un `.env.testing`. Crea instancias propias en puertos libres y en la carpeta temporal, siembra, corre y las borra al terminar; no se conecta a ninguna instancia existente. Si no encuentra `mysqld`, indique su carpeta en `ME_MYSQL_BIN`. `ME_PRUEBAS_CARRILES` cambia cuántas instancias corren a la vez.

### Pruebas en navegador

Ejecute cada comando con la ruta al ejecutable de Chrome o Edge. Las suites usan datos ficticios. `interfaz-base` no necesita servicios. Para `autenticacion`, inicie Vite en `127.0.0.1:5173` y sirva Laravel en `127.0.0.1:8000` con `--env=testing`, `DB_CONNECTION=mysql_pruebas`, `SESSION_DRIVER=database` y `CACHE_LIMITER=database`. Use una `APP_KEY` exclusiva de QA compartida por la API y el trabajador de correo, y configure los orígenes locales de CORS y Sanctum descritos en el [contrato de autenticación](docs/engineering/AUTENTICACION.md). La suite crea y elimina cuentas ficticias en MySQL aislado y utiliza un sumidero SMTP local. Para revisar la compilación servida en otro puerto, indique `ME_QA_WEB` y dé a la API ese mismo origen en `ME_QA_SPA_URL`, o los enlaces de los correos abrirán el puerto 5173.

Verifique que el proceso HTTP use `masterexpress_control_test` antes de ejecutar la suite. El lanzador habitual usa la base de desarrollo y las cuentas creadas por la suite quedan en la base de pruebas. El endpoint de salud comprueba que Laravel responde. Compruebe además que `/sanctum/csrf-cookie` devuelve `204` para validar que la instancia puede emitir cookies. Reserve la cola de recuperación para la ejecución de QA y mantenga la misma clave de cifrado hasta que terminen sus trabajos.

```text
node tests/interfaz-base.mjs "<ruta al navegador>" "<carpeta de capturas>"
node tests/autenticacion.mjs "<ruta al navegador>" "<carpeta de capturas>"
```

Las suites de Administrador, eventos, graduandos y paquetes las coordina `tests/qa-admin-core.mjs`, que crea su propia base temporal (indique la carpeta de MySQL en `ME_MYSQL_BIN`). Fallan hasta actualizarlas: no cierran la bienvenida, y esperan el menú y la contraseña actual de antes. La de registro se describe en [ME-REG1B](docs/historial/ME-REG1B.md).

Consulte la [línea base técnica](docs/engineering/BASELINE.md), el [alcance V1](docs/product/ME-SCOPE-V1.md), los [estándares de ingeniería](docs/engineering/STANDARDS.md) y la [guía para agentes](AGENTS.md).
