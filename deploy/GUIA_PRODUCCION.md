# Paso a producción: REVISION DE PROYECTOS en un VPS

Esquema elegido:

- **Un solo dominio.** `https://DOMINIO/` muestra el sistema (React) y `https://DOMINIO/api/` atiende la API (Laravel). No hace falta CORS entre dominios y basta un certificado.
- **Servidor:** Ubuntu 24.04, Nginx, PHP 8.4-FPM y MySQL 8.
- **Código:** se clona desde GitHub y cada actualización se aplica con `deploy/desplegar.sh`.
- **Base de datos:** se crea y se actualiza con `docs/ACTUALIZACION_BD_WORKBENCH.sql` (repetible), igual que en desarrollo.

Archivos de esta carpeta:

| Archivo | Para qué sirve | Dónde va en el VPS |
|---|---|---|
| `nginx/revision-proyectos.conf` | Sitio web (frontend + `/api`) | `/etc/nginx/sites-available/` |
| `php/99-revision-proyectos.ini` | Límites de archivos, memoria, hora de Lima, OPcache | `/etc/php/8.4/fpm/conf.d/` y `/etc/php/8.4/cli/conf.d/` |
| `cron/revision-proyectos` | Tareas programadas y respaldo diario | `/etc/cron.d/` |
| `env/backend.env.production` | Plantilla del `.env` del backend | `revision-proyectos-backend/.env` |
| `desplegar.sh` | Instala o actualiza el sistema | se ejecuta desde el repositorio |
| `respaldo.sh` | Respaldo de la base y de los archivos subidos | lo ejecuta el cron |

En los comandos, reemplace `DOMINIO` por el dominio real (por ejemplo `proyectos.institucion.edu.pe`) y `deploy` por el usuario con el que trabaja en el VPS.

---

## 1. Antes de empezar

- [ ] VPS con Ubuntu 24.04, al menos 2 GB de RAM y 20 GB de disco.
- [ ] Un usuario con `sudo` que no sea root (en esta guía, `deploy`).
- [ ] El dominio apuntando a la IP del VPS (registro DNS tipo A y, si tiene IPv6, AAAA).
- [ ] El repositorio en GitHub, con acceso de lectura desde el VPS (clave SSH de despliegue).
- [ ] Datos del servidor de correo (SMTP) de la institución.

## 2. Paquetes del servidor

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx mysql-server git unzip curl software-properties-common
sudo add-apt-repository -y ppa:ondrej/php
sudo apt install -y php8.4-fpm php8.4-cli php8.4-mysql php8.4-mbstring php8.4-xml php8.4-curl \
  php8.4-zip php8.4-gd php8.4-intl php8.4-bcmath php8.4-opcache
```

Composer:

```bash
curl -sS https://getcomposer.org/installer | php && sudo mv composer.phar /usr/local/bin/composer
```

Node.js 22 (solo se usa para compilar el frontend):

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt install -y nodejs
```

Extensiones que usa el sistema: `gd` (QR y PDF), `zip` y `xml` (Excel), `mbstring`, `intl`, `bcmath`, `curl` y `mysql`.

## 3. Base de datos MySQL 8

```bash
sudo mysql_secure_installation
sudo mysql
```

Dentro de MySQL (cambie la contraseña):

```sql
CREATE DATABASE revision_proyectos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'revision_app'@'localhost' IDENTIFIED BY 'CONTRASENA-SEGURA';
GRANT ALL PRIVILEGES ON revision_proyectos.* TO 'revision_app'@'localhost';
FLUSH PRIVILEGES;
EXIT;
```

Crear las tablas y los datos iniciales con el script repetible, que crea los cambios 001 a 018. Hay dos formas:

- **Desde Workbench**, por un túnel SSH: abrir `docs/ACTUALIZACION_BD_WORKBENCH.sql` y ejecutarlo completo.
- **Desde el VPS**, después de clonar el repositorio en el paso 4:

```bash
mysql -u revision_app -p revision_proyectos < /var/www/revision-proyectos/docs/ACTUALIZACION_BD_WORKBENCH.sql
```

Al final, el script muestra la tabla de verificación: en una base nueva, cada fila debe tener `encontrado` igual a `esperado` (71 tablas, 38 migraciones…).

El script crea el usuario **admin** con la contraseña **Cambiar.Inicial2026**. El sistema obliga a cambiarla en el primer ingreso.

## 4. Código

```bash
sudo mkdir -p /var/www/revision-proyectos
sudo chown deploy:www-data /var/www/revision-proyectos
git clone git@github.com:USUARIO/REPOSITORIO.git /var/www/revision-proyectos
```

## 5. Configuración del backend (`.env`)

```bash
cd /var/www/revision-proyectos/revision-proyectos-backend
cp ../deploy/env/backend.env.production .env
nano .env        # completar todo lo marcado con CAMBIAR
composer install --no-dev --optimize-autoloader
php artisan key:generate
chmod 640 .env && sudo chgrp www-data .env
```

