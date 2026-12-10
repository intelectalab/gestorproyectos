<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** IP bloqueada desde el Administrador de seguridad. Desbloquear = eliminacion logica (queda el historial). */
class IpBloqueada extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'ip_bloqueadas';

    protected string $moduloActividad = 'seguridad';
    protected string $tipoActividad = 'el bloqueo de IP';

    protected $fillable = ['ip', 'motivo', 'hasta', 'automatico'];

    protected function casts(): array
    {
        return ['hasta' => 'datetime', 'automatico' => 'boolean'];
    }

    public function creador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->ip;
    }
}
