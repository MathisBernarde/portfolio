<?php
/* ==========================================================================
   Crée ou réinitialise le compte du tableau de bord.
   Le mot de passe est saisi sans écho (jamais en argument, jamais affiché).
     sudo -u www-data php /var/www/folio/app/bin/create-admin.php mathis
   Option --reset-totp : coupe la double authentification (téléphone perdu).
   Pour les tests automatisés seulement : variable FOLIO_ADMIN_PASS.
   ========================================================================== */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/Totp.php';
require __DIR__ . '/../src/Auth.php';

$login = $argv[1] ?? '';
if (!preg_match('/^[a-z0-9._-]{3,40}$/i', $login)) exit("Usage : php create-admin.php <identifiant> [--reset-totp]\n");

function ask(string $label): string
{
    echo $label;
    if (DIRECTORY_SEPARATOR === '/') system('stty -echo');
    $v = rtrim((string)fgets(STDIN), "\r\n");
    if (DIRECTORY_SEPARATOR === '/') system('stty echo');
    echo "\n";
    return $v;
}

$pass = getenv('FOLIO_ADMIN_PASS') ?: '';
if ($pass === '') {
    $pass = ask('Mot de passe (' . Auth::MIN_PASSWORD . ' caractères minimum) : ');
    if ($pass !== ask('Confirmation : ')) exit("Les deux saisies diffèrent.\n");
}
if (mb_strlen($pass) < Auth::MIN_PASSWORD) exit('Trop court : ' . Auth::MIN_PASSWORD . " caractères minimum.\n");

$db = db();
$hash = password_hash($pass, Auth::algo());
$exists = $db->prepare('SELECT id FROM admins WHERE login = ?');
$exists->execute([$login]);
if ($id = $exists->fetchColumn()) {
    $db->prepare('UPDATE admins SET pass_hash = ? WHERE id = ?')->execute([$hash, $id]);
    if (in_array('--reset-totp', $argv, true)) $db->prepare('UPDATE admins SET totp_secret = NULL, totp_enabled = 0, totp_last_step = NULL WHERE id = ?')->execute([$id]);
    Auth::log('admin_reset', $login);
    echo "Compte « $login » mis à jour.\n";
} else {
    $db->prepare('INSERT INTO admins (login, pass_hash, created_at) VALUES (?, ?, ?)')->execute([$login, $hash, now()]);
    Auth::log('admin_new', $login);
    echo "Compte « $login » créé. Active la double authentification dans Réglages.\n";
}