**Importante: guarde una copia de `APP_KEY` fuera del servidor.** Esa clave cifra la verificación en dos pasos y las contraseñas guardadas en Configuración (SMTP, consultas). Si se pierde o se cambia, hay que restablecer la verificación en dos pasos de cada usuario y volver a ingresar esas contraseñas.

El frontend no necesita un `.env` en el servidor: `revision-proyectos-frontend/.env.production` ya trae `VITE_API_URL=/api`.

## 6. PHP

```bash
sudo cp /var/www/revision-proyectos/deploy/php/99-revision-proyectos.ini /etc/php/8.4/fpm/conf.d/
sudo cp /var/www/revision-proyectos/deploy/php/99-revision-proyectos.ini /etc/php/8.4/cli/conf.d/
sudo systemctl reload php8.4-fpm
php -i | grep -E 'upload_max_filesize|date.timezone'   # 20M y America/Lima
```

## 7. Primer despliegue

```bash
bash /var/www/revision-proyectos/deploy/desplegar.sh
```

El script hace lo siguiente:

1. Comprueba el `.env` (`APP_ENV=production`, `APP_DEBUG=false`, `APP_KEY`).
2. Descarga la rama `main`.
3. Instala las dependencias del backend.
4. Revisa que no falten migraciones.
5. Arma las cachés de Laravel y ajusta los permisos de `storage`.
6. Compila el frontend en `revision-proyectos-frontend/dist`.
7. Recarga PHP-FPM.

Mientras corre, la API responde "en mantenimiento".

## 8. Nginx

```bash
sudo cp /var/www/revision-proyectos/deploy/nginx/revision-proyectos.conf /etc/nginx/sites-available/revision-proyectos
sudo sed -i 's/DOMINIO/proyectos.institucion.edu.pe/g' /etc/nginx/sites-available/revision-proyectos
sudo ln -s /etc/nginx/sites-available/revision-proyectos /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
```

`nginx -t` todavía falla en este punto, porque el bloque 443 no tiene certificado. Se obtiene en el paso 9.

## 9. Certificado HTTPS (Let's Encrypt)

El bloque del puerto 80 ya responde la comprobación de Let's Encrypt (carpeta `/var/www/letsencrypt`) y envía todo lo demás a HTTPS. Para obtener el certificado, comente con `#` el bloque `server { listen 443 ... }` completo, para que Nginx arranque sin el certificado, y luego:

```bash
sudo mkdir -p /var/www/letsencrypt
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot
sudo certbot certonly --webroot -w /var/www/letsencrypt -d proyectos.institucion.edu.pe \
  --deploy-hook "systemctl reload nginx"
```

