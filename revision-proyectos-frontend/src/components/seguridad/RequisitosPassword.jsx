import { Check, Circle } from 'lucide-react'

const POR_DEFECTO = { longitud: 10, mayusculas: true, numeros: true, simbolos: true, historial: 0 }

/** Lista de requisitos de la politica vigente, marcando los que ya cumple la contrasena escrita. */
export default function RequisitosPassword({ politica, valor = '' }) {
  const p = { ...POR_DEFECTO, ...(politica || {}) }
  const reglas = [
    [`Al menos ${p.longitud} caracteres`, valor.length >= p.longitud],
    p.mayusculas && ['Una letra mayúscula y una minúscula', /[A-Z]/.test(valor) && /[a-z]/.test(valor)],
    p.numeros && ['Al menos un número', /\d/.test(valor)],
    p.simbolos && ['Al menos un símbolo (# $ % & * . -)', /[^A-Za-z0-9]/.test(valor)],
  ].filter(Boolean)

  return (
    <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60">
      <ul className="grid gap-1">
        {reglas.map(([texto, ok]) => (
          <li key={texto} className={`flex items-center gap-2 text-xs ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
            {ok ? <Check className="size-3.5" /> : <Circle className="size-3.5" />}
            {texto}
          </li>
        ))}
      </ul>
      {p.historial > 0 && (
        <p className="mt-1.5 text-xs text-slate-400">No puede repetir ninguna de sus últimas {p.historial} contraseñas.</p>
      )}
    </div>
  )
}
