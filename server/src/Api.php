<?php
/* ==========================================================================
   API du tableau de bord : /stats/api/<nom>
   Lecture : filtres communs (période, appareil, campagne, robots).
   Écriture : session + jeton CSRF obligatoires.
   ========================================================================== */
declare(strict_types=1);

final class Api
{
    private PDO $db;
    private string $from;
    private string $to;
    private string $device;
    private ?int $campaign;
    private bool $bots;

    /** Seuils Google (bon / à améliorer / mauvais) */
    public const VITALS = ['lcp' => [2500, 4000], 'inp' => [200, 500], 'cls' => [100, 250], 'fcp' => [1800, 3000], 'ttfb' => [800, 1800]];
    public const RESERVED = ['stats', 'assets', 'collect', 'admin', 'api', 'go', 'www', 'docs', 'server', 'index'];
    public const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

    public function __construct()
    {
        $this->db = db();
        $today = today();
        $this->from = self::date($_GET['from'] ?? '') ?? date('Y-m-d', strtotime('-29 days'));
        $this->to = self::date($_GET['to'] ?? '') ?? $today;
        if ($this->from > $this->to) [$this->from, $this->to] = [$this->to, $this->from];
        $this->device = in_array($_GET['device'] ?? '', ['mobile', 'tablet', 'desktop'], true) ? $_GET['device'] : 'all';
        $this->campaign = isset($_GET['campaign']) && ctype_digit((string)$_GET['campaign']) ? (int)$_GET['campaign'] : null;
        $this->bots = ($_GET['bots'] ?? '') === '1';
    }

    public static function date(string $s): ?string
    {
        return preg_match('/^\d{4}-\d{2}-\d{2}$/', $s) && strtotime($s) ? $s : null;
    }

    /* ------------------------------------------------------------ Aiguillage */
    public function route(string $name, string $method): never
    {
        $public = ['me', 'login', 'login2'];
        if (!in_array($name, $public, true) && !Auth::user()) json_out(['error' => 'auth'], 401);
        if ($method !== 'GET' && $name !== 'login' && $name !== 'login2' && !Auth::checkCsrf()) json_out(['error' => 'csrf'], 403);
        $body = $method === 'GET' ? [] : (json_decode((string)file_get_contents('php://input', false, null, 0, 65536), true) ?: []);

        $map = [
            'GET' => ['me', 'overview', 'live', 'sources', 'campaigns', 'campaign', 'reading', 'projects', 'contact', 'clicks',
                'heatmap', 'frictions', 'perf', 'returns', 'eggs', 'history', 'health', 'visit', 'export', 'log', 'devices', 'search'],
            'POST' => ['login', 'login2', 'logout', 'campaign_save', 'campaign_archive', 'campaign_delete', 'password', 'totp_start', 'totp_enable', 'totp_disable', 'purge',
                'device_rename', 'device_revoke', 'device_forget', 'device_ack', 'net_set', 'visit_flag',
                'search_keys', 'search_forget', 'search_refresh'],
        ];
        if (!in_array($name, $map[$method] ?? [], true)) json_out(['error' => 'not_found'], 404);
        $fn = 'api_' . $name;
        json_out($this->$fn($body));
    }

    /* ------------------------------------------------------------ Filtres SQL */
    /** WHERE sur la table visits (alias v) pour la période demandée (ou une autre) */
    private function vw(?string $from = null, ?string $to = null): array
    {
        $w = ['v.day BETWEEN ? AND ?'];
        $p = [$from ?? $this->from, $to ?? $this->to];
        if (!$this->bots) $w[] = 'v.is_bot = 0';
        if ($this->device !== 'all') { $w[] = 'v.device = ?'; $p[] = $this->device; }
        if ($this->campaign !== null) { $w[] = 'v.campaign_id = ?'; $p[] = $this->campaign; }
        return [implode(' AND ', $w), $p];
    }
    private function all(string $sql, array $p = []): array { $q = $this->db->prepare($sql); $q->execute($p); return $q->fetchAll(); }
    private function one(string $sql, array $p = []): mixed { $q = $this->db->prepare($sql); $q->execute($p); return $q->fetchColumn(); }
    /** Une ligne, ou null (un tableau vide deviendrait [] en JSON, et [].at est une fonction en JavaScript) */
    private function row(string $sql, array $p = []): ?array { $q = $this->db->prepare($sql); $q->execute($p); return $q->fetch() ?: null; }

    private static function median(array $v): ?float
    {
        if (!$v) return null;
        sort($v);
        $n = count($v);
        return $n % 2 ? (float)$v[intdiv($n, 2)] : ($v[$n / 2 - 1] + $v[$n / 2]) / 2;
    }
    private static function pct(array $v, float $q): ?float
    {
        if (!$v) return null;
        sort($v);
        return (float)$v[min(count($v) - 1, (int)floor($q * (count($v) - 1) + 0.5))];
    }
    private function previous(): array
    {
        $days = (int)((strtotime($this->to) - strtotime($this->from)) / 86400) + 1;
        return [date('Y-m-d', strtotime($this->from . " -$days days")), date('Y-m-d', strtotime($this->from . ' -1 day')), $days];
    }

