<?php
/* ==========================================================================
   Réception des mesures envoyées par stats.js
   Format : { v: id de visite, s: n° d'envoi, i: infos d'arrivée, st: état, e: [événements] }
   Tout est validé champ par champ ; un envoi douteux est refusé en bloc et compté par raison.
   ========================================================================== */
declare(strict_types=1);

final class Reject extends Exception {}

final class Collect
{
    public const MAX_BYTES = 32768;
    public const MAX_EVENTS_PER_PAYLOAD = 200;
    public const MAX_EVENTS_PER_VISIT = 3000;
    public const MAX_PAYLOADS_PER_VISIT = 400;
    public const MAX_PAYLOADS_PER_IP = 300;          // par fenêtre de 10 minutes
    public const MAX_DURATION_MS = 6 * 3600 * 1000;

    /** Types d'événements acceptés (tout le reste est refusé) */
    public const TYPES = [
        'sec', 'dwell', 'scroll', 'click', 'dead', 'rage', 'out', 'nav', 'menu', 'copy',
        'sheet_open', 'sheet_close', 'video', 'filter', 'grid_more', 'timeline',
        'form', 'prefill', 'mail', 'lang', 'hint', 'egg', 'gravity', 'crypto', 'err', 'page',
    ];
    /** Sections du site, dans l'ordre (bit n° i de sections_mask) */
    public const SECTIONS = ['.hero', '#preuves', '#phare', '#hpb', '#projets', '#competences', '#parcours', '.about', '#contact', '.footer'];
    /** Clé d'élément (même format que la cible des événements) */
    public const KEY_RE = '/^[\p{L}\p{N} #.\-_:\[\]="\'\/|@>+,()?&%~*!]*$/u';

