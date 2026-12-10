<?php

namespace App\Services\Demo;

use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * Archivos de ejemplo para la demostracion: PDF pequenos (dompdf) y fotos JPG (GD).
 * Se crean en una carpeta temporal y se "suben" por la peticion interna como si
 * vinieran del navegador. Al terminar, la carpeta temporal se borra.
 */
class ArchivosDemo
{
    private string $carpeta;

    /** @var string[] */
    private array $creados = [];

    public function __construct()
    {
        $this->carpeta = rtrim(sys_get_temp_dir(), '\\/').DIRECTORY_SEPARATOR.'demo-sembrar-'.Str::random(8);
        if (! is_dir($this->carpeta)) {
            mkdir($this->carpeta, 0700, true);
        }
        // Tambien si el proceso termina por un error fatal.
        register_shutdown_function(fn () => $this->limpiar());
    }

    /**
     * PDF de una o dos paginas con el titulo, el proyecto y unos parrafos.
     * $nombre sin extension: "Plan de trabajo - PIA-2026-0001".
     */
    public function pdf(string $nombre, string $titulo, string $proyecto, array $parrafos = []): UploadedFile
    {
        $e = fn (string $t) => htmlspecialchars($t, ENT_QUOTES, 'UTF-8');
        $cuerpo = '';
        foreach ($parrafos ?: ['Documento de ejemplo generado para la demostración del sistema.'] as $p) {
            $cuerpo .= '<p>'.$e($p).'</p>';
        }
        $html = '<html><head><meta charset="utf-8"><style>'
            .'body{font-family:DejaVu Sans,sans-serif;font-size:11px;color:#222;margin:30px}'
            .'.cab{border-bottom:2px solid #1d4f91;padding-bottom:6px;margin-bottom:18px;color:#1d4f91}'
            .'.cab b{font-size:13px}h1{font-size:17px;margin:0 0 6px}h2{font-size:12px;color:#555;margin:0 0 14px;font-weight:normal}'
            .'p{line-height:1.5;text-align:justify}.pie{position:fixed;bottom:0;font-size:9px;color:#888}'
            .'</style></head><body>'
            .'<div class="cab"><b>EGGP · Escuela de Gobernabilidad y Gestión Pública</b><br>Documento de demostración (datos ficticios)</div>'
            .'<h1>'.$e($titulo).'</h1><h2>'.$e($proyecto).'</h2>'.$cuerpo
            .'<div class="pie">Generado por demo:sembrar. Los nombres, entidades y cifras son ficticios.</div>'
            .'</body></html>';

        $ruta = $this->ruta($nombre, 'pdf');
        file_put_contents($ruta, Pdf::loadHTML($html)->setPaper('a4')->output());

        return $this->subida($ruta, 'application/pdf');
    }

    /** Foto JPG de 800x600 con un degradado y un rotulo (para las visitas de campo). */
    public function foto(string $nombre, string $rotulo, array $color = [46, 125, 50]): UploadedFile
    {
        $ancho = 800;
        $alto = 600;
        $imagen = imagecreatetruecolor($ancho, $alto);
        for ($y = 0; $y < $alto; $y++) {
            $f = $y / $alto;
            $c = imagecolorallocate($imagen, (int) ($color[0] + (200 - $color[0]) * $f), (int) ($color[1] + (220 - $color[1]) * $f), (int) ($color[2] + (180 - $color[2]) * $f));
            imageline($imagen, 0, $y, $ancho, $y, $c);
        }
        $blanco = imagecolorallocate($imagen, 255, 255, 255);
        $negro = imagecolorallocate($imagen, 30, 30, 30);
        imagefilledrectangle($imagen, 0, $alto - 70, $ancho, $alto, $negro);
        imagestring($imagen, 5, 20, $alto - 55, $this->ascii($rotulo), $blanco);
        imagestring($imagen, 3, 20, $alto - 30, 'Foto de demostracion - EGGP', $blanco);

        $ruta = $this->ruta($nombre, 'jpg');
        imagejpeg($imagen, $ruta, 80);
        imagedestroy($imagen);

        return $this->subida($ruta, 'image/jpeg');
    }

    public function limpiar(): void
    {
        foreach ($this->creados as $ruta) {
            @unlink($ruta);
        }
        @rmdir($this->carpeta);
        $this->creados = [];
    }

    private function ruta(string $nombre, string $extension): string
    {
        // Nombre unico en disco; el nombre visible es el original.
        $ruta = $this->carpeta.DIRECTORY_SEPARATOR.Str::random(12).'.'.$extension;
        $this->creados[] = $ruta;
        $this->nombres[$ruta] = $nombre.'.'.$extension;

        return $ruta;
    }

    /** @var array<string, string> */
    private array $nombres = [];

    private function subida(string $ruta, string $mime): UploadedFile
    {
        // test = true: el archivo no viene de un formulario real (is_uploaded_file).
        return new UploadedFile($ruta, $this->nombres[$ruta], $mime, null, true);
    }

    private function ascii(string $texto): string
    {
        return Str::ascii($texto);
    }
}
