<?php
/* /stats : tableau de bord privé (page unique) et son API /stats/api/<nom> */
declare(strict_types=1);
$APP = is_dir(__DIR__ . '/../../app/src') ? __DIR__ . '/../../app' : __DIR__ . '/../..';
require $APP . '/src/bootstrap.php';
require $APP . '/src/Totp.php';
require $APP . '/src/Auth.php';
require $APP . '/src/Collect.php';
require $APP . '/src/Api.php';

header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/stats', PHP_URL_PATH);
if (preg_match('~^/stats/api/([a-z0-9_]+)$~', $path, $m)) {
    try {
        (new Api())->route($m[1], $_SERVER['REQUEST_METHOD'] ?? 'GET');
    } catch (Throwable $e) {
        error_log('[folio api] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        json_out(['error' => 'server', 'detail' => is_local() ? $e->getMessage() : null], 500);
    }
}
if ($path !== '/stats' && $path !== '/stats/') { http_response_code(404); exit; }

header('Cache-Control: no-store');
$v = substr(md5((string)@filemtime(__DIR__ . '/app.js') . @filemtime(__DIR__ . '/app.css')), 0, 8);
?><!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Statistiques · Portfolio</title>
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&family=Geist:wght@400..700&family=Geist+Mono:wght@400..600&display=swap">
<link rel="stylesheet" href="/stats/app.css?v=<?= $v ?>">
</head>
<body>
<div id="app" class="boot"><p class="mono">Chargement…</p></div>
<script src="/projects.js?v=<?= $v ?>"></script>
<script src="/stats/qr.js?v=<?= $v ?>"></script>
<script src="/stats/app.js?v=<?= $v ?>"></script>
</body>
</html>
