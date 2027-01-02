<?php

use App\Http\Controllers\ActividadAdministrativaController;
use App\Http\Controllers\AltasOperativasController;
use App\Http\Controllers\AsignacionesComercialesController;
use App\Http\Controllers\ComercialController;
use App\Http\Controllers\ConcesionesTallerController;
use App\Http\Controllers\ConciliacionController;
use App\Http\Controllers\CuentasInternasController;
use App\Http\Controllers\DecisionInstitucionalController;
use App\Http\Controllers\EventosController;
use App\Http\Controllers\Fotos\AlmacenController;
use App\Http\Controllers\Fotos\AyudaController;
use App\Http\Controllers\Fotos\EnviosController;
use App\Http\Controllers\Fotos\FotosController;
use App\Http\Controllers\Fotos\MensajesController;
use App\Http\Controllers\Fotos\MisFotosController;
use App\Http\Controllers\GastosController;
use App\Http\Controllers\GestionVentasController;
use App\Http\Controllers\GraduandosController;
use App\Http\Controllers\Institucion\ListadoController;
use App\Http\Controllers\Institucion\PortalController;
use App\Http\Controllers\Institucion\SolicitudesController;
use App\Http\Controllers\InstitucionesController;
use App\Http\Controllers\InventarioTallerController;
use App\Http\Controllers\MediosDePagoController;
use App\Http\Controllers\MiGraduacionController;
use App\Http\Controllers\MiPerfilController;
use App\Http\Controllers\MiSesionController;
use App\Http\Controllers\PagosGastosController;
use App\Http\Controllers\PagosGraduandoController;
use App\Http\Controllers\PagosReportadosController;
use App\Http\Controllers\PaquetesController;
use App\Http\Controllers\PedidosTallerController;
use App\Http\Controllers\PeticionesController;
use App\Http\Controllers\PreparacionTallerController;
use App\Http\Controllers\ProduccionTallerController;
use App\Http\Controllers\RegistrosController;
use App\Http\Controllers\ReportesOperativosController;
use App\Http\Controllers\ResumenOperativoController;
use App\Http\Controllers\RevisionesListadoController;
use App\Http\Controllers\TallerController;
use App\Http\Controllers\UnionesGraduandosController;
use App\Http\Controllers\VinculosGraduandosController;
use App\Http\Middleware\VerificarCuentaDeConsulta;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:web', VerificarCuentaDeConsulta::class])->prefix('comercial')->controller(ComercialController::class)->group(function (): void {
    Route::middleware('throttle:180,1,comercial-lectura:')->group(function (): void {
        Route::get('/conciliacion/ambitos', [ConciliacionController::class, 'ambitos']);
        Route::get('/conciliacion', ConciliacionController::class);
        Route::get('/asignaciones', [AsignacionesComercialesController::class, 'index']);
        Route::get('/asignaciones/ceremonias', [AsignacionesComercialesController::class, 'ceremonias']);
        Route::get('/asignaciones/revisiones', [AsignacionesComercialesController::class, 'revisiones']);
        Route::get('/gastos/pendientes', [PagosGastosController::class, 'index']);
        Route::get('/gastos/propios', [PagosGastosController::class, 'propios']);
        Route::get('/resumen', 'resumen');
        Route::get('/origenes', 'origenes');
        Route::get('/panel-finanzas', 'panelFinanzas');
        Route::get('/panel-vendedor', 'panelVendedor');
        Route::get('/ceremonias', 'ceremonias');
        Route::get('/copia-vendedor', 'copiaVendedor');
        Route::get('/ceremonias/{ceremonia}', 'ceremonia')->whereNumber('ceremonia');
        Route::get('/inscripciones', 'inscripciones');
        Route::get('/inscripciones/alta-operativa/{operacion}', [AltasOperativasController::class, 'show'])->whereUuid('operacion');
        Route::get('/inscripciones/{registro}', 'inscripcion')->whereNumber('registro');
        Route::get('/ventas', 'index');
        Route::get('/recibos', 'recibos');
        Route::get('/recaudos/por-vendedor', 'recaudosPorVendedor');
        Route::get('/ventas/informe', 'informe');
        Route::get('/ventas/{venta}', 'show')->whereUuid('venta');
    });
    Route::middleware('throttle:60,1,comercial-registro:')->group(function (): void {
        Route::post('/asignaciones', [AsignacionesComercialesController::class, 'actualizar']);
        Route::post('/asignaciones/ceremonias', [AsignacionesComercialesController::class, 'actualizarCeremonia']);
        Route::post('/asignaciones/revisiones/{revision}', [AsignacionesComercialesController::class, 'resolverRevision'])->whereNumber('revision');
        Route::post('/gastos/{gasto}/pago', [PagosGastosController::class, 'confirmar'])->whereUuid('gasto');
        Route::post('/inscripciones/alta-operativa', [AltasOperativasController::class, 'store'])->middleware('throttle:30,1,alta-operativa:');
        Route::post('/ventas', 'operar');
        Route::post('/ventas/{venta}/segunda-copia', 'autorizarCopia')->whereUuid('venta');
        Route::post('/ventas/{venta}/abonos', 'operar')->whereUuid('venta');
        Route::post('/ventas/{venta}/anulacion', [GestionVentasController::class, 'anular'])->whereUuid('venta');
        Route::post('/ventas/{venta}/abonos/{abono}/novedad', [GestionVentasController::class, 'novedad'])->whereUuid(['venta', 'abono']);
        Route::post('/ventas/{venta}/abonos/{abono}/correccion', [GestionVentasController::class, 'corregirRecibo'])->whereUuid(['venta', 'abono']);
        Route::post('/recaudos/confirmacion', [GestionVentasController::class, 'confirmarVarios']);
        Route::post('/ventas/{venta}/abonos/{abono}/confirmacion', 'operar')->whereUuid(['venta', 'abono']);
    });
});

