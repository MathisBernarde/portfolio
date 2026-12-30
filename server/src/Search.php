<?php
/* ==========================================================================
   Recherche : chiffres de Google (Search Console) et de Bing (Webmaster Tools),
   récupérés par le serveur et rangés dans la base (onglet « Recherche »).

   - Google : compte de service (fichier JSON créé dans Google Cloud, ajouté comme
     utilisateur de la propriété mathis-bernarde.fr), jeton OAuth signé en RS256,
     droit de LECTURE seule (webmasters.readonly) : rien ne peut être modifié.
   - Bing : clé d'API (Paramètres → Accès API), format JSON de l'API Webmaster.
   - Les clés sont dans un fichier hors du site (SEARCH_KEYS, 600, propriétaire www-data),
     jamais renvoyées au navigateur ni écrites dans un journal.
   - Aucune donnée de visiteur : des totaux fournis par Google et Bing.
   Lancé par bin/search.php (cron, deux fois par jour) ou par le bouton « Actualiser ».
   ========================================================================== */
declare(strict_types=1);

final class Search
{
    /** Types de résultats Google (le type « ia » = aperçus et mode IA, scope generativeAi) */
    public const TYPES = ['web', 'image', 'video', 'news', 'discover', 'googleNews'];
    /** Types qui acceptent la dimension « requête » */
    private const WITH_QUERY = ['web', 'image', 'video', 'news'];
    private const BING_URLS_PER_RUN = 10;   // adresses vérifiées par passage (Bing limite les appels par site)
    private const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
    /** Pays : ISO 3166 alpha-3 (Google) → alpha-2 (drapeaux et noms du tableau de bord) */
    private const ISO3 = 'afgAFalaAXalbALdzaDZasmASandADagoAOaiaAIataAQatgAGargARarmAMabwAWausAUautATazeAZbhsBSbhrBHbgdBDbrbBBblrBYbelBEblzBZbenBJbmuBMbtnBTbolBObesBQbihBAbwaBWbvtBVbraBRiotIObrnBNbgrBGbfaBFbdiBIcpvCVkhmKHcmrCMcanCAcymKYcafCFtcdTDchlCLchnCNcxrCXcckCCcolCOcomKMcogCGcodCDcokCKcriCRcivCIhrvHRcubCUcuwCWcypCYczeCZdnkDKdjiDJdmaDMdomDOecuECegyEGslvSVgnqGQeriERestEEswzSZethETflkFKfroFOfjiFJfinFIfraFRgufGFpyfPFatfTFgabGAgmbGMgeoGEdeuDEghaGHgibGIgrcGRgrlGLgrdGDglpGPgumGUgtmGTggyGGginGNgnbGWguyGYhtiHThmdHMvatVAhndHNhkgHKhunHUislISindINidnIDirnIRirqIQirlIEimnIMisrILitaITjamJMjpnJPjeyJEjorJOkazKZkenKEkirKIprkKPkorKRkwtKWkgzKGlaoLAlvaLVlbnLBlsoLSlbrLRlbyLYlieLIltuLTluxLUmacMOmdgMGmwiMWmysMYmdvMVmliMLmltMTmhlMHmtqMQmrtMRmusMUmytYTmexMXfsmFMmdaMDmcoMCmngMNmneMEmsrMSmarMAmozMZmmrMMnamNAnruNRnplNPnldNLnclNCnzlNZnicNInerNEngaNGniuNUnfkNFmkdMKmnpMPnorNOomnOMpakPKplwPWpsePSpanPApngPGpryPYperPEphlPHpcnPNpolPLprtPTpriPRqatQAreuRErouROrusRUrwaRWblmBLshnSHknaKNlcaLCmafMFspmPMvctVCwsmWSsmrSMstpSTsauSAsenSNsrbRSsycSCsleSLsgpSGsxmSXsvkSKsvnSIslbSBsomSOzafZAsgsGSssdSSespESlkaLKsdnSDsurSRsjmSJsweSEcheCHsyrSYtwnTWtjkTJtzaTZthaTHtlsTLtgoTGtklTKtonTOttoTTtunTNturTRtkmTMtcaTCtuvTVugaUGukrUAareAEgbrGBusaUSumiUMuryUYuzbUZvutVUvenVEvnmVNvgbVGvirVIwlfWFeshEHyemYEzmbZMzweZWxkkXK';

    private PDO $db;
    private array $keys;
    private ?string $token = null;
    private int $calls = 0;
    private array $errors = [];
    /** Requêtes HTTP : remplaçable dans les tests (fn(method, url, body, headers) => [code, texte]) */
    public static $transport = null;

    public function __construct(PDO $db)
    {
        $this->db = $db;
        $this->keys = self::keys();
    }

    /* ================================================================ Clés */
    public static function keysPath(): string { return env('SEARCH_KEYS', '/var/lib/folio/search/keys.json'); }

    public static function keys(): array
    {
        $f = self::keysPath();
        return is_readable($f) ? (json_decode((string)file_get_contents($f), true) ?: []) : [];
    }

    private static function writeKeys(array $k): void
    {
        $f = self::keysPath();
        $dir = dirname($f);
        if (!is_dir($dir) && !@mkdir($dir, 0700, true)) throw new RuntimeException('dossier des clés introuvable');
        $tmp = $f . '.tmp';
        $old = umask(0077);
        $ok = file_put_contents($tmp, json_encode($k, JSON_UNESCAPED_SLASHES)) !== false && chmod($tmp, 0600) && rename($tmp, $f);
        umask($old);
        if (!$ok) throw new RuntimeException('écriture des clés impossible');
    }

    /** Fichier JSON du compte de service : seuls les champs utiles sont gardés. Renvoie l'adresse du compte. */
    public static function saveGoogle(string $json): string
    {
        $j = json_decode($json, true);
        if (!is_array($j) || ($j['type'] ?? '') !== 'service_account') throw new InvalidArgumentException('not_service_account');
        $email = (string)($j['client_email'] ?? '');
        $pem = (string)($j['private_key'] ?? '');
        if (!preg_match('/^[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com$/', $email)) throw new InvalidArgumentException('email');
        if (!openssl_pkey_get_private($pem)) throw new InvalidArgumentException('private_key');
        $k = self::keys();
        $k['google'] = ['client_email' => $email, 'private_key' => $pem, 'private_key_id' => (string)($j['private_key_id'] ?? ''),
            'project_id' => (string)($j['project_id'] ?? ''), 'saved_at' => now()];
        self::writeKeys($k);
        return $email;
    }