    public static function handle(string $raw): void
    {
        $db = db('collect');
        $day = today();
        try {
            if (strlen($raw) > self::MAX_BYTES) throw new Reject('too_big');
            $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
            if ($site !== '' && $site !== 'same-origin') throw new Reject('cross_site');
            $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
            if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== self::host()) throw new Reject('bad_origin');
            if (rate_limited($db, 'c:' . ip_key(), self::MAX_PAYLOADS_PER_IP, 600)) throw new Reject('rate_ip');

            $p = json_decode($raw, true, 6);
            if (!is_array($p)) throw new Reject('bad_json');
            $vid = self::str($p['v'] ?? null, 16, '/^[A-Za-z0-9]{16}$/') ?? throw new Reject('bad_visit');
            $events = $p['e'] ?? [];
            if (!is_array($events) || count($events) > self::MAX_EVENTS_PER_PAYLOAD) throw new Reject('bad_events');
            $st = is_array($p['st'] ?? null) ? $p['st'] : [];
            $init = is_array($p['i'] ?? null) ? $p['i'] : [];

            $clean = array_map([self::class, 'event'], array_values($events));
            self::store($db, $vid, $init, $st, $clean);
        } catch (Reject $r) {
            $db->prepare('INSERT INTO collect_rejects (day, reason, n) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE n = n + 1')
                ->execute([$day, $r->getMessage()]);
        }
    }

    public static function host(): string { return env('APP_HOST', 'localhost'); }

    /** Un événement : [t, type, cible, section, x, y, valeur, méta] */
    public static function event(mixed $e): array
    {
        if (!is_array($e) || count($e) < 2 || count($e) > 8) throw new Reject('bad_event');
        $raw = $e[0] ?? null;
        if (!(is_int($raw) || is_float($raw)) || $raw < 0 || $raw > self::MAX_DURATION_MS) throw new Reject('bad_time');
        $t = (int)round($raw);
        $type = is_string($e[1] ?? null) && in_array($e[1], self::TYPES, true) ? $e[1] : throw new Reject('bad_type');
        return [
            't' => $t,
            'type' => $type,
            'target' => self::str($e[2] ?? null, 96, self::KEY_RE),
            'section' => self::str($e[3] ?? null, 24, '/^[#.][\w-]+$/'),
            'x' => self::int($e[4] ?? null, 0, 100),
            'y' => self::int($e[5] ?? null, 0, 100),
            'value' => self::int($e[6] ?? null, -1000000000, 1000000000),
            'meta' => self::text($e[7] ?? null, 160),
        ];
    }

    private static function store(PDO $db, string $vid, array $init, array $st, array $events): void
    {
        $now = now();
        $q = $db->prepare('SELECT day, started_at, visitor, events_n, payloads_n, device, load_state FROM visits WHERE id = ?');
        $q->execute([$vid]);
        $visit = $q->fetch();

        $tNow = self::int($st['t'] ?? null, 0, self::MAX_DURATION_MS) ?? 0;
        if ($visit) {
            // Seul le navigateur qui a ouvert la visite peut la compléter
            if (!hash_equals($visit['visitor'], visitor_hash($db, $visit['day']))) throw new Reject('visit_owner');
            if ($visit['payloads_n'] >= self::MAX_PAYLOADS_PER_VISIT) throw new Reject('visit_payloads');
            if ($visit['events_n'] + count($events) > self::MAX_EVENTS_PER_VISIT) throw new Reject('visit_events');
            $started = $visit['started_at'];
            $device = $visit['device'];
            $loadState = $visit['load_state'];
        } else {
            $started = date('Y-m-d H:i:s', time() - intdiv($tNow, 1000));
            [$device, $loadState] = self::insertVisit($db, $vid, $started, $now, $init);
        }
        // Page ouverte en arrière-plan ou préchargée : ses temps de chargement mesureraient le moment
        // où l'onglet a été regardé (12 à 24 s relevés le 12/12 sur des aperçus Facebook), pas le site.
        $loaded = $loadState === null || $loadState === 'visible';
        // Page d'où vient ce paquet (une visite peut en parcourir plusieurs : une fiche, puis l'accueil)
        $pg = self::page($init['pg'] ?? null);
        $views = 0; $lastPage = null;
        foreach ($events as &$e) {
            if ($e['type'] !== 'page') continue;
            $e['target'] = self::page($e['target']);
            $views++;
            if ($e['target'] !== null) $lastPage = $e['target'];
        }
        unset($e);
        $inpe = self::str($st['inpe'] ?? null, 96, self::KEY_RE);

        $form = $conv = 0;
        foreach ($events as $e) {
            if ($e['type'] === 'form' && $e['target'] === 'start') $form = 1;
            if ($e['type'] === 'form' && $e['target'] === 'sent') { $form = 1; $conv = 1; }
        }
        // Première action humaine (souris, toucher, clavier, molette) : la visite n'est pas un robot,
        // même venue d'un hébergeur (VPN, poste de travail dans le cloud)
        // Le navigateur n'envoie cette preuve qu'après un vrai geste : clic, toucher, clavier, molette,
        // ou un déplacement de souris en plusieurs positions (un robot n'envoie souvent qu'un seul mouvement)
        $hi = self::int($st['hi'] ?? null, 0, self::MAX_DURATION_MS);
        if ($hi !== null) {
            $hk = self::str($st['hk'] ?? null, 8, '/^(souris|clic|toucher|clavier|molette)$/');
            $rev = "'" . implode("','", self::REVERSIBLE) . "'";
            $db->prepare("UPDATE visits SET human = 1, input_ms = COALESCE(input_ms, ?), human_kind = COALESCE(human_kind, ?),
                    is_bot = IF(bot_reason IN ($rev), 0, is_bot), bot_reason = IF(bot_reason IN ($rev), NULL, bot_reason)
                WHERE id = ? AND (human IS NULL OR human = 0)")->execute([$hi, $hk, $vid]);
        }
        $db->prepare('UPDATE visits SET last_at = ?, duration_ms = GREATEST(duration_ms, ?), active_ms = GREATEST(active_ms, ?),
                max_scroll = GREATEST(max_scroll, ?), sections_mask = sections_mask | ?, eggs_mask = eggs_mask | ?,
                events_n = events_n + ?, payloads_n = payloads_n + 1, form_started = GREATEST(form_started, ?), converted = GREATEST(converted, ?),
                lcp_ms = COALESCE(?, lcp_ms), inp_ms = COALESCE(?, inp_ms), cls_x1000 = COALESCE(?, cls_x1000),
                fcp_ms = COALESCE(?, fcp_ms), ttfb_ms = COALESCE(?, ttfb_ms), lcp_el = COALESCE(?, lcp_el),
                inp_el = IF(? IS NULL, inp_el, ?), inp_ev = IF(? IS NULL, inp_ev, ?), inp_wait = IF(? IS NULL, inp_wait, ?),
                inp_code = IF(? IS NULL, inp_code, ?), inp_paint = IF(? IS NULL, inp_paint, ?),
                pages_n = LEAST(pages_n + ?, 65535), last_page = COALESCE(?, last_page)
            WHERE id = ?')->execute([
            $now,
            min(self::int($st['d'] ?? null, 0, self::MAX_DURATION_MS) ?? 0, self::MAX_DURATION_MS),
            self::int($st['a'] ?? null, 0, self::MAX_DURATION_MS) ?? 0,
            self::int($st['sc'] ?? null, 0, 100) ?? 0,
            self::int($st['se'] ?? null, 0, (1 << count(self::SECTIONS)) - 1) ?? 0,
            self::int($st['eg'] ?? null, 0, 255) ?? 0,
            count($events), $form, $conv,
            $loaded ? self::int($st['lcp'] ?? null, 0, 65535) : null, self::int($st['inp'] ?? null, 0, 65535),
            self::int($st['cls'] ?? null, 0, 65535), $loaded ? self::int($st['fcp'] ?? null, 0, 65535) : null,
            $loaded ? self::int($st['ttfb'] ?? null, 0, 65535) : null,
            $loaded ? self::str($st['lcpe'] ?? null, 96, self::KEY_RE) : null,
            // l'attribution de l'INP suit la valeur : remplacée seulement quand une nouvelle pire interaction arrive
            ...self::pair($inpe), ...self::pair(self::str($st['inpt'] ?? null, 16, '/^[a-z]{2,16}$/')),
            ...self::pair(self::int($st['inpw'] ?? null, 0, 65535)), ...self::pair(self::int($st['inpc'] ?? null, 0, 65535)),
            ...self::pair(self::int($st['inpp'] ?? null, 0, 65535)),
            $views, $lastPage,
            $vid,
        ]);

        if (!$events) return;
        $base = strtotime($started);
        $rows = [];
        $args = [];
        foreach ($events as $e) {
            $rows[] = '(?,?,?,?,?,?,?,?,?,?,?,?,?)';
            $at = $base + intdiv($e['t'], 1000);
            array_push($args, $vid, date('Y-m-d', $at), date('Y-m-d H:i:s', $at), $e['t'], $e['type'], $e['target'],
                $e['section'], $e['x'], $e['y'], $e['value'], $e['meta'], $device, $e['type'] === 'page' ? $e['target'] : $pg);
        }
        $db->prepare('INSERT INTO events (visit_id, day, at, t_ms, type, target, section, x, y, value, meta, device, page) VALUES '
            . implode(',', $rows))->execute($args);
    }

    /** [valeur, valeur] pour « IF(? IS NULL, colonne, ?) » */
    private static function pair(mixed $v): array { return [$v, $v]; }

    /** Crée la visite ; renvoie [appareil, état au chargement] */
    private static function insertVisit(PDO $db, string $vid, string $started, string $now, array $init): array
    {
        $day = substr($started, 0, 10);
        $ua = Ua::parse(user_agent(), self::int($init['tp'] ?? null, 0, 20) ?? 0, self::int($init['sw'] ?? null, 0, 20000) ?? 0);
        $bot = $ua['bot'];
        if (!$bot && (int)($init['wd'] ?? 0) === 1) $bot = 'webdriver';
        $sw = self::int($init['sw'] ?? null, 0, 20000);
        $sh = self::int($init['sh'] ?? null, 0, 20000);
        $vw = self::int($init['vw'] ?? null, 0, 20000);
        if (!$bot && $ua['device'] === 'desktop') $bot = self::screenBot($sw, $sh, $vw);
        // Réseau : opérateur, entreprise, hébergeur… (l'adresse IP n'est pas gardée)
        $net = Net::lookup($db, client_ip());
        // Hébergeur (AWS, OVH…) : robot jusqu'à preuve du contraire (une vraie action humaine le réhabilite, cas d'un VPN)
        if (!$bot && $net && $net['kind'] === 'hosting') $bot = 'datacenter';
        // Navigateur qui ment sur lui-même (robot qui se fait passer pour un iPhone…) ; annulé par une vraie action humaine
        $en = self::str($init['en'] ?? null, 1, '/^[bgwx]$/');
        $pf = self::str($init['pf'] ?? null, 4, '/^(win|mac|iph|ipa|lin|larm|x)$/');
        if (!$bot) $bot = self::liar($ua, $en, $pf, $sw);
        // Le suivi récent signale la première action humaine ; avant, on ne savait pas (NULL)
        $human = (int)($init['ih'] ?? 0) === 1 ? 0 : null;

        // Provenance : lien court (?c=), paramètres utm_, ou domaine référent
        $code = self::str($init['c'] ?? null, 16, '/^[a-z0-9]{2,16}$/');
        // Revenu sans le lien : le navigateur a gardé le code (90 jours au plus)
        $back = $code === null ? self::str($init['rc'] ?? null, 16, '/^[a-z0-9]{2,16}$/') : null;
        $campaignId = null;
        if ($code !== null || $back !== null) {
            $q = $db->prepare('SELECT id FROM campaigns WHERE code = ?');
            $q->execute([$code ?? $back]);
            $campaignId = $q->fetchColumn() ?: null;
        }
        $ref = self::str($init['r'] ?? null, 100, '/^[a-z0-9.\-]+$/');
        $utmC = self::text($init['uc'] ?? null, 40);
        $kind = $campaignId || $utmC ? 'campaign' : Ua::refKind($ref, self::host());

        $loadState = self::str($init['ls'] ?? null, 10, '/^(visible|hidden|prerender)$/');
        $db->prepare('INSERT INTO visits (id, day, started_at, last_at, visitor, referrer, ref_kind, campaign_id, utm_source, utm_medium, utm_campaign,
                country, lang, site_lang, device, browser, browser_v, os, screen_w, viewport_w, dark, reduced_motion, connection, entry, is_bot, bot_reason,
                load_state, nav_type, build, visit_n, days_since, same_session, camp_return, net_asn, net_org, net_kind, screen_h, human, page, engine, platform)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')->execute([
            $vid, $day, $started, $now, visitor_hash($db, $day), $ref, $kind, $campaignId,
            self::text($init['us'] ?? null, 40), self::text($init['um'] ?? null, 40), $utmC,
            Geo::country($db, client_ip()),
            self::str($init['l'] ?? null, 8, '/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,4})?$/'),
            self::str($init['sl'] ?? null, 2, '/^(fr|en)$/'),
            $ua['device'], $ua['browser'], $ua['browser_v'], $ua['os'],
            $sw, $vw,
            self::int($init['dk'] ?? null, 0, 1), self::int($init['rm'] ?? null, 0, 1),
            self::str($init['cn'] ?? null, 8, '/^[a-z0-9-]+$/'),
            self::str($init['h'] ?? null, 40, '/^#[\w-]+$/'),
            $bot ? 1 : 0, $bot,
            $loadState,
            self::str($init['nt'] ?? null, 12, '/^[a-z_]{4,12}$/'),
            self::str($init['b'] ?? null, 12, '/^[0-9a-f]{7,12}$/'),
            self::int($init['vn'] ?? null, 1, 60000),
            self::int($init['ds'] ?? null, 0, 400),
            self::int($init['ss'] ?? null, 0, 1) ?? 0,
            $back !== null && $campaignId ? 1 : 0,
            $net['asn'] ?? null, $net['org'] ?? null, $net['kind'] ?? null, $sh, $human,
            self::page($init['pg'] ?? null), $en, $pf,
        ]);
        // Le tri des robots ne doit jamais faire perdre la visite qu'on vient d'enregistrer
        try { self::sweep($db); } catch (Throwable $e) { error_log('[folio sweep] ' . $e->getMessage()); }
        return [$ua['device'], $loadState];
    }

    /** Page du site : seulement les adresses qui existent (accueil FR / EN, page d'une fiche) */
    public static function page(mixed $v): ?string
    {
        return self::str($v, 40, '~^/(projets/[a-z0-9]{2,16}/|articles/(?:[a-z0-9-]{2,26}/)?|en/(?:projects/[a-z0-9]{2,16}/|articles/(?:[a-z0-9-]{2,26}/)?)?)?$~');
    }

    /** Raisons « robot » qu'une vraie action humaine annule (VPN, outil de développement, extension qui change l'agent) */
    public const REVERSIBLE = ['datacenter', 'moteur-incoherent', 'systeme-incoherent', 'ecran-impossible'];

    /**
     * Navigateur dont l'agent annoncé contredit ce qu'il est vraiment (vérifié le 17/12/2026 avec Chromium, Firefox et WebKit) :
     * en = moteur mesuré par le navigateur (b = Chromium, g = Firefox, w = WebKit/Safari), pf = navigator.platform résumé.
     * Sur iPhone et iPad, tous les navigateurs (Chrome, Firefox, Edge compris) sont WebKit : aucun n'a l'API de Chromium.
     */
    public static function liar(array $ua, ?string $en, ?string $pf, ?int $sw): ?string
    {
        $ios = in_array($ua['os'], ['iOS', 'iPadOS'], true);
        if ($ios && in_array($en, ['b', 'g'], true)) return 'moteur-incoherent';
        if ($ios && in_array($pf, ['win', 'lin', 'larm'], true)) return 'systeme-incoherent';
        if (!$ios && $ua['browser'] === 'Firefox' && in_array($en, ['b', 'w'], true)) return 'moteur-incoherent';
        if ($ua['os'] === 'macOS' && $ua['browser'] === 'Safari' && in_array($en, ['b', 'g'], true)) return 'moteur-incoherent';
        // Téléphone plus large qu'un grand écran d'ordinateur, ordinateur plus étroit qu'un téléphone
        if ($sw && $ua['device'] === 'mobile' && $sw > 1100) return 'ecran-impossible';
        if ($sw && $ua['device'] === 'desktop' && $sw < 600) return 'ecran-impossible';
        return null;
    }

    /** Écran impossible pour un vrai ordinateur : signature d'un navigateur sans écran */
    public static function screenBot(?int $sw, ?int $sh, ?int $vw): ?string
    {
        if ($sw === 800 && $sh === 600) return 'ecran-headless';           // taille par défaut de Chrome sans écran
        if ($sw && $vw && $vw > $sw * 1.1 + 20) return 'ecran-incoherent';  // fenêtre plus large que l'écran (le zoom change les deux)
        return null;
    }

    /**
     * Visites terminées (rien reçu depuis 30 min) et sans aucune action humaine : classées robot d'après leur comportement.
     * Seules les visites du suivi récent sont concernées (human = 0 ; NULL = on ne sait pas).
     * Une visite corrigée à la main (« c'est un humain ») n'est plus jamais reclassée.
     */
    public static function sweep(PDO $db, int $days = 2): int
    {
        $since = date('Y-m-d', strtotime("-$days days"));
        $done = date('Y-m-d H:i:s', time() - 1800);
        $rules = [
            // préchargée (aperçu Instagram, onglet en arrière-plan) et jamais regardée
            'jamais-affichee' => "load_state IN ('hidden','prerender') AND duration_ms = 0",
            // un seul envoi (celui de la 2e seconde) puis plus rien, pas même la fermeture : processus tué par un robot
            'coupee' => "device = 'desktop' AND payloads_n = 1",
            // descend dans la page sans molette, toucher, clavier ni souris (hors lien vers une ancre, rechargement, retour)
            'defilement-auto' => "max_scroll >= 50 AND entry IS NULL AND COALESCE(nav_type, 'navigate') = 'navigate'",
        ];
        $n = self::sweepRepeats($db, $done);
        foreach ($rules as $reason => $cond) {
            $q = $db->prepare("UPDATE visits SET is_bot = 1, bot_reason = ? WHERE day >= ? AND last_at < ? AND is_bot = 0 AND human = 0
                AND bot_reason IS NULL AND $cond");
            $q->execute([$reason, $since, $done]);
            $n += $q->rowCount();
        }
        return $n;
    }

    /**
     * Même appareil exact (modèle d'écran, navigateur et version) revenu au moins 3 fois en 7 jours, depuis au moins
     * 2 hébergeurs ou réseaux d'entreprise différents, en ouvrant le site sans lien d'origine et en repartant
     * en moins de 10 s sans geste humain (un clic en est un : human_kind) : un programme qui change de serveur, pas une personne.
     * Le compte de collecte n'a pas le droit de lire les événements : tout se décide sur la table des visites.
     * Les réseaux d'opérateurs (box, forfait) ne comptent jamais : des amis avec le même téléphone ne sont pas concernés.
     * Une preuve humaine récente (clic, toucher, clavier, molette, vrai trajet de souris : human_kind) protège la visite.
     */
    public static function sweepRepeats(PDO $db, string $done): int
    {
        $since = date('Y-m-d', strtotime('-7 days'));
        $cond = "day >= ? AND last_at < ? AND net_kind IN ('hosting', 'org') AND duration_ms < 10000 AND max_scroll < 25
            AND ref_kind = 'direct' AND COALESCE(visit_n, 1) = 1 AND form_started = 0 AND human_kind IS NULL
            AND COALESCE(bot_reason, '') NOT IN ('humain-manuel', 'manuel')";
        $q = $db->prepare("SELECT device, browser, browser_v, os, screen_w, screen_h FROM visits WHERE $cond AND browser IS NOT NULL AND screen_w IS NOT NULL
            GROUP BY device, browser, browser_v, os, screen_w, screen_h HAVING COUNT(*) >= 3 AND COUNT(DISTINCT net_asn) >= 2");
        $q->execute([$since, $done]);
        $n = 0;
        foreach ($q->fetchAll() as $s) {
            $u = $db->prepare("UPDATE visits SET is_bot = 1, bot_reason = 'empreinte-repetee' WHERE $cond AND device = ? AND browser = ?
                AND browser_v <=> ? AND os <=> ? AND screen_w = ? AND screen_h <=> ? AND (is_bot = 0 OR bot_reason IN ('datacenter'))");
            $u->execute([$since, $done, $s['device'], $s['browser'], $s['browser_v'], $s['os'], $s['screen_w'], $s['screen_h']]);
            $n += $u->rowCount();
        }
        return $n;
    }

    /* ---------- validation ---------- */
    private static function int(mixed $v, int $min, int $max): ?int
    {
        if (is_float($v) && is_finite($v)) $v = (int)round($v);
        if (!is_int($v)) return null;
        return max($min, min($max, $v));
    }
    private static function str(mixed $v, int $max, string $re): ?string
    {
        if (!is_string($v) || $v === '' || mb_strlen($v) > $max) return null;
        return preg_match($re, $v) ? $v : null;
    }
    /** Texte libre court (messages d'erreur JS…) : caractères de contrôle retirés */
    private static function text(mixed $v, int $max): ?string
    {
        if (!is_string($v) || $v === '') return null;
        $v = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $v) ?? '';
        return mb_substr(trim($v), 0, $max) ?: null;
    }
}