Route::get('/salud', fn (): JsonResponse => response()->json([
    'estado' => 'correcto',
    'servicio' => 'masterexpress-api',
]))->name('salud');

Route::get('/mi-sesion', MiSesionController::class)->middleware('auth:web')->name('mi-sesion');

// * Cada grupo tiene su propio contador, y las lecturas no gastan el cupo de las escrituras. Sin prefijo, Laravel suma
// * todo lo de la cuenta en uno solo y la revalidación de pantalla agota el cupo de registro.
Route::middleware(['auth:web', 'throttle:60,1,taller-lectura:'])->prefix('taller')->controller(TallerController::class)->group(function (): void {
    Route::get('/panel', 'panel');
    Route::get('/ceremonias', 'ceremonias');
    Route::get('/ceremonias/{ceremonia}', 'ceremonia')->whereNumber('ceremonia');
    Route::get('/ceremonias/{ceremonia}/inscritos', 'inscritos')->whereNumber('ceremonia');
    Route::get('/ceremonias/{ceremonia}/inscritos/{registro}', 'inscrito')->whereNumber(['ceremonia', 'registro']);
});
Route::middleware(['auth:web', 'throttle:60,1,taller-consulta:'])->prefix('taller')->controller(ProduccionTallerController::class)->group(function (): void {
    Route::get('/articulos', 'articulos');
    Route::get('/capacidades', 'capacidades');
    Route::get('/produccion', 'produccion');
    Route::get('/produccion/{renglon}', 'trabajo')->whereNumber('renglon');
    Route::get('/produccion/{renglon}/historial', 'historial')->whereNumber('renglon');
    Route::get('/operaciones/{intencion}', 'constancia')->whereUuid('intencion');
    Route::get('/ceremonias/{ceremonia}/necesidades', 'necesidades')->whereNumber('ceremonia');
    Route::get('/ceremonias/{ceremonia}/responsables', 'responsables')->whereNumber('ceremonia');
    Route::get('/ceremonias/{ceremonia}/inscritos/{registro}/preparacion', 'preparacion')->whereNumber(['ceremonia', 'registro']);
});
Route::middleware(['auth:web', 'throttle:30,1,taller-registro:'])->prefix('taller')->controller(ProduccionTallerController::class)->group(function (): void {
    Route::post('/articulos', 'crearArticulo');
    Route::post('/articulos/{articulo}/estado', 'estadoArticulo')->whereNumber('articulo');
    Route::post('/ceremonias/{ceremonia}/necesidades', 'crearNecesidad')->whereNumber('ceremonia');
    Route::post('/renglones/{renglon}', 'actualizarNecesidad')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/asignaciones', 'asignar')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/asignaciones/{registro}', 'corregirAsignacion')->whereNumber(['renglon', 'registro']);
    Route::post('/renglones/{renglon}/avances', 'avanzar')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/avisos', 'aviso')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/avisos/{aviso}/cierre', 'cerrarAviso')->whereNumber(['renglon', 'aviso']);
    Route::post('/renglones/{renglon}/capacidad', 'capacidad')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/reconocimiento', 'reconocer')->whereNumber('renglon');
});

