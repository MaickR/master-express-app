# Aprendizajes permanentes

Estos aprendizajes quedan como reglas. El identificador vive en [STANDARDS](STANDARDS.md). Aquí se conserva la causa, sin repetir la matriz de cada fase.

| Aprendizaje | Regla |
| --- | --- |
| Una pantalla de acceso no acredita un ingreso. Hay que comprobar cookie, CSRF, sesión, rol, vigencia y flag del módulo. | ME-REG-ENV-01 y el contrato de autenticación |
| No se atribuye un fallo al frontend sin la respuesta del servidor. | ME-REG-QA-01 |
| Se reutiliza Fortify, Sanctum, hash, cambio inicial y revocación. V1 no agrega MFA. | ME-REG-REUSE-01 |
| Solicitud, encolado, aceptación, entrega y consumación de un correo son estados distintos. No se reenvía un desafío vencido ni se exponen OTP, tokens o contraseñas. | ME-REG-QA-01 |
| Ninguna pantalla se programa sin propósito y composición. Mobile first, tres temas, contraste de controles reales, 44 px, Radix, shadcn, Sonner y Lucide. | ME-REG-DESIGN-01 y ME-REG-PLAN-01 |
| Persona, cuenta, inscripción, ceremonia, institución, vendedor y venta no se mezclan. Los totales salen de la relación autoritativa. El precio histórico no se reescribe. | ME-REG-INTEGRIDAD-01 y ME-REG-FINANCE-01 |
| Mocks, backend, integración real, proveedor externo y aceptación humana se dictaminan por separado. | ME-REG-QA-01 y ME-REG-CLOSE-01 |
| Worktree, SHA, puertos, esquema y migraciones aplicadas se verifican juntos. Un HTTP 200 no acredita toda la operación. | ME-REG-ENV-01 |
| La respuesta de salud y la vigencia de la sesión son señales distintas. Las navegaciones con filtros deben caer en la pantalla pública al abrir en frío sin red. Las pruebas usan una compilación que registre el Service Worker. | ME-REG-OFFLINE-01 y ME-REG-QA-01 |
| Una descarga parcial puede desplazar una copia útil y aparentar una actualización válida. Se valida la cardinalidad del ámbito y se reemplaza la copia completa solo tras confirmar la transacción local. | ME-REG-INTEGRIDAD-01 y ME-REG-OFFLINE-01 |
| No se borran datadirs MySQL, respaldos, EFS, DPAPI ni worktrees. La evidencia cabe en un presupuesto corto y prefiere `E:\Codex-QA` cuando la raíz de aceptación está protegida. | ME-REG-STORAGE-01 |
| Un correo interno no se trata como buzón inexistente por el dominio, el rol o la ausencia de verificación. La salida del OTP exige una clasificación administrativa explícita. | ME-REG-PERSONA-01 |
| Autorizar una ceremonia no copia la lista en la cuenta ni convierte una asignación individual en acceso a toda la ceremonia. El alta operativa no es cuenta de portal ni fusión por nombre. | ME-REG-INTEGRIDAD-01 |
| Sumar el total de una venta después de unirla con sus líneas o sus recibos multiplica el dinero. El total vive en la venta y los abonos se agregan por venta. | ME-REG-FINANCE-01 |
| Una venta y el abono inicial comparten la confirmación de la persona y conservan UUID independientes. Guarde ambos antes de enviar y recupere el resultado de la venta antes de procesar el abono. | ME-REG-INTEGRIDAD-01 y ME-REG-OFFLINE-01 |
| La pantalla de acceso puede abrirse mientras el cierre sigue limpiando la copia anterior. La nueva sesión debe esperar ese cierre para preservar el aislamiento y aceptar el primer intento de ingreso. | ME-REG-PERSONA-01 y ME-REG-OFFLINE-01 |

La evidencia histórica de Login, Institución, Graduando y Administrador permanece en sus checkpoints. No se vuelve a ejecutar por este registro.
