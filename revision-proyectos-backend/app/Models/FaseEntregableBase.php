<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Entregable que la plantilla pide en una fase. */
class FaseEntregableBase extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'fase_entregables_base';

    protected string $moduloActividad = 'fases';
    protected string $tipoActividad = 'el entregable de plantilla';

    protected $fillable = ['fase_id', 'nombre', 'tipo_entregable_id', 'obligatorio', 'requiere_conformidad', 'solo_si_etica', 'orden'];

    protected function casts(): array
    {
        return ['obligatorio' => 'boolean', 'requiere_conformidad' => 'boolean', 'solo_si_etica' => 'boolean', 'orden' => 'integer'];
    }

    public function fase(): BelongsTo
    {
        return $this->belongsTo(Fase::class, 'fase_id')->withTrashed();
    }

    public function tipo(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_entregable_id')->withTrashed();
    }
}