// * Inventario tiene su propio contador: una pantalla de ceremonia ya consulta producción y prendas físicas a la vez.
Route::middleware(['auth:web', 'throttle:120,1,taller-inventario:'])->prefix('taller')->controller(InventarioTallerController::class)->group(function (): void {
    Route::get('/inventario/ubicaciones', 'ubicaciones');
    Route::get('/inventario/existencias', 'existencias');
    Route::get('/inventario/movimientos', 'movimientos');
    Route::get('/inventario/movimientos/{movimiento}', 'movimiento')->whereNumber('movimiento');
    Route::get('/inventario/custodias', 'custodias');
    Route::get('/inventario/incidencias', 'incidencias');
    Route::get('/ceremonias/{ceremonia}/inventario', 'ceremonia')->whereNumber('ceremonia');
});
Route::middleware(['auth:web', 'throttle:30,1,taller-registro:'])->prefix('taller')->controller(InventarioTallerController::class)->group(function (): void {
    Route::post('/inventario/conteos', 'contar');
    Route::post('/inventario/entradas', 'entrada');
    Route::post('/inventario/consumos', 'consumo');
    Route::post('/inventario/danos', 'dano');
    Route::post('/inventario/inspecciones', 'inspeccion');
    Route::post('/inventario/diferencias', 'diferencia');
    Route::post('/renglones/{renglon}/ingresos', 'ingreso')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/entregas', 'entrega')->whereNumber('renglon');
    Route::post('/renglones/{renglon}/apartados', 'apartar')->whereNumber('renglon');
    Route::post('/apartados/{apartado}/liberacion', 'liberar')->whereNumber('apartado');
    Route::post('/apartados/{apartado}/salidas', 'salida')->whereNumber('apartado');
    Route::post('/custodias/{custodia}/devoluciones', 'devolucion')->whereNumber('custodia');
});
Route::middleware(['auth:web', 'throttle:60,1,taller-administracion-inventario:'])->prefix('administracion/taller')->controller(InventarioTallerController::class)->group(function (): void {
    Route::get('/ubicaciones', 'listarUbicaciones');
    Route::post('/ubicaciones', 'crearUbicacion');
    Route::post('/ubicaciones/{ubicacion}', 'editarUbicacion')->whereNumber('ubicacion');
    Route::post('/ubicaciones/concesiones', 'concederUbicacion');
    Route::post('/ubicaciones/concesiones/{concesion}/revocacion', 'revocarUbicacion')->whereNumber('concesion');
    Route::get('/inventario/existencias', 'supervisionExistencias');
    Route::get('/inventario/movimientos', 'supervisionMovimientos');
});

Route::middleware(['auth:web', 'throttle:30,1,taller-administracion:'])->prefix('administracion/taller')->controller(ConcesionesTallerController::class)->group(function (): void {
    Route::get('/cuentas', 'cuentas');
    Route::get('/ceremonias', 'ceremonias');
    Route::get('/concesiones', 'index');
    Route::post('/concesiones', 'store');
    Route::post('/concesiones/{concesion}/revocacion', 'revocar')->whereNumber('concesion');
    Route::get('/produccion', [ProduccionTallerController::class, 'supervision']);
    Route::get('/produccion/{renglon}', [ProduccionTallerController::class, 'supervisionDetalle'])->whereNumber('renglon');
    Route::get('/eventos/{evento}/trabajo', [ProduccionTallerController::class, 'trabajoDeEvento'])->whereNumber('evento');
});
// * Pedidos de prendas: contadores propios, y mirar no gasta el cupo de guardar.
Route::middleware(['auth:web', 'throttle:120,1,taller-pedidos-lectura:'])->prefix('administracion/taller')->controller(PedidosTallerController::class)->group(function (): void {
    Route::get('/pedidos', 'listar');
    Route::get('/pedidos/{ceremonia}', 'detalle')->whereNumber('ceremonia');
    Route::get('/tablero', 'produccion');
    Route::get('/bodega', 'bodega');
    Route::get('/componentes', 'componentes');
    Route::get('/personas', 'personas');
    Route::get('/personas/ceremonias', 'ceremoniasParaPersonas');
});
Route::middleware(['auth:web', 'throttle:60,1,taller-pedidos-registro:'])->prefix('administracion/taller')->controller(PedidosTallerController::class)->group(function (): void {
    Route::post('/pedidos/{ceremonia}', 'guardar')->whereNumber('ceremonia');
    Route::post('/bodega/conteos', 'contar');
    Route::post('/prendas', 'agregarPrenda');
    Route::post('/componentes', 'relacionar');
    Route::post('/personas/{cuenta}/alcance', 'alcance')->whereNumber('cuenta');
});
Route::middleware(['auth:web', 'throttle:120,1,taller-preparacion-lectura:'])->prefix('taller')->controller(PreparacionTallerController::class)->group(function (): void {
    Route::get('/tablero', 'tablero');
    Route::get('/pedidos/{ceremonia}', 'pedido')->whereNumber('ceremonia');
    Route::get('/bodega', 'bodega');
});
Route::middleware(['auth:web', 'throttle:60,1,taller-preparacion-registro:'])->prefix('taller')->controller(PreparacionTallerController::class)->group(function (): void {
    Route::post('/pedidos/{ceremonia}/visto', 'visto')->whereNumber('ceremonia');
    Route::post('/pedidos/{ceremonia}/entrega', 'entrega')->whereNumber('ceremonia');
    Route::post('/pedidos/{ceremonia}/recepcion', 'recepcion')->whereNumber('ceremonia');
    Route::post('/pedidos/{ceremonia}/faltantes', 'faltante')->whereNumber('ceremonia');
    Route::post('/pedidos/renglones/{renglon}/terminadas', 'terminadas')->whereNumber('renglon');
    Route::post('/pedidos/renglones/{renglon}/correccion', 'correccion')->whereNumber('renglon');
    Route::post('/bodega/conteos', 'contar');
    Route::post('/bodega/arreglos', 'arreglo');
    Route::post('/bodega/bajas', 'baja');
});
Route::get('/administracion/actividad', ActividadAdministrativaController::class)->middleware(['auth:web', 'throttle:60,1,actividad:']);
Route::get('/mi-institucion', [PortalController::class, 'contextos'])->middleware(['auth:web', 'throttle:120,1,institucion-portal:'])->name('mi-institucion');
Route::middleware(['auth:web', 'throttle:120,1,institucion-portal:'])->prefix('mi-institucion/{institucion}')->whereNumber('institucion')
    ->controller(PortalController::class)->group(function (): void {
        Route::get('/inicio', 'inicio')->name('mi-institucion.inicio');
        Route::get('/graduaciones', 'graduaciones')->name('mi-institucion.graduaciones');
        Route::get('/graduaciones/{evento}', 'graduacion')->whereNumber('evento')->name('mi-institucion.graduacion');
        Route::get('/graduandos', 'graduandos')->name('mi-institucion.graduandos');
        Route::get('/graduandos/informe', [ListadoController::class, 'informe'])->name('mi-institucion.graduandos.informe');
        Route::get('/datos', 'institucion')->name('mi-institucion.datos');
    });
