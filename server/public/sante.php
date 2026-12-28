<?php
/* GET /sante : état du serveur, lu chaque heure par GitHub Actions (.github/workflows/sante.yml).
   Privée : sans le jeton (en-tête X-Sante-Jeton, égal à SANTE_TOKEN du .env et au secret SANTE_TOKEN
   du dépôt GitHub), la réponse est la page 404, comme pour une adresse qui n'existe pas.
   Avec le jeton : « ok » (200) ou le nom des points en panne (503), et GitHub envoie un e-mail.
   Le détail de chaque point est dans le tableau de bord (/stats, page Santé).
   Résultat gardé 60 s, pour qu'un passage répété ne coûte rien au serveur. */
declare(strict_types=1);
// en production : /var/www/folio/{public,app} ; en local : server/{public,src}
$APP = is_dir(__DIR__ . '/../app/src') ? __DIR__ . '/../app' : __DIR__ . '/..';
require $APP . '/src/bootstrap.php';
require $APP . '/src/Sante.php';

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
    $ko = implode(', ', Sante::failures());
    @file_put_contents($cache, $ko, LOCK_EX);
}
if ($ko === '') { echo "ok\n"; exit; }
http_response_code(503);
echo "en panne : $ko\n";
