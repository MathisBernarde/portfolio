#!/bin/bash
# Sauvegarde nocturne de la base folio (sans les tables de pays, re-téléchargeables) : 14 jours gardés.
set -euo pipefail
DIR=/var/backups/folio
mkdir -p "$DIR"; chmod 700 "$DIR"
F="$DIR/folio-$(date +%F).sql.gz"
mysqldump --single-transaction --ignore-table=folio.ip4_country --ignore-table=folio.ip6_country --ignore-table=folio.rate_limits folio | gzip -9 > "$F"
chmod 600 "$F"
find "$DIR" -name 'folio-*.sql.gz' -mtime +14 -delete
echo "$(date '+%F %T') $(du -h "$F" | cut -f1) $F"