// * Solicitudes del portal. El número de institución solo elige cuál, si la cuenta tiene varias.
Route::middleware('auth:web')->prefix('mi-institucion/{institucion}')->whereNumber('institucion')->controller(SolicitudesController::class)
    ->group(function (): void {
        Route::middleware('throttle:120,1,institucion-portal:')->group(function (): void {
            Route::get('/solicitudes', 'index')->name('mi-institucion.solicitudes');
            Route::get('/solicitudes/{peticion}', 'show')->whereNumber('peticion')->name('mi-institucion.solicitudes.ver');
        });
        Route::middleware('throttle:30,1,institucion-envios:')->group(function (): void {
            Route::post('/solicitudes', 'store')->name('mi-institucion.solicitudes.crear');
            Route::post('/solicitudes/{peticion}', 'guardar')->whereNumber('peticion')->name('mi-institucion.solicitudes.guardar');
            Route::post('/solicitudes/{peticion}/envio', 'enviar')->whereNumber('peticion')->name('mi-institucion.solicitudes.enviar');
            Route::post('/solicitudes/{peticion}/respuesta', 'responder')->whereNumber('peticion')->name('mi-institucion.solicitudes.responder');
            Route::post('/solicitudes/{peticion}/retiro', 'retirar')->whereNumber('peticion')->name('mi-institucion.solicitudes.retirar');
            Route::post('/sedes', 'agregarSede')->name('mi-institucion.sedes');
            Route::post('/sedes/{sede}', 'renombrarSede')->whereNumber('sede')->name('mi-institucion.sedes.renombrar');
        });
    });
Route::middleware('auth:web')->prefix('mi-institucion/{institucion}')->whereNumber('institucion')->controller(ListadoController::class)
    ->group(function (): void {
        Route::post('/ceremonias/{ceremonia}/listado/revision', 'revisar')->whereNumber('ceremonia')
            ->middleware('throttle:30,1,institucion-revision-listado:')->name('mi-institucion.listado.revisar');
        Route::middleware('throttle:60,1,institucion-listado:')->group(function (): void {
            Route::post('/ceremonias/{ceremonia}/listado', 'guardar')->whereNumber('ceremonia')->name('mi-institucion.listado.guardar');
            Route::post('/graduandos/{registro}', 'corregir')->whereNumber('registro')->name('mi-institucion.graduandos.corregir');
            Route::post('/graduandos/{registro}/ceremonia', 'mover')->whereNumber('registro')->name('mi-institucion.graduandos.mover');
            Route::post('/graduandos/{registro}/retiro', 'quitar')->whereNumber('registro')->name('mi-institucion.graduandos.quitar');
            Route::post('/graduaciones/{evento}/confirmacion', 'confirmar')->whereNumber('evento')->name('mi-institucion.listado.confirmar');
        });
    });
