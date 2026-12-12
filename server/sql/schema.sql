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

-- Liens courts par candidature / support (mathis-bernarde.duckdns.org/k7f2)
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

-- Liens par défaut : le CV et LinkedIn
INSERT IGNORE INTO campaigns (code, label, channel, created_at) VALUES
    ('cv', 'CV (lien et QR code)', 'cv', '2026-12-12 00:00:00'),
    ('in', 'Profil LinkedIn', 'linkedin', '2026-12-12 00:00:00');
