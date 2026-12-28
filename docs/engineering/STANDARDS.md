# Estándares de ingeniería

La operación migrada usa React con JSX y TypeScript, Vite, Laravel y MySQL. Base44 permanece en las rutas heredadas identificadas en la [línea base](BASELINE.md). Cada migración, actualización mayor o incorporación de dependencias requiere autorización.

## Principios

- Aplique DRY, KISS, YAGNI y SOLID de forma proporcional al problema. Separe responsabilidades, prefiera soluciones pequeñas y reutilice componentes y reglas de dominio compartidas.
- Aplique seguridad por defecto y Fail Fast. Rechace entradas inválidas en el límite correspondiente antes de producir efectos y devuelva errores útiles sin exponer detalles sensibles.
- Mantenga una fuente de verdad por dato. Diseñe operaciones repetibles o reintentables con idempotencia y preserve la consistencia ante fallos parciales. Mantenga las reglas de dominio aislables y comprobables.

## Idioma, nombres y comentarios

- Use español de Colombia en el código de dominio, los identificadores propios, los comentarios y la documentación. Evite tildes en identificadores y conserve los nombres obligatorios de frameworks y librerías.
- Use `camelCase` para variables y funciones, `PascalCase` para clases y componentes y `UPPER_SNAKE_CASE` para constantes globales. Use `kebab-case` en archivos y directorios nuevos cuando corresponda, y `snake_case` en tablas y columnas propias. Respete las convenciones requeridas por frameworks y herramientas. Evite renombrados automáticos del código existente.
- Documente decisiones, restricciones de negocio y contratos. Use JSDoc o PHPDoc cuando aclaren entradas, salidas, efectos o errores. Omita comentarios que repitan instrucciones del código o describan funciones triviales.
- Use las marcas de Better Comments según el propósito del comentario.

```text
// * Información importante.
// ! Advertencia crítica.
// TODO: Tarea concreta pendiente.
// ? Cuestión por revisar.
```

## Reglas de interfaz y datos para nuevas fases

- Explique las acciones al usuario con términos del dominio. Reserve los detalles de Base44, Laravel, QA e infraestructura para documentación técnica.
- Use acciones compactas con texto comprensible, foco visible y un área táctil suficiente. Verifique el contraste en Claro, Oscuro y Sistema.
- Valide entradas numéricas según el dominio tanto en React como en Laravel. Compruebe unidad, rango, precisión y condiciones transversales antes de persistir.
- En listados extensos, reutilice búsqueda, filtros y paginación. Aplique los filtros y los límites en el servidor.
- Defina métricas con una fuente autoritativa, reglas compartidas y unidades coherentes entre pantallas.
- Aplique filtros ordinarios al cambiar el control y espere 300 ms en las búsquedas de texto. Reinicie la página, conserve los demás filtros y cancele consultas desplazadas con TanStack Query. Ofrezca «Limpiar filtros» y consulte únicamente rangos válidos.
- Presente fechas con `fechaColombiana`. Aplique `America/Bogota` a instantes y conserve el día de las fechas civiles. Los contratos API y archivos de intercambio conservan sus formatos documentados.
- Reutilice `CampoImporte` para pesos enteros y valide precisión, límite y formato en Laravel. Mantenga ceros iniciales en documentos, teléfonos, referencias y recibos.

### Lenguaje operativo, navegación e integridad

