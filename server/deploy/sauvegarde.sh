#!/bin/bash
# Sauvegarde nocturne de la base folio (sans les tables de pays, re-téléchargeables) : 14 jours gardés.
# Copiée chaque jour sur le PC de Mathis (90 jours) ; /sante alerte si l'une ou l'autre manque.
# Restaurer (testé le 28/12/2026, base identique) : la 1re ligne (« sandbox mode » de MariaDB 10.11)
# fait échouer un client plus ancien, on la retire :
#   gzip -dc folio-AAAA-MM-JJ.sql.gz | sed '1{/^\/\*M!999999/d}' | mysql folio
set -euo pipefail
DIR=/var/backups/folio
mkdir -p "$DIR"; chmod 700 "$DIR"
F="$DIR/folio-$(date +%F).sql.gz"
mysqldump --single-transaction --ignore-table=folio.ip4_country --ignore-table=folio.ip6_country --ignore-table=folio.rate_limits folio | gzip -9 > "$F"
chmod 600 "$F"
find "$DIR" -name 'folio-*.sql.gz' -mtime +14 -delete
# Dernière sauvegarde réussie, lue par /sante
install -d -o www-data -g www-data -m 755 /var/lib/folio/sante
date +%s > /var/lib/folio/sante/sauvegarde
echo "$(date '+%F %T') $(du -h "$F" | cut -f1) $F"
