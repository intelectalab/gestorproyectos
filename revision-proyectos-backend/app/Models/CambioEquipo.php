<?php

namespace App\Models;

use App\Traits\RegistraEliminador;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Solicitud de cambio de equipo (alta, baja, reemplazo o cambio de cargo).
 * La pide el jefe principal y la resuelve el administrador; los cambios que hace
 * el administrador directamente quedan registrados como ya aprobados.
 * No se edita: queda como historial. La actividad se registra desde el controlador.
 */
class CambioEquipo extends Model
{
    use RegistraEliminador, SerializaFechas, SoftDeletes;

    protected $table = 'cambios_equipo';

    public const TIPOS = ['alta' => 'Alta', 'baja' => 'Baja', 'reemplazo' => 'Reemplazo', 'cambio_cargo' => 'Cambio de cargo'];

    public const ESTADOS = ['pendiente' => 'Pendiente', 'aprobado' => 'Aprobado', 'rechazado' => 'Rechazado', 'anulado' => 'Anulado'];

    protected $fillable = [
        'proyecto_id', 'tipo', 'user_id', 'reemplaza_user_id', 'cargo', 'fecha_efectiva', 'motivo',
        'estado', 'resuelto_por', 'resuelto_at', 'comentario', 'created_by',
    ];

    protected function casts(): array
    {
        return ['fecha_efectiva' => 'date', 'resuelto_at' => 'datetime'];
    }

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id')->withTrashed();
    }

    public function reemplazado(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reemplaza_user_id')->withTrashed();
    }

    public function solicitante(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    public function resolutor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resuelto_por')->withTrashed();
    }

    /** "Alta de Ana Quispe como co-consultor" para avisos y bitacora. */
    public function descripcion(): string
    {
        $persona = $this->usuario?->nombre_completo ?? '';
        $cargo = $this->cargo ? mb_strtolower(ProyectoIntegrante::nombreCargo($this->cargo)) : '';

        return match ($this->tipo) {
            'alta' => "alta de {$persona} como {$cargo}",
            'baja' => "baja de {$persona}",
            'reemplazo' => "reemplazo de ".($this->reemplazado?->nombre_completo ?? '')." por {$persona} como {$cargo}",
            'cambio_cargo' => "cambio de cargo de {$persona} a {$cargo}",
            default => $this->tipo,
        };
    }
}