- **ME-REG-LENGUAJE-01.** Identifique personas, operaciones y estados con el vocabulario de trabajo. Por ejemplo, use «Responsable», «Cuenta afectada» y «Gasto». Muestre una referencia técnica solo cuando sirva para rastrear una operación y el usuario tenga permiso.
- **ME-REG-NAVEGACION-01.** Desde un registro, abra los módulos relacionados en el ámbito exacto del registro mediante filtros visibles. Laravel vuelve a validar el ámbito y los permisos en el destino. Conserve una forma clara de limpiar los filtros.
- **ME-REG-INTEGRIDAD-01.** Obtenga datos derivados de su relación autoritativa. El total de inscritos se calcula a partir de las inscripciones. Los agregados de un listado corresponden a toda la consulta autorizada. Los detalles, las fórmulas y el recorte de los archivos se mantienen coherentes con el contrato del servidor.
- Al depender de una consulta periódica, mida el retraso con sesiones activas y comunique la cadencia observada. Muestre la falta de información como tal cuando el servidor o la copia requerida no estén disponibles.
- **ME-REG-PLAN-01.** Antes de construir una pantalla, un formulario, una acción o un módulo, describa quién hace el trabajo, para qué y en qué contexto. Identifique los datos conocidos, su fuente autoritativa, los permisos y el ámbito, las dependencias entre roles y el recorrido mínimo con sus acciones principales y secundarias. Defina carga, vacío, error, éxito, excepciones e interrupciones. Revise móvil, accesibilidad, seguridad e integridad. Para cada aceptación deje ejemplos con actor, entrada, restricciones y resultado esperado en casos normales, negativos y de recuperación. Una composición que el propietario todavía no revisó permanece como propuesta.
- **ME-REG-DECISION-01.** Para cada decisión comercial, consulte y mantenga el [registro acumulativo](../product/ME-PREGUNTAS-ERNESTO.md#procedimiento-acumulativo). Conserve el ID y la historia, documente regla, motivo, riesgo, alcance y momento de revisión. Mantenga la operación ya autorizada y aparte solo la acción insegura. Una excepción provisional no concede permisos ni equivale a aprobación. No publique acciones diferidas, enlaces vacíos o controles sin implementación. Al separar un módulo preserve la capacidad vigente hasta comprobar paridad.
- **ME-REG-UX-01.** Reutilice el dato o la prueba vigente del mismo recorrido cuando el servidor pueda garantizar su alcance. Resuelva la tarea dentro de su contexto y conserve filtros, selecciones y entradas editables ante fallos recuperables. Retire campos, pasos, botones, modales o confirmaciones que repitan la tarea. Distinga guardar un borrador, registrar una operación y confirmar su resultado. Verifique la contraseña temporal una vez y exija un ingreso nuevo si vence la prueba. Renueve la sesión actual después de un cambio voluntario autorizado cuando el [contrato de sesión](AUTENTICACION.md#política-de-sesión) lo permita. Justifique toda excepción de seguridad y acredite ambos recorridos en QA.
- **ME-REG-PERSONA-01.** Distinga a la persona, la cuenta, el rol, la institución, la inscripción y la autoría. Capture los datos mínimos, autorice y audite la edición, e identifique a los autores por su referencia estable. Por ejemplo, editar apellidos no reasigna ventas. Una cuenta interna sin buzón solo existe cuando un administrador la clasifica de forma explícita; el dominio, el rol o la falta de verificación no bastan. El titular cambia ese identificador con una prueba de identidad vigente o la contraseña actual, sin marcarlo como correo verificado ni habilitar recuperación por buzón. Verifique el nombre antes y después, el permiso y la identidad histórica según el [contrato de identidad](IDENTIDAD.md).
- **ME-REG-REUSE-01.** Reutilice autenticación, `PanelOperativo`, perfil, `CampoImporte`, `CampoContrasena`, `ConfirmacionAccion`, `Paginador`, `fechaColombiana`, `IndicadorConexion`, `SelectorTema`, Sonner, Radix y el cliente de sesión. Un componente nuevo exige que el existente no cubra el caso.
- **ME-REG-RELATION-01.** Cada entidad tiene una fuente autoritativa. Los roles reutilizan las relaciones existentes. Una instantánea histórica se conserva solo cuando el dato debe permanecer aunque cambie el catálogo, como el precio o la autoría de una venta. Obligación: no duplicar instituciones, eventos, ceremonias, ventas ni pagos. Alcance: lecturas y proyecciones de todos los roles. Excepción: el folio, el precio y el paquete guardados en la venta. Ejemplo: Conciliación muestra el nombre de la ceremonia y envía su identificador. Comprobación: el mismo identificador produce las mismas cifras en la interfaz, la API, SQL y Excel.
- **ME-REG-CROSSROLE-01.** Cada rol entra por el destino de su código vigente. El cliente no concede alcance. Laravel vuelve a autorizar acción, recurso y ámbito en cada lectura, mutación y reintento. Una operación visible para otro rol se prueba en el recorrido real, con un caso permitido y uno denegado, sin ampliar las facultades de quien participa. Esta ampliación cubre la propuesta ME-REG-CROSSROLE-02; no se crea un identificador duplicado.
- **ME-REG-ACCEPTANCE-FIRST-01.** Antes de presentar un rol al propietario, documente el recorrido humano, la función real, la coherencia con los roles relacionados, el comportamiento en teléfonos y escritorios, y los estados de carga, vacío, error y permiso. Obligación: distinguir lo ejecutado de lo pendiente. Alcance: el cierre de cada rol de V1. Excepción: una limitación aceptada por el propietario se registra como tal y no como prueba superada. Ejemplo: las constancias propias se consultan tras cerrar la sesión; la congelación de encabezados de Excel queda fuera de V1. Comprobación: matriz de la fase con evidencia por requisito. La aceptación humana sigue siendo del propietario, según ME-REG-CLOSE-01 y ME-REG-OWNER-01.
- **ME-REG-CONTRACT-01.** Conserve los contratos publicados. `operation_id` es un UUID estable por actor y contenido, sujeto a la sesión y a la autorización vigentes. Un reintento idéntico devuelve el resultado original solo si el ámbito sigue autorizado. Otro contenido con el mismo identificador devuelve conflicto. El cliente no envía actor, rol ni precio. Persista el identificador y el contenido antes del envío. Conserve ambos al reintentar y al recuperar una respuesta desconocida. Solo un borrador sin enviar admite edición.
- Para confirmaciones financieras exclusivamente en línea, la conservación previa de intención y UUID de ME-REG-CONTRACT-01 se limita a memoria de la sesión mientras no esté autorizada la persistencia local. Tras perderla, consulte el resultado autorizado antes de decidir otra acción. Véase [recuperación](../product/ME-PWA.md#recuperación-de-finanzas-en-línea).
- **ME-REG-ENV-01.** El preflight registra worktree, SHA, origen servido, puertos, esquema, migraciones aplicadas y flags efectivos. Un HTTP 200 de salud no acredita el resto de las operaciones. Una migración escrita no equivale a una migración aplicada.
- **ME-REG-FINANCE-01.** Aplique las [reglas de dinero](../product/ME-BUSINESS-RULES.md#dinero) en interfaz, API, SQL, informes y Excel. Preserve históricos, separe registro y confirmación, valide al actor y la capacidad disponible bajo transacción y pruebe concurrencia con procesos independientes. Identifique la información oficial, local, desactualizada y desconocida.
- **ME-REG-OFFLINE-01.** Distinga red, servicio y sesión autorizada. La cola conserva su UUID y espera sesión vigente. La copia declara instalación, cuenta, rol, ámbito, fecha, integridad y vigencia. Proteja credenciales e identidad al cambiar de cuenta, revalide el contrato en Laravel y compruebe que una actualización del Service Worker no pierde operaciones. La apertura en frío sin red es pública. Aplique los límites de almacenamiento y recuperación de [ME-PWA](../product/ME-PWA.md).
- **ME-REG-CLOSE-01.** Cada cierre emite dictámenes independientes sobre GO técnico, integridad y seguridad del alcance, preparación para PR, aceptación humana, aprobación estética, dispositivos físicos y autorización de producción. Registre bloqueos concretos y niveles sin comprobar con su alcance.
- **ME-REG-EFFICIENCY-01.** Reutilice la evidencia del código que no cambió. No repita matrices masivas ni suites completas para un cambio que no las afecta. La evidencia nueva se limita al comportamiento tocado.

## React, TypeScript y formularios

- Migre de JSX a TSX de forma incremental cuando se autorice. Avance hacia TypeScript estricto y justifique cualquier uso de `any`.
- Reutilice componentes accesibles con responsabilidades claras. Llame los Hooks en el nivel superior, gestione las dependencias de los efectos y limpie suscripciones y solicitudes cuando corresponda.
- Derive valores cuando sea posible y evite duplicar estado y solicitudes. Defina estados de carga, vacío, éxito y error recuperable. Capture errores en el límite adecuado y use carga diferida donde aporte valor.
- Use etiquetas persistentes, instrucciones concretas y errores asociados al campo. Valide según el contexto antes de enviar y vuelva a validar en la capa de servidor que persiste los datos. Conserve la entrada ante errores recuperables y evite envíos duplicados.

## Estilos y accesibilidad

- Diseñe primero para teléfono y compruebe también tableta y escritorio. Mantenga accesibles las acciones con zoom, textos largos y tablas anchas.
- Reutilice Tailwind y los componentes shadcn/ui existentes. Use tokens visuales semánticos para los modos claro y oscuro y evite sistemas de estilos duplicados. Use BEM en CSS o SCSS personalizado cuando ayude. Evite imponer `font-size: 62.5%` global.
- Tome WCAG AA como objetivo. Use HTML semántico, nombres accesibles, orden de tabulación lógico, foco visible y tamaños táctiles adecuados. Compruebe teclado y foco en diálogos. Acompañe el color con texto o un indicador equivalente.

### Avisos de operación y emisión de credenciales

- Use Sonner para resultados satisfactorios ordinarios. El aviso dura aproximadamente cuatro segundos y ofrece cierre manual. En celular y tableta, Taller usa una franja que no tapa controles, según [DESIGN](DESIGN.md#cierre-funcional-del-administrador-maestro). Mantenga un solo mensaje de éxito por operación. Use AlertDialog antes de operaciones sensibles, alertas persistentes para fallos que exigen intervención y mensajes vinculados al campo cuando haya una corrección de formulario.
- Emita credenciales temporales con un generador criptográfico y longitud mínima vigente. El rol puede servir de prefijo legible y el resto debe conservar entropía suficiente. Consulte el estado y la fecha a través de la auditoría de emisiones y cambios efectivos. Exija cambio al primer ingreso. Entregue la contraseña en la respuesta autorizada con no-store y muéstrela en el diálogo bajo acción explícita. Conserve únicamente el hash y el estado de cambio pendiente. Excluya credenciales de auditorías, logs, caché, capturas y reportes.
- Identifique paquetes con referencias legibles y únicas. Valide su unicidad en Laravel y en la base de datos. Conserve las referencias históricas de paquetes inactivos y retirados.

## Laravel y PHP

- Aplique PSR-12 y las convenciones oficiales de Laravel cuando se implemente el backend. Use Eloquent con relaciones explícitas y prevenga consultas N+1. Use Form Requests para validación y Policies o Gates para autorización.
- Versione las migraciones y use transacciones en operaciones críticas. Use jobs, colas y notificaciones cuando el proceso lo justifique. Evite paquetes o capas innecesarias.

## Base de datos, finanzas y auditoría

- Use claves foráneas, restricciones de integridad, índices justificados y consultas parametrizadas. Proteja las operaciones concurrentes y separe los datos reales de los de pruebas.
- Represente importes exactos. Comparta las reglas acordadas de cálculo y redondeo entre operaciones, vistas y reportes y compruébelas con resultados esperados. Preserve movimientos históricos sensibles y registre los ajustes como movimientos nuevos cuando la regla de negocio lo contemple.
- Audite operaciones importantes con actor, fecha, acción y referencia mínima. Valide con el responsable qué eventos registrar, quién puede consultarlos y cuánto tiempo conservarlos. La autorización de ceremonia y el alta operativa provisional siguen la regla de [negocio](../product/ME-BUSINESS-RULES.md#asignación-por-ceremonia-provisional-de-me-ven-08b).

## Seguridad

- Mantenga credenciales fuera del código y de Git. Valide autenticación y permisos en servidor y aplique mínimo privilegio por usuario, operación y recurso.
- Proteja contra CSRF y XSS según el contexto. Valide entradas y archivos en los límites de confianza. Evite datos sensibles innecesarios en logs, errores, clientes y exportaciones.
- V1 se mantiene sin MFA según el [alcance aprobado](../product/ME-SCOPE-V1.md). No use la autenticación insegura de la base actual de Base44 con usuarios ni datos empresariales reales.

## QA

### Plantilla de aceptación de un rol

Antes de presentar un rol: comprenda el trabajo diario, verifique el contexto, recorra las tareas humanas, fije el diseño funcional, escriba requisitos y restricciones, implemente sobre lo existente, pruebe lo permitido y lo denegado, mire la interfaz servida, confirme que el navegador ejecuta esa compilación y deje la autocrítica con lo pendiente. El detalle ya está en UX-01, PLAN-01, QA-01, PERSONA-01, CROSSROLE-01, QA-VERSION-01 y DESIGN-02.

### ME-REG-QA-VERSION-01

Antes de entregar una interfaz, demuestre que el navegador ejecuta la compilación publicada por el servidor de esa entrega. Obligación: contrastar el commit, el HTML servido, el bundle ejecutado y la URL. Alcance: todo rol y toda revisión humana. Excepción: una maqueta estática se identifica como maqueta y no acredita la aplicación. Ejemplo: el panel de Finanzas no puede mostrar «Actualizar» ni «Pesos colombianos» si el código vigente ya los retiró. Comprobación: solicitar el HTML con `no-store`, abrir el JavaScript que ese HTML referencia y recorrer la pantalla en un navegador. Un árbol Git limpio o una compilación exitosa no bastan. Un asset con hash que ya no está en el HTML vigente no puede seguir ejecutando la aplicación anterior. La actualización de una pestaña abierta recarga el documento y conserva IndexedDB.

### ME-REG-QA-01

Registre cada requisito por separado y conserve el comando, entorno, evidencia, resultado y limitación por nivel.

| Nivel | Qué acredita |
| --- | --- |
| QA visual | Composición renderizada, legibilidad, foco y comportamiento adaptable contrastados con la referencia aprobada. |
| QA con respuestas ficticias | Estados y comportamiento de React con los datos e interacciones simulados especificados. |
| QA backend | Contratos, persistencia, autorización, validación y concurrencia cubiertos por las pruebas ejecutadas. |
| Integración real | Operaciones recorridas con React, Laravel, MySQL y sesiones reales de QA, con contratos observados y sin interceptar la operación que se certifica. |
| QA externo | Estado registrado por el servicio externo, correlacionado con la operación y su momento. |
| Aceptación humana | Resultado confirmado por el propietario o titular, en la versión, sesión y entorno indicados. |

Una ruta interceptada acredita la conducta con datos simulados y el HTML de Vite acredita la disponibilidad de interfaz. Las mutaciones se acreditan con su resultado y persistencia en Laravel. HTTP 202 acredita la recepción de una solicitud para procesamiento. La aceptación SMTP y la entrega reportada por el proveedor se registran por separado. La recepción del titular exige su confirmación. La ausencia de desbordamientos acredita el control geométrico. La aprobación estética corresponde al propietario. Use PASS solo para el nivel efectivamente comprobado y marque los demás estados por separado. Aplique [ME-REG-CLOSE-01](#lenguaje-operativo-navegación-e-integridad) al dictamen final.


- Contraste cada vista afectada con la referencia de [ME-REG-DESIGN-01](DESIGN.md#me-reg-design-01) en teléfono, tableta y escritorio y en los temas aplicables. La ausencia de desbordamiento es una comprobación técnica. Un estado corto se lee completo en una línea, según [ME-REG-DESIGN-02](DESIGN.md#me-reg-design-02). Registre por separado la fidelidad visual y la aprobación del propietario.
- `npm run lint` ignora únicamente `qa.local/**`, que son artefactos de prueba fuera de Git. El código versionado permanece sujeto al lint.
- Use pruebas unitarias, de integración y de navegador según el riesgo. Use datos sintéticos poblados y cubra permisos positivos y negativos, estados excepcionales y recuperación, teclado, temas y tamaños, e integridad de datos y consumidores compartidos cuando se vean afectados. Aplique el [handoff](ME-QA-PROTOCOL.md) antes del cierre.
- Ejecute de forma autónoma las comprobaciones autorizadas. Reserve la intervención del titular para credenciales privadas y decisiones de aceptación.
- Aísle las pruebas automatizadas del almacenamiento persistente de aceptación y use datos ficticios. No modifique datos reales durante QA ni altere pruebas para ocultar fallos. Genere artefactos de compilación o prueba solo en rutas autorizadas.
- Registre comando, alcance, resultado y limitaciones. Use **PASS** para una comprobación satisfactoria, **FAIL** ante un resultado incorrecto, **BLOCKED** cuando una condición impide comprobar y **NOT TESTED** cuando la comprobación no se ejecutó. Declare verificadas únicamente las funciones probadas.

Las entregas deben diferenciar QA aislado de aceptación persistente. Mantenga compatibilidad obligatoria entre frontend, contratos API, esquema de base de datos, configuración efectiva y entorno persistente de aceptación hasta autorizar las migraciones necesarias. Verifique la disponibilidad de aceptación al cerrar la entrega y preserve operativos los módulos previamente disponibles durante la transición.

### Entrega estructurada por fase

Esta regla es obligatoria para todas las fases futuras de todos los roles, desde planificación hasta cierre. La respuesta de entrega contiene exactamente dos secciones principales. Respete los apartados adicionales exigidos por el hito.

- **PARA EL PROPIETARIO.** Explique objetivo, alcance entregado o propuesto, recorrido humano, relación entre roles, acceso verificable a la evidencia, resultados, límites, decisiones y próxima revisión o aprobación. Incluya referencias revisables y ejemplos cuando la fase los requiera.
- **PARA CHATGPT.** Incluya un informe técnico estructurado y completo en la propia entrega. Registre preflight y checkpoints, diagnóstico y causa, arquitectura y cambios, archivos, contratos, entidades y migraciones, permisos y validaciones, escenarios, requisitos y evidencia por nivel, configuración sin secretos, PHPUnit y aserciones si aplica, navegador, diseño adaptable, accesibilidad, PWA, integración entre roles, regresiones, fallos heredados, limitaciones, almacenamiento, estado Git, commit y publicación, riesgos y dictámenes. Use **N/A** para apartados ajenos a la fase. Las referencias canónicas complementan el informe. Conserve las tablas, casos y evidencia exigidos por el hito en el informe o en un artefacto canónico individualmente trazable.

En ambos apartados identifique el checkpoint. Aplique ME-REG-QA-01 y ME-REG-CLOSE-01, con evidencia separada para planificación, funcionamiento comprobado, aceptación humana y autorización de producción según corresponda. Una fase con visor estático acredita el nivel de referencia visual verificado. Los informes de fases anteriores conservan el formato con el que fueron entregados.

### ME-REG-STORAGE-01

- Registre el espacio libre en C y en las unidades de trabajo disponibles antes y después. Use un presupuesto ordinario de 150 MB de evidencia por fase. Conserve resultados estructurados, un resumen y las capturas representativas o de defectos que sustenten un resultado. Evite grabaciones y series de capturas por tema y ancho.
- Elija y registre una carpeta física de QA separada de las raíces de aceptación. Prefiera E si está disponible y es apropiada, y D como alternativa a C. Cuando `E:\CodexQA` figure como protegida, use una ruta hermana como `E:\Codex-QA`. Reutilice las dependencias y conserve una compilación por checkpoint que deba quedar disponible. Cree perfiles desechables solo para los escenarios que requieran aislar sesión o almacenamiento.
- Planifique la limpieza al cierre de cada fase. Inventaríe solo las rutas atribuidas al proyecto y registre propósito, tamaño, regeneración y riesgo. Antes de borrar compruebe autorización, ruta canónica, composición, ausencia de uso y de enlaces o puntos de unión. Conserve el registro esencial y las pruebas únicas de una aceptación pendiente. Verifique la recuperación de lo regenerable y registre rutas retiradas, tamaño de los archivos y espacio libre observado por separado.
- Excluya de la limpieza automatizada todos los datadirs, respaldos, restauraciones y clones protegidos, configuración privada, credenciales, worktrees, perfiles personales, dependencias activas y archivos ajenos al QA. Preserve manifiestos, scripts y datos necesarios para la aceptación. Cualquier limpieza se limita al inventario revisado de esa fase.

## Git y agentes

- Identifique las composiciones de referencia en el plan. Antes del cierre revise el diff completo, corrija defectos reproducibles del alcance y repita las pruebas afectadas. Enlace las decisiones aprobadas, provisionales y pendientes a sus fuentes canónicas.

- Aplique [AGENTS.md](../../AGENTS.md) al inicio de cada tarea. Revise estado, exclusiones y cambios ajenos. Prepare cambios acotados y revise los nombres, el diff y el contenido antes del commit. Mantenga secretos y artefactos generados fuera de Git.
- Use Conventional Commits en español con un encabezado de máximo 72 caracteres y ramas de nombre corto y descriptivo. Tras la línea base, integre por PR y evite el push directo ordinario a `main` y `develop`. Haga rebase solo si es seguro y no afecta trabajo compartido sin coordinación.
- Use versionado semántico y actualice el `CHANGELOG` en las publicaciones de versiones. Mantenga LF en archivos de texto y conserve los binarios mediante las reglas de `.gitattributes`.
- Confirme por separado la autorización de commit, push, PR, merge y deploy, además de las demás operaciones enumeradas en la guía para agentes.
- Cuando el cierre requiera PR, entregar título y descripción completos, listos para copiar y pegar, con alcance, cambios, pruebas y límites, migraciones, riesgos y pendientes. Preparar el texto no autoriza abrir el PR.

### Confirmaciones en línea con resultado incierto

Asegure la intención sin esperar un renderizado. Una escritura incierta exige revalidar identidad y recurso con una lectura antes de ofrecer otra escritura. Resuelva una operación confirmada con la autoría del servidor. Solo una acción explícita puede repetir la misma intención e identificador. Verifique el caso posterior al commit interrumpiendo una respuesta real y cotejando el registro y su auditoría en otra lectura. Compruebe además una interrupción previa a la escritura. Estos controles se ejercitan en [F2-10 a F2-25](../product/ME-FINANZAS.md#entrega-de-me-fin-f2).

- **ME-REG-BANDEJA-01.** Que un registro deje una bandeja no prueba su resultado. Sin la respuesta autorizada, presente el estado por comprobar y oriente el cotejo con el responsable. Una intención ya enviada no vuelve a ser editable hasta conocer su resultado, y una revisión cambiada exige otro cotejo con otra intención. Revalide la sesión antes de presentar una constancia tardía. Prueba: F3-17, F3-18, F3-27 a F3-31 y F3-72.
- **ME-REG-EXPORT-01.** Un archivo privado se genera con una consulta nueva del contrato autoritativo, después de comprobar cuenta, filtros y conexión, y nunca con datos en memoria ni de forma automática al reconectar. El servidor decide el máximo y un rechazo tardío no deja archivo parcial. Las hojas conservan signo, texto exacto de enteros largos y ceros, y neutralizan fórmulas en texto. Prueba: F3-50 a F3-59 y `tests/finanzas-excel.mjs`.
- **ME-REG-CERO-01.** Distinga cero acreditado, ausencia de resultados, indisponibilidad del módulo y fallo de consulta. Solo el primero presenta importes. Retire las cifras cuando cambie el criterio o los filtros sean inválidos. Prueba: F3-03, F3-04 y F3-33.
- Toda mutación del POST de dinero exige el token CSRF de la sesión verificada, incluso desde el mismo origen. Prueba: `SesionTest` y F3-32.

### Reglas de ME-FIN-05

Cada regla indica finalidad, alcance, obligación, excepción, ejemplo, antipatrón y la prueba mínima. Una fase futura demuestra las reglas que le apliquen. Citarlas en el cierre no sustituye esa prueba. El detalle de la auditoría está en [ME-FIN-05](ME-FIN-05.md).

- **ME-REG-ONBOARDING-01.** La bienvenida explica el rol con el nombre de la persona y solo módulos existentes. Aparece una vez por cuenta y rol, después del cambio de la contraseña temporal, y se recuerda en `guias_rol`. Quien ya tenía el rol al migrar no la recibe de forma retrospectiva. Mi perfil la vuelve a abrir. Excepción: si falta la tabla, la sesión trata los roles actuales como vistos para no bloquear el ingreso. Antipatrón: guardar «ya vista» solo en el navegador. Prueba: `FolioYGuiaTest` y el recorrido de una cuenta nueva.
- **ME-REG-HELP-01.** El encabezado operativo ofrece ayuda con un botón de interrogación, nombre accesible, clic, toque, Enter, Espacio y Escape. El puntero puede ampliarla, pero no es el único camino. El texto dice para qué sirve y qué comprobar, sin repetir el título. Excepción: una pantalla heredada fuera del recorrido no se altera solo para añadir el icono. Antipatrón: un tooltip que solo aparece al pasar el puntero. Prueba: abrir y cerrar la ayuda con teclado en el módulo modificado.
- **ME-REG-AUTOUPDATE-01.** Una vista visible se revalida tras mutar, al recuperar el foco, al recuperar la red y en su intervalo mientras sigue montada. El Panel Principal de Finanzas no muestra Actualizar cuando la consulta está vigente. El reintento queda para el fallo. Una consulta periódica no se llama tiempo real. Excepción: una vista inactiva no consulta. Antipatrón: presentar una cifra antigua o desconocida como cero actual. Prueba: intervalo configurado y ausencia del botón en el estado correcto. Complementa ME-REG-CERO-01.
- **ME-REG-REFERENCE-01.** La venta visible usa el folio interno `V-` y seis dígitos. El UUID, la serie y referencia del recibo, y una referencia bancaria si existiera, siguen siendo datos distintos. El folio es aditivo, único y no se reasigna en un reintento. No es talonario, factura ni referencia bancaria. Antipatrón: usar los primeros caracteres del UUID como identidad. Prueba: `FolioYGuiaTest`.
- **ME-REG-DATA-01.** Lo desconocido, lo antiguo y lo pendiente de revalidar se nombran como tales. No se inventa soporte, referencia bancaria ni confirmador. La persona que registró el recibo no es el vendedor, y la fecha de registro no es la de confirmación ni la del desembolso. Antipatrón: «Confirmado por: Pendiente» cuando el estado ya lo dice. Prueba: ficha de recaudo y constancia de gasto.
- **ME-REG-CURRENCY-01.** Lo que ve la persona y lo que exporta el archivo usan `$` y el formato de pesos. No se añade la etiqueta COP. Los nombres `_cop`, la moneda del contrato y `formatoCOP` se conservan. Antipatrón: «Importe COP» o «Pesos colombianos · COP» junto a un valor que ya lleva `$`. Prueba: `tests/moneda-visible.mjs`.
- **ME-REG-EXPORT-02.** El archivo de una consulta amplia tiene título, encabezados legibles, anchos, autofiltro, fecha de generación, período o corte en el nombre y totales pertinentes. El importe seguro es numérico con formato `$`. El entero que no cabe en un número seguro sigue como texto. No se afirma congelación de encabezados, ajuste de texto ni color de marca si la biblioteca no los escribe. El nombre no usa la fecha de descarga como si fuera el período. Antipatrón: `conciliacion-2026-12-10.xlsx` para un corte, o un archivo parcial al superar 1.000 ventas. Prueba: `tests/finanzas-excel.mjs` y el XML del xlsx. Conserva ME-REG-EXPORT-01.
- **ME-REG-FINANCE-02.** Registrado, confirmado, por verificar, saldo y máximo pueden coincidir en un caso y siguen siendo conceptos distintos. Finanzas muestra en la ficha el total, el recaudo confirmado, lo por verificar y el saldo. El máximo permanece en Vendedor y en el informe detallado. No se reparte un abono entre paquetes. Antipatrón: ocultar el máximo también en el contrato que lo usa para limitar otro abono. Prueba: la venta de control 500.000 / 200.000 / 120.000 / 80.000 / 380.000 / 300.000.
- **ME-REG-DRILLDOWN-01.** El desglose de un indicador repite el valor, el período, el ámbito y el criterio de origen. Solo abre registros si ese listado ya está autorizado y aplica los mismos filtros. Si no, se queda en el agregado. Antipatrón: una lista ficticia o un enlace a ventas que ignora el filtro de institución del corte. Prueba: conciliación con y sin ID de ámbito.
- **ME-REG-OWNER-01.** El GO técnico no es aceptación humana ni aprobación estética. Cada fase registra qué observación quedó resuelta, cuál sigue bloqueada y cuál no se probó. Antipatrón: declarar cerrada una auditoría del propietario porque las suites anteriores estaban en PASS. Prueba: matriz de la fase con evidencia por ID.