    public static function saveBing(string $key): void
    {
        $key = trim($key);
        if (!preg_match('/^[A-Za-z0-9]{16,64}$/', $key)) throw new InvalidArgumentException('bing_key');
        $k = self::keys();
        $k['bing'] = ['key' => $key, 'saved_at' => now()];
        self::writeKeys($k);
    }

    /** Remet les clés d'avant (une clé refusée par Google ou Bing ne remplace pas une clé qui marchait) */
    public static function restore(array $keys): void { self::writeKeys($keys); }

    /** Le test a-t-il échoué parce que la clé elle-même est refusée ? */
    public static function badKey(array $test): bool
    {
        return !$test['ok'] && preg_match('/InvalidApiKey|jeton refusé|HTTP 401|invalid_grant/i', (string)($test['error'] ?? '')) === 1;
    }

    public static function forget(string $which): void
    {
        $k = self::keys();
        unset($k[$which]);
        self::writeKeys($k);
    }

    /** Ce que le tableau de bord peut afficher : jamais une clé */
    public static function status(): array
    {
        $k = self::keys();
        return [
            'google' => isset($k['google']) ? ['email' => $k['google']['client_email'], 'project' => $k['google']['project_id'], 'saved_at' => $k['google']['saved_at']] : null,
            'bing' => isset($k['bing']) ? ['end' => substr($k['bing']['key'], -4), 'saved_at' => $k['bing']['saved_at']] : null,
            'writable' => is_writable(dirname(self::keysPath())),
        ];
    }

