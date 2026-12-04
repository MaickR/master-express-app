# Permisos

La interfaz no concede permisos. Laravel autoriza la acción, el recurso y el ámbito. Una cuenta con varios roles necesita una concesión completa para cada acción. Los filtros y los identificadores enviados por el cliente no amplían el alcance.

El [contrato de dominio](ME-DOMINIO-V1.md) describió el acceso comercial de Vendedor como futuro. En el código vigente ese acceso existe y permanece apagado mientras `comercial.habilitado` sea falso. Esta página sustituye esa frase para la operación actual. La matriz de Ernesto sigue abierta en [ME-PREGUNTAS-ERNESTO](ME-PREGUNTAS-ERNESTO.md).

| Acción | Administrador | Vendedor | Finanzas |
| --- | --- | --- | --- |
| Entrar a su panel y usar Mi perfil | Implementado | Implementado, si el comercio está habilitado para el ingreso de una cuenta solo Vendedor | Implementado en el mismo sentido |
| Crear la cuenta y reemplazar el rol | Implementado. El servidor asigna el rol | Denegado | Denegado |
| Asignar o retirar una inscripción | Implementado, con flag comercial y tabla de auditoría | Denegado | Denegado |
| Consultar inscripciones asignadas y catálogo activo | Catálogo de gestión | Implementado, solo su asignación y eventos no cancelados | No es su flujo de venta |
| Registrar venta y abono | Denegado en el alta de venta | Provisional, dentro del ámbito vigente | Denegado |
| Confirmar recaudo | Denegado en esa ruta | Denegado | Provisional. Otra persona confirma |
| Ver una venta fuera del ámbito vigente | Consulta global | Denegado | Consulta de Finanzas |
| Exportar ventas y conciliar | Implementado | Denegado | Implementado |
| Cambiar instituciones, ceremonias, precios, usuarios o asignaciones | Según su panel | Denegado | Denegado |
| Confirmar dinero desde el dispositivo | Denegado | Denegado | Denegado |

Graduando e Institución no reciben facultades nuevas. Inventario sigue sin destino operativo.
