<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Constancia de culminacion de un proyecto (user_id = null) o de un integrante (user_id = persona). */
class Constancia extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'constancias';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'la constancia';

    protected $fillable = [
        'proyecto_id', 'user_id', 'codigo', 'nota_final', 'datos', 'estado', 'emitida_at', 'emitida_por',
        'anulada_at', 'anulada_por', 'motivo_anulacion',
    ];

    protected function casts(): array
    {
        return [
            'nota_final' => 'float',
            'datos' => 'array',
            'emitida_at' => 'datetime',
            'anulada_at' => 'datetime',
        ];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    /** Integrante al que se emitio (null = constancia del proyecto). */
    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function emisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'emitida_por')->withTrashed();
    }

    public function anulador(): BelongsTo
    {
        return $this->belongsTo(User::class, 'anulada_por')->withTrashed();
    }

    /** Direccion publica de verificacion (va en el QR). */
    public function urlVerificacion(): string
    {
        return rtrim(config('app.frontend_url'), '/').'/portal/verificar?codigo='.urlencode($this->codigo);
    }

    public function descripcionActividad(): string
    {
        return $this->codigo.' de '.($this->proyecto?->codigo ?? '');
    }
}
