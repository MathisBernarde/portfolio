/* ==========================================================================
   Pages pour les moteurs de recherche, générées depuis les données du site.
   Depuis la racine du dépôt :  node tools/build-seo.mjs
   (à relancer après toute modification de index.html, i18n.js, projects.js
   ou projects.en.js : les tests le rappellent si on oublie)

   Produit :
     - index.html         : seulement le bloc <!-- seo:debut --> … <!-- seo:fin --> du <head>
     - en/index.html      : la page d'accueil en anglais, écrite en HTML (lisible sans JavaScript)
     - projets/<id>/      : une page par projet, en français
     - en/projects/<id>/  : la même page en anglais
     - sitemap.xml        : toutes ces adresses, avec la date de leur dernier vrai changement
   tools/seo-state.json garde l'empreinte de chaque page : la date « lastmod » ne bouge que
   si le contenu de la page a changé.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://mathis-bernarde.fr';
const GITHUB = 'https://github.com/MathisBernarde';
const LINKEDIN = 'https://www.linkedin.com/in/mathis-bernard%C3%A9-97b712354/';
const NAME = 'Mathis Bernardé';
const BLOCK = /<!-- seo:debut -->[\s\S]*?<!-- seo:fin -->/;

const read = (f) => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const write = (f, s) => { mkdirSync(dirname(join(ROOT, f)), { recursive: true }); writeFileSync(join(ROOT, f), s); };
const sha = (s) => createHash('sha256').update(s).digest('hex');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // AAAA-MM-JJ

/* ------------------------------------------------------------ Données du site */
// Articles : tools/articles/<adresse>.fr.html et .en.html (en-tête title, description, date, read, puis le corps HTML)
const ART_DIR = 'tools/articles';
const ART_FILES = existsSync(join(ROOT, ART_DIR)) ? readdirSync(join(ROOT, ART_DIR)).filter((f) => /^[a-z0-9-]{2,26}\.(fr|en)\.html$/.test(f)).sort() : [];
const SOURCES = ['index.html', 'i18n.js', 'projects.js', 'projects.en.js', 'tools/build-seo.mjs', ...ART_FILES.map((f) => `${ART_DIR}/${f}`)];
const ctx = vm.createContext({});
vm.runInContext(['projects.js', 'projects.en.js', 'i18n.js'].map(read).join('\n;\n')
    + '\n;globalThis.__D = { PROJECTS, CATS, CATS_EN, PROJECTS_EN, SKILLS, SKILLS_EN, EN, T };', ctx);
const { PROJECTS, CATS, CATS_EN, PROJECTS_EN, SKILLS, SKILLS_EN, EN, T } = ctx.__D;

// Empreinte des sources (même calcul dans server/tests/run.php, qui signale des pages périmées)
const sourcesHash = sha(SOURCES.map((f) => (f === 'index.html' ? read(f).replace(BLOCK, '') : read(f))).join('\0'));

/* Projet dans une langue (même fusion que L() dans app.js) */
function loc(p, lang) {
    if (lang !== 'en') return p;
    const e = PROJECTS_EN[p.id] || {};
    return {
        ...p, ...e,
        status: { ...p.status, ...(e.status || {}) },
        cover: { ...p.cover, ...(e.cover || {}) },
        links: (p.links || []).map((l, i) => ({ ...l, label: (e.links && e.links[i]) || l.label })),
    };
}

const URLS = {
    home: { fr: '/', en: '/en/' },
    articles: { fr: '/articles/', en: '/en/articles/' },
    article: (slug) => ({ fr: `/articles/${slug}/`, en: `/en/articles/${slug}/` }),
    project: (id) => ({ fr: `/projets/${id}/`, en: `/en/projects/${id}/` }),
};
const OG = {
    home: (lang) => `/assets/img/og/accueil-${lang}.png`,
    project: (id, lang) => `/assets/img/og/${id}${lang === 'en' ? '-en' : ''}.png`,
};

