<?php

namespace Tests\MySql;

use App\Models\Institucion;
use App\Models\Rol;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ConciliacionFinanzasTest extends CasoMySql
{
    private const CORTE = '/api/comercial/conciliacion';

    private array $qa;

    private User $finanzas;

    protected function setUp(): void
    {
        parent::setUp();
        config(['catalogo.habilitado' => true, 'comercial.habilitado' => true, 'gastos.habilitados' => true]);
        $this->travelTo(Carbon::parse('2026-12-14 12:00:00', 'America/Bogota'));
        $this->qa = EscenarioConsultasVendedor::preparar(bin2hex(random_bytes(12)), prefijo: 'f3c'.Str::lower(Str::random(4)));
        $this->finanzas = $this->qa['cuentas']['finanzas'];
    }

    protected function tearDown(): void
    {
        $this->travelBack();
        parent::tearDown();
    }

    private function bogota(string $instante): Carbon
    {
        return Carbon::parse($instante, 'America/Bogota')->utc();
    }

    private function venta(object $registro, int $precio, string $instante): string
    {
        $id = (string) Str::uuid();
        DB::table('ventas')->insert(['id' => $id, 'registro_id' => $registro->id, 'vendedor_id' => $this->qa['cuentas']['a']->id,
            'paquete_id' => $this->qa['paquetes'][0], 'revision_paquete' => 2, 'referencia' => 'F3-'.substr($id, 0, 6),
            'nombre_paquete' => 'Grado clásico', 'precio_cop' => $precio, 'componentes' => '[]', 'created_at' => $this->bogota($instante)]);

        return $id;
    }

    private function abono(string $venta, int $importe, string $registro, ?string $confirmacion = null): string
    {
        $id = (string) Str::uuid();
        DB::table('abonos')->insert(['id' => $id, 'venta_id' => $venta, 'registrado_por' => $this->qa['cuentas']['a']->id,
            'serie' => 'F3', 'referencia_fisica' => substr($id, 0, 12), 'importe_cop' => $importe, 'medio' => 'Efectivo',
            'confirmado_por' => $confirmacion ? $this->finanzas->id : null, 'confirmado_en' => $confirmacion ? $this->bogota($confirmacion) : null,
            'created_at' => $this->bogota($registro)]);

        return $id;
    }

    private function gasto(int $importe, string $fecha, array $ambito, ?string $pago = null, ?string $anulacion = null): string
    {
        $id = (string) Str::uuid();
        DB::table('gastos')->insert($ambito + ['id' => $id, 'concepto' => 'Gasto F3 '.$importe, 'categoria' => 'Operación',
            'importe_cop' => $importe, 'fecha' => $fecha, 'responsable_id' => $this->qa['cuentas']['admin']->id, 'revision' => 1,
            'anulado_en' => $anulacion ? $this->bogota($anulacion) : null, 'created_at' => now(), 'updated_at' => now()]);
        if ($pago) {
            DB::table('pagos_gastos')->insert(['gasto_id' => $id, 'fecha_pago' => $pago, 'confirmado_por' => $this->finanzas->id, 'confirmado_en' => now()]);
        }

        return $id;
    }

    private function corte(array $filtros): array
    {
        return $this->actingAs($this->finanzas)->getJson(self::CORTE.'?'.http_build_query($filtros + ['cuenta_finanzas' => $this->finanzas->id]))
            ->assertOk()->assertHeader('Cache-Control', 'no-store, private')->json();
    }

    private function cifras(array $corte, array $campos): array
    {
        return array_map(fn (string $campo) => $corte[$campo], array_combine($campos, $campos));
    }

    public function test_desfase_entre_registro_confirmacion_fecha_del_gasto_y_pago(): void
    {
        $institucion = ['institucion_id' => $this->qa['institucionA']->id];
        $evento = $this->qa['principal']->evento_id;
        $venta = $this->venta($this->qa['asignada'], 200000, '2026-12-11 10:00:00');
        $this->abono($venta, 80000, '2026-12-12 15:00:00', '2026-12-13 09:00:00');
        $this->gasto(40000, '2026-12-12', ['evento_id' => $evento], pago: '2026-12-13');
        $campos = ['ventas', 'vendido_cop', 'abonado_cop', 'recaudado_cop', 'abonos_pendientes', 'por_confirmar_cop',
            'gastos_registrados_cop', 'gastos_pagados_cop', 'gastos_pendientes_cop', 'resultado_caja_cop', 'cartera_cop'];
        $this->assertSame(['ventas' => 0, 'vendido_cop' => '0', 'abonado_cop' => '80000', 'recaudado_cop' => '0', 'abonos_pendientes' => 1,
            'por_confirmar_cop' => '80000', 'gastos_registrados_cop' => '40000', 'gastos_pagados_cop' => '0', 'gastos_pendientes_cop' => '40000',
            'resultado_caja_cop' => '0', 'cartera_cop' => '200000'], $this->cifras($this->corte($institucion + ['desde' => '2026-12-12', 'hasta' => '2026-12-12']), $campos));
        $this->assertSame(['ventas' => 0, 'vendido_cop' => '0', 'abonado_cop' => '0', 'recaudado_cop' => '80000', 'abonos_pendientes' => 0,
            'por_confirmar_cop' => '0', 'gastos_registrados_cop' => '0', 'gastos_pagados_cop' => '40000', 'gastos_pendientes_cop' => '0',
            'resultado_caja_cop' => '40000', 'cartera_cop' => '120000'], $this->cifras($this->corte($institucion + ['desde' => '2026-12-13', 'hasta' => '2026-12-13']), $campos));
        $dos = $this->corte($institucion + ['desde' => '2026-12-12', 'hasta' => '2026-12-13']);
        $this->assertSame(['80000', '80000', 0, '40000', '40000', '40000'], [$dos['abonado_cop'], $dos['recaudado_cop'], $dos['abonos_pendientes'],
            $dos['gastos_registrados_cop'], $dos['gastos_pagados_cop'], $dos['resultado_caja_cop']]);
        $this->assertSame(['corte' => '2026-12-13', 'zona' => 'America/Bogota'], ['corte' => $dos['corte'], 'zona' => $dos['zona']]);
    }

    public function test_el_saldo_de_ceremonias_canceladas_va_aparte_con_la_misma_cifra_en_todos_los_roles(): void
    {
        $viva = $this->venta($this->qa['asignada'], 200000, '2026-12-10 10:00:00');
        $this->abono($viva, 100000, '2026-12-10 11:00:00', '2026-12-10 12:00:00');
        $venta = $this->venta($this->qa['registroHistorico'], 300000, '2026-12-10 10:00:00');
        $this->abono($venta, 150000, '2026-12-10 11:00:00', '2026-12-10 12:00:00');
        $a = $this->qa['cuentas']['a'];
        $antes = $this->corte([]);
        $this->assertSame(['250000', '0'], [$antes['cartera_cop'], $antes['cartera_cancelada_cop']]);

        $evento = DB::table('registros')->join('ceremonias', 'ceremonias.id', '=', 'registros.ceremonia_id')
            ->where('registros.id', $this->qa['registroHistorico']->id)->value('ceremonias.evento_id');
        DB::table('eventos')->where('id', $evento)->update(['cancelado_en' => $this->bogota('2026-12-13 09:00:00')]);
        $hoy = $this->corte([]);
        $this->assertSame(['100000', '150000'], [$hoy['cartera_cop'], $hoy['cartera_cancelada_cop']]);
        // Cancelar no cambia lo vendido ni lo recaudado, y un corte anterior queda como estaba.
        $this->assertSame([$antes['vendido_cop'], $antes['recaudado_cop']], [$hoy['vendido_cop'], $hoy['recaudado_cop']]);
        $this->assertSame(['250000', '0'], array_values($this->cifras($this->corte(['hasta' => '2026-12-12']), ['cartera_cop', 'cartera_cancelada_cop'])));

        $this->getJson('/api/comercial/panel-finanzas')->assertOk()->assertJsonPath('cartera',
            ['pendientes' => 1, 'canceladas' => 1, 'saldo_cop' => '100000', 'saldo_cancelado_cop' => '150000']);
        foreach (['admin', 'finanzas'] as $rol) {
            $this->actingAs($this->qa['cuentas'][$rol])->getJson('/api/comercial/resumen')->assertOk()
                ->assertJsonPath('saldo_cop', '100000')->assertJsonPath('saldo_cancelado_cop', '150000');
            $this->getJson('/api/comercial/origenes')->assertJsonPath('total.saldo_cop', '100000')->assertJsonPath('total.saldo_cancelado_cop', '150000');
            $informe = $this->getJson('/api/comercial/ventas/informe')->assertOk()->assertJsonPath('totales.saldo_cancelado_cop', '150000')->json('filas');
            $this->assertSame([$venta => true, $viva => false], collect($informe)->pluck('cancelada', 'id')->sortDesc()->all());
        }
        $this->getJson('/api/comercial/ventas?historial=1&atencion=saldo-pendiente')->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $viva);
        $this->getJson('/api/comercial/ventas?historial=1&atencion=en-canceladas')->assertJsonPath('total', 1)->assertJsonPath('data.0.id', $venta)
            ->assertJsonPath('data.0.cancelada', true)->assertJsonPath('data.0.saldo_cop', '150000');
        $this->actingAs($a)->getJson('/api/comercial/panel-vendedor')->assertOk()
            ->assertJsonPath('cartera.saldo_cop', '100000')->assertJsonPath('cartera.saldo_cancelado_cop', '150000')->assertJsonPath('cartera.maximo_cop', '100000');
        // Otro vendedor no ve ninguna de las dos cifras.
        $this->actingAs($this->qa['cuentas']['vacio'])->getJson('/api/comercial/panel-vendedor')->assertOk()
            ->assertJsonPath('cartera.saldo_cop', '0')->assertJsonPath('cartera.saldo_cancelado_cop', '0');
        $this->getJson(self::CORTE)->assertForbidden();
        // Todas las filas del listado llevan verdadero o falso: con 0 y 1 la web lo rechaza entero.
        $this->venta($this->qa['asignada'], 1000, '2026-12-11 10:00:00');
        $marcas = $this->actingAs($this->qa['cuentas']['finanzas'])->getJson('/api/comercial/ventas?historial=1')->assertOk()->json('data.*.cancelada');
        $this->assertEqualsCanonicalizing(['boolean', 'boolean', 'boolean'], array_map(gettype(...), $marcas));
    }

    public function test_limites_de_medianoche_en_bogota_para_instantes_y_fechas_civiles(): void
    {
        $filtro = ['ceremonia_id' => $this->qa['principal']->id];
        $venta = $this->venta($this->qa['asignada'], 500000, '2026-12-12 23:59:59');
        $this->venta($this->qa['asignada'], 1000, '2026-12-13 00:00:00');
        $this->abono($venta, 11000, '2026-12-12 23:59:59', '2026-12-13 23:59:59');
        $this->abono($venta, 22000, '2026-12-13 00:00:00', '2026-12-14 00:00:00');
        $this->gasto(3000, '2026-12-12', $filtro, pago: '2026-12-13');
        $doce = $this->corte($filtro + ['desde' => '2026-12-12', 'hasta' => '2026-12-12']);
        $trece = $this->corte($filtro + ['desde' => '2026-12-13', 'hasta' => '2026-12-13']);
        $this->assertSame([1, '500000', '11000', '0', '11000', '3000', '0'], [$doce['ventas'], $doce['vendido_cop'], $doce['abonado_cop'],
            $doce['recaudado_cop'], $doce['por_confirmar_cop'], $doce['gastos_registrados_cop'], $doce['gastos_pagados_cop']]);
        $this->assertSame([1, '1000', '22000', '11000', 1, '22000', '3000', '8000'], [$trece['ventas'], $trece['vendido_cop'],
            $trece['abonado_cop'], $trece['recaudado_cop'], $trece['abonos_pendientes'], $trece['por_confirmar_cop'], $trece['gastos_pagados_cop'], $trece['resultado_caja_cop']]);
        $this->assertSame('490000', $trece['cartera_cop']);
        $this->assertSame('22000', $this->corte($filtro + ['desde' => '2026-12-14', 'hasta' => '2026-12-14'])['recaudado_cop']);
    }

    public function test_caja_negativa_cartera_anterior_y_rango_abierto(): void
    {
        $filtro = ['institucion_id' => $this->qa['institucionB']->id];
        $anterior = $this->venta($this->qa['registroB'], 300000, '2026-12-01 09:00:00');
        $this->abono($anterior, 100000, '2026-12-01 10:00:00', '2026-12-01 11:00:00');
        $this->abono($anterior, 20000, '2026-12-05 10:00:00', '2026-12-10 11:00:00');
        $this->gasto(75000, '2026-12-02', ['ceremonia_id' => $this->qa['exclusiva']->id], pago: '2026-12-10');
        $diez = $this->corte($filtro + ['desde' => '2026-12-10', 'hasta' => '2026-12-10']);
        $this->assertSame([0, '0', '20000', '75000', '-55000', '180000'], [$diez['ventas'], $diez['vendido_cop'], $diez['recaudado_cop'],
            $diez['gastos_pagados_cop'], $diez['resultado_caja_cop'], $diez['cartera_cop']]);
        $vacio = $this->corte($filtro + ['desde' => '2026-12-13', 'hasta' => '2026-12-13']);
        $this->assertSame([0, '0', '0', '180000'], [$vacio['ventas'], $vacio['vendido_cop'], $vacio['resultado_caja_cop'], $vacio['cartera_cop']]);
        $this->assertSame('200000', $this->corte($filtro + ['hasta' => '2026-12-04'])['cartera_cop']);
        $abierto = $this->corte($filtro);
        $this->assertSame(['2026-12-14', 1, '300000', '120000', '120000', '75000', '45000', '180000'], [$abierto['corte'], $abierto['ventas'],
            $abierto['vendido_cop'], $abierto['abonado_cop'], $abierto['recaudado_cop'], $abierto['gastos_registrados_cop'],
            $abierto['resultado_caja_cop'], $abierto['cartera_cop']]);
        $this->assertEquals(['institucion_id' => (string) $this->qa['institucionB']->id], $abierto['filtros']);
        $this->assertEquals(['institucion_id' => (string) $this->qa['institucionB']->id, 'hasta' => '2026-12-04'],
            $this->corte($filtro + ['hasta' => '2026-12-04'])['filtros']);
    }

    public function test_pago_retroactivo_anulacion_posterior_y_coherencia_con_panel_y_venta(): void
    {
        $filtro = ['evento_id' => $this->qa['principal']->evento_id];
        $control = $this->venta($this->qa['asignada'], 500000, '2026-12-14 08:00:00');
        $this->abono($control, 120000, '2026-12-14 08:10:00', '2026-12-14 08:20:00');
        $this->abono($control, 80000, '2026-12-14 08:30:00');
        $retroactivo = $this->gasto(30000, '2026-12-10', $filtro);
        $this->gasto(9000, '2026-12-12', $filtro, anulacion: '2026-12-13 10:00:00');
        $antes = $this->corte($filtro + ['desde' => '2026-12-11', 'hasta' => '2026-12-11']);
        $this->assertSame(['0', '0'], [$antes['gastos_pagados_cop'], $antes['resultado_caja_cop']]);
        $doce = $this->corte($filtro + ['desde' => '2026-12-12', 'hasta' => '2026-12-12']);
        $this->assertSame(['9000', '0', '9000'], [$doce['gastos_registrados_cop'], $doce['gastos_anulados_cop'], $doce['gastos_pendientes_cop']]);
        $trece = $this->corte($filtro + ['desde' => '2026-12-12', 'hasta' => '2026-12-13']);
        $this->assertSame(['0', '9000', '0'], [$trece['gastos_registrados_cop'], $trece['gastos_anulados_cop'], $trece['gastos_pendientes_cop']]);

        $venta = fn () => $this->getJson('/api/comercial/ventas/'.$control.'?historial=1')->assertOk()->json();
        $seis = fn (array $v) => [$v['precio_cop'], $v['abonado_cop'], $v['recaudado_cop'], $v['por_verificar_cop'], $v['saldo_cop'], $v['maximo_cop']];
        $panel = fn () => $this->getJson('/api/comercial/panel-finanzas')->assertOk()->json();
        $this->actingAs($this->finanzas);
        $ventaAntes = $seis($venta());
        $this->assertSame(['500000', '200000', '120000', '80000', '380000', '300000'], $ventaAntes);
        $panelAntes = $panel();
        $this->postJson('/api/comercial/gastos/'.$retroactivo.'/pago?cuenta_finanzas='.$this->finanzas->id, [
            'operation_id' => (string) Str::uuid(), 'revision' => 1, 'fecha_pago' => '2026-12-11',
        ])->assertOk();
        $despues = $this->corte($filtro + ['desde' => '2026-12-11', 'hasta' => '2026-12-11']);
        $this->assertSame(['30000', '-30000', '0'], [$despues['gastos_pagados_cop'], $despues['resultado_caja_cop'], $despues['gastos_registrados_cop']]);
        $this->assertSame('30000', $this->corte($filtro + ['desde' => '2026-12-10', 'hasta' => '2026-12-10'])['gastos_pendientes_cop']);
        $tramo = $this->corte($filtro + ['desde' => '2026-12-10', 'hasta' => '2026-12-11']);
        $this->assertSame(['0', '30000', '30000'], [$tramo['gastos_pendientes_cop'], $tramo['gastos_pagados_cop'], $tramo['gastos_registrados_cop']]);
        $panelDespues = $panel();
        $this->assertSame($ventaAntes, $seis($venta()));
        $this->assertSame($panelAntes['gastos']['resultado_caja_cop'], $panelDespues['gastos']['resultado_caja_cop']);
        $this->assertSame($panelAntes['gastos']['pendientes'] - 1, $panelDespues['gastos']['pendientes']);
        $this->assertSame((string) ((int) $panelAntes['gastos']['pendiente_cop'] - 30000), $panelDespues['gastos']['pendiente_cop']);
        foreach (['recibos', 'cartera', 'hoy_actividad'] as $bloque) {
            $this->assertSame($panelAntes[$bloque], $panelDespues[$bloque]);
        }
        $hoy = $this->corte(['desde' => '2026-12-14', 'hasta' => '2026-12-14']);
        $this->assertSame($panelDespues['hoy_actividad']['recaudado_cop'], $hoy['recaudado_cop']);
        $this->assertSame($panelDespues['gastos']['resultado_caja_cop'], $hoy['resultado_caja_cop']);
        $this->actingAs($this->qa['cuentas']['admin']);
        $this->assertSame($despues, $this->getJson(self::CORTE.'?'.http_build_query($filtro + ['desde' => '2026-12-11', 'hasta' => '2026-12-11']))
            ->assertOk()->json());
    }

    public function test_ambitos_combinados_sin_reparto_ni_duplicados(): void
    {
        $evento = $this->qa['principal']->evento_id;
        $venta = $this->venta($this->qa['asignada'], 320000, '2026-12-14 08:00:00');
        DB::table('lineas_venta')->insert([
            ['venta_id' => $venta, 'posicion' => 1, 'paquete_id' => $this->qa['paquetes'][0], 'revision_paquete' => 2, 'precio_cop' => 200000,
                'referencia' => 'L1', 'nombre_paquete' => 'Grado clásico', 'componentes' => '[]'],
            ['venta_id' => $venta, 'posicion' => 2, 'paquete_id' => $this->qa['paquetes'][1], 'revision_paquete' => 2, 'precio_cop' => 120000,
                'referencia' => 'L2', 'nombre_paquete' => 'Álbum', 'componentes' => '[]'],
        ]);
        $this->abono($venta, 50000, '2026-12-14 08:05:00', '2026-12-14 08:06:00');
        $this->abono($venta, 70000, '2026-12-14 08:07:00', '2026-12-14 08:08:00');
        $this->venta($this->qa['registroB'], 90000, '2026-12-14 09:00:00');
        $this->gasto(50000, '2026-12-14', ['evento_id' => $evento]);
        $this->gasto(10000, '2026-12-14', ['ceremonia_id' => $this->qa['principal']->id]);
        $this->gasto(7000, '2026-12-14', ['ceremonia_id' => $this->qa['exclusiva']->id]);
        $dia = ['desde' => '2026-12-14', 'hasta' => '2026-12-14'];
        $casos = [
            [['institucion_id' => $this->qa['institucionA']->id], 1, '320000', '120000', '60000'],
            [['evento_id' => $evento], 1, '320000', '120000', '60000'],
            [['ceremonia_id' => $this->qa['principal']->id], 1, '320000', '120000', '10000'],
            [['ceremonia_id' => $this->qa['alterna']->id], 0, '0', '0', '0'],
            [['institucion_id' => $this->qa['institucionA']->id, 'evento_id' => $evento, 'ceremonia_id' => $this->qa['principal']->id], 1, '320000', '120000', '10000'],
            [['institucion_id' => $this->qa['institucionA']->id, 'ceremonia_id' => $this->qa['exclusiva']->id], 0, '0', '0', '0'],
            [['institucion_id' => $this->qa['institucionB']->id], 1, '90000', '0', '7000'],
            [['institucion_id' => 999999999], 0, '0', '0', '0'],
        ];
        foreach ($casos as [$filtro, $ventas, $vendido, $recaudado, $gastos]) {
            $corte = $this->corte($filtro + $dia);
            $this->assertSame([$ventas, $vendido, $recaudado, $gastos], [$corte['ventas'], $corte['vendido_cop'], $corte['recaudado_cop'],
                $corte['gastos_registrados_cop']], json_encode($filtro));
        }
    }

    public function test_rangos_invalidos_permisos_e_indisponibilidad(): void
    {
        $this->actingAs($this->finanzas);
        foreach (['hasta=2026-12-15', 'desde=2026-12-15', 'desde=2026-12-10&hasta=2026-12-09', 'desde=2026-02-30', 'institucion_id=0',
            'evento_id=abc', 'ceremonia_id=-1'] as $consulta) {
            $this->getJson(self::CORTE.'?'.$consulta)->assertUnprocessable();
        }
        $this->getJson(self::CORTE.'?desde=2026-12-14&hasta=2026-12-14')->assertOk();
        foreach (['vendedor', 'colaborador', 'graduando', 'institucion', 'inventario'] as $rol) {
            $cuenta = User::factory()->create();
            $cuenta->roles()->attach(Rol::where('codigo', $rol)->sole()->id);
            $this->actingAs($cuenta->refresh())->getJson(self::CORTE)->assertForbidden();
            $this->getJson('/api/comercial/ventas/informe')->assertForbidden();
        }
        $this->actingAs($this->finanzas)->getJson(self::CORTE.'?cuenta_finanzas='.$this->qa['cuentas']['admin']->id)->assertForbidden();
        config(['gastos.habilitados' => false]);
        $this->getJson(self::CORTE)->assertOk()->assertExactJson(['disponible' => false]);
        $this->getJson('/api/comercial/panel-finanzas')->assertOk()->assertJsonPath('gastos', ['disponible' => false]);
    }

    public function test_informe_admite_mil_ventas_y_rechaza_mil_una_aunque_la_vista_previa_fuera_valida(): void
    {
        $dia = '2020-01-15';
        $filas = [];
        for ($i = 0; $i < 1000; $i++) {
            $filas[] = ['id' => (string) Str::uuid(), 'registro_id' => $this->qa['asignada']->id, 'vendedor_id' => $this->qa['cuentas']['a']->id,
                'paquete_id' => $this->qa['paquetes'][0], 'revision_paquete' => 2, 'referencia' => 'M'.$i, 'nombre_paquete' => 'Paquete masivo',
                'precio_cop' => 1000 + $i, 'componentes' => '[]', 'created_at' => $this->bogota($dia.' 10:00:00')->addSeconds($i)];
        }
        foreach (array_chunk($filas, 250) as $lote) {
            DB::table('ventas')->insert($lote);
        }
        $ruta = '/api/comercial/ventas/informe?desde='.$dia.'&hasta='.$dia;
        $this->actingAs($this->finanzas);
        $this->getJson('/api/comercial/ventas?desde='.$dia.'&hasta='.$dia.'&cuenta_finanzas='.$this->finanzas->id)->assertOk()
            ->assertJsonPath('total', 1000)->assertJsonPath('last_page', 40);
        $informe = $this->getJson($ruta.'&cuenta_finanzas='.$this->finanzas->id)->assertOk()->assertJsonCount(1000, 'filas')
            ->assertJsonPath('totales.operaciones', 1000)->assertJsonPath('totales.vendido_cop', (string) array_sum(array_column($filas, 'precio_cop')))
            ->assertJsonPath('filtros', ['desde' => $dia, 'hasta' => $dia]);
        $this->assertSame($filas[0]['id'], $informe->json('filas.0.id'));
        $this->actingAs($this->qa['cuentas']['admin'])->getJson($ruta)->assertOk()->assertJsonCount(1000, 'filas');
        $this->venta($this->qa['asignada'], 5000, $dia.' 23:59:59');
        $this->actingAs($this->finanzas)->getJson($ruta)->assertUnprocessable()->assertJsonMissingPath('filas')
            ->assertJsonPath('message', 'Acota la consulta a un máximo de 1000 ventas por archivo.');
        $this->getJson('/api/comercial/ventas/informe?desde=2020-01-16&hasta=2020-01-15')->assertUnprocessable();
    }

    public function test_los_ambitos_solo_nombran_instituciones_eventos_y_ceremonias_con_movimiento(): void
    {
        Institucion::create(['nombre' => 'Sin movimiento QA', 'tipo' => 'colegio']);
        $this->actingAs($this->finanzas)->getJson('/api/comercial/conciliacion/ambitos')->assertOk()
            ->assertHeader('Cache-Control', 'no-store, private')->assertExactJson(['instituciones' => [], 'eventos' => [], 'ceremonias' => []]);
        $this->venta($this->qa['asignada'], 10000, '2026-12-10 10:00:00');
        $venta = $this->getJson('/api/comercial/conciliacion/ambitos')->assertOk();
        $this->assertSame(['Instituto Horizonte QA'], array_column($venta->json('instituciones'), 'nombre'));
        $this->assertContains($this->qa['principal']->id, array_column($venta->json('ceremonias'), 'id'));
        $this->assertNotContains($this->qa['exclusiva']->id, array_column($venta->json('ceremonias'), 'id'));
        DB::table('gastos')->insert(['id' => (string) Str::uuid(), 'concepto' => 'Montaje directo QA', 'categoria' => 'Operación',
            'importe_cop' => 8000, 'fecha' => '2026-12-09', 'ceremonia_id' => $this->qa['exclusiva']->id,
            'responsable_id' => $this->qa['cuentas']['admin']->id, 'revision' => 1, 'created_at' => now(), 'updated_at' => now()]);
        $conGasto = $this->getJson('/api/comercial/conciliacion/ambitos')->assertOk();
        $this->assertEqualsCanonicalizing(['Instituto Horizonte QA', 'Colegio Altamira QA'], array_column($conGasto->json('instituciones'), 'nombre'));
        $this->assertContains($this->qa['exclusiva']->id, array_column($conGasto->json('ceremonias'), 'id'));
        $this->assertNotContains('Sin movimiento QA', array_column($conGasto->json('instituciones'), 'nombre'));
        $corte = $this->getJson(self::CORTE.'?ceremonia_id='.$this->qa['principal']->id)->assertOk();
        $this->assertSame('10000', $corte->json('vendido_cop'));
        $this->actingAs($this->qa['cuentas']['a'])->getJson('/api/comercial/conciliacion/ambitos')->assertForbidden();
    }
}
