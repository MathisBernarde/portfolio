<?php
/* GET /sante : état du serveur, lu chaque heure par GitHub Actions (.github/workflows/sante.yml).
   Privée : sans le jeton (en-tête X-Sante-Jeton, égal à SANTE_TOKEN du .env et au secret SANTE_TOKEN
   du dépôt GitHub), la réponse est la page 404, comme pour une adresse qui n'existe pas.
   Avec le jeton : « ok » (200) ou le nom des points en panne (503), et GitHub envoie un e-mail.
   Résultat gardé 60 s, pour qu'un passage répété ne coûte rien au serveur. */
declare(strict_types=1);
// en production : /var/www/folio/{public,app} ; en local : server/{public,src}
$APP = is_dir(__DIR__ . '/../app/src') ? __DIR__ . '/../app' : __DIR__ . '/..';
require $APP . '/src/bootstrap.php';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$token = (string)env('SANTE_TOKEN', '');
if (strlen($token) < 32 || !hash_equals($token, (string)($_SERVER['HTTP_X_SANTE_JETON'] ?? ''))) {
    http_response_code(404);
    $page = is_file(__DIR__ . '/404.html') ? __DIR__ . '/404.html' : __DIR__ . '/../../404.html';   // production, puis dépôt local
    header('Content-Type: text/html; charset=utf-8');
    readfile($page);
    exit;
}
header('Content-Type: text/plain; charset=utf-8');

$dir = env('SANTE_DIR', '/var/lib/folio/sante');
$cache = $dir . '/resultat';
if (is_file($cache) && filemtime($cache) > time() - 60) { $ko = trim((string)file_get_contents($cache)); }
else {
    $ko = implode(', ', sante_pannes($dir));
    @file_put_contents($cache, $ko, LOCK_EX);
}
if ($ko === '') { echo "ok\n"; exit; }
http_response_code(503);
echo "en panne : $ko\n";

/** @return string[] noms des points en panne */
function sante_pannes(string $dir): array
{
    $ko = [];
    $age = static fn(string $f): ?int => is_file($f) && ($t = (int)trim((string)file_get_contents($f))) > 0 ? time() - $t : null;
    $h = 3600;

    // Base de données, tâche de nuit (résumés et tri des robots, 4 h 25), Google et Bing (7 h 15 et 19 h 15)
    try {
        $db = db();
        $night = $db->query("SELECT MAX(at) FROM admin_log WHERE action = 'nightly'")->fetchColumn();
        if (!$night || strtotime($night) < time() - 26 * $h) $ko[] = 'tache-de-nuit';
        foreach (['google', 'bing'] as $s) {
            $run = json_decode((string)$db->query("SELECT v FROM search_meta WHERE k = 'run_$s'")->fetchColumn(), true);
            // Un moteur jamais branché n'est pas une panne ; un passage raté ou de plus de 13 h, si
            if ($run && (empty($run['ok']) || strtotime($run['at'] ?? '') < time() - 13 * $h)) $ko[] = $s;
        }
    } catch (Throwable) { $ko[] = 'base'; }

    // Sauvegarde de la nuit (deploy/sauvegarde.sh) et sa copie sur le PC (au plus tard tous les 7 jours)
    $a = $age($dir . '/sauvegarde');
    if ($a === null || $a > 26 * $h) $ko[] = 'sauvegarde';
    $a = $age($dir . '/copie-pc');
    if ($a === null || $a > 7 * 24 * $h) $ko[] = 'copie-pc';

    // Certificats des sites du serveur : renouvelés à 30 jours de l'échéance, alerte s'il en reste moins de 14
    $doms = array_filter(array_map('trim', explode(',', (string)env('SANTE_DOMAINES', ''))));
    foreach ($doms as $d) {
        $ctx = stream_context_create(['ssl' => ['capture_peer_cert' => true, 'peer_name' => $d, 'verify_peer' => false, 'verify_peer_name' => false, 'SNI_enabled' => true]]);
        $c = @stream_socket_client('ssl://127.0.0.1:443', $errno, $err, 5, STREAM_CLIENT_CONNECT, $ctx);
        $cert = $c ? (stream_context_get_params($c)['options']['ssl']['peer_certificate'] ?? null) : null;
        $info = $cert ? openssl_x509_parse($cert) : null;
        if (!$info || ($info['validTo_time_t'] ?? 0) < time() + 14 * 24 * $h) { $ko[] = 'certificats'; break; }
    }

    // Disque : au moins 10 % libre
    $tot = @disk_total_space('/');
    if ($tot && @disk_free_space('/') / $tot < 0.10) $ko[] = 'disque';

    // security.txt : sa date d'expiration doit être à plus de 30 jours (à repousser chaque année)
    $sec = is_file(__DIR__ . '/.well-known/security.txt') ? __DIR__ . '/.well-known/security.txt' : __DIR__ . '/../../.well-known/security.txt';
    if (preg_match('/^Expires:\s*(\S+)/mi', (string)@file_get_contents($sec), $m) && strtotime($m[1]) < time() + 30 * 24 * $h) $ko[] = 'security.txt';

    return $ko;
}