const UI = {
    fr: {
        locale: 'fr_FR', inLang: 'fr-FR', other: 'en', otherLabel: 'Read in English', otherShort: 'EN',
        job: 'Développeur full-stack', skip: 'Aller au contenu', home: 'Accueil', all: '← Tous les projets',
        crumbs: 'Fil d\'Ariane', projects: 'Projets', open: 'Ouvrir dans le portfolio →', contact: 'Me contacter',
        footer: 'Sans framework, sans template.', privacy: 'Confidentialité', legal: 'Mentions légales',
        articles: 'Articles', allArticles: '← Tous les articles', minutes: (n) => `${n} min de lecture`, dateLocale: 'fr-FR',
        articlesTitle: 'Articles · Mathis Bernardé', articlesH1: 'Ce que j\'apprends en construisant',
        articlesDesc: 'Articles de Mathis Bernardé, développeur full-stack : serveur, sécurité, mesure d\'audience. Des chiffres mesurés sur ses propres projets.', ogHome: 'Mathis Bernardé, développeur full-stack',
        ogProject: (n) => `${n}, un projet de Mathis Bernardé`, school: 'ESILV',
    },
    en: {
        locale: 'en_GB', inLang: 'en', other: 'fr', otherLabel: 'Lire en français', otherShort: 'FR',
        job: 'Full-stack developer', skip: 'Skip to content', home: 'Home', all: '← All projects',
        crumbs: 'Breadcrumb', projects: 'Projects', open: 'Open in the portfolio →', contact: 'Get in touch',
        footer: 'No framework, no template.', privacy: 'Privacy', legal: 'Legal notice',
        articles: 'Articles', allArticles: '← All articles', minutes: (n) => `${n} min read`, dateLocale: 'en-GB',
        articlesTitle: 'Articles · Mathis Bernardé', articlesH1: 'What I learn by building',
        articlesDesc: 'Articles by Mathis Bernardé, full-stack developer: servers, security, analytics. Figures measured on his own projects.', ogHome: 'Mathis Bernardé, full-stack developer',
        ogProject: (n) => `${n}, a project by Mathis Bernardé`, school: 'ESILV',
    },
};

/* Description courte : coupée au dernier mot avant 158 caractères */
function clip(s, max = 158) {
    s = String(s).replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    return s.slice(0, s.lastIndexOf(' ', max - 1)).replace(/[\s,;:.]+$/, '') + '…';
}
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

/* Balises communes du <head> : titre, description, adresse canonique, langues, aperçu de partage */
function headMeta({ lang, title, desc, path, alt, image, imageAlt, type = 'website', ld }) {
    const u = UI[lang];
    return `<!-- seo:debut -->
    <!-- Généré par tools/build-seo.mjs : ne pas modifier à la main -->
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(desc)}">
    <link rel="canonical" href="${SITE}${path}">
    <link rel="alternate" hreflang="fr" href="${SITE}${lang === 'fr' ? path : alt}">
    <link rel="alternate" hreflang="en" href="${SITE}${lang === 'en' ? path : alt}">
    <link rel="alternate" hreflang="x-default" href="${SITE}${lang === 'fr' ? path : alt}">
    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="${NAME}">
    <meta property="og:locale" content="${u.locale}">
    <meta property="og:locale:alternate" content="${UI[u.other].locale}">
    <meta property="og:url" content="${SITE}${path}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(desc)}">
    <meta property="og:image" content="${SITE}${image}">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${esc(imageAlt)}">
    <meta name="twitter:card" content="summary_large_image">
    ${jsonLd(ld)}
    <!-- seo:fin -->`;
}

/* La personne, décrite une fois et citée partout par son identifiant */
function person(lang) {
    return {
        '@type': 'Person', '@id': `${SITE}/#mathis`, name: NAME, alternateName: 'Mathis Bernarde',
        url: `${SITE}/`, image: `${SITE}/assets/img/profile.webp`, jobTitle: UI[lang].job,
        description: T[lang].desc,
        affiliation: { '@type': 'CollegeOrUniversity', name: UI[lang].school, url: 'https://www.esilv.fr/' },
        knowsAbout: lang === 'en' ? SKILLS_EN : SKILLS.map((s) => s[0]),
        sameAs: [GITHUB, LINKEDIN],
    };
}

/* ------------------------------------------------------------ Accueil */
function homeHead(lang) {
    const path = URLS.home[lang];
    return headMeta({
        lang, path, alt: URLS.home[UI[lang].other], title: T[lang].title, desc: T[lang].desc,
        image: OG.home(lang), imageAlt: UI[lang].ogHome, type: 'profile',
        ld: {
            '@context': 'https://schema.org',
            '@graph': [
                { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: NAME, inLanguage: ['fr-FR', 'en'], publisher: { '@id': `${SITE}/#mathis` } },
                {
                    '@type': 'ProfilePage', '@id': `${SITE}${path}#page`, url: `${SITE}${path}`, name: T[lang].title,
                    inLanguage: UI[lang].inLang, isPartOf: { '@id': `${SITE}/#site` }, mainEntity: { '@id': `${SITE}/#mathis` },
                    dateModified: '__LASTMOD__',
                },
                person(lang),
            ],
        },
    });
}

