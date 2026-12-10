<?php

namespace Tests\Feature;

use App\Models\Acta;
use App\Models\ActaAcuerdo;
use App\Models\AsistenteAlias;
use App\Models\CatalogoItem;
use App\Models\CronogramaActividad;
use App\Models\DeclaracionConflicto;
use App\Models\Entidad;
use App\Models\Entregable;
use App\Models\Proyecto;
use App\Models\ProyectoFase;
use App\Models\ProyectoIntegrante;
use App\Models\RegistroActividad;
use App\Models\Rol;
use App\Models\TipoProyecto;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pruebas del asistente contra MySQL (las migraciones usan funciones de MySQL).
 * Solo corren con una base de prueba dedicada; con la configuracion por defecto
 * de phpunit.xml (sqlite en memoria) se omiten:
 *
 *   DB_CONNECTION=mysql DB_DATABASE=rp_asis_test php artisan test --filter=AsistenteTest
 */
class AsistenteTest extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    private array $u = [];
    private array $p = [];
    private array $e = [];

    protected function setUp(): void
    {
        if (getenv('DB_CONNECTION') !== 'mysql' || ! str_starts_with((string) getenv('DB_DATABASE'), 'rp_asis_test')) {
            $this->markTestSkipped('Requiere DB_CONNECTION=mysql y DB_DATABASE=rp_asis_test (base MySQL de prueba).');
        }
        parent::setUp();
        $this->sembrar();
    }

    private function usuario(string $usuario, string $rol, bool $superadmin = false): User
    {
        $u = User::forceCreate([
            'tipo_documento' => 'DNI', 'numero_documento' => (string) random_int(10000000, 99999999),
            'nombres' => ucfirst($usuario), 'apellidos' => 'Prueba', 'email' => $usuario.'@prueba.test', 'username' => $usuario,
            'password' => 'Prueba.2026x', 'estado' => 'activo', 'debe_cambiar_password' => false, 'password_cambiado_at' => now(),
            'es_superadmin' => $superadmin,
        ]);
        $u->roles()->attach(Rol::where('slug', $rol)->value('id'));

        return $u;
    }

    private function token(User $u, string $rol): array
    {
        $t = $u->createToken('prueba');
        $t->accessToken->forceFill(['rol_id' => Rol::where('slug', $rol)->value('id')])->save();

        return ['Authorization' => 'Bearer '.$t->plainTextToken, 'Accept' => 'application/json'];
    }

    private function pedir(string $url, array $cabeceras)
    {
        $this->app['auth']->forgetGuards();

        return $this->getJson('/api/'.$url, $cabeceras);
    }

    private function proyecto(string $codigo, string $titulo, Entidad $entidad, array $equipo): Proyecto
    {
        $p = Proyecto::forceCreate([
            'codigo' => $codigo, 'titulo' => $titulo, 'entidad_id' => $entidad->id, 'tipo_proyecto_id' => TipoProyecto::value('id'),
            'estado' => 'en_ejecucion', 'fecha_inicio' => now()->subMonths(2), 'fecha_fin' => now()->addMonths(6), 'linea_investigacion' => 'Recursos hídricos',
        ]);
        foreach ($equipo as [$usuario, $tipo, $cargo]) {
            $i = ProyectoIntegrante::forceCreate(['proyecto_id' => $p->id, 'user_id' => $usuario->id, 'tipo' => $tipo, 'cargo' => $cargo, 'desde' => now()->subMonths(2)]);
            if ($tipo === 'jefe') {
                DeclaracionConflicto::forceCreate(['proyecto_integrante_id' => $i->id, 'tiene_conflicto' => null]);
            }
        }

        return $p;
    }

    private function entregable(Proyecto $p, ProyectoFase $f, string $titulo, int $ciclo, string $estado, ?int $dias, array $asignados): Entregable
    {
        $e = Entregable::forceCreate([
            'proyecto_id' => $p->id, 'proyecto_fase_id' => $f->id, 'ciclo' => $ciclo, 'tipo' => 'entregable', 'titulo' => $titulo,
            'fecha_limite' => $dias === null ? null : now()->addDays($dias)->toDateString(), 'obligatorio' => true, 'estado' => $estado,
        ]);
        foreach ($asignados as $u) {
            $e->asignados()->attach($u->id);
        }

        return $e;
    }

    private function sembrar(): void
    {
        $this->u['admin'] = $this->usuario('adminprueba', 'administrador');
        $this->u['jefe'] = $this->usuario('jefeprueba', 'jefe');
        $this->u['c1'] = $this->usuario('consultoruno', 'consultor');
        $this->u['c2'] = $this->usuario('consultordos', 'consultor');
        $this->u['super'] = User::where('es_superadmin', true)->first();

        $entidad = Entidad::forceCreate(['tipo_entidad_id' => CatalogoItem::value('id'), 'ruc' => '20131380951', 'razon_social' => 'Municipalidad de Prueba', 'activo' => true]);
        $this->p['p1'] = $this->proyecto('PIA-2026-0001', 'Sistema de captación hídrica', $entidad, [
            [$this->u['jefe'], 'jefe', 'jefe_principal'], [$this->u['c1'], 'consultor', 'consultor_principal'],
        ]);
        $this->p['p2'] = $this->proyecto('PIA-2026-0002', 'Proyecto ajeno del otro consultor', $entidad, [
            [$this->u['jefe'], 'jefe', 'jefe_principal'], [$this->u['c2'], 'consultor', 'consultor_principal'],
        ]);
        $this->p['p3'] = $this->proyecto('PIA-2026-0003', 'Proyecto en la Papelera', $entidad, [[$this->u['c1'], 'consultor', 'consultor_principal']]);
        $this->p['p3']->delete();

        // Fase en su segundo ciclo: lo del ciclo 1 no debe contarse.
        $f = ProyectoFase::forceCreate(['proyecto_id' => $this->p['p1']->id, 'orden' => 1, 'nombre' => 'Diagnóstico', 'peso' => 100,
            'fecha_inicio' => now()->subMonth(), 'fecha_fin' => now()->addMonth(), 'estado' => 'reabierta', 'ciclo_actual' => 2]);
        $c1 = $this->u['c1'];
        $this->e['ciclo_anterior'] = $this->entregable($this->p['p1'], $f, 'Del ciclo anterior', 1, 'pendiente', -10, [$c1]);
        $this->e['vencido'] = $this->entregable($this->p['p1'], $f, 'Informe vencido', 2, 'pendiente', -3, [$c1]);
        $this->e['por_vencer'] = $this->entregable($this->p['p1'], $f, 'Informe por vencer', 2, 'observado', 2, [$c1]);
        $this->e['lejano'] = $this->entregable($this->p['p1'], $f, 'Informe lejano', 2, 'pendiente', 30, [$c1]);
        $this->e['revision'] = $this->entregable($this->p['p1'], $f, 'Informe en revisión', 2, 'revision', -1, [$c1]);
        $this->e['no_asignado'] = $this->entregable($this->p['p1'], $f, 'De otro consultor', 2, 'pendiente', -2, []);
        $this->e['papelera'] = $this->entregable($this->p['p1'], $f, 'En la Papelera', 2, 'pendiente', -1, [$c1]);
        $this->e['papelera']->delete();

        // Proyecto ajeno con un vencido (el consultor 1 no debe verlo).
        $f2 = ProyectoFase::forceCreate(['proyecto_id' => $this->p['p2']->id, 'orden' => 1, 'nombre' => 'Diagnóstico', 'peso' => 100,
            'fecha_inicio' => now()->subMonth(), 'fecha_fin' => now()->addMonth(), 'estado' => 'en_curso', 'ciclo_actual' => 1]);
        $this->e['ajeno'] = $this->entregable($this->p['p2'], $f2, 'Vencido ajeno', 1, 'pendiente', -4, [$this->u['c2']]);

        CronogramaActividad::forceCreate(['proyecto_id' => $this->p['p1']->id, 'proyecto_fase_id' => $f->id, 'nombre' => 'Trabajo de campo',
            'fecha_inicio' => now()->subDays(20), 'fecha_fin' => now()->subDays(5), 'avance' => 40, 'responsable_id' => $c1->id, 'orden' => 1]);
        $acta = Acta::forceCreate(['proyecto_id' => $this->p['p1']->id, 'tipo' => 'reunion', 'numero' => 1, 'codigo' => 'ACT-001',
            'fecha' => now()->subMonthNoOverflow()->startOfMonth()->addDays(9), 'modalidad' => 'virtual']);
        ActaAcuerdo::forceCreate(['acta_id' => $acta->id, 'descripcion' => 'Enviar la base de datos', 'responsable_id' => $c1->id,
            'fecha_compromiso' => now()->subDays(2), 'cumplido' => false, 'orden' => 1]);
        ActaAcuerdo::forceCreate(['acta_id' => $acta->id, 'descripcion' => 'Acuerdo ya cumplido', 'cumplido' => true, 'orden' => 2]);
    }

    private function ids($respuesta, string $clave = 'lista'): array
    {
        return collect($respuesta->json($clave))->pluck('id')->all();
    }

    public function test_consultor_no_ve_proyectos_ajenos_ni_de_la_papelera(): void
    {
        $h = $this->token($this->u['c1'], 'consultor');
        $indice = $this->pedir('asistente/indice', $h)->assertOk();
        $this->assertSame([$this->p['p1']->id], $this->ids($indice, 'proyectos'));

        $this->pedir('asistente/proyectos/'.$this->p['p2']->id.'/contexto', $h)->assertNotFound();
        $this->pedir('asistente/listas/vencimientos?proyecto_id='.$this->p['p2']->id, $h)->assertNotFound();
        $this->pedir('asistente/listas/vencimientos?hasta='.now()->addDays(60)->toDateString(), $h)->assertOk()
            ->assertJsonMissing(['titulo' => 'Vencido ajeno']);
        // Usuarios visibles: solo los de su proyecto, nunca el superadministrador.
        $usuarios = $this->ids($indice, 'usuarios');
        $this->assertContains($this->u['jefe']->id, $usuarios);
        $this->assertNotContains($this->u['c2']->id, $usuarios);
        $this->assertNotContains($this->u['super']->id, $usuarios);
        $this->pedir('asistente/personas/usuario/'.$this->u['c2']->id, $h)->assertNotFound();
    }

    public function test_no_cuenta_ciclos_anteriores_ni_la_papelera(): void
    {
        $h = $this->token($this->u['jefe'], 'jefe');
        $r = $this->pedir('asistente/listas/vencimientos?hasta='.now()->addDays(60)->toDateString(), $h)->assertOk();
        $ids = $this->ids($r);
        $this->assertNotContains($this->e['ciclo_anterior']->id, $ids);
        $this->assertNotContains($this->e['papelera']->id, $ids);
        $this->assertContains($this->e['no_asignado']->id, $ids);
        $this->assertContains($this->e['ajeno']->id, $ids);

        $ficha = $this->pedir('asistente/proyectos/'.$this->p['p1']->id.'/contexto', $h)->assertOk();
        $porEstado = collect($ficha->json('entregables'))->pluck('total', 'estado');
        // Ciclo 2: vencido, lejano y no asignado pendientes (sin el del ciclo 1 ni el de la Papelera).
        $this->assertSame(3, $porEstado['pendiente']);
        $this->assertSame(1, $porEstado['observado']);
        $this->assertSame(1, $porEstado['revision']);
    }

    public function test_vencidos_y_por_vencer(): void
    {
        $c1 = $this->token($this->u['c1'], 'consultor');
        $r = $this->pedir('asistente/resumen', $c1)->assertOk();
        $this->assertSame(1, $r->json('entregables.vencidos'));   // solo el suyo, del ciclo vigente
        $this->assertSame(1, $r->json('entregables.por_vencer')); // dentro de semaforo.ambar_dias (5)
        $this->assertNull($r->json('revision'));
        $this->assertSame(1, $r->json('actividades.atrasadas'));
        $this->assertSame(1, $r->json('acuerdos.vencidos'));

        // Por defecto: lo vencido y hasta hoy + dias de aviso; el lejano no entra.
        $lista = $this->pedir('asistente/listas/vencimientos', $c1)->assertOk();
        $this->assertEqualsCanonicalizing([$this->e['vencido']->id, $this->e['por_vencer']->id], $this->ids($lista));
        $this->assertSame(1, $lista->json('vencidos'));
        // Con periodo se respeta el rango pedido.
        $rango = $this->pedir('asistente/listas/vencimientos?desde='.now()->toDateString().'&hasta='.now()->addDays(40)->toDateString(), $c1)->assertOk();
        $this->assertEqualsCanonicalizing([$this->e['por_vencer']->id, $this->e['lejano']->id], $this->ids($rango));

        $jefe = $this->token($this->u['jefe'], 'jefe');
        $rj = $this->pedir('asistente/resumen', $jefe)->assertOk();
        $this->assertSame(3, $rj->json('entregables.vencidos')); // vencido, no asignado y el del otro proyecto
        $this->assertSame(1, $rj->json('revision.total'));
        $rev = $this->pedir('asistente/listas/revision', $jefe)->assertOk();
        $this->assertSame($this->e['revision']->id, $rev->json('lista.0.id'));
        $this->assertSame('pendiente', $rev->json('lista.0.conflicto'));
    }

    public function test_acuerdos_y_periodo(): void
    {
        $h = $this->token($this->u['jefe'], 'jefe');
        $mesPasado = now()->subMonthNoOverflow();
        $r = $this->pedir('asistente/listas/acuerdos?modo=pendientes&desde='.$mesPasado->copy()->startOfMonth()->toDateString()
            .'&hasta='.$mesPasado->copy()->endOfMonth()->toDateString(), $h)->assertOk();
        $this->assertSame(1, $r->json('total'));
        $this->assertSame('Enviar la base de datos', $r->json('lista.0.descripcion'));
        $this->assertTrue($r->json('lista.0.vencido'));
        $ultima = $this->pedir('asistente/listas/acuerdos?modo=ultima', $h)->assertOk();
        $this->assertSame('ACT-001', $ultima->json('acta.codigo'));
        $this->assertSame(2, $ultima->json('total'));
    }

    public function test_aprendizaje_de_alias(): void
    {
        $h = $this->token($this->u['c1'], 'consultor');
        $bitacora = RegistroActividad::count();

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/asistente/alias', ['termino' => '¿Agua de Riego?', 'tipo' => 'proyecto', 'id' => $this->p['p1']->id], $h)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/asistente/alias', ['termino' => 'agua de riego', 'tipo' => 'proyecto', 'id' => $this->p['p1']->id], $h)->assertOk()
            ->assertJson(['termino' => 'agua de riego', 'usos' => 2]);
        $this->assertSame(1, AsistenteAlias::count());
        $alias = AsistenteAlias::first();
        $this->assertSame($this->u['c1']->id, $alias->created_by);
        // No llena la bitacora.
        $this->assertSame($bitacora, RegistroActividad::count());

        // No aprende hacia registros que no puede ver.
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/asistente/alias', ['termino' => 'ajeno', 'tipo' => 'proyecto', 'id' => $this->p['p2']->id], $h)->assertNotFound();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/asistente/alias', ['termino' => 'x', 'tipo' => 'proyecto', 'id' => $this->p['p1']->id], $h)->assertStatus(422);

        $this->pedir('asistente/alias', $h)->assertOk()->assertJsonFragment(['termino' => 'agua de riego', 'tipo' => 'proyecto', 'id' => $this->p['p1']->id, 'usos' => 2]);
    }

    public function test_administrador_ve_todo_menos_el_superadministrador(): void
    {
        $h = $this->token($this->u['admin'], 'administrador');
        $indice = $this->pedir('asistente/indice', $h)->assertOk();
        $this->assertEqualsCanonicalizing([$this->p['p1']->id, $this->p['p2']->id], $this->ids($indice, 'proyectos'));
        $this->assertNotContains($this->u['super']->id, $this->ids($indice, 'usuarios'));
        $this->pedir('asistente/personas/usuario/'.$this->u['super']->id, $h)->assertNotFound();

        $cst = $this->pedir('asistente/listas/constancias?codigo=CST-2026-9999', $h)->assertOk();
        $this->assertFalse($cst->json('encontrada'));
        $this->pedir('asistente/listas/inexistente', $h)->assertNotFound();
    }
}
