<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class IdentidadSinExposicionTest extends TestCase
{
    public function test_los_roles_no_son_asignables_desde_atributos_del_usuario(): void
    {
        $claveFicticia = 'Clave-ficticia-solo-QA';
        $usuario = new User(['name' => 'Persona de prueba', 'password' => $claveFicticia, 'roles' => ['administrador']]);

        $this->assertFalse($usuario->isFillable('roles'));
        $this->assertFalse($usuario->isFillable('activa'));
        $this->assertFalse($usuario->isFillable('version_sesion'));
        $this->assertFalse($usuario->isFillable('identificador_sin_buzon'));
        $this->assertArrayNotHasKey('roles', $usuario->getAttributes());
        $this->assertTrue(Hash::check($claveFicticia, $usuario->password));
        $this->assertArrayNotHasKey('password', $usuario->toArray());
    }

    public function test_cors_institucional_respeta_el_origen_y_exige_sesion(): void
    {
        $origen = 'http://127.0.0.1:5173';
        $origenAjeno = 'https://otro.example.invalid';
        config(['cors.allowed_origins' => [$origen]]);

        foreach ([
            '/api/mi-institucion/1/graduaciones',
            '/api/mi-institucion/1/graduaciones/2',
            '/api/mi-institucion/1/solicitudes',
            '/api/administracion/peticiones',
            '/api/administracion/revisiones-listado',
            '/api/mi-institucion/1/graduandos/informe',
            '/api/administracion/instituciones',
            '/api/administracion/instituciones/1',
        ] as $ruta) {
            $this->getJson($ruta, ['Origin' => $origen])
                ->assertUnauthorized()
                ->assertHeader('Access-Control-Allow-Origin', $origen);
            $respuestaAjena = $this->getJson($ruta, ['Origin' => $origenAjeno])->assertUnauthorized();
            $this->assertNotSame($origenAjeno, $respuestaAjena->headers->get('Access-Control-Allow-Origin'));
        }
    }

    public function test_solo_se_exponen_las_rutas_aprobadas_de_la_api_y_autenticacion(): void
    {
        $rutasApi = collect(app('router')->getRoutes()->getRoutes())
            ->reject(fn ($ruta) => str_starts_with($ruta->uri(), 'storage/'))
            ->map(fn ($ruta) => [$ruta->uri(), $ruta->methods()])
            ->values()
            ->all();

        $this->assertEqualsCanonicalizing([
            ['api/administracion/resumen', ['GET', 'HEAD']],
            // Taller (ME-TAL-F1 a F3): consulta, producción, inventario y su administración.
            ['api/administracion/taller/bodega', ['GET', 'HEAD']],
            ['api/administracion/taller/bodega/conteos', ['POST']],
            ['api/administracion/taller/ceremonias', ['GET', 'HEAD']],
            ['api/administracion/taller/componentes', ['GET', 'HEAD']],
            ['api/administracion/taller/componentes', ['POST']],
            ['api/administracion/taller/concesiones', ['GET', 'HEAD']],
            ['api/administracion/taller/concesiones', ['POST']],
            ['api/administracion/taller/concesiones/{concesion}/revocacion', ['POST']],
            ['api/administracion/taller/cuentas', ['GET', 'HEAD']],
            ['api/administracion/taller/eventos/{evento}/trabajo', ['GET', 'HEAD']],
            ['api/administracion/taller/inventario/existencias', ['GET', 'HEAD']],
            ['api/administracion/taller/inventario/movimientos', ['GET', 'HEAD']],
            ['api/administracion/taller/pedidos', ['GET', 'HEAD']],
            ['api/administracion/taller/pedidos/{ceremonia}', ['GET', 'HEAD']],
            ['api/administracion/taller/pedidos/{ceremonia}', ['POST']],
            ['api/administracion/taller/personas', ['GET', 'HEAD']],
            ['api/administracion/taller/personas/ceremonias', ['GET', 'HEAD']],
            ['api/administracion/taller/personas/{cuenta}/alcance', ['POST']],
            ['api/administracion/taller/prendas', ['POST']],
            ['api/administracion/taller/produccion', ['GET', 'HEAD']],
            ['api/administracion/taller/produccion/{renglon}', ['GET', 'HEAD']],
            ['api/administracion/taller/tablero', ['GET', 'HEAD']],
            ['api/administracion/taller/ubicaciones', ['GET', 'HEAD']],
            ['api/administracion/taller/ubicaciones', ['POST']],
            ['api/administracion/taller/ubicaciones/concesiones', ['POST']],
            ['api/administracion/taller/ubicaciones/concesiones/{concesion}/revocacion', ['POST']],
            ['api/administracion/taller/ubicaciones/{ubicacion}', ['POST']],
            ['api/taller/apartados/{apartado}/liberacion', ['POST']],
            ['api/taller/apartados/{apartado}/salidas', ['POST']],
            ['api/taller/articulos', ['GET', 'HEAD']],
            ['api/taller/articulos', ['POST']],
            ['api/taller/articulos/{articulo}/estado', ['POST']],
            ['api/taller/bodega', ['GET', 'HEAD']],
            ['api/taller/bodega/arreglos', ['POST']],
            ['api/taller/bodega/bajas', ['POST']],
            ['api/taller/bodega/conteos', ['POST']],
            ['api/taller/capacidades', ['GET', 'HEAD']],
            ['api/taller/ceremonias', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/inscritos', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/inscritos/{registro}', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/inscritos/{registro}/preparacion', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/inventario', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/necesidades', ['GET', 'HEAD']],
            ['api/taller/ceremonias/{ceremonia}/necesidades', ['POST']],
            ['api/taller/ceremonias/{ceremonia}/responsables', ['GET', 'HEAD']],
            ['api/taller/custodias/{custodia}/devoluciones', ['POST']],
            ['api/taller/inventario/consumos', ['POST']],
            ['api/taller/inventario/conteos', ['POST']],
            ['api/taller/inventario/custodias', ['GET', 'HEAD']],
            ['api/taller/inventario/danos', ['POST']],
            ['api/taller/inventario/diferencias', ['POST']],
            ['api/taller/inventario/entradas', ['POST']],
            ['api/taller/inventario/existencias', ['GET', 'HEAD']],
            ['api/taller/inventario/incidencias', ['GET', 'HEAD']],
            ['api/taller/inventario/inspecciones', ['POST']],
            ['api/taller/inventario/movimientos', ['GET', 'HEAD']],
            ['api/taller/inventario/movimientos/{movimiento}', ['GET', 'HEAD']],
            ['api/taller/inventario/ubicaciones', ['GET', 'HEAD']],
            ['api/taller/operaciones/{intencion}', ['GET', 'HEAD']],
            ['api/taller/panel', ['GET', 'HEAD']],
            ['api/taller/pedidos/renglones/{renglon}/correccion', ['POST']],
            ['api/taller/pedidos/renglones/{renglon}/terminadas', ['POST']],
            ['api/taller/pedidos/{ceremonia}', ['GET', 'HEAD']],
            ['api/taller/pedidos/{ceremonia}/entrega', ['POST']],
            ['api/taller/pedidos/{ceremonia}/faltantes', ['POST']],
            ['api/taller/pedidos/{ceremonia}/recepcion', ['POST']],
            ['api/taller/pedidos/{ceremonia}/visto', ['POST']],
            ['api/taller/produccion', ['GET', 'HEAD']],
            ['api/taller/produccion/{renglon}', ['GET', 'HEAD']],
            ['api/taller/produccion/{renglon}/historial', ['GET', 'HEAD']],
            ['api/taller/renglones/{renglon}', ['POST']],
            ['api/taller/renglones/{renglon}/apartados', ['POST']],
            ['api/taller/renglones/{renglon}/asignaciones', ['POST']],
            ['api/taller/renglones/{renglon}/asignaciones/{registro}', ['POST']],
            ['api/taller/renglones/{renglon}/avances', ['POST']],
            ['api/taller/renglones/{renglon}/avisos', ['POST']],
            ['api/taller/renglones/{renglon}/avisos/{aviso}/cierre', ['POST']],
            ['api/taller/renglones/{renglon}/capacidad', ['POST']],
            ['api/taller/renglones/{renglon}/entregas', ['POST']],
            ['api/taller/renglones/{renglon}/ingresos', ['POST']],
            ['api/taller/renglones/{renglon}/reconocimiento', ['POST']],
            ['api/taller/tablero', ['GET', 'HEAD']],
            ['api/administracion/reportes/{reporte}', ['GET', 'HEAD']],
            ['api/comercial/resumen', ['GET', 'HEAD']],
            ['api/comercial/conciliacion', ['GET', 'HEAD']],
            // Finanzas V1. Solo lectura, con sesión y cuenta activa sin contraseña temporal:
            // * ambitos: nombres de instituciones, eventos y ceremonias con movimiento, para filtrar. Solo administrador y finanzas.
            ['api/comercial/conciliacion/ambitos', ['GET', 'HEAD']],
            // * gastos/propios: pagos que registró la misma cuenta de finanzas. Nunca los de otra persona.
            ['api/comercial/gastos/propios', ['GET', 'HEAD']],
            // * panel-finanzas: totales de Inicio de Finanzas. Solo finanzas.
            ['api/comercial/panel-finanzas', ['GET', 'HEAD']],
            ['api/comercial/asignaciones', ['GET', 'HEAD']],
            ['api/comercial/asignaciones', ['POST']],
            ['api/comercial/asignaciones/ceremonias', ['GET', 'HEAD']],
            ['api/comercial/asignaciones/ceremonias', ['POST']],
            ['api/comercial/asignaciones/revisiones', ['GET', 'HEAD']],
            ['api/comercial/asignaciones/revisiones/{revision}', ['POST']],
            ['api/comercial/inscripciones/alta-operativa', ['POST']],
            ['api/comercial/inscripciones/alta-operativa/{operacion}', ['GET', 'HEAD']],
            ['api/comercial/gastos/pendientes', ['GET', 'HEAD']],
            ['api/comercial/gastos/{gasto}/pago', ['POST']],
            ['api/comercial/inscripciones', ['GET', 'HEAD']],
            ['api/comercial/inscripciones/{registro}', ['GET', 'HEAD']],
            ['api/comercial/ceremonias', ['GET', 'HEAD']],
            ['api/comercial/ceremonias/{ceremonia}', ['GET', 'HEAD']],
            ['api/comercial/copia-vendedor', ['GET', 'HEAD']],
            ['api/comercial/panel-vendedor', ['GET', 'HEAD']],
            ['api/comercial/ventas', ['GET', 'HEAD']],
            ['api/comercial/recibos', ['GET', 'HEAD']],
            ['api/comercial/ventas/informe', ['GET', 'HEAD']],
            ['api/comercial/ventas', ['POST']],
            ['api/comercial/ventas/{venta}', ['GET', 'HEAD']],
            ['api/comercial/origenes', ['GET', 'HEAD']],
            ['api/comercial/ventas/{venta}/segunda-copia', ['POST']],
            ['api/comercial/ventas/{venta}/abonos', ['POST']],
            ['api/comercial/ventas/{venta}/abonos/{abono}/confirmacion', ['POST']],
            ['api/comercial/ventas/{venta}/abonos/{abono}/novedad', ['POST']],
            ['api/comercial/ventas/{venta}/abonos/{abono}/correccion', ['POST']],
            ['api/comercial/ventas/{venta}/anulacion', ['POST']],
            ['api/comercial/recaudos/confirmacion', ['POST']],
            ['api/comercial/recaudos/por-vendedor', ['GET', 'HEAD']],
            ['api/administracion/comunicaciones', ['GET', 'HEAD']],
            ['api/administracion/comunicaciones/historial', ['GET', 'HEAD']],
            ['api/administracion/gastos/informe', ['GET', 'HEAD']],
            ['api/salud', ['GET', 'HEAD']],
            ['api/mi-sesion', ['GET', 'HEAD']],
            ['api/mi-perfil', ['GET', 'HEAD']],
            ['api/mi-perfil', ['POST']],
            // Actúan solo sobre la cuenta de la sesión:
            // * guia: recuerda que la cuenta ya vio la ayuda de uno de sus roles. Rechaza otra cuenta (409) o un rol ajeno (403).
            ['api/mi-perfil/guia', ['POST']],
            // * identidad: confirma la contraseña actual antes de un cambio sensible. Tiene límite de intentos.
            ['api/mi-perfil/contrasena/codigo', ['POST']],
            ['api/mi-perfil/contrasena', ['POST']],
            ['api/mi-perfil/contrasena-inicial', ['POST']],
            ['api/mi-perfil/identificador', ['POST']],
            ['api/mi-perfil/correo/codigo', ['POST']],
            ['api/mi-perfil/correo/codigo-actual', ['POST']],
            ['api/mi-perfil/correo/confirmacion', ['POST']],
            ['api/mi-institucion', ['GET', 'HEAD']],
            // Solicitudes de la institución y su bandeja en Administración.
            ['api/mi-institucion/{institucion}/solicitudes', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/solicitudes', ['POST']],
            ['api/mi-institucion/{institucion}/solicitudes/{peticion}', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/solicitudes/{peticion}', ['POST']],
            ['api/mi-institucion/{institucion}/solicitudes/{peticion}/envio', ['POST']],
            ['api/mi-institucion/{institucion}/solicitudes/{peticion}/respuesta', ['POST']],
            ['api/mi-institucion/{institucion}/solicitudes/{peticion}/retiro', ['POST']],
            ['api/mi-institucion/{institucion}/sedes', ['POST']],
            ['api/mi-institucion/{institucion}/sedes/{sede}', ['POST']],
            ['api/administracion/peticiones', ['GET', 'HEAD']],
            ['api/administracion/peticiones/{peticion}', ['GET', 'HEAD']],
            ['api/administracion/peticiones/{peticion}/aprobacion', ['POST']],
            ['api/administracion/peticiones/{peticion}/pregunta', ['POST']],
            ['api/administracion/peticiones/{peticion}/rechazo', ['POST']],
            ['api/mi-institucion/{institucion}/inicio', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/graduaciones', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/graduaciones/{evento}', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/graduandos', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/datos', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/graduandos/informe', ['GET', 'HEAD']],
            ['api/mi-institucion/{institucion}/ceremonias/{ceremonia}/listado/revision', ['POST']],
            ['api/mi-institucion/{institucion}/ceremonias/{ceremonia}/listado', ['POST']],
            ['api/mi-institucion/{institucion}/graduandos/{registro}', ['POST']],
            ['api/mi-institucion/{institucion}/graduandos/{registro}/ceremonia', ['POST']],
            ['api/mi-institucion/{institucion}/graduandos/{registro}/retiro', ['POST']],
            ['api/mi-institucion/{institucion}/graduaciones/{evento}/confirmacion', ['POST']],
            ['api/administracion/revisiones-listado', ['GET', 'HEAD']],
            ['api/administracion/revisiones-listado/{revision}', ['POST']],
            ['api/registro-graduando/codigo', ['POST']],
            ['api/registro-graduando/confirmacion', ['POST']],
            ['api/registro-graduando/cuenta', ['POST']],
            ['api/registro-institucion/codigo', ['POST']],
            ['api/registro-institucion/confirmacion', ['POST']],
            ['api/registro-institucion/solicitud', ['POST']],
            ['api/registro-institucion/representacion', ['POST']],
            ['api/registro-institucion/activacion', ['POST']],
            // * estado: responde solo con la clave del correo. invitacion: solo con el enlace de un acceso pendiente.
            ['api/registro-institucion/estado', ['POST']],
            ['api/registro-institucion/invitacion', ['POST']],
            ['api/administracion/solicitudes-institucionales', ['GET', 'HEAD']],
            ['api/administracion/solicitudes-institucionales/decisiones', ['GET', 'HEAD']],
            ['api/administracion/solicitudes-institucionales/{solicitud}', ['GET', 'HEAD']],
            ['api/administracion/solicitudes-institucionales/{solicitud}/aprobacion', ['POST']],
            ['api/administracion/solicitudes-institucionales/{solicitud}/rechazo', ['POST']],
            ['api/administracion/solicitudes-institucionales/{solicitud}/notificacion', ['POST']],
            ['api/administracion/solicitudes-institucionales/{solicitud}/renovacion-activacion', ['POST']],
            // Unión de cuentas. Solo administrador: compara la cuenta con el listado, une varias o descarta un parecido.
            ['api/administracion/vinculos-graduandos/por-unir', ['GET', 'HEAD']],
            ['api/administracion/vinculos-graduandos/coincidencias', ['POST']],
            ['api/administracion/vinculos-graduandos/descartes', ['POST']],
            // Portal del graduando. Solo su propia cuenta y lo que tiene unido.
            ['api/mi-graduacion', ['GET', 'HEAD']],
            ['api/mi-graduacion/autorizacion', ['POST']],
            ['api/mi-graduacion/busqueda', ['POST']],
            ['api/mi-graduacion/ceremonias/{registro}/entendido', ['POST']],
            ['api/mi-graduacion/celular', ['POST']],
            ['api/mi-graduacion/compras', ['GET', 'HEAD']],
            ['api/mi-graduacion/paquetes', ['GET', 'HEAD']],
            ['api/mi-graduacion/medios-de-pago', ['GET', 'HEAD']],
            ['api/mi-graduacion/medios-de-pago/qr', ['GET', 'HEAD']],
            ['api/mi-graduacion/reportes/{reporte}/comprobante', ['GET', 'HEAD']],
            ['api/mi-graduacion/pedidos', ['POST']],
            ['api/mi-graduacion/pedidos/{pedido}/cierre', ['POST']],
            ['api/mi-graduacion/reportes', ['POST']],
            ['api/mi-graduacion/reportes/{reporte}/correccion', ['POST']],
            ['api/mi-graduacion/reportes/{reporte}/entendido', ['POST']],
            // Fotos, envíos y mensajes. El graduando solo los suyos; lo demás, solo Administración.
            ['api/mi-graduacion/fotos', ['GET', 'HEAD']],
            ['api/mi-graduacion/fotos/{foto}/{version}', ['GET', 'HEAD']],
            ['api/mi-graduacion/fotos/{foto}/descarga', ['GET', 'HEAD']],
            ['api/mi-graduacion/fotos/vistas', ['POST']],
            ['api/mi-graduacion/compras/{venta}/descarga', ['POST']],
            ['api/mi-graduacion/compras/{venta}/envio', ['POST']],
            ['api/mi-graduacion/mensajes', ['GET', 'HEAD']],
            ['api/mi-graduacion/mensajes', ['POST']],
            ['api/mi-graduacion/mensajes/{mensaje}/respuesta', ['POST']],
            ['api/mi-graduacion/mensajes/{mensaje}/visto', ['POST']],
            ['api/administracion/fotos', ['GET', 'HEAD']],
            ['api/administracion/fotos/pagaron', ['GET', 'HEAD']],
            ['api/administracion/fotos/avisos', ['GET', 'HEAD']],
            ['api/administracion/fotos/ceremonias/{ceremonia}', ['GET', 'HEAD']],
            ['api/administracion/fotos/personas/{registro}', ['GET', 'HEAD']],
            ['api/administracion/fotos/ceremonias/{ceremonia}/carpetas', ['POST']],
            ['api/administracion/fotos/{asignacion}/{version}', ['GET', 'HEAD']],
            ['api/administracion/fotos/subidas', ['POST']],
            ['api/administracion/fotos/subidas/{subida}/registro', ['POST']],
            ['api/administracion/fotos/{asignacion}/personas', ['POST']],
            ['api/administracion/fotos/personas/{registro}/publicacion', ['POST']],
            ['api/administracion/fotos/personas/{registro}/retiro', ['POST']],
            ['api/administracion/fotos/personas/{registro}/descarte', ['POST']],
            ['api/administracion/fotos/avisos/{aviso}/reenvio', ['POST']],
            ['api/administracion/envios-de-fotos', ['GET', 'HEAD']],
            ['api/administracion/envios-de-fotos/{envio}', ['POST']],
            ['api/administracion/mensajes', ['GET', 'HEAD']],
            ['api/administracion/mensajes/{mensaje}', ['GET', 'HEAD']],
            ['api/administracion/mensajes/{mensaje}', ['POST']],
            // El almacén de este equipo: la firma del enlace es el permiso y vence en cinco minutos.
            ['api/almacen/subida', ['PUT']],
            ['api/almacen/archivo', ['GET', 'HEAD']],
            ['api/administracion/medios-de-pago', ['GET', 'HEAD']],
            ['api/administracion/medios-de-pago/{medio}/qr', ['GET', 'HEAD']],
            ['api/administracion/medios-de-pago', ['POST']],
            ['api/comercial/pagos-reportados', ['GET', 'HEAD']],
            ['api/comercial/pagos-reportados/{reporte}', ['GET', 'HEAD']],
            ['api/comercial/pagos-reportados/{reporte}/comprobante', ['GET', 'HEAD']],
            ['api/comercial/pagos-reportados/{reporte}/respuesta', ['POST']],
            ['api/registros', ['GET', 'HEAD']],
            ['api/registros/{registro}', ['GET', 'HEAD']],
            ['api/ceremonias/{ceremonia}/registros', ['POST']],
            ['api/administracion/cuentas', ['GET', 'HEAD']],
            ['api/administracion/cuentas', ['POST']],
            ['api/administracion/actividad', ['GET', 'HEAD']],
            ['api/administracion/cuentas/auditoria', ['GET', 'HEAD']],
            ['api/administracion/cuentas/{cuenta}', ['POST']],
            ['api/administracion/cuentas/{cuenta}/correo', ['POST']],
            ['api/administracion/vinculos-graduandos/graduandos', ['GET', 'HEAD']],
            ['api/administracion/vinculos-graduandos/cuentas', ['GET', 'HEAD']],
            ['api/administracion/vinculos-graduandos', ['POST']],
            ['api/administracion/vinculos-graduandos/{vinculo}/anulacion', ['POST']],
            ['api/administracion/vinculos-graduandos/{vinculo}/correccion', ['POST']],
            ['api/instituciones', ['GET', 'HEAD']],
            ['api/administracion/instituciones', ['GET', 'HEAD']],
            ['api/administracion/instituciones/{institucion}', ['GET', 'HEAD']],
            // Administración crea, corrige e invita, y maneja el acceso de cada representante.
            ['api/administracion/instituciones', ['POST']],
            ['api/administracion/instituciones/{institucion}', ['POST']],
            ['api/administracion/instituciones/{institucion}/sedes', ['POST']],
            ['api/administracion/instituciones/{institucion}/sedes/{sede}', ['POST']],
            ['api/administracion/instituciones/{institucion}/invitaciones', ['POST']],
            ['api/administracion/instituciones/representantes/{vinculo}/suspension', ['POST']],
            ['api/administracion/instituciones/representantes/{vinculo}/reactivacion', ['POST']],
            ['api/administracion/instituciones/representantes/{vinculo}/alcance', ['POST']],
            ['api/eventos', ['GET', 'HEAD']],
            ['api/eventos', ['POST']],
            ['api/eventos/{evento}', ['GET', 'HEAD']],
            ['api/eventos/{evento}', ['POST']],
            ['api/eventos/{evento}/cancelacion', ['POST']],
            ['api/eventos/{evento}/ceremonias', ['GET', 'HEAD']],
            ['api/eventos/{evento}/ceremonias/{ceremonia}', ['GET', 'HEAD']],
            ['api/administracion/gastos', ['GET', 'HEAD']],
            ['api/administracion/gastos', ['POST']],
            ['api/administracion/gastos/total', ['GET', 'HEAD']],
            ['api/administracion/gastos/opciones', ['GET', 'HEAD']],
            ['api/administracion/gastos/{gasto}', ['GET', 'HEAD']],
            ['api/administracion/gastos/{gasto}', ['POST']],
            ['api/administracion/gastos/{gasto}/anulacion', ['POST']],
            ['api/administracion/paquetes', ['GET', 'HEAD']],
            ['api/administracion/paquetes', ['POST']],
            ['api/administracion/paquetes/{paquete}', ['GET', 'HEAD']],
            ['api/administracion/paquetes/{paquete}', ['POST']],
            ['api/administracion/paquetes/{paquete}/estado', ['POST']],
            ['api/administracion/paquetes/{paquete}/retiro', ['POST']],
            ['api/administracion/paquetes/papelera', ['GET', 'HEAD']],
            ['api/administracion/paquetes/{paquete}/restauracion', ['POST']],
            ['api/graduandos/programacion', ['GET', 'HEAD']],
            ['api/graduandos/filtros', ['GET', 'HEAD']],
            ['api/graduandos/informe', ['GET', 'HEAD']],
            ['api/graduandos', ['GET', 'HEAD']],
            ['api/graduandos', ['POST']],
            ['api/graduandos/{graduando}', ['GET', 'HEAD']],
            ['api/graduandos/{graduando}', ['POST']],
            ['sanctum/csrf-cookie', ['GET', 'HEAD']],
            ['login', ['POST']],
            ['logout', ['POST']],
            ['forgot-password', ['POST']],
            ['reset-password', ['POST']],
        ], $rutasApi);

        foreach (['conciliacion/ambitos', 'gastos/propios', 'panel-finanzas', 'recibos', 'origenes'] as $consulta) {
            $this->getJson('/api/comercial/'.$consulta)->assertUnauthorized();
        }
        foreach (['guia', 'contrasena/codigo'] as $accion) {
            $this->postJson('/api/mi-perfil/'.$accion)->assertUnauthorized();
        }
        $this->getJson('/api/comercial/inscripciones/alta-operativa/989e465e-ba70-4791-a6ea-4f3e5f307713')->assertUnauthorized();
        $this->postJson('/register')->assertNotFound();
    }
}
