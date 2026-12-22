<?php
/* ==========================================================================
   Recherche : récupère les chiffres de Google Search Console et de Bing Webmaster Tools
   (voir src/Search.php). Cron deux fois par jour, ou bouton « Actualiser » du tableau de bord.
     php bin/search.php                    10 derniers jours (Google), tout ce que Bing donne
     php bin/search.php --full             tout l'historique gardé par Google (16 mois)
     php bin/search.php --only=google|bing
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/Search.php';

$opt = getopt('', ['full', 'only:']);
$only = in_array($opt['only'] ?? null, ['google', 'bing'], true) ? $opt['only'] : null;
$out = Search::run(db(), isset($opt['full']), $only);
if (!empty($out['busy'])) { echo date('Y-m-d H:i:s'), " déjà en cours, rien fait\n"; exit(0); }
if (!$out) { echo date('Y-m-d H:i:s'), " aucune clé enregistrée (tableau de bord → Recherche → Connexions)\n"; exit(0); }
foreach ($out as $k => $r) {
    printf("%s %s : %d appel(s), %.1f s, %s\n", $r['at'], $k, $r['calls'], $r['seconds'], json_encode($r['stored'], JSON_UNESCAPED_UNICODE));
    foreach ($r['errors'] as $e) echo "  erreur : $e\n";
}
