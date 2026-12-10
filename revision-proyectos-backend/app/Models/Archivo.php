<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Archivo subido. Al quitarlo pasa a la Papelera; el archivo fisico se conserva.
 */
class Archivo extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'archivos';

    protected string $moduloActividad = 'archivos';
    protected string $tipoActividad = 'el archivo';

    /** Nombre legible de cada categoria (Papelera e historial). */
    public const CATEGORIAS = ['cv' => 'Currículum', 'documento' => 'Documento de proyecto', 'adjunto' => 'Adjunto de entregable', 'evidencia' => 'Evidencia de indicador', 'cronograma' => 'Cronograma adjunto', 'resultado' => 'Evidencia de resultado'];

    protected $fillable = [
        'archivable_type', 'archivable_id', 'categoria', 'nombre_original', 'ruta', 'extension', 'mime', 'tamano', 'sha256', 'version',
    ];

    protected function casts(): array
    {
        return ['tamano' => 'integer', 'version' => 'integer'];
    }

    public function archivable(): MorphTo
    {
        return $this->morphTo()->withTrashed();
    }

    public function descargas(): HasMany
    {
        return $this->hasMany(ArchivoDescarga::class, 'archivo_id');
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        $categoria = self::CATEGORIAS[$this->categoria] ?? $this->categoria;
        $duenio = $this->archivable?->nombre_completo ?? $this->archivable?->razon_social
            ?? ($this->archivable && method_exists($this->archivable, 'descripcionActividad') ? $this->archivable->descripcionActividad() : null);

        return $this->nombre_original.' ('.$categoria.($duenio ? ' de '.$duenio : '').', v'.$this->version.')';
    }

    /** Un archivo no se restaura si su dueno esta en la Papelera. */
    public function validarRestauracion(): ?string
    {
        $duenio = $this->archivable;
        if ($duenio && method_exists($duenio, 'trashed') && $duenio->trashed()) {
            return 'Primero restaure el registro al que pertenece este archivo.';
        }

        return null;
    }

    /** Datos para el frontend (sin la ruta interna). */
    public function resumen(): array
    {
        return [
            'id' => $this->id,
            'nombre' => $this->nombre_original,
            'extension' => strtoupper($this->extension),
            'tamano' => $this->tamano,
            'version' => $this->version,
            'sha256' => $this->sha256,
            'subido_por' => $this->autor?->nombre_completo,
            'subido_at' => $this->created_at?->format('Y-m-d H:i:s'),
        ];
    }
}
