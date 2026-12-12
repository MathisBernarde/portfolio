<?php
/* POST /collect : reçoit les mesures de stats.js. Répond toujours 204, même en cas de refus
   (un robot n'apprend rien sur ce qui a été accepté). */
declare(strict_types=1);
// en production : /var/www/folio/{public,app} ; en local : server/{public,src}
$APP = is_dir(__DIR__ . '/../app/src') ? __DIR__ . '/../app' : __DIR__ . '/..';
require $APP . '/src/bootstrap.php';
require $APP . '/src/Collect.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); http_response_code(405); exit; }
header('Cache-Control: no-store');
$len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
$raw = $len > Collect::MAX_BYTES ? str_repeat(' ', Collect::MAX_BYTES + 1) : (string)file_get_contents('php://input', false, null, 0, Collect::MAX_BYTES + 1);
try {
    Collect::handle($raw);
} catch (Throwable $e) {
    error_log('[folio collect] ' . $e->getMessage());
}
no_content();
