---
paths:
  - "tests/**"
  - "apps/api/tests/**"
  - "scripts/**"
---

# Reglas de pruebas

Comandos: [README](../../README.md#pruebas). Entrega y aceptación: [ME-QA-PROTOCOL](../../docs/engineering/ME-QA-PROTOCOL.md).

## ME-REG-QA-01

Registre cada requisito por separado con comando, entorno, evidencia, resultado y límite. **PASS**: comprobado y correcto. **FAIL**: resultado incorrecto. **BLOCKED**: algo impide comprobar. **NOT TESTED**: no se ejecutó. PASS vale solo para el nivel que se comprobó:

| Nivel | Qué acredita |
| --- | --- |
| QA visual | Composición renderizada, legibilidad, foco y adaptación frente a la referencia aprobada. |
| QA con respuestas ficticias | Estados y comportamiento de React con datos simulados. |
| QA backend | Contratos, persistencia, permisos, validación y concurrencia. |
| Integración real | Recorrido con React, Laravel, MySQL y sesión real, sin interceptar lo que se certifica. |
| QA externo | Estado registrado por el servicio externo. Un HTTP 202 solo acredita la recepción. |
| Aceptación humana | Resultado confirmado por el propietario en esa versión y entorno. |

- Cubra el caso permitido y uno denegado, los estados excepcionales y la recuperación.
- No cambie una prueba para ocultar un fallo. Un fallo heredado se informa como tal.
- La lógica se prueba en `tests/*.mjs` sin navegador siempre que se pueda. Los recorridos usan un perfil nuevo con ruta absoluta.

## ME-REG-QA-VERSION-01

Antes de entregar una interfaz, compare el commit, el HTML servido con `no-store`, el `index-*.js` que ese HTML nombra y el que el navegador ejecutó. Compilar o tener Git limpio no lo demuestra. Una maqueta no acredita la aplicación.

## ME-REG-ENV-01

El preflight registra SHA, origen, puertos, esquema, migraciones aplicadas y variables de módulos. Un HTTP 200 de salud no acredita el resto. Antes de escribir, compruebe puerto, esquema y cuenta.

- MySQL 3328 y 3391 son de aceptación: no reciben semillas, pruebas ni reinicios. Use `npm run test:mysql` u otra instancia temporal.
- Use solo datos ficticios y correos ficticios (`CorreoFicticio::DOMINIOS`; en las pruebas automáticas, `@example.invalid`). No imprima credenciales.

## ME-REG-EFFICIENCY-01

Reutilice la evidencia del código que no cambió. No repita matrices ni suites ajenas al cambio. Un cambio solo documental no ejecuta suites funcionales.
