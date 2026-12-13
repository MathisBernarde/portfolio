<?php
/* ==========================================================================
   Importe les tables DB-IP Lite (CC BY 4.0), mises à jour chaque mois :
   - pays d'une adresse : https://db-ip.com/db/download/ip-to-country-lite
   - réseau d'une adresse (numéro et nom) : https://db-ip.com/db/download/ip-to-asn-lite
   Cron mensuel. Une seule table : php import-geo.php --only=asn (ou country)
   Fichier local possible : php import-geo.php --only=asn /chemin/dbip-asn-lite.csv.gz
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
ini_set('memory_limit', '256M');

$only = null;
$file = null;
foreach (array_slice($argv, 1) as $a) {
    if (preg_match('/^--only=(country|asn)$/', $a, $m)) $only = $m[1];
    elseif ($a !== '') $file = $a;
}
$db = db();

/** Télécharge le fichier du mois (ou du mois précédent s'il n'est pas encore publié) */
function fetch_dbip(string $kind): string
{
    $file = sys_get_temp_dir() . "/dbip-$kind-lite.csv.gz";
    foreach ([date('Y-m'), date('Y-m', strtotime('first day of last month'))] as $m) {
        $url = "https://download.db-ip.com/free/dbip-$kind-lite-$m.csv.gz";
        $data = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 120, 'user_agent' => 'folio-geo-import']]));
        if ($data !== false && strlen($data) > 100000) {
            file_put_contents($file, $data);
            echo "Téléchargé : $url (" . round(strlen($data) / 1048576, 1) . " Mo)\n";
            return $file;
        }
    }
    exit("Téléchargement impossible ($kind).\n");
}

/** Lit le CSV et remplit ip4_<suffix> / ip6_<suffix> ; $row() renvoie la valeur à ranger ou null */
function import_ranges(PDO $db, string $file, string $suffix, string $col, callable $row): array
{
    $in = gzopen($file, 'r') ?: exit("Lecture impossible : $file\n");
    $db->beginTransaction();
    $db->exec("DELETE FROM ip4_$suffix");
    $db->exec("DELETE FROM ip6_$suffix");
    $buf = ['4' => [], '6' => []];
    $count = ['4' => 0, '6' => 0];
    $flush = function (string $v) use (&$buf, $db, &$count, $suffix, $col) {
        if (!$buf[$v]) return;
        $sql = "INSERT INTO ip{$v}_$suffix (ip_start, ip_end, $col) VALUES " . implode(',', array_fill(0, count($buf[$v]), '(?,?,?)'));
        $db->prepare($sql)->execute(array_merge(...$buf[$v]));
        $count[$v] += count($buf[$v]);
        $buf[$v] = [];
    };
    while (($line = gzgets($in)) !== false) {
        $r = str_getcsv(trim($line));
        if (count($r) < 3) continue;
        $val = $row($r);
        if ($val === null) continue;
        $a = @inet_pton($r[0]); $b = @inet_pton($r[1]);
        if ($a === false || $b === false || strlen($a) !== strlen($b)) continue;
        if (strlen($a) === 4) $buf['4'][] = [unpack('N', $a)[1], unpack('N', $b)[1], $val];
        else $buf['6'][] = [$a, $b, $val];
        foreach (['4', '6'] as $v) if (count($buf[$v]) >= 1000) $flush($v);
    }
    $flush('4'); $flush('6');
    $db->commit();
    gzclose($in);
    return $count;
}

$msgs = [];
if ($only === null || $only === 'country') {
    $f = $only === 'country' && $file ? $file : fetch_dbip('country');
    $c = import_ranges($db, $f, 'country', 'cc', fn(array $r) => preg_match('/^[A-Z]{2}$/', $r[2]) ? $r[2] : null);
    $msgs[] = "Pays : {$c['4']} plages IPv4, {$c['6']} plages IPv6";
}
if ($only === null || $only === 'asn') {
    $f = $only === 'asn' && $file ? $file : fetch_dbip('asn');
    $names = [];
    $c = import_ranges($db, $f, 'asn', 'asn', function (array $r) use (&$names) {
        if (count($r) < 4 || !ctype_digit($r[2])) return null;
        $asn = (int)$r[2];
        if ($asn <= 0 || $asn > 4294967295) return null;
        $names[$asn] = mb_substr(trim($r[3]), 0, 120);
        return $asn;
    });
    $db->beginTransaction();
    $db->exec('DELETE FROM asn_names');
    foreach (array_chunk($names, 1000, true) as $chunk) {
        $args = [];
        foreach ($chunk as $asn => $name) array_push($args, $asn, $name);
        $db->prepare('INSERT INTO asn_names (asn, name) VALUES ' . implode(',', array_fill(0, count($chunk), '(?,?)')))->execute($args);
    }
    $db->commit();
    $msgs[] = "Réseaux : {$c['4']} plages IPv4, {$c['6']} plages IPv6, " . count($names) . ' noms';
}
$msg = implode(' ; ', $msgs);
$db->prepare("INSERT INTO admin_log (at, action, detail) VALUES (?, 'geo_import', ?)")->execute([now(), $msg]);
echo $msg, "\n";
