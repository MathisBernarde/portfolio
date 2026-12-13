<?php
/* GET /<code> : lien court d'une candidature ou du CV (mathis-bernarde.duckdns.org/k7f2).
   Compte le passage (même sans JavaScript), puis redirige vers l'accueil avec ?c=<code> ;
   stats.js lit le code et le retire aussitôt de la barre d'adresse. */
declare(strict_types=1);
// en production : /var/www/folio/{public,app} ; en local : server/{public,src}
$APP = is_dir(__DIR__ . '/../app/src') ? __DIR__ . '/../app' : __DIR__ . '/..';
require $APP . '/src/bootstrap.php';

$code = strtolower((string)($_GET['code'] ?? ''));
$qr = isset($_GET['q']);   // version imprimée (QR code) : /k7f2?q
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');

function not_found(): never
{
    http_response_code(404);
    $page = is_file(__DIR__ . '/404.html') ? __DIR__ . '/404.html' : __DIR__ . '/../../404.html';   // production, puis dépôt local
    if (is_readable($page)) { header('Content-Type: text/html; charset=utf-8'); readfile($page); exit; }
    header('Content-Type: text/plain; charset=utf-8');
    echo "Lien introuvable.\n";
    exit;
}

if (!preg_match('/^[a-z0-9]{2,16}$/', $code)) not_found();
try {
    $db = db('collect');
    if (rate_limited($db, 'g:' . ip_key(), 60, 600)) { http_response_code(429); header('Retry-After: 600'); exit; }
    $q = $db->prepare('SELECT id FROM campaigns WHERE code = ? AND archived = 0');
    $q->execute([$code]);
    $id = $q->fetchColumn();
    if (!$id) not_found();

    $ua = Ua::parse(user_agent());
    $net = Net::lookup($db, client_ip());   // réseau (opérateur, entreprise, hébergeur) ; l'adresse n'est pas gardée
    // Un passage depuis un hébergeur (AWS, Google Cloud…) est un robot : antivirus de messagerie, aperçu de lien
    $bot = $ua['bot'] !== null || ($net && $net['kind'] === 'hosting');
    $label = $ua['bot'] ?? ($bot ? 'hébergeur' : $ua['browser']);
    $now = now();
    $db->prepare('INSERT INTO campaign_hits (campaign_id, at, day, visitor, country, device, browser, via_qr, is_bot, net_asn, net_org, net_kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$id, $now, today(), visitor_hash($db, today()), Geo::country($db, client_ip()), $ua['device'], mb_substr((string)$label, 0, 16), $qr ? 1 : 0, $bot ? 1 : 0,
            $net['asn'] ?? null, $net['org'] ?? null, $net['kind'] ?? null]);
    if (!$bot) {
        $db->prepare('UPDATE campaigns SET hits = hits + 1, first_hit_at = COALESCE(first_hit_at, ?), last_hit_at = ? WHERE id = ?')
            ->execute([$now, $now, $id]);
    }
} catch (Throwable $e) {
    error_log('[folio go] ' . $e->getMessage());
}
header('Location: /?c=' . rawurlencode($code), true, 302);
