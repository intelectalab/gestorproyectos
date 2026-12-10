<?php

namespace App\Traits;

use DateTimeInterface;

/**
 * Envia las fechas al frontend en hora de Lima (Y-m-d H:i:s), sin convertir a UTC.
 */
trait SerializaFechas
{
    protected function serializeDate(DateTimeInterface $date): string
    {
        return $date->setTimezone(new \DateTimeZone(config('app.timezone')))->format('Y-m-d H:i:s');
    }
}