Quite los `#` del bloque 443 (las rutas del certificado ya están escritas con el dominio que puso en el paso 8) y recargue:

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run      # la renovación automática ya queda programada
```

## 10. Tareas programadas y respaldos

```bash
sudo cp /var/www/revision-proyectos/deploy/cron/revision-proyectos /etc/cron.d/revision-proyectos
sudo chown root:root /etc/cron.d/revision-proyectos && sudo chmod 644 /etc/cron.d/revision-proyectos
chmod +x /var/www/revision-proyectos/deploy/*.sh
```

Para comprobar las tareas y el respaldo:

```bash
cd /var/www/revision-proyectos/revision-proyectos-backend && sudo -u www-data php artisan schedule:list
sudo /var/www/revision-proyectos/deploy/respaldo.sh && sudo ls -lh /var/backups/revision-proyectos
```

## 11. Firewall

```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

MySQL queda escuchando solo en el propio servidor (127.0.0.1). Para Workbench, use un túnel SSH. **No abra el puerto 3306.**

## 12. Primer ingreso y configuración

1. Entre a `https://DOMINIO/` con **admin / Cambiar.Inicial2026** y cree la contraseña definitiva.
2. **Configuración general:** nombre y datos de la institución, logo, colores, prefijos de código y textos del portal.
3. **Correo de envío:** datos SMTP y "Enviar prueba". Si no se activa aquí, se usa el del `.env`.
4. **Administrador de seguridad:** revise la política de contraseñas, la inactividad y los perfiles que deben usar la verificación en dos pasos (se recomienda el perfil Administrador).
5. **Usuarios:** cree a los administradores, jefes y consultores reales. Luego active su propia verificación en dos pasos en Mi perfil.

## 13. Lista de comprobación

- [ ] `https://DOMINIO/` abre el inicio de sesión con el candado de HTTPS.
- [ ] `https://DOMINIO/api/publico/arranque` responde un JSON (no una página de error).
- [ ] Al recargar en una ruta interna (por ejemplo `/proyectos`) no aparece "404 Not Found" de Nginx.
- [ ] El correo de prueba llega (Configuración > Correo de envío).
- [ ] Se sube un CV de 4 a 5 MB sin error.
- [ ] Un PDF (acta o constancia) y un Excel (reportes) se descargan con su nombre.
- [ ] El QR de una constancia abre `https://DOMINIO/portal/verificar?codigo=...`.
- [ ] `schedule:list` muestra las dos tareas, y existe al menos un respaldo en `/var/backups/revision-proyectos`.
- [ ] `storage/logs/laravel-AAAA-MM-DD.log` no tiene errores después de usar el sistema.

## Actualizaciones

1. En su PC: haga commit y push a `main`.
2. Si hubo cambios de base de datos (un nuevo CAMBIO en `docs/`), ejecute primero en producción `docs/ACTUALIZACION_BD_WORKBENCH.sql`. Es repetible: solo aplica lo que falta.
3. En el VPS:

```bash
bash /var/www/revision-proyectos/deploy/desplegar.sh
```

Si quedan migraciones pendientes, el script se detiene y lo dice. También puede aplicarlas con `MIGRAR=1 bash deploy/desplegar.sh`, pero el camino normal es el script de Workbench, que es el que queda documentado.

**Manual de uso en PDF.** El botón "Descargar manual" de la Autoayuda lo busca en `storage/app/manual/MANUAL_DE_USO.pdf`. El PDF no está en git (pesa unos 19 MB). Cada vez que se rehaga el manual, súbalo desde su PC:

```bash
scp docs/manual/MANUAL_DE_USO.pdf licoria:/tmp/
ssh licoria "install -D -o revision -g www-data -m 640 /tmp/MANUAL_DE_USO.pdf /var/www/revision-proyectos/revision-proyectos-backend/storage/app/manual/MANUAL_DE_USO.pdf"
```

Mientras no esté, el botón muestra "El manual de uso todavía no está disponible en el servidor".

## Respaldos

- **Qué se respalda y cuándo:** cada día a las 02:30, en `/var/backups/revision-proyectos`:
  - `bd-AAAAMMDD-HHMM.sql.gz`: la base completa;
  - `archivos-AAAAMMDD-HHMM.tar.gz`: CV, documentos, adjuntos, evidencias y logo.
- **Cuánto se conserva:** 14 días. Para cambiarlo, defina la variable `DIAS` en la línea del cron.
- **Copia fuera del VPS:** si el servidor se pierde, se pierden también sus respaldos. Desde la pantalla, el superadministrador descarga la **copia completa** a su propio equipo (Configuración > Respaldos y mantenimiento > "Copia completa a este equipo"): un ZIP con un respaldo nuevo de la base y todos los archivos subidos, más un `LEEME.txt` con los pasos para restaurar. En el servidor no queda nada. La pantalla recuerda descargar otra cuando pasan 7 días desde la última. Si prefiere automatizarlo, copie también la carpeta `/var/backups/revision-proyectos` con `rsync` o `rclone` hacia otro servidor.

**Respaldos desde la pantalla** (Configuración > Respaldos y mantenimiento, solo superadministrador): se guardan en `revision-proyectos-backend/storage/app/backups` y no se borran solos. Antes de restaurar desde la pantalla, el sistema guarda un respaldo de seguridad `...-antes-de-restaurar.sql.gz`; si la restauración falla, vuelve a él. Revise esa carpeta de vez en cuando y borre los que ya no necesite. Estos respaldos solo incluyen la base de datos, no los archivos subidos.

Para restaurar un respaldo diario desde la consola:

```bash
gunzip -c bd-AAAAMMDD-HHMM.sql.gz | mysql -u revision_app -p revision_proyectos
sudo tar -xzf archivos-AAAAMMDD-HHMM.tar.gz -C /var/www/revision-proyectos/revision-proyectos-backend
sudo chgrp -R www-data /var/www/revision-proyectos/revision-proyectos-backend/storage
```

## Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| "No se pudo conectar con el servidor" | Nginx no envía `/api` a PHP | Revise el bloque `location ^~ /api/` y que exista `/run/php/php8.4-fpm.sock` |
| 404 de Nginx al recargar una página | Falta `try_files ... /index.html` | Revise `location /` |
| "El archivo no debe pesar más de..." con archivos permitidos | Límite de Nginx o PHP | `client_max_body_size` (Nginx) y `upload_max_filesize` / `post_max_size` (PHP) |
| Error 500 sin detalle | Ver el registro | `storage/logs/laravel-*.log` y `/var/log/nginx/revision-proyectos.error.log` |
| "Permission denied" en storage | Permisos | Vuelva a ejecutar `desplegar.sh`, que los ajusta |
| Los cambios de código no se ven | OPcache | `sudo systemctl reload php8.4-fpm` (`desplegar.sh` ya lo hace) |
| Nadie puede usar la verificación en dos pasos | Cambió `APP_KEY` | Reponga la clave guardada en el paso 5 |
| No llegan correos | SMTP | Configuración > Correo de envío > Enviar prueba (muestra el motivo) |
| Avisos de vencimiento no salen | Cron | `schedule:list` y `/etc/cron.d/revision-proyectos` |
