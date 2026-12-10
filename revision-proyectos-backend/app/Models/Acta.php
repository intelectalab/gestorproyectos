<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Acta de reunion de monitoreo de un proyecto. */
class Acta extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'actas';

    protected string $moduloActividad = 'actas';
    protected string $tipoActividad = 'el acta';

    public const MODALIDADES = ['presencial' => 'Presencial', 'virtual' => 'Virtual', 'mixta' => 'Mixta'];

    /** Tipos de acta: la visita de campo requiere el modulo opcional "visitas". */
    public const TIPOS = ['reunion' => 'Reunión', 'visita' => 'Visita de campo'];

    public const TIPOS_VISITA = ['programada' => 'Programada', 'sin_aviso' => 'Sin aviso'];

    /** Prefijo del codigo por tipo: ACT-001 / VIS-001. */
    public const PREFIJOS = ['reunion' => 'ACT', 'visita' => 'VIS'];

    protected $fillable = [
        'proyecto_id', 'tipo', 'tipo_visita', 'numero', 'codigo', 'fecha', 'hora_inicio', 'hora_fin', 'modalidad', 'lugar', 'agenda', 'desarrollo',
    ];

    protected function casts(): array
    {
        return ['fecha' => 'date', 'numero' => 'integer'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function participantes(): HasMany
    {
        return $this->hasMany(ActaParticipante::class, 'acta_id')->orderBy('id');
    }

    /** Fotos de la visita de campo (archivos de categoria foto_visita). */
    public function fotos(): MorphMany
    {
        return $this->morphMany(Archivo::class, 'archivable')->where('categoria', 'foto_visita')->orderBy('id');
    }

    public function acuerdos(): HasMany
    {
        return $this->hasMany(ActaAcuerdo::class, 'acta_id')->orderBy('orden')->orderBy('id');
    }

    public function descripcionActividad(): string
    {
        return $this->codigo.' del '.$this->fecha?->format('d/m/Y').' ('.($this->proyecto?->codigo ?? '').')';
    }

    public function validarRestauracion(): ?string
    {
        return $this->proyecto?->trashed() ? 'Primero restaure el proyecto '.$this->proyecto->codigo.'.' : null;
    }
}
