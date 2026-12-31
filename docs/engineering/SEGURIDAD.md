# Seguridad

Lo que protege la aplicación hoy, dónde está y qué debe cumplir quien la publique. Sesión y contraseñas: [AUTENTICACION](AUTENTICACION.md).

## Ingreso

- Cinco intentos por minuto por correo e IP, treinta por minuto por IP y cien por hora por cuenta. El correo y la contraseña admiten hasta 255 caracteres de texto; cualquier otra cosa recibe 422.
- Una cuenta que existe y una que no existe responden el mismo mensaje y tardan lo mismo (`auth.timebox_duration`).
- Las consultas van con parámetros. No arme SQL con texto de la persona.

## Nombres de personas

`ReglasDeContacto::NOMBRE_DE_PERSONA` rechaza `< > = { }` en altas, fichas y listados. Así no entra código ni una fórmula de Excel. Úsela en todo campo nuevo de nombre.

## Archivos

| Archivo | Formatos | Tope | Qué se hace |
| --- | --- | --- | --- |
| Comprobante de pago | JPG, PNG, PDF | 5 MB | `ArchivosPrivados` |
| QR de pago | JPG, PNG | 5 MB | `ArchivosPrivados` |
| Foto de graduando | JPG, PNG | 25 MB | `AlmacenDeFotos` y `ProcesarFoto` |
| Listado de graduandos | XLSX, CSV | 2 MB | Se lee en el navegador; la API valida cada fila |

- Manda el contenido, no el nombre ni el tipo que declara el navegador.
- Las imágenes de `ArchivosPrivados` se vuelven a dibujar: se pierde cualquier cosa escondida, también la ubicación. Tope de 50 millones de píxeles y 2400 px por lado.
- `RevisionDePdf` rechaza los PDF con contraseña, JavaScript, acciones, formularios XFA o adjuntos, aunque estén comprimidos.
- Nada subido se ejecuta ni queda en una carpeta pública. Cada descarga comprueba el permiso.
- La web reduce las fotos de celular de más de 1 MB antes de enviarlas como comprobante (`aligerarImagen`).
- **Límite:** no hay antivirus. Si un formato nuevo se guarda tal como llega, necesita su propia revisión.

## Navegador

- `apps/web/vite.config.js` escribe en la página compilada qué puede cargar (CSP): solo lo propio y R2. Un servicio externo nuevo se agrega ahí.
- La API envía sus cabeceras en `CabecerasDeSeguridad`.
- La redirección a una foto usa una dirección relativa. Si se vuelve absoluta, la CSP la bloquea detrás de un proxy.

## Al publicar

1. Web y API en el mismo origen, con HTTPS.
2. Quien sirva los archivos de la web envía las cabeceras de `cabeceras` en `vite.config.js`, además de `Strict-Transport-Security`. `X-Frame-Options` y `frame-ancestors` no funcionan desde la página.
3. `ME_PROXIES_DE_CONFIANZA`: la dirección del proxy, o `*` si la API solo es accesible a través de él. Sin esto, los límites de intentos cuentan a todos como una sola IP. No se confía en `X-Forwarded-Host`.
4. `CACHE_STORE` persistente: con `array` los límites se olvidan en cada petición.

## Dependencias

`composer audit` queda sin avisos. En npm quedan dos, sin riesgo en uso: `xlsx` solo se usa en pruebas; `zod` solo valida respuestas de nuestra propia API, y pasar a la versión 4 exige cambiar los esquemas.