/* Remplace le contenu de chaque élément data-i18n par sa version anglaise (comme applyStatic dans app.js) */
function translate(html) {
    let out = '', pos = 0;
    const open = /<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
    let m;
    while ((m = open.exec(html))) {
        let tag = m[0];
        const name = m[1], attrs = m[2];
        // Attributs traduits : data-i18n-attr="placeholder:ph_name;aria-label:close"
        const am = attrs.match(/\sdata-i18n-attr="([^"]+)"/);
        if (am) {
            for (const pair of am[1].split(';')) {
                const [attr, key] = pair.split(':');
                if (EN[key] == null) continue;
                const re = new RegExp(`(\\s${attr}=")[^"]*(")`);
                tag = re.test(tag) ? tag.replace(re, `$1${esc(EN[key])}$2`) : tag.replace(/\s*(\/?)>$/, ` ${attr}="${esc(EN[key])}"$1>`);
            }
        }
        out += html.slice(pos, m.index) + tag;
        pos = m.index + m[0].length;
        const km = attrs.match(/\sdata-i18n="([^"]+)"/);
        if (!km || EN[km[1]] == null) continue;
        // Balise fermante correspondante, en comptant les balises du même nom imbriquées
        const scan = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
        scan.lastIndex = pos;
        let depth = 1, s;
        while (depth && (s = scan.exec(html))) depth += s[1] ? -1 : 1;
        if (depth) throw new Error(`balise <${name} data-i18n="${km[1]}"> non fermée`);
        out += EN[km[1]];
        pos = s.index;
        open.lastIndex = pos;
    }
    return out + html.slice(pos);
}

