<?php

namespace App\Models;

use App\Traits\SerializaFechas;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Alias aprendido por el buscador del asistente: termino normalizado -> proyecto, entidad o usuario.
 *
 * No usa RegistraActividad a proposito: es la memoria del buscador, se escribe en silencio
 * cada vez que alguien elige un resultado y llenaria la bitacora sin aportar nada al negocio.
 * Tampoco tiene borrado logico: no hay pantalla para eliminarlos y los registros en la
 * Papelera no se muestran porque el asistente solo enseña lo que esta en el indice visible.
 */
class AsistenteAlias extends Model
{
    use SerializaFechas;

    protected $table = 'asistente_alias';

    /** Tipos admitidos (se guardan con este nombre corto, no con el nombre de la clase). */
    public const TIPOS = ['proyecto', 'entidad', 'usuario'];

    protected $fillable = ['termino', 'aliasable_type', 'aliasable_id', 'usos', 'created_by'];

    protected function casts(): array
    {
        return ['aliasable_id' => 'integer', 'usos' => 'integer'];
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by')->withTrashed();
    }

    /**
     * Normalizacion igual a la del interprete del frontend: minusculas, sin tildes,
     * sin signos de puntuacion y con los espacios colapsados.
     */
    public static function normalizar(string $texto): string
    {
        $texto = mb_strtolower(trim($texto));
        // Igual que normalize('NFD') + quitar diacriticos del navegador (la ñ queda como n).
        if (class_exists(\Normalizer::class)) {
            $texto = (string) \Normalizer::normalize($texto, \Normalizer::FORM_D);
        }
        $texto = preg_replace('/\p{Mn}+/u', '', $texto);
        $texto = preg_replace('/[¿?¡!.,;:"\'()«»“”]+/u', ' ', $texto);

        return trim(preg_replace('/\s+/u', ' ', $texto));
    }
}
