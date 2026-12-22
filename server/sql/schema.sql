-- ==========================================================================
-- Base « folio » : mesure d'audience du portfolio
-- Rejouable sans risque (IF NOT EXISTS). Compatible MariaDB 10.4+.
-- Toutes les dates sont à l'heure de Paris, calculées par PHP (jamais NOW()).
-- Aucune adresse IP, aucun texte saisi par les visiteurs n'est stocké.
-- ==========================================================================

-- Une ligne par page chargée (une « visite »)
CREATE TABLE IF NOT EXISTS visits (
    id            CHAR(16)     NOT NULL,              -- tiré au hasard en mémoire par stats.js
    day           DATE         NOT NULL,
    started_at    DATETIME     NOT NULL,
    last_at       DATETIME     NOT NULL,
    visitor       CHAR(16)     NOT NULL,              -- empreinte du jour, illisible le lendemain
    duration_ms   INT UNSIGNED NOT NULL DEFAULT 0,    -- temps onglet visible
    active_ms     INT UNSIGNED NOT NULL DEFAULT 0,    -- temps avec interaction récente
    referrer      VARCHAR(100) NULL,                  -- domaine d'origine seulement
    ref_kind      ENUM('direct','search','social','campaign','internal','other') NOT NULL DEFAULT 'direct',
    campaign_id   INT UNSIGNED NULL,
    utm_source    VARCHAR(40)  NULL,
    utm_medium    VARCHAR(40)  NULL,
    utm_campaign  VARCHAR(40)  NULL,
    country       CHAR(2)      NULL,
    lang          VARCHAR(8)   NULL,                  -- langue du navigateur
    site_lang     CHAR(2)      NULL,                  -- langue affichée à l'arrivée
    device        ENUM('mobile','tablet','desktop') NOT NULL DEFAULT 'desktop',
    browser       VARCHAR(16)  NULL,
    browser_v     SMALLINT UNSIGNED NULL,
    os            VARCHAR(16)  NULL,
    screen_w      SMALLINT UNSIGNED NULL,
    viewport_w    SMALLINT UNSIGNED NULL,
    dark          TINYINT(1)   NULL,
    reduced_motion TINYINT(1)  NULL,
    connection    VARCHAR(8)   NULL,
    entry         VARCHAR(40)  NULL,                  -- ancre d'arrivée (#projet-hpb)
    max_scroll    TINYINT UNSIGNED NOT NULL DEFAULT 0,
    sections_mask SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    eggs_mask     TINYINT UNSIGNED NOT NULL DEFAULT 0,
    events_n      SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    payloads_n    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    form_started  TINYINT(1)   NOT NULL DEFAULT 0,
    converted     TINYINT(1)   NOT NULL DEFAULT 0,    -- formulaire envoyé
    lcp_ms        SMALLINT UNSIGNED NULL,
    inp_ms        SMALLINT UNSIGNED NULL,
    cls_x1000     SMALLINT UNSIGNED NULL,
    fcp_ms        SMALLINT UNSIGNED NULL,
    ttfb_ms       SMALLINT UNSIGNED NULL,
    is_bot        TINYINT(1)   NOT NULL DEFAULT 0,
    bot_reason    VARCHAR(24)  NULL,
    PRIMARY KEY (id),
    KEY k_day (day, is_bot),
    KEY k_campaign (campaign_id, started_at),
    KEY k_visitor (visitor, day),
    KEY k_last (last_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ce qui se passe pendant la visite
CREATE TABLE IF NOT EXISTS events (
    id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    visit_id  CHAR(16)     NOT NULL,
    day       DATE         NOT NULL,
    at        DATETIME     NOT NULL,
    t_ms      INT UNSIGNED NOT NULL,                  -- instant depuis l'arrivée
    type      VARCHAR(16)  NOT NULL,
    target    VARCHAR(96)  NULL,
    section   VARCHAR(24)  NULL,
    x         TINYINT UNSIGNED NULL,                  -- position du clic dans l'élément, en %
    y         TINYINT UNSIGNED NULL,
    value     INT          NULL,
    meta      VARCHAR(160) NULL,
    device    ENUM('mobile','tablet','desktop') NOT NULL DEFAULT 'desktop',
    PRIMARY KEY (id),
    KEY k_visit (visit_id, t_ms),
    KEY k_day_type (day, type),
    KEY k_type_target (type, target)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Liens courts par candidature / support (mathis-bernarde.fr/k7f2)
CREATE TABLE IF NOT EXISTS campaigns (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code          VARCHAR(16)  NOT NULL,
    label         VARCHAR(80)  NOT NULL,
    channel       ENUM('cv','candidature','linkedin','email','reseau','autre') NOT NULL DEFAULT 'candidature',
    company       VARCHAR(80)  NULL,
    position      VARCHAR(80)  NULL,
    notes         VARCHAR(500) NULL,
    sent_at       DATE         NULL,                  -- date d'envoi de la candidature
    created_at    DATETIME     NOT NULL,
    archived      TINYINT(1)   NOT NULL DEFAULT 0,
    hits          INT UNSIGNED NOT NULL DEFAULT 0,    -- passages par le lien court (même sans JavaScript)
    first_hit_at  DATETIME     NULL,
    last_hit_at   DATETIME     NULL,
    PRIMARY KEY (id),
    UNIQUE KEY u_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS campaign_hits (
    id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    campaign_id INT UNSIGNED NOT NULL,
    at          DATETIME     NOT NULL,
    day         DATE         NOT NULL,
    visitor     CHAR(16)     NOT NULL,
    country     CHAR(2)      NULL,
    device      ENUM('mobile','tablet','desktop') NOT NULL DEFAULT 'desktop',
    browser     VARCHAR(16)  NULL,
    via_qr      TINYINT(1)   NOT NULL DEFAULT 0,      -- lien /k7f2?q (version imprimée en QR code)
    is_bot      TINYINT(1)   NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY k_campaign (campaign_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sel du jour pour l'empreinte des visiteurs : supprimé le lendemain
CREATE TABLE IF NOT EXISTS salts (
    day  DATE       NOT NULL,
    salt BINARY(32) NOT NULL,
    PRIMARY KEY (day)
) ENGINE=InnoDB;

-- Limite de débit (clé = empreinte ou visite, fenêtre de 10 minutes)
CREATE TABLE IF NOT EXISTS rate_limits (
    k       VARCHAR(40)  NOT NULL,
    win     INT UNSIGNED NOT NULL,
    n       INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (k, win)
) ENGINE=InnoDB;

-- Envois refusés par /collect, comptés par raison (santé de la collecte)
CREATE TABLE IF NOT EXISTS collect_rejects (
    day    DATE        NOT NULL,
    reason VARCHAR(24) NOT NULL,
    n      INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (day, reason)
) ENGINE=InnoDB;

-- Pays par plage d'adresses (DB-IP Lite, CC BY 4.0)
CREATE TABLE IF NOT EXISTS ip4_country (
    ip_start INT UNSIGNED NOT NULL,
    ip_end   INT UNSIGNED NOT NULL,
    cc       CHAR(2)      NOT NULL,
    PRIMARY KEY (ip_end)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ip6_country (
    ip_start VARBINARY(16) NOT NULL,
    ip_end   VARBINARY(16) NOT NULL,
    cc       CHAR(2)       NOT NULL,
    PRIMARY KEY (ip_end)
) ENGINE=InnoDB;

-- Résumés journaliers (gardés 25 mois, le brut 13 mois)
CREATE TABLE IF NOT EXISTS daily (
    day     DATE         NOT NULL,
    metric  VARCHAR(24)  NOT NULL,
    dim     VARCHAR(96)  NOT NULL DEFAULT '',
    device  ENUM('all','mobile','tablet','desktop') NOT NULL DEFAULT 'all',
    value   BIGINT       NOT NULL DEFAULT 0,
    PRIMARY KEY (day, metric, dim, device)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Tableau de bord
CREATE TABLE IF NOT EXISTS admins (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    login          VARCHAR(40)  NOT NULL,
    pass_hash      VARCHAR(255) NOT NULL,
    totp_secret    VARCHAR(64)  NULL,
    totp_enabled   TINYINT(1)   NOT NULL DEFAULT 0,
    totp_last_step BIGINT       NULL,                 -- anti-rejeu : un code ne sert qu'une fois
    created_at     DATETIME     NOT NULL,
    last_login_at  DATETIME     NULL,
    last_seen_at   DATETIME     NULL,                 -- pour « nouveau depuis ta dernière visite »
    PRIMARY KEY (id),
    UNIQUE KEY u_login (login)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
    id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    k       CHAR(16)   NOT NULL,                      -- empreinte de l'IP (jamais l'IP)
    at      DATETIME   NOT NULL,
    ok      TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY k_k (k, at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admin_log (
    id      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    at      DATETIME     NOT NULL,
    action  VARCHAR(40)  NOT NULL,
    detail  VARCHAR(255) NULL,
    PRIMARY KEY (id),
    KEY k_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Appareils qui se sont connectés au tableau de bord (Réglages → Appareils)
CREATE TABLE IF NOT EXISTS admin_devices (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    admin_id    INT UNSIGNED NOT NULL,
    token_hash  CHAR(64)     NOT NULL,                -- SHA-256 du jeton du cookie (le jeton lui-même n'est jamais stocké)
    name        VARCHAR(40)  NULL,                    -- nom donné par l'administrateur
    device      ENUM('mobile','tablet','desktop') NOT NULL DEFAULT 'desktop',
    browser     VARCHAR(16)  NULL,
    browser_v   SMALLINT UNSIGNED NULL,
    os          VARCHAR(16)  NULL,
    country     CHAR(2)      NULL,                    -- pays de la dernière connexion (jamais l'IP)
    first_at    DATETIME     NOT NULL,
    last_at     DATETIME     NOT NULL,
    logins      INT UNSIGNED NOT NULL DEFAULT 0,
    requests    INT UNSIGNED NOT NULL DEFAULT 0,
    revoked_at  DATETIME     NULL,                    -- déconnecté à distance : ses sessions sont refusées
    ack_at      DATETIME     NULL,                    -- alerte « nouvel appareil » vue depuis cet appareil jusqu'à cette date
    PRIMARY KEY (id),
    UNIQUE KEY u_token (token_hash),
    KEY k_admin (admin_id, last_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Évolutions du 13/12/2026 (rejouables : IF NOT EXISTS)
-- Vitesse : état au chargement, version du site, élément le plus lent ; retours (compteur local sans identifiant)
ALTER TABLE visits
    ADD COLUMN IF NOT EXISTS load_state  VARCHAR(10)  NULL,                 -- visible | hidden (ouverte en arrière-plan) | prerender
    ADD COLUMN IF NOT EXISTS nav_type    VARCHAR(12)  NULL,                 -- navigate | reload | back_forward
    ADD COLUMN IF NOT EXISTS build       VARCHAR(12)  NULL,                 -- version du site (commit) au moment de la visite
    ADD COLUMN IF NOT EXISTS lcp_el      VARCHAR(96)  NULL,                 -- plus grand élément affiché
    ADD COLUMN IF NOT EXISTS inp_el      VARCHAR(96)  NULL,                 -- élément de l'interaction la plus lente
    ADD COLUMN IF NOT EXISTS inp_ev      VARCHAR(16)  NULL,                 -- pointerdown, click, keydown…
    ADD COLUMN IF NOT EXISTS inp_wait    SMALLINT UNSIGNED NULL,            -- attente avant le code (navigateur occupé)
    ADD COLUMN IF NOT EXISTS inp_code    SMALLINT UNSIGNED NULL,            -- durée des gestionnaires
    ADD COLUMN IF NOT EXISTS inp_paint   SMALLINT UNSIGNED NULL,            -- de la fin du code à l'affichage
    ADD COLUMN IF NOT EXISTS visit_n     SMALLINT UNSIGNED NULL,            -- n-ième visite de ce navigateur (1 = première)
    ADD COLUMN IF NOT EXISTS days_since  SMALLINT UNSIGNED NULL,            -- jours depuis la visite précédente
    ADD COLUMN IF NOT EXISTS same_session TINYINT(1)  NOT NULL DEFAULT 0,   -- rechargement dans les 30 min : même visite
    ADD COLUMN IF NOT EXISTS camp_return TINYINT(1)   NOT NULL DEFAULT 0;   -- candidature retrouvée dans le navigateur (revenu sans le lien)
CREATE INDEX IF NOT EXISTS k_build ON visits (build);
ALTER TABLE admin_devices ADD COLUMN IF NOT EXISTS ack_at DATETIME NULL;

-- Évolutions du 14/12/2026 : réseau du visiteur et détection des robots
-- Réseau d'une adresse IP (DB-IP ASN Lite, CC BY 4.0) : opérateur, entreprise, école, hébergeur
CREATE TABLE IF NOT EXISTS ip4_asn (
    ip_start INT UNSIGNED NOT NULL,
    ip_end   INT UNSIGNED NOT NULL,
    asn      INT UNSIGNED NOT NULL,
    PRIMARY KEY (ip_end)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS ip6_asn (
    ip_start VARBINARY(16) NOT NULL,
    ip_end   VARBINARY(16) NOT NULL,
    asn      INT UNSIGNED  NOT NULL,
    PRIMARY KEY (ip_end)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS asn_names (
    asn  INT UNSIGNED NOT NULL,
    name VARCHAR(120) NOT NULL,
    PRIMARY KEY (asn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Corrections faites dans le tableau de bord (« Orange » est un opérateur, « Acme » une entreprise…)
CREATE TABLE IF NOT EXISTS net_overrides (
    asn        INT UNSIGNED NOT NULL,
    kind       VARCHAR(8)   NOT NULL,
    label      VARCHAR(80)  NULL,
    updated_at DATETIME     NOT NULL,
    PRIMARY KEY (asn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE visits
    ADD COLUMN IF NOT EXISTS net_asn   INT UNSIGNED NULL,                   -- numéro du réseau (l'adresse IP n'est jamais gardée)
    ADD COLUMN IF NOT EXISTS net_org   VARCHAR(80)  NULL,                   -- nom du réseau : « Orange », « Capgemini »…
    ADD COLUMN IF NOT EXISTS net_kind  VARCHAR(8)   NULL,                   -- isp | org | edu | hosting | relay
    ADD COLUMN IF NOT EXISTS screen_h  SMALLINT UNSIGNED NULL,
    ADD COLUMN IF NOT EXISTS human     TINYINT(1)   NULL,                   -- souris, clavier ou toucher utilisé (NULL : ancienne version du suivi)
    ADD COLUMN IF NOT EXISTS input_ms  INT UNSIGNED NULL;                   -- instant de la première action humaine
CREATE INDEX IF NOT EXISTS k_net ON visits (net_asn);
ALTER TABLE campaign_hits
    ADD COLUMN IF NOT EXISTS net_asn   INT UNSIGNED NULL,
    ADD COLUMN IF NOT EXISTS net_org   VARCHAR(80)  NULL,
    ADD COLUMN IF NOT EXISTS net_kind  VARCHAR(8)   NULL;

-- Évolution du 14/12/2026 (référencement) : la page sur laquelle la visite arrive
-- « / », « /en/ », « /projets/<id>/ », « /en/projects/<id>/ » ; NULL avant le 14/12/2026 (alors toujours l'accueil)
ALTER TABLE visits ADD COLUMN IF NOT EXISTS page VARCHAR(40) NULL;
CREATE INDEX IF NOT EXISTS k_page ON visits (page);

-- Liens par défaut : le CV et LinkedIn
INSERT IGNORE INTO campaigns (code, label, channel, created_at) VALUES
    ('cv', 'CV (lien et QR code)', 'cv', '2026-12-12 00:00:00'),
    ('in', 'Profil LinkedIn', 'linkedin', '2026-12-12 00:00:00');

-- Évolutions du 14/12/2026 : une visite peut parcourir plusieurs pages dans le même onglet (une fiche, puis l'accueil)
ALTER TABLE visits
    ADD COLUMN IF NOT EXISTS pages_n   SMALLINT UNSIGNED NOT NULL DEFAULT 0,  -- pages vues (0 : visite d'avant, une seule page)
    ADD COLUMN IF NOT EXISTS last_page VARCHAR(40) NULL;                      -- dernière page vue (page de sortie)
ALTER TABLE events
    ADD COLUMN IF NOT EXISTS page VARCHAR(40) NULL;                           -- page où l'événement a eu lieu

-- Évolution du 16/12/2026 : appareil de confiance du tableau de bord
-- (reprise de session sans mot de passe jusqu'à stay_until, code 2FA non redemandé jusqu'à totp_until)
ALTER TABLE admin_devices ADD COLUMN IF NOT EXISTS stay_until DATETIME NULL,
    ADD COLUMN IF NOT EXISTS totp_until DATETIME NULL;

-- Évolution du 17/12/2026 : preuves contre les robots
-- engine : moteur mesuré par le navigateur (b Chromium, g Firefox, w WebKit), platform : navigator.platform résumé,
-- human_kind : premier vrai geste (souris en plusieurs positions, clic, toucher, clavier, molette)
ALTER TABLE visits ADD COLUMN IF NOT EXISTS engine CHAR(1) NULL,
    ADD COLUMN IF NOT EXISTS platform VARCHAR(4) NULL,
    ADD COLUMN IF NOT EXISTS human_kind VARCHAR(8) NULL;

-- Évolution du 22/12/2026 : onglet « Recherche » (Google Search Console et Bing Webmaster Tools, lus par server/bin/search.php)
-- Aucune donnée de visiteur : des totaux fournis par Google et Bing. type : web, image, video, news, discover, googleNews, ia (aperçus IA)
-- dim : total, country, device, page, query, appearance, branded (ton nom ou non), hour ; position moyenne (1 = premier résultat)
-- Textes en utf8mb4_bin : « bernarde » et « bernardé » sont deux requêtes différentes pour Google
CREATE TABLE IF NOT EXISTS gsc_dims (
    day         DATE NOT NULL,
    type        VARCHAR(12) NOT NULL,
    dim         VARCHAR(12) NOT NULL,
    val         VARCHAR(255) COLLATE utf8mb4_bin NOT NULL DEFAULT '',
    clicks      INT UNSIGNED NOT NULL DEFAULT 0,
    impressions INT UNSIGNED NOT NULL DEFAULT 0,
    position    DECIMAL(7,2) NULL,
    PRIMARY KEY (day, type, dim, val),
    KEY k_dim (type, dim, day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Détail requête × page × pays × appareil (les requêtes rares sont masquées par Google)
CREATE TABLE IF NOT EXISTS gsc_rows (
    day         DATE NOT NULL,
    type        VARCHAR(12) NOT NULL,
    k           BINARY(16) NOT NULL,
    query       VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    page        VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    country     CHAR(2) NOT NULL,
    device      VARCHAR(8) NOT NULL,
    clicks      INT UNSIGNED NOT NULL DEFAULT 0,
    impressions INT UNSIGNED NOT NULL DEFAULT 0,
    position    DECIMAL(7,2) NULL,
    PRIMARY KEY (day, type, k),
    KEY k_query (type, query(60)),
    KEY k_page (type, page(80))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Inspection d'URL : état d'indexation de chaque page (dernier relevé) et historique des changements
CREATE TABLE IF NOT EXISTS gsc_inspect (
    url              VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    checked_at       DATETIME NOT NULL,
    verdict          VARCHAR(24) NULL,
    coverage         VARCHAR(120) NULL,
    robots           VARCHAR(32) NULL,
    indexing         VARCHAR(32) NULL,
    fetch_state      VARCHAR(32) NULL,
    last_crawl       DATETIME NULL,
    crawled_as       VARCHAR(32) NULL,
    google_canonical VARCHAR(255) NULL,
    user_canonical   VARCHAR(255) NULL,
    sitemaps         TEXT NULL,
    referring        TEXT NULL,
    rich             TEXT NULL,
    link             VARCHAR(500) NULL,
    error            VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS gsc_inspect_log (
    url      VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    at       DATETIME NOT NULL,
    verdict  VARCHAR(24) NULL,
    coverage VARCHAR(120) NULL,
    PRIMARY KEY (url, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS gsc_sitemaps (
    path            VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    type            VARCHAR(20) NULL,
    last_submitted  DATETIME NULL,
    last_downloaded DATETIME NULL,
    is_pending      TINYINT NOT NULL DEFAULT 0,
    is_index        TINYINT NOT NULL DEFAULT 0,
    warnings        INT NOT NULL DEFAULT 0,
    errors          INT NOT NULL DEFAULT 0,
    contents        TEXT NULL,
    checked_at      DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Bing : trafic par jour, requêtes et pages par semaine (kind = query | page)
CREATE TABLE IF NOT EXISTS bing_traffic (
    day         DATE NOT NULL PRIMARY KEY,
    clicks      INT UNSIGNED NOT NULL DEFAULT 0,
    impressions INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_stats (
    day           DATE NOT NULL,
    kind          VARCHAR(6) NOT NULL,
    k             BINARY(16) NOT NULL,
    label         VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    clicks        INT UNSIGNED NOT NULL DEFAULT 0,
    impressions   INT UNSIGNED NOT NULL DEFAULT 0,
    avg_imp_pos   DECIMAL(7,2) NULL,
    avg_click_pos DECIMAL(7,2) NULL,
    PRIMARY KEY (day, kind, k)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_query_pages (
    day           DATE NOT NULL,
    k             BINARY(16) NOT NULL,
    query         VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    page          VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    clicks        INT UNSIGNED NOT NULL DEFAULT 0,
    impressions   INT UNSIGNED NOT NULL DEFAULT 0,
    avg_imp_pos   DECIMAL(7,2) NULL,
    avg_click_pos DECIMAL(7,2) NULL,
    PRIMARY KEY (day, k)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_crawl (
    day            DATE NOT NULL PRIMARY KEY,
    crawled        INT NOT NULL DEFAULT 0,
    in_index       INT NOT NULL DEFAULT 0,
    in_links       INT NOT NULL DEFAULT 0,
    errors         INT NOT NULL DEFAULT 0,
    code2xx        INT NOT NULL DEFAULT 0,
    code301        INT NOT NULL DEFAULT 0,
    code302        INT NOT NULL DEFAULT 0,
    code4xx        INT NOT NULL DEFAULT 0,
    code5xx        INT NOT NULL DEFAULT 0,
    blocked_robots INT NOT NULL DEFAULT 0,
    timeouts       INT NOT NULL DEFAULT 0,
    dns_failures   INT NOT NULL DEFAULT 0,
    malware        INT NOT NULL DEFAULT 0,
    other_codes    INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_issues (
    url       VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    http_code INT NOT NULL DEFAULT 0,
    issues    INT NOT NULL DEFAULT 0,   -- drapeaux : 1 = 301, 2 = 302, 4 = 4xx, 8 = 5xx, 16 = bloquée par robots.txt, 32 = logiciel malveillant, 64 = page importante bloquée, 128 = DNS, 256 = délai dépassé
    in_links  INT NOT NULL DEFAULT 0,
    seen_at   DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_links (
    url     VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    n       INT NOT NULL DEFAULT 0,
    seen_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_backlinks (
    k          BINARY(16) NOT NULL PRIMARY KEY,
    target     VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    source     VARCHAR(500) COLLATE utf8mb4_bin NOT NULL,
    anchor     VARCHAR(255) NULL,
    first_seen DATETIME NOT NULL,
    last_seen  DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_urls (
    url          VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    http_status  INT NULL,
    discovered   DATETIME NULL,
    last_crawled DATETIME NULL,
    size         INT NOT NULL DEFAULT 0,
    anchors      INT NOT NULL DEFAULT 0,
    is_page      TINYINT NOT NULL DEFAULT 0,
    children     INT NOT NULL DEFAULT 0,
    clicks       INT NOT NULL DEFAULT 0,
    impressions  INT NOT NULL DEFAULT 0,
    checked_at   DATETIME NOT NULL,
    error        VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS bing_feeds (
    url          VARCHAR(255) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
    type         VARCHAR(30) NULL,
    status       VARCHAR(30) NULL,
    submitted    DATETIME NULL,
    last_crawled DATETIME NULL,
    url_count    INT NOT NULL DEFAULT 0,
    size         INT NOT NULL DEFAULT 0,
    compressed   TINYINT NOT NULL DEFAULT 0,
    checked_at   DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Volume de recherche sur Bing (toutes les recherches, par semaine), même quand le site n'apparaît pas
CREATE TABLE IF NOT EXISTS bing_keywords (
    day         DATE NOT NULL,
    k           BINARY(16) NOT NULL,
    query       VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
    impressions BIGINT NOT NULL DEFAULT 0,
    broad       BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (day, k)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- État des connexions (dernier passage, erreurs, droits, quotas) : JSON
CREATE TABLE IF NOT EXISTS search_meta (
    k  VARCHAR(40) NOT NULL PRIMARY KEY,
    v  MEDIUMTEXT NULL,
    at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
