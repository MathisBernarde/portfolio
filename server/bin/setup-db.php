<?php
/* ==========================================================================
   Crée (ou met à jour) la base, les deux comptes et le schéma. Rejouable.
   Serveur : sudo php bin/setup-db.php --socket=/run/mysqld/mysqld.sock
   Local   : php bin/setup-db.php --port=3399
   Les mots de passe des comptes sont lus dans .env (jamais affichés).
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';

$opt = getopt('', ['socket:', 'port:', 'root-user:', 'root-pass:']);
$dsn = isset($opt['socket'])
    ? 'mysql:unix_socket=' . $opt['socket'] . ';charset=utf8mb4'
    : 'mysql:host=127.0.0.1;port=' . ($opt['port'] ?? env('DB_PORT', '3306')) . ';charset=utf8mb4';
$root = new PDO($dsn, $opt['root-user'] ?? 'root', $opt['root-pass'] ?? '', [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);

$name = env('DB_NAME', 'folio');
if (!preg_match('/^\w+$/', $name)) exit("Nom de base invalide\n");
$root->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$root->exec("USE `$name`");

// Schéma (rejouable)
foreach (preg_split('/;\s*\n/', file_get_contents(__DIR__ . '/../sql/schema.sql')) as $sql) {
    $sql = trim(preg_replace('/^\s*--.*$/m', '', $sql));
    if ($sql !== '') $root->exec($sql);
}

// Comptes : moindre privilège
$hosts = ['localhost', '127.0.0.1'];
$users = [
    'collect' => [
        'SELECT, INSERT, UPDATE' => ['visits', 'salts', 'rate_limits', 'collect_rejects', 'campaign_hits'],
        'INSERT' => ['events'],
        'SELECT, UPDATE' => ['campaigns'],
        'SELECT' => ['ip4_country', 'ip6_country', 'ip4_asn', 'ip6_asn', 'asn_names', 'net_overrides'],
    ],
    'admin' => [
        'SELECT, INSERT, UPDATE, DELETE' => ['visits', 'events', 'campaigns', 'campaign_hits', 'salts', 'rate_limits',
            'collect_rejects', 'daily', 'admins', 'admin_devices', 'login_attempts', 'admin_log', 'ip4_country', 'ip6_country',
            'ip4_asn', 'ip6_asn', 'asn_names', 'net_overrides',
            // Onglet Recherche (Google, Bing)
            'gsc_dims', 'gsc_rows', 'gsc_inspect', 'gsc_inspect_log', 'gsc_sitemaps', 'bing_traffic', 'bing_stats', 'bing_query_pages',
            'bing_crawl', 'bing_issues', 'bing_links', 'bing_backlinks', 'bing_urls', 'bing_feeds', 'bing_keywords', 'search_meta'],
    ],
];
foreach ($users as $role => $grants) {
    $u = env('DB_' . strtoupper($role) . '_USER');
    $p = env('DB_' . strtoupper($role) . '_PASS');
    if (!$u || !$p || !preg_match('/^\w+$/', $u)) exit("Compte $role absent de .env\n");
    foreach ($hosts as $h) {
        $root->prepare("CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?")->execute([$u, $h, $p]);
        $root->prepare("ALTER USER ?@? IDENTIFIED BY ?")->execute([$u, $h, $p]);
        $root->exec("REVOKE ALL PRIVILEGES, GRANT OPTION FROM '$u'@'$h'");
        foreach ($grants as $priv => $tables) foreach ($tables as $t) $root->exec("GRANT $priv ON `$name`.`$t` TO '$u'@'$h'");
    }
}
// L'import des pays (tâche d'administration) a besoin de vider les tables d'adresses
foreach ($hosts as $h) $root->exec("GRANT DROP ON `$name`.`ip4_country` TO '" . env('DB_ADMIN_USER') . "'@'$h'");
foreach ($hosts as $h) $root->exec("GRANT DROP ON `$name`.`ip6_country` TO '" . env('DB_ADMIN_USER') . "'@'$h'");
$root->exec('FLUSH PRIVILEGES');
echo "Base `$name` prête : " . count($users) . " comptes, " . $root->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$name'")->fetchColumn() . " tables.\n";
