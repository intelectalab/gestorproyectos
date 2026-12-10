<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Acuerdo de un acta. Sus cambios se registran en el historial del acta. */
class ActaAcuerdo extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'acta_acuerdos';

    protected $fillable = ['acta_id', 'descripcion', 'responsable_id', 'responsable_nombre', 'fecha_compromiso', 'cumplido', 'actividad_id', 'orden'];

    protected function casts(): array
    {
        return ['fecha_compromiso' => 'date', 'cumplido' => 'boolean', 'orden' => 'integer'];
    }

    public function acta(): BelongsTo
    {
        return $this->belongsTo(Acta::class, 'acta_id')->withTrashed();
    }

    public function responsable(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responsable_id')->withTrashed();
    }

    public function actividad(): BelongsTo
    {
        return $this->belongsTo(CronogramaActividad::class, 'actividad_id')->withTrashed();
    }
}
