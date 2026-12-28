<?php
/* ==========================================================================
   Faux Google Search Console + faux Bing Webmaster Tools, pour tester l'onglet
   Recherche en local sans vraie clé (jamais déployé : server/dev est exclu).
     php -S 127.0.0.1:8899 server/dev/search-mock.php
   puis, dans le .env de test :
     SEARCH_GOOGLE_TOKEN=http://127.0.0.1:8899/token
     SEARCH_GOOGLE_API=http://127.0.0.1:8899/webmasters/v3
     SEARCH_GOOGLE_INSPECT=http://127.0.0.1:8899/inspect
     SEARCH_BING_API=http://127.0.0.1:8899/bing
   MOCK_PUBKEY (variable d'environnement) : clé publique PEM qui doit vérifier la signature du jeton.
   Clé de Bing acceptée : MOCKKEY0123456789abcdef
   ========================================================================== */
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$body = (string)file_get_contents('php://input');
$out = function (mixed $data, int $code = 200): never { http_response_code($code); header('Content-Type: application/json'); echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; };
$h = fn (string ...$p) => crc32(implode('|', $p));
$SITE = 'sc-domain:mathis-bernarde.fr';
$PAGES = ['https://mathis-bernarde.fr/', 'https://mathis-bernarde.fr/en/', 'https://mathis-bernarde.fr/projets/todo/', 'https://mathis-bernarde.fr/projets/sasp/', 'https://mathis-bernarde.fr/en/projects/qp/'];
$QUERIES = ['mathis bernardé', 'mathis bernarde', 'portfolio développeur php', 'extension to-do chiffrée', 'convertisseur unités extension chrome', 'référentiel sasp', 'quickpaste extension'];
$log = fn (string $m) => file_put_contents('php://stderr', "[mock] $m\n");

/* ---------------- Google : jeton */
if ($path === '/token') {
    parse_str($body, $f);
    if (($f['grant_type'] ?? '') !== 'urn:ietf:params:oauth:grant-type:jwt-bearer') $out(['error' => 'unsupported_grant_type'], 400);
    $parts = explode('.', (string)($f['assertion'] ?? ''));
    if (count($parts) !== 3) $out(['error' => 'invalid_grant', 'error_description' => 'Invalid JWT'], 400);
    $dec = fn ($s) => base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4));
    $head = json_decode($dec($parts[0]), true);
    $claims = json_decode($dec($parts[1]), true);
    $pub = getenv('MOCK_PUBKEY');
    if ($pub && openssl_verify("$parts[0].$parts[1]", $dec($parts[2]), file_get_contents($pub), OPENSSL_ALGO_SHA256) !== 1) $out(['error' => 'invalid_grant', 'error_description' => 'Invalid JWT Signature.'], 400);
    if (($head['alg'] ?? '') !== 'RS256' || ($claims['scope'] ?? '') !== 'https://www.googleapis.com/auth/webmasters.readonly'
        || ($claims['exp'] - $claims['iat']) > 3600 || abs($claims['iat'] - time()) > 300 || !str_ends_with((string)$claims['aud'], '/token'))
        $out(['error' => 'invalid_grant', 'error_description' => 'bad claims'], 400);
    $out(['access_token' => 'mock-token-' . md5($claims['iss']), 'expires_in' => 3600, 'token_type' => 'Bearer']);
}
if (str_starts_with($path, '/webmasters') || $path === '/inspect') {
    if (!str_starts_with($_SERVER['HTTP_AUTHORIZATION'] ?? '', 'Bearer mock-token-')) $out(['error' => ['code' => 401, 'message' => 'Request had invalid authentication credentials.']], 401);
}
if ($path === '/webmasters/v3/sites') $out(['siteEntry' => [['siteUrl' => $SITE, 'permissionLevel' => 'siteFullUser']]]);

