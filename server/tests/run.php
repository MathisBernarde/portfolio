<?php
/* Tests unitaires : php server/tests/run.php  (aucune dépendance) */
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';
require __DIR__ . '/../src/Totp.php';
require __DIR__ . '/../src/Collect.php';

$pass = $fail = 0;
function check(string $name, bool $ok, string $info = ''): void
{
    global $pass, $fail;
    if ($ok) { $pass++; } else { $fail++; echo "ÉCHEC : $name $info\n"; }
}

/* TOTP : vecteurs de la RFC 6238 (SHA-1, clé ASCII « 12345678901234567890 », 8 chiffres) */
$key = '12345678901234567890';
foreach ([59 => '94287082', 1111111109 => '07081804', 1111111111 => '14050471', 1234567890 => '89005924', 2000000000 => '69279037', 20000000000 => '65353130'] as $t => $code) {
    check("RFC 6238 t=$t", Totp::hotp($key, intdiv($t, 30), 8) === $code, Totp::hotp($key, intdiv($t, 30), 8));
}
/* HOTP : vecteurs de la RFC 4226 */
foreach (['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'] as $i => $code) check("RFC 4226 #$i", Totp::hotp($key, $i) === $code);
/* Base32 aller-retour + vecteur connu */
check('base32 "foobar"', Totp::b32encode('foobar') === 'MZXW6YTBOI');
for ($i = 0; $i < 50; $i++) { $b = random_bytes(random_int(1, 40)); check('base32 aller-retour', Totp::b32decode(Totp::b32encode($b)) === $b); }
/* Vérification : tolérance ±30 s, refus à ±90 s, anti-rejeu */
$s = Totp::newSecret(); $t = 1765000000;
check('code courant accepté', Totp::verify($s, Totp::at($s, $t), null, $t) !== null);
check('code -30 s accepté', Totp::verify($s, Totp::at($s, $t - 30), null, $t) !== null);
check('code -90 s refusé', Totp::verify($s, Totp::at($s, $t - 90), null, $t) === null);
$step = Totp::verify($s, Totp::at($s, $t), null, $t);
check('rejeu refusé', Totp::verify($s, Totp::at($s, $t), $step, $t) === null);
check('code non numérique refusé', Totp::verify($s, 'abcdef', null, $t) === null);
check('URI otpauth', str_starts_with(Totp::uri($s, 'mathis', 'Portfolio stats'), 'otpauth://totp/Portfolio%20stats%3Amathis?secret=' . $s));