Route::middleware('auth:web')->prefix('administracion/revisiones-listado')->controller(RevisionesListadoController::class)->group(function (): void {
    Route::get('/', 'index')->middleware('throttle:120,1,revisiones-listado-consulta:')->name('revisiones-listado.index');
    Route::post('/{revision}', 'decidir')->whereNumber('revision')->middleware('throttle:60,1,revisiones-listado-decision:')->name('revisiones-listado.decidir');
});
Route::middleware('auth:web')->prefix('administracion/peticiones')->controller(PeticionesController::class)->group(function (): void {
    Route::middleware('throttle:120,1,peticiones-consulta:')->group(function (): void {
        Route::get('/', 'index')->name('peticiones.index');
        Route::get('/{peticion}', 'show')->whereNumber('peticion')->name('peticiones.show');
    });
    Route::middleware('throttle:30,1,peticiones-decision:')->group(function (): void {
        Route::post('/{peticion}/aprobacion', 'aprobar')->whereNumber('peticion')->name('peticiones.aprobar');
        Route::post('/{peticion}/pregunta', 'preguntar')->whereNumber('peticion')->name('peticiones.preguntar');
        Route::post('/{peticion}/rechazo', 'rechazar')->whereNumber('peticion')->name('peticiones.rechazar');
    });
});

Route::middleware('auth:web')->prefix('mi-perfil')->controller(MiPerfilController::class)->group(function (): void {
    Route::middleware('throttle:120,1,perfil-lectura:')->group(function (): void {
        Route::get('/', 'show');
    });
    Route::middleware('throttle:30,1,perfil-cambio:')->group(function (): void {
        Route::post('/', 'guardar');
        Route::post('/contrasena/codigo', 'solicitarCodigoDeContrasena')->middleware('throttle:solicitar-recuperacion')->name('perfil.contrasena.codigo');
        Route::post('/contrasena', 'contrasena')->middleware('throttle:8,1,clave-propia:')->name('perfil.contrasena');
        Route::post('/contrasena-inicial', 'contrasena')->middleware('throttle:8,1,clave-inicial:')->name('perfil.contrasena-inicial');
        Route::post('/correo/codigo-actual', 'solicitarCorreoVigente')->middleware('throttle:solicitar-recuperacion')->name('perfil.correo.vigente');
        Route::post('/correo/codigo', 'solicitarCorreo')->middleware('throttle:solicitar-recuperacion')->name('perfil.correo.solicitar');
        Route::post('/correo/confirmacion', 'confirmarCorreo')->middleware('throttle:restablecer-contrasena')->name('perfil.correo.confirmar');
        Route::post('/identificador', 'cambiarIdentificador')->middleware('throttle:8,1,perfil-identificador:')->name('perfil.identificador');
        Route::post('/guia', 'guia')->name('perfil.guia');
    });
});

Route::middleware('auth:web')->prefix('administracion/cuentas')->group(function (): void {
    Route::middleware('throttle:120,1,cuentas-lectura:')->group(function (): void {
        Route::get('/auditoria', [CuentasInternasController::class, 'auditoria']);
        Route::get('/', [CuentasInternasController::class, 'index'])->name('cuentas.index');
    });
    Route::middleware('throttle:30,1,cuentas-cambio:')->group(function (): void {
        Route::post('/', [CuentasInternasController::class, 'store']);
        Route::post('/{cuenta}/correo', [CuentasInternasController::class, 'corregirCorreo'])->whereNumber('cuenta')->name('cuentas.correo');
        Route::post('/{cuenta}', [CuentasInternasController::class, 'actualizar'])->whereNumber('cuenta')->name('cuentas.actualizar');
    });
});

Route::middleware(['auth:web', 'throttle:vinculacion-graduandos'])
    ->prefix('administracion/vinculos-graduandos')
    ->name('vinculos-graduandos.')
    ->controller(VinculosGraduandosController::class)
    ->group(function (): void {
        Route::get('/graduandos', 'graduandos')->name('graduandos');
        Route::get('/cuentas', 'cuentas')->name('cuentas');
        Route::post('/', 'store')->name('store');
        Route::post('/{vinculo}/anulacion', 'anular')->whereNumber('vinculo')->name('anular');
        Route::post('/{vinculo}/correccion', 'corregir')->whereNumber('vinculo')->name('corregir');
    });
Route::middleware('auth:web')->prefix('administracion/vinculos-graduandos')->name('vinculos-graduandos.')->controller(UnionesGraduandosController::class)
    ->group(function (): void {
        Route::get('/por-unir', 'index')->middleware('throttle:120,1,uniones-consulta:')->name('por-unir');
        Route::post('/coincidencias', 'unirCoincidencias')->middleware('throttle:10,1,uniones-varias:')->name('coincidencias');
        Route::post('/descartes', 'descartar')->middleware('throttle:60,1,uniones-descarte:')->name('descartar');
    });

