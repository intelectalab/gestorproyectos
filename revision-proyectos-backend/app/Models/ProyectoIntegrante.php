<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Persona asignada a un proyecto como jefe o consultor. */
class ProyectoIntegrante extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'proyecto_integrantes';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'el integrante';

    public string $textoEliminar = 'Retiró del equipo a';

    /** Cargo => [tipo, clave de etiqueta]. */
    public const CARGOS = [
        'jefe_principal' => ['jefe', 'cargo.jefe_principal'],
        'co_jefe' => ['jefe', 'cargo.co_jefe'],
        'consultor_principal' => ['consultor', 'cargo.consultor_principal'],
        'co_consultor' => ['consultor', 'cargo.co_consultor'],
    ];

    protected $fillable = ['proyecto_id', 'user_id', 'tipo', 'cargo', 'desde', 'hasta'];

    protected function casts(): array
    {
        return ['desde' => 'date', 'hasta' => 'date'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function declaracion(): HasOne
    {
        return $this->hasOne(DeclaracionConflicto::class, 'proyecto_integrante_id');
    }

    public static function nombreCargo(string $cargo): string
    {
        return etiqueta(self::CARGOS[$cargo][1] ?? '', 'singular', $cargo);
    }

    public function descripcionActividad(): string
    {
        return ($this->usuario?->nombre_completo ?? $this->user_id).' ('.self::nombreCargo($this->cargo).') en '.($this->proyecto?->codigo ?? '');
    }

    public function validarRestauracion(): ?string
    {
        return $this->proyecto?->trashed() ? 'Primero restaure el proyecto '.$this->proyecto->codigo.'.' : null;
    }
}