/* ---------------- Google : performances */
if (preg_match('~^/webmasters/v3/sites/([^/]+)/searchAnalytics/query$~', $path, $m)) {
    if (rawurldecode($m[1]) !== $SITE) $out(['error' => ['code' => 403, 'message' => 'User does not have sufficient permission for site']], 403);
    $q = json_decode($body, true);
    $type = $q['type'] ?? 'web';
    $dims = $q['dimensions'] ?? [];
    $ia = ($q['scope'] ?? 'overall') === 'generativeAi';
    if (in_array($type, ['discover', 'googleNews'], true) && array_intersect($dims, ['query'])) $out(['error' => ['code' => 400, 'message' => 'Dimension query is not supported for this search type']], 400);
    if ($ia && in_array('query', $dims, true)) $out(['error' => ['code' => 400, 'message' => 'Request for scope GENERATIVE_AI cannot be grouped by QUERY']], 400);
    if (in_array('searchAppearance', $dims, true) && count($dims) > 1) $out(['error' => ['code' => 400, 'message' => 'searchAppearance cannot be grouped with other dimensions']], 400);
    if ($type === 'news' || $type === 'googleNews') $out(['rows' => [], 'responseAggregationType' => 'byProperty']);
    $start = max(strtotime($q['startDate']), strtotime('-40 days'));
    $end = strtotime($q['endDate']);
    $brand = null;
    foreach ($q['dimensionFilterGroups'][0]['filters'] ?? [] as $flt) if ($flt['dimension'] === 'brandedClassification') $brand = $flt['expression'];
    $scale = ['web' => 1.0, 'image' => 0.3, 'video' => 0.05, 'discover' => 0.2][$type] ?? 0;
    if ($ia) $scale *= 0.15;
    if (in_array('searchAppearance', $dims, true)) {
        $out(['rows' => [['keys' => ['REVIEW_SNIPPET'], 'clicks' => 1, 'impressions' => 14, 'ctr' => 0.07, 'position' => 6.2], ['keys' => ['VIDEO'], 'clicks' => 0, 'impressions' => 5, 'ctr' => 0, 'position' => 9.1]]]);
    }
    if (in_array('hour', $dims, true)) {
        $rows = [];
        for ($t = strtotime('-2 days'); $t < time(); $t += 3600) {
            $i = $h('h', (string)$t) % 9;
            if ($i) $rows[] = ['keys' => [date('Y-m-d\TH:00:00P', $t)], 'clicks' => intdiv($i, 4), 'impressions' => $i, 'ctr' => 0, 'position' => 5.5];
        }
        $out(['rows' => $rows]);
    }
    // Grain le plus fin, puis regroupé selon les dimensions demandées ; 10 % des impressions sur des requêtes « masquées »
    $agg = [];
    for ($t = $start; $t <= $end; $t += 86400) {
        $d = date('Y-m-d', $t);
        foreach ([...$QUERIES, ''] as $qi => $qq) foreach ($PAGES as $pp) foreach (['fra', 'bel', 'che', 'usa'] as $cc) foreach (['DESKTOP', 'MOBILE', 'TABLET'] as $dv) {
            $x = $h($d, $qq, $pp, $cc, $dv, $type);
            if ($x % 100 >= 12) continue;
            $isBrand = str_starts_with($qq, 'mathis');
            if ($brand === 'BRANDED' && !$isBrand) continue;
            if ($brand === 'NON_BRANDED' && $isBrand) continue;
            $imp = (int)round((1 + $x % 7) * $scale * ($cc === 'fra' ? 3 : 1));
            if (!$imp) continue;
            $pos = $isBrand ? 1 + ($x % 3) : 4 + ($x % 25);
            $clk = $pos <= 3 ? intdiv($imp, 2) : ($pos <= 10 && $x % 5 === 0 ? 1 : 0);
            if (in_array('query', $dims, true) && $qq === '') continue;
            $key = [];
            foreach ($dims as $dm) $key[] = match ($dm) { 'date' => $d, 'query' => $qq, 'page' => $pp, 'country' => $cc, 'device' => $dv, default => '?' };
            $k = implode("\x1f", $key);
            $agg[$k] ??= ['keys' => $key, 'clicks' => 0, 'impressions' => 0, 'pw' => 0];
            $agg[$k]['clicks'] += $clk; $agg[$k]['impressions'] += $imp; $agg[$k]['pw'] += $pos * $imp;
        }
    }
    $rows = [];
    foreach ($agg as $r) {
        $row = ['keys' => $r['keys'], 'clicks' => $r['clicks'], 'impressions' => $r['impressions'], 'ctr' => $r['clicks'] / $r['impressions']];
        if (!$ia && !in_array($type, ['discover'], true)) $row['position'] = $r['pw'] / $r['impressions'];
        $rows[] = $row;
    }
    usort($rows, fn ($a, $b) => $b['clicks'] <=> $a['clicks'] ?: $b['impressions'] <=> $a['impressions']);
    $startRow = (int)($q['startRow'] ?? 0);
    $limit = (int)($q['rowLimit'] ?? 1000);
    $log("$type " . implode(',', $dims) . ($ia ? ' ia' : '') . ($brand ? " $brand" : '') . ' → ' . count($rows) . " lignes (dès $startRow)");
    $out(['rows' => array_slice($rows, $startRow, $limit), 'responseAggregationType' => 'auto']);
}
if (preg_match('~^/webmasters/v3/sites/[^/]+/sitemaps$~', $path)) {
    $out(['sitemap' => [['path' => 'https://mathis-bernarde.fr/sitemap.xml', 'lastSubmitted' => '2026-12-22T17:41:12.000Z', 'isPending' => false, 'isSitemapsIndex' => false,
        'type' => 'sitemap', 'lastDownloaded' => '2026-12-22T17:42:03.000Z', 'warnings' => '0', 'errors' => '0', 'contents' => [['type' => 'web', 'submitted' => '38', 'indexed' => '0']]]]]);
}
if ($path === '/inspect') {
    $q = json_decode($body, true);
    $u = (string)$q['inspectionUrl'];
    // Erreur passagère de Google, une seule fois par adresse (MOCK_FLAKY=resto : pages dont l'adresse contient « resto »)
    $flaky = getenv('MOCK_FLAKY');
    if ($flaky && str_contains($u, $flaky)) {
        $mark = sys_get_temp_dir() . '/search-mock-flaky-' . md5($u);
        if (!is_file($mark)) { touch($mark); $out(['error' => ['code' => 500, 'message' => 'Internal error encountered.', 'status' => 'INTERNAL']], 500); }
    }
    $x = $h($u) % 4;
    $ok = $x < 2 || $u === 'https://mathis-bernarde.fr/';
    $res = ['inspectionResultLink' => 'https://search.google.com/search-console/inspect?resource_id=sc-domain%3Amathis-bernarde.fr&id=' . md5($u),
        'indexStatusResult' => $ok
            ? ['verdict' => 'PASS', 'coverageState' => 'Envoyée et indexée', 'robotsTxtState' => 'ALLOWED', 'indexingState' => 'INDEXING_ALLOWED', 'pageFetchState' => 'SUCCESSFUL',
                'lastCrawlTime' => date('c', strtotime('-' . (1 + $x) . ' days')), 'crawledAs' => 'MOBILE', 'googleCanonical' => $u, 'userCanonical' => $u,
                'sitemap' => ['https://mathis-bernarde.fr/sitemap.xml'], 'referringUrls' => ['https://mathis-bernarde.fr/']]
            : ['verdict' => 'NEUTRAL', 'coverageState' => $x === 2 ? 'Détectée, actuellement non indexée' : 'URL inconnue de Google', 'robotsTxtState' => 'ALLOWED',
                'indexingState' => 'INDEXING_ALLOWED', 'pageFetchState' => 'PAGE_FETCH_STATE_UNSPECIFIED', 'sitemap' => $x === 2 ? ['https://mathis-bernarde.fr/sitemap.xml'] : []]];
    if ($ok) $res['richResultsResult'] = ['verdict' => 'PASS', 'detectedItems' => [['richResultType' => 'Fils d\'Ariane', 'items' => [['name' => 'Sans nom', 'issues' => []]]]]];
    $out(['inspectionResult' => $res]);
}