// * El portal del graduando. Cada respuesta sale de sus uniones vigentes: nada recibe un número de persona o de cuenta.
Route::middleware('auth:web')->prefix('mi-graduacion')->name('mi-graduacion.')->group(function (): void {
    Route::controller(MiGraduacionController::class)->group(function (): void {
        Route::get('/', 'inicio')->middleware('throttle:120,1,graduando-portal:')->name('inicio');
        Route::post('/autorizacion', 'autorizar')->middleware('throttle:10,1,graduando-autorizacion:')->name('autorizar');
        Route::post('/busqueda', 'buscar')->middleware('throttle:10,10,graduando-busqueda:')->name('buscar');
        Route::post('/ceremonias/{registro}/entendido', 'entender')->whereNumber('registro')->middleware('throttle:30,1,graduando-entendido:')->name('entender');
        Route::post('/celular', 'celular')->middleware('throttle:10,1,graduando-celular:')->name('celular');
    });
    Route::controller(PagosGraduandoController::class)->group(function (): void {
        Route::middleware('throttle:240,1,graduando-compras:')->group(function (): void {
            Route::get('/compras', 'compras')->name('compras');
            Route::get('/paquetes', 'paquetes')->name('paquetes');
            Route::get('/medios-de-pago', 'medios')->name('medios');
            Route::get('/medios-de-pago/qr', 'qr')->name('qr');
            Route::get('/reportes/{reporte}/comprobante', 'comprobante')->whereNumber('reporte')->name('comprobante');
        });
        Route::middleware('throttle:20,1,graduando-pagos:')->group(function (): void {
            Route::post('/pedidos', 'pedir')->name('pedir');
            Route::post('/pedidos/{pedido}/cierre', 'desistir')->whereNumber('pedido')->name('desistir');
            Route::post('/reportes', 'reportar')->name('reportar');
            Route::post('/reportes/{reporte}/correccion', 'corregir')->whereNumber('reporte')->name('corregir');
            Route::post('/reportes/{reporte}/entendido', 'entendido')->whereNumber('reporte')->name('entendido');
        });
    });
});

// Mis fotos, el envío de las impresas y Ayuda. El permiso se revisa en cada archivo.
Route::middleware('auth:web')->prefix('mi-graduacion')->group(function (): void {
    Route::controller(MisFotosController::class)->group(function (): void {
        Route::get('/fotos', 'index')->middleware('throttle:240,1,graduando-fotos:');
        Route::get('/fotos/{foto}/{version}', 'ver')->whereNumber('foto')->whereIn('version', ['muestra', 'liviana'])->middleware('throttle:900,1,graduando-ver-fotos:');
        Route::get('/fotos/{foto}/descarga', 'descargar')->whereNumber('foto')->middleware('throttle:240,1,graduando-descargas:');
        Route::post('/fotos/vistas', 'vistas')->middleware('throttle:60,1,graduando-fotos-vistas:');
        Route::post('/compras/{venta}/descarga', 'descargarTodas')->whereUuid('venta')->middleware('throttle:90,1,graduando-descargar-todas:');
        Route::post('/compras/{venta}/envio', 'envio')->whereUuid('venta')->middleware('throttle:20,1,graduando-envio:');
    });
    Route::controller(AyudaController::class)->prefix('mensajes')->group(function (): void {
        Route::get('/', 'index')->middleware('throttle:120,1,graduando-mensajes:');
        Route::post('/', 'escribir')->middleware('throttle:10,10,graduando-escribir:');
        Route::post('/{mensaje}/respuesta', 'responder')->whereNumber('mensaje')->middleware('throttle:20,10,graduando-responder:');
        Route::post('/{mensaje}/visto', 'visto')->whereNumber('mensaje')->middleware('throttle:60,1,graduando-mensaje-visto:');
    });
});

Route::middleware('auth:web')->prefix('administracion/fotos')->controller(FotosController::class)->group(function (): void {
    Route::middleware('throttle:240,1,admin-fotos:')->group(function (): void {
        Route::get('/', 'ceremonias');
        Route::get('/pagaron', 'pagaron');
        Route::get('/avisos', 'avisos');
        Route::get('/ceremonias/{ceremonia}', 'personas')->whereNumber('ceremonia');
        Route::get('/personas/{registro}', 'persona')->whereNumber('registro');
        Route::post('/ceremonias/{ceremonia}/carpetas', 'carpetas')->whereNumber('ceremonia');
    });
    Route::get('/{asignacion}/{version}', 'ver')->whereNumber('asignacion')->whereIn('version', ['muestra', 'liviana'])->middleware('throttle:1200,1,admin-ver-fotos:');
    Route::middleware('throttle:1200,1,admin-subir-fotos:')->group(function (): void {
        Route::post('/subidas', 'abrirSubida');
        Route::post('/subidas/{subida}/registro', 'registrarSubida')->whereUuid('subida');
    });
    Route::middleware('throttle:60,1,admin-publicar-fotos:')->group(function (): void {
        Route::post('/{asignacion}/personas', 'compartir')->whereNumber('asignacion');
        Route::post('/personas/{registro}/publicacion', 'publicar')->whereNumber('registro');
        Route::post('/personas/{registro}/retiro', 'retirar')->whereNumber('registro');
        Route::post('/personas/{registro}/descarte', 'quitar')->whereNumber('registro');
        Route::post('/avisos/{aviso}/reenvio', 'reintentarAviso')->whereNumber('aviso');
    });
});

