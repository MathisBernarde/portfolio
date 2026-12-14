<?php
/* ==========================================================================
   IndexNow : signale à Bing (et Yandex, Seznam, Naver, Yep) les pages nouvelles
   ou modifiées, pour qu'elles soient explorées sans attendre. Google n'utilise
   pas IndexNow : pour lui, c'est le plan du site déclaré dans la Search Console.

   Lancé par server/deploy/installer.sh après chaque mise à jour :
     php bin/indexnow.php [--dry-run] [--public=/var/www/folio/public] [--state=/var/lib/folio/indexnow.json]

   - Pages lues dans sitemap.xml ; une page est envoyée quand son fichier a changé (empreinte SHA-1),
     même plusieurs fois le même jour.
   - La clé est le fichier <clé>.txt à la racine du site (exigé par le protocole, public par nature).
   - Ne bloque jamais une mise à jour : en cas d'échec, l'envoi est retenté à la suivante.
   ========================================================================== */
declare(strict_types=1);

$opt = getopt('', ['dry-run', 'public:', 'state:']);
$public = $opt['public'] ?? dirname(__DIR__, 2) . '/public';
$statePath = $opt['state'] ?? '/var/lib/folio/indexnow.json';
$dry = isset($opt['dry-run']);

function out(string $m): void { echo "IndexNow : $m\n"; }

/* Clé : un fichier <32 caractères hexadécimaux>.txt qui contient son propre nom */
$key = null;
foreach (glob($public . '/*.txt') ?: [] as $f) {
    $name = basename($f, '.txt');
    if (preg_match('/^[0-9a-f]{32}$/', $name) && trim((string) file_get_contents($f)) === $name) { $key = $name; break; }
}
if ($key === null) { out('aucun fichier de clé à la racine du site, rien envoyé'); exit(0); }

/* Plan du site : adresse → empreinte du fichier servi (ou date <lastmod> si le fichier est introuvable) */
$xml = @file_get_contents($public . '/sitemap.xml');
if ($xml === false) { out('sitemap.xml introuvable, rien envoyé'); exit(0); }
preg_match_all('~<url><loc>([^<]+)</loc><lastmod>([^<]+)</lastmod></url>~', $xml, $m, PREG_SET_ORDER);
$pages = [];
foreach ($m as [, $loc, $lastmod]) {
    $file = $public . rtrim((string) parse_url($loc, PHP_URL_PATH), '/') . '/index.html';
    // ?v=<version> et feuilles de style intégrées par l'installateur : ignorés, seul le contenu compte
    $pages[$loc] = is_file($file) ? sha1(preg_replace(['~\?v=[0-9a-f]{7,12}~', '~<style>.*?</style>~s'], '', (string) file_get_contents($file))) : $lastmod;
}
if (!$pages) { out('sitemap.xml vide, rien envoyé'); exit(0); }
$host = (string) parse_url(array_key_first($pages), PHP_URL_HOST);

$state = is_file($statePath) ? (json_decode((string) file_get_contents($statePath), true) ?: []) : [];
$changed = array_keys(array_filter($pages, fn ($d, $u) => ($state[$u] ?? null) !== $d, ARRAY_FILTER_USE_BOTH));
if (!$changed) { out('aucune page nouvelle ou modifiée'); exit(0); }

if ($dry) {
    out(count($changed) . " page(s) à signaler (essai, rien envoyé) :");
    foreach ($changed as $u) echo "  $u\n";
    exit(0);
}

$body = json_encode(['host' => $host, 'key' => $key, 'keyLocation' => "https://$host/$key.txt", 'urlList' => $changed], JSON_UNESCAPED_SLASHES);
$ctx = stream_context_create(['http' => [
    'method' => 'POST', 'timeout' => 15, 'ignore_errors' => true,
    'header' => "Content-Type: application/json; charset=utf-8\r\nUser-Agent: folio-indexnow\r\n",
    'content' => $body,
]]);
$res = @file_get_contents('https://api.indexnow.org/indexnow', false, $ctx);
$code = isset($http_response_header[0]) && preg_match('~\s(\d{3})\s?~', $http_response_header[0], $c) ? (int) $c[1] : 0;

// 200 : reçu ; 202 : reçu, clé en cours de vérification
if ($code === 200 || $code === 202) {
    @mkdir(dirname($statePath), 0755, true);
    file_put_contents($statePath, json_encode($pages, JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
    out(count($changed) . " page(s) signalée(s) (réponse $code)");
} else {
    $why = [0 => 'pas de réponse', 400 => 'requête invalide', 403 => 'clé refusée', 422 => 'adresses hors du site ou clé invalide', 429 => 'trop de requêtes'][$code] ?? 'erreur';
    out("échec ($code, $why), nouvel essai à la prochaine mise à jour" . ($res ? ' : ' . substr(trim($res), 0, 160) : ''));
}
exit(0);
