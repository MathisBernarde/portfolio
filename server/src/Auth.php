<?php
/* ==========================================================================
   Connexion au tableau de bord
   • mot de passe argon2id, verrouillage : 5 échecs / 15 min par adresse,
     30 échecs / 15 min au total (attaque distribuée)
   • double authentification TOTP facultative, anti-rejeu
   • session : cookie __Host- (HTTPS), HttpOnly, SameSite=Strict, nouvel identifiant
     à la connexion, 30 min d'inactivité, 12 h maximum, liée au navigateur
   • appareil de confiance (choix du 16/12/2026) : après une connexion complète, l'appareil
     reprend tout seul une session expirée pendant 7 jours (mot de passe une fois par semaine),
     et le code 2FA n'est redemandé sur cet appareil qu'au bout de 60 jours. Se déconnecter,
     changer de mot de passe ou déconnecter l'appareil à distance met fin à cette confiance.
   • jeton CSRF exigé pour toute écriture
   • appareils : chaque navigateur connecté reçoit un cookie d'appareil (400 jours,
     seule son empreinte SHA-256 est stockée) ; on peut le nommer ou le déconnecter
     à distance depuis Réglages, ses sessions sont alors refusées à la requête suivante
   ========================================================================== */
declare(strict_types=1);

final class Auth
{
    public const IDLE = 1800;
    public const ABSOLUTE = 43200;
    public const MAX_FAILS_IP = 5;
    public const MAX_FAILS_ALL = 30;
    public const WINDOW = 900;
    public const MIN_PASSWORD = 12;
    public const DEVICE_DAYS = 400;                  // durée maximale d'un cookie dans Chrome
    public const STAY_DAYS = 7;                      // reprise automatique de la session sur un appareil connu
    public const TOTP_DAYS = 60;                     // code 2FA redemandé au bout de ce délai sur un appareil connu

