<?php
/* ==========================================================================
   Socle commun : configuration, base de données, réponses, outils.
   Aucun framework, aucune dépendance. PHP 8.2+.
   ========================================================================== */
declare(strict_types=1);

const APP_DIR = __DIR__ . '/..';
date_default_timezone_set('Europe/Paris');

/* Configuration : server/.env (jamais versionné) */
function env(string $key, ?string $default = null): ?string
{
    static $vars = null;
    if ($vars === null) {
        $vars = [];
        $file = getenv('FOLIO_ENV') ?: APP_DIR . '/.env';
        if (is_readable($file)) {
            foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
                if ($line[0] === '#' || !str_contains($line, '=')) continue;
                [$k, $v] = explode('=', $line, 2);
                $vars[trim($k)] = trim(trim($v), "\"'");
            }
        }
    }
    return $vars[$key] ?? $default;
}

function is_local(): bool { return env('APP_ENV') === 'local'; }

/* Deux comptes de base : « collect » (écriture minimale, utilisé par /collect et /go)
   et « admin » (tableau de bord, tâches de nuit). */
function db(string $role = 'admin'): PDO
{
    static $pool = [];
    if (isset($pool[$role])) return $pool[$role];
    $prefix = $role === 'collect' ? 'DB_COLLECT_' : 'DB_ADMIN_';
    $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        env('DB_HOST', 'localhost'), env('DB_PORT', '3306'), env('DB_NAME', 'folio'));
    $pdo = new PDO($dsn, env($prefix . 'USER'), env($prefix . 'PASS'), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4",
    ]);
    return $pool[$role] = $pdo;
}

function now(): string { return date('Y-m-d H:i:s'); }
function today(): string { return date('Y-m-d'); }

function client_ip(): string { return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'; }
function user_agent(): string { return substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 400); }

function json_out(mixed $data, int $code = 200): never
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    exit;
}

function no_content(): never { http_response_code(204); exit; }

/* Sel du jour : tiré au premier besoin, supprimé par la tâche de nuit.
   Sans lui, impossible de relier deux visites de jours différents. */
function daily_salt(PDO $db, string $day): string
{
    $q = $db->prepare('SELECT salt FROM salts WHERE day = ?');
    $q->execute([$day]);
    $salt = $q->fetchColumn();
    if ($salt !== false) return $salt;
    $db->prepare('INSERT IGNORE INTO salts (day, salt) VALUES (?, ?)')->execute([$day, random_bytes(32)]);
    $q->execute([$day]);
    return (string)$q->fetchColumn();
}

/* Empreinte du jour : hash(sel du jour + IP + navigateur + site), 16 caractères */
function visitor_hash(PDO $db, string $day): string
{
    $salt = daily_salt($db, $day);
    return substr(hash('sha256', $salt . '|' . client_ip() . '|' . user_agent() . '|' . env('APP_HOST', 'folio')), 0, 16);
}

/* Empreinte de l'IP pour les limites (jamais l'IP elle-même) */
function ip_key(): string
{
    return substr(hash('sha256', env('APP_SECRET', 'local') . '|' . client_ip()), 0, 16);
}

/* Limite de débit : $max appels par fenêtre de $window secondes */
function rate_limited(PDO $db, string $key, int $max, int $window): bool
{
    $win = intdiv(time(), $window);
    $db->prepare('INSERT INTO rate_limits (k, win, n) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE n = n + 1')
        ->execute([$key, $win]);
    $q = $db->prepare('SELECT n FROM rate_limits WHERE k = ? AND win = ?');
    $q->execute([$key, $win]);
    return (int)$q->fetchColumn() > $max;
}

require_once __DIR__ . '/Ua.php';
require_once __DIR__ . '/Geo.php';
require_once __DIR__ . '/Net.php';
