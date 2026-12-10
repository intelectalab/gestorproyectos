<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Proyecto extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'proyectos';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'el proyecto';

    /** Estados del proyecto y su nombre visible. */
    public const ESTADOS = [
        'borrador' => 'Borrador',
        'en_ejecucion' => 'En ejecución',
        'suspendido' => 'Suspendido',
        'culminado' => 'Culminado',
        'archivado' => 'Archivado',
    ];

    /** Campos que se pueden mostrar en el portal publico (nunca DNI, correos ni telefonos). */
    public const CAMPOS_PUBLICOS = [
        'codigo_titulo' => 'Código y título',
        'resumen' => 'Resumen',
        'categoria' => 'Categoría',
        'fase_avance' => 'Fase actual y avance',
        'fechas' => 'Fechas de inicio y fin',
        'entidad' => 'Nombre de la entidad',
        'equipo' => 'Nombres del equipo',
        'resultados' => 'Resultados marcados como públicos',
    ];

    protected $fillable = [
        'codigo', 'titulo', 'entidad_id', 'tipo_proyecto_id', 'contacto_principal_id', 'categoria_id', 'area_id', 'linea_investigacion',
        'rubrica_id', 'fecha_inicio', 'fecha_fin', 'resumen', 'descripcion', 'objetivo_general', 'objetivos_especificos',
        'involucra_personas', 'trl_inicial', 'trl_meta', 'trl_actual',
        'estado', 'avance', 'avance_planificado', 'semaforo', 'publicado', 'visibilidad_publica',
    ];

    protected function casts(): array
    {
        return [
            'fecha_inicio' => 'date',
            'fecha_fin' => 'date',
            'avance' => 'float',
            'avance_planificado' => 'float',
            'involucra_personas' => 'boolean',
            'trl_inicial' => 'integer',
            'trl_meta' => 'integer',
            'trl_actual' => 'integer',
            'publicado' => 'boolean',
            'visibilidad_publica' => 'array',
            'linea_base_at' => 'datetime',
        ];
    }

    public function tipoProyecto(): BelongsTo
    {
        return $this->belongsTo(TipoProyecto::class, 'tipo_proyecto_id')->withTrashed();
    }

    public function entidad(): BelongsTo
    {
        return $this->belongsTo(Entidad::class, 'entidad_id')->withTrashed();
    }

    public function contactoPrincipal(): BelongsTo
    {
        return $this->belongsTo(EntidadContacto::class, 'contacto_principal_id')->withTrashed();
    }

    public function categoria(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'categoria_id')->withTrashed();
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'area_id')->withTrashed();
    }

    public function rubrica(): BelongsTo
    {
        return $this->belongsTo(Rubrica::class, 'rubrica_id')->withTrashed();
    }

    public function fases(): HasMany
    {
        return $this->hasMany(ProyectoFase::class, 'proyecto_id')->orderBy('orden');
    }

    public function integrantes(): HasMany
    {
        return $this->hasMany(ProyectoIntegrante::class, 'proyecto_id');
    }

    public function documentos(): HasMany
    {
        return $this->hasMany(ProyectoDocumento::class, 'proyecto_id');
    }

    public function entregables(): HasMany
    {
        return $this->hasMany(Entregable::class, 'proyecto_id');
    }

    public function actividades(): HasMany
    {
        return $this->hasMany(CronogramaActividad::class, 'proyecto_id');
    }

    public function actas(): HasMany
    {
        return $this->hasMany(Acta::class, 'proyecto_id');
    }

    public function indicadores(): HasMany
    {
        return $this->hasMany(Indicador::class, 'proyecto_id');
    }

    public function resultados(): HasMany
    {
        return $this->hasMany(Resultado::class, 'proyecto_id');
    }

    public function constancias(): HasMany
    {
        return $this->hasMany(Constancia::class, 'proyecto_id');
    }

    /** Fase activa (en curso, en revision o reabierta), o la primera no aprobada. */
    public function faseActual(): ?ProyectoFase
    {
        $fases = $this->relationLoaded('fases') ? $this->fases : $this->fases()->get();

        return $fases->first(fn ($f) => $f->esActiva()) ?? $fases->first(fn ($f) => $f->estado !== 'aprobada');
    }

    public function descripcionActividad(): string
    {
        return $this->codigo.' '.mb_strimwidth((string) $this->titulo, 0, 80, '...');
    }

    public function validarRestauracion(): ?string
    {
        if ($this->entidad?->trashed()) {
            return 'Primero restaure la entidad "'.$this->entidad->razon_social.'"; el proyecto pertenece a ella.';
        }

        return null;
    }
}