function homeEn(indexHtml) {
    let html = indexHtml.replace(BLOCK, homeHead('en'));
    html = html.replace(/<html lang="fr">/, '<html lang="en" data-page="en">');
    const [head, body] = html.split(/(?=<body)/);
    html = head + translate(body);
    // Chemins relatifs → absolus : la page vit dans /en/ (et la CSP interdit <base>)
    html = html.replace(/(\s(?:src|href|poster)=")(?!https?:|\/|#|mailto:|data:|tel:)([^"]+")/g, '$1/$2');
    // Bouton de langue actif : EN (sans attendre le JavaScript)
    html = html.replace('class="lang__btn is-on" href="/" hreflang="fr" data-lang="fr" aria-current="true"', 'class="lang__btn" href="/" hreflang="fr" data-lang="fr"')
        .replace('class="lang__btn" href="/en/" hreflang="en" data-lang="en"', 'class="lang__btn is-on" href="/en/" hreflang="en" data-lang="en" aria-current="true"')
        .replace('<div class="lang" ', '<div class="lang" data-active="en" ');
    // Les articles ont leur version anglaise
    html = html.replace(/href="\/articles\//g, 'href="/en/articles/');
    return html.replace('<body', '<!-- Page générée par tools/build-seo.mjs depuis index.html et i18n.js : ne pas modifier à la main -->\n<body');
}

/* ------------------------------------------------------------ Pages projet */
function statusHTML(s) {
    const dot = { live: 'dot--live', wip: 'dot--wip', private: 'dot--private', done: '' }[s.kind];
    return `<span class="status">${dot ? `<span class="dot ${dot}" aria-hidden="true"></span>` : ''}${esc(s.label)}</span>`;
}

function videoHTML(p, tt) {
    const v = p.video;
    if (!v) return '';
    let screen;
    if (v.embed) {
        screen = `<iframe src="${esc(v.embed)}" title="${esc(tt.videoLabel(p.name))}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    } else if (v.src) {
        const type = v.src.endsWith('.webm') ? 'video/webm' : 'video/mp4';
        screen = `<video controls playsinline preload="metadata"${v.poster ? ` poster="/${esc(v.poster.replace(/^\//, ''))}"` : ''} aria-label="${esc(tt.videoLabel(p.name))}"><source src="/${esc(v.src.replace(/^\//, ''))}" type="${type}"></video>`;
    } else return '';
    return `<figure class="vid"><div class="vid__chrome" aria-hidden="true"><i></i><i></i><i></i><span class="mono">${esc(p.name)} — ${tt.videoTitle}</span></div><div class="vid__screen">${screen}</div></figure>`;
}

function projectPage(raw, i, lang) {
    const p = loc(raw, lang), u = UI[lang], tt = T[lang];
    const cats = lang === 'en' ? CATS_EN : CATS;
    const urls = URLS.project(p.id);
    const path = urls[lang], home = URLS.home[lang];
    const prev = loc(PROJECTS[(i - 1 + PROJECTS.length) % PROJECTS.length], lang);
    const next = loc(PROJECTS[(i + 1) % PROJECTS.length], lang);
    const title = `${p.name} — ${cats[p.cat]} · ${NAME}`;
    const desc = clip(p.tagline || p.pitch);
    const repo = (p.links || []).find((l) => l.url.startsWith('https://github.com/'));
    const list = (arr) => arr.map((x) => `<li>${esc(x)}</li>`).join('');
    const links = (p.links || []).map((l) => `<a class="btn btn--line" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('');

    const ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': repo ? 'SoftwareSourceCode' : 'CreativeWork', '@id': `${SITE}${path}#projet`,
                name: p.name, description: p.tagline || p.pitch, url: `${SITE}${path}`, inLanguage: u.inLang,
                image: `${SITE}${OG.project(p.id, lang)}`, author: { '@id': `${SITE}/#mathis` }, keywords: p.stack.join(', '),
                ...(/^\d{4}$/.test(p.year) ? { dateCreated: p.year } : {}),
                ...(repo ? { codeRepository: repo.url } : {}),
            },
            {
                '@type': 'WebPage', '@id': `${SITE}${path}`, url: `${SITE}${path}`, name: title, inLanguage: u.inLang,
                isPartOf: { '@id': `${SITE}/#site` }, mainEntity: { '@id': `${SITE}${path}#projet` },
                breadcrumb: { '@id': `${SITE}${path}#ariane` }, dateModified: '__LASTMOD__',
            },
            {
                '@type': 'BreadcrumbList', '@id': `${SITE}${path}#ariane`,
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: NAME, item: `${SITE}${home}` },
                    { '@type': 'ListItem', position: 2, name: p.name, item: `${SITE}${path}` },
                ],
            },
            { '@type': 'Person', '@id': `${SITE}/#mathis`, name: NAME, url: `${SITE}/`, sameAs: [GITHUB, LINKEDIN] },
        ],
    };

    return `<!DOCTYPE html>
<!-- Page générée par tools/build-seo.mjs depuis projects.js${lang === 'en' ? ' et projects.en.js' : ''} : ne pas modifier à la main -->
<html lang="${lang === 'en' ? 'en' : 'fr'}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    ${headMeta({ lang, path, alt: urls[u.other], title, desc, image: OG.project(p.id, lang), imageAlt: u.ogProject(p.name), type: 'article', ld })}
    <meta name="theme-color" content="#2430E6">
    <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
    <link rel="alternate icon" href="/assets/img/favicon-32.png" type="image/png">
    <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
    <link rel="preload" href="/assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/assets/fonts/geist-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/style.css">
    <link rel="stylesheet" href="/assets/css/fiche.css">
    <script src="/stats.js" defer></script>
</head>
<body class="fiche-page">
    <a class="skip" href="#fiche">${u.skip}</a>
    <header class="fbar">
        <a class="brand" href="${home}">${NAME}</a>
        <nav class="fbar__nav mono" aria-label="${esc(u.projects)}">
            <a href="${home}#projets">${u.all}</a>
            <a class="fbar__lang" href="${urls[u.other]}" hreflang="${u.other}" lang="${u.other}" title="${esc(u.otherLabel)}">${u.otherShort}</a>
        </nav>
    </header>

    <main id="fiche">
        <header class="fhero" style="--c-bg:${esc(p.cover.bg)};--c-fg:${esc(p.cover.fg)}">
            <div class="fhero__in">
                <nav class="crumbs mono" aria-label="${esc(u.crumbs)}">
                    <a href="${home}">${u.home}</a><span aria-hidden="true">/</span><a href="${home}#projets">${u.projects}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(p.name)}</span>
                </nav>
                <h1>${esc(p.name)}</h1>
                <p class="sheet__kicker mono"><span>${cats[p.cat]}</span><span>${esc(p.year)}</span>${statusHTML(p.status)}</p>
                <p class="fhero__tagline">${esc(p.tagline || p.pitch)}</p>
            </div>
            <span class="fhero__sig"${p.cover.mono ? ' data-mono' : ''} aria-hidden="true" data-sig="${esc(p.cover.sig)}"></span>
        </header>
        <article class="sheet sheet--page">
        <div class="sheet__inner">
            ${videoHTML(p, tt)}
            ${p.metrics ? `<dl class="sheet__metrics">${p.metrics.map((m) => `<div><dt class="mono">${esc(m.l)}</dt><dd>${esc(m.n)}</dd></div>`).join('')}</dl>` : ''}
            ${p.role ? `<p class="sheet__role"><span class="mono">${tt.role}</span><span>${esc(p.role)}</span></p>` : ''}${p.quote ? `<figure class="sheet__quote"><blockquote><p>${esc(p.quote.text)}</p></blockquote><figcaption class="mono">${esc(p.quote.who)}</figcaption></figure>` : ''}
            <div class="sheet__duo">
                <section><h2 class="mono">${tt.need}</h2><p>${esc(p.need)}</p></section>
                <section><h2 class="mono">${tt.delivered}</h2><p>${esc(p.delivered)}</p></section>
            </div>
            <section class="sheet__value"><h2 class="mono">${tt.value}</h2><ul>${list(p.value)}</ul></section>
            <section>
                <h2 class="mono">${tt.tech}</h2>
                <div class="sheet__tech">${p.tech.map((g) => `<article><h3>${esc(g.t)}</h3><ul>${list(g.items)}</ul></article>`).join('')}</div>
            </section>
            <section><h2 class="mono">${tt.stack}</h2><ul class="tags tags--lg">${list(p.stack)}</ul></section>
            <footer class="sheet__cta">
                <div class="sheet__actions">
                    <a class="btn btn--blue" href="${home}#parler-${p.id}">${tt.talk}</a>
                    ${links}
                    ${links ? '' : `<span class="mono sheet__priv">${tt.privateCode}</span>`}
                    <a class="btn btn--line" href="${home}#projet-${p.id}">${u.open}</a>
                </div>
                <nav class="sheet__nav" aria-label="${esc(tt.others)}">
                    <a href="${URLS.project(prev.id)[lang]}"><span class="mono">${tt.prev}</span>${esc(prev.name)}</a>
                    <a href="${URLS.project(next.id)[lang]}"><span class="mono">${tt.next}</span>${esc(next.name)}</a>
                </nav>
            </footer>
        </div>
        </article>
    </main>

    ${footer(lang)}
</body>
</html>
`;
}

