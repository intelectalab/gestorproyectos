#!/usr/bin/env bash
# Despliegue de REVISION DE PROYECTOS en el VPS (primera vez y cada actualizacion).
#
# Uso (como el usuario dueno del repositorio, no como root):
#   bash /var/www/revision-proyectos/deploy/desplegar.sh            # rama main
#   RAMA=otra bash deploy/desplegar.sh                               # otra rama
#   MIGRAR=1 bash deploy/desplegar.sh                                # aplica migraciones con artisan
#
# Cambios de base de datos: el procedimiento normal es ejecutar antes en MySQL
# docs/ACTUALIZACION_BD_WORKBENCH.sql (repetible; tambien registra las migraciones).
# Si quedan migraciones pendientes, el script se detiene y lo indica.
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACK="$RAIZ/revision-proyectos-backend"
FRONT="$RAIZ/revision-proyectos-frontend"
RAMA="${RAMA:-main}"
PHP_FPM="${PHP_FPM:-php8.4-fpm}"
# Version de PHP explicita: en un VPS con varias versiones, "php" puede ser otra (8.3).
PHP="${PHP:-php8.4}"
COMPOSER="${COMPOSER:-$(command -v composer || true)}"
USUARIO_WEB="${USUARIO_WEB:-www-data}"

paso() { printf '\n\033[1;34m==> %s\033[0m\n' "$1"; }
fallo() { printf '\n\033[1;31mERROR: %s\033[0m\n' "$1" >&2; exit 1; }

# ------------------------------------------------------------------ revisiones
paso "Revisando requisitos"
[ "$(id -u)" -ne 0 ] || fallo "No ejecute este script como root; use el usuario dueño del repositorio (usa sudo solo donde hace falta)."
for programa in git "$PHP" "$COMPOSER" npm; do
  command -v "$programa" > /dev/null || fallo "Falta '$programa' en el servidor."
done
[ -f "$BACK/.env" ] || fallo "No existe $BACK/.env. Copie deploy/env/backend.env.production y complételo (guía, paso 5)."
grep -q '^APP_KEY=base64:' "$BACK/.env" || fallo "APP_KEY está vacía. Ejecute una sola vez: cd $BACK && $PHP artisan key:generate"
grep -q '^APP_DEBUG=false' "$BACK/.env" || fallo "En producción APP_DEBUG debe ser false (muestra detalles internos en los errores)."
grep -q '^APP_ENV=production' "$BACK/.env" || fallo "En producción APP_ENV debe ser production."

# ------------------------------------------------------------------ codigo
paso "Descargando la rama $RAMA"
cd "$RAIZ"
git fetch --prune origin
git checkout "$RAMA"
git pull --ff-only origin "$RAMA"
VERSION="$(git log -1 --format='%h %s')"

# Durante la actualizacion la API responde "en mantenimiento" (503) y el sistema lo avisa.
cd "$BACK"
"$PHP" artisan down --retry=15 > /dev/null 2>&1 || true
trap 'cd "$BACK" && "$PHP" artisan up > /dev/null 2>&1 || true' EXIT

# ------------------------------------------------------------------ backend
paso "Instalando dependencias del backend"
"$PHP" "$COMPOSER" install --no-dev --optimize-autoloader --no-interaction --no-progress

paso "Revisando la base de datos"
if [ "${MIGRAR:-0}" = "1" ]; then
  "$PHP" artisan migrate --force
else
  # Cada migracion pendiente aparece con el estado "Pending" (con mayuscula); si no hay,
  # dice "No pending migrations". El codigo de salida es 0 en ambos casos.
  PENDIENTES="$("$PHP" artisan migrate:status --pending --no-ansi 2>&1 || true)"
  if echo "$PENDIENTES" | grep -q 'Pending'; then
    echo "$PENDIENTES"
    fallo "Hay migraciones pendientes. Ejecute en MySQL docs/ACTUALIZACION_BD_WORKBENCH.sql y vuelva a desplegar (o use MIGRAR=1)."
  fi
  echo "La base está al día."
fi

paso "Preparando cachés de Laravel"
"$PHP" artisan optimize:clear > /dev/null
"$PHP" artisan optimize

paso "Permisos de storage y bootstrap/cache"
# Rutas absolutas: si el usuario solo tiene sudo para estos comandos, la regla de sudoers las nombra tal cual.
sudo chgrp -R "$USUARIO_WEB" "$BACK/storage" "$BACK/bootstrap/cache"
sudo chmod -R ug+rwX "$BACK/storage" "$BACK/bootstrap/cache"
sudo find "$BACK/storage" "$BACK/bootstrap/cache" -type d -exec chmod g+s {} +

# ------------------------------------------------------------------ frontend
paso "Compilando el frontend"
cd "$FRONT"
[ -f .env.production ] || fallo "Falta $FRONT/.env.production (VITE_API_URL=/api)."
npm ci --no-audit --no-fund
# Se compila aparte y se reemplaza al final: el sitio no queda a medias mientras compila.
npx vite build --outDir dist-nuevo --emptyOutDir
rm -rf dist-anterior
if [ -d dist ]; then mv dist dist-anterior; fi
mv dist-nuevo dist
rm -rf dist-anterior

# ------------------------------------------------------------------ servicios
paso "Recargando PHP-FPM (código nuevo en OPcache)"
sudo systemctl reload "$PHP_FPM"

cd "$BACK"
"$PHP" artisan up
trap - EXIT

paso "Listo"
echo "Versión desplegada: $VERSION"
echo "Revise: https://$(grep '^APP_URL=' .env | cut -d/ -f3)/"
