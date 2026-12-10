{{-- Franjas con el color principal arriba y abajo de cada pagina. $m = margenes de @page en cm: [arriba, lados, abajo]. --}}
@if (! empty($marca['franjas']))
    <div style="position: fixed; top: -{{ $m[0] }}cm; left: -{{ $m[1] }}cm; right: -{{ $m[1] }}cm; height: 0.3cm; background-color: {{ $marca['color'] }};"></div>
    <div style="position: fixed; bottom: -{{ $m[2] }}cm; left: -{{ $m[1] }}cm; right: -{{ $m[1] }}cm; height: 0.18cm; background-color: {{ $marca['color'] }};"></div>
@endif