/* Pied de page des pages générées (fiches et articles) */
function footer(lang) {
    const u = UI[lang], home = URLS.home[lang];
    return `<footer class="footer mono" data-theme="ink">
        <span>© ${today.slice(0, 4)} ${NAME}</span>
        <span>${u.footer}</span>
        <span class="footer__links"><a href="${GITHUB}" target="_blank" rel="noopener noreferrer">GitHub ↗</a> <a href="${LINKEDIN}" target="_blank" rel="noopener noreferrer">LinkedIn ↗</a> <a href="${URLS.articles[lang]}">${u.articles}</a> <a href="${home}#contact">${u.contact}</a> <a href="${home}#confidentialite">${u.privacy}</a> <a href="${home}#mentions-legales">${u.legal}</a></span>
    </footer>`;
}

/* ------------------------------------------------------------ Articles */
function parseArticle(f) {
    const raw = read(`${ART_DIR}/${f}`);
    const m = raw.match(/^<!--\n([\s\S]*?)\n-->\n/);
    if (!m) throw new Error(`${f} : en-tête <!-- title, description, date, read --> introuvable`);
    const meta = Object.fromEntries(m[1].split('\n').filter((l) => l.includes(':')).map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
    for (const k of ['title', 'description', 'date', 'read']) if (!meta[k]) throw new Error(`${f} : « ${k} » manquant`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) throw new Error(`${f} : date au format AAAA-MM-JJ`);
    return { ...meta, body: raw.slice(m[0].length).trim() };
}
const ARTICLES = [...new Set(ART_FILES.map((f) => f.split('.')[0]))].map((slug) => {
    if (!ART_FILES.includes(`${slug}.fr.html`) || !ART_FILES.includes(`${slug}.en.html`)) throw new Error(`article ${slug} : il faut ${slug}.fr.html et ${slug}.en.html`);
    return { slug, fr: parseArticle(`${slug}.fr.html`), en: parseArticle(`${slug}.en.html`) };
}).sort((a, b) => b.fr.date.localeCompare(a.fr.date) || a.slug.localeCompare(b.slug));

const longDate = (d, lang) => new Date(d + 'T12:00:00Z').toLocaleDateString(UI[lang].dateLocale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

function pageShell(lang, { path, alt, title, desc, ld, back, type = 'article' }, main) {
    const u = UI[lang];
    return `<!DOCTYPE html>
<!-- Page générée par tools/build-seo.mjs depuis tools/articles : ne pas modifier à la main -->
<html lang="${lang === 'en' ? 'en' : 'fr'}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    ${headMeta({ lang, path, alt, title, desc, image: OG.home(lang), imageAlt: u.ogHome, type, ld })}
    <meta name="theme-color" content="#2430E6">
    <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
    <link rel="alternate icon" href="/assets/img/favicon-32.png" type="image/png">
    <link rel="apple-touch-icon" href="/assets/img/apple-touch-icon.png">
    <link rel="preload" href="/assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="/assets/fonts/geist-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/style.css">
    <link rel="stylesheet" href="/assets/css/fiche.css">
    <link rel="stylesheet" href="/assets/css/article.css">
    <script src="/stats.js" defer></script>
</head>
<body class="fiche-page">
    <a class="skip" href="#article">${u.skip}</a>
    <header class="fbar">
        <a class="brand" href="${URLS.home[lang]}">${NAME}</a>
        <nav class="fbar__nav mono" aria-label="${esc(u.articles)}">
            <a href="${back[0]}">${back[1]}</a>
            <a class="fbar__lang" href="${alt}" hreflang="${u.other}" lang="${u.other}" title="${esc(u.otherLabel)}">${u.otherShort}</a>
        </nav>
    </header>
    <main id="article">
${main}
    </main>
    ${footer(lang)}
</body>
</html>
`;
}

function articlePage(a, lang) {
    const u = UI[lang], x = a[lang], urls = URLS.article(a.slug), path = urls[lang];
    const ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'BlogPosting', '@id': `${SITE}${path}#article`, headline: x.title, description: x.description, url: `${SITE}${path}`,
                inLanguage: u.inLang, datePublished: isoDateTime(x.date), dateModified: '__LASTMOD__', image: `${SITE}${OG.home(lang)}`,
                author: { '@id': `${SITE}/#mathis` }, publisher: { '@id': `${SITE}/#mathis` }, mainEntityOfPage: { '@id': `${SITE}${path}` },
            },
            { '@type': 'WebPage', '@id': `${SITE}${path}`, url: `${SITE}${path}`, name: x.title, inLanguage: u.inLang, isPartOf: { '@id': `${SITE}/#site` } },
            { '@type': 'Person', '@id': `${SITE}/#mathis`, name: NAME, url: `${SITE}/`, sameAs: [GITHUB, LINKEDIN] },
        ],
    };
    return pageShell(lang, { path, alt: urls[u.other], title: `${x.title} · ${NAME}`, desc: clip(x.description), ld, back: [URLS.articles[lang], u.allArticles] },
        `        <article class="post">
            <p class="post__meta mono">${u.articles} · <time datetime="${x.date}">${longDate(x.date, lang)}</time> · ${u.minutes(x.read)}</p>
            <h1>${esc(x.title)}</h1>
${x.body}
        </article>`);
}

