#!/usr/bin/env bash
# Respaldo diario de REVISION DE PROYECTOS: base de datos y archivos subidos
# (CV, documentos, adjuntos, evidencias, logo). Lo ejecuta el cron como root.
#
#   DESTINO  carpeta de respaldos   (por defecto /var/backups/revision-proyectos)
#   DIAS     dias que se conservan  (por defecto 14)
#
# Restaurar (ver la guia, seccion "Respaldos"):
#   gunzip -c bd-AAAAMMDD-HHMM.sql.gz | mysql -u root -p revision_proyectos
#   tar -xzf archivos-AAAAMMDD-HHMM.tar.gz -C /var/www/revision-proyectos/revision-proyectos-backend
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACK="$RAIZ/revision-proyectos-backend"
DESTINO="${DESTINO:-/var/backups/revision-proyectos}"
DIAS="${DIAS:-14}"
FECHA="$(date +%Y%m%d-%H%M)"

# Datos de conexion desde el .env del backend
valor() { grep "^$1=" "$BACK/.env" | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
DB_HOST="$(valor DB_HOST)"; DB_PORT="$(valor DB_PORT)"
DB_DATABASE="$(valor DB_DATABASE)"; DB_USERNAME="$(valor DB_USERNAME)"; DB_PASSWORD="$(valor DB_PASSWORD)"

mkdir -p "$DESTINO"
chmod 700 "$DESTINO"

# La contrasena va en un archivo temporal, no en la linea de comandos (no se ve con ps).
CREDENCIALES="$(mktemp)"
trap 'rm -f "$CREDENCIALES"' EXIT
chmod 600 "$CREDENCIALES"
printf '[client]\nuser=%s\npassword=%s\nhost=%s\nport=%s\n' "$DB_USERNAME" "$DB_PASSWORD" "${DB_HOST:-127.0.0.1}" "${DB_PORT:-3306}" > "$CREDENCIALES"

echo "[$(date '+%F %T')] Respaldo de la base $DB_DATABASE"
mysqldump --defaults-extra-file="$CREDENCIALES" --single-transaction --routines --triggers --no-tablespaces \
  --default-character-set=utf8mb4 "$DB_DATABASE" | gzip -9 > "$DESTINO/bd-$FECHA.sql.gz"

echo "[$(date '+%F %T')] Respaldo de archivos subidos"
tar -czf "$DESTINO/archivos-$FECHA.tar.gz" -C "$BACK" storage/app/private

find "$DESTINO" -name 'bd-*.sql.gz' -mtime +"$DIAS" -delete
find "$DESTINO" -name 'archivos-*.tar.gz' -mtime +"$DIAS" -delete
echo "[$(date '+%F %T')] Listo: $(du -sh "$DESTINO" | cut -f1) en $DESTINO"
