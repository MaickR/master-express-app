# Estándares de ingeniería

Reglas que valen en todo el repositorio. Las de una zona viven en un solo archivo, y un agente las lee al tocar esa zona:

| Zona | Archivo |
| --- | --- |
| `apps/web/` | [Reglas de la web](../../.claude/rules/web.md) |
| `apps/api/` | [Reglas de la API](../../.claude/rules/api.md) |
| `tests/`, `apps/api/tests/`, `scripts/` | [Reglas de pruebas](../../.claude/rules/pruebas.md) |
| Aspecto y composición de las pantallas | [DESIGN](DESIGN.md) |

## Principios

- Prefiera la solución pequeña y reutilice lo que existe (DRY, KISS, YAGNI y SOLID en proporción al problema).
- Rechace lo inválido en el límite, antes de producir efectos, con un error útil y sin detalles sensibles.
- Una fuente de verdad por dato. Diseñe idempotente lo que se pueda reintentar y consistente lo que pueda fallar a medias.
- Valide permisos en el servidor, con el mínimo privilegio por operación y recurso. V1 no incluye MFA, según el [alcance](../product/ME-SCOPE-V1.md).
- Una dependencia, una actualización mayor o una migración necesitan autorización.

## Idioma, nombres y comentarios

- Español de Colombia en el dominio, los identificadores propios, los comentarios y los documentos. Sin tildes en identificadores.
- `camelCase` en variables y funciones, `PascalCase` en clases y componentes, `UPPER_SNAKE_CASE` en constantes globales, `kebab-case` en archivos nuevos y `snake_case` en tablas y columnas. Manda la convención del framework. No renombre código existente sin motivo.
- Comente decisiones, restricciones de negocio y contratos, no lo que el código ya dice. Marcas: `// *` importante, `// !` advertencia, `// TODO:` pendiente concreto, `// ?` por revisar.

## Planificar