/* Agent utilisateur */
$ua = [
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Chrome', 'Windows', 'desktop', null],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'Safari', 'iOS', 'mobile', null],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'Chrome', 'Android', 'mobile', null],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'Edge', 'Windows', 'desktop', null],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0', 'Firefox', 'macOS', 'desktop', null],
    ['Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', 'Chrome', 'Android', 'tablet', null],
    ['LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)', null, null, 'desktop', 'linkedinbot'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36', 'Chrome', 'Windows', 'desktop', 'headless'],
    ['curl/8.5.0', null, null, 'desktop', 'curl'],
    ['Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)', null, null, 'desktop', 'bot/'],
    // Navigateurs intégrés : avant, Instagram n'avait pas de nom (« ? » dans Provenance)
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 357.0.0.25.101 (iPhone15,3; iOS 18_1; fr_FR; fr; scale=3.00; 1290x2796; 653412843)', 'Instagram', 'iOS', 'mobile', null],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0.55.106;FBBV/663911212;FBDV/iPhone15,3;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/fr_FR;FBOP/5]', 'Facebook', 'iOS', 'mobile', null],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [LinkedInApp]/9.30.1734', 'LinkedIn', 'iOS', 'mobile', null],
];
foreach ($ua as [$s, $b, $os, $dev, $bot]) {
    $r = Ua::parse($s);
    check("UA $b/$os", $r['browser'] === $b && $r['os'] === $os && $r['device'] === $dev && ($bot === null ? $r['bot'] === null : $r['bot'] !== null), json_encode($r));
}
$ipadOld = Ua::parse('Mozilla/5.0 (iPad; CPU OS 12_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/12.1 Mobile/15E148 Safari/604.1');
check('iPad (agent avec « Mobile »)', $ipadOld['device'] === 'tablet' && $ipadOld['os'] === 'iPadOS', json_encode($ipadOld));
$ipad = Ua::parse('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5, 1024);
check('iPad déguisé en Mac', $ipad['device'] === 'tablet' && $ipad['os'] === 'iPadOS', json_encode($ipad));
check('provenance recherche', Ua::refKind('www.google.com', 'x') === 'search');
check('provenance réseau', Ua::refKind('www.linkedin.com', 'x') === 'social');
check('provenance interne', Ua::refKind('x', 'x') === 'internal');
check('provenance directe', Ua::refKind(null, 'x') === 'direct');

/* Validation des événements */
$ok = Collect::event([1200, 'click', 'button[data-open="hpb"]', '#projets', 50, 49, null, null]);
check('événement valide', $ok['type'] === 'click' && $ok['x'] === 50 && $ok['section'] === '#projets');
foreach ([[1, 'drop table'], ['x', 'click'], [-5, 'click'], [1], 'str', [1, 'click', 1, 2, 3, 4, 5, 6, 7]] as $i => $bad) {
    $thrown = false;
    try { Collect::event($bad); } catch (Reject $e) { $thrown = true; }
    check("événement invalide #$i refusé", $thrown);
}
$clamped = Collect::event([5, 'click', null, null, 500, -3, 99999999999, str_repeat('é', 300)]);
check('bornes appliquées', $clamped['x'] === 100 && $clamped['y'] === 0 && $clamped['value'] === 1000000000 && mb_strlen($clamped['meta']) === 160);
$weird = Collect::event([5, 'click', "<script>alert(1)</script>", '#x;drop', null, null, null, "a\x00b\x1Fc"]);
check('cible dangereuse rejetée (null)', $weird['target'] === null && $weird['section'] === null && $weird['meta'] === 'a b c', json_encode($weird));
check('float accepté et arrondi', Collect::event([12.6, 'scroll', null, null, null, null, 49.7])['value'] === 50);

/* Réseaux : nature d'après le numéro puis le nom */
foreach ([
    [16509, 'Amazon.com, Inc.', 'hosting'], [15169, 'Google LLC', 'hosting'], [8075, 'Microsoft Corporation', 'hosting'], [16276, 'OVH SAS', 'hosting'],
    [24940, 'Hetzner Online GmbH', 'hosting'], [99999901, 'Random Hosting Ltd', 'hosting'], [99999902, 'Acme Cloud Servers', 'hosting'],
    [13335, 'Cloudflare, Inc.', 'relay'], [36183, 'Akamai Technologies, Inc.', 'relay'], [62044, 'Zscaler Switzerland GmbH', 'relay'],
    [3215, 'Orange S.A.', 'isp'], [12322, 'Free SAS', 'isp'], [15557, 'Societe Francaise Du Radiotelephone - SFR SA', 'isp'], [5410, 'Bouygues Telecom SA', 'isp'],
    [26599, 'TELEFÔNICA BRASIL S.A', 'isp'], [24921, 'Latvijas Mobilais Telefons SIA', 'isp'], [207990, 'HostRoyale Technologies Pvt Ltd', 'hosting'], [64286, 'LogicWeb Inc.', 'hosting'], [16591, 'Google Fiber Inc.', 'isp'], [99999903, 'Vodafone Libertel B.V.', 'isp'],
    [2200, 'Renater', 'edu'], [99999904, 'Ecole de technologie superieure', 'edu'], [99999905, 'Universite de Paris', 'edu'],
    [3295, 'Societe Generale S.A.', 'org'], [25289, 'BNP PARIBAS S.A.', 'org'], [714, 'Apple Inc.', 'org'], [35315, 'DASSAULT SYSTEMES SE', 'org'],
] as [$asn, $name, $kind]) check("réseau $name", Net::classify($asn, $name) === $kind, Net::classify($asn, $name));
check('nom nettoyé (Inc.)', Net::tidy('Amazon.com, Inc.') === 'Amazon.com', Net::tidy('Amazon.com, Inc.'));
check('nom nettoyé (S.A.)', Net::tidy('Societe Generale S.A.') === 'Societe Generale', Net::tidy('Societe Generale S.A.'));
check('nom nettoyé (GmbH)', Net::tidy('Hetzner Online GmbH') === 'Hetzner Online');
check('nom sans forme juridique inchangé', Net::tidy('Renater') === 'Renater');

/* Écran impossible = navigateur sans écran */
check('écran 800 × 600', Collect::screenBot(800, 600, 800) === 'ecran-headless');
check('fenêtre plus large que l\'écran', Collect::screenBot(800, 900, 1920) === 'ecran-incoherent');
check('écran normal', Collect::screenBot(1920, 1080, 1903) === null);
check('fenêtre étroite', Collect::screenBot(2560, 1440, 1280) === null);
check('écran inconnu', Collect::screenBot(null, null, 1280) === null);
// Navigateur qui ment (agents réels relevés ; moteurs vérifiés avec Chromium, Firefox et WebKit le 17/12/2026)
$iosChrome = Ua::parse('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/144.0.0.0 Mobile/15E148 Safari/604.1', 5, 390);
$iosSafari = Ua::parse('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 5, 390);
$ffWin = Ua::parse('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0');
$macSafari = Ua::parse('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15');
$macChrome = Ua::parse('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36');
$winChrome = Ua::parse('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36');
$iosApp = Ua::parse('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0', 5, 430);
check('vrai Chrome sur iPhone (WebKit) : humain possible', Collect::liar($iosChrome, 'w', 'iph', 390) === null);
check('vrai Safari sur iPhone', Collect::liar($iosSafari, 'w', 'iph', 390) === null);
check('Instagram sur iPhone', Collect::liar($iosApp, 'w', 'iph', 430) === null);
check('iPhone joué par Chromium : moteur incohérent', Collect::liar($iosChrome, 'b', 'win', 390) === 'moteur-incoherent');
check('iPhone sous Linux : système incohérent', Collect::liar($iosSafari, 'w', 'lin', 390) === 'systeme-incoherent');
check('iPad en mode ordinateur (MacIntel) : humain possible', Collect::liar(Ua::parse('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 5, 1024), 'w', 'mac', 1024) === null);
check('vrai Firefox', Collect::liar($ffWin, 'g', 'win', 1920) === null);
check('Firefox joué par Chromium', Collect::liar($ffWin, 'b', 'win', 1920) === 'moteur-incoherent');
check('vrai Safari sur Mac', Collect::liar($macSafari, 'w', 'mac', 1440) === null);
check('Safari sur Mac joué par Chromium', Collect::liar($macSafari, 'b', 'mac', 1440) === 'moteur-incoherent');
check('Chrome avec agent modifié par une extension Firefox : pas de règle (trop risqué)', Collect::liar($winChrome, 'g', 'win', 1920) === null);
check('moteur inconnu (ancien navigateur) : rien', Collect::liar($iosChrome, null, null, 390) === null);
check('Mac de 375 px de large : écran impossible', Collect::liar($macChrome, 'b', 'mac', 375) === 'ecran-impossible');
check('iPhone de 1 920 px de large : écran impossible', Collect::liar($iosSafari, 'w', 'iph', 1920) === 'ecran-impossible');
check('ordinateur de 1 280 px : normal', Collect::liar($winChrome, 'b', 'win', 1280) === null);
check('raisons annulées par une action humaine', Collect::REVERSIBLE === ['datacenter', 'moteur-incoherent', 'systeme-incoherent', 'ecran-impossible']);

/* Page de la visite : seules les adresses du site sont gardées */
foreach (['/' => '/', '/en/' => '/en/', '/projets/todo/' => '/projets/todo/', '/en/projects/srv/' => '/en/projects/srv/',
    '/articles/' => '/articles/', '/articles/serveur-1-go/' => '/articles/serveur-1-go/', '/en/articles/' => '/en/articles/',
    '/en/articles/robots-sans-cookie/' => '/en/articles/robots-sans-cookie/', '/articles/x/' => null, '/articles/../' => null, '/articles/Serveur/' => null,
    '/projets/' => null, '/stats/' => null, '/projets/todo' => null, '/projets/../etc/' => null, '/en/projets/todo/' => null, '/projects/todo/' => null,
    '/projets/<script>/' => null, 42 => null, '' => null] as $in => $out) {
    $v = is_int($in) ? $in : (string) $in;
    check('page « ' . $in . ' »', Collect::page($v) === $out, var_export(Collect::page($v), true));
}

/* Référencement : pages générées à jour (node tools/build-seo.mjs), cohérence du plan du site */
$root = dirname(__DIR__, 2);
$rd = fn (string $f): string => str_replace("\r\n", "\n", (string) @file_get_contents("$root/$f"));
$src = [];
$arts = array_map(fn ($f) => 'tools/articles/' . basename($f), array_filter(glob("$root/tools/articles/*.html") ?: [], fn ($f) => preg_match('/^[a-z0-9-]{2,26}\.(fr|en)\.html$/', basename($f))));
sort($arts, SORT_STRING);
foreach (['index.html', 'i18n.js', 'projects.js', 'projects.en.js', 'tools/build-seo.mjs', ...$arts] as $f) {
    $s = $rd($f);
    $src[] = $f === 'index.html' ? preg_replace('/<!-- seo:debut -->[\s\S]*?<!-- seo:fin -->/', '', $s, 1) : $s;
}
$sitemap = $rd('sitemap.xml');
preg_match('/<!-- sources: ([0-9a-f]{64}) -->/', $sitemap, $mm);
check('pages de référencement à jour : lancer node tools/build-seo.mjs', ($mm[1] ?? '') === hash('sha256', implode("\0", $src)));
check('accueil : lien vers la version anglaise (Google suit les liens, pas les boutons)', str_contains($rd('index.html'), 'href="/en/" hreflang="en"'));
check('accueil anglais : lien vers la version française', str_contains($rd('en/index.html'), 'href="/" hreflang="fr"'));
check('accueil anglais : bouton EN actif dès le HTML', str_contains($rd('en/index.html'), 'class="lang__btn is-on" href="/en/"') && !str_contains($rd('en/index.html'), 'class="lang__btn is-on" href="/"'));
// Le robot de Google a un navigateur en anglais : si / suivait la langue du navigateur, il y verrait une copie de /en/
preg_match('/function initialLang\(\) \{[\s\S]*?\n\}/', $rd('app.js'), $il);
check('accueil : la langue de départ ne dépend pas du navigateur (sinon / et /en/ sont des doublons pour Google)',
    isset($il[0]) && !preg_match('/navigator|BROWSER_FR/', $il[0]) && str_contains($il[0], "return 'fr';"));
// Langue du visiteur : les expressions sont lues dans la configuration d'Apache, pas recopiées ici
$conf = $rd('server/apache/folio-common.conf');
preg_match_all('~^RewriteCond %\{HTTP:Accept-Language\} (!?)(\S+(?: \S+)*?) \[NC\]$~m', $conf, $al, PREG_SET_ORDER);
check('langue du visiteur : deux conditions sur Accept-Language dans la configuration Apache', count($al) === 2 && $al[0][1] === '' && $al[1][1] === '!');
$toEn = fn (string $h) => count($al) === 2 && preg_match('~' . $al[0][2] . '~i', $h) === 1 && preg_match('~' . $al[1][2] . '~i', $h) === 0;
foreach ([
    '' => false, '*' => false,   // robots des moteurs : aucune langue annoncée, jamais redirigés
    'fr' => false, 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7' => false, 'fr-CA' => false, 'de,fr;q=0.9,en;q=0.8' => false,
    'en-US,en;q=0.9' => true, 'en-US,en;q=0.9,fr;q=0.8' => true, 'en-FR,en' => true, 'de-DE,de;q=0.9' => true,
    'es-ES,es;q=0.9,en;q=0.8,fr;q=0.7' => true, 'zh-CN' => true, 'fy-NL,nl;q=0.8' => true,
] as $h => $want) check('langue du visiteur « ' . ($h ?: 'aucune') . ' » → ' . ($want ? 'anglais' : 'français'), $toEn($h) === $want);
check('langue du visiteur : redirection temporaire (302), jamais permanente', preg_match_all('~^RewriteRule \^/\S+ /en/\S+ \[R=302,L\]$~m', $conf) === 2);
check('langue du visiteur : le bouton FR de la page anglaise passe par ?lang=fr (pas de retour forcé vers /en/)', str_contains($rd('app.js'), "location.href = '/?lang=fr'") && str_contains($conf, '%{QUERY_STRING} !(?:^|&)lang='));
check('robots.txt déclare le plan du site', str_contains($rd('robots.txt'), 'Sitemap: https://mathis-bernarde.fr/sitemap.xml'));
check('robots.txt n\'interdit pas /stats (son noindex doit rester lisible)', !preg_match('~^Disallow:\s*/stats/?\s*$~m', $rd('robots.txt')));
$keys = array_filter(glob("$root/*.txt") ?: [], fn ($f) => preg_match('/^[0-9a-f]{32}$/', basename($f, '.txt')) && trim((string) file_get_contents($f)) === basename($f, '.txt'));
check('clé IndexNow présente', count($keys) === 1);
preg_match_all('~<loc>https://mathis-bernarde\.fr(/[^<]*)</loc>~', $sitemap, $locs);
check('plan du site : 2 accueils + 2 pages par projet', count($locs[1]) >= 4 && count($locs[1]) % 2 === 0, (string) count($locs[1]));
check('plan du site : liste des articles et chaque article, en français et en anglais',
    in_array('/articles/', $locs[1], true) && in_array('/en/articles/', $locs[1], true)
    && count(preg_grep('~^/articles/[a-z0-9-]+/$~', $locs[1])) === count($arts) / 2 && count(preg_grep('~^/en/articles/[a-z0-9-]+/$~', $locs[1])) === count($arts) / 2,
    (string) count($arts));
$alts = [];
foreach ($locs[1] as $path) {
    $html = $rd(ltrim($path, '/') . 'index.html');
    if ($html === '') { check("page servie pour $path", false); continue; }
    preg_match('~<link rel="canonical" href="https://mathis-bernarde\.fr([^"]*)">~', $html, $c);
    check("canonique de $path", ($c[1] ?? '') === $path, $c[1] ?? 'absente');
    preg_match_all('~<link rel="alternate" hreflang="(fr|en)" href="https://mathis-bernarde\.fr([^"]*)">~', $html, $h, PREG_SET_ORDER);
    $alts[$path] = array_column($h, 2, 1);
    check("une seule balise h1 sur $path", substr_count($html, '<h1') === 1);
    preg_match('~<script type="application/ld\+json">(.*?)</script>~s', $html, $j);
    check("données structurées lisibles sur $path", isset($j[1]) && is_array(json_decode($j[1], true)));
    // Google refuse une date seule (« Valeur de date et heure incorrecte ») : date, heure et fuseau
    preg_match_all('~"date(?:Modified|Published)":"([^"]*)"~', $j[1] ?? '', $dd);
    check("dates complètes dans les données structurées de $path", count(array_filter($dd[1], fn ($d) => !preg_match('/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}[+-]\\d{2}:\\d{2}$/', $d))) === 0, implode(' ', $dd[1]));
}
foreach ($alts as $path => $a) {
    // hreflang réciproques : la page de l'autre langue renvoie vers celle-ci
    $ok = isset($a['fr'], $a['en']) && in_array($path, $a, true);
    foreach ($a as $other) $ok = $ok && (($alts[$other] ?? null) === $a);
    check("hreflang réciproques pour $path", $ok);
}

/* Recherche (Google, Bing) : outils de src/Search.php */
require_once __DIR__ . '/../src/Search.php';
check('base64url sans remplissage', Search::b64u("\xfb\xff\xfe") === '-__-' && Search::b64u('a') === 'YQ');
check('date Bing avec décalage', Search::bingDate('/Date(1316156400000-0700)/') === '2011-09-16', (string)Search::bingDate('/Date(1316156400000-0700)/'));
check('date Bing minuit heure du Pacifique', Search::bingDate('/Date(' . (strtotime('2026-12-20 00:00:00 America/Los_Angeles') * 1000) . '-0800)/') === '2026-12-20');
check('date Bing absente', Search::bingDate(null) === null && Search::bingDate('n/a') === null);
check('pays alpha-3 → alpha-2', Search::country('fra') === 'FR' && Search::country('USA') === 'US' && Search::country('che') === 'CH' && Search::country('xkk') === 'XK');
check('pays inconnu', Search::country('zzz') === '??' && Search::country('ra') === '??');
check('pays : pas de faux départ au milieu du code', Search::country('fgA') === '??');
check('heure Google → Paris', Search::dt('2026-12-20T13:00:00-08:00') === '2026-12-20 22:00:00');
check('clé refusée reconnue', Search::badKey(['ok' => false, 'error' => 'GetUserSites : HTTP 400 ERROR!!! InvalidApiKey']) && Search::badKey(['ok' => false, 'error' => 'jeton refusé (HTTP 400)']));
check('propriété absente : clé gardée', !Search::badKey(['ok' => false, 'error' => 'propriété sc-domain:x introuvable']) && !Search::badKey(['ok' => true]));
$pk = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA] + (is_file('C:/xampp/php/extras/openssl/openssl.cnf') ? ['config' => 'C:/xampp/php/extras/openssl/openssl.cnf'] : []));
if ($pk) {
    openssl_pkey_export($pk, $pem, null, is_file('C:/xampp/php/extras/openssl/openssl.cnf') ? ['config' => 'C:/xampp/php/extras/openssl/openssl.cnf'] : []);
    $jwt = Search::jwt(['client_email' => 'a@b.iam.gserviceaccount.com', 'private_key' => $pem, 'private_key_id' => 'k1'], 1766400000, 'https://oauth2.googleapis.com/token');
    [$h64, $c64, $s64] = explode('.', $jwt);
    $dec = fn ($x) => base64_decode(strtr($x, '-_', '+/') . str_repeat('=', (4 - strlen($x) % 4) % 4));
    $claims = json_decode($dec($c64), true);
    check('JWT : signature RS256 valide', openssl_verify("$h64.$c64", $dec($s64), openssl_pkey_get_details($pk)['key'], OPENSSL_ALGO_SHA256) === 1);
    check('JWT : en-tête', json_decode($dec($h64), true) === ['alg' => 'RS256', 'typ' => 'JWT', 'kid' => 'k1']);
    check('JWT : lecture seule, 1 heure', $claims['scope'] === 'https://www.googleapis.com/auth/webmasters.readonly' && $claims['exp'] - $claims['iat'] === 3600 && $claims['aud'] === 'https://oauth2.googleapis.com/token');
    check('JWT : aucun caractère hors base64url', preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/', $jwt) === 1);
} else check('clé RSA de test', false, (string)openssl_error_string());
// Fichier JSON : seul un compte de service est accepté, et rien n'est écrit sinon
foreach (['{"type":"authorized_user"}' => 'not_service_account', '{"type":"service_account","client_email":"x@gmail.com","private_key":"x"}' => 'email',
    '{"type":"service_account","client_email":"a@p.iam.gserviceaccount.com","private_key":"pas une clé"}' => 'private_key', 'pas du json' => 'not_service_account'] as $json => $err) {
    try { Search::saveGoogle($json); check("JSON refusé ($err)", false); } catch (InvalidArgumentException $e) { check("JSON refusé ($err)", $e->getMessage() === $err, $e->getMessage()); }
}
foreach (['court', 'avec espace dedans 1234567', str_repeat('a', 65), 'abc;def0123456789'] as $k) {
    try { Search::saveBing($k); check('clé Bing refusée', false, $k); } catch (InvalidArgumentException) { check('clé Bing refusée', true); }
}
check('plan du site lu', count(Search::sitemapUrls()) >= 30, (string)count(Search::sitemapUrls()));

/* Santé du serveur : repères de la sauvegarde et de la copie sur le PC (sans base) */
require_once __DIR__ . '/../src/Sante.php';
$sd = sys_get_temp_dir() . '/folio-sante-' . bin2hex(random_bytes(4));
mkdir($sd);
$byK = static fn(array $cs): array => array_column($cs, null, 'k');
$c = $byK(Sante::checks(false, $sd));
check('santé : sauvegarde absente = panne', isset($c['sauvegarde']) && !$c['sauvegarde']['ok']);
check('santé : copie absente = panne', isset($c['copie-pc']) && !$c['copie-pc']['ok']);
file_put_contents("$sd/sauvegarde", (string)(time() - 3600));
file_put_contents("$sd/copie-pc", (string)(time() - 6 * 86400));
$c = $byK(Sante::checks(false, $sd));
check('santé : sauvegarde d\'il y a 1 h = ok', $c['sauvegarde']['ok']);
check('santé : copie d\'il y a 6 jours = ok', $c['copie-pc']['ok']);
file_put_contents("$sd/sauvegarde", (string)(time() - 27 * 3600));
file_put_contents("$sd/copie-pc", (string)(time() - 8 * 86400));
$c = $byK(Sante::checks(false, $sd));
check('santé : sauvegarde de 27 h = panne', !$c['sauvegarde']['ok']);
check('santé : copie de 8 jours = panne', !$c['copie-pc']['ok']);
check('santé : security.txt lu et valide', isset($c['security.txt']) && $c['security.txt']['ok'], $c['security.txt']['detail'] ?? 'absent');
check('santé : pas de vérification de base demandée', !isset($c['base']) && !isset($c['tache-de-nuit']));
array_map('unlink', glob("$sd/*")); rmdir($sd);

echo "$pass réussis, $fail échoués\n";
exit($fail ? 1 : 0);
