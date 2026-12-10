<?php

namespace App\Models;

use App\Traits\RegistraActividad;
use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** Documento general de un proyecto. Sus versiones estan en la tabla archivos. */
class ProyectoDocumento extends Model
{
    use RegistraActividad, SerializaFechas, SoftDeletes;

    protected $table = 'proyecto_documentos';

    protected string $moduloActividad = 'proyectos';
    protected string $tipoActividad = 'el documento';

    /** Nivel de acceso: confidencial solo lo ven el administrador y el jefe principal. */
    public const NIVELES = ['publico' => 'Público', 'interno' => 'Interno', 'confidencial' => 'Confidencial'];

    /** Documentos que exige el paso a "En ejecucion" (el de etica, solo si aplica). */
    public const OBLIGATORIOS = [
        'confidencialidad' => 'Acuerdo de confidencialidad',
        'propiedad_intelectual' => 'Acta de propiedad intelectual',
        'etica' => 'Constancia del comité de ética',
    ];

    protected $fillable = ['proyecto_id', 'tipo_documento_id', 'obligatorio_tipo', 'nivel', 'nombre', 'descripcion'];

    public function proyecto(): BelongsTo
    {
        return $this->belongsTo(Proyecto::class, 'proyecto_id')->withTrashed();
    }

    public function tipo(): BelongsTo
    {
        return $this->belongsTo(CatalogoItem::class, 'tipo_documento_id')->withTrashed();
    }

    public function descripcionActividad(): string
    {
        return $this->nombre.' de '.($this->proyecto?->codigo ?? '');
    }

    public function validarRestauracion(): ?string
    {
        return $this->proyecto?->trashed() ? 'Primero restaure el proyecto '.$this->proyecto->codigo.'.' : null;
    }
}