    private static ?array $current = null;           // administrateur de cette requête (une seule lecture)

    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) return;
        $secure = !is_local();
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.sid_length', '48');
        ini_set('session.sid_bits_per_character', '6');
        ini_set('session.gc_maxlifetime', (string)self::ABSOLUTE);
        session_name($secure ? '__Host-folio' : 'folio_sid');
        session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
        session_start();
    }

    /** Administrateur connecté, ou null (et la session est nettoyée si elle a expiré) */
    public static function user(): ?array
    {
        self::start();
        $s = &$_SESSION;
        if (empty($s['admin_id']) && !self::resume()) return null;
        $t = time();
        if ($t - ($s['seen'] ?? 0) > self::IDLE || $t - ($s['born'] ?? 0) > self::ABSOLUTE || ($s['ua'] ?? '') !== self::uaHash()) {
            $_SESSION = [];
            if (!self::resume()) { self::logout(); return null; }
        }
        if (self::$current && (int)self::$current['id'] === (int)$s['admin_id']) return self::$current;
        // Appareil déconnecté à distance (ou oublié) : la session tombe
        if (empty($s['device'])) {
            $s['device'] = self::device((int)$s['admin_id'])[0]; // session ouverte avant le suivi des appareils
        } else {
            $u = db()->prepare('UPDATE admin_devices SET last_at = ?, requests = requests + 1 WHERE id = ? AND admin_id = ? AND revoked_at IS NULL');
            $u->execute([now(), $s['device'], $s['admin_id']]);
            if (!$u->rowCount() && !self::deviceAlive((int)$s['device'], (int)$s['admin_id'])) { self::logout(); return null; }
        }
        $s['seen'] = $t;
        $q = db()->prepare('SELECT id, login, totp_enabled, last_login_at, last_seen_at FROM admins WHERE id = ?');
        $q->execute([$s['admin_id']]);
        return self::$current = ($q->fetch() ?: null);
    }

    /* ------------------------------------------------------------ Appareils */
    public static function deviceCookie(): string { return is_local() ? 'folio_dev' : '__Host-folio-dev'; }

    /** Appareil de ce navigateur d'après son cookie (non déconnecté), ou null */
    private static function knownDevice(): ?array
    {
        $tok = $_COOKIE[self::deviceCookie()] ?? '';
        if (!is_string($tok) || !preg_match('/^[A-Za-z0-9_-]{43}$/', $tok)) return null;
        $q = db()->prepare('SELECT id, admin_id, stay_until, totp_until FROM admin_devices WHERE token_hash = ? AND revoked_at IS NULL');
        $q->execute([hash('sha256', $tok)]);
        return $q->fetch() ?: null;
    }

    /** Session expirée ou fermée, appareil connecté il y a moins de STAY_DAYS jours : nouvelle session sans mot de passe */
    private static function resume(): bool
    {
        $d = self::knownDevice();
        if (!$d || !$d['stay_until'] || strtotime($d['stay_until']) < time()) return false;
        $id = (int)$d['admin_id'];
        session_regenerate_id(true);
        $t = time();
        $q = db()->prepare('SELECT last_login_at FROM admins WHERE id = ?');
        $q->execute([$id]);
        $_SESSION = ['admin_id' => $id, 'born' => $t, 'seen' => $t, 'ua' => self::uaHash(), 'csrf' => bin2hex(random_bytes(32)),
            'device' => (int)$d['id'], 'prev_login' => $q->fetchColumn() ?: null];
        db()->prepare('UPDATE admins SET last_login_at = ? WHERE id = ?')->execute([now(), $id]);
        self::log('resume', self::label());
        return true;
    }

    /** Fin de la confiance de cet appareil (déconnexion volontaire) : mot de passe redemandé, code 2FA gardé */
    public static function forgetHere(): void
    {
        if ($dev = (int)($_SESSION['device'] ?? 0)) db()->prepare('UPDATE admin_devices SET stay_until = NULL WHERE id = ?')->execute([$dev]);
    }

    /** Mot de passe ou 2FA changés : les autres appareils doivent se reconnecter en entier */
    public static function distrustOthers(int $adminId): void
    {
        db()->prepare('UPDATE admin_devices SET stay_until = NULL, totp_until = NULL WHERE admin_id = ? AND id <> ?')
            ->execute([$adminId, (int)($_SESSION['device'] ?? 0)]);
    }

    private static function deviceAlive(int $id, int $admin): bool
    {
        $q = db()->prepare('SELECT 1 FROM admin_devices WHERE id = ? AND admin_id = ? AND revoked_at IS NULL');
        $q->execute([$id, $admin]);
        return (bool)$q->fetchColumn();
    }

    /** Appareil de ce navigateur : reconnu par son cookie, sinon créé. Renvoie [id, nouveau, dernière activité avant celle-ci] */
    public static function device(int $adminId): array
    {
        $db = db();
        $ua = Ua::parse(user_agent());
        $info = [$ua['device'], $ua['browser'], $ua['browser_v'], $ua['os'], Geo::country($db, client_ip()), now()];
        $tok = $_COOKIE[self::deviceCookie()] ?? '';
        if (is_string($tok) && preg_match('/^[A-Za-z0-9_-]{43}$/', $tok)) {
            $q = $db->prepare('SELECT id, last_at FROM admin_devices WHERE token_hash = ? AND admin_id = ? AND revoked_at IS NULL');
            $q->execute([hash('sha256', $tok), $adminId]);
            if ($row = $q->fetch()) {
                $db->prepare('UPDATE admin_devices SET device = ?, browser = ?, browser_v = ?, os = ?, country = COALESCE(?, country), last_at = ? WHERE id = ?')
                    ->execute([...$info, $row['id']]);
                return [(int)$row['id'], false, $row['last_at']];
            }
        }
        $tok = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
        $db->prepare('INSERT INTO admin_devices (admin_id, token_hash, device, browser, browser_v, os, country, first_at, last_at) VALUES (?,?,?,?,?,?,?,?,?)')
            ->execute([$adminId, hash('sha256', $tok), ...$info, $info[5]]);
        $id = (int)$db->lastInsertId();
        if (!headers_sent()) {
            setcookie(self::deviceCookie(), $tok, ['expires' => time() + self::DEVICE_DAYS * 86400, 'path' => '/', 'secure' => !is_local(), 'httponly' => true, 'samesite' => 'Strict']);
        }
        self::log('device_new', self::label());
        return [$id, true, null];
    }

    /** « Chrome 131 · Windows · FR » : de quoi reconnaître un appareil dans le journal, sans IP */
    public static function label(): string
    {
        $ua = Ua::parse(user_agent());
        $c = Geo::country(db(), client_ip());
        return trim(implode(' · ', array_filter([trim(($ua['browser'] ?? 'Navigateur inconnu') . ' ' . ($ua['browser_v'] ?? '')), $ua['os'], $c])));
    }

    public static function csrf(): string
    {
        self::start();
        return $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }

    public static function checkCsrf(): bool
    {
        self::start();
        $h = $_SERVER['HTTP_X_CSRF'] ?? '';
        return isset($_SESSION['csrf']) && is_string($h) && hash_equals($_SESSION['csrf'], $h);
    }

    /** Minutes restantes avant de pouvoir réessayer (0 = autorisé) */
    public static function lockedFor(): int
    {
        $db = db();
        $since = date('Y-m-d H:i:s', time() - self::WINDOW);
        $q = $db->prepare('SELECT COUNT(*), MIN(at) FROM login_attempts WHERE k = ? AND ok = 0 AND at > ?');
        $q->execute([ip_key(), $since]);
        [$n, $first] = $q->fetch(PDO::FETCH_NUM);
        $all = (int)$db->query("SELECT COUNT(*) FROM login_attempts WHERE ok = 0 AND at > '$since'")->fetchColumn();
        if ((int)$n < self::MAX_FAILS_IP && $all < self::MAX_FAILS_ALL) return 0;
        $until = $first ? strtotime($first) + self::WINDOW : time() + self::WINDOW;
        return max(1, (int)ceil(($until - time()) / 60));
    }

    private static function attempt(bool $ok): void
    {
        db()->prepare('INSERT INTO login_attempts (k, at, ok) VALUES (?, ?, ?)')->execute([ip_key(), now(), $ok ? 1 : 0]);
    }

    /** Étape 1 : identifiant + mot de passe. Renvoie 'ok', 'totp' (code demandé), 'bad' ou 'locked:N' */
    public static function login(string $login, string $password): string
    {
        self::start();
        if ($m = self::lockedFor()) return 'locked:' . $m;
        $q = db()->prepare('SELECT * FROM admins WHERE login = ?');
        $q->execute([$login]);
        $a = $q->fetch();
        // Même coût de calcul si le compte n'existe pas (pas d'indice sur les identifiants)
        $hash = $a['pass_hash'] ?? password_hash(bin2hex(random_bytes(8)), self::algo());
        $ok = password_verify($password, $hash) && $a;
        // Jamais le texte saisi dans le journal : un mot de passe tapé dans le mauvais champ y finirait en clair
        if (!$ok) { self::attempt(false); self::log('login_fail', self::label() . ($a ? '' : ' · identifiant inconnu')); return 'bad'; }
        if (password_needs_rehash($a['pass_hash'], self::algo())) {
            db()->prepare('UPDATE admins SET pass_hash = ? WHERE id = ?')->execute([password_hash($password, self::algo()), $a['id']]);
        }
        if ($a['totp_enabled']) {
            // Appareil de ce compte dont le code a été validé il y a moins de TOTP_DAYS jours : pas de nouveau code
            $d = self::knownDevice();
            if ($d && (int)$d['admin_id'] === (int)$a['id'] && $d['totp_until'] && strtotime($d['totp_until']) > time()) {
                self::finish((int)$a['id'], false, ' · code 2FA non redemandé (validé sur cet appareil, jusqu\'au ' . date('d/m', strtotime($d['totp_until'])) . ')');
                return 'ok';
            }
            session_regenerate_id(true);
            $_SESSION = ['pending' => (int)$a['id'], 'pending_at' => time()];
            return 'totp';
        }
        self::finish((int)$a['id']);
        return 'ok';
    }

    /** Étape 2 (si activée) : le code à 6 chiffres */
    public static function secondFactor(string $code): string
    {
        self::start();
        if ($m = self::lockedFor()) return 'locked:' . $m;
        $id = $_SESSION['pending'] ?? null;
        if (!$id || time() - ($_SESSION['pending_at'] ?? 0) > 300) { $_SESSION = []; return 'expired'; }
        $q = db()->prepare('SELECT totp_secret, totp_last_step FROM admins WHERE id = ?');
        $q->execute([$id]);
        $a = $q->fetch();
        $step = $a ? Totp::verify((string)$a['totp_secret'], trim($code), $a['totp_last_step'] !== null ? (int)$a['totp_last_step'] : null) : null;
        if ($step === null) { self::attempt(false); self::log('totp_fail', self::label()); return 'bad'; }
        db()->prepare('UPDATE admins SET totp_last_step = ? WHERE id = ?')->execute([$step, $id]);
        self::finish((int)$id, true);
        return 'ok';
    }

    private static function finish(int $id, bool $totp = false, string $note = ''): void
    {
        session_regenerate_id(true);
        $t = time();
        $_SESSION = ['admin_id' => $id, 'born' => $t, 'seen' => $t, 'ua' => self::uaHash(), 'csrf' => bin2hex(random_bytes(32))];
        // « Nouveau depuis ta dernière visite » : on garde la date de la session précédente
        $q = db()->prepare('SELECT last_login_at FROM admins WHERE id = ?');
        $q->execute([$id]);
        $_SESSION['prev_login'] = $q->fetchColumn() ?: null;
        db()->prepare('UPDATE admins SET last_login_at = ? WHERE id = ?')->execute([now(), $id]);
        [$dev] = self::device($id);
        $_SESSION['device'] = $dev;
        db()->prepare('UPDATE admin_devices SET logins = logins + 1, stay_until = ?' . ($totp ? ', totp_until = ?' : '') . ' WHERE id = ?')
            ->execute([date('Y-m-d H:i:s', $t + self::STAY_DAYS * 86400), ...($totp ? [date('Y-m-d H:i:s', $t + self::TOTP_DAYS * 86400)] : []), $dev]);
        self::attempt(true);
        self::log('login', self::label() . $note);
    }

    public static function logout(): void
    {
        self::start();
        self::$current = null;
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Strict']);
        }
        session_destroy();
    }

    public static function algo(): string|int { return defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_DEFAULT; }

    public static function log(string $action, ?string $detail = null): void
    {
        db()->prepare('INSERT INTO admin_log (at, action, detail) VALUES (?, ?, ?)')->execute([now(), $action, $detail ? mb_substr($detail, 0, 255) : null]);
    }

    private static function uaHash(): string { return substr(hash('sha256', user_agent()), 0, 16); }
}