function articlesIndex(lang) {
    const u = UI[lang], path = URLS.articles[lang];
    const ld = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'Blog', '@id': `${SITE}${path}#blog`, name: u.articlesTitle, description: u.articlesDesc, url: `${SITE}${path}`, inLanguage: u.inLang,
                author: { '@id': `${SITE}/#mathis` }, dateModified: '__LASTMOD__',
                blogPost: ARTICLES.map((a) => ({ '@type': 'BlogPosting', headline: a[lang].title, url: `${SITE}${URLS.article(a.slug)[lang]}`, datePublished: isoDateTime(a[lang].date) })),
            },
            { '@type': 'Person', '@id': `${SITE}/#mathis`, name: NAME, url: `${SITE}/`, sameAs: [GITHUB, LINKEDIN] },
        ],
    };
    const items = ARTICLES.map((a) => {
        const x = a[lang];
        return `                <li><a href="${URLS.article(a.slug)[lang]}">
                    <span class="post__meta mono"><time datetime="${x.date}">${longDate(x.date, lang)}</time> · ${u.minutes(x.read)}</span>
                    <strong>${esc(x.title)}</strong>
                    <span class="alist__desc">${esc(x.description)}</span>
                </a></li>`;
    }).join('\n');
    return pageShell(lang, { path, alt: URLS.articles[u.other], title: u.articlesTitle, desc: clip(u.articlesDesc), ld, back: [URLS.home[lang], `← ${u.home}`], type: 'website' },
        `        <section class="post">
            <p class="post__meta mono">${u.articles}</p>
            <h1>${esc(u.articlesH1)}</h1>
            <ul class="alist">
${items}
            </ul>
        </section>`);
}