    /* ------------------------------------------------------------ Session */
    private function api_me(): array
    {
        $u = Auth::user();
        if (!$u) return ['auth' => false, 'pending' => !empty($_SESSION['pending'])];
        $prev = $_SESSION['prev_login'] ?? null;
        $new = $prev ? $this->all('SELECT c.label, COUNT(*) n, MAX(v.started_at) last FROM visits v JOIN campaigns c ON c.id = v.campaign_id
                WHERE v.started_at > ? AND v.is_bot = 0 GROUP BY c.id ORDER BY last DESC', [$prev]) : [];
        $dev = (int)($_SESSION['device'] ?? 0);
        return [
            'auth' => true, 'login' => $u['login'], 'totp' => (bool)$u['totp_enabled'], 'csrf' => Auth::csrf(),
            'device' => $this->row('SELECT id, name, device, browser, browser_v, os FROM admin_devices WHERE id = ?', [$dev]),
            // Appareils apparus depuis la connexion précédente (hors celui-ci) : alerte sur la vue d'ensemble
            // (l'alerte reste affichée sur cet appareil tant qu'elle n'a pas été marquée comme vue)
            'new_devices' => $this->all('SELECT d.id, d.name, d.device, d.browser, d.browser_v, d.os, d.country, d.first_at FROM admin_devices d
                JOIN admin_devices me ON me.id = ? WHERE d.admin_id = ? AND d.id <> me.id AND d.first_at > COALESCE(me.ack_at, me.first_at)
                ORDER BY d.first_at DESC', [$dev, $u['id']]),
            'prev_login' => $prev,
            'new_visits' => $prev ? (int)$this->one('SELECT COUNT(*) FROM visits WHERE started_at > ? AND is_bot = 0', [$prev]) : null,
            'new_campaigns' => $new,
            'host' => env('APP_HOST'),
            'first_day' => $this->one('SELECT MIN(day) FROM visits'),
        ];
    }
    private function api_login(array $b): array
    {
        $r = Auth::login((string)($b['login'] ?? ''), (string)($b['password'] ?? ''));
        return ['result' => $r];
    }
    private function api_login2(array $b): array { return ['result' => Auth::secondFactor((string)($b['code'] ?? ''))]; }
    private function api_logout(): array { Auth::log('logout'); Auth::forgetHere(); Auth::logout(); return ['ok' => true]; }

    /* ------------------------------------------------------------ Vue d'ensemble */
    private function kpis(string $from, string $to): array
    {
        [$w, $p] = $this->vw($from, $to);
        $r = $this->row("SELECT COUNT(*) visits, COUNT(DISTINCT v.day, v.visitor) visitors,
                SUM(v.converted) converted, SUM(v.form_started) form_started,
                SUM(v.sections_mask & 256 > 0) saw_contact,
                SUM(v.duration_ms < 10000 AND v.max_scroll < 50 AND NOT EXISTS (SELECT 1 FROM events e WHERE e.visit_id = v.id AND e.type = 'click')) bounces,
                SUM(v.active_ms >= 30000 OR v.form_started = 1 OR EXISTS (SELECT 1 FROM events e WHERE e.visit_id = v.id AND e.type = 'sheet_open')) engaged,
                SUM(EXISTS (SELECT 1 FROM events e WHERE e.visit_id = v.id AND e.type = 'sheet_open')) with_sheet,
                SUM(v.campaign_id IS NOT NULL) from_campaign,
                AVG(v.max_scroll) avg_scroll,
                SUM(v.visit_n >= 2 AND v.same_session = 0) `returning`, SUM(v.visit_n IS NOT NULL AND v.same_session = 0) counted,
                SUM(v.camp_return) camp_return
            FROM visits v WHERE $w", $p);
        $durations = array_map('intval', array_column($this->all("SELECT v.duration_ms FROM visits v WHERE $w", $p), 'duration_ms'));
        $n = max(1, (int)$r['visits']);
        return [
            'visits' => (int)$r['visits'], 'visitors' => (int)$r['visitors'],
            'median_ms' => self::median($durations), 'p75_ms' => self::pct($durations, .75),
            'bounce' => round($r['bounces'] / $n * 100, 1), 'engaged' => round($r['engaged'] / $n * 100, 1),
            'sheet_rate' => round($r['with_sheet'] / $n * 100, 1), 'contact_seen' => round($r['saw_contact'] / $n * 100, 1),
            'form_started' => (int)$r['form_started'], 'converted' => (int)$r['converted'],
            'conversion' => round($r['converted'] / $n * 100, 2), 'from_campaign' => (int)$r['from_campaign'],
            'avg_scroll' => round((float)$r['avg_scroll'], 1),
            // Retours : sur les visites où le compteur existe (depuis le 13/12/2026, hors rechargements)
            'returning' => (int)$r['returning'], 'return_rate' => (int)$r['counted'] ? round($r['returning'] / $r['counted'] * 100, 1) : null,
            'camp_return' => (int)$r['camp_return'],
        ];
    }

    private function api_overview(): array
    {
        [$pf, $pt, $days] = $this->previous();
        [$w, $p] = $this->vw();
        $series = $this->all("SELECT v.day, COUNT(*) visits, COUNT(DISTINCT v.visitor) visitors, SUM(v.converted) converted,
                SUM(v.campaign_id IS NOT NULL) campaign FROM visits v WHERE $w GROUP BY v.day ORDER BY v.day", $p);
        $grid = $this->all("SELECT (DAYOFWEEK(v.started_at) + 5) % 7 wd, HOUR(v.started_at) h, COUNT(*) n FROM visits v WHERE $w GROUP BY wd, h", $p);
        $sources = $this->all("SELECT COALESCE(c.label, CONCAT('utm : ', v.utm_source), v.referrer, v.ref_kind) name, v.ref_kind kind, COUNT(*) n, SUM(v.converted) conv
            FROM visits v LEFT JOIN campaigns c ON c.id = v.campaign_id WHERE $w GROUP BY name, kind ORDER BY n DESC LIMIT 6", $p);
        $projects = $this->all("SELECT e.target id, COUNT(*) opens, COUNT(DISTINCT e.visit_id) visits FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'sheet_open' GROUP BY e.target ORDER BY opens DESC LIMIT 6", $p);
        $camp = $this->all("SELECT v.id, v.started_at, v.duration_ms, v.device, v.country, v.converted, c.label, c.company,
                (SELECT COUNT(*) FROM events e WHERE e.visit_id = v.id AND e.type = 'sheet_open') sheets
            FROM visits v JOIN campaigns c ON c.id = v.campaign_id WHERE $w ORDER BY v.started_at DESC LIMIT 8", $p);
        return [
            'range' => [$this->from, $this->to, $days], 'prev_range' => [$pf, $pt],
            'kpi' => $this->kpis($this->from, $this->to), 'prev' => $this->kpis($pf, $pt),
            'series' => $series, 'grid' => $grid, 'sources' => $sources, 'projects' => $projects, 'campaign_visits' => $camp,
            'orgs' => $this->networks(8, ['org', 'edu']),
            'live' => (int)$this->one('SELECT COUNT(*) FROM visits WHERE last_at > ? AND is_bot = 0', [date('Y-m-d H:i:s', time() - 300)]),
        ];
    }

    /* ------------------------------------------------------------ En direct (5 dernières minutes) */
    private function api_live(): array
    {
        $since = date('Y-m-d H:i:s', time() - 300);
        $visits = $this->all("SELECT v.id, v.started_at, v.last_at, v.duration_ms, v.device, v.browser, v.os, v.country, v.referrer, v.ref_kind,
                v.max_scroll, v.site_lang, v.converted, c.label campaign, c.company, v.visit_n, v.days_since, v.camp_return,
                v.net_asn, v.net_org, v.net_kind, v.human, v.page, v.pages_n, v.last_page,
                (SELECT e.section FROM events e WHERE e.visit_id = v.id AND e.section IS NOT NULL ORDER BY e.id DESC LIMIT 1) section,
                (SELECT GROUP_CONCAT(DISTINCT e.target ORDER BY e.id) FROM events e WHERE e.visit_id = v.id AND e.type = 'sheet_open') sheets
            FROM visits v LEFT JOIN campaigns c ON c.id = v.campaign_id WHERE v.last_at > ? AND v.is_bot = 0 ORDER BY v.last_at DESC LIMIT 50", [$since]);
        $stream = $this->all("SELECT e.at, e.visit_id, e.type, e.target, e.section, e.meta, e.value FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE e.at > ? AND v.is_bot = 0 AND e.type NOT IN ('dwell','scroll') ORDER BY e.id DESC LIMIT 60", [date('Y-m-d H:i:s', time() - 1800)]);
        $today = $this->row('SELECT COUNT(*) visits, COUNT(DISTINCT visitor) visitors, SUM(converted) converted FROM visits WHERE day = ? AND is_bot = 0', [today()]);
        return ['now' => now(), 'visits' => $visits, 'stream' => $stream, 'today' => $today,
            'last_campaign' => $this->row('SELECT v.started_at, c.label FROM visits v JOIN campaigns c ON c.id = v.campaign_id WHERE v.is_bot = 0 ORDER BY v.started_at DESC LIMIT 1')];
    }

    /* ------------------------------------------------------------ Provenance et audience */
    private function api_sources(): array
    {
        [$w, $p] = $this->vw();
        $g = fn(string $col, int $limit = 20) => $this->all("SELECT $col k, COUNT(*) n, COUNT(DISTINCT v.day, v.visitor) visitors, SUM(v.converted) conv,
                ROUND(AVG(v.duration_ms)) avg_ms, ROUND(AVG(v.max_scroll)) scroll FROM visits v WHERE $w GROUP BY k ORDER BY n DESC LIMIT $limit", $p);
        return [
            'total' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p),
            'kinds' => $g('v.ref_kind'),
            'referrers' => $g("COALESCE(v.referrer, '(direct)')"),
            'utm' => $g("CONCAT_WS(' / ', v.utm_source, v.utm_medium, v.utm_campaign)"),
            'countries' => $g("COALESCE(v.country, '??')", 40),
            'langs' => $g("COALESCE(LEFT(v.lang, 2), '??')"),
            'site_langs' => $g("COALESCE(v.site_lang, '??')"),
            'devices' => $g('v.device'),
            'browsers' => $g("CONCAT(COALESCE(v.browser, '?'), ' ', COALESCE(v.browser_v, ''))"),
            'os' => $g("COALESCE(v.os, '?')"),
            'screens' => $g("CASE WHEN v.viewport_w IS NULL THEN '?' WHEN v.viewport_w < 400 THEN '< 400 px' WHEN v.viewport_w < 768 THEN '400–767 px'
                WHEN v.viewport_w < 1024 THEN '768–1023 px' WHEN v.viewport_w < 1440 THEN '1024–1439 px' ELSE '≥ 1440 px' END"),
            'connections' => $g("COALESCE(v.connection, '?')"),
            'prefs' => $this->row("SELECT ROUND(AVG(v.dark) * 100, 1) dark, ROUND(AVG(v.reduced_motion) * 100, 1) reduced FROM visits v WHERE $w", $p),
            'entries' => $g("COALESCE(v.entry, '(accueil)')"),
            'pages' => $this->pages($w, $p),
            'networks' => $this->networks(80),
            'net_kinds' => $g("COALESCE(v.net_kind, '?')"),
            'humans' => $this->row("SELECT SUM(v.human = 1) yes, SUM(v.human = 0) no, SUM(v.human IS NULL) unknown FROM visits v WHERE $w", $p),
        ];
    }

    /** Réseaux des visiteurs sur la période (filtres appliqués), du plus fréquent au moins fréquent */
    private function networks(int $limit, ?array $kinds = null): array
    {
        [$w, $p] = $this->vw();
        $k = '';
        if ($kinds) { $k = ' AND v.net_kind IN (' . implode(',', array_fill(0, count($kinds), '?')) . ')'; $p = array_merge($p, $kinds); }
        return $this->all("SELECT v.net_asn asn, MAX(v.net_org) k, MAX(v.net_kind) kind, MAX(n.name) raw, COUNT(*) n, COUNT(DISTINCT v.day, v.visitor) visitors,
                SUM(v.converted) conv, ROUND(AVG(v.duration_ms)) avg_ms, MAX(v.started_at) last, MAX(o.asn IS NOT NULL) fixed,
                GROUP_CONCAT(DISTINCT c.label ORDER BY c.label SEPARATOR ' · ') campaigns, GROUP_CONCAT(DISTINCT v.country) countries
            FROM visits v LEFT JOIN campaigns c ON c.id = v.campaign_id LEFT JOIN asn_names n ON n.asn = v.net_asn LEFT JOIN net_overrides o ON o.asn = v.net_asn
            WHERE $w AND v.net_asn IS NOT NULL$k GROUP BY v.net_asn ORDER BY n DESC, last DESC LIMIT $limit", $p);
    }

    /* ------------------------------------------------------------ Campagnes (liens courts) */
    private function api_campaigns(): array
    {
        $rows = $this->all("SELECT c.*,
                (SELECT COUNT(*) FROM campaign_hits h WHERE h.campaign_id = c.id AND h.is_bot = 1) bot_hits,
                (SELECT COUNT(*) FROM campaign_hits h WHERE h.campaign_id = c.id AND h.is_bot = 0 AND h.via_qr = 1) qr_hits,
                COUNT(v.id) visits, COUNT(DISTINCT v.day, v.visitor) visitors, COALESCE(SUM(v.duration_ms), 0) total_ms, MAX(v.started_at) last_visit,
                COALESCE(MAX(v.max_scroll), 0) max_scroll, COALESCE(SUM(v.converted), 0) converted, COALESCE(SUM(v.form_started), 0) form_started,
                COALESCE(SUM(v.visit_n >= 2 AND v.same_session = 0), 0) returns, COALESCE(SUM(v.camp_return), 0) back,
                (SELECT COUNT(DISTINCT e.target) FROM events e JOIN visits v2 ON v2.id = e.visit_id WHERE v2.campaign_id = c.id AND v2.is_bot = 0 AND e.type = 'sheet_open') projects,
                (SELECT MIN(e.at) FROM events e JOIN visits v3 ON v3.id = e.visit_id WHERE v3.campaign_id = c.id AND v3.is_bot = 0 AND e.type = 'form' AND e.target = 'sent') wrote_at,
                GROUP_CONCAT(DISTINCT IF(v.net_kind IN ('org','edu'), v.net_org, NULL) SEPARATOR ' · ') orgs
            FROM campaigns c LEFT JOIN visits v ON v.campaign_id = c.id AND v.is_bot = 0
            GROUP BY c.id ORDER BY c.archived, COALESCE(MAX(v.started_at), c.created_at) DESC");
        return ['campaigns' => $rows, 'host' => env('APP_HOST')];
    }

    private function api_campaign(): array
    {
        $id = (int)($_GET['id'] ?? 0);
        $c = $this->row('SELECT * FROM campaigns WHERE id = ?', [$id]);
        if (!$c) json_out(['error' => 'not_found'], 404);
        $hits = $this->all('SELECT at, country, device, browser, via_qr, is_bot, net_org, net_kind FROM campaign_hits WHERE campaign_id = ? ORDER BY at DESC LIMIT 200', [$id]);
        $visits = $this->all("SELECT v.id, v.started_at, v.duration_ms, v.active_ms, v.device, v.browser, v.os, v.country, v.site_lang, v.max_scroll,
                v.sections_mask, v.converted, v.form_started, v.eggs_mask, v.is_bot, v.bot_reason, v.visit_n, v.days_since, v.same_session, v.camp_return,
                v.net_org, v.net_kind, v.human
            FROM visits v WHERE v.campaign_id = ? ORDER BY v.started_at DESC LIMIT 100", [$id]);
        $ids = array_column($visits, 'id');
        $timeline = [];
        if ($ids) {
            $in = implode(',', array_fill(0, count($ids), '?'));
            foreach ($this->all("SELECT visit_id, t_ms, type, target, section, value, meta, x FROM events WHERE visit_id IN ($in)
                    AND type IN ('sec','sheet_open','sheet_close','form','prefill','mail','lang','egg','filter','out','timeline','video','rage','dead')
                    ORDER BY visit_id, t_ms", $ids) as $e) $timeline[$e['visit_id']][] = $e;
        }
        $projects = $this->all("SELECT e.target id, SUM(e.type = 'sheet_open') opens, SUM(CASE WHEN e.type = 'sheet_close' THEN e.value ELSE 0 END) read_ms
            FROM events e JOIN visits v ON v.id = e.visit_id WHERE v.campaign_id = ? AND v.is_bot = 0 AND e.type IN ('sheet_open','sheet_close')
            GROUP BY e.target ORDER BY read_ms DESC", [$id]);
        $c['wrote_at'] = $this->one("SELECT MIN(e.at) FROM events e JOIN visits v ON v.id = e.visit_id WHERE v.campaign_id = ? AND v.is_bot = 0 AND e.type = 'form' AND e.target = 'sent'", [$id]) ?: null;
        return ['campaign' => $c, 'hits' => $hits, 'visits' => $visits, 'timeline' => $timeline, 'projects' => $projects, 'host' => env('APP_HOST')];
    }

    private function api_campaign_save(array $b): array
    {
        $id = isset($b['id']) ? (int)$b['id'] : null;
        $label = trim((string)($b['label'] ?? ''));
        // Libellé facultatif : « Entreprise : poste » par défaut
        if ($label === '') $label = mb_substr(implode(' : ', array_filter([trim((string)($b['company'] ?? '')), trim((string)($b['position'] ?? ''))])), 0, 80);
        if ($label === '' || mb_strlen($label) > 80) json_out(['error' => 'label'], 422);
        $channel = in_array($b['channel'] ?? '', ['cv', 'candidature', 'linkedin', 'email', 'reseau', 'autre'], true) ? $b['channel'] : 'candidature';
        $fields = [
            $label, $channel,
            self::opt($b['company'] ?? null, 80), self::opt($b['position'] ?? null, 80), self::opt($b['notes'] ?? null, 500),
            self::date((string)($b['sent_at'] ?? '')),
        ];
        if ($id) {
            $this->db->prepare('UPDATE campaigns SET label = ?, channel = ?, company = ?, position = ?, notes = ?, sent_at = ? WHERE id = ?')
                ->execute([...$fields, $id]);
            Auth::log('campaign_edit', "#$id $label");
            return ['id' => $id];
        }
        $code = strtolower(trim((string)($b['code'] ?? '')));
        if ($code === '') {
            do {
                $code = '';
                for ($i = 0; $i < 4; $i++) $code .= self::CODE_ALPHABET[random_int(0, strlen(self::CODE_ALPHABET) - 1)];
            } while ($this->one('SELECT 1 FROM campaigns WHERE code = ?', [$code]) || in_array($code, self::RESERVED, true));
        } elseif (!preg_match('/^[a-z0-9]{2,16}$/', $code) || in_array($code, self::RESERVED, true)) {
            json_out(['error' => 'code_format'], 422);
        } elseif ($this->one('SELECT 1 FROM campaigns WHERE code = ?', [$code])) {
            json_out(['error' => 'code_taken'], 409);
        }
        $this->db->prepare('INSERT INTO campaigns (code, label, channel, company, position, notes, sent_at, created_at) VALUES (?,?,?,?,?,?,?,?)')
            ->execute([$code, ...$fields, now()]);
        $nid = (int)$this->db->lastInsertId();
        Auth::log('campaign_new', "#$nid $code $label");
        return ['id' => $nid, 'code' => $code];
    }
    private function api_campaign_archive(array $b): array
    {
        $this->db->prepare('UPDATE campaigns SET archived = 1 - archived WHERE id = ?')->execute([(int)($b['id'] ?? 0)]);
        Auth::log('campaign_archive', '#' . (int)($b['id'] ?? 0));
        return ['ok' => true];
    }
    private function api_campaign_delete(array $b): array
    {
        $id = (int)($b['id'] ?? 0);
        $c = $this->row('SELECT hits, code FROM campaigns WHERE id = ?', [$id]);
        if (!$c) json_out(['error' => 'not_found'], 404);
        if ((int)$c['hits'] > 0 || $this->one('SELECT 1 FROM visits WHERE campaign_id = ? LIMIT 1', [$id])) json_out(['error' => 'has_data'], 409);
        $this->db->prepare('DELETE FROM campaign_hits WHERE campaign_id = ?')->execute([$id]);
        $this->db->prepare('DELETE FROM campaigns WHERE id = ?')->execute([$id]);
        Auth::log('campaign_delete', "#$id {$c['code']}");
        return ['ok' => true];
    }
    private static function opt(mixed $v, int $max): ?string
    {
        $v = is_string($v) ? trim($v) : '';
        return $v === '' ? null : mb_substr($v, 0, $max);
    }

    /* ------------------------------------------------------------ Détail d'une visite */
    private function api_visit(): array
    {
        $id = (string)($_GET['id'] ?? '');
        if (!preg_match('/^[A-Za-z0-9]{16}$/', $id)) json_out(['error' => 'not_found'], 404);
        $v = $this->row('SELECT v.*, c.label campaign FROM visits v LEFT JOIN campaigns c ON c.id = v.campaign_id WHERE v.id = ?', [$id]);
        if (!$v) json_out(['error' => 'not_found'], 404);
        unset($v['visitor']);
        return ['visit' => $v, 'events' => $this->all('SELECT t_ms, type, target, section, x, y, value, meta, page FROM events WHERE visit_id = ? ORDER BY t_ms, id', [$id])];
    }

    /**
     * Pages consultées. Depuis le 14/12/2026 une visite peut en parcourir plusieurs dans le même onglet
     * (une fiche, puis l'accueil) : chaque page vue est un événement « page ». Les visites d'avant
     * (pages_n = 0) comptent pour une vue de leur page.
     *   n : vues · arrivals : visites qui commencent ici · onward : arrivées qui ont continué sur une autre page
     */
    private function pages(string $w, array $p): array
    {
        $rows = [];
        $add = function (array $list) use (&$rows) {
            foreach ($list as $r) {
                $rows[$r['k']] ??= ['k' => $r['k'], 'n' => 0, 'arrivals' => 0, 'search' => 0, 'onward' => 0, 'conv' => 0, 'dur' => 0, 'visitors' => 0];
                foreach (['n', 'arrivals', 'search', 'onward', 'conv', 'dur', 'visitors'] as $c) $rows[$r['k']][$c] += (int)($r[$c] ?? 0);
            }
        };
        // Arrivées (début de visite) ; les visites d'avant le 14/12/2026 comptent aussi pour une vue
        $add($this->all("SELECT COALESCE(v.page, '/') k, SUM(v.pages_n = 0) n, SUM(v.same_session = 0) arrivals,
                SUM(v.same_session = 0 AND v.ref_kind = 'search') search, SUM(v.same_session = 0 AND v.pages_n >= 2) onward,
                SUM(v.same_session = 0 AND v.converted = 1) conv, SUM(IF(v.same_session = 0, v.duration_ms, 0)) dur
            FROM visits v WHERE $w GROUP BY k", $p));
        // Pages vues (événements « page »)
        $add($this->all("SELECT e.target k, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'page' AND e.target IS NOT NULL GROUP BY k", $p));
        // Visiteurs (navigateur et jour) qui ont vu la page, en arrivant ou en chemin
        $add($this->all("SELECT k, COUNT(DISTINCT d, who) visitors FROM (
                SELECT COALESCE(v.page, '/') k, v.day d, v.visitor who FROM visits v WHERE $w
                UNION ALL
                SELECT e.target, v.day, v.visitor FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'page' AND e.target IS NOT NULL
            ) x GROUP BY k", [...$p, ...$p]));
        foreach ($rows as &$r) {
            $r['avg_ms'] = $r['arrivals'] ? (int)round($r['dur'] / $r['arrivals']) : null;
            unset($r['dur']);
        }
        unset($r);
        $rows = array_values($rows);
        usort($rows, fn($a, $b) => $b['n'] <=> $a['n'] ?: $b['arrivals'] <=> $a['arrivals']);
        return array_slice($rows, 0, 60);
    }

    /* ------------------------------------------------------------ Lecture de la page */
    private function api_reading(): array
    {
        [$w, $p] = $this->vw();
        $total = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p);
        $sections = [];
        foreach (Collect::SECTIONS as $i => $s) {
            $bit = 1 << $i;
            $sections[] = ['section' => $s, 'seen' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.sections_mask & $bit", $p)];
        }
        $dwell = $this->all("SELECT e.section, SUM(e.value) ms, COUNT(DISTINCT e.visit_id) visits FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'dwell' AND e.section <> '#sheet' GROUP BY e.section", $p);
        // Dernière section vue avant de partir (= bit le plus haut)
        $exits = $this->all("SELECT FLOOR(LOG2(v.sections_mask)) bit, COUNT(*) n FROM visits v WHERE $w AND v.sections_mask > 0 GROUP BY bit", $p);
        $scroll = $this->all("SELECT CASE WHEN v.max_scroll < 25 THEN '0–24 %' WHEN v.max_scroll < 50 THEN '25–49 %' WHEN v.max_scroll < 75 THEN '50–74 %'
                WHEN v.max_scroll < 90 THEN '75–89 %' ELSE '90–100 %' END k, COUNT(*) n FROM visits v WHERE $w GROUP BY k ORDER BY k", $p);
        $reach = [];
        for ($s = 0; $s <= 100; $s += 10) $reach[] = ['p' => $s, 'n' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.max_scroll >= $s", $p)];
        $firstSeen = $this->all("SELECT e.target section, ROUND(AVG(e.value)) avg_ms FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'sec' GROUP BY e.target", $p);
        return ['total' => $total, 'sections' => $sections, 'dwell' => $dwell, 'exits' => $exits, 'scroll' => $scroll, 'reach' => $reach,
            'first_seen' => $firstSeen, 'order' => Collect::SECTIONS];
    }

    /* ------------------------------------------------------------ Projets */
    private function api_projects(): array
    {
        [$w, $p] = $this->vw();
        $total = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p);
        $rows = $this->all("SELECT e.target id,
                SUM(e.type = 'sheet_open') opens, COUNT(DISTINCT CASE WHEN e.type = 'sheet_open' THEN e.visit_id END) visits,
                SUM(CASE WHEN e.type = 'sheet_close' THEN e.value END) read_ms, SUM(e.type = 'sheet_close') closes,
                SUM(e.type = 'video' AND (e.meta IS NULL OR e.meta <> 'watch')) video, SUM(e.type = 'sheet_close' AND e.x >= 90) read_full
            FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type IN ('sheet_open','sheet_close','video') AND e.target IS NOT NULL GROUP BY e.target", $p);
        // Médianes de lecture par projet
        $reads = [];
        foreach ($this->all("SELECT e.target, e.value, e.x FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'sheet_close'", $p) as $r) {
            $reads[$r['target']]['ms'][] = (int)$r['value'];
            $reads[$r['target']]['pct'][] = (int)$r['x'];
        }
        // Visionnage des vidéos, additionné par visite : « regardée » à partir de 15 s ou de 90 % atteints.
        $watch = [];
        foreach ($this->all("SELECT e.target, e.visit_id, SUM(e.value) s, MAX(e.x) p FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'video' AND e.meta = 'watch' AND e.target IS NOT NULL GROUP BY e.target, e.visit_id", $p) as $r) {
            $watch[$r['target']][] = ['s' => (int)$r['s'], 'p' => (int)$r['p']];
        }
        foreach ($rows as &$r) {
            $r['median_ms'] = self::median($reads[$r['id']]['ms'] ?? []);
            $r['median_pct'] = self::median($reads[$r['id']]['pct'] ?? []);
            $ws = $watch[$r['id']] ?? [];
            $r['video_views'] = count(array_filter($ws, fn($x) => $x['s'] >= 15 || $x['p'] >= 90));
            $r['video_watch_s'] = self::median(array_column($ws, 's'));
            $r['video_watch_pct'] = self::median(array_column($ws, 'p'));
        }
        unset($r);
        $ctas = $this->all("SELECT e.target kind, e.meta id, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'prefill' AND e.target IN ('talk','demo') GROUP BY kind, id", $p);
        $sources = $this->all("SELECT e.meta src, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'sheet_open' GROUP BY src ORDER BY n DESC", $p);
        $filters = $this->all("SELECT e.target, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'filter' GROUP BY e.target ORDER BY n DESC", $p);
        $more = (int)$this->one("SELECT COUNT(*) FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'grid_more'", $p);
        $timeline = $this->all("SELECT e.target, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'timeline' GROUP BY e.target ORDER BY n DESC LIMIT 20", $p);
        $outs = $this->all("SELECT e.target, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'out' GROUP BY e.target ORDER BY n DESC LIMIT 20", $p);
        return ['total' => $total, 'projects' => $rows, 'ctas' => $ctas, 'sources' => $sources, 'filters' => $filters, 'grid_more' => $more, 'timeline' => $timeline, 'outbound' => $outs];
    }

    /* ------------------------------------------------------------ Contact */
    private function api_contact(): array
    {
        [$w, $p] = $this->vw();
        $total = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p);
        $step = fn(string $type, string $target) => (int)$this->one("SELECT COUNT(DISTINCT e.visit_id) FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = ? AND e.target = ?", [...$p, $type, $target]);
        $funnel = [
            ['k' => 'visits', 'n' => $total],
            ['k' => 'saw_contact', 'n' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.sections_mask & 256", $p)],
            ['k' => 'form_view', 'n' => $step('form', 'view')],
            ['k' => 'form_start', 'n' => $step('form', 'start')],
            ['k' => 'field_name', 'n' => $step('form', 'field:name')],
            ['k' => 'field_email', 'n' => $step('form', 'field:email')],
            ['k' => 'field_message', 'n' => $step('form', 'field:message')],
            ['k' => 'submit', 'n' => (int)$this->one("SELECT COUNT(DISTINCT e.visit_id) FROM events e JOIN visits v ON v.id = e.visit_id
                WHERE $w AND e.type = 'form' AND e.target IN ('error','sent','fail','too_fast','too_many')", $p)],
            ['k' => 'sent', 'n' => $step('form', 'sent')],
        ];
        $errors = [];
        foreach ($this->all("SELECT e.meta FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'form' AND e.target = 'error'", $p) as $r) {
            foreach (array_filter(explode(',', (string)$r['meta'])) as $f) $errors[$f] = ($errors[$f] ?? 0) + 1;
        }
        arsort($errors);
        $outcomes = $this->all("SELECT e.target k, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'form'
            AND e.target IN ('error','sent','fail','too_fast','too_many','honeypot') GROUP BY k", $p);
        $types = $this->all("SELECT e.meta k, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'form' AND e.target = 'sent' GROUP BY k", $p);
        $prefill = $this->all("SELECT e.target k, COUNT(*) n, COUNT(DISTINCT e.visit_id) visits, SUM(v.converted) conv FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'prefill' GROUP BY k ORDER BY n DESC", $p);
        $mail = $this->all("SELECT e.target k, COUNT(DISTINCT e.visit_id) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'mail' GROUP BY k", $p);
        $abandon = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.form_started = 1 AND v.converted = 0", $p);
        $byKind = $this->all("SELECT v.ref_kind k, COUNT(*) n, SUM(v.converted) conv, SUM(v.form_started) started FROM visits v WHERE $w GROUP BY k ORDER BY n DESC", $p);
        $timeToSend = array_map('intval', array_column($this->all("SELECT e.t_ms FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'form' AND e.target = 'sent'", $p), 't_ms'));
        return ['total' => $total, 'funnel' => $funnel, 'errors' => $errors, 'outcomes' => $outcomes, 'types' => $types, 'prefill' => $prefill,
            'mail' => $mail, 'abandon' => $abandon, 'by_kind' => $byKind, 'median_time_to_send_ms' => self::median($timeToSend)];
    }

    /* ------------------------------------------------------------ Clics */
    private function api_clicks(): array
    {
        [$w, $p] = $this->vw();
        $rows = $this->all("SELECT e.section, e.target, MAX(e.meta) project, SUM(e.type = 'click') clicks, COUNT(DISTINCT CASE WHEN e.type = 'click' THEN e.visit_id END) visits,
                SUM(e.type = 'dead' AND e.meta LIKE 'ui%') dead_ui, SUM(e.type = 'dead' AND e.meta LIKE 'text%') dead_text, SUM(e.type = 'rage') rage,
                SUM(e.type = 'click' AND e.device = 'mobile') mobile
            FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type IN ('click','dead','rage')
            GROUP BY e.section, e.target ORDER BY clicks DESC LIMIT 150", $p);
        return ['total' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p), 'targets' => $rows,
            'clicks' => (int)$this->one("SELECT COUNT(*) FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'click'", $p)];
    }

    /* Données de la carte de chaleur posée sur le vrai site */
    private function api_heatmap(): array
    {
        [$w, $p] = $this->vw();
        $mode = in_array($_GET['mode'] ?? '', ['click', 'dead', 'rage'], true) ? $_GET['mode'] : 'click';
        $pts = [];
        foreach ($this->all("SELECT e.section, e.target, e.meta, e.x, e.y FROM events e JOIN visits v ON v.id = e.visit_id
                WHERE $w AND e.type = ? AND e.target IS NOT NULL AND (e.page IS NULL OR e.page IN ('/', '/en/'))
                ORDER BY e.id DESC LIMIT 20000", [...$p, $mode]) as $r) {
            $project = $mode === 'dead' ? (explode(':', (string)$r['meta'])[1] ?? null) : $r['meta'];
            $k = $r['section'] . '¦' . $r['target'] . '¦' . ($r['section'] === '#sheet' ? $project : '');
            $pts[$k] ??= ['section' => $r['section'], 'target' => $r['target'], 'project' => $r['section'] === '#sheet' ? $project : null, 'n' => 0, 'pts' => []];
            $pts[$k]['n']++;
            if ($r['x'] !== null && count($pts[$k]['pts']) < 400) $pts[$k]['pts'][] = [(int)$r['x'], (int)$r['y']];
        }
        $total = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p);
        $reach = [];
        for ($s = 0; $s <= 100; $s += 5) $reach[] = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.max_scroll >= $s", $p);
        $dwell = $this->all("SELECT e.section, SUM(e.value) ms FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'dwell' AND e.section <> '#sheet' GROUP BY e.section", $p);
        return ['mode' => $mode, 'total' => $total, 'targets' => array_values($pts), 'reach' => $reach, 'dwell' => $dwell,
            'range' => [$this->from, $this->to], 'device' => $this->device];
    }

    /* ------------------------------------------------------------ Frictions */
    private function api_frictions(): array
    {
        [$w, $p] = $this->vw();
        $dead = $this->all("SELECT e.section, e.target, SUBSTRING_INDEX(e.meta, ':', 1) kind, COUNT(*) n, COUNT(DISTINCT e.visit_id) visits
            FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'dead' GROUP BY e.section, e.target, kind ORDER BY kind = 'ui' DESC, n DESC LIMIT 40", $p);
        $rage = $this->all("SELECT e.section, e.target, COUNT(*) n, MAX(e.value) max_clicks, COUNT(DISTINCT e.visit_id) visits
            FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'rage' GROUP BY e.section, e.target ORDER BY n DESC LIMIT 30", $p);
        $errors = $this->all("SELECT e.meta message, e.target file, e.value line, COUNT(*) n, COUNT(DISTINCT e.visit_id) visits, MAX(e.at) last,
                GROUP_CONCAT(DISTINCT CONCAT(v.browser, ' ', v.browser_v) SEPARATOR ', ') browsers
            FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'err' GROUP BY message, file, line ORDER BY n DESC LIMIT 30", $p);
        $slow = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.lcp_ms > 4000 AND v.load_state = 'visible'", $p);
        $video = $this->all("SELECT e.target id, COUNT(*) n, COUNT(DISTINCT e.visit_id) visits FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = 'video' AND e.meta = 'placeholder' GROUP BY e.target ORDER BY n DESC", $p);
        return ['dead' => $dead, 'rage' => $rage, 'errors' => $errors, 'slow' => $slow, 'video_wanted' => $video,
            'total' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p)];
    }

    /* ------------------------------------------------------------ Vitesse réelle */
    private function api_perf(): array
    {
        [$w, $p] = $this->vw();
        // Mesures d'avant le 13/12/2026 : l'état au chargement n'était pas relevé (page ouverte en arrière-plan ?).
        // Écartées des temps de chargement par défaut, comptées à part.
        $legacy = ($_GET['legacy'] ?? '') === '1';
        $rows = $this->all("SELECT v.id, v.day, v.started_at, v.device, v.browser, v.browser_v, v.os, v.country, v.referrer, v.connection, v.load_state, v.build,
                v.lcp_ms lcp, v.inp_ms inp, v.cls_x1000 cls, v.fcp_ms fcp, v.ttfb_ms ttfb, v.lcp_el, v.inp_el, v.inp_ev, v.inp_wait, v.inp_code, v.inp_paint
            FROM visits v WHERE $w", $p);
        $loadOk = fn($r) => $r['load_state'] === 'visible' || ($legacy && $r['load_state'] === null);
        foreach ($rows as &$r) {
            if (!$loadOk($r)) $r['lcp'] = $r['fcp'] = $r['ttfb'] = null;
        }
        unset($r);
        $stats = function (array $sub, string $m): array {
            [$good, $poor] = self::VITALS[$m];
            $vals = array_map('intval', array_values(array_filter(array_column($sub, $m), fn($x) => $x !== null)));
            $n = count($vals);
            return [
                'n' => $n, 'p50' => self::pct($vals, .5), 'p75' => self::pct($vals, .75), 'p95' => self::pct($vals, .95), 'max' => $n ? max($vals) : null,
                'good' => $n ? round(count(array_filter($vals, fn($x) => $x <= $good)) / $n * 100, 1) : null,
                'poor' => $n ? round(count(array_filter($vals, fn($x) => $x > $poor)) / $n * 100, 1) : null,
            ];
        };
        $out = [];
        foreach (['all', 'desktop', 'mobile', 'tablet'] as $dev) {
            $sub = $dev === 'all' ? $rows : array_values(array_filter($rows, fn($r) => $r['device'] === $dev));
            if (!$sub) continue;
            foreach (array_keys(self::VITALS) as $m) $out[$dev][$m] = $stats($sub, $m);
        }
        $p75 = fn(array $v) => self::pct(array_map('intval', array_values(array_filter($v, fn($x) => $x !== null))), .75);
        $group = function (string $key, ?callable $keep = null) use ($rows, $p75): array {
            $g = [];
            foreach ($rows as $r) {
                if ($keep && !$keep($r)) continue;
                $g[$r[$key] ?? '?'][] = $r;
            }
            $res = [];
            foreach ($g as $k => $list) $res[] = ['k' => $k, 'n' => count($list), 'lcp' => $p75(array_column($list, 'lcp')), 'inp' => $p75(array_column($list, 'inp')),
                'cls' => $p75(array_column($list, 'cls')), 'ttfb' => $p75(array_column($list, 'ttfb')),
                'first' => min(array_column($list, 'started_at')), 'last' => max(array_column($list, 'started_at'))];
            usort($res, fn($a, $b) => $b['n'] <=> $a['n']);
            return $res;
        };
        // Par jour : 75e centile du LCP et de l'INP
        $trend = [];
        foreach ($rows as $r) { $trend[$r['day']]['lcp'][] = $r['lcp']; $trend[$r['day']]['inp'][] = $r['inp']; }
        ksort($trend);
        $trend = array_map(fn($d, $v) => ['day' => $d, 'lcp' => $p75($v['lcp']), 'inp' => $p75($v['inp']),
            'n' => count(array_filter($v['lcp'], fn($x) => $x !== null))], array_keys($trend), $trend);
        // Interactions lentes, par élément : quoi corriger en premier
        $inp = [];
        foreach ($rows as $r) {
            if ($r['inp'] === null || $r['inp_el'] === null) continue;
            $k = $r['inp_el'];
            $inp[$k] ??= ['el' => $k, 'ev' => [], 'v' => [], 'wait' => [], 'code' => [], 'paint' => [], 'mobile' => 0];
            $inp[$k]['v'][] = (int)$r['inp'];
            foreach (['wait', 'code', 'paint'] as $ph) if ($r['inp_' . $ph] !== null) $inp[$k][$ph][] = (int)$r['inp_' . $ph];
            if ($r['inp_ev']) $inp[$k]['ev'][$r['inp_ev']] = true;
            if ($r['device'] === 'mobile') $inp[$k]['mobile']++;
        }
        $inp = array_map(fn($x) => ['el' => $x['el'], 'ev' => implode(', ', array_keys($x['ev'])), 'n' => count($x['v']), 'p75' => self::pct($x['v'], .75),
            'max' => max($x['v']), 'wait' => self::median($x['wait']), 'code' => self::median($x['code']), 'paint' => self::median($x['paint']), 'mobile' => $x['mobile']], array_values($inp));
        usort($inp, fn($a, $b) => $b['p75'] <=> $a['p75']);
        $lcpEl = [];
        foreach ($rows as $r) if ($r['lcp'] !== null) $lcpEl[$r['lcp_el'] ?? '?'][] = (int)$r['lcp'];
        $lcpEl = array_map(fn($k, $v) => ['el' => $k, 'n' => count($v), 'p75' => self::pct($v, .75)], array_keys($lcpEl), $lcpEl);
        usort($lcpEl, fn($a, $b) => $b['n'] <=> $a['n']);
        // Les mesures les plus lentes, avec leur contexte (navigateur, provenance) : pour expliquer un 75e centile
        $worst = array_values(array_filter($rows, fn($r) => $r['lcp'] !== null || $r['inp'] !== null || $r['cls'] !== null));
        usort($worst, fn($a, $b) => max((int)$b['lcp'] / 2500, (int)$b['inp'] / 200, (int)$b['cls'] / 100) <=> max((int)$a['lcp'] / 2500, (int)$a['inp'] / 200, (int)$a['cls'] / 100));
        $states = [];
        foreach ($this->all("SELECT COALESCE(v.load_state, 'legacy') k, COUNT(*) n FROM visits v WHERE $w GROUP BY k", $p) as $x) $states[$x['k']] = (int)$x['n'];
        return [
            'devices' => $out, 'trend' => $trend, 'thresholds' => self::VITALS, 'legacy' => $legacy, 'states' => $states,
            'builds' => $group('build'), 'browsers' => $group('browser'), 'connections' => $group('connection'),
            'inp_elements' => array_slice($inp, 0, 20), 'lcp_elements' => array_slice($lcpEl, 0, 10),
            'worst' => array_slice(array_map(fn($r) => array_diff_key($r, ['day' => 1]), $worst), 0, 25),
        ];
    }

    /* ------------------------------------------------------------ Retours (compteur local sans identifiant, depuis le 13/12/2026) */
    private function api_returns(): array
    {
        [$w, $p] = $this->vw();
        $base = "FROM visits v WHERE $w AND v.same_session = 0";
        $tot = $this->row("SELECT COUNT(*) visits, SUM(v.visit_n IS NOT NULL) counted, SUM(v.visit_n = 1) first, SUM(v.visit_n >= 2) `returning`,
                SUM(v.camp_return) camp_return, SUM(v.visit_n >= 2 AND v.campaign_id IS NOT NULL) camp_returning $base", $p);
        $reloads = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.same_session = 1", $p);
        $rank = $this->all("SELECT CASE WHEN v.visit_n = 1 THEN '1re visite' WHEN v.visit_n = 2 THEN '2e visite' WHEN v.visit_n = 3 THEN '3e visite'
                WHEN v.visit_n <= 5 THEN '4e ou 5e' WHEN v.visit_n <= 10 THEN '6e à 10e' ELSE 'plus de 10' END k, MIN(v.visit_n) o, COUNT(*) n
            $base AND v.visit_n IS NOT NULL GROUP BY k ORDER BY o", $p);
        $gap = $this->all("SELECT CASE WHEN v.days_since = 0 THEN 'le même jour' WHEN v.days_since = 1 THEN 'le lendemain' WHEN v.days_since <= 7 THEN '2 à 7 jours'
                WHEN v.days_since <= 30 THEN '8 à 30 jours' WHEN v.days_since <= 90 THEN '1 à 3 mois' ELSE 'plus de 3 mois' END k, MIN(v.days_since) o, COUNT(*) n
            $base AND v.visit_n >= 2 AND v.days_since IS NOT NULL GROUP BY k ORDER BY o", $p);
        $series = $this->all("SELECT v.day, SUM(v.visit_n = 1) first, SUM(v.visit_n >= 2) `returning`, SUM(v.visit_n IS NULL) unknown $base GROUP BY v.day ORDER BY v.day", $p);
        // Comportement : nouveaux et revenants comparés
        $cmp = [];
        foreach (['first' => 'v.visit_n = 1', 'returning' => 'v.visit_n >= 2'] as $k => $cond) {
            $r = $this->row("SELECT COUNT(*) n, SUM(v.converted) conv, AVG(v.max_scroll) scroll,
                    SUM(EXISTS (SELECT 1 FROM events e WHERE e.visit_id = v.id AND e.type = 'sheet_open')) sheets $base AND $cond", $p);
            $d = array_map('intval', array_column($this->all("SELECT v.duration_ms $base AND $cond", $p), 'duration_ms'));
            $cmp[$k] = ['n' => (int)$r['n'], 'conv' => (int)$r['conv'], 'scroll' => round((float)$r['scroll']), 'sheets' => (int)$r['sheets'], 'median_ms' => self::median($d)];
        }
        $kinds = $this->all("SELECT v.ref_kind k, COUNT(*) n, SUM(v.visit_n >= 2) `returning` $base AND v.visit_n IS NOT NULL GROUP BY k ORDER BY n DESC", $p);
        $camps = $this->all("SELECT c.id, c.label, c.company, COUNT(*) visits, SUM(v.visit_n >= 2) returns, SUM(v.camp_return) back, MAX(v.visit_n) max_n,
                MAX(CASE WHEN v.visit_n >= 2 THEN v.started_at END) last_return
            FROM visits v JOIN campaigns c ON c.id = v.campaign_id WHERE $w AND v.same_session = 0 GROUP BY c.id HAVING returns > 0 ORDER BY last_return DESC", $p);
        return ['total' => $tot, 'reloads' => $reloads, 'rank' => $rank, 'gap' => $gap, 'series' => $series, 'compare' => $cmp, 'kinds' => $kinds, 'campaigns' => $camps];
    }

    /* ------------------------------------------------------------ Secrets et petits plaisirs */
    private function api_eggs(): array
    {
        [$w, $p] = $this->vw();
        $total = (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w", $p);
        $count = fn(string $type, ?string $target = null) => (int)$this->one("SELECT COUNT(DISTINCT e.visit_id) FROM events e JOIN visits v ON v.id = e.visit_id
            WHERE $w AND e.type = ?" . ($target !== null ? ' AND e.target = ?' : ''), $target !== null ? [...$p, $type, $target] : [...$p, $type]);
        $grav = $this->row("SELECT COUNT(*) n, ROUND(AVG(e.value)) avg_ms, MAX(e.value) max_ms, ROUND(AVG(CAST(e.meta AS UNSIGNED)), 1) avg_throws,
                MAX(CAST(e.meta AS UNSIGNED)) max_throws FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'gravity'", $p);
        $lang = $this->all("SELECT e.target k, e.meta src, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'lang' GROUP BY k, src", $p);
        $hint = $this->all("SELECT e.target k, COUNT(*) n FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w AND e.type = 'hint' GROUP BY k", $p);
        $found = $this->all("SELECT (v.eggs_mask & 1 > 0) + (v.eggs_mask & 2 > 0) + (v.eggs_mask & 4 > 0) k, COUNT(*) n FROM visits v WHERE $w GROUP BY k", $p);
        return [
            'total' => $total,
            'tsunami' => $count('egg', 'tsunami'), 'gravity' => $count('egg', 'gravity'), 'hire' => $count('egg', 'hire'),
            'gravity_stats' => $grav, 'lang' => $lang, 'hint' => $hint, 'found' => $found,
            'crypto' => $count('crypto', 'start'), 'copy' => $count('copy'), 'menu' => $count('menu', 'open'),
            'mobile_visits' => (int)$this->one("SELECT COUNT(*) FROM visits v WHERE $w AND v.device = 'mobile'", $p),
        ];
    }

    /* ------------------------------------------------------------ Historique (résumés journaliers, 25 mois) */
    private function api_history(): array
    {
        $months = $this->all("SELECT DATE_FORMAT(day, '%Y-%m') m, metric, SUM(value) v FROM daily WHERE device = 'all' AND dim = ''
            AND metric IN ('visits','visitors','converted','sheet_opens','campaign_visits') GROUP BY m, metric ORDER BY m");
        $out = [];
        foreach ($months as $r) $out[$r['m']][$r['metric']] = (int)$r['v'];
        // Le mois en cours n'est pas encore résumé : on le complète avec le brut
        $cur = date('Y-m');
        $live = $this->row("SELECT COUNT(*) visits, COUNT(DISTINCT day, visitor) visitors, SUM(converted) converted, SUM(campaign_id IS NOT NULL) campaign_visits
            FROM visits WHERE is_bot = 0 AND day >= ? AND day > COALESCE((SELECT MAX(day) FROM daily), '1970-01-01')", [$cur . '-01']);
        foreach (['visits', 'visitors', 'converted', 'campaign_visits'] as $k) $out[$cur][$k] = ($out[$cur][$k] ?? 0) + (int)($live[$k] ?? 0);
        $top = $this->all("SELECT dim, SUM(value) n FROM daily WHERE metric = 'sheet_open' AND device = 'all' GROUP BY dim ORDER BY n DESC LIMIT 10");
        return ['months' => $out, 'top_projects' => $top];
    }

    /* ------------------------------------------------------------ Santé de la collecte */
    private function api_health(): array
    {
        $since = date('Y-m-d', strtotime('-29 days'));
        $size = $this->all("SELECT table_name t, table_rows n, ROUND((data_length + index_length) / 1048576, 2) mb
            FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY (data_length + index_length) DESC");
        return [
            'rejects' => $this->all('SELECT day, reason, n FROM collect_rejects WHERE day >= ? ORDER BY day DESC, n DESC', [$since]),
            'bots' => $this->all('SELECT COALESCE(bot_reason, "?") reason, COUNT(*) n FROM visits WHERE is_bot = 1 AND day >= ? GROUP BY reason ORDER BY n DESC', [$since]),
            'payloads' => (int)$this->one('SELECT COALESCE(SUM(payloads_n), 0) FROM visits WHERE day >= ?', [$since]),
            'events' => (int)$this->one('SELECT COUNT(*) FROM events WHERE day >= ?', [$since]),
            'tables' => $size,
            'oldest' => $this->one('SELECT MIN(day) FROM visits'),
            'nightly' => $this->row("SELECT at, detail FROM admin_log WHERE action = 'nightly' ORDER BY id DESC LIMIT 1"),
            'geo_rows' => (int)$this->one('SELECT (SELECT COUNT(*) FROM ip4_country) + (SELECT COUNT(*) FROM ip6_country)'),
            'asn_rows' => (int)$this->one('SELECT (SELECT COUNT(*) FROM ip4_asn) + (SELECT COUNT(*) FROM ip6_asn)'),
            'asn_names' => (int)$this->one('SELECT COUNT(*) FROM asn_names'),
            'humans' => $this->row('SELECT SUM(is_bot = 0 AND human = 1) yes, SUM(is_bot = 0 AND human = 0) no, SUM(is_bot = 0 AND human IS NULL) unknown,
                SUM(is_bot = 1) bots, COUNT(*) total FROM visits WHERE day >= ?', [$since]),
            'bot_list' => $this->all('SELECT v.id, v.started_at, v.country, v.device, v.browser, v.browser_v, v.os, v.duration_ms, v.max_scroll, v.bot_reason, v.net_org, v.net_kind
                FROM visits v WHERE v.is_bot = 1 AND v.day >= ? ORDER BY v.started_at DESC LIMIT 60', [$since]),
            'unknown_country' => (int)$this->one('SELECT COUNT(*) FROM visits WHERE country IS NULL AND day >= ? AND is_bot = 0', [$since]),
            'php' => PHP_VERSION, 'db' => $this->one('SELECT VERSION()'),
            'server' => Sante::checks($this->db),
        ];
    }

    private function api_log(): array
    {
        return ['log' => $this->all('SELECT at, action, detail FROM admin_log ORDER BY id DESC LIMIT 200')];
    }

    /* ------------------------------------------------------------ Export CSV */
    private function api_export(): never
    {
        [$w, $p] = $this->vw();
        $what = ($_GET['what'] ?? '') === 'events' ? 'events' : 'visits';
        $sql = $what === 'events'
            ? "SELECT e.at, e.visit_id, e.t_ms, e.type, e.target, e.section, e.x, e.y, e.value, e.meta, e.device, e.page FROM events e JOIN visits v ON v.id = e.visit_id WHERE $w ORDER BY e.id"
            : "SELECT v.id, v.started_at, v.duration_ms, v.active_ms, v.referrer, v.ref_kind, c.label campaign, v.utm_source, v.utm_medium, v.utm_campaign, v.country,
                v.lang, v.site_lang, v.device, v.browser, v.browser_v, v.os, v.viewport_w, v.max_scroll, v.sections_mask, v.eggs_mask, v.events_n,
                v.form_started, v.converted, v.lcp_ms, v.inp_ms, v.cls_x1000, v.fcp_ms, v.ttfb_ms, v.lcp_el, v.inp_el, v.load_state, v.build,
                v.visit_n, v.days_since, v.same_session, v.camp_return, v.net_org, v.net_kind, v.human, v.is_bot, v.bot_reason, v.page, v.pages_n, v.last_page
                FROM visits v LEFT JOIN campaigns c ON c.id = v.campaign_id WHERE $w ORDER BY v.started_at";
        $q = $this->db->prepare($sql);
        $q->execute($p);
        header('Content-Type: text/csv; charset=utf-8');
        header("Content-Disposition: attachment; filename=\"folio-$what-{$this->from}-{$this->to}.csv\"");
        header('Cache-Control: no-store');
        $out = fopen('php://output', 'w');
        fwrite($out, "\xEF\xBB\xBF"); // Excel lit l'UTF-8
        $first = true;
        while ($r = $q->fetch()) {
            if ($first) { fputcsv($out, array_keys($r), ';'); $first = false; }
            // Une cellule qui commence par = + - @ serait exécutée comme formule par un tableur
            fputcsv($out, array_map(fn($x) => is_string($x) && preg_match('/^[=+\-@\t\r]/', $x) ? "'" . $x : $x, $r), ';');
        }
        Auth::log('export', "$what {$this->from} {$this->to}");
        exit;
    }

    /* ------------------------------------------------------------ Réglages */
    private function api_password(array $b): array
    {
        $u = Auth::user();
        $cur = (string)($b['current'] ?? '');
        $new = (string)($b['new'] ?? '');
        $hash = $this->one('SELECT pass_hash FROM admins WHERE id = ?', [$u['id']]);
        if (!password_verify($cur, (string)$hash)) json_out(['error' => 'current'], 422);
        if (mb_strlen($new) < Auth::MIN_PASSWORD) json_out(['error' => 'short', 'min' => Auth::MIN_PASSWORD], 422);
        $this->db->prepare('UPDATE admins SET pass_hash = ? WHERE id = ?')->execute([password_hash($new, Auth::algo()), $u['id']]);
        Auth::distrustOthers((int)$u['id']);
        Auth::log('password');
        return ['ok' => true];
    }
    private function api_totp_start(): array
    {
        $u = Auth::user();
        $_SESSION['totp_pending'] = Totp::newSecret();
        return ['secret' => $_SESSION['totp_pending'], 'uri' => Totp::uri($_SESSION['totp_pending'], $u['login'], 'Portfolio stats')];
    }
    private function api_totp_enable(array $b): array
    {
        $u = Auth::user();
        $secret = $_SESSION['totp_pending'] ?? null;
        $step = $secret ? Totp::verify($secret, (string)($b['code'] ?? ''), null) : null;
        if ($step === null) json_out(['error' => 'code'], 422);
        $this->db->prepare('UPDATE admins SET totp_secret = ?, totp_enabled = 1, totp_last_step = ? WHERE id = ?')->execute([$secret, $step, $u['id']]);
        unset($_SESSION['totp_pending']);
        // Nouveau secret : les validations faites avec l'ancien ne comptent plus, sauf sur cet appareil qui vient d'en donner un code
        Auth::distrustOthers((int)$u['id']);
        $this->db->prepare('UPDATE admin_devices SET totp_until = ? WHERE id = ?')
            ->execute([date('Y-m-d H:i:s', time() + Auth::TOTP_DAYS * 86400), (int)($_SESSION['device'] ?? 0)]);
        Auth::log('totp_on');
        return ['ok' => true];
    }
    private function api_totp_disable(array $b): array
    {
        $u = Auth::user();
        $a = $this->row('SELECT totp_secret, totp_last_step FROM admins WHERE id = ?', [$u['id']]);
        $step = Totp::verify((string)$a['totp_secret'], (string)($b['code'] ?? ''), $a['totp_last_step'] !== null ? (int)$a['totp_last_step'] : null);
        if ($step === null) json_out(['error' => 'code'], 422);
        $this->db->prepare('UPDATE admins SET totp_secret = NULL, totp_enabled = 0, totp_last_step = NULL WHERE id = ?')->execute([$u['id']]);
        Auth::log('totp_off');
        return ['ok' => true];
    }

    /* ------------------------------------------------------------ Appareils du tableau de bord */
    private function api_devices(): array
    {
        $u = Auth::user();
        $cur = (int)($_SESSION['device'] ?? 0);
        $rows = $this->all('SELECT id, name, device, browser, browser_v, os, country, first_at, last_at, logins, requests, revoked_at, stay_until, totp_until
            FROM admin_devices WHERE admin_id = ? ORDER BY revoked_at IS NOT NULL, last_at DESC', [$u['id']]);
        foreach ($rows as &$r) $r['current'] = (int)$r['id'] === $cur;
        unset($r);
        $fails = $this->all("SELECT at, action, detail FROM admin_log WHERE action IN ('login_fail', 'totp_fail') AND at > ? ORDER BY id DESC LIMIT 20",
            [date('Y-m-d H:i:s', strtotime('-30 days'))]);
        return ['devices' => $rows, 'fails' => $fails, 'cookie_days' => Auth::DEVICE_DAYS, 'stay_days' => Auth::STAY_DAYS, 'totp_days' => Auth::TOTP_DAYS, 'now' => now()];
    }
    private function ownDevice(array $b): array
    {
        $u = Auth::user();
        $d = $this->row('SELECT * FROM admin_devices WHERE id = ? AND admin_id = ?', [(int)($b['id'] ?? 0), $u['id']]);
        if (!$d) json_out(['error' => 'not_found'], 404);
        return $d;
    }
    private static function devLabel(array $d): string
    {
        return $d['name'] ?: trim(($d['browser'] ?? '?') . ' ' . ($d['browser_v'] ?? '') . ' · ' . ($d['os'] ?? '?'));
    }
    private function api_device_rename(array $b): array
    {
        $d = $this->ownDevice($b);
        $name = trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', (string)($b['name'] ?? '')) ?? '');
        if (mb_strlen($name) > 40) json_out(['error' => 'long'], 422);
        $this->db->prepare('UPDATE admin_devices SET name = ? WHERE id = ?')->execute([$name === '' ? null : $name, $d['id']]);
        Auth::log('device_rename', '#' . $d['id'] . ' ' . ($name === '' ? '(sans nom)' : $name));
        return ['ok' => true];
    }
    /** Déconnecte un appareil (ou tous les autres avec id = "others") : ses sessions sont refusées dès la requête suivante */
    private function api_device_revoke(array $b): array
    {
        $u = Auth::user();
        $cur = (int)($_SESSION['device'] ?? 0);
        if (($b['id'] ?? null) === 'others') {
            $q = $this->db->prepare('UPDATE admin_devices SET revoked_at = ? WHERE admin_id = ? AND id <> ? AND revoked_at IS NULL');
            $q->execute([now(), $u['id'], $cur]);
            Auth::log('device_revoke', 'tous les autres : ' . $q->rowCount());
            return ['revoked' => $q->rowCount(), 'self' => false];
        }
        $d = $this->ownDevice($b);
        $this->db->prepare('UPDATE admin_devices SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?')->execute([now(), $d['id']]);
        Auth::log('device_revoke', '#' . $d['id'] . ' ' . self::devLabel($d));
        if ((int)$d['id'] === $cur) Auth::logout();
        return ['revoked' => 1, 'self' => (int)$d['id'] === $cur];
    }
    /* ------------------------------------------------------------ Réseaux et robots */
    /** Corrige la nature (et le nom affiché) d'un réseau ; s'applique aussi aux visites déjà reçues */
    private function api_net_set(array $b): array
    {
        $asn = (int)($b['asn'] ?? 0);
        if ($asn <= 0) json_out(['error' => 'asn'], 422);
        $raw = (string)($this->one('SELECT name FROM asn_names WHERE asn = ?', [$asn]) ?: '');
        if (($b['kind'] ?? '') === 'auto') {
            $this->db->prepare('DELETE FROM net_overrides WHERE asn = ?')->execute([$asn]);
            $kind = Net::classify($asn, $raw);
            $label = null;
        } else {
            $kind = (string)($b['kind'] ?? '');
            if (!in_array($kind, Net::KINDS, true)) json_out(['error' => 'kind'], 422);
            $label = self::opt($b['label'] ?? null, 80);
            $this->db->prepare('REPLACE INTO net_overrides (asn, kind, label, updated_at) VALUES (?, ?, ?, ?)')->execute([$asn, $kind, $label, now()]);
        }
        $name = $label ?? (Net::tidy($raw) ?: 'AS' . $asn);
        $this->db->prepare('UPDATE visits SET net_kind = ?, net_org = ? WHERE net_asn = ?')->execute([$kind, $name, $asn]);
        $this->db->prepare('UPDATE campaign_hits SET net_kind = ?, net_org = ? WHERE net_asn = ?')->execute([$kind, $name, $asn]);
        // Les visites venues de ce réseau suivent sa nouvelle nature (sauf celles corrigées une par une)
        if ($kind === 'hosting') {
            $this->db->prepare("UPDATE visits SET is_bot = 1, bot_reason = 'datacenter' WHERE net_asn = ? AND is_bot = 0 AND COALESCE(human, 0) = 0 AND bot_reason IS NULL")->execute([$asn]);
        } else {
            $this->db->prepare("UPDATE visits SET is_bot = 0, bot_reason = NULL WHERE net_asn = ? AND bot_reason = 'datacenter'")->execute([$asn]);
        }
        Auth::log('net_set', "AS$asn $name : $kind");
        return ['ok' => true, 'kind' => $kind, 'name' => $name];
    }
    /** Corrige une visite à la main : robot, ou humain (elle ne sera plus jamais reclassée) */
    private function api_visit_flag(array $b): array
    {
        $id = (string)($b['id'] ?? '');
        if (!preg_match('/^[A-Za-z0-9]{16}$/', $id)) json_out(['error' => 'not_found'], 404);
        $bot = !empty($b['bot']);
        $q = $this->db->prepare('UPDATE visits SET is_bot = ?, bot_reason = ? WHERE id = ?');
        $q->execute([$bot ? 1 : 0, $bot ? 'manuel' : 'humain-manuel', $id]);
        if (!$q->rowCount() && !$this->one('SELECT 1 FROM visits WHERE id = ?', [$id])) json_out(['error' => 'not_found'], 404);
        Auth::log('visit_flag', "$id : " . ($bot ? 'robot' : 'humain'));
        return ['ok' => true];
    }

    /** L'alerte « nouvel appareil » a été vue depuis cet appareil */
    private function api_device_ack(): array
    {
        $this->db->prepare('UPDATE admin_devices SET ack_at = ? WHERE id = ?')->execute([now(), (int)($_SESSION['device'] ?? 0)]);
        return ['ok' => true];
    }
    /** Oublie un appareil déjà déconnecté (il réapparaîtra comme nouveau s'il se reconnecte) */
    private function api_device_forget(array $b): array
    {
        $d = $this->ownDevice($b);
        if (!$d['revoked_at']) json_out(['error' => 'active'], 409);
        $this->db->prepare('DELETE FROM admin_devices WHERE id = ?')->execute([$d['id']]);
        Auth::log('device_forget', '#' . $d['id'] . ' ' . self::devLabel($d));
        return ['ok' => true];
    }

    /** Suppression définitive d'une période (tests, visites parasites) */
    private function api_purge(array $b): array
    {
        $from = self::date((string)($b['from'] ?? ''));
        $to = self::date((string)($b['to'] ?? ''));
        if (!$from || !$to || ($b['confirm'] ?? '') !== 'SUPPRIMER') json_out(['error' => 'confirm'], 422);
        $onlyBots = !empty($b['bots_only']);
        $cond = 'day BETWEEN ? AND ?' . ($onlyBots ? ' AND is_bot = 1' : '');
        $this->db->beginTransaction();
        $ev = $this->db->prepare("DELETE e FROM events e JOIN visits v ON v.id = e.visit_id WHERE v.$cond");
        $ev->execute([$from, $to]);
        $vi = $this->db->prepare("DELETE FROM visits WHERE $cond");
        $vi->execute([$from, $to]);
        if (!$onlyBots) $this->db->prepare('DELETE FROM daily WHERE day BETWEEN ? AND ?')->execute([$from, $to]);
        $this->db->commit();
        Auth::log('purge', "$from → $to" . ($onlyBots ? ' (robots)' : '') . " : {$vi->rowCount()} visites, {$ev->rowCount()} événements");
        return ['visits' => $vi->rowCount(), 'events' => $ev->rowCount()];
    }

    /* ------------------------------------------------------------ Recherche (Google, Bing) */
    private function api_search(): array
    {
        $f = $this->from; $t = $this->to;
        $len = (int)((strtotime($t) - strtotime($f)) / 86400) + 1;
        $pt = date('Y-m-d', strtotime("$f -1 day"));
        $pf = date('Y-m-d', strtotime("$pt -" . ($len - 1) . ' days'));
        $meta = [];
        foreach ($this->all('SELECT k, v, at FROM search_meta') as $m) $meta[$m['k']] = json_decode((string)$m['v'], true);
        $pos = 'ROUND(SUM(position * impressions) / NULLIF(SUM(CASE WHEN position IS NULL THEN 0 ELSE impressions END), 0), 2)';
        $sum = "SUM(clicks) clicks, SUM(impressions) impressions, $pos position";

        /* ---------------- Google */
        $tot = fn (string $type, string $a, string $b) => $this->row("SELECT $sum FROM gsc_dims WHERE type = ? AND dim = 'total' AND day BETWEEN ? AND ?", [$type, $a, $b]);
        $types = [];
        foreach ([...Search::TYPES, 'ia'] as $ty) $types[$ty] = ['cur' => $tot($ty, $f, $t), 'prev' => $tot($ty, $pf, $pt)];
        $dims = fn (string $type, string $dim, int $limit = 500, ?string $a = null, ?string $b = null) => $this->all(
            "SELECT val k, $sum FROM gsc_dims WHERE type = ? AND dim = ? AND day BETWEEN ? AND ? GROUP BY val ORDER BY impressions DESC, clicks DESC LIMIT $limit",
            [$type, $dim, $a ?? $f, $b ?? $t]);
        // Requêtes : période, période précédente (évolution de la position) et première apparition
        $queries = $dims('web', 'query', 1000);
        $prevQ = [];
        foreach ($dims('web', 'query', 5000, $pf, $pt) as $r) $prevQ[$r['k']] = $r;
        $first = [];
        foreach ($this->all("SELECT val k, MIN(day) d FROM gsc_dims WHERE type = 'web' AND dim = 'query' AND impressions > 0 GROUP BY val") as $r) $first[$r['k']] = $r['d'];
        $pagesPerQ = [];
        foreach ($this->all("SELECT query, COUNT(DISTINCT page) n FROM gsc_rows WHERE type = 'web' AND day BETWEEN ? AND ? GROUP BY query", [$f, $t]) as $r) $pagesPerQ[$r['query']] = (int)$r['n'];
        foreach ($queries as &$q) {
            $p = $prevQ[$q['k']] ?? null;
            $q += ['prev_clicks' => $p['clicks'] ?? null, 'prev_impressions' => $p['impressions'] ?? null, 'prev_position' => $p['position'] ?? null,
                'first' => $first[$q['k']] ?? null, 'pages' => $pagesPerQ[$q['k']] ?? 0];
        }
        unset($q);
        // Pages : chiffres Google + requête principale + ce que font ensuite les visiteurs venus de Google (mesure du site)
        $pages = $dims('web', 'page', 500);
        $topQ = [];
        foreach ($this->all("SELECT page, query, SUM(impressions) i, SUM(clicks) c FROM gsc_rows WHERE type = 'web' AND day BETWEEN ? AND ? GROUP BY page, query ORDER BY c DESC, i DESC", [$f, $t]) as $r)
            $topQ[$r['page']] ??= ['query' => $r['query']];
        $own = [];
        foreach ($this->all("SELECT COALESCE(page, '/') pg, COUNT(*) n, ROUND(AVG(duration_ms)) avg_ms, SUM(pages_n >= 2) onward, SUM(converted) conv
            FROM visits WHERE day BETWEEN ? AND ? AND is_bot = 0 AND ref_kind = 'search' AND referrer LIKE '%google.%' GROUP BY pg", [$f, $t]) as $r) $own[$r['pg']] = $r;
        $host = Search::host();
        foreach ($pages as &$p) {
            $path = (string)parse_url($p['k'], PHP_URL_PATH) ?: '/';
            $p += ['path' => $path, 'top_query' => $topQ[$p['k']]['query'] ?? null, 'own' => $own[$path] ?? null];
        }
        unset($p);
        $totWeb = $types['web']['cur'];
        $inQueries = $this->row("SELECT SUM(clicks) clicks, SUM(impressions) impressions FROM gsc_dims WHERE type = 'web' AND dim = 'query' AND day BETWEEN ? AND ?", [$f, $t]);
        $google = [
            'types' => $types,
            'days' => $this->all("SELECT day, type, clicks, impressions, position FROM gsc_dims WHERE dim = 'total' AND day BETWEEN ? AND ? ORDER BY day", [$f, $t]),
            'queries' => $queries,
            'pages' => $pages,
            'pairs' => $this->all("SELECT query, page, $sum, COUNT(DISTINCT country) countries FROM gsc_rows WHERE type = 'web' AND day BETWEEN ? AND ?
                GROUP BY query, page ORDER BY impressions DESC LIMIT 400", [$f, $t]),
            'countries' => $dims('web', 'country'),
            'devices' => $dims('web', 'device'),
            'appearance' => $dims('web', 'appearance'),
            'branded' => $dims('web', 'branded'),
            'branded_days' => $this->all("SELECT day, val, clicks, impressions FROM gsc_dims WHERE type = 'web' AND dim = 'branded' AND day BETWEEN ? AND ? ORDER BY day", [$f, $t]),
            'hours' => $this->all("SELECT val k, clicks, impressions FROM gsc_dims WHERE type = 'web' AND dim = 'hour' AND day >= CURDATE() - INTERVAL 10 DAY ORDER BY val"),
            'ia' => ['pages' => $dims('ia', 'page', 100), 'countries' => $dims('ia', 'country', 50), 'devices' => $dims('ia', 'device', 5)],
            'other' => array_combine(['image', 'video', 'news', 'discover', 'googleNews'], array_map(fn ($ty) => ['pages' => $dims($ty, 'page', 50), 'queries' => $dims($ty, 'query', 50)],
                ['image', 'video', 'news', 'discover', 'googleNews'])),
            // Requêtes masquées par Google (trop rares, protégées) : écart entre le total et la somme des requêtes
            'hidden' => ['clicks' => max(0, (int)($totWeb['clicks'] ?? 0) - (int)($inQueries['clicks'] ?? 0)), 'impressions' => max(0, (int)($totWeb['impressions'] ?? 0) - (int)($inQueries['impressions'] ?? 0))],
            'inspect' => $this->all('SELECT * FROM gsc_inspect ORDER BY url'),
            'inspect_log' => $this->all('SELECT url, at, verdict, coverage FROM gsc_inspect_log ORDER BY at DESC LIMIT 150'),
            'sitemaps' => $this->all('SELECT * FROM gsc_sitemaps ORDER BY path'),
            'range' => $this->row("SELECT MIN(day) first, MAX(day) last FROM gsc_dims WHERE dim = 'total' AND impressions > 0"),
        ];

        /* ---------------- Bing */
        $btot = fn (string $a, string $b) => $this->row('SELECT SUM(clicks) clicks, SUM(impressions) impressions FROM bing_traffic WHERE day BETWEEN ? AND ?', [$a, $b]);
        $bstats = fn (string $kind) => $this->all("SELECT label k, SUM(clicks) clicks, SUM(impressions) impressions,
            ROUND(SUM(avg_imp_pos * impressions) / NULLIF(SUM(CASE WHEN avg_imp_pos IS NULL THEN 0 ELSE impressions END), 0), 2) position,
            ROUND(SUM(avg_click_pos * clicks) / NULLIF(SUM(CASE WHEN avg_click_pos IS NULL THEN 0 ELSE clicks END), 0), 2) click_position,
            MIN(day) first, MAX(day) last FROM bing_stats WHERE kind = ? AND day BETWEEN ? AND ? GROUP BY label ORDER BY impressions DESC LIMIT 1000", [$kind, $f, $t]);
        $bing = [
            'cur' => $btot($f, $t), 'prev' => $btot($pf, $pt),
            'days' => $this->all('SELECT day, clicks, impressions FROM bing_traffic WHERE day BETWEEN ? AND ? ORDER BY day', [$f, $t]),
            'queries' => $bstats('query'),
            'pages' => $bstats('page'),
            'query_pages' => $this->all("SELECT query, page, SUM(clicks) clicks, SUM(impressions) impressions,
                ROUND(SUM(avg_imp_pos * impressions) / NULLIF(SUM(impressions), 0), 2) position FROM bing_query_pages WHERE day BETWEEN ? AND ? GROUP BY query, page ORDER BY impressions DESC LIMIT 300", [$f, $t]),
            'crawl' => $this->all('SELECT * FROM bing_crawl WHERE day BETWEEN ? AND ? ORDER BY day', [$f, $t]),
            'crawl_last' => $this->row('SELECT * FROM bing_crawl ORDER BY day DESC LIMIT 1'),
            'issues' => $this->all('SELECT * FROM bing_issues ORDER BY in_links DESC, url'),
            'links' => $this->all('SELECT url, n FROM bing_links ORDER BY n DESC'),
            'backlinks' => $this->all('SELECT target, source, anchor, first_seen, last_seen FROM bing_backlinks ORDER BY first_seen DESC LIMIT 500'),
            'urls' => $this->all('SELECT * FROM bing_urls ORDER BY url'),
            'feeds' => $this->all('SELECT * FROM bing_feeds ORDER BY url'),
            'keywords' => $this->all('SELECT query k, MAX(day) last, ROUND(AVG(impressions)) impressions, ROUND(AVG(broad)) broad, COUNT(*) weeks FROM bing_keywords
                WHERE day >= CURDATE() - INTERVAL 6 MONTH GROUP BY query ORDER BY impressions DESC'),
            'keyword_weeks' => $this->all('SELECT query k, day, impressions, broad FROM bing_keywords WHERE day >= CURDATE() - INTERVAL 6 MONTH ORDER BY day'),
        ];

        /* ---------------- Visites mesurées par le site depuis les moteurs (pour comparer aux clics annoncés) */
        $engines = $this->all("SELECT CASE WHEN referrer LIKE '%google.%' THEN 'Google' WHEN referrer LIKE '%bing.%' THEN 'Bing' WHEN referrer LIKE '%duckduckgo.%' THEN 'DuckDuckGo'
                WHEN referrer LIKE '%qwant.%' THEN 'Qwant' WHEN referrer LIKE '%ecosia.%' THEN 'Ecosia' WHEN referrer LIKE '%yahoo.%' THEN 'Yahoo' WHEN referrer LIKE '%brave.%' THEN 'Brave'
                WHEN referrer LIKE '%yandex.%' THEN 'Yandex' WHEN referrer LIKE '%startpage.%' THEN 'Startpage' ELSE referrer END k,
            COUNT(*) n, ROUND(AVG(duration_ms)) avg_ms, SUM(pages_n >= 2) onward, SUM(converted) conv
            FROM visits WHERE day BETWEEN ? AND ? AND is_bot = 0 AND ref_kind = 'search' GROUP BY k ORDER BY n DESC", [$f, $t]);
        $ownDays = $this->all("SELECT day, SUM(referrer LIKE '%google.%') google, SUM(referrer LIKE '%bing.%') bing, COUNT(*) n
            FROM visits WHERE day BETWEEN ? AND ? AND is_bot = 0 AND ref_kind = 'search' GROUP BY day ORDER BY day", [$f, $t]);

        return ['from' => $f, 'to' => $t, 'prev' => [$pf, $pt], 'keys' => Search::status(), 'meta' => $meta, 'site' => Search::gSite(), 'host' => $host,
            'google' => $google, 'bing' => $bing, 'own' => ['engines' => $engines, 'days' => $ownDays]];
    }

    /** Enregistre le fichier du compte de service Google ou la clé de Bing, puis les teste (jamais renvoyés) */
    private function api_search_keys(array $b): array
    {
        $which = $b['which'] ?? '';
        $before = Search::keys();
        try {
            if ($which === 'google') {
                $email = Search::saveGoogle((string)($b['json'] ?? ''));
                Auth::log('search_keys', "Google : compte de service $email");
            } elseif ($which === 'bing') {
                Search::saveBing((string)($b['key'] ?? ''));
                Auth::log('search_keys', 'Bing : clé d\'API enregistrée');
            } else json_out(['error' => 'which'], 422);
        } catch (InvalidArgumentException $e) {
            json_out(['error' => $e->getMessage()], 422);
        } catch (RuntimeException $e) {
            json_out(['error' => 'write', 'detail' => $e->getMessage()], 500);
        }
        $test = (new Search($this->db))->test($which);
        if (Search::badKey($test)) {
            Search::restore($before);
            Auth::log('search_keys', ($which === 'google' ? 'Google' : 'Bing') . ' : clé refusée, ancienne clé gardée');
            json_out(['error' => 'refused', 'detail' => $test['error']], 422);
        }
        return ['status' => Search::status(), 'test' => $test];
    }

    private function api_search_forget(array $b): array
    {
        $which = $b['which'] ?? '';
        if (!in_array($which, ['google', 'bing'], true)) json_out(['error' => 'which'], 422);
        Search::forget($which);
        Auth::log('search_keys', ($which === 'google' ? 'Google' : 'Bing') . ' : clé supprimée');
        return ['status' => Search::status()];
    }

    /** Actualiser maintenant : la réponse part tout de suite, le passage continue ensuite (une à deux minutes) */
    private function api_search_refresh(array $b): never
    {
        if (rate_limited($this->db, 'search_refresh', 1, 120)) json_out(['error' => 'wait'], 429);
        $full = !empty($b['full']);
        Auth::log('search_refresh', $full ? 'Actualisation complète (16 mois)' : 'Actualisation');
        http_response_code(202);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['started' => true]);
        session_write_close();
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        ignore_user_abort(true);
        set_time_limit(600);
        try { Search::run($this->db, $full); } catch (Throwable $e) { error_log('[folio search] ' . $e->getMessage()); }
        exit;
    }
}
