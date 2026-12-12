<?php
/* ==========================================================================
   Importe la table pays DB-IP Lite (CC BY 4.0) : https://db-ip.com/db/download/ip-to-country-lite
   Cron mensuel. Fichier local possible : php import-geo.php /chemin/dbip-country-lite.csv.gz
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
ini_set('memory_limit', '256M');

$file = $argv[1] ?? null;
if (!$file) {
    $file = sys_get_temp_dir() . '/dbip-country-lite.csv.gz';
    foreach ([date('Y-m'), date('Y-m', strtotime('first day of last month'))] as $m) {
        $url = "https://download.db-ip.com/free/dbip-country-lite-$m.csv.gz";
        $data = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 60, 'user_agent' => 'folio-geo-import']]));
        if ($data !== false && strlen($data) > 100000) { file_put_contents($file, $data); echo "Téléchargé : $url (" . round(strlen($data) / 1048576, 1) . " Mo)\n"; break; }
        $data = false;
    }
    if (empty($data)) exit("Téléchargement impossible.\n");
}
$in = gzopen($file, 'r') ?: exit("Lecture impossible : $file\n");

$db = db();
$db->beginTransaction();
$db->exec('DELETE FROM ip4_country');
$db->exec('DELETE FROM ip6_country');
$buf = ['4' => [], '6' => []];
$count = ['4' => 0, '6' => 0];
$flush = function (string $v) use (&$buf, $db, &$count) {
    if (!$buf[$v]) return;
    $sql = 'INSERT INTO ip' . $v . '_country (ip_start, ip_end, cc) VALUES ' . implode(',', array_fill(0, count($buf[$v]), '(?,?,?)'));
    $db->prepare($sql)->execute(array_merge(...$buf[$v]));
    $count[$v] += count($buf[$v]);
    $buf[$v] = [];
};
while (($line = gzgets($in)) !== false) {
    $r = str_getcsv(trim($line));
    if (count($r) < 3 || !preg_match('/^[A-Z]{2}$/', $r[2])) continue;
    $a = @inet_pton($r[0]); $b = @inet_pton($r[1]);
    if ($a === false || $b === false || strlen($a) !== strlen($b)) continue;
    if (strlen($a) === 4) $buf['4'][] = [unpack('N', $a)[1], unpack('N', $b)[1], $r[2]];
    else $buf['6'][] = [$a, $b, $r[2]];
    foreach (['4', '6'] as $v) if (count($buf[$v]) >= 1000) $flush($v);
}
$flush('4'); $flush('6');
$db->commit();
gzclose($in);
$msg = "Pays : {$count['4']} plages IPv4, {$count['6']} plages IPv6";
$db->prepare("INSERT INTO admin_log (at, action, detail) VALUES (?, 'geo_import', ?)")->execute([now(), $msg]);
echo $msg, "\n";
