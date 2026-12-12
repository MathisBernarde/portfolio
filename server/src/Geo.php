<?php
/* ==========================================================================
   Pays d'une adresse IP, depuis les tables DB-IP Lite (CC BY 4.0).
   L'adresse sert uniquement à cette recherche, elle n'est jamais enregistrée.
   ========================================================================== */
declare(strict_types=1);

final class Geo
{
    public static function country(PDO $db, string $ip): ?string
    {
        $bin = @inet_pton($ip);
        if ($bin === false) return null;
        if (strlen($bin) === 4) {
            $n = unpack('N', $bin)[1];
            $q = $db->prepare('SELECT ip_start, cc FROM ip4_country WHERE ip_end >= ? ORDER BY ip_end LIMIT 1');
            $q->execute([$n]);
            $r = $q->fetch();
            return $r && (int)$r['ip_start'] <= $n ? self::clean($r['cc']) : null;
        }
        // IPv4 encapsulée dans IPv6 (::ffff:1.2.3.4)
        if (str_starts_with($bin, str_repeat("\0", 10) . "\xff\xff")) return self::country($db, inet_ntop(substr($bin, 12)));
        $q = $db->prepare('SELECT ip_start, cc FROM ip6_country WHERE ip_end >= ? ORDER BY ip_end LIMIT 1');
        $q->execute([$bin]);
        $r = $q->fetch();
        return $r && strcmp($r['ip_start'], $bin) <= 0 ? self::clean($r['cc']) : null;
    }

    private static function clean(string $cc): ?string
    {
        return preg_match('/^[A-Z]{2}$/', $cc) && $cc !== 'ZZ' ? $cc : null;
    }
}