    /* ================================================================ Outils */
    public static function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }

    /** Jeton signé (RFC 7519, RS256) échangé contre un jeton d'accès Google */
    public static function jwt(array $sa, int $now, string $aud): string
    {
        $head = ['alg' => 'RS256', 'typ' => 'JWT'] + (($sa['private_key_id'] ?? '') !== '' ? ['kid' => $sa['private_key_id']] : []);
        $claims = ['iss' => $sa['client_email'], 'scope' => self::SCOPE, 'aud' => $aud, 'iat' => $now, 'exp' => $now + 3600];
        $data = self::b64u(json_encode($head)) . '.' . self::b64u(json_encode($claims, JSON_UNESCAPED_SLASHES));
        if (!openssl_sign($data, $sig, $sa['private_key'], OPENSSL_ALGO_SHA256)) throw new RuntimeException('signature impossible');
        return $data . '.' . self::b64u($sig);
    }

    /** "/Date(1316156400000-0700)/" → "2011-09-16" (date du jour annoncée par Bing) */
    public static function bingDate(?string $s): ?string
    {
        if (!$s || !preg_match('~/Date\((-?\d+)([+-]\d{4})?\)/~', $s, $m)) return null;
        $t = intdiv((int)$m[1], 1000);
        if (!empty($m[2])) $t += ((int)substr($m[2], 1, 2) * 3600 + (int)substr($m[2], 3, 2) * 60) * ($m[2][0] === '-' ? -1 : 1);
        return gmdate('Y-m-d', $t);
    }

    public static function bingDateTime(?string $s): ?string
    {
        if (!$s || !preg_match('~/Date\((-?\d+)([+-]\d{4})?\)/~', $s, $m)) return null;
        $t = intdiv((int)$m[1], 1000);
        return $t > 0 ? date('Y-m-d H:i:s', $t) : null;
    }

    public static function country(string $iso3): string
    {
        $i = strpos(self::ISO3, strtolower($iso3));
        while ($i !== false && $i % 5 !== 0) $i = strpos(self::ISO3, strtolower($iso3), $i + 1);
        return $i === false ? '??' : substr(self::ISO3, $i + 3, 2);
    }

    /** Date et heure RFC 3339 (Google) → heure de Paris */
    public static function dt(?string $s): ?string
    {
        if (!$s) return null;
        $t = strtotime($s);
        return $t ? date('Y-m-d H:i:s', $t) : null;
    }

    private static function cut(?string $s, int $n): string { return mb_substr((string)$s, 0, $n); }
    private static function k(string ...$p): string { return md5(implode("\x1f", $p), true); }

    /** Pages du site : celles du plan du site (fichier servi, sinon celui du dépôt) */
    public static function sitemapUrls(): array
    {
        foreach ([APP_DIR . '/../public/sitemap.xml', APP_DIR . '/../sitemap.xml'] as $f) {
            if (!is_readable($f)) continue;
            preg_match_all('~<loc>([^<]+)</loc>~', (string)file_get_contents($f), $m);
            return array_values(array_unique($m[1]));
        }
        return [];
    }

    private function http(string $method, string $url, ?string $body = null, array $headers = []): array
    {
        $this->calls++;
        if (self::$transport) return (self::$transport)($method, $url, $body, $headers);
        $ctx = stream_context_create(['http' => [
            'method' => $method, 'timeout' => 40, 'ignore_errors' => true,
            'header' => implode("\r\n", array_merge(['User-Agent: folio-recherche', 'Accept: application/json'], $headers)) . "\r\n",
            'content' => $body ?? '',
        ]]);
        $raw = @file_get_contents($url, false, $ctx);
        $code = 0;
        foreach ($http_response_header ?? [] as $h) if (preg_match('~^HTTP/\S+ (\d{3})~', $h, $m)) $code = (int)$m[1];
        return [$code, $raw === false ? '' : $raw];
    }

    /**
     * Plusieurs requêtes en même temps. Google met 6,5 s à répondre à chaque inspection d'adresse (mesuré le 24/12/2026) :
     * 38 pages l'une après l'autre prenaient 249 s. Le serveur n'a pas l'extension curl : sockets non bloquants, HTTP/1.0
     * (réponse sans découpage en morceaux, connexion fermée par le serveur à la fin).
     * @param array<int, array{0:string,1:string,2:?string,3:array}> $reqs [méthode, adresse, corps, en-têtes]
     * @return array<int, array{0:int,1:string}> [code HTTP, corps], dans l'ordre des requêtes
     */
    private function httpMany(array $reqs, int $timeout = 40): array
    {
        $out = [];
        if (self::$transport) {
            foreach ($reqs as $i => [$m, $u, $b, $h]) $out[$i] = $this->http($m, $u, $b, $h);
            return $out;
        }
        $socks = $buf = [];
        foreach ($reqs as $i => [$method, $url, $body, $headers]) {
            $this->calls++;
            $out[$i] = [0, ''];
            $p = parse_url($url);
            $tls = ($p['scheme'] ?? '') === 'https';
            $host = (string)($p['host'] ?? '');
            $port = (int)($p['port'] ?? ($tls ? 443 : 80));
            $sock = @stream_socket_client(($tls ? 'tls://' : 'tcp://') . "$host:$port", $errno, $errstr, 15, STREAM_CLIENT_CONNECT,
                stream_context_create(['ssl' => ['peer_name' => $host, 'verify_peer' => true, 'verify_peer_name' => true]]));
            if (!$sock) continue;
            $body ??= '';
            $path = ($p['path'] ?? '/') . (isset($p['query']) ? '?' . $p['query'] : '');
            fwrite($sock, "$method $path HTTP/1.0\r\nHost: $host\r\n"
                . implode("\r\n", array_merge(['User-Agent: folio-recherche', 'Accept: application/json', 'Content-Length: ' . strlen($body)], $headers))
                . "\r\n\r\n" . $body);
            stream_set_blocking($sock, false);
            $socks[$i] = $sock;
            $buf[$i] = '';
        }
        $end = microtime(true) + $timeout;
        while ($socks && microtime(true) < $end) {
            $r = array_values($socks);
            $w = $e = null;
            if (@stream_select($r, $w, $e, 1) === false) break;
            // Tous relus à chaque tour : avec TLS, des octets peuvent attendre dans le tampon sans que select le signale
            foreach ($socks as $i => $sock) {
                $chunk = fread($sock, 65536);
                if ($chunk !== false && $chunk !== '') $buf[$i] .= $chunk;
                if (feof($sock)) { fclose($sock); unset($socks[$i]); }
            }
        }
        foreach ($socks as $i => $sock) { fclose($sock); unset($buf[$i]); }   // trop long : code 0
        foreach ($buf as $i => $raw) {
            [$head, $body] = array_pad(explode("\r\n\r\n", $raw, 2), 2, '');
            $out[$i] = [preg_match('~^HTTP/\S+ (\d{3})~', $head, $m) ? (int)$m[1] : 0, $body];
        }
        return $out;
    }

    /** Erreur notée (jamais l'adresse complète : elle porte la clé de Bing) */
    private function fail(string $where, Throwable|string $e): void
    {
        $msg = is_string($e) ? $e : $e->getMessage();
        $msg = preg_replace('/apikey=[^&\s]+/i', 'apikey=…', $msg);
        $this->errors[] = self::cut("$where : $msg", 300);
    }

    private function meta(string $k, mixed $v): void
    {
        $this->db->prepare('REPLACE INTO search_meta (k, v, at) VALUES (?, ?, ?)')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), now()]);
    }

    /* ================================================================ Google */
    private function gUrl(string $kind): string
    {
        return match ($kind) {
            'token' => env('SEARCH_GOOGLE_TOKEN', 'https://oauth2.googleapis.com/token'),
            'api' => rtrim(env('SEARCH_GOOGLE_API', 'https://www.googleapis.com/webmasters/v3'), '/'),
            'inspect' => env('SEARCH_GOOGLE_INSPECT', 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect'),
        };
    }

    /** Domaine suivi (SEARCH_HOST pour les essais en local, sinon l'adresse du site) */
    public static function host(): string { return env('SEARCH_HOST', env('APP_HOST', 'mathis-bernarde.fr')); }
    public static function gSite(): string { return 'sc-domain:' . self::host(); }

    private function gToken(): string
    {
        if ($this->token) return $this->token;
        $sa = $this->keys['google'] ?? null;
        if (!$sa) throw new RuntimeException('compte de service absent');
        $aud = $this->gUrl('token');
        [$code, $raw] = $this->http('POST', $aud, http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => self::jwt($sa, time(), $aud)]),
            ['Content-Type: application/x-www-form-urlencoded']);
        $j = json_decode($raw, true);
        if ($code !== 200 || empty($j['access_token'])) throw new RuntimeException('jeton refusé (HTTP ' . $code . ') : ' . self::cut(($j['error_description'] ?? $j['error'] ?? $raw), 160));
        return $this->token = $j['access_token'];
    }

    private function gCall(string $method, string $url, ?array $body = null): array
    {
        [$code, $raw] = $this->http($method, $url, $body === null ? null : json_encode($body, JSON_UNESCAPED_SLASHES),
            ['Authorization: Bearer ' . $this->gToken(), 'Content-Type: application/json']);
        $j = json_decode($raw, true);
        if ($code !== 200) throw new RuntimeException('HTTP ' . $code . ' ' . self::cut($j['error']['message'] ?? $raw, 200));
        return is_array($j) ? $j : [];
    }

    /** searchAnalytics.query, toutes les pages de résultats */
    private function gQuery(array $body): array
    {
        $url = $this->gUrl('api') . '/sites/' . rawurlencode(self::gSite()) . '/searchAnalytics/query';
        $rows = [];
        $start = 0;
        do {
            $r = $this->gCall('POST', $url, $body + ['rowLimit' => 25000, 'startRow' => $start, 'dataState' => $body['dataState'] ?? 'all']);
            $chunk = $r['rows'] ?? [];
            array_push($rows, ...$chunk);
            $start += count($chunk);
        } while (count($chunk) === 25000 && $start < 400000);
        return $rows;
    }

    /** Test rapide (enregistrement des clés) : jeton + accès à la propriété */
    public function testGoogle(): array
    {
        $sites = $this->gCall('GET', $this->gUrl('api') . '/sites')['siteEntry'] ?? [];
        foreach ($sites as $s) if ($s['siteUrl'] === self::gSite()) return ['ok' => true, 'permission' => $s['permissionLevel'] ?? '?'];
        return ['ok' => false, 'error' => 'propriété ' . self::gSite() . ' introuvable : ajoute le compte de service dans Search Console (Paramètres → Utilisateurs et autorisations)',
            'sites' => array_column($sites, 'siteUrl')];
    }

    public function syncGoogle(bool $full = false): array
    {
        $t0 = microtime(true);
        $this->calls = 0;
        $this->errors = [];
        $stored = ['rows' => 0, 'dims' => 0, 'inspected' => 0];
        try {
            $site = $this->testGoogle();
            $this->meta('gsc_site', $site + ['site' => self::gSite()]);
            if (!$site['ok']) throw new RuntimeException($site['error']);

            $empty = !(int)$this->db->query('SELECT COUNT(*) FROM gsc_dims')->fetchColumn();
            $end = date('Y-m-d');
            // Première fois : tout l'historique gardé par Google (16 mois) ; ensuite les 10 derniers jours,
            // réécrits à chaque passage (les chiffres des 2-3 derniers jours sont encore provisoires)
            $start = $full || $empty ? date('Y-m-d', strtotime('-16 months')) : date('Y-m-d', strtotime('-10 days'));
            $range = ['startDate' => $start, 'endDate' => $end];

            foreach (self::TYPES as $type) $stored = self::add($stored, $this->gType($type, $range, $type));
            $stored = self::add($stored, $this->gType('web', $range, 'ia', ['scope' => 'generativeAi']));
            $stored['dims'] += $this->gExtras($range);
            $this->gSitemaps();
            $stored['inspected'] = $this->gInspect();
        } catch (Throwable $e) {
            $this->fail('Google', $e);
        }
        $res = ['at' => now(), 'ok' => !$this->errors, 'calls' => $this->calls, 'stored' => $stored, 'errors' => $this->errors, 'seconds' => round(microtime(true) - $t0, 1)];
        $this->meta('run_google', $res);
        return $res;
    }

    private static function add(array $a, array $b): array { foreach ($b as $k => $v) $a[$k] = ($a[$k] ?? 0) + $v; return $a; }

    /** Un type de résultats : totaux par jour, pays, appareil, page, requête, puis le détail requête × page × pays × appareil */
    private function gType(string $type, array $range, string $as, array $extra = []): array
    {
        $base = $range + ($type === 'web' ? [] : ['type' => $type]) + $extra;
        // Aperçus et mode IA (scope generativeAi) : Google refuse tout regroupement par requête
        // (« Request for scope GENERATIVE_AI cannot be grouped by QUERY », relevé le 24/12/2026)
        $withQuery = in_array($type, self::WITH_QUERY, true) && empty($extra['scope']);
        $dims = [];
        $sets = ['total' => [], 'country' => ['country'], 'device' => ['device'], 'page' => ['page']];
        if ($withQuery) $sets['query'] = ['query'];
        foreach ($sets as $dim => $d) {
            try {
                foreach ($this->gQuery($base + ['dimensions' => array_merge(['date'], $d)]) as $r) {
                    $val = $d ? (string)$r['keys'][1] : '';
                    if ($dim === 'country') $val = self::country($val);
                    if ($dim === 'device') $val = strtolower($val);
                    $dims[] = [$r['keys'][0], $as, $dim, self::cut($val, 255), $r];
                }
            } catch (Throwable $e) {
                // Discover et Google Actualités n'acceptent pas toutes les dimensions : pas une erreur si le type n'a aucune donnée
                if ($dim === 'total') { if (!str_contains($e->getMessage(), 'HTTP 400')) $this->fail("Google $as", $e); return ['dims' => 0, 'rows' => 0]; }
                if (!str_contains($e->getMessage(), 'HTTP 400')) $this->fail("Google $as/$dim", $e);
            }
        }
        $rows = [];
        if ($withQuery && $dims) {
            try {
                foreach ($this->gQuery($base + ['dimensions' => ['date', 'query', 'page', 'country', 'device']]) as $r) $rows[] = $r;
            } catch (Throwable $e) { $this->fail("Google $as/détail", $e); }
        }
        $this->db->beginTransaction();
        try {
            $this->db->prepare('DELETE FROM gsc_dims WHERE type = ? AND dim IN (\'total\', \'country\', \'device\', \'page\', \'query\') AND day BETWEEN ? AND ?')
                ->execute([$as, $range['startDate'], $range['endDate']]);
            $ins = $this->db->prepare('INSERT INTO gsc_dims (day, type, dim, val, clicks, impressions, position) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE clicks = clicks + VALUES(clicks), impressions = impressions + VALUES(impressions), position = VALUES(position)');
            foreach ($dims as [$day, $t, $dim, $val, $r]) $ins->execute([$day, $t, $dim, $val, (int)$r['clicks'], (int)$r['impressions'], isset($r['position']) ? round((float)$r['position'], 2) : null]);
            if ($rows || $withQuery) {
                $this->db->prepare('DELETE FROM gsc_rows WHERE type = ? AND day BETWEEN ? AND ?')->execute([$as, $range['startDate'], $range['endDate']]);
                $insR = $this->db->prepare('INSERT INTO gsc_rows (day, type, k, query, page, country, device, clicks, impressions, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE clicks = clicks + VALUES(clicks), impressions = impressions + VALUES(impressions)');
                foreach ($rows as $r) {
                    [$day, $q, $p, $c, $d] = $r['keys'];
                    $q = self::cut($q, 255); $p = self::cut($p, 255); $c = self::country($c); $d = strtolower($d);
                    $insR->execute([$day, $as, self::k($q, $p, $c, $d), $q, $p, $c, $d, (int)$r['clicks'], (int)$r['impressions'], isset($r['position']) ? round((float)$r['position'], 2) : null]);
                }
            }
            $this->db->commit();
        } catch (Throwable $e) { $this->db->rollBack(); throw $e; }
        return ['dims' => count($dims), 'rows' => count($rows)];
    }

    /** Apparences dans les résultats, recherches de la marque (ton nom) ou non, heure par heure */
    private function gExtras(array $range): int
    {
        $put = [];
        // Apparence (extraits enrichis, vidéo…) : Google ne la combine à aucune autre dimension, donc un appel par jour (30 derniers jours au plus)
        $from = max($range['startDate'], date('Y-m-d', strtotime('-30 days')));
        $hasWeb = $this->db->prepare("SELECT day FROM gsc_dims WHERE type = 'web' AND dim = 'total' AND day BETWEEN ? AND ? AND impressions > 0");
        $hasWeb->execute([$from, $range['endDate']]);
        foreach ($hasWeb->fetchAll(PDO::FETCH_COLUMN) as $day) {
            try {
                foreach ($this->gQuery(['startDate' => $day, 'endDate' => $day, 'dimensions' => ['searchAppearance']]) as $r) $put[] = [$day, 'web', 'appearance', $r['keys'][0], $r];
            } catch (Throwable $e) { $this->fail('Google apparences', $e); break; }
        }
        foreach (['BRANDED', 'NON_BRANDED'] as $b) {
            try {
                foreach ($this->gQuery($range + ['dimensions' => ['date'], 'dimensionFilterGroups' => [['filters' => [['dimension' => 'brandedClassification', 'operator' => 'equals', 'expression' => $b]]]]]) as $r)
                    $put[] = [$r['keys'][0], 'web', 'branded', $b, $r];
            } catch (Throwable $e) { if (!str_contains($e->getMessage(), 'HTTP 400')) $this->fail('Google marque', $e); break; }
        }
        try {
            $h0 = date('Y-m-d', strtotime('-10 days'));
            foreach ($this->gQuery(['startDate' => $h0, 'endDate' => $range['endDate'], 'dimensions' => ['hour'], 'dataState' => 'hourly_all']) as $r) {
                $t = strtotime($r['keys'][0]);
                if ($t) $put[] = [date('Y-m-d', $t), 'web', 'hour', date('Y-m-d H:00', $t), $r];
            }
        } catch (Throwable $e) { if (!str_contains($e->getMessage(), 'HTTP 400')) $this->fail('Google heures', $e); }
        if (!$put) return 0;
        $this->db->beginTransaction();
        try {
            // Jours réécrits : ceux qui viennent d'être relus, pour chaque dimension
            $del = $this->db->prepare('DELETE FROM gsc_dims WHERE type = ? AND dim = ? AND day = ?');
            foreach (array_unique(array_map(fn ($p) => "$p[1]|$p[2]|$p[0]", $put)) as $key) $del->execute(explode('|', $key));
            $ins = $this->db->prepare('REPLACE INTO gsc_dims (day, type, dim, val, clicks, impressions, position) VALUES (?, ?, ?, ?, ?, ?, ?)');
            foreach ($put as [$day, $t, $dim, $val, $r]) $ins->execute([$day, $t, $dim, self::cut((string)$val, 255), (int)$r['clicks'], (int)$r['impressions'], isset($r['position']) ? round((float)$r['position'], 2) : null]);
            $this->db->commit();
        } catch (Throwable $e) { $this->db->rollBack(); throw $e; }
        return count($put);
    }

    private function gSitemaps(): void
    {
        try {
            $list = $this->gCall('GET', $this->gUrl('api') . '/sites/' . rawurlencode(self::gSite()) . '/sitemaps')['sitemap'] ?? [];
        } catch (Throwable $e) { $this->fail('Google plans du site', $e); return; }
        $this->db->exec('DELETE FROM gsc_sitemaps');
        $ins = $this->db->prepare('INSERT INTO gsc_sitemaps (path, type, last_submitted, last_downloaded, is_pending, is_index, warnings, errors, contents, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($list as $s) $ins->execute([self::cut($s['path'] ?? '', 255), $s['type'] ?? null, self::dt($s['lastSubmitted'] ?? null), self::dt($s['lastDownloaded'] ?? null),
            (int)!empty($s['isPending']), (int)!empty($s['isSitemapsIndex']), (int)($s['warnings'] ?? 0), (int)($s['errors'] ?? 0),
            json_encode($s['contents'] ?? [], JSON_UNESCAPED_SLASHES), now()]);
    }

    /** Inspection d'URL : état d'indexation de chaque page (2 000 par jour permis, le site en a une quarantaine) */
    private function gInspect(): int
    {
        $urls = self::sitemapUrls();
        $seen = $this->db->query("SELECT DISTINCT val FROM gsc_dims WHERE type = 'web' AND dim = 'page' AND day >= CURDATE() - INTERVAL 90 DAY")->fetchAll(PDO::FETCH_COLUMN);
        $urls = array_slice(array_values(array_unique(array_merge($urls, $seen))), 0, 300);
        $prev = $this->db->query('SELECT url, verdict, coverage FROM gsc_inspect')->fetchAll(PDO::FETCH_UNIQUE);
        $up = $this->db->prepare('REPLACE INTO gsc_inspect (url, checked_at, verdict, coverage, robots, indexing, fetch_state, last_crawl, crawled_as, google_canonical, user_canonical,
            sitemaps, referring, rich, link, error) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $log = $this->db->prepare('INSERT IGNORE INTO gsc_inspect_log (url, at, verdict, coverage) VALUES (?, ?, ?, ?)');
        $n = 0;
        // Par lots de 8 en même temps (quota de Google : 600 inspections par minute, 2000 par jour et par propriété).
        // Une erreur passagère de Google (500, 503, pas de réponse) est retentée une fois, après les autres pages.
        $queue = array_chunk($urls, 8);
        $again = [];
        $retried = [];
        while ($batch = array_shift($queue)) {
            $reqs = [];
            foreach ($batch as $u) $reqs[] = ['POST', $this->gUrl('inspect'), json_encode(['inspectionUrl' => $u, 'siteUrl' => self::gSite(), 'languageCode' => 'fr-FR'], JSON_UNESCAPED_SLASHES),
                ['Authorization: Bearer ' . $this->gToken(), 'Content-Type: application/json']];
            $stop = false;
            foreach ($this->httpMany($reqs) as $j => [$code, $raw]) {
                $u = $batch[$j];
                $res = json_decode($raw, true);
                if ($code !== 200) {
                    if (($code === 0 || $code >= 500) && !isset($retried[$u])) { $retried[$u] = true; $again[] = $u; continue; }
                    $this->fail('Google inspection ' . $u, 'HTTP ' . $code . ' ' . self::cut($res['error']['message'] ?? ($code ? $raw : 'pas de réponse'), 200));
                    if ($code === 429 || $code === 403) $stop = true;
                    continue;
                }
                $r = $res['inspectionResult'] ?? [];
                $s = $r['indexStatusResult'] ?? [];
                $rich = [];
                foreach ($r['richResultsResult']['detectedItems'] ?? [] as $d) {
                    $issues = [];
                    foreach ($d['items'] ?? [] as $it) foreach ($it['issues'] ?? [] as $is) $issues[] = [$is['severity'] ?? '', $is['issueMessage'] ?? ''];
                    $rich[] = ['type' => $d['richResultType'] ?? '?', 'items' => count($d['items'] ?? []), 'issues' => $issues];
                }
                $verdict = $s['verdict'] ?? null;
                $coverage = self::cut($s['coverageState'] ?? null, 120);
                $up->execute([self::cut($u, 255), now(), $verdict, $coverage, $s['robotsTxtState'] ?? null, $s['indexingState'] ?? null, $s['pageFetchState'] ?? null,
                    self::dt($s['lastCrawlTime'] ?? null), $s['crawledAs'] ?? null, self::cut($s['googleCanonical'] ?? null, 255) ?: null, self::cut($s['userCanonical'] ?? null, 255) ?: null,
                    json_encode($s['sitemap'] ?? [], JSON_UNESCAPED_SLASHES), json_encode(array_slice($s['referringUrls'] ?? [], 0, 20), JSON_UNESCAPED_SLASHES),
                    json_encode(['verdict' => $r['richResultsResult']['verdict'] ?? null, 'items' => $rich], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
                    self::cut($r['inspectionResultLink'] ?? null, 500) ?: null, null]);
                $old = $prev[$u] ?? null;
                if (!$old || $old['verdict'] !== $verdict || $old['coverage'] !== $coverage) $log->execute([self::cut($u, 255), now(), $verdict, $coverage]);
                $n++;
            }
            if ($stop) break;
            if (!$queue && $again) { sleep(2); $queue = array_chunk($again, 8); $again = []; }
        }
        return $n;
    }

    /* ================================================================ Bing */
    private function bGet(string $method, array $params = []): mixed
    {
        $key = $this->keys['bing']['key'] ?? null;
        if (!$key) throw new RuntimeException('clé absente');
        $url = rtrim(env('SEARCH_BING_API', 'https://ssl.bing.com/webmaster/api.svc/json'), '/') . '/' . $method . '?' . http_build_query($params + ['apikey' => $key]);
        [$code, $raw] = $this->http('GET', $url);
        $j = json_decode($raw, true);
        if ($code !== 200) throw new RuntimeException("$method : HTTP $code " . self::cut(is_array($j) ? ($j['Message'] ?? $raw) : $raw, 160));
        return is_array($j) && array_key_exists('d', $j) ? $j['d'] : $j;
    }

    /** Adresse du site telle que Bing la connaît (https de préférence) */
    private function bSite(): array
    {
        $host = self::host();
        $sites = $this->bGet('GetUserSites') ?: [];
        $best = null;
        foreach ($sites as $s) {
            if (parse_url((string)($s['Url'] ?? ''), PHP_URL_HOST) !== $host) continue;
            if (!$best || (str_starts_with($s['Url'], 'https') && !str_starts_with($best['Url'], 'https'))) $best = $s;
        }
        return ['site' => $best['Url'] ?? null, 'verified' => (bool)($best['IsVerified'] ?? false), 'sites' => array_column($sites, 'Url')];
    }

    public function testBing(): array
    {
        $s = $this->bSite();
        return $s['site'] ? ['ok' => true, 'site' => $s['site'], 'verified' => $s['verified']]
            : ['ok' => false, 'error' => 'site ' . self::host() . ' absent du compte Bing', 'sites' => $s['sites']];
    }

    public function syncBing(): array
    {
        $t0 = microtime(true);
        $this->calls = 0;
        $this->errors = [];
        $stored = [];
        try {
            $site = $this->bSite();
            $this->meta('bing_site', $site);
            if (!$site['site']) throw new RuntimeException('site ' . self::host() . ' absent du compte Bing');
            $su = $site['site'];
            $step = function (string $name, callable $fn) use (&$stored) {
                try { $stored[$name] = $fn(); } catch (Throwable $e) { $this->fail("Bing $name", $e); }
            };
            $step('trafic', fn () => $this->bTraffic($su));
            $step('requetes', fn () => $this->bStats($su, 'GetQueryStats', 'query'));
            $step('pages', fn () => $this->bStats($su, 'GetPageStats', 'page'));
            $step('requetes_pages', fn () => $this->bQueryPages($su));
            $step('exploration', fn () => $this->bCrawl($su));
            $step('problemes', fn () => $this->bIssues($su));
            $step('liens', fn () => $this->bLinks($su));
            $step('plans', fn () => $this->bFeeds($su));
            $step('urls', fn () => $this->bUrls($su));
            $step('mots_cles', fn () => $this->bKeywords());
            $step('reglages', function () use ($su) {
                $m = [];
                foreach (['GetUrlSubmissionQuota' => 'url_quota', 'GetContentSubmissionQuota' => 'content_quota', 'GetCrawlSettings' => 'crawl_settings'] as $fn => $k) {
                    try { $m[$k] = $this->bGet($fn, ['siteUrl' => $su]); } catch (Throwable $e) { $this->fail("Bing $fn", $e); }
                }
                $this->meta('bing_settings', $m);
                return count($m);
            });
        } catch (Throwable $e) {
            $this->fail('Bing', $e);
        }
        $res = ['at' => now(), 'ok' => !$this->errors, 'calls' => $this->calls, 'stored' => $stored, 'errors' => $this->errors, 'seconds' => round(microtime(true) - $t0, 1)];
        $this->meta('run_bing', $res);
        return $res;
    }

    private function bTraffic(string $su): int
    {
        $rows = $this->bGet('GetRankAndTrafficStats', ['siteUrl' => $su]) ?: [];
        $ins = $this->db->prepare('REPLACE INTO bing_traffic (day, clicks, impressions) VALUES (?, ?, ?)');
        $n = 0;
        foreach ($rows as $r) if ($d = self::bingDate($r['Date'] ?? null)) { $ins->execute([$d, (int)$r['Clicks'], (int)$r['Impressions']]); $n++; }
        return $n;
    }

    /** Requêtes ou pages (chiffres par semaine) */
    private function bStats(string $su, string $fn, string $kind): int
    {
        $rows = $this->bGet($fn, ['siteUrl' => $su]) ?: [];
        $ins = $this->db->prepare('REPLACE INTO bing_stats (day, kind, k, label, clicks, impressions, avg_imp_pos, avg_click_pos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $n = 0;
        foreach ($rows as $r) {
            $d = self::bingDate($r['Date'] ?? null);
            if (!$d) continue;
            $label = self::cut($r['Query'] ?? '', 255);
            $ins->execute([$d, $kind, self::k($label), $label, (int)$r['Clicks'], (int)$r['Impressions'],
                isset($r['AvgImpressionPosition']) && $r['AvgImpressionPosition'] >= 0 ? (float)$r['AvgImpressionPosition'] : null,
                isset($r['AvgClickPosition']) && $r['AvgClickPosition'] >= 0 ? (float)$r['AvgClickPosition'] : null]);
            $n++;
        }
        return $n;
    }

    /** Pages vues par requête, pour les 25 requêtes les plus affichées */
    private function bQueryPages(string $su): int
    {
        $top = $this->db->query("SELECT label FROM bing_stats WHERE kind = 'query' AND day >= CURDATE() - INTERVAL 90 DAY GROUP BY label ORDER BY SUM(impressions) DESC LIMIT 25")->fetchAll(PDO::FETCH_COLUMN);
        $ins = $this->db->prepare('REPLACE INTO bing_query_pages (day, k, query, page, clicks, impressions, avg_imp_pos, avg_click_pos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $n = 0;
        foreach ($top as $q) {
            foreach ($this->bGet('GetQueryPageStats', ['siteUrl' => $su, 'query' => $q]) ?: [] as $r) {
                $d = self::bingDate($r['Date'] ?? null);
                if (!$d) continue;
                $p = self::cut($r['Query'] ?? '', 255);
                $ins->execute([$d, self::k($q, $p), $q, $p, (int)$r['Clicks'], (int)$r['Impressions'],
                    ($r['AvgImpressionPosition'] ?? -1) >= 0 ? (float)$r['AvgImpressionPosition'] : null, ($r['AvgClickPosition'] ?? -1) >= 0 ? (float)$r['AvgClickPosition'] : null]);
                $n++;
            }
        }
        return $n;
    }

    private function bCrawl(string $su): int
    {
        $rows = $this->bGet('GetCrawlStats', ['siteUrl' => $su]) ?: [];
        $ins = $this->db->prepare('REPLACE INTO bing_crawl (day, crawled, in_index, in_links, errors, code2xx, code301, code302, code4xx, code5xx, blocked_robots, timeouts, dns_failures, malware, other_codes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $n = 0;
        foreach ($rows as $r) {
            if (!($d = self::bingDate($r['Date'] ?? null))) continue;
            $ins->execute([$d, (int)($r['CrawledPages'] ?? 0), (int)($r['InIndex'] ?? 0), (int)($r['InLinks'] ?? 0), (int)($r['CrawlErrors'] ?? 0), (int)($r['Code2xx'] ?? 0),
                (int)($r['Code301'] ?? 0), (int)($r['Code302'] ?? 0), (int)($r['Code4xx'] ?? 0), (int)($r['Code5xx'] ?? 0), (int)($r['BlockedByRobotsTxt'] ?? 0),
                (int)($r['ConnectionTimeout'] ?? 0), (int)($r['DnsFailures'] ?? 0), (int)($r['ContainsMalware'] ?? 0), (int)($r['AllOtherCodes'] ?? 0)]);
            $n++;
        }
        return $n;
    }

    private function bIssues(string $su): int
    {
        $rows = $this->bGet('GetCrawlIssues', ['siteUrl' => $su]) ?: [];
        $this->db->exec('DELETE FROM bing_issues');
        $ins = $this->db->prepare('REPLACE INTO bing_issues (url, http_code, issues, in_links, seen_at) VALUES (?, ?, ?, ?, ?)');
        foreach ($rows as $r) $ins->execute([self::cut($r['Url'] ?? '', 255), (int)($r['HttpCode'] ?? 0), (int)($r['Issues'] ?? 0), (int)($r['InLinks'] ?? 0), now()]);
        return count($rows);
    }

    /** Liens entrants : pages du site qui en reçoivent, puis le détail (page d'origine, texte du lien) */
    private function bLinks(string $su): int
    {
        $counts = [];
        $page = 0;
        do {
            $r = $this->bGet('GetLinkCounts', ['siteUrl' => $su, 'page' => $page]) ?: [];
            foreach ($r['Links'] ?? [] as $l) $counts[self::cut($l['Url'] ?? '', 255)] = (int)($l['Count'] ?? 0);
        } while (++$page < (int)($r['TotalPages'] ?? 0) && $page < 20);
        $this->db->exec('DELETE FROM bing_links');
        $ins = $this->db->prepare('INSERT INTO bing_links (url, n, seen_at) VALUES (?, ?, ?)');
        foreach ($counts as $u => $c) $ins->execute([$u, $c, now()]);
        $bl = $this->db->prepare('INSERT INTO bing_backlinks (k, target, source, anchor, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE last_seen = VALUES(last_seen), anchor = VALUES(anchor)');
        $n = 0;
        foreach (array_slice(array_keys($counts), 0, 60) as $target) {
            $page = 0;
            do {
                $r = $this->bGet('GetUrlLinks', ['siteUrl' => $su, 'link' => $target, 'page' => $page]) ?: [];
                foreach ($r['Details'] ?? [] as $d) {
                    $src = self::cut($d['Url'] ?? '', 500);
                    $bl->execute([self::k($target, $src), $target, $src, self::cut($d['AnchorText'] ?? '', 255), now(), now()]);
                    $n++;
                }
            } while (++$page < (int)($r['TotalPages'] ?? 0) && $page < 10);
        }
        return count($counts) + $n;
    }

    private function bFeeds(string $su): int
    {
        $rows = $this->bGet('GetFeeds', ['siteUrl' => $su]) ?: [];
        $this->db->exec('DELETE FROM bing_feeds');
        $ins = $this->db->prepare('INSERT INTO bing_feeds (url, type, status, submitted, last_crawled, url_count, size, compressed, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
        foreach ($rows as $f) $ins->execute([self::cut($f['Url'] ?? '', 255), self::cut((string)($f['Type'] ?? ''), 30), self::cut((string)($f['Status'] ?? ''), 30),
            self::bingDateTime($f['Submitted'] ?? null), self::bingDateTime($f['LastCrawled'] ?? null), (int)($f['UrlCount'] ?? 0), (int)($f['FileSize'] ?? 0), (int)!empty($f['Compressed']), now()]);
        return count($rows);
    }

    /** Chaque page du plan du site : découverte, dernière exploration, code HTTP, trafic */
    private function bUrls(string $su): int
    {
        $up = $this->db->prepare('REPLACE INTO bing_urls (url, http_status, discovered, last_crawled, size, anchors, is_page, children, clicks, impressions, checked_at, error)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        // Bing refuse les appels trop rapprochés pour un même site (« ThrottleHost ») : 10 adresses par passage,
        // jamais vérifiées ou en erreur d'abord, puis les plus anciennes, avec 1 s entre deux adresses.
        // Refus de Bing : on s'arrête et on garde les données d'avant ; le passage suivant reprend.
        $prev = $this->db->query('SELECT url, checked_at, error IS NOT NULL bad FROM bing_urls')->fetchAll(PDO::FETCH_UNIQUE);
        $urls = array_slice(self::sitemapUrls(), 0, 200);
        usort($urls, static fn($a, $b) => [isset($prev[$a]) && !$prev[$a]['bad'], $prev[$a]['checked_at'] ?? ''] <=> [isset($prev[$b]) && !$prev[$b]['bad'], $prev[$b]['checked_at'] ?? '']);
        $n = 0;
        foreach (array_slice($urls, 0, self::BING_URLS_PER_RUN) as $k => $u) {
            if ($k && !self::$transport) usleep(1000000);
            try {
                $i = $this->bGet('GetUrlInfo', ['siteUrl' => $su, 'url' => $u]) ?: [];
                $t = [];
                try { $t = $this->bGet('GetUrlTrafficInfo', ['siteUrl' => $su, 'url' => $u]) ?: []; } catch (Throwable) {}
                $up->execute([self::cut($u, 255), (int)($i['HttpStatus'] ?? 0) ?: null, self::bingDateTime($i['DiscoveryDate'] ?? null), self::bingDateTime($i['LastCrawledDate'] ?? null),
                    (int)($i['DocumentSize'] ?? 0), (int)($i['AnchorCount'] ?? 0), (int)!empty($i['IsPage']), (int)($i['TotalChildUrlCount'] ?? 0),
                    (int)($t['Clicks'] ?? 0), (int)($t['Impressions'] ?? 0), now(), null]);
            } catch (Throwable $e) {
                $msg = preg_replace('/apikey=[^&\s]+/i', '', $e->getMessage());
                if (str_contains($msg, 'ThrottleHost')) break;
                $up->execute([self::cut($u, 255), null, null, null, 0, 0, 0, 0, 0, 0, now(), self::cut($msg, 255)]);
            }
            $n++;
        }
        return $n;
    }

    /** Volume de recherche sur Bing (toutes les recherches, pas seulement celles où le site apparaît) :
        ton nom et les requêtes qui t'affichent déjà */
    private function bKeywords(): int
    {
        $qs = ['mathis bernardé', 'mathis bernarde'];
        $top = $this->db->query("SELECT label FROM bing_stats WHERE kind = 'query' GROUP BY label ORDER BY SUM(impressions) DESC LIMIT 10")->fetchAll(PDO::FETCH_COLUMN);
        $top2 = $this->db->query("SELECT val FROM gsc_dims WHERE type = 'web' AND dim = 'query' AND day >= CURDATE() - INTERVAL 90 DAY GROUP BY val ORDER BY SUM(impressions) DESC LIMIT 10")->fetchAll(PDO::FETCH_COLUMN);
        $qs = array_slice(array_values(array_unique(array_map('mb_strtolower', array_merge($qs, $top, $top2)))), 0, 20);
        $ins = $this->db->prepare('REPLACE INTO bing_keywords (day, k, query, impressions, broad) VALUES (?, ?, ?, ?, ?)');
        $n = 0;
        foreach ($qs as $q) {
            foreach ($this->bGet('GetKeywordStats', ['q' => $q, 'country' => 'fr', 'language' => 'fr-FR']) ?: [] as $r) {
                if (!($d = self::bingDate($r['Date'] ?? null))) continue;
                $ins->execute([$d, self::k($q), self::cut($q, 255), (int)($r['Impressions'] ?? 0), (int)($r['BroadImpressions'] ?? 0)]);
                $n++;
            }
        }
        return $n;
    }

    /* ================================================================ Passage complet */
    /** Un seul passage à la fois (cron et bouton) : verrou nommé de MariaDB */
    public static function run(PDO $db, bool $full = false, ?string $only = null): array
    {
        if ((int)$db->query("SELECT GET_LOCK('folio_search', 0)")->fetchColumn() !== 1) return ['busy' => true];
        try {
            $s = new self($db);
            $out = [];
            if (($only === null || $only === 'google') && isset($s->keys['google'])) $out['google'] = $s->syncGoogle($full);
            if (($only === null || $only === 'bing') && isset($s->keys['bing'])) $out['bing'] = $s->syncBing();
            $msg = [];
            foreach ($out as $k => $r) $msg[] = sprintf('%s : %d appel(s), %s, %.1f s', $k === 'google' ? 'Google' : 'Bing', $r['calls'], $r['errors'] ? count($r['errors']) . ' erreur(s)' : 'sans erreur', $r['seconds']);
            if ($msg) $db->prepare("INSERT INTO admin_log (at, action, detail) VALUES (?, 'search', ?)")->execute([now(), implode(' ; ', $msg)]);
            return $out;
        } finally {
            $db->query("SELECT RELEASE_LOCK('folio_search')");
        }
    }

    public function test(string $which): array
    {
        try { return $which === 'google' ? $this->testGoogle() : $this->testBing(); }
        catch (Throwable $e) { return ['ok' => false, 'error' => preg_replace('/apikey=[^&\s]+/i', 'apikey=…', $e->getMessage())]; }
    }
}
