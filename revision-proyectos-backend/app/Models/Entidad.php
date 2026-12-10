<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Entidad extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'entidades';

    protected string $moduloActividad = 'entidades';
    protected string $tipoActividad = 'la entidad';

    protected $fillable = [
        'tipo_entidad_id',
        'ruc',
        'razon_social',
        'nombre_comercial',
        'sector_id',
        'direccion',
        'distrito_id',
        'telefono',
        'email',
        'pagina_web',
        'observaciones',
        'activo',
    ];

    protected function casts(): array
    {
        return ['activo' => 'boolean'];
    }

    public function tipo(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_entidad_id')->withTrashed();
    }

    public function sector(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'sector_id')->withTrashed();
    }

    public function distrito(): BelongsTo
    {
        return $this->belongsTo(Distrito::class, 'distrito_id');
    }

    public function contactos(): HasMany
    {
        return $this->hasMany(EntidadContacto::class, 'entidad_id');
    }

    public function contactoPrincipal(): HasOne
    {
        return $this->hasOne(EntidadContacto::class, 'entidad_id')->where('es_principal', true);
    }

    public function descripcionActividad(): string
    {
        return $this->razon_social.' (RUC '.$this->ruc.')';
    }
}
