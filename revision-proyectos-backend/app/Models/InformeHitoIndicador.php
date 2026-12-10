<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Copia de un indicador al presentar el informe de hito: meta y valor logrado de ese
 * momento. Si el informe se vuelve a presentar, la copia anterior pasa a la Papelera
 * (borrado logico) y se crea otra.
 */
class InformeHitoIndicador extends Model
{
    use RegistraEliminador, SoftDeletes;

    protected $table = 'informe_hito_indicadores';

    protected $fillable = ['informe_hito_id', 'indicador_id', 'linea_base', 'meta', 'logrado', 'cumplimiento', 'comentario'];

    protected function casts(): array
    {
        return ['linea_base' => 'float', 'meta' => 'float', 'logrado' => 'float', 'cumplimiento' => 'float'];
    }

    public function informe(): BelongsTo
    {
        return $this->belongsTo(InformeHito::class, 'informe_hito_id');
    }

    public function indicador(): BelongsTo
    {
        return $this->belongsTo(Indicador::class, 'indicador_id')->withTrashed();
    }
}
