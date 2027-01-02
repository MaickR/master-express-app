# Línea base técnica

Qué hay hoy en el repositorio. No es un historial: los informes de fase están en [docs/historial](../historial/README.md). «Implementado» significa que el código y el esquema existen. «Habilitado», que la variable del entorno lo abre. Ninguno equivale a aceptación del propietario ni a producción.

## Piezas

| Pieza | Estado |
| --- | --- |
| `apps/web` | React 18 y Vite 6 con una sola entrada, `src/app/main.tsx`. Todas las pantallas leen y escriben en Laravel. 227 archivos en `src`, 107 de ellos TS o TSX. |
| `apps/api` | Laravel 13 con Fortify y Sanctum. Requiere PHP 8.4.1 o posterior. Es el único que escribe datos. |
| Base de datos | MySQL, con 42 migraciones. La última, `2026_12_31_000038`, agrega los pedidos de prendas, el alcance de las cuentas de Taller, las prendas perdidas y la prenda de cada producto de un paquete. |
| `base44/` | Archivo de la integración anterior: esquemas, configuración y el adaptador en `integracion-web/`. La aplicación no lo importa ni lo compila, y sus paquetes ya no se instalan. |
| Archivos | El QR, los comprobantes y las fotos van a un disco privado (`ME_ARCHIVOS_DISCO`): una carpeta del equipo o Cloudflare R2. Las fotos suben y bajan con enlaces firmados de cinco minutos. R2 está escrito, pero no se ha probado con una cuenta real. |
| Correo | Laravel lo envía por cola. No hay envío desde el navegador. |
| Segundo plano | Tres procesos: correos, preparación de fotos (cola `fotos`) y la agenda de Laravel, que limpia subidas y retoma avisos en espera. |
| PWA | Manifiesto y Service Worker propio (`apps/web/public/sw.js`). Guarda solo la pantalla pública sin conexión y sus iconos. Los datos del Vendedor viven aparte, en IndexedDB. |

## Rutas de la web

`/` es el ingreso. Cada rol abre su panel según `/api/mi-sesion`:

| Rol | Ruta | Código |
| --- | --- | --- |
| Administrador | `/AdminDashboard` | `features/paneles` y los módulos que abre |
| Colaborador | `/ColaboradorDashboard`, `/RegistroGraduando` | `app/Layout.jsx` y `features/graduandos` |
| Vendedor | `/comercial/ventas` | `features/ventas` |
| Finanzas | `/comercial/finanzas` | `features/finanzas` |
| Taller (`inventario`) | `/taller` | `features/taller` |
| Graduando | `/portal/graduando` | `features/graduandos` |
| Institución | `/portal/institucion` | `features/institucion` |

También existen `/MiPerfil`, `/recuperar-contrasena`, `/restablecer-contrasena`, `/activar-institucion`, `/registro/graduando`, `/registro/institucion` y `/estado-solicitud`.

## Identidad y permisos

`users` guarda la identidad, `roles` los siete códigos y `rol_user` las asignaciones. Una cuenta puede tener varios roles. La navegación sale de la sesión y Laravel vuelve a autorizar cada operación. Contratos en [AUTENTICACION](AUTENTICACION.md) e [IDENTIDAD](IDENTIDAD.md).

## Controles

| Control | Estado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores. |
| `npm run typecheck:legacy` | 860 diagnósticos heredados al revisar JS y JSX con `checkJs`. No bloquea. |
| Pruebas Feature | 62 pruebas, sin SQL. |
| Pruebas MySQL | 52 clases, cada una sobre una base temporal. |
| Suites de Chrome de Administrador, eventos, graduandos y paquetes | Fallan: no cierran la bienvenida, y esperan el menú y la contraseña actual de antes. Pendientes de actualizar. |
| `tests/autenticacion.mjs` y `tests/registro-graduando.mjs` | Al día con los códigos de correo y contraseña. `ME_QA_WEB`, `ME_QA_API` y `ME_QA_BANDEJA` indican los servicios. |
| `npm audit` | 4 vulnerabilidades: `react-router`, `react-router-dom` y `zod` piden una versión mayor; `xlsx`, solo para pruebas, no tiene arreglo publicado. |

## Límites conocidos

- No hay despliegue de producción registrado. Irá en Railway ([decisión](../product/ME-PREGUNTAS-ERNESTO.md#decisión-de-alojamiento)); Laravel todavía no sirve la web.
- El Administrador no puede dar de baja ni restaurar graduandos. Papelera cubre paquetes.
- No hay envío manual ni masivo de correos. Comunicaciones muestra los avisos del sistema.
- No se guardan fotos de los recibos del vendedor. Sí el comprobante que adjunta el graduando.
- Los pagos avisados los confirma una persona de Finanzas; no hay pasarela.
- Falta probar las fotos con una cuenta real de Cloudflare R2 y el límite diario con Resend real. Tampoco hay segunda copia de las originales.
- `composer audit` informa 71 avisos en 17 paquetes que ya estaban instalados.
- El correo real por Resend está probado con respuestas simuladas. El dominio `notificaciones.masterexpress.com.co` ya está verificado. En el equipo se prueba desde «Probar MasterExpress».
- El botón de WhatsApp para instituciones no aparece hasta definir `ME_WHATSAPP_INSTITUCIONES`.
- Una persona con historial de asignación de vendedor no se puede borrar, ni siquiera aprobando su retiro del listado.
- Quedan sin comprobar los dispositivos físicos, la evaluación integral de accesibilidad y la aprobación estética de varios roles.
- Lo que depende de una decisión del propietario está en [ME-PREGUNTAS-ERNESTO](../product/ME-PREGUNTAS-ERNESTO.md).
