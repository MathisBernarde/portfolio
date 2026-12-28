<?php
/* ==========================================================================
   Santé du serveur : les mêmes vérifications pour le tableau de bord (Santé, avec le détail)
   et pour /sante (lu chaque heure par GitHub Actions avec un jeton, seulement les noms en panne).
   ========================================================================== */
declare(strict_types=1);

final class Sante
{
    private const H = 3600;

    /** $db = false : sans les vérifications de la base (tests) ; $dir : dossier des repères (tests)
        @return list<array{k:string,label:string,ok:bool,detail:string}> */
    public static function checks(PDO|false|null $db = null, ?string $dir = null): array
    {
        $out = [];
        $add = static function (string $k, string $label, bool $ok, string $detail) use (&$out): void {
            $out[] = ['k' => $k, 'label' => $label, 'ok' => $ok, 'detail' => $detail];
        };
        $dir ??= (string)env('SANTE_DIR', '/var/lib/folio/sante');

        // Base, tâche de nuit (4 h 25), Google et Bing (7 h 15 et 19 h 15)
        if ($db !== false) try {
            $db ??= db();
            $night = $db->query("SELECT MAX(at) FROM admin_log WHERE action = 'nightly'")->fetchColumn();
            $add('tache-de-nuit', 'Tâche de nuit', $night && strtotime($night) >= time() - 26 * self::H,
                $night ? 'dernière : ' . self::when(strtotime($night)) : 'jamais lancée');
            foreach (['google' => 'Google Search Console', 'bing' => 'Bing Webmaster Tools'] as $s => $label) {
                $run = json_decode((string)$db->query("SELECT v FROM search_meta WHERE k = 'run_$s'")->fetchColumn(), true);
                if (!$run) { $add($s, $label, true, 'pas branché'); continue; }
                $t = strtotime((string)($run['at'] ?? ''));
                $fresh = $t && $t >= time() - 13 * self::H;
                $err = $run['errors'][0] ?? '';
                $add($s, $label, !empty($run['ok']) && $fresh,
                    'dernier passage : ' . ($t ? self::when($t) : '?') . ' · ' . (int)($run['calls'] ?? 0) . ' appels'
                    . ($err ? ' · ' . mb_substr((string)$err, 0, 160) : '') . (!$fresh ? ' · plus de 13 h' : ''));
            }
        } catch (Throwable) {
            $add('base', 'Base de données', false, 'connexion impossible');
        }

        // Sauvegarde de la nuit (deploy/sauvegarde.sh) et sa copie sur le PC (au plus tard tous les 7 jours)
        $t = self::stamp($dir . '/sauvegarde');
        $add('sauvegarde', 'Sauvegarde de la nuit', $t !== null && $t >= time() - 26 * self::H, $t ? 'dernière : ' . self::when($t) : 'aucune trace');
        $t = self::stamp($dir . '/copie-pc');
        $add('copie-pc', 'Copie sur le PC', $t !== null && $t >= time() - 7 * 24 * self::H, $t ? 'dernière : ' . self::when($t) . ' (alerte après 7 jours)' : 'aucune copie');

        // Certificats des sites du serveur : renouvelés à 30 jours de l'échéance, alerte s'il en reste moins de 14
        $doms = array_values(array_filter(array_map('trim', explode(',', (string)env('SANTE_DOMAINES', '')))));
        $parts = []; $certOk = true;
        foreach ($doms as $d) {
            $days = self::certDays($d);
            if ($days === null || $days < 14) $certOk = false;
            $parts[] = $d . ' : ' . ($days === null ? 'illisible' : $days . ' j');
        }
        if ($doms) $add('certificats', 'Certificats HTTPS', $certOk, implode(' · ', $parts));

        // Disque : au moins 10 % libre
        $tot = @disk_total_space('/'); $free = @disk_free_space('/');
        if ($tot && $free !== false) $add('disque', 'Disque', $free / $tot >= 0.10,
            round(100 - $free / $tot * 100) . ' % utilisé · ' . number_format($free / 1073741824, 1, ',', ' ') . ' Go libres');

        // security.txt : sa date d'expiration doit être à plus de 30 jours (à repousser chaque année)
        foreach ([APP_DIR . '/../public/.well-known/security.txt', APP_DIR . '/../.well-known/security.txt'] as $sec) {
            if (!is_file($sec)) continue;
            if (preg_match('/^Expires:\s*(\S+)/mi', (string)file_get_contents($sec), $m) && ($e = strtotime($m[1]))) {
                $add('security.txt', 'security.txt', $e >= time() + 30 * 24 * self::H, 'expire le ' . date('d/m/Y', $e) . ' (à repousser avant)');
            }
            break;
        }
        return $out;
    }

    /** Noms des points en panne (pour /sante) */
    public static function failures(): array
    {
        return array_values(array_map(static fn($c) => $c['k'], array_filter(self::checks(), static fn($c) => !$c['ok'])));
    }

    private static function stamp(string $f): ?int
    {
        $t = is_file($f) ? (int)trim((string)file_get_contents($f)) : 0;
        return $t > 0 ? $t : null;
    }

    private static function when(int $t): string
    {
        $a = time() - $t;
        $ago = $a < 3600 ? max(1, intdiv($a, 60)) . ' min' : ($a < 172800 ? intdiv($a, 3600) . ' h' : intdiv($a, 86400) . ' j');
        return date('d/m H:i', $t) . " (il y a $ago)";
    }

    /** Jours restants du certificat servi pour ce nom, lu sur le serveur lui-même */
    private static function certDays(string $domain): ?int
    {
        $ctx = stream_context_create(['ssl' => ['capture_peer_cert' => true, 'peer_name' => $domain, 'verify_peer' => false, 'verify_peer_name' => false, 'SNI_enabled' => true]]);
        $c = @stream_socket_client('ssl://127.0.0.1:443', $errno, $err, 5, STREAM_CLIENT_CONNECT, $ctx);
        $cert = $c ? (stream_context_get_params($c)['options']['ssl']['peer_certificate'] ?? null) : null;
        $info = $cert ? openssl_x509_parse($cert) : null;
        return $info ? intdiv((int)$info['validTo_time_t'] - time(), 86400) : null;
    }
}