- **ME-REG-PLAN-01.** Antes de una pantalla, formulario, acción o módulo, describa quién hace el trabajo y para qué, los datos conocidos y su fuente, los permisos, las dependencias entre roles y el recorrido mínimo. Defina carga, vacío, error, éxito e interrupción. Deje ejemplos con actor, entrada y resultado esperado en el caso normal, el negativo y el de recuperación. Una composición que el propietario no ha visto sigue siendo propuesta.
- **ME-REG-DECISION-01.** Las decisiones comerciales se consultan y anotan en el [registro acumulativo](../product/ME-PREGUNTAS-ERNESTO.md#procedimiento-acumulativo) con su ID, regla, motivo, riesgo y momento de revisión. Si falta una, siga con la regla vigente o una alternativa conservadora marcada como provisional y aparte solo la acción insegura. Lo provisional no concede permisos. No publique enlaces vacíos ni controles sin implementar.

## Personas y cuentas

- **ME-REG-PERSONA-01.** Persona, cuenta, rol, institución, inscripción y autoría son cosas distintas. La autoría se guarda por referencia estable: editar un apellido no reasigna ventas. Una cuenta es «sin buzón» solo si un administrador la clasifica así; ni el dominio ni el rol bastan. Contrato completo en [IDENTIDAD](IDENTIDAD.md) y [AUTENTICACION](AUTENTICACION.md).

## Sin conexión y resultado incierto

- **ME-REG-OFFLINE-01.** Red, servicio y sesión son señales distintas. La cola conserva su UUID y espera una sesión vigente. La copia declara cuenta, rol, ámbito, fecha y vigencia, y se reemplaza completa. Un Service Worker nuevo no pierde operaciones. Límites y recuperación en [ME-PWA](../product/ME-PWA.md).
- Las confirmaciones de dinero son solo en línea y guardan su intención en la memoria de la sesión. Si se pierde, consulte el resultado autorizado antes de otra acción. Véase [recuperación](../product/ME-PWA.md#recuperación-de-finanzas-en-línea).
- Ante una escritura incierta, revalide la identidad y lea el recurso antes de ofrecer otra. Un 404 no prueba que no se guardó. Solo una acción explícita repite la misma intención con el mismo identificador. Se prueba cortando una respuesta real después del commit y comprobando la base y la auditoría con otra lectura.

## Cerrar una entrega

- **ME-REG-ACCEPTANCE-FIRST-01.** Antes de presentar un rol, recorra su trabajo diario en la interfaz servida, con lo permitido y lo denegado, en teléfono y escritorio, y deje por escrito lo ejecutado y lo pendiente. Una limitación aceptada se registra como tal, no como prueba superada.
- **ME-REG-CLOSE-01.** Dictamine por separado lo técnico, la seguridad e integridad, la preparación para PR, la aceptación humana, la aprobación estética, los dispositivos físicos y la autorización de producción.
- **ME-REG-OWNER-01.** El GO técnico no es aceptación humana ni estética. Una observación del propietario se cierra con evidencia por ID, no porque las suites pasen.
- Mantenga compatibles frontend, contratos, esquema, configuración y entorno de aceptación. Lo que estaba disponible sigue disponible durante una transición.

### Entrega estructurada por fase

El informe final es corto y tiene dos partes. Agregue solo los apartados que pida el hito.

- **Resumen sencillo.** Para el propietario, sin términos técnicos: qué cambió, cómo se usa, qué límites quedan y qué debe decidir.
- **Informe técnico para el asesor.** Causa y decisión, archivos y contratos, migraciones y permisos, pruebas con resultado, lo no probado, fallos heredados, almacenamiento, Git, commits y dictamen. Enlace la fuente en lugar de repetirla.

### ME-REG-STORAGE-01

- Registre el espacio libre de C y D antes y después. Presupuesto ordinario: 150 MB de evidencia por fase. Guarde resultados y capturas representativas, no series ni grabaciones.
- La evidencia de QA va en una carpeta separada de la aceptación: `E:\Codex-QA` si existe la unidad E, o `D:\Codex-QA`. `E:\CodexQA` está protegida.
- Borre al terminar lo que usted creó. De lo demás, haga primero un inventario con ruta, tamaño, propósito y riesgo, y espere autorización. Antes de borrar compruebe la ruta real, el contenido, que no esté en uso y que no haya enlaces.
- No se limpian: bases MySQL, respaldos, credenciales, configuración privada, worktrees, perfiles personales, dependencias activas ni archivos ajenos al QA.

## Git

- Conventional Commits en español, encabezado de hasta 72 caracteres, un tema por commit. Antes de confirmar revise el diff completo.
- Ramas cortas y descriptivas. `main` y `develop` se integran por PR. Rebase solo si no afecta trabajo compartido.
- Si el cierre requiere PR, entregue título y descripción listos para copiar. Prepararlos no autoriza abrirlo.
- LF en los archivos de texto. Los binarios los define `.gitattributes`.

## Dónde vive cada regla

| Archivo | Identificadores |
| --- | --- |
| Este archivo | ME-REG-PLAN-01, DECISION-01, PERSONA-01, OFFLINE-01, ACCEPTANCE-FIRST-01, CLOSE-01, OWNER-01, STORAGE-01 |
| [web](../../.claude/rules/web.md) | ME-REG-REUSE-01, AUTOUPDATE-01, BANDEJA-01, UX-01, LENGUAJE-01, NAVEGACION-01, CERO-01, DATA-01, CURRENCY-01, REFERENCE-01, DRILLDOWN-01, HELP-01, ONBOARDING-01, EXPORT-01, EXPORT-02 |
| [api](../../.claude/rules/api.md) | ME-REG-INTEGRIDAD-01, RELATION-01, CONTRACT-01, CROSSROLE-01, FINANCE-01, FINANCE-02 |
| [pruebas](../../.claude/rules/pruebas.md) | ME-REG-QA-01, QA-VERSION-01, ENV-01, EFFICIENCY-01 |
| [DESIGN](DESIGN.md) | ME-REG-DESIGN-01, DESIGN-02 |
| [ME-QA-PROTOCOL](ME-QA-PROTOCOL.md) | ME-REG-QA-HANDOFF-01 |
