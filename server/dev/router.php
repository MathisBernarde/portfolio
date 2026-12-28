<?php
/* ==========================================================================
   Routeur local qui imite la configuration Apache de production.
   Depuis la racine du dépôt :
     php -S 127.0.0.1:8800 -t . server/dev/router.php
   ========================================================================== */
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$pub = __DIR__ . '/../public';
$root = realpath(__DIR__ . '/../..');

// Jamais servis (en production, ils ne sont même pas dans le dossier public)
if (preg_match('~^/(server|docs|\.git|\.env|README|CLAUDE)~i', $path)) { http_response_code(404); header('Content-Type: text/html; charset=utf-8'); readfile($root . '/404.html'); exit; }

if ($path === '/collect') { require $pub . '/collect.php'; return true; }
if ($path === '/sante') { require $pub . '/sante.php'; return true; }

if ($path === '/stats' || str_starts_with($path, '/stats/')) {
    $file = realpath($pub . $path);
    if ($file && str_starts_with($file, realpath($pub)) && is_file($file) && !str_ends_with($file, '.php')) {
        $types = ['js' => 'text/javascript', 'css' => 'text/css', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'woff2' => 'font/woff2'];
        header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
        readfile($file);
        return true;
    }
    require $pub . '/stats/index.php';
    return true;
}

// Lien court : /k7f2 (seulement si aucun fichier de ce nom n'existe)
if (preg_match('~^/([A-Za-z0-9]{2,16})/?$~', $path, $m) && !file_exists($root . $path)) {
    $_GET['code'] = $m[1];
    require $pub . '/go.php';
    return true;
}

if ($path !== '/' && !file_exists($root . $path)) {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    readfile($root . '/404.html');
    return true;
}
return false; // fichier statique du site : servi tel quel par le serveur intégré