/* ---------------- Bing */
if (preg_match('~^/bing/(\w+)$~', $path, $m)) {
    if (($_GET['apikey'] ?? '') !== 'MOCKKEY0123456789abcdef') $out(['ErrorCode' => 3, 'Message' => 'ERROR!!! InvalidApiKey'], 400);
    $D = fn (int $t) => '/Date(' . ($t * 1000) . '-0800)/';
    $mid = fn (string $d) => strtotime($d . ' 00:00:00 America/Los_Angeles');
    $week = fn (int $i) => $mid(date('Y-m-d', strtotime('last saturday -' . (7 * $i) . ' days')));
    $site = 'https://mathis-bernarde.fr/';
    $d = match ($m[1]) {
        'GetUserSites' => [['__type' => 'Site:#Microsoft.Bing.Webmaster.Api', 'AuthenticationCode' => 'X', 'DnsVerificationCode' => 'Y', 'IsVerified' => true, 'Url' => $site]],
        'GetRankAndTrafficStats' => array_map(fn ($i) => ['Date' => $D($mid(date('Y-m-d', strtotime("-$i days")))), 'Clicks' => $h('bc', (string)$i) % 3, 'Impressions' => 2 + $h('bi', (string)$i) % 15], range(1, 40)),
        'GetQueryStats' => array_merge(...array_map(fn ($w) => array_map(fn ($qq) => ['Query' => $qq, 'Date' => $D($week($w)), 'Clicks' => $h($qq, (string)$w) % 3,
            'Impressions' => 3 + $h('i', $qq, (string)$w) % 20, 'AvgImpressionPosition' => 1 + $h('p', $qq) % 18, 'AvgClickPosition' => $h($qq, (string)$w) % 3 ? 1 + $h('p', $qq) % 5 : -1], array_slice($QUERIES, 0, 5)), range(0, 5))),
        'GetPageStats' => array_merge(...array_map(fn ($w) => array_map(fn ($pp) => ['Query' => $pp, 'Date' => $D($week($w)), 'Clicks' => $h($pp, (string)$w) % 2,
            'Impressions' => 2 + $h('i', $pp, (string)$w) % 25, 'AvgImpressionPosition' => 1 + $h('p', $pp) % 12, 'AvgClickPosition' => -1], $PAGES), range(0, 5))),
        'GetQueryPageStats' => array_map(fn ($pp) => ['Query' => $pp, 'Date' => $D($week(0)), 'Clicks' => 1, 'Impressions' => 4, 'AvgImpressionPosition' => 3, 'AvgClickPosition' => 2], array_slice($PAGES, 0, 2)),
        'GetCrawlStats' => array_map(fn ($i) => ['Date' => $D($mid(date('Y-m-d', strtotime("-$i days")))), 'CrawledPages' => 3 + $h('c', (string)$i) % 20, 'InIndex' => min(38, 40 - $i), 'InLinks' => 2,
            'CrawlErrors' => $i % 9 === 0 ? 1 : 0, 'Code2xx' => 3 + $h('c', (string)$i) % 18, 'Code301' => $i % 4 === 0 ? 2 : 0, 'Code302' => 0, 'Code4xx' => $i % 9 === 0 ? 1 : 0, 'Code5xx' => 0,
            'BlockedByRobotsTxt' => 1, 'ConnectionTimeout' => 0, 'ContainsMalware' => 0, 'DnsFailures' => 0, 'AllOtherCodes' => 0], range(1, 30)),
        'GetCrawlIssues' => [['HttpCode' => 404, 'InLinks' => 1, 'Issues' => 4, 'Url' => 'https://mathis-bernarde.fr/ancienne-page'], ['HttpCode' => 301, 'InLinks' => 3, 'Issues' => 1, 'Url' => 'http://mathis-bernarde.fr/']],
        'GetLinkCounts' => ['Links' => [['Count' => 3, 'Url' => $site], ['Count' => 1, 'Url' => 'https://mathis-bernarde.fr/projets/todo/']], 'TotalPages' => 1],
        'GetUrlLinks' => ['Details' => [['AnchorText' => 'Mathis Bernardé', 'Url' => 'https://github.com/MathisBernarde'], ['AnchorText' => 'Portfolio', 'Url' => 'https://www.linkedin.com/in/exemple']], 'TotalPages' => 1],
        'GetFeeds' => [['Compressed' => false, 'FileSize' => 7421, 'LastCrawled' => $D(strtotime('-1 day')), 'Status' => 'Success', 'Submitted' => $D(strtotime('-6 days')), 'Type' => 'Sitemap', 'Url' => $site . 'sitemap.xml', 'UrlCount' => 38]],
        'GetUrlInfo' => ['AnchorCount' => 2, 'DiscoveryDate' => $D(strtotime('-5 days')), 'DocumentSize' => 21000, 'HttpStatus' => 200, 'IsPage' => true,
            'LastCrawledDate' => $D(strtotime('-' . (1 + $h((string)($_GET['url'] ?? '')) % 4) . ' days')), 'TotalChildUrlCount' => 0, 'Url' => $_GET['url'] ?? ''],
        'GetUrlTrafficInfo' => ['Clicks' => $h('t', (string)($_GET['url'] ?? '')) % 3, 'Impressions' => $h('ti', (string)($_GET['url'] ?? '')) % 30, 'IsPage' => true, 'Url' => $_GET['url'] ?? ''],
        'GetUrlSubmissionQuota' => ['DailyQuota' => 100, 'MonthlyQuota' => 2800],
        'GetContentSubmissionQuota' => ['DailyQuota' => 100, 'MonthlyQuota' => 3000],
        'GetCrawlSettings' => ['CrawlBoostAvailable' => false, 'CrawlBoostEnabled' => false, 'CrawlRate' => array_fill(0, 24, 5)],
        'GetKeywordStats' => array_map(fn ($w) => ['Query' => $_GET['q'] ?? '', 'Date' => $D($week($w)), 'Impressions' => $h('k', (string)($_GET['q'] ?? ''), (string)$w) % 400, 'BroadImpressions' => $h('kb', (string)($_GET['q'] ?? '')) % 4000], range(0, 7)),
        default => null,
    };
    if ($d === null) $out(['ErrorCode' => 1, 'Message' => 'Unknown method'], 400);
    $out(['d' => $d]);
}
$out(['error' => 'mock: ' . $path], 404);
