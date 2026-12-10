<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * RUC peruano: 11 digitos, prefijo valido (10, 15, 16, 17, 20) y digito
 * verificador correcto segun el algoritmo de SUNAT (modulo 11).
 */
class RucValido implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $ruc = (string) $value;

        if (! preg_match('/^\d{11}$/', $ruc)) {
            $fail('El RUC debe tener exactamente 11 dígitos.');

            return;
        }

        if (! in_array(substr($ruc, 0, 2), ['10', '15', '16', '17', '20'], true)) {
            $fail('El RUC debe empezar con 10, 15, 16, 17 o 20.');

            return;
        }

        $pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
        $suma = 0;
        foreach ($pesos as $i => $peso) {
            $suma += (int) $ruc[$i] * $peso;
        }
        $verificador = 11 - ($suma % 11);
        $verificador = $verificador === 10 ? 0 : ($verificador === 11 ? 1 : $verificador);

        if ($verificador !== (int) $ruc[10]) {
            $fail('El RUC no es válido: el dígito verificador no coincide. Revise que esté bien escrito.');
        }
    }
}
