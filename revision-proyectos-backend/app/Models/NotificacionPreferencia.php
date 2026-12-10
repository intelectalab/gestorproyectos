<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;

/** Si una persona quiere (o no) recibir por correo un tipo de notificacion. */
class NotificacionPreferencia extends Model
{
    use SerializaFechas;

    protected $table = 'notificacion_preferencias';

    protected $fillable = ['user_id', 'tipo', 'por_correo'];

    protected function casts(): array
    {
        return ['por_correo' => 'boolean'];
    }
}