Route::middleware('auth:web')->prefix('administracion/envios-de-fotos')->controller(EnviosController::class)->group(function (): void {
    Route::get('/', 'index')->middleware('throttle:120,1,admin-envios:');
    Route::post('/{envio}', 'mover')->whereNumber('envio')->middleware('throttle:60,1,admin-mover-envio:');
});

Route::middleware('auth:web')->prefix('administracion/mensajes')->controller(MensajesController::class)->group(function (): void {
    Route::get('/', 'index')->middleware('throttle:120,1,admin-mensajes:');
    Route::get('/{mensaje}', 'show')->whereNumber('mensaje')->middleware('throttle:120,1,admin-mensajes:');
    Route::post('/{mensaje}', 'atender')->whereNumber('mensaje')->middleware('throttle:60,1,admin-atender-mensaje:');
});

// * El almacén de este equipo. La firma del enlace es el permiso: sin sesión ni token, igual que en R2.
Route::withoutMiddleware('api')->middleware('throttle:2400,1,almacen:')->prefix('almacen')->controller(AlmacenController::class)->group(function (): void {
    Route::put('/subida', 'subir')->name('almacen.subir');
    Route::get('/archivo', 'ver')->name('almacen.ver');
});

Route::middleware('auth:web')->prefix('administracion/medios-de-pago')->controller(MediosDePagoController::class)->group(function (): void {
    Route::get('/', 'index')->middleware('throttle:60,1,medios-de-pago:');
    Route::get('/{medio}/qr', 'qr')->whereNumber('medio')->middleware('throttle:60,1,medios-de-pago:');
    Route::post('/', 'guardar')->middleware('throttle:8,1,cambiar-medio-de-pago:');
});

Route::middleware('auth:web')->prefix('comercial/pagos-reportados')->controller(PagosReportadosController::class)->group(function (): void {
    Route::get('/', 'index')->middleware('throttle:120,1,pagos-reportados:');
    Route::get('/{reporte}', 'show')->whereNumber('reporte')->middleware('throttle:120,1,pagos-reportados:');
    Route::get('/{reporte}/comprobante', 'comprobante')->whereNumber('reporte')->middleware('throttle:120,1,pagos-reportados:');
    Route::post('/{reporte}/respuesta', 'resolver')->whereNumber('reporte')->middleware('throttle:60,1,responder-pago:');
});

Route::get('/administracion/comunicaciones/historial', [DecisionInstitucionalController::class, 'historialComunicaciones'])->middleware(['auth:web', 'throttle:60,1,comunicaciones:']);
Route::get('/administracion/comunicaciones', [DecisionInstitucionalController::class, 'comunicaciones'])->middleware(['auth:web', 'throttle:60,1,comunicaciones:']);
Route::get('/administracion/reportes/{reporte}', ReportesOperativosController::class)
    ->whereIn('reporte', ['programacion', 'recaudos', 'gastos', 'paquetes'])->middleware(['auth:web', 'throttle:60,1,reportes-operativos:']);
Route::get('/administracion/resumen', ResumenOperativoController::class)->middleware(['auth:web', 'throttle:60,1,resumen-operativo:']);

Route::get('/instituciones', [InstitucionesController::class, 'index'])->middleware('auth:web')->name('instituciones.index');
Route::middleware(['auth:web', 'throttle:120,1,institucion-consulta:'])->prefix('administracion/instituciones')
    ->controller(InstitucionesController::class)->group(function (): void {
        Route::get('/', 'listado')->name('instituciones.listado');
        Route::get('/{institucion}', 'detalle')->whereNumber('institucion')->name('instituciones.detalle');
    });
