#!/bin/bash
# ==========================================================================
# Installation / mise à jour du portfolio sur le serveur Oracle. Rejouable.
#   cd ~/portfolio && git pull && sudo bash server/deploy/installer.sh
# Rien n'est supprimé dans la base ; .env n'est créé qu'une fois.
# ==========================================================================
set -euo pipefail
DOMAIN=mathis-bernarde.fr                # adresse du site (www.DOMAIN redirige vers elle)
OLD_DOMAIN=mathis-bernarde.duckdns.org   # ancienne adresse (jusqu'au 16/12/2026) : redirigée page par page vers DOMAIN
SRC=$(cd "$(dirname "$0")/../.." && pwd)
DEST=/var/www/folio
LOG=/var/log/folio-installation.log
say() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }

[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo"; exit 1; }
say "Source : $SRC ($(git -C "$SRC" log -1 --format='%h %s'))"

# 1. Fichiers : le site + les points d'entrée PHP dans public/, le reste hors de la racine web
STAGE=$(mktemp -d)
cp "$SRC"/index.html "$SRC"/style.css "$SRC"/404.html "$SRC"/404.js "$STAGE"/
# Icône demandée d'office par navigateurs et robots (sinon 404), contact sécurité (RFC 9116)
cp "$SRC"/favicon.ico "$STAGE"/
rsync -a "$SRC"/.well-known "$STAGE"/
for f in app.js i18n.js projects.js projects.en.js tsunami.js gravity.js stats.js robots.txt sitemap.xml; do cp "$SRC/$f" "$STAGE/"; done
# Référencement : pages générées par tools/build-seo.mjs, clé IndexNow (<clé>.txt), fichiers de validation
# de la Search Console (google*.html) et de Bing (BingSiteAuth.xml) s'ils sont présents
rsync -a "$SRC"/en "$SRC"/projets "$SRC"/articles "$STAGE"/
shopt -s nullglob
for f in "$SRC"/[0-9a-f]*.txt "$SRC"/google*.html "$SRC"/BingSiteAuth.xml; do if [ -f "$f" ]; then cp "$f" "$STAGE/"; fi; done
shopt -u nullglob
# Numéro de version dans la mesure d'audience : la page Vitesse compare les versions entre elles
BUILD=$(git -C "$SRC" rev-parse --short=10 HEAD 2>/dev/null || true)
if [[ "$BUILD" =~ ^[0-9a-f]{7,12}$ ]]; then
    sed -i "s/'__BUILD__'/'$BUILD'/" "$STAGE"/stats.js; say "Version : $BUILD"
    # Scripts et styles appelés avec ?v=<version> : le navigateur les garde un an et ne redemande
    # que ceux d'une nouvelle version (voir Cache-Control dans apache/folio-common.conf)
    find "$STAGE" -maxdepth 4 -name '*.html' -exec sed -i -E "s#((src|href)=\"/?[A-Za-z0-9_./-]+\.(js|css))\"#\1?v=$BUILD\"#g" {} +
fi
rsync -a --exclude 'videos/*-brut.*' --exclude 'videos/raw' "$SRC"/assets "$STAGE"/
rsync -a "$SRC"/server/public/ "$STAGE"/
# Feuilles de style dans les pages : plus de requête à attendre avant le premier affichage
php "$SRC"/server/bin/inline-css.php "$STAGE" | tee -a "$LOG"
# Fichiers texte compressés d'avance (Brotli niveau 11, gzip niveau 9) : Apache les sert tels quels.
# Compresser à chaque requête coûtait jusqu'à 0,5 s de calcul sur ce petit processeur quand
# une première visite demande ses fichiers en même temps (voir apache/folio-common.conf).
command -v brotli >/dev/null || apt-get install -y -q brotli >/dev/null
find "$STAGE" -type f \( -name '*.html' -o -name '*.css' -o -name '*.js' -o -name '*.svg' -o -name '*.xml' -o -name '*.txt' -o -name '*.json' \) -size +1k \
    -exec brotli -q 11 -f {} + -exec gzip -9 -k -f -n {} +
say "Compressés d'avance : $(find "$STAGE" -name '*.br' | wc -l) fichiers"
mkdir -p "$DEST"/public "$DEST"/app
rsync -a --delete "$STAGE"/ "$DEST"/public/
rsync -a --delete --exclude '.env' --exclude 'public' --exclude 'tests' --exclude 'dev' "$SRC"/server/ "$DEST"/app/
rm -rf "$STAGE"
chown -R root:www-data "$DEST"
chmod -R u=rwX,g=rX,o= "$DEST"
say "Fichiers copiés : $(find "$DEST"/public -type f | wc -l) publics, $(find "$DEST"/app -type f | wc -l) applicatifs"

# 2. Configuration (une seule fois) : mots de passe tirés au hasard, jamais affichés
if [ ! -f "$DEST/app/.env" ]; then
    umask 027
    cat > "$DEST/app/.env" <<ENV
APP_ENV=production
APP_HOST=$DOMAIN
APP_SECRET=$(openssl rand -hex 32)
DB_HOST=localhost
DB_PORT=3306
DB_NAME=folio
DB_COLLECT_USER=folio_collect
DB_COLLECT_PASS=$(openssl rand -hex 24)
DB_ADMIN_USER=folio_admin
DB_ADMIN_PASS=$(openssl rand -hex 24)
ENV
    say ".env créé"
fi
# Adresse du site (origine acceptée par /collect, liens courts du tableau de bord)
sed -i "s/^APP_HOST=.*/APP_HOST=$DOMAIN/" "$DEST/app/.env"
chown root:www-data "$DEST/app/.env"; chmod 640 "$DEST/app/.env"

# 3. Base de données (rejouable), tables des pays et des réseaux
php "$DEST/app/bin/setup-db.php" --socket=/run/mysqld/mysqld.sock | tee -a "$LOG"
if [ "$(mysql -N folio -e 'SELECT COUNT(*) FROM ip4_country')" = "0" ]; then
    sudo -u www-data php "$DEST/app/bin/import-geo.php" --only=country | tee -a "$LOG"
fi
if [ "$(mysql -N folio -e 'SELECT COUNT(*) FROM ip4_asn')" = "0" ]; then
    sudo -u www-data php "$DEST/app/bin/import-geo.php" --only=asn | tee -a "$LOG"
fi

# 4. Tâches planifiées
cat > /etc/cron.d/folio <<'CRON'
# Portfolio : généré par server/deploy/installer.sh
25 4 * * * www-data /usr/bin/php /var/www/folio/app/bin/nightly.php >> /var/log/folio-nuit.log 2>&1
35 4 * * * root /bin/bash /var/www/folio/app/deploy/sauvegarde.sh >> /var/log/folio-sauvegarde.log 2>&1
10 5 3 * * www-data /usr/bin/php /var/www/folio/app/bin/import-geo.php >> /var/log/folio-geo.log 2>&1
15 7,19 * * * www-data /usr/bin/php /var/www/folio/app/bin/search.php >> /var/log/folio-recherche.log 2>&1
CRON
chmod 644 /etc/cron.d/folio
for f in /var/log/folio-nuit.log /var/log/folio-geo.log /var/log/folio-recherche.log; do touch "$f"; chown www-data:adm "$f"; done
# Clés de Google et de Bing (onglet Recherche) : hors du site, lisibles par PHP seulement
install -d -o www-data -g www-data -m 700 /var/lib/folio/search
# Page /sante : dossier de ses repères (dernière sauvegarde, dernière copie sur le PC) et liste des
# certificats à surveiller, lue sur la machine (jamais dans le dépôt public)
install -d -o www-data -g www-data -m 755 /var/lib/folio/sante
# Jeton de /sante (tiré une fois, jamais affiché ; même valeur dans le secret SANTE_TOKEN du dépôt GitHub)
grep -q '^SANTE_TOKEN=' "$DEST/app/.env" || echo "SANTE_TOKEN=$(openssl rand -hex 32)" >> "$DEST/app/.env"
DOMS=$(find /etc/letsencrypt/live -mindepth 1 -maxdepth 1 -type d -printf '%f\n' 2>/dev/null | sort | paste -sd, -)
if grep -q '^SANTE_DOMAINES=' "$DEST/app/.env"; then sed -i "s/^SANTE_DOMAINES=.*/SANTE_DOMAINES=$DOMS/" "$DEST/app/.env"; else echo "SANTE_DOMAINES=$DOMS" >> "$DEST/app/.env"; fi

# 5. Apache + HTTPS : HTTP vers HTTPS, ancienne adresse redirigée, certificats par certbot --webroot
#    (n'écrit rien dans la configuration d'Apache ; renouvelés par certbot.timer)
install -m 644 "$DEST/app/apache/folio.conf" /etc/apache2/sites-available/folio.conf
a2enmod -q rewrite headers expires deflate brotli ssl >/dev/null
a2ensite -q folio >/dev/null
apache2ctl configtest
systemctl reload apache2
# Un certificat par adresse : DOMAIN (avec www.DOMAIN) et l'ancienne adresse
for names in "$DOMAIN www.$DOMAIN" "$OLD_DOMAIN"; do
    d=${names%% *}; args=(); for n in $names; do args+=(-d "$n"); done
    conf="/etc/letsencrypt/renewal/$d.conf"
    have=$(openssl x509 -noout -ext subjectAltName -in "/etc/letsencrypt/live/$d/cert.pem" 2>/dev/null | grep -o 'DNS:[^,]*' | sed 's/DNS://' | sort | tr '\n' ' ' || true)
    want=$(printf '%s\n' $names | sort | tr '\n' ' ')
    if [ "$have" != "$want" ] || ! grep -q '^authenticator = webroot' "$conf" 2>/dev/null; then
        # --force-renewal : un ancien certificat obtenu par le greffon Apache passe au dossier du site
        certbot certonly --webroot -w "$DEST/public" "${args[@]}" --cert-name "$d" --non-interactive --agree-tos \
            --force-renewal -m wilson.john0661@gmail.com | tee -a "$LOG"
    fi
done
install -m 644 "$DEST/app/apache/folio-ssl.conf" /etc/apache2/sites-available/folio-ssl.conf
# Hôte HTTPS créé par Certbot à la première installation : remplacé par folio-ssl.conf
[ -e /etc/apache2/sites-enabled/folio-le-ssl.conf ] && a2dissite -q folio-le-ssl
a2ensite -q folio-ssl >/dev/null
apache2ctl configtest
systemctl reload apache2

# 6. Moteurs de recherche : pages nouvelles ou modifiées signalées à Bing & co (jamais bloquant)
php "$DEST/app/bin/indexnow.php" | tee -a "$LOG" || true
say "Terminé : https://$DOMAIN"
