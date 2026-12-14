<?php
/* Feuilles de style intégrées aux pages, au déploiement (appelé par deploy/installer.sh).
 *
 * Une première visite attendait la feuille de style, demandée après la page et en concurrence
 * avec les polices et les scripts : écran vide 1,97 s sur une 4G lente réelle (médiane, 9 essais),
 * 1,45 s une fois la feuille dans la page. Le dépôt garde des <link> : seul le dossier de
 * déploiement est réécrit. Les adresses relatives des polices deviennent absolues, la même
 * feuille servant à /, /en/ et /projets/<id>/.
 *
 *   php inline-css.php <dossier du site>
 */
declare(strict_types=1);

$root = rtrim($argv[1] ?? '', '/');
if ($root === '' || !is_file("$root/style.css")) { fwrite(STDERR, "usage : php inline-css.php <dossier contenant style.css>\n"); exit(1); }

$sheets = [];
$css = function (string $href) use ($root, &$sheets): string {
    $path = $root . '/' . ltrim($href, '/');
    if (!isset($sheets[$path])) {
        if (!is_file($path)) throw new RuntimeException("feuille absente : $href");
        $text = file_get_contents($path);
        // url(assets/…) relatif à la racine → /assets/… (la feuille est à la racine du site)
        $text = preg_replace('~url\((["\']?)(?!/|data:|https?:)([^)"\']+)\1\)~', 'url($1/$2$1)', $text);
        if (str_contains($text, '</style')) throw new RuntimeException("« </style » dans $href");
        $sheets[$path] = $text;
    }
    return $sheets[$path];
};

$pages = 0;
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($root, FilesystemIterator::SKIP_DOTS));
foreach ($it as $file) {
    if ($file->getFilename() !== 'index.html') continue;
    $html = file_get_contents($file->getPathname());
    $out = preg_replace_callback(
        '~<link rel="stylesheet" href="(/?style\.css|/assets/css/fiche\.css)(?:\?v=[0-9a-f]+)?">~',
        fn ($m) => '<style>' . $css($m[1]) . '</style>',
        $html,
        -1,
        $n,
    );
    if ($n > 0) { file_put_contents($file->getPathname(), $out); $pages++; }
}
echo "Feuilles intégrées : $pages pages\n";
