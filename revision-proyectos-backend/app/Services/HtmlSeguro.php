<?php

namespace App\Services;

use DOMDocument;
use DOMElement;
use DOMNode;

/**
 * Limpia el HTML que llega del editor de texto: deja solo etiquetas y
 * atributos de una lista permitida. Evita guiones (scripts), estilos y
 * enlaces peligrosos. Las imagenes solo pueden ser data:image o https.
 */
class HtmlSeguro
{
    private const ETIQUETAS = [
        'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li', 'a', 'blockquote',
        'h3', 'h4', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'code', 'pre', 'hr',
    ];

    /** Etiquetas que se eliminan con todo su contenido. */
    private const PELIGROSAS = ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'svg', 'math', 'link', 'meta'];

    public static function limpiar(?string $html): string
    {
        $html = trim((string) $html);
        if ($html === '') {
            return '';
        }

        $doc = new DOMDocument('1.0', 'UTF-8');
        libxml_use_internal_errors(true);
        $doc->loadHTML('<?xml encoding="UTF-8"><div id="raiz">'.$html.'</div>', LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
        libxml_clear_errors();

        $raiz = $doc->getElementById('raiz');
        if (! $raiz) {
            return '';
        }
        self::recorrer($raiz);

        $resultado = '';
        foreach ($raiz->childNodes as $hijo) {
            $resultado .= $doc->saveHTML($hijo);
        }

        return trim($resultado);
    }

    /** Texto plano para historiales y avisos (separa parrafos con un espacio). */
    public static function texto(string $html): string
    {
        $html = preg_replace('#<(br|/p|/li|/h[34]|/blockquote|/td|/th|/tr)\b[^>]*>#i', '$0 ', $html);
        $texto = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim(preg_replace('/\s+/u', ' ', $texto));
    }

    /** true si el HTML no tiene texto ni imagenes (por ejemplo "<p></p>"). */
    public static function estaVacio(string $html): bool
    {
        return trim(html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8'), " \t\n\r\0\x0B\xC2\xA0") === ''
            && ! str_contains($html, '<img');
    }

    private static function recorrer(DOMNode $nodo): void
    {
        foreach (iterator_to_array($nodo->childNodes) as $hijo) {
            if ($hijo->nodeType === XML_COMMENT_NODE) {
                $nodo->removeChild($hijo);
                continue;
            }
            if (! $hijo instanceof DOMElement) {
                continue;
            }

            $etiqueta = strtolower($hijo->nodeName);
            if (in_array($etiqueta, self::PELIGROSAS, true)) {
                $nodo->removeChild($hijo);
                continue;
            }

            self::recorrer($hijo);

            if (! in_array($etiqueta, self::ETIQUETAS, true)) {
                // Etiqueta no permitida: se conserva su contenido, sin la etiqueta.
                while ($hijo->firstChild) {
                    $nodo->insertBefore($hijo->firstChild, $hijo);
                }
                $nodo->removeChild($hijo);
                continue;
            }

            self::limpiarAtributos($hijo, $etiqueta);
            if ($etiqueta === 'img' && ! $hijo->hasAttribute('src')) {
                $nodo->removeChild($hijo);
            }
        }
    }

    private static function limpiarAtributos(DOMElement $el, string $etiqueta): void
    {
        $permitidos = match ($etiqueta) {
            'a' => ['href'],
            'img' => ['src', 'alt'],
            'td', 'th' => ['colspan', 'rowspan'],
            default => [],
        };

        foreach (iterator_to_array($el->attributes) as $atributo) {
            $nombre = strtolower($atributo->nodeName);
            $valor = trim($atributo->nodeValue);
            $valido = in_array($nombre, $permitidos, true) && match ($nombre) {
                'href' => (bool) preg_match('#^(https?://|mailto:)#i', $valor),
                'src' => (bool) preg_match('#^(data:image/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+|https://)#i', $valor),
                'colspan', 'rowspan' => ctype_digit($valor) && (int) $valor <= 20,
                default => true,
            };
            if (! $valido) {
                $el->removeAttribute($atributo->nodeName);
            }
        }

        if ($etiqueta === 'a' && $el->hasAttribute('href')) {
            $el->setAttribute('target', '_blank');
            $el->setAttribute('rel', 'noopener noreferrer');
        }
    }
}
