---
paths:
  - "apps/api/**"
---

# Reglas de la API

Reglas de negocio: [ME-BUSINESS-RULES](../../docs/product/ME-BUSINESS-RULES.md) y [ME-PERMISOS](../../docs/product/ME-PERMISOS.md). Sesión, contraseñas y correo: [AUTENTICACION](../../docs/engineering/AUTENTICACION.md). Reglas comunes: [STANDARDS](../../docs/engineering/STANDARDS.md).

## Código y datos

- PSR-12 y convenciones de Laravel: Eloquent con relaciones explícitas y sin N+1, Form Requests para validar, Policies o Gates para autorizar. Tablas y columnas propias en `snake_case`.
- Toda migración es versionada y necesita autorización. Use claves foráneas, restricciones únicas e índices justificados.
- **ME-REG-INTEGRIDAD-01.** Cada dato derivado sale de su relación autoritativa. El total de un listado corresponde a toda la consulta autorizada, no a la página. Lo que la pantalla ofrece y lo que la escritura admite se calculan con la misma función. Un campo ausente en una corrección se conserva.
- **ME-REG-RELATION-01.** No duplique instituciones, eventos, ceremonias, ventas ni pagos. Solo se congela lo que debe sobrevivir a un cambio de catálogo: folio, precio y paquete de la venta.
- Toda operación que baja una cantidad o cancela algo se contrasta, en la misma transacción, con los compromisos de los demás módulos.
- Una restricción única no prueba una carrera: bloquee la fila y pruebe con procesos independientes.

## Contratos y permisos

- **ME-REG-CONTRACT-01.** Conserve los contratos publicados. `operation_id` es un UUID estable por actor y contenido. El reintento idéntico devuelve el resultado original si el ámbito sigue autorizado; otro contenido con el mismo UUID es un conflicto. El cliente no envía actor, rol ni precio.
- **ME-REG-CROSSROLE-01.** Laravel vuelve a autorizar acción, recurso y ámbito en cada lectura, escritura y reintento. El encabezado `X-ME-Contrato` no concede el rol. Lo ajeno y lo inexistente reciben el mismo mensaje. Incluye la propuesta ME-REG-CROSSROLE-02.
- Las escrituras exigen el token CSRF de la sesión. Los errores no exponen detalles internos.
- Cada grupo `throttle` nuevo lleva prefijo propio. Sin prefijo comparte el contador de la cuenta.
- Una ruta nueva se agrega a la lista de `IdentidadSinExposicionTest` y a `config/cors.php`.

## Dinero

- **ME-REG-FINANCE-01.** Aplique las [reglas de dinero](../../docs/product/ME-BUSINESS-RULES.md#dinero). Importes exactos, históricos intactos y ajustes como movimientos nuevos. Registrar no es confirmar. El total vive en la venta: no lo sume después de unirla con líneas o recibos.
- **ME-REG-FINANCE-02.** Registrado, confirmado, por verificar, saldo y máximo son conceptos distintos aunque coincidan. Un abono no se reparte entre paquetes. Venta de control: 500.000 / 200.000 / 120.000 / 80.000 / 380.000 / 300.000.

## Credenciales y auditoría

- La contraseña temporal se genera con criptografía, viaja una vez con `no-store` y exige cambio al primer ingreso. Solo se guarda el hash. Nunca aparece en auditoría, logs, caché ni reportes.
- Audite las operaciones importantes con actor, fecha, acción y referencia mínima.
- Las referencias de paquetes son únicas en Laravel y en la base, incluidas las inactivas y retiradas.
