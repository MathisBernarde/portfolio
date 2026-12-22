<?php
/* ==========================================================================
   Tâche de nuit (cron 04:20) :
   1. reclasse en robots les visites terminées sans action humaine, puis
      résume les jours terminés dans « daily » (gardé 25 mois) ;
   2. purge : brut > 13 mois, résumés > 25 mois, sels de plus d'un jour,
      limites de débit, tentatives de connexion > 30 jours ;
   3. note le bilan dans le journal (visible dans Santé).
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/Collect.php';

$db = db();
$t0 = microtime(true);
$yesterday = date('Y-m-d', strtotime('-1 day'));
$last = $db->query('SELECT MAX(day) FROM daily')->fetchColumn();
$start = $last ? date('Y-m-d', strtotime($last . ' +1 day')) : ($db->query('SELECT MIN(day) FROM visits')->fetchColumn() ?: $yesterday);
if (isset($argv[1]) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $argv[1])) $start = $argv[1]; // rejouer à partir d'une date

// Robots reconnus à leur comportement une fois la visite terminée (voir Collect::sweep)
$swept = Collect::sweep($db, 3);

$put = $db->prepare('REPLACE INTO daily (day, metric, dim, device, value) VALUES (?, ?, ?, ?, ?)');
$days = 0;
for ($d = $start; $d <= $yesterday; $d = date('Y-m-d', strtotime($d . ' +1 day'))) {
    $db->prepare('DELETE FROM daily WHERE day = ?')->execute([$d]);
    foreach (['all', 'mobile', 'tablet', 'desktop'] as $dev) {
        $cond = 'day = ? AND is_bot = 0' . ($dev === 'all' ? '' : ' AND device = ?');
        $args = $dev === 'all' ? [$d] : [$d, $dev];
        $q = $db->prepare("SELECT COUNT(*) visits, COUNT(DISTINCT visitor) visitors, COALESCE(SUM(converted), 0) converted,
            COALESCE(SUM(form_started), 0) form_started, COALESCE(SUM(duration_ms), 0) duration_ms, COALESCE(SUM(campaign_id IS NOT NULL), 0) campaign_visits,
            COALESCE(SUM(visit_n >= 2 AND same_session = 0), 0) `returning`, COALESCE(SUM(visit_n = 1), 0) first_visits
            FROM visits WHERE $cond");
        $q->execute($args);
        foreach ($q->fetch() as $metric => $value) if ((int)$value || $dev === 'all') $put->execute([$d, $metric, '', $dev, (int)$value]);
    }
    $dims = [
        'referrer' => "SELECT COALESCE(referrer, '(direct)') dim, COUNT(*) n FROM visits WHERE day = ? AND is_bot = 0 GROUP BY dim",
        'country' => "SELECT COALESCE(country, '??') dim, COUNT(*) n FROM visits WHERE day = ? AND is_bot = 0 GROUP BY dim",
        'campaign' => "SELECT CAST(campaign_id AS CHAR) dim, COUNT(*) n FROM visits WHERE day = ? AND is_bot = 0 AND campaign_id IS NOT NULL GROUP BY dim",
        'sheet_open' => "SELECT e.target dim, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE e.day = ? AND v.is_bot = 0 AND e.type = 'sheet_open' GROUP BY dim",
        'click' => "SELECT CONCAT(COALESCE(e.section, ''), ' ', e.target) dim, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE e.day = ? AND v.is_bot = 0 AND e.type = 'click' AND e.target IS NOT NULL GROUP BY dim ORDER BY n DESC LIMIT 200",
        'egg' => "SELECT e.target dim, COUNT(DISTINCT e.visit_id) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE e.day = ? AND v.is_bot = 0 AND e.type = 'egg' GROUP BY dim",
    ];
    $opens = 0;
    foreach ($dims as $metric => $sql) {
        $q = $db->prepare($sql);
        $q->execute([$d]);
        foreach ($q->fetchAll() as $r) {
            $put->execute([$d, $metric, mb_substr((string)$r['dim'], 0, 96), 'all', (int)$r['n']]);
            if ($metric === 'sheet_open') $opens += (int)$r['n'];
        }
    }
    $put->execute([$d, 'sheet_opens', '', 'all', $opens]);
    $days++;
}

$purge = fn(string $sql, array $p) => (function () use ($db, $sql, $p) { $q = $db->prepare($sql); $q->execute($p); return $q->rowCount(); })();
$raw = date('Y-m-d', strtotime('-13 months'));
$agg = date('Y-m-d', strtotime('-25 months'));
$n = [
    'events' => $purge('DELETE FROM events WHERE day < ?', [$raw]),
    'visits' => $purge('DELETE FROM visits WHERE day < ?', [$raw]),
    'hits' => $purge('DELETE FROM campaign_hits WHERE day < ?', [$raw]),
    'daily' => $purge('DELETE FROM daily WHERE day < ?', [$agg]),
    'salts' => $purge('DELETE FROM salts WHERE day < ?', [$yesterday]),
    'rates' => $purge('DELETE FROM rate_limits WHERE win < ?', [intdiv(time(), 600) - 6]),
    'logins' => $purge('DELETE FROM login_attempts WHERE at < ?', [date('Y-m-d H:i:s', strtotime('-30 days'))]),
    'rejects' => $purge('DELETE FROM collect_rejects WHERE day < ?', [$raw]),
    // Recherche (Google, Bing) : résumés, gardés comme « daily »
    'search' => array_sum(array_map(fn ($t) => $purge("DELETE FROM $t WHERE day < ?", [$agg]),
        ['gsc_dims', 'gsc_rows', 'bing_traffic', 'bing_stats', 'bing_query_pages', 'bing_crawl', 'bing_keywords'])),
];
$msg = sprintf('%d jour(s) résumé(s) ; %d robot(s) reconnu(s) ; supprimé : %d événements, %d visites, %d passages, %d résumés, %d sels ; %.2f s',
    $days, $swept, $n['events'], $n['visits'], $n['hits'], $n['daily'], $n['salts'], microtime(true) - $t0);
$db->prepare("INSERT INTO admin_log (at, action, detail) VALUES (?, 'nightly', ?)")->execute([now(), $msg]);
echo $msg, "\n";
