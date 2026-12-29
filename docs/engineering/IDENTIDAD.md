# Contrato de identidad y roles

## Implementado

- `App\Models\User` usa `users` como identidad central. El esquema actual exige nombre, correo único y contraseña. Laravel aplica el hash de la contraseña y excluye la contraseña y el token de recuerdo de la serialización.
- `App\Models\Rol` usa `roles`, con un identificador interno y un código único. Los códigos son `administrador`, `colaborador`, `vendedor`, `finanzas`, `inventario`, `graduando` e `institucion`. Graduando incluye el portal Cliente/Graduando.
- `User::roles()` y `Rol::usuarios()` son relaciones Eloquent de muchos a muchos. `rol_user` registra las fechas de la asignación y usa una clave primaria compuesta por `user_id` y `rol_id` para impedir duplicados. Borrar una cuenta elimina sus vínculos. Borrar un rol asignado se rechaza.
- `RolSeeder` agrega los códigos ausentes y conserva los identificadores y las fechas de los ya existentes. La asignación de roles se reserva al servidor. El modelo excluye los roles de la asignación masiva y la API carece de rutas que puedan concederlos.

### Nombre visible planificado para Taller

Taller es el nombre visible del rol con código `inventario`. Producción e Inventario siguen siendo destinos futuros dentro de Taller y no aparecen mientras no estén habilitados. Desde ME-TAL-F1 el servidor incluye `inventario` en los roles habilitados cuando `taller.habilitado` está activo. El cliente vigente anuncia `X-ME-Contrato: taller` para recibir ese código en la sesión. Un cliente anterior no lo recibe. El anuncio no concede el rol: la cuenta, la concesión y Laravel deciden el acceso. El rótulo no modifica `roles` ni `rol_user`.

## Sesiones internas desde ME-AUTH1A

- Administrador y Colaborador usan la identidad existente para ingresar por contraseña. La sesión autoriza los códigos vigentes de `rol_user` para el hito. Consulte el [contrato de autenticación](AUTENTICACION.md).

## Identidad operativa en ME-VEN-08A

- El alta interna en la interfaz y la edición autorizada capturan `nombres` y `apellidos` en las columnas existentes de `users`. Cada campo admite hasta 127 caracteres. La escritura deriva `name` en la misma operación para conservar búsquedas, informes y consumidores. La lectura de una cuenta previa conserva su valor completo hasta que la persona o Administración lo edite explícitamente. Los campos antiguos `nombre` se aceptan para clientes heredados mientras la cuenta carezca de partes registradas. La creación heredada conserva su contrato. Una edición posterior al registro de las partes debe enviar ambas para evitar divergencia.
- El ID de cuenta sigue siendo la referencia de asignaciones, autoría, confirmaciones y auditoría. Los eventos de edición registran actor, cuenta, tipo de cambio y fecha. El nombre de sesión y el rol se presentan por separado. Los portales conservan sus propios contratos de identidad y verificación. La cuenta con roles externos no se edita como persona interna.
- La columna nullable `users.identificador_sin_buzon` distingue el identificador interno sin buzón. `null` conserva las cuentas existentes y cualquier alta que no traiga la marca. Solo un administrador, al crear la cuenta o mediante `clasificar-identificador`, puede establecerla o retirarla. La cuenta no puede cambiar su propia clasificación. La principal queda protegida. Con la marca activa, el identificador no queda verificado, no recibe OTP ni enlace de recuperación, y el titular lo actualiza en `POST /api/mi-perfil/identificador` con la contraseña actual o una prueba de identidad de diez minutos. La operación conserva el ID, normaliza y exige unicidad, invalida desafíos y tokens anteriores, renueva la sesión actual y revoca las demás. Retirar la marca no verifica el correo. La edad y la fecha de nacimiento del personal siguen pendientes de finalidad. Consulte las [decisiones de Ernesto](../product/ME-PREGUNTAS-ERNESTO.md).

## Alta pública de Graduandos desde ME-REG1A

La preparación operativa de Vendedor conserva el contexto de la ceremonia. La identidad e inscripción provisionales se crean al validar el alta en Laravel. El acceso a un portal requiere el contrato de cuenta correspondiente.

- El [registro público](../historial/ME-REG1A.md) verifica la posesión del correo y concede exclusivamente el rol `graduando`. Conserva nombres, apellidos, teléfono y documento en la cuenta. El documento es obligatorio, y guarda la autorización de uso de datos y fotos con fecha, versión del texto y quién la da: la persona, si ya cumplió 18 años, o su acudiente. Una cuenta anterior la acepta al entrar.
- Si el correo ya tiene cuenta, la pantalla responde igual y a ese correo le llega «Ya tienes cuenta».
- `VincularGraduando` une sola la cuenta cuando el correo verificado, el tipo y el número de documento coinciden con un único graduando. La unión queda como automática, sin atribuirla a una persona. Todo lo demás lo confirma un administrador activo. Un par separado o descartado no se une solo otra vez. Los criterios provisionales y las preguntas abiertas están en el [contrato de dominio](../product/ME-DOMINIO-V1.md#16-vinculación-provisional-de-la-cuenta-de-graduando).

## Pendiente para etapas posteriores

- Definir el alta productiva y la verificación de correo del personal interno.
- Un representante opera con correo verificado y un vínculo activo: Principal en toda la institución o Apoyo en sus sedes. Administración aprueba, suspende y reactiva. Quién puede representar sigue abierto en la pregunta 54. Véanse [ME-INSTITUCION](../product/ME-INSTITUCION.md) y [Permisos](../product/ME-PERMISOS.md#institución).
- La anulación de un vínculo activo exige un administrador, un motivo y confirmación. Conserva la evidencia y no mueve inscripciones. La cardinalidad, la evidencia adicional y el traslado entre ceremonias siguen abiertos. El perfil de graduando y la relación con el comprador siguen separados.
- Acordar la matriz de permisos, el actor que puede asignar o revocar roles y las relaciones que determinan acceso por institución y ceremonia. Las Policies deben validar la operación y el registro con esos vínculos, aunque la cuenta ya tenga un rol.

La migración comercial `000016` contiene asignaciones, ventas, abonos y operaciones. La [rotación aprobada](../product/ME-BUSINESS-RULES.md#rotación-de-vendedores-aprobada) conserva la identidad y la consulta administrativa. La matriz completa, la cardinalidad de ventas por inscripción y los permisos de los vendedores tras la reasignación siguen abiertos. Consulte [permisos](../product/ME-PERMISOS.md) y el [alcance V1](../product/ME-SCOPE-V1.md).