Route::middleware(['auth:web', 'throttle:30,1,institucion-administracion:'])->prefix('administracion/instituciones')
    ->controller(InstitucionesController::class)->group(function (): void {
        Route::post('/', 'store');
        Route::post('/{institucion}', 'update')->whereNumber('institucion');
        Route::post('/{institucion}/sedes', 'agregarSede')->whereNumber('institucion');
        Route::post('/{institucion}/sedes/{sede}', 'renombrarSede')->whereNumber(['institucion', 'sede']);
        Route::post('/{institucion}/invitaciones', 'invitar')->whereNumber('institucion');
        Route::post('/representantes/{vinculo}/suspension', 'suspender')->whereNumber('vinculo');
        Route::post('/representantes/{vinculo}/reactivacion', 'reactivar')->whereNumber('vinculo');
        Route::post('/representantes/{vinculo}/alcance', 'alcance')->whereNumber('vinculo');
    });

Route::middleware('auth:web')->prefix('administracion/gastos')
    ->name('gastos.')->controller(GastosController::class)->group(function (): void {
        Route::middleware('throttle:120,1,gastos-lectura:')->group(function (): void {
            Route::get('/', 'index')->name('index');
            Route::get('/informe', 'informe')->name('informe');
            Route::get('/total', 'total')->name('total');
            Route::get('/opciones', 'opciones')->name('opciones');
            Route::get('/{gasto}', 'show')->whereUuid('gasto')->name('show');
        });
        Route::middleware('throttle:60,1,gastos-registro:')->group(function (): void {
            Route::post('/', 'store')->name('store');
            Route::post('/{gasto}', 'update')->whereUuid('gasto')->name('update');
            Route::post('/{gasto}/anulacion', 'anular')->whereUuid('gasto')->name('anular');
        });
    });

Route::middleware('auth:web')->group(function (): void {
    Route::get('/registros', [RegistrosController::class, 'index'])->name('registros.index');
    Route::get('/registros/{registro}', [RegistrosController::class, 'show'])
        ->whereNumber('registro')->name('registros.show');
    Route::post('/ceremonias/{ceremonia}/registros', [RegistrosController::class, 'store'])
        ->where('ceremonia', '[1-9][0-9]*')->name('ceremonias.registros.store');
});

Route::middleware('auth:web')->prefix('eventos')->group(function (): void {
    Route::get('/', [EventosController::class, 'index'])->name('eventos.index');
    Route::post('/', [EventosController::class, 'store'])->name('eventos.store');
    Route::get('/{evento}', [EventosController::class, 'show'])->whereNumber('evento')->name('eventos.show');
    Route::post('/{evento}', [EventosController::class, 'update'])->whereNumber('evento')->name('eventos.update');
    Route::post('/{evento}/cancelacion', [EventosController::class, 'cancelar'])->whereNumber('evento')->name('eventos.cancelar');
    Route::get('/{evento}/ceremonias', [EventosController::class, 'ceremonias'])
        ->whereNumber('evento')->name('eventos.ceremonias.index');
    Route::get('/{evento}/ceremonias/{ceremonia}', [EventosController::class, 'ceremonia'])
        ->whereNumber(['evento', 'ceremonia'])->name('eventos.ceremonias.show');
});

Route::middleware(['auth:web', VerificarCuentaDeConsulta::class])->prefix('administracion/paquetes')->name('paquetes.')
    ->controller(PaquetesController::class)->group(function (): void {
        Route::get('/', 'index')->name('index');
        Route::get('/papelera', 'papelera')->name('papelera');
        Route::post('/{paquete}/restauracion', 'restaurar')->whereNumber('paquete')->middleware('throttle:30,1,paquetes-cambio:')->name('restauracion');
        Route::post('/', 'store')->middleware('throttle:30,1,paquetes-cambio:')->name('store');
        Route::get('/{paquete}', 'show')->where('paquete', '[1-9][0-9]{0,19}')->name('show');
        Route::post('/{paquete}', 'update')->where('paquete', '[1-9][0-9]{0,19}')->middleware('throttle:30,1,paquetes-cambio:')->name('update');
        Route::post('/{paquete}/estado', 'update')->where('paquete', '[1-9][0-9]{0,19}')->middleware('throttle:30,1,paquetes-cambio:')->name('estado');
        Route::post('/{paquete}/retiro', 'retirar')->where('paquete', '[1-9][0-9]{0,19}')->middleware('throttle:30,1,paquetes-cambio:')->name('retiro');
    });

Route::middleware('auth:web')->prefix('graduandos')->controller(GraduandosController::class)->group(function (): void {
    Route::middleware('throttle:120,1,graduandos-lectura:')->group(function (): void {
        Route::get('/programacion', 'programacion');
        Route::get('/filtros', 'filtros');
        Route::get('/informe', 'informe');
        Route::get('/', 'index');
        Route::get('/{graduando}', 'show')->whereNumber('graduando');
    });
    Route::middleware('throttle:60,1,graduandos-registro:')->group(function (): void {
        Route::post('/', 'store');
        Route::post('/{graduando}', 'update')->whereNumber('graduando');
    });
});