/* ------------------------------------------------------------ Assemblage */
const statePath = 'tools/seo-state.json';
const state = existsSync(join(ROOT, statePath)) ? JSON.parse(read(statePath)) : {};
const nextState = {};
const data = ['i18n.js', 'projects.js', 'projects.en.js'].map(read).join('\0');

/* Date et heure ISO 8601 avec fuseau, exigées par Google dans les données structurées (une date seule est refusée) */
const isoDateTime = (d) => `${d}T12:00:00+01:00`;

/* Date de dernière modification : celle d'avant, sauf si le contenu a changé */
function stamp(path, html, extra = '') {
    const h = sha(html + '\0' + extra);
    const d = state[path] && state[path].h === h ? state[path].d : today;
    nextState[path] = { h, d };
    return html.replace(/__LASTMOD__/g, isoDateTime(d));
}

const pages = []; // [chemin public, fichier]
let index = read('index.html');
if (!BLOCK.test(index)) throw new Error('index.html : bloc <!-- seo:debut --> … <!-- seo:fin --> introuvable');

// Accueil FR : seul le bloc du <head> est réécrit
index = stamp('/', index.replace(BLOCK, homeHead('fr')), data);
write('index.html', index);
pages.push('/');

// Accueil EN
write('en/index.html', stamp('/en/', homeEn(index), data));
pages.push('/en/');

// Pages projet (les dossiers de projets disparus sont supprimés)
for (const dir of ['projets', 'en/projects']) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const id of readdirSync(join(ROOT, dir))) if (!PROJECTS.some((p) => p.id === id)) rmSync(join(ROOT, dir, id), { recursive: true });
}
PROJECTS.forEach((p, i) => {
    for (const lang of ['fr', 'en']) {
        const path = URLS.project(p.id)[lang];
        write(path.slice(1) + 'index.html', stamp(path, projectPage(p, i, lang)));
        pages.push(path);
    }
});

// Articles (les dossiers d'articles disparus sont supprimés)
for (const dir of ['articles', 'en/articles']) {
    if (!existsSync(join(ROOT, dir))) continue;
    for (const slug of readdirSync(join(ROOT, dir))) if (slug !== 'index.html' && !ARTICLES.some((a) => a.slug === slug)) rmSync(join(ROOT, dir, slug), { recursive: true });
}
if (ARTICLES.length) {
    for (const lang of ['fr', 'en']) {
        const path = URLS.articles[lang];
        write(path.slice(1) + 'index.html', stamp(path, articlesIndex(lang)));
        pages.push(path);
    }
    for (const a of ARTICLES) for (const lang of ['fr', 'en']) {
        const path = URLS.article(a.slug)[lang];
        write(path.slice(1) + 'index.html', stamp(path, articlePage(a, lang)));
        pages.push(path);
    }
}

// Plan du site
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Généré par tools/build-seo.mjs : ne pas modifier à la main -->
<!-- sources: ${sourcesHash} -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${nextState[p].d}</lastmod></url>`).join('\n')}
</urlset>
`;
write('sitemap.xml', sitemap);
write(statePath, JSON.stringify(nextState, null, 1) + '\n');

// Images de partage manquantes : à produire avec tools/og-images.mjs
const missing = [OG.home('fr'), OG.home('en'), ...PROJECTS.flatMap((p) => [OG.project(p.id, 'fr'), OG.project(p.id, 'en')])].filter((f) => !existsSync(join(ROOT, f)));
console.log(`${pages.length} pages, plan du site écrit (sources ${sourcesHash.slice(0, 12)}).`);
if (missing.length) console.log(`Images de partage manquantes (${missing.length}) : lancer node tools/og-images.mjs`);
