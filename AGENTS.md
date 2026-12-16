# Guía para agentes de MasterExpress Control

## Inicio y fuentes de verdad

- Lea este archivo al inicio de cada tarea. La instrucción vigente del responsable define el alcance y la autorización. Antes de planificar o implementar, consulte y aplique las reglas pertinentes del [alcance V1](docs/product/ME-SCOPE-V1.md), la [línea base técnica](docs/engineering/BASELINE.md) y los [estándares de ingeniería](docs/engineering/STANDARDS.md). Verifique las afirmaciones sobre la aplicación actual con el código correspondiente. Para recorridos nuevos, complete [ME-REG-PLAN-01](docs/engineering/STANDARDS.md#lenguaje-operativo-navegación-e-integridad) antes de escribir código.
- Aplique el [procedimiento acumulativo de preguntas comerciales](docs/product/ME-PREGUNTAS-ERNESTO.md#procedimiento-acumulativo). Conserve IDs y decisiones, continúe con la regla vigente o una alternativa conservadora identificada como provisional y agrupe la revisión por hito. Difiera y oculte solo la acción que no pueda ejecutarse con seguridad.
- Si las fuentes difieren, documente la discrepancia y confirme la decisión con el responsable antes de implementar la parte afectada. Distinga capacidad implementada, habilitada, verificada y propuesta. Base44 sigue como legado donde el código todavía lo use. Laravel y React son la operación vigente de las capacidades ya migradas.

## Alcance, seguridad y Git

- Confirme raíz, estado de Git, archivos existentes y exclusiones. Defina las rutas escribibles para la tarea. Trate el resto como solo lectura y preserve los archivos y cambios del usuario. Detenga la operación afectada si hay riesgo de pérdida, exposición o conflicto.
- Evite scaffolding innecesario. No amplíe funcionalidades, instale paquetes o herramientas, cambie dependencias, ejecute migraciones ni reemplace archivos sin autorización explícita. No ejecute acciones destructivas.
- Mantenga secretos y datos personales fuera del código, las muestras, los logs y los informes. No lea, copie ni imprima valores de archivos de entorno durante el preflight. Use datos ficticios en QA y compruebe las exclusiones antes de proponer archivos para Git.
- Trate la inicialización, la creación de ramas, el staging, el commit, la configuración de remotos, el push, el PR, el merge y el deploy como autorizaciones separadas. Use rutas explícitas para el staging autorizado.

## Convenciones, QA y cierre

- Aplique [ME-REG-DESIGN-01](docs/engineering/DESIGN.md#me-reg-design-01) en las vistas de todos los roles, incluidos los futuros.
- Aplique [ME-REG-QA-01](docs/engineering/STANDARDS.md#me-reg-qa-01) y declare la evidencia y el resultado por requisito.
- Aplique las [reglas de lenguaje operativo, navegación e integridad](docs/engineering/STANDARDS.md#lenguaje-operativo-navegación-e-integridad) en las vistas, los contratos y los informes de todos los roles.
- Consulte las [reglas de recorrido e identidad](docs/engineering/STANDARDS.md#lenguaje-operativo-navegación-e-integridad), el [contrato de identidad](docs/engineering/IDENTIDAD.md) y la [entrega de QA](docs/engineering/ME-QA-PROTOCOL.md) cuando cambien la interacción, los datos de cuenta o el acceso.
- Use español de Colombia para el dominio y aplique los principios y convenciones de [STANDARDS](docs/engineering/STANDARDS.md). Reutilice patrones existentes cuando resuelvan la tarea.
- Registre puntos de control al cerrar el preflight, después de ejecutar las operaciones autorizadas y al verificar la entrega. Compare los cambios observados con el alcance permitido.
- Registre comandos, resultados y limitaciones con PASS, FAIL, BLOCKED o NOT TESTED. Mantenga visibles los fallos y distinga funciones probadas de las pendientes.
- Separe hechos, hallazgos heredados, supuestos, propuestas y decisiones pendientes. Informe cambios, pruebas, riesgos y estado Git. Cierre con GO, NO-GO o BLOCKED y deténgase en el punto de control solicitado.

## Índice

La instrucción vigente manda. Estas fuentes se consultan solo en la parte que aplica:

- Planificación, reutilización, roles, contratos, entorno, finanzas, operación sin conexión, cierre, eficiencia y almacenamiento: [STANDARDS](docs/engineering/STANDARDS.md).
- Composición visual: [DESIGN](docs/engineering/DESIGN.md).
- Aprendizajes de acceso, correo, integridad y QA: [ME-LESSONS](docs/engineering/ME-LESSONS.md).
- Cómo se acredita una prueba y la versión realmente servida: [ME-QA-PROTOCOL](docs/engineering/ME-QA-PROTOCOL.md) y [ME-REG-QA-VERSION-01](docs/engineering/STANDARDS.md#me-reg-qa-version-01).
- Reglas de negocio y permisos: [ME-BUSINESS-RULES](docs/product/ME-BUSINESS-RULES.md) y [ME-PERMISOS](docs/product/ME-PERMISOS.md).
- Observaciones, checkpoints y aceptación de Vendedor: [ME-VEN-08](docs/engineering/ME-VEN-08.md). Consulte la [autorización provisional por ceremonia](docs/product/ME-BUSINESS-RULES.md#asignación-por-ceremonia-provisional-de-me-ven-08b), la [venta de varios paquetes](docs/product/ME-BUSINESS-RULES.md#varios-paquetes-en-una-venta) y la [preparación acotada sin conexión](docs/product/ME-PWA.md#preparación-de-registros-de-graduandos-en-me-ven-08d).
- Alcance del Vendedor: [ME-VENDEDOR](docs/product/ME-VENDEDOR.md).
- Auditoría de Vendedor y preparación del PR: [ME-CLOSE-VEN](docs/engineering/ME-CLOSE-VEN.md). Especificación de Finanzas: [ME-FINANZAS](docs/product/ME-FINANZAS.md). Cierre técnico de Finanzas: [ME-CLOSE-FIN](docs/engineering/ME-CLOSE-FIN.md). Auditoría del propietario y cierre operativo ME-FIN-FINAL: [ME-FIN-05](docs/engineering/ME-FIN-05.md).
- PWA: [ME-PWA](docs/product/ME-PWA.md).
- Inventario, Taller y Producción: [ME-INVENTARIO](docs/product/ME-INVENTARIO.md), [referencias F0](docs/product/inventario-f0.html) y [decisiones pendientes](docs/product/ME-PREGUNTAS-ERNESTO.md#inventario-taller-y-producción-en-me-inv-f0). Aplique la [entrega estructurada por fase](docs/engineering/STANDARDS.md#entrega-estructurada-por-fase).
- Decisiones abiertas: [ME-PREGUNTAS-ERNESTO](docs/product/ME-PREGUNTAS-ERNESTO.md).
