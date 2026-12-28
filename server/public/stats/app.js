/* ==========================================================================
   Tableau de bord des statistiques du portfolio — page unique, sans dépendance
   Données : /stats/api/<nom>. Noms des projets : /projects.js (le même que le site).
   CSP stricte : aucun style en ligne dans le HTML ; les largeurs et couleurs
   sont posées en JavaScript après chaque rendu (data-w, data-bg).
   ========================================================================== */
(function () {
    'use strict';

    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
    const app = $('#app');
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const nf = new Intl.NumberFormat('fr-FR');
    const n = (x) => (x == null ? '—' : nf.format(Math.round(x)));
    const pc = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
    const pcs = (a, b) => (b ? `${String(pc(a, b)).replace('.', ',')} %` : '—');
    const dur = (ms) => {
        if (ms == null) return '—';
        const s = Math.round(ms / 1000);
        if (s < 60) return `${s} s`;
        const m = Math.floor(s / 60), r = s % 60;
        if (m < 60) return r ? `${m} min ${r} s` : `${m} min`;
        return `${Math.floor(m / 60)} h ${m % 60} min`;
    };
    const ago = (d) => {
        if (!d) return '—';
        const s = Math.round((Date.now() - new Date(d.replace(' ', 'T')).getTime()) / 1000);
        if (s < 60) return `il y a ${Math.max(s, 0)} s`;
        if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
        if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
        const j = Math.floor(s / 86400);
        return j < 31 ? `il y a ${j} j` : new Date(d.replace(' ', 'T')).toLocaleDateString('fr-FR');
    };
    const dt = (d) => (d ? new Date(d.replace(' ', 'T')).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
    const day = (d) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const regionName = (() => { try { const r = new Intl.DisplayNames(['fr'], { type: 'region' }); return (c) => (c && c !== '??' ? r.of(c) : 'Inconnu'); } catch { return (c) => c; } })();
    const langName = (() => { try { const r = new Intl.DisplayNames(['fr'], { type: 'language' }); return (c) => (c && c !== '??' ? r.of(c) : 'Inconnue'); } catch { return (c) => c; } })();
    /* Icônes Lucide (sprite /stats/icons.svg, même version que la page) */
    const V = document.body.dataset.v || '';
    const ic = (name, cls = '') => `<svg class="i${cls ? ' ' + cls : ''}" aria-hidden="true"><use href="/stats/icons.svg?v=${V}#i-${name}"/></svg>`;
    /* Pays : code ISO dans une pastille (plus d'emoji drapeau) */
    const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? `<span class="cc" title="${esc(regionName(cc))}">${cc}</span>` : `<span class="cc cc--none" title="Pays inconnu">${ic('globe')}</span>`);
    const DEV_IC = { desktop: 'monitor', mobile: 'smartphone', tablet: 'tablet' };
    const devName = (d) => ({ desktop: 'Ordinateur', mobile: 'Mobile', tablet: 'Tablette' }[d] || d || '?');
    const devIc = (d) => `${ic(DEV_IC[d] || 'monitor')} ${esc(devName(d))}`;
    /* Réseau du visiteur (d'après l'adresse IP, jamais gardée) */
    const NET = {
        org: ['Organisation', 'building-2', 'réseau propre à une entreprise ou une administration'],
        edu: ['École', 'graduation-cap', 'école, université, réseau de la recherche'],
        isp: ['Opérateur', 'wifi', 'box ou forfait grand public : ne dit rien de la personne'],
        hosting: ['Hébergeur', 'server', 'serveur loué (AWS, OVH…) : presque toujours un robot'],
        relay: ['Relais', 'shield', 'relais de confidentialité (iCloud Private Relay) ou proxy d\'entreprise'],
    };
    const netChip = (org, kind) => (org ? `<span class="chip${kind === 'org' || kind === 'edu' ? ' chip--blue' : ''}" title="${esc((NET[kind] || ['Réseau'])[0])}">${ic((NET[kind] || [0, 'network'])[1])} ${esc(org)}</span>` : '');
    const noInput = (v) => v.human != null && +v.human === 0;
    const humanChip = (v) => (noInput(v) ? `<span class="chip" title="Ni souris, ni clavier, ni toucher pendant toute la visite">${ic('bot')} sans interaction</span>` : '');
    const HUMAN_KIND = { souris: 'souris déplacée', clic: 'clic ou appui', toucher: 'toucher', clavier: 'clavier', molette: 'molette' };
    /* Pourquoi une visite est classée robot */
    const BOT_REASON = {
        datacenter: 'Vient d\'un hébergeur, sans aucune action humaine',
        coupee: 'Coupée net à 2 s, sans fermeture normale de la page',
        'defilement-auto': 'Descend dans la page sans souris, molette, clavier ni toucher',
        'ecran-headless': 'Écran de 800 × 600 : navigateur sans écran',
        'ecran-incoherent': 'Fenêtre plus large que l\'écran',
        'ecran-impossible': 'Écran impossible pour cet appareil (téléphone de plus de 1 100 px, ordinateur de moins de 600 px), sans action humaine',
        'moteur-incoherent': 'Se dit iPhone, Firefox ou Safari mais tourne sur un autre moteur, sans action humaine',
        'systeme-incoherent': 'Se dit iPhone mais tourne sous Windows ou Linux, sans action humaine',
        'empreinte-repetee': 'Même appareil exact revenu 3 fois ou plus depuis plusieurs hébergeurs, moins de 10 s sans rien faire',
        'jamais-affichee': 'Préchargée, jamais affichée',
        webdriver: 'Navigateur piloté par un programme (webdriver)',
        manuel: 'Classée robot à la main',
        'no-ua': 'Aucun agent utilisateur',
    };
    const botLabel = (r) => BOT_REASON[r] || (r ? `Se déclare robot : « ${r} »` : '?');
    const nth = (k) => (k == null ? '' : k === 1 ? '1re visite' : `${k}e visite`);

    /* ------------------------------------------------------------ Noms lisibles */
    const PROJ = Object.fromEntries((window.PROJECTS || (typeof PROJECTS !== 'undefined' ? PROJECTS : [])).map((p) => [p.id, p]));
    const SK = typeof SKILLS !== 'undefined' ? SKILLS : [];
    const CAT = typeof CATS !== 'undefined' ? CATS : {};
    const pname = (id) => (PROJ[id] ? PROJ[id].name : id || '—');
    const SECTIONS = {
        '.hero': 'Accueil', '#preuves': 'Chiffres clés', '#phare': 'Projet phare (To-Do)', '#hpb': 'HPB', '#projets': 'Projets',
        '#competences': 'Compétences', '#parcours': 'Parcours', '.about': 'À propos', '#contact': 'Contact', '.footer': 'Pied de page',
        '#sheet': 'Fiche projet', '.topbar': 'Barre du haut', '#mnav': 'Menu mobile',
    };
    const sname = (s) => SECTIONS[s] || s || '—';
    /* Page du site : accueil FR / EN ou page HTML d'une fiche (créées pour le référencement le 14/12/2026) */
    /* Parcours d'une visite : pages vues dans l'ordre (une fiche, puis l'accueil…), sans répéter un rechargement */
    const pathRow = (v, events) => {
        const seq = [];
        (events || []).filter((e) => e.type === 'page' && e.target).forEach((e) => { if (seq[seq.length - 1] !== e.target) seq.push(e.target); });
        if (!seq.length && v.page) seq.push(v.page);
        if (!seq.length) return '';
        return `<p class="row">${ic('link')} ${seq.length > 1 ? `Parcours (${seq.length} pages)` : 'Page'} : ${seq.map((pg) => `<b>${esc(pageName(pg))}</b>`).join(` ${ic('arrow-right')} `)}</p>`;
    };
    const livePage = (v) => v.last_page || v.page || '/';
    const pageName = (pg) => {
        if (!pg || pg === '/') return 'Accueil';
        if (pg === '/en/') return 'Accueil anglais';
        const m = pg.match(/^\/(en\/projects|projets)\/([a-z0-9]+)\/$/);
        return m ? `Page ${pname(m[2])}${m[1] === 'projets' ? '' : ' (anglais)'}` : pg;
    };
    const PREFILL = { hello: 'Me contacter', cv: 'Recevoir mon CV', demo: 'Demander une démo', talk: 'Parler de ce projet', console: 'Console (hire())',
        opportunity: 'Opportunité', project: 'Projet', other: 'Autre' };
    const IDS = {
        'mail-reveal': 'Afficher mon email', 'mail-copy': 'Copier l\'email', 'mail-write': 'Ouvrir la messagerie', send: 'Envoyer le message',
        menubtn: 'Bouton menu', 'privacy-open': 'Confidentialité', 'privacy-toggle': 'Ne pas être mesuré', 'crypto-input': 'Démo de chiffrement',
        'langhint-go': 'Bulle « autre langue »', 'langhint-x': 'Fermer la bulle de langue', 'cv-link': 'Recevoir mon CV', 'grid-more': 'Voir les autres projets',
        'sheet-close': 'Fermer la fiche', 'path-scroller': 'Frise', 'mail-addr': 'Adresse email',
    };
    function tname(section, target) {
        if (!target) return sname(section);
        const t = target.split('|')[0];
        let m;
        if ((m = t.match(/data-open="([\w-]+)"/))) return `Ouvrir « ${pname(m[1])} »`;
        if ((m = t.match(/data-prefill="([\w-]+)"/))) return PREFILL[m[1]] || m[1];
        if ((m = t.match(/data-filter="([\w:-]+)"/))) return m[1] === 'all' ? 'Filtre : tous' : `Filtre : ${CAT[m[1]] || m[1]}`;
        if ((m = t.match(/data-tl="([\w-]+)"/))) return `Frise : ${m[1]}`;
        if ((m = t.match(/data-lang="(\w+)"/))) return `Langue ${m[1].toUpperCase()}`;
        if ((m = t.match(/data-skill="(\d+)"/))) return `Compétence : ${SK[+m[1]] ? SK[+m[1]][0] : m[1]}`;
        if ((m = t.match(/^#([\w-]+)/))) return IDS[m[1]] || `#${m[1]}`;
        if ((m = t.match(/^a\[href="(.+)"\]/))) return m[1].startsWith('#') ? `Lien ${sname(m[1]) !== m[1] ? sname(m[1]) : m[1]}` : m[1].replace(/^https?:\/\//, '');
        if ((m = t.match(/\[name="(\w+)"\]/))) return `Champ « ${m[1]} »`;
        const cls = t.replace(/^(\w+)\./, '');
        if (/^(mono|muted|sx|h2|eyebrow)$/.test(cls) || /^\w+$/.test(t)) {
            const TAG = { dt: 'libellé', dd: 'chiffre', p: 'paragraphe', li: 'élément de liste', h2: 'titre', h3: 'titre', h4: 'intertitre', img: 'image', span: 'texte', div: 'bloc', html: 'marge de la page', pre: 'code' };
            return `${TAG[t.split('.')[0]] || t.split('.')[0]} (${sname(section)})`;
        }
        return cls.replace(/__/g, ' › ').replace(/-/g, ' ');
    }
    const filterName = (f) => (f.startsWith('skill:') ? `Compétence : ${SK[+f.slice(6)] ? SK[+f.slice(6)][0] : f}` : f === 'all' ? 'Tous les projets' : CAT[f] || f);
    const SRC = { card: 'Carte de la grille', skills: 'Compétences', timeline: 'Frise du parcours', 'sheet-nav': 'Fiche précédente / suivante', feature: 'Section projet phare', link: 'Lien direct (#projet-…)', other: 'Autre' };
    const KIND = { direct: 'Accès direct', search: 'Moteur de recherche', social: 'Réseau social', campaign: 'Lien de candidature', internal: 'Interne', other: 'Autre site' };
    const CHANNEL = { cv: 'CV', candidature: 'Candidature', linkedin: 'LinkedIn', email: 'Email', reseau: 'Réseau / événement', autre: 'Autre' };

    /* ------------------------------------------------------------ État */
    const S = {
        me: null,
        f: JSON.parse(sessionStorage.getItem('stats-f') || 'null') || { range: '30', from: null, to: null, device: 'all', campaign: '', bots: false },
        campaigns: [],
        live: 0,
        timer: 0,
        notified: localStorage.getItem('stats-notified') || '',
    };
    function range() {
        const t = new Date();
        if (S.f.range === 'custom' && S.f.from && S.f.to) return [S.f.from, S.f.to];
        if (S.f.range === 'today') return [iso(t), iso(t)];
        if (S.f.range === 'all') return [S.me && S.me.first_day || iso(t), iso(t)];
        const days = +S.f.range || 30;
        const f = new Date(t); f.setDate(f.getDate() - (days - 1));
        return [iso(f), iso(t)];
    }
    function qs(extra = {}) {
        const [from, to] = range();
        const p = new URLSearchParams({ from, to, device: S.f.device, ...(S.f.campaign ? { campaign: S.f.campaign } : {}), ...(S.f.bots ? { bots: 1 } : {}), ...extra });
        return p.toString();
    }

    /* ------------------------------------------------------------ Réseau */
    async function api(name, { params = null, body = null, method = body ? 'POST' : 'GET', retry = true } = {}) {
        const url = `/stats/api/${name}${method === 'GET' ? '?' + (params ?? qs()) : ''}`;
        const res = await fetch(url, {
            method, credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', ...(S.me && S.me.csrf ? { 'X-CSRF': S.me.csrf } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (res.status === 401) { S.me = null; renderLogin(); throw new Error('auth'); }
        const data = await res.json().catch(() => ({}));
        // Session reprise toute seule par l'appareil de confiance : nouveau jeton CSRF, on le relit et on renvoie une fois
        if (res.status === 403 && data.error === 'csrf' && retry && method !== 'GET') {
            const me = await api('me', { params: '', retry: false });
            if (me.auth) { S.me = me; return api(name, { params, body, method, retry: false }); }
        }
        if (!res.ok) { const e = new Error(data.error || res.status); e.data = data; e.status = res.status; throw e; }
        return data;
    }

    /* ------------------------------------------------------------ Petits composants */
    function applyStyles(root = app) {
        $$('[data-w]', root).forEach((el) => { el.style.width = Math.max(0, Math.min(100, +el.dataset.w)) + '%'; });
        $$('[data-bg]', root).forEach((el) => { el.style.background = el.dataset.bg; });
    }
    function hbars(rows, { label = (r) => r.k, value = (r) => +r.n, total = null, sub = null, orange = false, empty = 'Rien sur cette période.', limit = 12 } = {}) {
        if (!rows || !rows.length) return `<p class="empty">${empty}</p>`;
        const list = rows.slice(0, limit);
        const max = Math.max(...list.map(value), 1);
        const tot = total ?? rows.reduce((s, r) => s + value(r), 0);
        return `<div class="hb">${list.map((r) => {
            const v = value(r);
            return `<div class="hb__row"><span class="hb__l" title="${esc(label(r))}">${label(r)}</span>
                <span class="hb__v">${n(v)}<small>${pcs(v, tot)}</small>${sub ? `<small>${sub(r)}</small>` : ''}</span>
                <span class="hb__bar"><i class="${orange ? 'o' : ''}" data-w="${(v / max) * 100}"></i></span></div>`;
        }).join('')}${rows.length > limit ? `<p class="mono muted">+ ${rows.length - limit} autres</p>` : ''}</div>`;
    }
    function delta(cur, prev, { invert = false, unit = '%' } = {}) {
        if (prev == null || cur == null) return '<span class="flat">—</span>';
        if (!prev && !cur) return '<span class="flat">= période précédente</span>';
        if (!prev) return '<span class="up">nouveau</span>';
        const d = unit === 'pt' ? cur - prev : ((cur - prev) / prev) * 100;
        const good = invert ? d < 0 : d > 0;
        const cls = Math.abs(d) < 0.5 ? 'flat' : good ? 'up' : 'down';
        const sign = d > 0 ? '+' : '';
        return `<span class="${cls}">${d > 0 ? ic('trending-up') : d < 0 ? ic('trending-down') : ic('minus')} ${sign}${String(Math.round(d * 10) / 10).replace('.', ',')} ${unit === 'pt' ? 'pt' : '%'}</span> <span class="flat">vs période précédente</span>`;
    }
    function kpi(label, value, d, hint = '', icon = '') {
        return `<div class="kpi"><p class="kpi__l mono">${icon ? ic(icon) + ' ' : ''}${label}</p><p class="kpi__v num">${value}</p><p class="kpi__d">${d}</p>${hint ? `<p class="kpi__hint">${hint}</p>` : ''}</div>`;
    }
    /* Barres verticales (une série, ou deux empilées) avec infobulle */
    function bars(rows, { keys = ['n'], labels = ['Valeur'], x = (r) => r.day, fmtX = day, h = 180, line = null, lineLabel = 'Visiteurs' } = {}) {
        if (!rows.length) return '<p class="empty">Aucune donnée sur cette période.</p>';
        const W = 760, P = 26, bw = (W - P) / rows.length;
        const tot = (r) => keys.reduce((s, k) => s + (+r[k] || 0), 0);
        const max = Math.max(...rows.map(tot), line ? Math.max(...rows.map((r) => +r[line] || 0)) : 0, 1);
        const y = (v) => h - (v / max) * (h - 16);
        let g = '';
        [0, .5, 1].forEach((t) => { const v = Math.round(max * t); g += `<line class="grid-l" x1="${P}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 3}">${n(v)}</text>`; });
        rows.forEach((r, i) => {
            let base = 0;
            const tip = [fmtX(x(r)), ...keys.map((k, j) => `${labels[j]} : ${n(r[k])}`), ...(line ? [`${lineLabel} : ${n(r[line])}`] : [])].join('\n');
            g += `<g data-tip="${esc(tip)}"><rect class="hit" x="${P + i * bw}" y="0" width="${bw}" height="${h}" fill="transparent"/>`;
            keys.forEach((k, j) => {
                const v = +r[k] || 0;
                if (j === 0 && keys.length > 1) { /* la première clé est le total */ }
                const hh = (v / max) * (h - 16);
                const w = Math.min(Math.max(bw * 0.7, 1), 46);
                g += `<rect class="${j ? 'b b2' : 'b'}" x="${P + i * bw + (bw - w) / 2}" y="${y(base + v)}" width="${w}" height="${Math.max(hh, v ? 1 : 0)}" rx="2"/>`;
                base += v;
            });
            g += '</g>';
        });
        if (line) g += `<polyline class="l" points="${rows.map((r, i) => `${P + i * bw + bw / 2},${y(+r[line] || 0)}`).join(' ')}"/>`;
        const step = Math.ceil(rows.length / 8);
        rows.forEach((r, i) => { if (i % step === 0) g += `<text x="${P + i * bw + bw / 2}" y="${h + 14}" text-anchor="middle">${esc(fmtX(x(r)))}</text>`; });
        return `<svg class="chart" viewBox="0 0 ${W} ${h + 18}" role="img">${g}</svg>`;
    }
    function funnel(steps) {
        const first = steps[0] ? steps[0].n : 0;
        return `<div class="fun">${steps.map((s, i) => {
            const prev = i ? steps[i - 1].n : s.n;
            const drop = i && prev ? Math.round((1 - s.n / prev) * 100) : 0;
            return `<div class="fun__row"><span>${s.label}</span><span class="fun__bar"><i data-w="${first ? (s.n / first) * 100 : 0}"></i></span>
                <span class="fun__n num">${n(s.n)} <small>${pcs(s.n, first)}${i && drop > 0 ? ` · <span class="fun__drop">−${drop} %</span>` : ''}</small></span></div>`;
        }).join('')}</div>`;
    }
    function table(cols, rows, { empty = 'Rien sur cette période.', rowAttr = () => '', sort = null } = {}) {
        if (!rows.length) return `<p class="empty">${empty}</p>`;
        return `<div class="table-wrap"><table><thead><tr>${cols.map((c, i) => `<th class="${c.r ? 'r' : ''}${sort ? ' sortable' : ''}" data-col="${i}"${c.title ? ` title="${esc(c.title)}"` : ''}>${c.h}</th>`).join('')}</tr></thead>
            <tbody>${rows.map((r) => `<tr ${rowAttr(r)}>${cols.map((c) => `<td class="${c.r ? 'r' : ''}">${c.v(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    /* Tri des tableaux au clic sur l'en-tête */
    document.addEventListener('click', (e) => {
        const th = e.target.closest('th.sortable');
        if (!th) return;
        const tbody = th.closest('table').tBodies[0], i = +th.dataset.col;
        const dir = th.dataset.dir === 'desc' ? 'asc' : 'desc';
        $$('th', th.closest('tr')).forEach((x) => delete x.dataset.dir);
        th.dataset.dir = dir;
        const val = (tr) => { const t = tr.children[i].textContent.replace(/\s/g, '').replace(',', '.'); const num = parseFloat(t); return isNaN(num) ? t : num; };
        Array.from(tbody.rows).sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'desc' ? -1 : 1); }).forEach((r) => tbody.appendChild(r));
    });
    /* Infobulles des graphiques */
    const tip = document.createElement('div');
    tip.className = 'tip'; tip.hidden = true;
    document.body.appendChild(tip);
    document.addEventListener('pointermove', (e) => {
        const g = e.target.closest && e.target.closest('[data-tip]');
        if (!g) { tip.hidden = true; return; }
        tip.textContent = g.dataset.tip;
        tip.hidden = false;
        tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 10) + 'px';
        tip.style.top = (e.clientY + 14) + 'px';
    });
    function toast(msg) {
        const t = document.createElement('div');
        t.className = 'toast'; t.textContent = msg;
        document.body.appendChild(t);
        setTimeout(() => t.remove(), 4200);
    }
    const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copié : ' + text); } catch { prompt('Copie ce texte :', text); } };

    /* ------------------------------------------------------------ Connexion */
    function renderLogin(step = 'password', msg = '') {
        clearInterval(S.timer);
        app.className = '';
        app.innerHTML = `<div class="login"><form class="login__card form" id="login-form" autocomplete="on">
            <img src="/assets/img/favicon.svg" alt="">
            <h1>${step === 'totp' ? 'Code de sécurité' : 'Statistiques'}</h1>
            ${step === 'totp'
                ? `<p class="muted">Ouvre ton application d'authentification et saisis le code à 6 chiffres.</p>
                   <div class="field"><label for="code">Code</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="\\d{6}" maxlength="6" required autofocus></div>`
                : `<div class="field"><label for="login">Identifiant</label><input id="login" name="login" autocomplete="username" required autofocus></div>
                   <div class="field"><label for="password">Mot de passe</label><input id="password" name="password" type="password" autocomplete="current-password" required></div>`}
            <p class="err" id="login-err">${esc(msg)}</p>
            <button class="btn btn--blue" type="submit">${step === 'totp' ? 'Valider' : 'Se connecter'}</button>
        </form></div>`;
        $('#login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const fd = Object.fromEntries(new FormData(e.target));
            const btn = $('button[type="submit"]', e.target);
            btn.disabled = true;
            try {
                const r = await api(step === 'totp' ? 'login2' : 'login', { body: fd });
                const res = r.result;
                if (res === 'ok') return boot();
                if (res === 'totp') return renderLogin('totp');
                if (res.startsWith('locked')) return renderLogin(step, `Trop d'essais. Réessaie dans ${res.split(':')[1]} min.`);
                if (res === 'expired') return renderLogin('password', 'Délai dépassé, recommence.');
                renderLogin(step, step === 'totp' ? 'Code incorrect.' : 'Identifiant ou mot de passe incorrect.');
            } catch { renderLogin(step, 'Erreur réseau.'); }
        });
    }

    /* ------------------------------------------------------------ Coquille */
    const ROUTES = [
        ['apercu', 'Vue d\'ensemble', 'layout-dashboard'], ['direct', 'En direct', 'radio'], ['provenance', 'Provenance', 'compass'], ['recherche', 'Recherche', 'search'], ['candidatures', 'Candidatures', 'briefcase'],
        ['retours', 'Retours', 'repeat'],
        ['_', 'Comportement'], ['chaleur', 'Carte de chaleur', 'flame'], ['lecture', 'Lecture de la page', 'book-open'], ['projets', 'Projets', 'folder-open'],
        ['contact', 'Contact', 'mail'], ['clics', 'Clics', 'mouse-pointer-click'], ['frictions', 'Frictions', 'triangle-alert'], ['vitesse', 'Vitesse réelle', 'gauge'],
        ['secrets', 'Secrets', 'sparkles'],
        ['_', 'Données'], ['historique', 'Historique', 'history'], ['sante', 'Santé du site', 'heart-pulse'], ['reglages', 'Réglages', 'settings'],
    ];
    function shell() {
        app.className = 'shell';
        app.innerHTML = `
            <aside class="side" id="side" aria-label="Menu">
                <div class="side__head">
                    <a class="side__brand" href="#/apercu"><img src="/assets/img/favicon.svg" alt="">Statistiques</a>
                    <button class="side__close" id="side-close" aria-label="Fermer le menu">${ic('x')}</button>
                </div>
                <nav class="side__nav">${ROUTES.map(([k, l, i]) => (k === '_' ? `<p class="side__group mono">${l}</p>`
                    : `<a href="#/${k}" data-r="${k}"><span>${ic(i)}${l}</span>${k === 'direct' ? '<span class="badge" id="live-badge" hidden>0</span>' : ''}</a>`)).join('')}</nav>
                <div class="side__foot">
                    <a class="mono" href="/" target="_blank" rel="noopener">${ic('external-link')} Voir le site</a>
                    <span class="mono">${esc(S.me.login)}${S.me.totp ? ` · ${ic('shield-check')} 2FA` : ''}</span>
                    ${S.me.device ? `<a class="mono" href="#/reglages">${ic(DEV_IC[S.me.device.device] || 'monitor')} ${esc(S.me.device.name || 'Cet appareil (sans nom)')}</a>` : ''}
                    <button class="mono" id="logout">${ic('log-out')} Se déconnecter</button>
                </div>
            </aside>
            <div class="side-veil" id="side-veil"></div>
            <div class="main">
                <div class="bar" id="bar"></div>
                <div id="view"></div>
            </div>`;
        $('#logout').addEventListener('click', async () => { await api('logout', { body: {} }).catch(() => {}); S.me = null; renderLogin(); });
        const side = $('#side');
        side.inert = SMALL.matches;   // fermé sur petit écran : ni clavier ni lecteur d'écran
        side.addEventListener('click', (e) => { if (e.target.closest('a')) menu(false); });
        $('#side-close').addEventListener('click', () => menu(false));
        $('#side-veil').addEventListener('click', () => menu(false));
        // Glisser le menu vers la gauche le referme
        let x0 = null, y0 = 0;
        side.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
        side.addEventListener('touchend', (e) => {
            if (x0 === null) return;
            const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
            x0 = null;
            if (dx < -60 && Math.abs(dy) < Math.abs(dx)) menu(false);
        }, { passive: true });
    }
    /* Menu latéral sur petit écran (900 px ou moins) : ouvert par-dessus la page, fermé par la croix, le voile, Échap,
       un glissement vers la gauche ou le choix d'une page. Sur grand écran il reste affiché et rien ne change. */
    const SMALL = matchMedia('(max-width: 900px)');
    function menu(open) {
        const side = $('#side');
        if (!side) return;
        const was = side.classList.contains('is-open');
        if (open === undefined) open = !was;
        if (open === was) return;
        side.classList.toggle('is-open', open);
        side.inert = SMALL.matches && !open;
        document.documentElement.classList.toggle('menu-open', open);
        const t = $('#side-toggle');
        if (t) t.setAttribute('aria-expanded', String(open));
        if (open) $('#side-close').focus({ preventScroll: true });
        else if (t && side.contains(document.activeElement)) t.focus({ preventScroll: true });
    }
    addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });
    SMALL.addEventListener('change', () => { menu(false); const side = $('#side'); if (side) side.inert = SMALL.matches && !side.classList.contains('is-open'); });
    /* Barre du haut sur petit écran : elle se cache quand on descend dans la page et revient dès qu'on remonte */
    let lastY = 0, barTick = false;
    addEventListener('scroll', () => {
        if (barTick) return;
        barTick = true;
        requestAnimationFrame(() => {
            barTick = false;
            const bar = $('#bar'), y = scrollY;
            if (!bar) return;
            if (!SMALL.matches || y < bar.offsetHeight) { bar.classList.remove('is-hidden'); lastY = y; return; }
            if (Math.abs(y - lastY) < 8) return;
            bar.classList.toggle('is-hidden', y > lastY);
            lastY = y;
        });
    }, { passive: true });
    /* periodOnly : seulement la période (onglet Recherche : appareils, candidatures et robots n'ont pas de sens pour Google et Bing) */
    function filterBar(title, { filters = true, periodOnly = false } = {}) {
        const [from, to] = range();
        const presets = [['today', 'Aujourd\'hui'], ['7', '7 j'], ['30', '30 j'], ['90', '90 j'], ['365', '12 mois'], ['all', 'Tout']];
        $('#bar').innerHTML = `
            <button class="side__toggle" id="side-toggle" aria-label="Ouvrir le menu" aria-controls="side" aria-expanded="false">${ic('menu')}</button>
            <h1>${title}</h1>
            ${filters ? `<div class="bar__filters">
            <div class="seg" role="group" aria-label="Période">${presets.map(([k, l]) => `<button data-range="${k}" class="${S.f.range === k ? 'is-on' : ''}">${l}</button>`).join('')}</div>
            <label class="ctl ctl--dates">du <input type="date" id="f-from" value="${from}"> au <input type="date" id="f-to" value="${to}"></label>
            ${periodOnly ? '' : `<label class="ctl"><select id="f-device" aria-label="Appareil">
                ${[['all', 'Tous appareils'], ['desktop', 'Ordinateur'], ['mobile', 'Mobile'], ['tablet', 'Tablette']].map(([k, l]) => `<option value="${k}"${S.f.device === k ? ' selected' : ''}>${l}</option>`).join('')}
            </select></label>
            <label class="ctl"><select id="f-campaign" aria-label="Candidature">
                <option value="">Toutes les visites</option>
                ${S.campaigns.map((c) => `<option value="${c.id}"${String(S.f.campaign) === String(c.id) ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}
            </select></label>
            <label class="ctl"><input type="checkbox" id="f-bots"${S.f.bots ? ' checked' : ''}> robots</label>`}</div>` : ''}
            <a class="live-pill${S.live ? ' is-on' : ''}" href="#/direct"><i></i><span id="live-n">${S.live}</span><span class="live-pill__l">en ce moment</span></a>`;
        $('#side-toggle').addEventListener('click', () => menu());
        $('#bar').classList.remove('is-hidden');
        if (!filters) return;
        const save = () => { sessionStorage.setItem('stats-f', JSON.stringify(S.f)); route(); };
        $$('[data-range]').forEach((b) => b.addEventListener('click', () => { S.f.range = b.dataset.range; save(); }));
        ['f-from', 'f-to'].forEach((id) => $('#' + id).addEventListener('change', () => { S.f.range = 'custom'; S.f.from = $('#f-from').value; S.f.to = $('#f-to').value; save(); }));
        if (periodOnly) return;
        $('#f-device').addEventListener('change', (e) => { S.f.device = e.target.value; save(); });
        $('#f-campaign').addEventListener('change', (e) => { S.f.campaign = e.target.value; save(); });
        $('#f-bots').addEventListener('change', (e) => { S.f.bots = e.target.checked; save(); });
    }
    const view = () => $('#view');
    function setView(html) { view().innerHTML = html; applyStyles(view()); }

    /* ------------------------------------------------------------ Vue d'ensemble */
    async function vOverview() {
        filterBar('Vue d\'ensemble');
        const d = await api('overview');
        const k = d.kpi, p = d.prev;
        const me = S.me;
        const devAlert = (me.new_devices || []).length
            ? `<div class="banner banner--warn">${ic('shield-check')}<div><b>Nouvel appareil connecté au tableau de bord depuis ta dernière visite :</b>
                ${me.new_devices.map((d) => `${esc(d.name || `${d.browser || '?'} ${d.browser_v || ''} · ${d.os || '?'}`)} (${devName(d.device)}${d.country ? ', ' + esc(d.country) : ''}, ${dt(d.first_at)})`).join(' ; ')}.
                Si ce n'est pas toi : <a href="#/reglages">Réglages, Appareils</a>, puis déconnecte-le et change ton mot de passe.</div>
                <button class="btn btn--sm btn--line" id="dev-ack">${ic('circle-check')} C'est moi</button></div>` : '';
        const news = me.prev_login && (me.new_visits || me.new_campaigns.length)
            ? `<div class="banner"><b>Depuis ta dernière connexion (${dt(me.prev_login)}) :</b> ${n(me.new_visits)} visite${me.new_visits > 1 ? 's' : ''}
                ${me.new_campaigns.map((c) => `<span class="chip">${esc(c.label)} × ${c.n} · ${ago(c.last)}</span>`).join('')}</div>` : '';
        const maxGrid = Math.max(1, ...d.grid.map((g) => +g.n));
        const cell = {};
        d.grid.forEach((g) => { cell[`${g.wd}-${g.h}`] = +g.n; });
        const heat = `<div class="heat">${['', ...Array.from({ length: 24 }, (_, h) => h)].map((h) => `<b>${h === '' ? '' : h % 3 === 0 ? h + 'h' : ''}</b>`).join('')}
            ${['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((w, wi) => `<b>${w}</b>${Array.from({ length: 24 }, (_, h) => {
                const v = cell[`${wi}-${h}`] || 0;
                return `<span data-tip="${w} ${h} h : ${v} visite${v > 1 ? 's' : ''}" data-bg="${v ? `rgba(36,48,230,${0.12 + 0.88 * (v / maxGrid)})` : ''}"></span>`;
            }).join('')}`).join('')}</div>`;
        setView(`${devAlert}${news}
            <div class="kpis">
                ${kpi('Visites', n(k.visits), delta(k.visits, p.visits), `${n(k.from_campaign)} via un lien de candidature`)}
                ${kpi('Visiteurs', n(k.visitors), delta(k.visitors, p.visitors), 'Comptés par jour, sans identifiant')}
                ${kpi('Reviennent', k.return_rate == null ? '—' : `${String(k.return_rate).replace('.', ',')} %`, delta(k.return_rate, p.return_rate, { unit: 'pt' }),
                    `${n(k.returning)} visite${k.returning > 1 ? 's' : ''} de retour${k.camp_return ? ` · ${n(k.camp_return)} candidature${k.camp_return > 1 ? 's' : ''} revenue${k.camp_return > 1 ? 's' : ''} sans le lien` : ''} · <a href="#/retours">détail</a>`)}
                ${kpi('Durée médiane', dur(k.median_ms), delta(k.median_ms, p.median_ms), `25 % restent plus de ${dur(k.p75_ms)}`)}
                ${kpi('Visites engagées', `${String(k.engaged).replace('.', ',')} %`, delta(k.engaged, p.engaged, { unit: 'pt' }), '30 s de lecture active, une fiche ouverte ou le formulaire commencé')}
                ${kpi('Ouvrent une fiche', `${String(k.sheet_rate).replace('.', ',')} %`, delta(k.sheet_rate, p.sheet_rate, { unit: 'pt' }))}
                ${kpi('Arrivent au contact', `${String(k.contact_seen).replace('.', ',')} %`, delta(k.contact_seen, p.contact_seen, { unit: 'pt' }), `Défilement moyen : ${String(k.avg_scroll).replace('.', ',')} % de la page`)}
                ${kpi('Messages envoyés', n(k.converted), delta(k.converted, p.converted), `${String(k.conversion).replace('.', ',')} % des visites · ${n(k.form_started)} formulaires commencés`)}
                ${kpi('Rebond', `${String(k.bounce).replace('.', ',')} %`, delta(k.bounce, p.bounce, { unit: 'pt', invert: true }), 'Moins de 10 s, aucun clic, moins de la moitié de la page')}
            </div>
            <div class="grid g2">
                <section class="card span2"><header><h2>Visites par jour</h2><span class="mono muted">${day(d.range[0])} au ${day(d.range[1])} · ${d.range[2]} jours</span></header>
                    ${bars(d.series.map((r) => ({ ...r, other: r.visits - r.campaign })), { keys: ['other', 'campaign'], labels: ['Visites', 'Dont candidatures'], line: 'visitors' })}
                    <p class="legend"><span><i data-bg="#2430e6"></i>Visites</span><span><i data-bg="#ff5b2e"></i>Via une candidature</span><span><i data-bg="#0f1013"></i>Visiteurs</span></p>
                </section>
                <section class="card"><h2>Provenance</h2>${hbars(d.sources, { label: (r) => `${esc(r.name === 'direct' ? 'Accès direct' : r.name)} <span class="muted mono">${KIND[r.kind] || ''}</span>`, sub: (r) => (+r.conv ? `${r.conv} msg` : '') })}</section>
                <section class="card"><h2>Projets les plus ouverts</h2>${hbars(d.projects, { label: (r) => esc(pname(r.id)), value: (r) => +r.opens, total: k.visits, sub: (r) => `${r.visits} visites` })}</section>
                <section class="card span2"><h2>Quand viennent les visiteurs</h2><p class="sub">Heure de Paris, jour de la semaine × heure</p>${heat}</section>
                <section class="card span2"><header><h2>Organisations reconnues</h2><a class="mono" href="#/provenance">Tous les réseaux ${ic('arrow-right')}</a></header>
                    <p class="sub">Visiteurs venus du réseau d'une entreprise, d'une administration ou d'une école. Ceux qui passent par une box ou un forfait (Orange, Free…) n'apparaissent pas ici.</p>
                    ${table([
                        { h: 'Réseau', v: (r) => `${netChip(r.k, r.kind)}${r.countries ? ` <span class="muted mono">${esc(r.countries)}</span>` : ''}` },
                        { h: 'Visites', r: 1, v: (r) => n(r.n) },
                        { h: 'Durée moyenne', r: 1, v: (r) => dur(+r.avg_ms) },
                        { h: 'Dernière', v: (r) => `${dt(r.last)}<br><span class="muted">${ago(r.last)}</span>` },
                        { h: 'Candidature', v: (r) => (r.campaigns ? `<span class="chip chip--o">${esc(r.campaigns)}</span>` : '') },
                        { h: 'Message', v: (r) => (+r.conv ? '<span class="chip chip--ok">envoyé</span>' : '') },
                    ], d.orgs || [], { empty: 'Aucune organisation reconnue sur cette période : les visiteurs sont passés par un opérateur grand public.' })}
                </section>
                <section class="card span2"><header><h2>Dernières visites via une candidature</h2><a class="mono" href="#/candidatures">Toutes les candidatures ${ic('arrow-right')}</a></header>
                    ${table([
                        { h: 'Candidature', v: (r) => `<b>${esc(r.label)}</b>${r.company ? `<br><span class="muted">${esc(r.company)}</span>` : ''}` },
                        { h: 'Quand', v: (r) => `${dt(r.started_at)}<br><span class="muted">${ago(r.started_at)}</span>` },
                        { h: 'Durée', r: 1, v: (r) => dur(r.duration_ms) },
                        { h: 'Fiches', r: 1, v: (r) => n(r.sheets) },
                        { h: 'Appareil', v: (r) => `${flag(r.country)} ${devIc(r.device)}` },
                        { h: 'Message', v: (r) => (+r.converted ? '<span class="chip chip--ok">envoyé</span>' : '') },
                    ], d.campaign_visits, { empty: 'Aucune visite via un lien de candidature sur cette période.', rowAttr: (r) => `class="click" data-visit="${r.id}"` })}
                </section>
            </div>`);
        bindVisitRows();
        const ack = $('#dev-ack');
        if (ack) ack.addEventListener('click', async () => { await api('device_ack', { body: {} }); S.me.new_devices = []; vOverview(); });
    }

    /* ------------------------------------------------------------ Détail d'une visite (fenêtre) */
    function bindVisitRows() {
        $$('[data-visit]', view()).forEach((tr) => tr.addEventListener('click', () => openVisit(tr.dataset.visit)));
    }
    function describe(e) {
        const v = +e.value;
        switch (e.type) {
            case 'sec': return `voit « ${sname(e.target)} »`;
            case 'sheet_open': return `ouvre la fiche <b>${esc(pname(e.target))}</b> <span class="muted">(${SRC[e.meta] || e.meta || ''})</span>`;
            case 'sheet_close': return `ferme ${esc(pname(e.target))} après <b>${dur(v)}</b>, ${e.x ?? '?'} % lu`;
            case 'click': return `clique : ${esc(tname(e.section, e.target))}`;
            case 'dead': return `<span class="down">clic sans effet</span> : ${esc(tname(e.section, e.target))}`;
            case 'rage': return `<span class="down">clics répétés (${v})</span> : ${esc(tname(e.section, e.target))}`;
            case 'form': {
                const F = { view: 'voit le formulaire', start: 'commence le formulaire', sent: '<b>envoie le message</b>', fail: 'échec d\'envoi (réseau)', too_fast: 'envoi trop rapide (bloqué)',
                    too_many: 'limite d\'envois atteinte', honeypot: 'robot piégé', 'field:name': 'remplit le nom', 'field:email': 'remplit l\'email', 'field:message': 'écrit le message' };
                if (e.target === 'error') return `<span class="down">envoi refusé</span> : ${esc((e.meta || '').split(',').map((f) => ({ name: 'nom', email: 'email', message: 'message', template: 'modèle non complété' }[f] || f)).join(', '))} à corriger`;
                if (String(e.target).startsWith('type:')) return `choisit le type « ${esc(PREFILL[e.target.slice(5)] || e.target.slice(5))} »`;
                return F[e.target] || 'formulaire : ' + esc(e.target);
            }
            case 'prefill': return `bouton « ${esc(PREFILL[e.target] || e.target)} »${e.meta ? ' (' + esc(pname(e.meta)) + ')' : ''}`;
            case 'mail': return `email : ${esc({ reveal: 'affiché', copy: 'copié', open: 'ouvert dans la messagerie' }[e.target] || e.target)}`;
            case 'lang': return `passe le site en ${e.target === 'en' ? 'anglais' : 'français'}${e.meta === 'hint' ? ' (via la bulle)' : ''}`;
            case 'egg': return `${ic('egg')} secret trouvé : ${esc({ tsunami: 'le tsunami', gravity: 'la gravité', hire: 'hire() dans la console' }[e.target] || e.target)}`;
            case 'filter': return `filtre : ${esc(filterName(e.target || ''))}`;
            case 'out': return `lien sortant : ${esc(e.target)}`;
            case 'timeline': return `frise : ${esc(e.target)}`;
            case 'video': return e.meta === 'watch'
                ? `regarde la vidéo de ${esc(pname(e.target))} : ${dur((+e.value || 0) * 1000)}${e.x != null ? ' (jusqu\'à ' + e.x + ' %)' : ''}`
                : e.meta === 'play' ? `lance la vidéo de ${esc(pname(e.target))}` : `essaie de lancer la vidéo de ${esc(pname(e.target))}`;
            case 'scroll': return `descend à ${v} % de la page`;
            case 'dwell': return `${dur(v)} sur « ${sname(e.section)} »${e.target ? ' (' + esc(pname(e.target)) + ')' : ''}`;
            case 'err': return `<span class="down">erreur JavaScript</span> : ${esc(e.meta)}`;
            case 'gravity': return `gravité : ${dur(v)}, ${esc(e.meta)} blocs lancés`;
            case 'hint': return `bulle de langue : ${esc(e.target)}`;
            case 'crypto': return 'tape dans la démo de chiffrement';
            case 'page': return String(e.meta || '').startsWith('suite') ? (e.meta === 'suite:reload' ? `recharge <b>${esc(pageName(e.target))}</b>` : `passe sur <b>${esc(pageName(e.target))}</b>`) : `arrive sur <b>${esc(pageName(e.target))}</b>`;
            case 'copy': return `copie ${v} caractères`;
            case 'menu': return 'ouvre le menu mobile';
            case 'grid_more': return 'affiche tous les projets (mobile)';
            default: return esc(e.type + ' ' + (e.target || ''));
        }
    }
    const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    async function openVisit(id) {
        const d = await api('visit', { params: 'id=' + encodeURIComponent(id) });
        const v = d.visit;
        const dlg = document.createElement('dialog');
        dlg.className = 'card';
        dlg.innerHTML = `<header><h2>Visite du ${dt(v.started_at)}</h2><button class="btn btn--sm btn--line" data-close>${ic('x')} Fermer</button></header>
            <p class="row">${flag(v.country)} ${esc(regionName(v.country))} · ${devIc(v.device)} · ${esc(v.browser || '')} ${esc(v.browser_v || '')} · ${esc(v.os || '')}
                ${v.visit_n ? ` · <span class="chip${+v.visit_n > 1 ? ' chip--blue' : ''}">${ic('repeat')} ${nth(+v.visit_n)}${v.days_since != null && +v.visit_n > 1 ? `, ${+v.days_since} j après la précédente` : ''}</span>` : ''}
                ${+v.camp_return ? ` · <span class="chip chip--o">${ic('undo-2')} revenue sans le lien</span>` : ''}
                · ${dur(v.duration_ms)} (actif ${dur(v.active_ms)}) · ${v.max_scroll} % de la page${v.campaign ? ` · <span class="chip chip--blue">${esc(v.campaign)}</span>` : ''}
                ${v.referrer ? ` · depuis ${esc(v.referrer)}` : ''}${+v.converted ? ' · <span class="chip chip--ok">message envoyé</span>' : ''}</p>
            ${pathRow(v, d.events)}
            <p class="row">${netChip(v.net_org, v.net_kind)}${v.net_kind && NET[v.net_kind] ? ` <span class="muted">${esc(NET[v.net_kind][0])} : ${esc(NET[v.net_kind][2])}</span>` : ''}</p>
            <p class="row">${v.human == null ? '<span class="muted">Actions humaines : non mesurées (visite antérieure au 14/12/2026)</span>'
                : +v.human ? `<span class="chip chip--ok">${ic('user-check')} ${v.human_kind ? esc(HUMAN_KIND[v.human_kind] || v.human_kind) : 'action humaine'} à ${clock(+v.input_ms || 0)}</span>` : humanChip(v)}
                ${+v.is_bot ? `<span class="chip chip--bad">${ic('bot')} robot : ${esc(botLabel(v.bot_reason))}</span>` : v.bot_reason === 'humain-manuel' ? '<span class="chip">classée humaine à la main</span>' : ''}
                <button class="btn btn--sm btn--line" id="v-flag" data-bot="${+v.is_bot ? 0 : 1}">${+v.is_bot ? `${ic('user-check')} C'est un humain` : `${ic('bot')} Marquer comme robot`}</button></p>
            ${v.lcp_ms || v.inp_ms ? `<p class="mono muted">Vitesse : ${v.lcp_ms ? `affichage ${n(v.lcp_ms)} ms` : v.load_state && v.load_state !== 'visible' ? 'chargée en arrière-plan' : ''}${v.inp_ms ? ` · clic le plus lent ${n(v.inp_ms)} ms${v.inp_el ? ' sur ' + esc(tname(null, v.inp_el)) : ''}` : ''}</p>` : ''}
            <ol class="timeline">${d.events.filter((e) => e.type !== 'dwell' || +e.value > 3000).map((e) => `<li><span class="t">${clock(e.t_ms)}</span>${describe(e)}</li>`).join('') || '<li>Aucun événement.</li>'}</ol>`;
        dlg.style.maxWidth = '760px'; dlg.style.width = 'calc(100% - 24px)'; dlg.style.maxHeight = '86vh'; dlg.style.margin = 'auto';
        document.body.appendChild(dlg);
        const flagBtn = dlg.querySelector('#v-flag');
        if (flagBtn) flagBtn.addEventListener('click', async () => {
            await api('visit_flag', { body: { id: v.id, bot: +flagBtn.dataset.bot } });
            toast(+flagBtn.dataset.bot ? 'Visite classée robot : retirée des statistiques' : 'Visite classée humaine : comptée dans les statistiques');
            dlg.close();
            route();
        });
        dlg.addEventListener('close', () => dlg.remove());
        dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
        dlg.showModal();
    }

    /* ------------------------------------------------------------ En direct */
    async function vLive() {
        filterBar('En direct', { filters: false });
        const d = await api('live', { params: '' });
        S.live = d.visits.length;
        updateLive();
        const notif = 'Notification' in window ? Notification.permission : 'unsupported';
        setView(`
            <div class="grid g3">
                <section class="card card--ink"><p class="mono">En ce moment (5 dernières minutes)</p><p class="big num">${d.visits.length}</p></section>
                <section class="card"><p class="mono muted">Aujourd'hui</p><p class="big num">${n(d.today.visits)}</p><p class="muted">${n(d.today.visitors)} visiteurs · ${n(d.today.converted || 0)} message(s)</p></section>
                <section class="card"><p class="mono muted">Alerte candidature</p>
                    <p>${notif === 'granted' ? `<span class="chip chip--ok">${ic('bell')} activée</span>` + ' Une notification apparaît quand un lien de candidature est ouvert, tant qu\'un onglet du tableau de bord reste ouvert.'
                        : notif === 'unsupported' ? 'Ce navigateur ne gère pas les notifications.' : `<button class="btn btn--sm" id="notif">${ic('bell')} Me prévenir quand une candidature ouvre le portfolio</button>`}</p>
                    ${d.last_campaign && d.last_campaign.label ? `<p class="muted mono">Dernière : ${esc(d.last_campaign.label)} · ${ago(d.last_campaign.started_at)}</p>` : ''}</section>
            </div>
            <h2 class="section-title">Visiteurs présents</h2>
            <div class="grid g3">${d.visits.map((v) => `<article class="live-card" data-visit="${v.id}">
                <p><b>${flag(v.country)} ${esc(regionName(v.country))}</b> · ${devIc(v.device)} · ${esc(v.browser || '')}</p>
                ${v.net_org || noInput(v) ? `<p>${netChip(v.net_org, v.net_kind)} ${humanChip(v)}</p>` : ''}
                ${+v.visit_n > 1 ? `<p><span class="chip chip--blue">${ic('repeat')} ${nth(+v.visit_n)}${v.days_since != null ? ` · ${+v.days_since} j après` : ''}</span>${+v.camp_return ? ` <span class="chip chip--o">${ic('undo-2')} candidature, sans le lien</span>` : ''}</p>` : ''}
                <p>Sur : <b>${livePage(v) !== '/' && !v.section ? esc(pageName(livePage(v))) : esc(sname(v.section))}</b>${livePage(v) !== '/' && v.section ? ` <span class="muted">(${esc(pageName(livePage(v)))})</span>` : ''} · ${dur(v.duration_ms)} · ${v.max_scroll} %</p>
                ${+v.pages_n > 1 ? `<p class="muted">Arrivée sur ${esc(pageName(v.page || '/'))}, ${+v.pages_n} pages vues</p>` : ''}
                ${v.campaign ? `<p><span class="chip chip--o">${esc(v.campaign)}</span></p>` : `<p class="muted">${esc(KIND[v.ref_kind] || '')}${v.referrer ? ' · ' + esc(v.referrer) : ''}</p>`}
                ${v.sheets ? `<p class="muted">Fiches : ${v.sheets.split(',').map((s) => esc(pname(s))).join(', ')}</p>` : ''}
            </article>`).join('') || '<p class="empty">Personne pour l\'instant.</p>'}</div>
            <h2 class="section-title">Fil des 30 dernières minutes</h2>
            <section class="card"><ul class="stream">${d.stream.map((e) => `<li data-visit="${e.visit_id}"><span class="mono muted">${ago(e.at).replace('il y a ', '')}</span><span>${describe(e)}</span></li>`).join('') || '<li><span></span><span class="muted">Aucun événement.</span></li>'}</ul></section>`);
        $$('[data-visit]', view()).forEach((el) => el.addEventListener('click', () => openVisit(el.dataset.visit)));
        const btn = $('#notif');
        if (btn) btn.addEventListener('click', async () => { await Notification.requestPermission(); vLive(); });
        clearTimeout(S.liveRefresh);
        S.liveRefresh = setTimeout(() => { if (location.hash === '#/direct') vLive(); }, 10000);
    }
    function updateLive() {
        const b = $('#live-badge'), pill = $('.live-pill');
        if (b) { b.hidden = !S.live; b.textContent = S.live; }
        if (pill) { pill.classList.toggle('is-on', !!S.live); $('#live-n').textContent = S.live; }
        document.title = (S.live ? `(${S.live}) ` : '') + 'Statistiques · Portfolio';
    }
    /* Toutes les 30 s : compteur en direct + notification quand une candidature est ouverte */
    async function poll() {
        try {
            const d = await api('live', { params: '' });
            S.live = d.visits.length;
            updateLive();
            const lc = d.last_campaign;
            if (lc && lc.started_at && lc.started_at > S.notified) {
                if (S.notified && 'Notification' in window && Notification.permission === 'granted') {
                    new Notification('Candidature ouverte', { body: `${lc.label} · ${dt(lc.started_at)}`, icon: '/assets/img/favicon-32.png', tag: 'folio-' + lc.started_at });
                }
                S.notified = lc.started_at;
                localStorage.setItem('stats-notified', S.notified);
            }
        } catch { /* hors ligne */ }
    }

    /* ------------------------------------------------------------ Provenance */
    async function vSources() {
        filterBar('Provenance');
        const d = await api('sources');
        const T = d.total;
        setView(`<p class="note">${n(T)} visites sur la période. Les pourcentages sont calculés sur ce total.</p><br>
            <div class="grid g3">
                <section class="card"><h2>Type de provenance</h2>${hbars(d.kinds, { label: (r) => esc(KIND[r.k] || r.k), total: T, sub: (r) => `${dur(r.avg_ms)}` })}</section>
                <section class="card"><h2>Sites d'origine</h2>${hbars(d.referrers, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Campagnes utm_</h2>${hbars(d.utm.filter((r) => r.k), { label: (r) => esc(r.k), total: T, empty: 'Aucun lien utm_ utilisé.' })}</section>
                <section class="card"><h2>Pays</h2>${hbars(d.countries, { label: (r) => `${flag(r.k === '??' ? null : r.k)} ${esc(regionName(r.k))}`, total: T, limit: 15 })}</section>
                <section class="card"><h2>Langue du navigateur</h2>${hbars(d.langs, { label: (r) => esc(langName(r.k)), total: T })}
                    <h2 class="section-title">Langue affichée à l'arrivée</h2>${hbars(d.site_langs, { label: (r) => (r.k === 'en' ? 'Anglais' : r.k === 'fr' ? 'Français' : '?'), total: T })}</section>
                <section class="card"><h2>Appareils</h2>${hbars(d.devices, { label: (r) => devIc(r.k), total: T, sub: (r) => `${dur(r.avg_ms)} · ${r.scroll} %` })}
                    <h2 class="section-title">Largeur de fenêtre</h2>${hbars(d.screens, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Navigateurs</h2>${hbars(d.browsers, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Systèmes</h2>${hbars(d.os, { label: (r) => esc(r.k), total: T })}
                    <h2 class="section-title">Connexion</h2>${hbars(d.connections, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card span-all"><h2>Pages consultées</h2>
                    <p class="sub">Accueil et pages des fiches (une par projet, en français et en anglais), créées le 14/12/2026 pour les moteurs de recherche.
                        « Vues » : chaque affichage de la page. « Arrivées » : la visite commence ici. « Puis le site » : arrivées qui ont ensuite ouvert
                        une autre page dans le même onglet (une fiche, puis l'accueil) ; c'est une seule visite. Avant le 14/12/2026, tout est compté sur l'accueil.</p>
                    ${table([
                        { h: 'Page', v: (r) => `${esc(pageName(r.k))} <span class="mono muted">${esc(r.k)}</span>` },
                        { h: 'Vues', r: 1, v: (r) => n(r.n) },
                        { h: 'Arrivées', r: 1, v: (r) => n(r.arrivals) },
                        { h: 'Puis le site', r: 1, v: (r) => (+r.onward ? `<b>${n(r.onward)}</b>` : '0') },
                        { h: 'Depuis un moteur', r: 1, v: (r) => (+r.search ? `<b>${n(r.search)}</b>` : '0') },
                        { h: 'Visiteurs', r: 1, v: (r) => n(r.visitors) },
                        { h: 'Durée moy. de la visite', r: 1, v: (r) => (r.avg_ms == null ? '—' : dur(r.avg_ms)) },
                        { h: 'Messages', r: 1, v: (r) => n(r.conv) },
                    ], d.pages, { empty: 'Aucune visite sur cette période.' })}</section>
                <section class="card"><h2>Arrivée</h2>${hbars(d.entries, { label: (r) => esc(r.k.startsWith('#projet-') ? 'Fiche ' + pname(r.k.slice(8)) : r.k), total: T })}
                    <h2 class="section-title">Préférences</h2>
                    <p>Mode sombre : <b>${d.prefs.dark ?? '—'} %</b> · animations réduites : <b>${d.prefs.reduced ?? '—'} %</b></p>
                    <p class="muted">Avec « animations réduites », le tsunami et la gravité sont désactivés.</p></section>
                <section class="card"><h2>Nature du réseau</h2>${hbars(d.net_kinds, { label: (r) => (NET[r.k] ? `${ic(NET[r.k][1])} ${NET[r.k][0]}` : 'Inconnue (avant le 14/12/2026)'), total: T })}
                    <h2 class="section-title">Actions humaines</h2>
                    <p>Souris, clavier ou toucher utilisés : <b>${n(d.humans && d.humans.yes || 0)}</b> visite(s)<br>Aucune action : <b>${n(d.humans && d.humans.no || 0)}</b><br>
                    <span class="muted">Non mesuré (avant le 14/12/2026) : ${n(d.humans && d.humans.unknown || 0)}</span></p></section>
                <section class="card span-all" id="nets"><header><h2>Réseaux des visiteurs</h2>
                    <div class="row" role="group" aria-label="Nature">${[['all', 'Tous'], ['orgs', 'Organisations et écoles'], ['isp', 'Opérateurs'], ['hosting', 'Hébergeurs'], ['relay', 'Relais']].map(([k, l]) =>
                        `<button class="btn btn--sm${(S.netFilter || 'all') === k ? '' : ' btn--line'}" data-netf="${k}">${l}</button>`).join('')}</div></header>
                    <p class="sub">Déduit de l'adresse IP au moment de la visite (l'adresse n'est pas gardée). Une entreprise n'apparaît que si le visiteur est sur son réseau : en télétravail ou en 4G, on voit l'opérateur.
                        Mauvaise nature ? Corrige-la : elle s'applique aussi aux visites passées, et un réseau classé « Hébergeur » passe ses visites sans action humaine en robots.</p>
                    ${table([
                        { h: 'Réseau', v: (r) => `${netChip(r.k, r.kind)}<br><span class="muted mono">AS${esc(r.asn)}${r.raw && r.raw !== r.k ? ' · ' + esc(r.raw) : ''}${+r.fixed ? ' · corrigé' : ''}</span>` },
                        { h: 'Visites', r: 1, v: (r) => n(r.n) },
                        { h: 'Pays', v: (r) => esc(r.countries || '') },
                        { h: 'Durée moyenne', r: 1, v: (r) => dur(+r.avg_ms) },
                        { h: 'Dernière', v: (r) => `<span class="muted">${ago(r.last)}</span>` },
                        { h: 'Candidature', v: (r) => (r.campaigns ? `<span class="chip chip--o">${esc(r.campaigns)}</span>` : '') },
                        { h: 'Nature', v: (r) => `<select class="netsel" data-asn="${esc(r.asn)}" aria-label="Nature du réseau AS${esc(r.asn)}">${Object.entries(NET).map(([k, [l]]) =>
                            `<option value="${k}"${k === r.kind ? ' selected' : ''}>${l}</option>`).join('')}${+r.fixed ? '<option value="auto">Automatique</option>' : ''}</select>` },
                    ], (d.networks || []).filter((r) => { const f = S.netFilter || 'all'; return f === 'all' || (f === 'orgs' ? r.kind === 'org' || r.kind === 'edu' : r.kind === f); }),
                    { empty: 'Aucun réseau connu sur cette période (mesuré depuis le 14/12/2026).', sort: true })}
                </section>
            </div>`);
        $$('[data-netf]', view()).forEach((b) => b.addEventListener('click', () => { S.netFilter = b.dataset.netf; vSources(); }));
        $$('select[data-asn]', view()).forEach((sel) => sel.addEventListener('change', async () => {
            const r = await api('net_set', { body: { asn: +sel.dataset.asn, kind: sel.value } });
            toast(`${r.name} : ${(NET[r.kind] || [r.kind])[0]}`);
            vSources();
        }));
    }

    /* ------------------------------------------------------------ Candidatures */
    function status(c) {
        const visits = +c.visits;
        if (+c.archived) return '<span class="chip">archivée</span>';
        if (visits) return `<span class="chip chip--ok">ouverte ${visits}× · ${ago(c.last_visit)}</span>`;
        if (+c.hits) return `<span class="chip chip--warn">lien ouvert ${c.hits}×, sans JavaScript</span>`;
        const since = c.sent_at ? Math.floor((Date.now() - new Date(c.sent_at + 'T12:00')) / 86400000) : null;
        return `<span class="chip${since >= 7 ? ' chip--bad' : ''}">pas encore ouverte${since != null ? ` · envoyée il y a ${since} j` : ''}</span>`;
    }
    function linkOf(c, qr = false) { return `${S.host}/${c.code}${qr ? '?q' : ''}`; }
    function qrBlock(c) {
        const url = 'https://' + linkOf(c, true);
        return `<div class="row"><div class="qr" id="qr-${c.id}">${window.QR ? QR.svg(url, { ecl: 'M', border: 2 }) : ''}</div>
            <div class="grid"><p class="mono muted">QR code (compte les scans à part : ${esc(linkOf(c, true))})</p>
            <button class="btn btn--sm btn--line" data-dl-svg="${c.id}">Télécharger en SVG</button>
            <button class="btn btn--sm btn--line" data-dl-png="${c.id}">Télécharger en PNG (1 024 px)</button></div></div>`;
    }
    function bindQr(c) {
        const url = 'https://' + linkOf(c, true);
        const svg = QR.svg(url, { ecl: 'M', border: 4 });
        const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
        $$(`[data-dl-svg="${c.id}"]`).forEach((b) => b.addEventListener('click', () => save(new Blob([svg], { type: 'image/svg+xml' }), `qr-${c.code}.svg`)));
        $$(`[data-dl-png="${c.id}"]`).forEach((b) => b.addEventListener('click', () => {
            const m = QR.matrix(url, 'M'), q = 4, size = 1024, cells = m.length + q * 2, px = size / cells;
            const cv = document.createElement('canvas'); cv.width = cv.height = size;
            const g = cv.getContext('2d');
            g.fillStyle = '#fff'; g.fillRect(0, 0, size, size); g.fillStyle = '#0f1013';
            m.forEach((row, y) => row.forEach((dark, x) => { if (dark) g.fillRect(Math.floor((x + q) * px), Math.floor((y + q) * px), Math.ceil(px), Math.ceil(px)); }));
            cv.toBlob((b) => save(b, `qr-${c.code}.png`));
        }));
    }
    async function vCampaigns() {
        filterBar('Candidatures', { filters: false });
        const d = await api('campaigns', { params: '' });
        S.host = d.host;
        S.campaigns = d.campaigns;
        const showArchived = sessionStorage.getItem('stats-archived') === '1';
        const rows = d.campaigns.filter((c) => showArchived || !+c.archived);
        const opened = d.campaigns.filter((c) => +c.visits).length, active = d.campaigns.filter((c) => !+c.archived).length;
        setView(`
            <div class="kpis">
                ${kpi('Liens actifs', n(active), '', `${n(d.campaigns.length - active)} archivé(s)`)}
                ${kpi('Ouverts au moins une fois', n(opened), '', `${pcs(opened, active)} des liens actifs`)}
                ${kpi('Temps total passé', dur(d.campaigns.reduce((s, c) => s + +c.total_ms, 0)), '', 'par les visiteurs venus d\'un lien')}
                ${kpi('Messages reçus via un lien', n(d.campaigns.reduce((s, c) => s + +c.converted, 0)), '')}
            </div>
            <div class="grid g2">
                <section class="card"><h2>Nouveau lien</h2>
                    <form class="form" id="camp-form">
                        <div class="two"><div class="field"><label for="c-company">Entreprise *</label><input id="c-company" name="company" maxlength="80" placeholder="Acme" autocomplete="off"></div>
                            <div class="field"><label for="c-position">Poste</label><input id="c-position" name="position" maxlength="80" placeholder="Alternance développeur" autocomplete="off"></div></div>
                        <div class="field"><label for="c-label">Libellé</label><input id="c-label" name="label" maxlength="80" placeholder="« Entreprise : poste » si vide">
                            <small>Ce nom n'est vu que par toi. Mets l'entreprise et le poste, pas le nom du recruteur : la page Confidentialité du site l'annonce ainsi.</small></div>
                        <div class="two"><div class="field"><label for="c-channel">Canal</label><select id="c-channel" name="channel">${Object.entries(CHANNEL).map(([k, l]) => `<option value="${k}"${k === 'candidature' ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
                            <div class="field"><label for="c-sent">Envoyée le</label><input id="c-sent" name="sent_at" type="date" value="${iso(new Date())}"></div></div>
                        <div class="field"><label for="c-code">Code (facultatif)</label><input id="c-code" name="code" maxlength="16" pattern="[a-z0-9]{2,16}" placeholder="4 caractères tirés au hasard">
                            <small>Lettres minuscules et chiffres. Laisse vide : un code discret comme « k7f2 » est tiré (923 521 possibilités).</small></div>
                        <div class="field"><label for="c-notes">Notes</label><textarea id="c-notes" name="notes" rows="2" maxlength="500"></textarea></div>
                        <p class="err" id="camp-err"></p>
                        <button class="btn btn--blue" type="submit">Créer le lien</button>
                    </form>
                    <div id="camp-new"></div>
                </section>
                <section class="card"><h2>Comment ça marche</h2>
                    <ol class="timeline">
                        <li>Crée un lien par candidature (ou par support : CV, LinkedIn, salon…).</li>
                        <li>Colle le lien court dans ta candidature : <b>${esc(S.host)}/k7f2</b>. Sur un CV imprimé, utilise le QR code.</li>
                        <li>Quand quelqu'un l'ouvre, la visite est rattachée à la candidature : quand, combien de temps, quels projets, jusqu'où, message envoyé ou non.</li>
                        <li>Le code disparaît aussitôt de la barre d'adresse : le recruteur voit l'adresse normale du site.</li>
                        <li>Les aperçus générés par LinkedIn, Slack ou Discord sont reconnus et comptés à part.</li>
                    </ol>
                    <p class="note">Les deux liens par défaut : <b>${esc(S.host)}/cv</b> pour ton CV et <b>${esc(S.host)}/in</b> pour ton profil LinkedIn.</p>
                </section>
            </div>
            <section class="card" id="camp-list"><header><h2>Tous les liens</h2><label class="row mono"><input type="checkbox" id="show-arch"${showArchived ? ' checked' : ''}> afficher les archivés</label></header>
                ${table([
                    { h: 'Candidature', v: (c) => `<b>${esc(c.label)}</b>${c.company || c.position ? `<br><span class="muted">${esc([c.company, c.position].filter(Boolean).join(' · '))}</span>` : ''}` },
                    { h: 'Lien', v: (c) => `<button class="chip chip--blue" data-copy="https://${esc(linkOf(c))}">/${esc(c.code)} ${ic('copy')}</button><br><span class="mono muted">${esc(CHANNEL[c.channel] || c.channel)}</span>` },
                    { h: 'État', v: status },
                    { h: 'Clics lien', r: 1, v: (c) => `${n(+c.hits - +c.qr_hits)}${+c.bot_hits ? `<br><span class="muted mono">+${c.bot_hits} aperçus</span>` : ''}` },
                    { h: 'Scans QR', r: 1, v: (c) => n(c.qr_hits) },
                    { h: 'Visites', r: 1, v: (c) => n(c.visits) },
                    { h: 'Retours', r: 1, v: (c) => (+c.returns ? `<b>${n(c.returns)}</b>${+c.back ? `<br><span class="muted mono">${n(c.back)} sans le lien</span>` : ''}` : '0') },
                    { h: 'Temps total', r: 1, v: (c) => dur(+c.total_ms) },
                    { h: 'Projets vus', r: 1, v: (c) => n(c.projects) },
                    { h: 'Réseaux', v: (c) => (c.orgs ? c.orgs.split(' · ').map((o) => netChip(o, 'org')).join(' ') : '') },
                    { h: 'Message', v: (c) => (+c.converted ? `<span class="chip chip--ok">${ic('send')} a écrit</span>${c.wrote_at ? `<br><span class="muted mono">${dt(c.wrote_at)}</span>` : ''}` : +c.form_started ? '<span class="chip chip--warn">commencé</span>' : '') },
                ], rows, { empty: 'Aucun lien pour l\'instant.', rowAttr: (c) => `class="click" data-camp="${c.id}"`, sort: true })}
            </section>`);
        $('#show-arch').addEventListener('change', (e) => { sessionStorage.setItem('stats-archived', e.target.checked ? '1' : '0'); vCampaigns(); });
        if (S.created) {
            // Lien tout juste créé : lien, phrases prêtes à coller, QR code
            const c = S.created, url = `${S.host}/${c.code}`;
            S.created = null;
            const lines = [
                ['Lettre ou e-mail', `Mon portfolio, avec mes projets en détail : ${url}`],
                ['En anglais', `My portfolio, with my projects in detail: ${url}`],
                ['Signature', `Portfolio : ${url}`],
            ];
            $('#camp-new').innerHTML = `<br><div class="link-box"><code>${esc(url)}</code><button class="btn btn--sm btn--blue" data-copy="https://${esc(url)}">Copier le lien</button></div>
                <br><p class="mono muted">Phrases prêtes à coller</p>
                <ul class="phrases">${lines.map(([l, t]) => `<li><span class="muted mono">${esc(l)}</span><span>${esc(t)}</span><button class="btn btn--sm btn--line" data-copy="${esc(t)}">${ic('copy')} Copier</button></li>`).join('')}</ul>
                <br>${qrBlock(c)}<br><a class="mono" href="#/candidatures/${c.id}">Voir la candidature ${ic('arrow-right')}</a>`;
            $$('[data-copy]', $('#camp-new')).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy)));
            bindQr(c);
        }
        $$('[data-copy]', view()).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); copy(b.dataset.copy); }));
        $$('[data-camp]', view()).forEach((tr) => tr.addEventListener('click', () => { location.hash = '#/candidatures/' + tr.dataset.camp; }));
        $('#camp-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target));
            try {
                if (!body.label && !body.company) { $('#camp-err').textContent = 'Indique au moins l\'entreprise.'; return; }
                const r = await api('campaign_save', { body });
                S.created = { id: r.id, code: r.code };
                await vCampaigns();   // la liste montre aussitôt le nouveau lien
                toast('Lien créé : /' + r.code);
            } catch (err) {
                $('#camp-err').textContent = { code_taken: 'Ce code est déjà pris.', code_format: 'Code : 2 à 16 lettres minuscules ou chiffres, hors mots réservés.', label: 'Indique l\'entreprise ou un libellé (80 caractères au plus).' }[err.message] || 'Erreur : ' + err.message;
            }
        });
    }

    async function vCampaign(id) {
        filterBar('Candidature', { filters: false });
        const d = await api('campaign', { params: 'id=' + id });
        S.host = d.host;
        const c = d.campaign;
        const humans = d.hits.filter((h) => !+h.is_bot), bots = d.hits.filter((h) => +h.is_bot);
        const visits = d.visits.filter((v) => !+v.is_bot);
        const total = visits.reduce((s, v) => s + +v.duration_ms, 0);
        const sentDays = c.sent_at ? Math.floor((Date.now() - new Date(c.sent_at + 'T12:00')) / 86400000) : null;
        const last = visits[0];
        let advice = '';
        if (!+c.archived && c.channel === 'candidature') {
            if (!visits.length && sentDays != null && sentDays >= 7) advice = `<div class="advice"><span>${ic('alarm-clock')}</span><div><b>Pas encore ouverte, ${sentDays} jours après l'envoi.</b>Une relance courte est le bon réflexe à ce stade.</div></div>`;
            else if (last && !visits.some((v) => +v.converted)) {
                const tl = d.timeline[last.id] || [];
                const read = tl.filter((e) => e.type === 'sheet_close').sort((a, b) => b.value - a.value)[0];
                const back = visits.filter((v) => +v.visit_n > 1 && !+v.same_session).length;
                advice = `<div class="advice"><span>${ic('lightbulb')}</span><div><b>Ouverte ${ago(last.started_at)}, ${dur(+last.duration_ms)} sur le site${read ? `, surtout « ${esc(pname(read.target))} » (${dur(+read.value)})` : ''}${back ? `, et revenue ${back} fois` : ''}.</b>
                    ${back ? 'Un recruteur qui revient compare souvent les candidats : ' : ''}C'est le bon moment pour relancer${read ? ` en parlant de ${esc(pname(read.target))}` : ''}.</div></div>`;
            }
        }
        setView(`
            <p class="row"><a class="mono" href="#/candidatures">${ic('arrow-left')} Toutes les candidatures</a></p><br>
            <div class="grid g2">
                <section class="card"><header><h2>${esc(c.label)}</h2>${status({ ...c, visits: visits.length, last_visit: last && last.started_at })}</header>
                    <p class="muted">${esc([c.company, c.position, CHANNEL[c.channel]].filter(Boolean).join(' · '))}${c.sent_at ? ` · envoyée le ${new Date(c.sent_at + 'T12:00').toLocaleDateString('fr-FR')}` : ''} · créée ${ago(c.created_at)}</p>
                    ${c.wrote_at ? `<p><span class="chip chip--ok">${ic('send')} t'a écrit le ${dt(c.wrote_at)}</span> <span class="muted">Le message reçu par e-mail indique ce lien.</span></p>` : ''}
                    ${c.notes ? `<p class="note">${esc(c.notes)}</p>` : ''}<br>
                    <div class="link-box"><code>${esc(linkOf(c))}</code><button class="btn btn--sm btn--blue" data-copy="https://${esc(linkOf(c))}">Copier le lien</button></div>
                    <p class="mono muted">À coller dans ta candidature : « Portfolio : ${esc(linkOf(c))} »</p><br>
                    ${qrBlock(c)}<br>
                    <div class="row"><button class="btn btn--sm btn--line" id="c-edit">Modifier</button>
                        <button class="btn btn--sm btn--line" id="c-arch">${+c.archived ? 'Désarchiver' : 'Archiver'}</button>
                        ${!+c.hits && !d.visits.length ? '<button class="btn btn--sm btn--bad" id="c-del">Supprimer</button>' : ''}
                        <button class="btn btn--sm" id="c-filter">Filtrer tout le tableau de bord sur ce lien</button></div>
                    <div id="c-edit-box"></div>
                </section>
                <section class="grid">
                    ${advice}
                    <div class="kpis g2">
                        ${kpi('Clics sur le lien', n(humans.filter((h) => !+h.via_qr).length), '', humans.length ? `premier ${ago(humans[humans.length - 1].at)}` : 'jamais ouvert')}
                        ${kpi('Scans du QR code', n(humans.filter((h) => +h.via_qr).length), '')}
                        ${kpi('Visites', n(visits.length), '', `${dur(total)} au total`)}
                        ${kpi('Aperçus de robots', n(bots.length), '', bots.length ? esc([...new Set(bots.map((b) => b.browser))].join(', ')) : 'LinkedIn, Slack… génèrent un aperçu')}
                    </div>
                    <section class="card"><h2>Projets regardés</h2>${table([
                        { h: 'Projet', v: (r) => `<b>${esc(pname(r.id))}</b>` }, { h: 'Ouvertures', r: 1, v: (r) => n(r.opens) }, { h: 'Temps de lecture', r: 1, v: (r) => dur(+r.read_ms) },
                    ], d.projects.filter((p) => p.id), { empty: 'Aucune fiche ouverte.' })}</section>
                </section>
            </div>
            <h2 class="section-title">Visites (${visits.length})</h2>
            <section class="card">${d.visits.map((v) => {
                const tl = d.timeline[v.id] || [];
                return `<details class="visit"${v === d.visits[0] ? ' open' : ''}><summary><b>${dt(v.started_at)}</b><span class="muted">${ago(v.started_at)}</span>
                    <span>${flag(v.country)} ${devIc(v.device)} · ${esc(v.browser || '')}</span>${netChip(v.net_org, v.net_kind)}<span>${dur(+v.duration_ms)}</span><span>${v.max_scroll} % de la page</span>${humanChip(v)}
                    ${+v.visit_n > 1 && !+v.same_session ? `<span class="chip chip--blue">${ic('repeat')} ${nth(+v.visit_n)}${v.days_since != null ? `, ${+v.days_since} j après` : ''}</span>` : ''}
                    ${+v.camp_return ? `<span class="chip chip--o">${ic('undo-2')} revenue sans le lien</span>` : ''}
                    ${+v.converted ? '<span class="chip chip--ok">message envoyé</span>' : +v.form_started ? '<span class="chip chip--warn">formulaire commencé</span>' : ''}
                    ${+v.is_bot ? `<span class="chip" title="${esc(botLabel(v.bot_reason))}">${ic('bot')} robot</span>` : ''}<button class="btn btn--sm btn--line" data-visit="${v.id}">Tout le détail</button></summary>
                    <ol class="timeline"><li><span class="t">0:00</span>arrivée</li>${tl.map((e) => `<li><span class="t">${clock(e.t_ms)}</span>${describe(e)}</li>`).join('')}</ol></details>`;
            }).join('') || '<p class="empty">Aucune visite avec JavaScript pour ce lien.</p>'}</section>
            <h2 class="section-title">Passages par le lien</h2>
            <section class="card">${table([
                { h: 'Quand', v: (h) => `${dt(h.at)} <span class="muted">${ago(h.at)}</span>` },
                { h: 'Via', v: (h) => (+h.is_bot ? `<span class="chip">aperçu ${esc(h.browser)}</span>` : +h.via_qr ? `${ic('qr-code')} QR code` : 'lien') },
                { h: 'Pays', v: (h) => `${flag(h.country)} ${esc(regionName(h.country))}` },
                { h: 'Réseau', v: (h) => netChip(h.net_org, h.net_kind) },
                { h: 'Appareil', v: (h) => `${devIc(h.device)}${+h.is_bot ? '' : ' · ' + esc(h.browser || '')}` },
            ], d.hits, { empty: 'Le lien n\'a pas encore été ouvert.' })}</section>`);
        $$('[data-copy]', view()).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy)));
        $$('[data-visit]', view()).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); openVisit(b.dataset.visit); }));
        bindQr(c);
        $('#c-arch').addEventListener('click', async () => { await api('campaign_archive', { body: { id: c.id } }); vCampaign(id); });
        const del = $('#c-del');
        if (del) del.addEventListener('click', async () => { if (!confirm('Supprimer ce lien ?')) return; await api('campaign_delete', { body: { id: c.id } }); location.hash = '#/candidatures'; });
        $('#c-filter').addEventListener('click', () => { S.f.campaign = String(c.id); S.f.range = 'all'; sessionStorage.setItem('stats-f', JSON.stringify(S.f)); location.hash = '#/apercu'; });
        $('#c-edit').addEventListener('click', () => {
            $('#c-edit-box').innerHTML = `<br><form class="form" id="c-edit-form">
                <div class="field"><label>Libellé</label><input name="label" value="${esc(c.label)}" required maxlength="80"></div>
                <div class="two"><div class="field"><label>Entreprise</label><input name="company" value="${esc(c.company || '')}"></div><div class="field"><label>Poste</label><input name="position" value="${esc(c.position || '')}"></div></div>
                <div class="two"><div class="field"><label>Canal</label><select name="channel">${Object.entries(CHANNEL).map(([k, l]) => `<option value="${k}"${k === c.channel ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
                    <div class="field"><label>Envoyée le</label><input name="sent_at" type="date" value="${esc(c.sent_at || '')}"></div></div>
                <div class="field"><label>Notes</label><textarea name="notes" rows="3">${esc(c.notes || '')}</textarea></div>
                <button class="btn" type="submit">Enregistrer</button></form>`;
            $('#c-edit-form').addEventListener('submit', async (e) => { e.preventDefault(); await api('campaign_save', { body: { ...Object.fromEntries(new FormData(e.target)), id: c.id } }); toast('Enregistré'); vCampaign(id); });
        });
    }

    /* ------------------------------------------------------------ Lecture */
    async function vReading() {
        filterBar('Lecture de la page');
        const d = await api('reading');
        const T = d.total;
        const dw = Object.fromEntries(d.dwell.map((r) => [r.section, r]));
        const first = Object.fromEntries(d.first_seen.map((r) => [r.section, +r.avg_ms]));
        const exits = Object.fromEntries(d.exits.map((r) => [d.order[+r.bit], +r.n]));
        setView(`
            <div class="grid g2">
                <section class="card span2"><header><h2>Jusqu'où les visiteurs vont</h2><a class="btn btn--sm btn--line" href="#/chaleur" data-hm-mode="scroll">${ic('flame')} Voir sur le site</a></header>
                    <p class="sub">Part des ${n(T)} visites qui ont vu chaque section, dans l'ordre de la page</p>
                    ${funnel(d.sections.map((s) => ({ label: esc(sname(s.section)), n: s.seen })))}</section>
                <section class="card"><h2>Temps passé par section</h2><p class="sub">Temps moyen, pour les visites qui l'ont vue</p>
                    ${table([
                        { h: 'Section', v: (r) => esc(sname(r.section)) },
                        { h: 'Temps moyen', r: 1, v: (r) => dur(dw[r.section] ? dw[r.section].ms / Math.max(1, +dw[r.section].visits) : null) },
                        { h: 'Atteinte après', r: 1, v: (r) => dur(first[r.section]) },
                        { h: 'Dernière vue', r: 1, v: (r) => pcs(exits[r.section] || 0, T) },
                    ], d.sections, { sort: true })}
                    <p class="muted mono">« Dernière vue » : part des visites qui sont parties après cette section.</p></section>
                <section class="card"><h2>Défilement maximal</h2>${hbars(d.scroll, { label: (r) => esc(r.k), total: T })}
                    <h2 class="section-title">Part des visites encore là à…</h2>
                    ${bars(d.reach.map((r) => ({ ...r, day: r.p + ' %' })), { keys: ['n'], labels: ['Visites'], fmtX: (x) => x, h: 140 })}</section>
            </div>`);
    }
    function hmParams(extra = {}) { const [from, to] = range(); return new URLSearchParams({ hm_from: from, hm_to: to, hm_device: S.f.device, ...extra }).toString(); }

    /* ------------------------------------------------------------ Projets */
    async function vProjects() {
        filterBar('Projets');
        const d = await api('projects');
        const T = d.total;
        const cta = {};
        d.ctas.forEach((c) => { cta[c.id] = cta[c.id] || {}; cta[c.id][c.kind] = +c.n; });
        const rows = d.projects.filter((p) => p.id).sort((a, b) => b.opens - a.opens);
        setView(`
            <section class="card"><header><h2>Fiches projet</h2><span class="mono muted">${n(T)} visites</span></header>
                ${table([
                    { h: 'Projet', v: (r) => `<b>${esc(pname(r.id))}</b>` },
                    { h: 'Ouvertures', r: 1, v: (r) => n(r.opens) },
                    { h: '% visites', r: 1, v: (r) => pcs(+r.visits, T) },
                    { h: 'Lecture médiane', r: 1, v: (r) => dur(r.median_ms) },
                    { h: 'Lu (médiane)', r: 1, v: (r) => (r.median_pct == null ? '—' : r.median_pct + ' %') },
                    { h: 'Lues à 90 %+', r: 1, v: (r) => n(r.read_full) },
                    { h: 'Vidéo regardée', r: 1, v: (r) => n(r.video_views || 0), title: '15 s distinctes de visionnage ou 90 % de la vidéo atteints, dans une même visite' },
                    { h: 'Visionnage médian', r: 1, v: (r) => (r.video_watch_s == null ? '—' : dur(r.video_watch_s * 1000) + ' · ' + r.video_watch_pct + ' %') },
                    { h: 'Vidéo lancée / tentée', r: 1, v: (r) => n(r.video) },
                    { h: '« Parler du projet »', r: 1, v: (r) => n((cta[r.id] || {}).talk || 0) },
                    { h: 'Démo demandée', r: 1, v: (r) => n((cta[r.id] || {}).demo || 0) },
                ], rows, { empty: 'Aucune fiche ouverte sur cette période.', sort: true })}</section><br>
            <div class="grid g3">
                <section class="card"><h2>D'où les fiches sont ouvertes</h2>${hbars(d.sources, { label: (r) => esc(SRC[r.src] || r.src || '?') })}</section>
                <section class="card"><h2>Filtres et compétences cliqués</h2>${hbars(d.filters, { label: (r) => esc(filterName(r.target || '')) })}
                    <p class="muted">« Voir les autres projets » (mobile) : <b>${n(d.grid_more)}</b></p></section>
                <section class="card"><h2>Liens sortants</h2>${hbars(d.outbound, { label: (r) => esc(r.target), empty: 'Aucun lien sortant cliqué.' })}</section>
                <section class="card"><h2>Frise du parcours</h2>${hbars(d.timeline, { label: (r) => esc(r.target), empty: 'Aucun clic sur la frise.' })}</section>
            </div>`);
    }

    /* ------------------------------------------------------------ Contact */
    async function vContact() {
        filterBar('Contact');
        const d = await api('contact');
        const F = Object.fromEntries(d.funnel.map((s) => [s.k, s.n]));
        const L = { visits: 'Visites', saw_contact: 'Voient la section Contact', form_view: 'Voient le formulaire', form_start: 'Commencent', field_name: 'Remplissent le nom',
            field_email: 'Remplissent l\'email', field_message: 'Écrivent le message', submit: 'Cliquent sur Envoyer', sent: 'Message envoyé' };
        const out = Object.fromEntries(d.outcomes.map((o) => [o.k, +o.n]));
        const mail = Object.fromEntries(d.mail.map((m) => [m.k, +m.n]));
        setView(`
            <div class="kpis">
                ${kpi('Messages envoyés', n(F.sent), '', `${pcs(F.sent, F.visits)} des visites`)}
                ${kpi('Formulaires abandonnés', n(d.abandon), '', `${pcs(d.abandon, F.form_start)} des formulaires commencés`)}
                ${kpi('Email affiché', n(mail.reveal || 0), '', `copié ${n(mail.copy || 0)} fois · ouvert ${n(mail.open || 0)} fois`)}
                ${kpi('Temps avant l\'envoi', dur(d.median_time_to_send_ms), '', 'médiane, depuis l\'arrivée sur le site')}
            </div>
            <div class="grid g2">
                <section class="card span2"><h2>Entonnoir du formulaire</h2>${funnel(d.funnel.map((s) => ({ label: L[s.k], n: s.n })))}</section>
                <section class="card"><h2>Champs qui bloquent</h2>${hbars(Object.entries(d.errors).map(([k, v]) => ({ k, n: v })), { label: (r) => esc({ name: 'Nom', email: 'Email', message: 'Message', template: 'Modèle envoyé sans être complété' }[r.k] || r.k), orange: true, empty: 'Aucune erreur de saisie.' })}
                    <h2 class="section-title">Résultat des envois</h2>
                    <p>Envoyés : <b>${n(out.sent || 0)}</b> · refusés (champ manquant) : <b>${n(out.error || 0)}</b> · trop rapides : <b>${n(out.too_fast || 0)}</b> · limite atteinte : <b>${n(out.too_many || 0)}</b> · échec réseau : <b>${n(out.fail || 0)}</b> · robots piégés : <b>${n(out.honeypot || 0)}</b></p></section>
                <section class="card"><h2>Boutons qui mènent au formulaire</h2>${hbars(d.prefill, { label: (r) => esc(PREFILL[r.k] || r.k), sub: (r) => `${pcs(+r.conv, +r.visits)} envoient` })}
                    <h2 class="section-title">Type de message envoyé</h2>${hbars(d.types, { label: (r) => esc(PREFILL[r.k] || r.k || '?'), empty: 'Aucun message.' })}</section>
                <section class="card span2"><h2>Taux de contact par provenance</h2>${table([
                    { h: 'Provenance', v: (r) => esc(KIND[r.k] || r.k) }, { h: 'Visites', r: 1, v: (r) => n(r.n) },
                    { h: 'Formulaires commencés', r: 1, v: (r) => n(r.started) }, { h: 'Messages', r: 1, v: (r) => n(r.conv) }, { h: 'Taux', r: 1, v: (r) => pcs(+r.conv, +r.n) },
                ], d.by_kind, { sort: true })}</section>
            </div>`);
    }

    /* ------------------------------------------------------------ Clics */
    async function vClicks() {
        filterBar('Clics');
        const d = await api('clicks');
        setView(`
            <section class="card card--blue"><div class="row row--between"><div><h2>${ic('flame')} Voir ces clics sur le site</h2>
                <p>La carte de chaleur affiche le vrai site avec les clics par-dessus, en largeur ordinateur, tablette ou mobile.</p></div>
                <a class="btn" href="#/chaleur">${ic('arrow-right')} Ouvrir la carte de chaleur</a></div></section><br>
            <section class="card"><header><h2>Éléments cliqués</h2><span class="mono muted">${n(d.clicks)} clics · ${n(d.total)} visites</span></header>
                ${table([
                    { h: 'Élément', v: (r) => `<b>${esc(tname(r.section, r.target))}</b><br><span class="sel">${esc(r.target)}</span>` },
                    { h: 'Section', v: (r) => esc(sname(r.section)) + (r.section === '#sheet' && r.project ? ` (${esc(pname(r.project))})` : '') },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) },
                    { h: 'Visites', r: 1, v: (r) => `${n(r.visits)}<br><span class="muted">${pcs(+r.visits, d.total)}</span>` },
                    { h: 'Mobile', r: 1, v: (r) => pcs(+r.mobile, +r.clicks) },
                    { h: 'Sans effet', r: 1, v: (r) => (+r.dead_ui ? `<span class="down">${n(r.dead_ui)}</span>` : '0') + (+r.dead_text ? `<br><span class="muted">+${r.dead_text} texte</span>` : '') },
                    { h: 'Répétés', r: 1, v: (r) => (+r.rage ? `<span class="down">${n(r.rage)}</span>` : '0') },
                    { h: '', v: (r) => `<button class="btn btn--sm btn--line" data-hm-focus="${esc(JSON.stringify({ section: r.section, target: r.target, project: r.section === '#sheet' ? r.project : null }))}">${ic('eye')} Sur la carte</button>` },
                ], d.targets, { sort: true })}</section>`);
        $$('[data-hm-focus]').forEach((b) => b.addEventListener('click', () => { sessionStorage.setItem('hm-focus', b.dataset.hmFocus); location.hash = '#/chaleur'; }));
    }

    /* ------------------------------------------------------------ Carte de chaleur : le vrai site dans un cadre, avec le calque */
    const HM_WIDTHS = [['1440', 'Ordinateur', 'monitor', 1440, 900], ['1280', 'Portable', 'laptop', 1280, 800], ['820', 'Tablette', 'tablet', 820, 1180], ['390', 'Mobile', 'smartphone', 390, 844]];
    const HM_MODES = [['click', 'Clics', 'mouse-pointer-click'], ['dead', 'Clics sans effet', 'circle-x'], ['rage', 'Clics répétés', 'zap'], ['scroll', 'Défilement', 'arrow-down-to-line'], ['attention', 'Attention', 'timer']];
    const hm = JSON.parse(sessionStorage.getItem('stats-hm') || 'null') || { mode: 'click', width: '1440', device: 'all', radius: 26, labels: true, layer: true };
    const hmSave = () => sessionStorage.setItem('stats-hm', JSON.stringify(hm));
    let hmStats = null;
    addEventListener('message', (e) => {
        if (e.origin !== location.origin || !e.data || !e.data.hm) return;
        if (e.data.hm === 'auth') { S.me = null; renderLogin(); return; }
        if (e.data.hm === 'stats') { hmStats = e.data; renderHmSide(); }
    });
    function hmFrame() { return $('#hm-frame'); }
    function hmApi() { const f = hmFrame(); try { return f && f.contentWindow && f.contentWindow.HM; } catch { return null; } }
    function hmUrl() {
        const [from, to] = range();
        return `/?${new URLSearchParams({ heatmap: '1', hm_embed: '1', hm_mode: hm.mode, hm_from: from, hm_to: to, hm_device: hm.device, hm_radius: hm.radius, hm_labels: hm.labels ? '1' : '0' })}`;
    }
    function fitFrame() {
        const box = $('#hm-stage'), wrap = $('#hm-scale'), f = hmFrame();
        if (!box || !f) return;
        const [, , , fw, fh] = HM_WIDTHS.find((x) => x[0] === hm.width);
        const avail = box.clientWidth - 2, maxH = Math.max(420, innerHeight - box.getBoundingClientRect().top - 24);
        const k = Math.min(1, avail / fw, maxH / fh);
        f.style.width = fw + 'px'; f.style.height = fh + 'px';
        wrap.style.width = Math.round(fw * k) + 'px'; wrap.style.height = Math.round(fh * k) + 'px';
        f.style.transform = `scale(${k})`;
        $('#hm-zoom').textContent = `${fw} × ${fh} px · affiché à ${Math.round(k * 100)} %`;
    }
    function renderHmSide() {
        const side = $('#hm-side');
        if (!side) return;
        const st = hmStats;
        const clicks = ['click', 'dead', 'rage'].includes(hm.mode);
        if (!st) { side.innerHTML = '<p class="muted">Chargement du site…</p>'; return; }
        const list = st.targets.slice().sort((a, b) => b.n - a.n);
        const hidden = list.filter((t) => !t.placed);
        side.innerHTML = `
            <div class="kpis g2">
                ${kpi('Visites', n(st.total), '', `${day(st.range[0])} au ${day(st.range[1])}`)}
                ${clicks ? kpi(hm.mode === 'click' ? 'Clics' : hm.mode === 'dead' ? 'Clics sans effet' : 'Clics répétés', n(st.clicks), '', `${n(st.placed)} placés à ${st.width} px (${pcs(st.placed, st.clicks)})`) : kpi('Largeur', `${st.width} px`, '', '')}
            </div>
            <p class="legend-grad"><i></i><span>peu</span><span>beaucoup</span></p>
            ${clicks ? `<h3 class="section-title">Éléments (${list.length})</h3>
            <ul class="hm-list">${list.slice(0, 60).map((t) => `<li class="${t.placed ? '' : 'is-off'}"><button data-hm-focus="${esc(JSON.stringify({ section: t.section, target: t.target, project: t.project }))}">
                <span><b>${esc(tname(t.section, t.target))}</b><small>${esc(sname(t.section))}${t.project ? ' · ' + esc(pname(t.project)) : ''}${t.placed ? '' : ' · non affiché à cette largeur'}</small></span>
                <span class="num">${n(t.n)}<small>${pcs(t.n, st.clicks)}</small></span></button></li>`).join('') || '<li class="empty">Aucun clic sur cette période.</li>'}</ul>
            ${hidden.length ? `<p class="note">${ic('info')} ${n(hidden.reduce((s, t) => s + t.n, 0))} clic(s) portent sur des éléments absents à ${st.width} px : bouton menu (mobile), fiche projet fermée, projets repliés. Clique sur l'élément pour l'ouvrir, ou change de largeur.</p>` : ''}`
            : `<p class="muted">${hm.mode === 'scroll' ? 'Chaque bande de la page est assombrie selon la part des visites qui ne l\'ont pas atteinte ; la ligne orange donne le pourcentage tous les 10 % de la page.' : 'Chaque section est colorée selon le temps moyen passé dessus par visite : du bleu (peu) au rouge (beaucoup).'}</p>`}`;
        $$('[data-hm-focus]', side).forEach((b) => b.addEventListener('click', () => focusHm(JSON.parse(b.dataset.hmFocus))));
        applyStyles(side);
    }
    function focusHm(t) {
        const api = hmApi();
        if (!api) return;
        const r = api.focus(t);
        if (r === false) toast('Élément introuvable à cette largeur : essaie une autre largeur.');
    }
    async function vHeat() {
        filterBar('Carte de chaleur');
        hmStats = null;
        const pending = sessionStorage.getItem('hm-focus');
        const modeReq = sessionStorage.getItem('hm-mode');
        if (modeReq) { hm.mode = modeReq; sessionStorage.removeItem('hm-mode'); hmSave(); }
        setView(`
            <div class="hm-bar">
                <div class="seg" role="group" aria-label="Type de carte">${HM_MODES.map(([k, l, i]) => `<button data-mode="${k}" class="${hm.mode === k ? 'is-on' : ''}">${ic(i)} ${l}</button>`).join('')}</div>
                <div class="seg" role="group" aria-label="Largeur d'écran">${HM_WIDTHS.map(([k, l, i]) => `<button data-width="${k}" class="${hm.width === k ? 'is-on' : ''}" title="${k} px">${ic(i)} ${l}</button>`).join('')}</div>
                <label class="ctl">Clics faits sur <select id="hm-device">${[['all', 'tous les appareils'], ['desktop', 'ordinateur'], ['mobile', 'mobile'], ['tablet', 'tablette']].map(([k, l]) => `<option value="${k}"${hm.device === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
                <label class="ctl">Rayon <input type="range" id="hm-radius" min="10" max="60" value="${hm.radius}"></label>
                <label class="ctl"><input type="checkbox" id="hm-labels"${hm.labels ? ' checked' : ''}> chiffres</label>
                <label class="ctl"><input type="checkbox" id="hm-layer"${hm.layer ? ' checked' : ''}> calque</label>
                <button class="btn btn--sm btn--line" id="hm-reload" title="Recharger le site">${ic('refresh-cw')}</button>
                <a class="btn btn--sm btn--line" id="hm-full" target="_blank" rel="noopener">${ic('external-link')} Plein écran</a>
            </div>
            <div class="hm">
                <div class="hm__stage" id="hm-stage"><p class="mono muted" id="hm-zoom"></p><div class="hm__scale" id="hm-scale"><iframe id="hm-frame" title="Le site avec la carte de chaleur" src="${esc(hmUrl())}"></iframe></div></div>
                <aside class="hm__side card" id="hm-side"></aside>
            </div>`);
        renderHmSide();
        const f = hmFrame();
        const sync = () => { const a = hmApi(); if (a) a.set({ mode: hm.mode, device: hm.device, radius: +hm.radius, labels: hm.labels, visible: hm.layer }); };
        f.addEventListener('load', () => {
            sync();
            const want = sessionStorage.getItem('hm-focus');
            if (want) { sessionStorage.removeItem('hm-focus'); setTimeout(() => focusHm(JSON.parse(want)), 900); }
        });
        if (pending && hm.mode !== 'click') { hm.mode = 'click'; hmSave(); }
        $('#hm-full').href = hmUrl().replace('&hm_embed=1', '');
        fitFrame();
        $$('.hm-bar [data-mode]').forEach((b) => b.addEventListener('click', () => {
            hm.mode = b.dataset.mode; hmSave(); hmStats = null;
            $$('.hm-bar [data-mode]').forEach((x) => x.classList.toggle('is-on', x === b));
            renderHmSide(); sync(); $('#hm-full').href = hmUrl().replace('&hm_embed=1', '');
        }));
        $$('.hm-bar [data-width]').forEach((b) => b.addEventListener('click', () => {
            hm.width = b.dataset.width; hmSave(); hmStats = null;
            $$('.hm-bar [data-width]').forEach((x) => x.classList.toggle('is-on', x === b));
            fitFrame(); renderHmSide();
        }));
        $('#hm-device').addEventListener('change', (e) => { hm.device = e.target.value; hmSave(); hmStats = null; renderHmSide(); sync(); });
        $('#hm-radius').addEventListener('input', (e) => { hm.radius = +e.target.value; hmSave(); sync(); });
        $('#hm-labels').addEventListener('change', (e) => { hm.labels = e.target.checked; hmSave(); sync(); });
        $('#hm-layer').addEventListener('change', (e) => { hm.layer = e.target.checked; hmSave(); sync(); });
        $('#hm-reload').addEventListener('click', () => { hmStats = null; renderHmSide(); f.src = hmUrl(); });
    }
    addEventListener('resize', () => { if (location.hash.startsWith('#/chaleur')) fitFrame(); });
    document.addEventListener('click', (e) => { const a = e.target.closest('[data-hm-mode]'); if (a) sessionStorage.setItem('hm-mode', a.dataset.hmMode); });

    /* ------------------------------------------------------------ Frictions */
    async function vFrictions() {
        filterBar('Frictions');
        const d = await api('frictions');
        const ui = d.dead.filter((r) => r.kind === 'ui'), txt = d.dead.filter((r) => r.kind !== 'ui');
        setView(`
            <div class="kpis">
                ${kpi('Clics sans effet (éléments d\'interface)', n(ui.reduce((s, r) => s + +r.n, 0)), '', `sur ${n(ui.length)} élément(s)`)}
                ${kpi('Clics répétés', n(d.rage.reduce((s, r) => s + +r.n, 0)), '', '3 clics ou plus en 0,8 s au même endroit')}
                ${kpi('Erreurs JavaScript', n(d.errors.reduce((s, r) => s + +r.n, 0)), '', `${n(d.errors.length)} erreur(s) différente(s)`)}
                ${kpi('Chargements lents', n(d.slow), '', `${pcs(d.slow, d.total)} des visites · plus grand élément affiché après 4 s`)}
            </div>
            ${d.video_wanted.length ? `<div class="advice"><span>${ic('clapperboard')}</span><div><b>Des visiteurs essaient de lancer des vidéos qui n'existent pas encore :</b>
                ${d.video_wanted.map((v) => `${esc(pname(v.id))} (${v.visits} visite${v.visits > 1 ? 's' : ''})`).join(', ')}. Ce sont les vidéos à tourner en premier (voir docs/VIDEOS.md).</div></div><br>` : ''}
            <div class="grid g2">
                <section class="card"><h2>Clics sans effet sur des éléments d'interface</h2><p class="sub">Les visiteurs pensent que c'est cliquable : à rendre cliquable ou à clarifier</p>
                    ${table([{ h: 'Élément', v: (r) => `${esc(tname(r.section, r.target))}<br><span class="sel">${esc(sname(r.section))}</span>` }, { h: 'Clics', r: 1, v: (r) => n(r.n) }, { h: 'Visites', r: 1, v: (r) => n(r.visits) }], ui, { empty: 'Aucun.' })}</section>
                <section class="card"><h2>Clics répétés</h2>${table([{ h: 'Élément', v: (r) => esc(tname(r.section, r.target)) }, { h: 'Fois', r: 1, v: (r) => n(r.n) }, { h: 'Max d\'affilée', r: 1, v: (r) => n(r.max_clicks) }], d.rage, { empty: 'Aucun.' })}
                    <h2 class="section-title">Clics sur du texte</h2>${table([{ h: 'Élément', v: (r) => esc(tname(r.section, r.target)) }, { h: 'Clics', r: 1, v: (r) => n(r.n) }], txt.slice(0, 10), { empty: 'Aucun.' })}</section>
                <section class="card span2"><h2>Erreurs JavaScript</h2>${table([
                    { h: 'Message', v: (r) => `<span class="sel">${esc(r.message)}</span>` }, { h: 'Fichier', v: (r) => esc(`${r.file || '?'}:${r.line || '?'}`) },
                    { h: 'Fois', r: 1, v: (r) => n(r.n) }, { h: 'Visites', r: 1, v: (r) => n(r.visits) }, { h: 'Navigateurs', v: (r) => esc(r.browsers || '') }, { h: 'Dernière', v: (r) => ago(r.last) },
                ], d.errors, { empty: `${ic('circle-check')} Aucune erreur JavaScript.` })}</section>
            </div>`);
    }

    /* ------------------------------------------------------------ Vitesse */
    async function vPerf() {
        filterBar('Vitesse réelle');
        const legacy = sessionStorage.getItem('perf-legacy') === '1';
        const d = await api('perf', { params: qs(legacy ? { legacy: 1 } : {}) });
        const NAMES = { lcp: ['Affichage du contenu principal (LCP)', 'gauge'], inp: ['Réaction aux clics (INP)', 'mouse-pointer-click'], cls: ['Stabilité de la mise en page (CLS)', 'layers'],
            fcp: ['Premier affichage (FCP)', 'eye'], ttfb: ['Réponse du serveur (TTFB)', 'zap'] };
        const fmt = (m, v) => (v == null ? '—' : m === 'cls' ? (v / 1000).toFixed(3).replace('.', ',') : `${n(v)} ms`);
        const rate = (m, v) => { const [g, p] = d.thresholds[m]; return v == null ? '' : v <= g ? 'chip--ok' : v <= p ? 'chip--warn' : 'chip--bad'; };
        const verdict = (m, v) => { const [g, p] = d.thresholds[m]; return v == null ? '' : v <= g ? 'bon' : v <= p ? 'à améliorer' : 'mauvais'; };
        const st = d.states || {};
        const off = (st.hidden || 0) + (st.prerender || 0);
        const devs = Object.keys(d.devices);
        const card = (m, s) => `<section class="card vital">
                <p class="mono muted">${ic(NAMES[m][1])} ${NAMES[m][0]}</p><p class="vital__v"><span class="chip ${rate(m, s.p75)}">${fmt(m, s.p75)}</span> <span class="muted">${verdict(m, s.p75)}</span></p>
                <p class="muted">75 % des visites font mieux · médiane ${fmt(m, s.p50)} · pire ${fmt(m, s.max)}</p>
                <div class="vital__bar"><i data-w="${s.good ?? 0}"></i><i data-w="${s.good == null ? 0 : 100 - s.good - s.poor}"></i><i data-w="${s.poor ?? 0}"></i></div>
                <p class="mono muted">${s.good ?? '—'} % bon · ${s.poor ?? '—'} % mauvais · ${n(s.n)} mesure${s.n > 1 ? 's' : ''}</p></section>`;
        const phases = (r) => {
            const t = (+r.wait || 0) + (+r.code || 0) + (+r.paint || 0) || 1;
            return `<div class="phases" data-tip="Attente : ${n(r.wait)} ms\nCode : ${n(r.code)} ms\nAffichage : ${n(r.paint)} ms"><i class="ph-w" data-w="${(r.wait / t) * 100}"></i><i class="ph-c" data-w="${(r.code / t) * 100}"></i><i class="ph-p" data-w="${(r.paint / t) * 100}"></i></div>`;
        };
        const buildName = (b) => (b === '?' || !b ? 'avant le suivi des versions' : b);
        setView(`
            <div class="note">${ic('info')} <b>Ce que mesure cette page :</b> les temps vécus par les vrais visiteurs, appareil par appareil.
                Une page ouverte en arrière-plan (nouvel onglet, aperçu préchargé par Instagram ou Facebook) n'a pas de temps de chargement : il mesurerait le moment où l'onglet est regardé, pas le site.
                ${off ? `<br><b>${n(off)}</b> visite${off > 1 ? 's' : ''} écartée${off > 1 ? 's' : ''} des temps de chargement sur la période (${n(st.hidden || 0)} en arrière-plan, ${n(st.prerender || 0)} préchargée${(st.prerender || 0) > 1 ? 's' : ''}).` : ''}
                ${st.legacy ? `<br>${n(st.legacy)} visite${st.legacy > 1 ? 's' : ''} d'avant le 13/12/2026, quand cet état n'était pas relevé : ${legacy ? '<b>incluses</b>' : '<b>écartées</b>'} des temps de chargement.
                    <button class="btn btn--sm btn--line" id="perf-legacy">${legacy ? 'Les écarter' : 'Les inclure quand même'}</button>` : ''}</div><br>
            ${devs.length ? devs.map((dev) => `<h2 class="section-title">${dev === 'all' ? 'Tous les appareils' : devIc(dev)}</h2>
                <div class="grid g5">${Object.entries(d.devices[dev]).map(([m, s]) => card(m, s)).join('')}</div>`).join('') : '<p class="empty">Aucune mesure sur cette période.</p>'}
            <div class="grid g2">
                <section class="card span2"><h2>${ic('mouse-pointer-click')} Ce qui rend les clics lents</h2>
                    <p class="sub">Pour chaque visite, l'interaction la plus lente et l'élément touché. Attente : le navigateur était occupé ; code : le travail lancé par le clic ; affichage : le calcul de la nouvelle image.</p>
                    ${table([
                        { h: 'Élément', v: (r) => `<b>${esc(tname(null, r.el))}</b><br><span class="sel">${esc(r.el)}</span>` },
                        { h: 'Geste', v: (r) => esc(r.ev || '') },
                        { h: 'Mesures', r: 1, v: (r) => `${n(r.n)}${r.mobile ? `<br><span class="muted mono">${n(r.mobile)} mobile</span>` : ''}` },
                        { h: '75 %', r: 1, v: (r) => `<span class="chip ${rate('inp', r.p75)}">${fmt('inp', r.p75)}</span>` },
                        { h: 'Pire', r: 1, v: (r) => fmt('inp', r.max) },
                        { h: 'Attente · code · affichage', v: (r) => `${phases(r)}<span class="mono muted">${n(r.wait)} · ${n(r.code)} · ${n(r.paint)} ms</span>` },
                    ], d.inp_elements, { empty: 'Aucune interaction de plus de 16 ms mesurée.', sort: true })}</section>
                <section class="card"><h2>${ic('gauge')} Plus grand élément affiché</h2><p class="sub">L'élément qui fixe le LCP, et son 75e centile</p>
                    ${table([{ h: 'Élément', v: (r) => (r.el === '?' ? '<span class="muted">non relevé</span>' : `${esc(tname(null, r.el))}<br><span class="sel">${esc(r.el)}</span>`) },
                        { h: 'Visites', r: 1, v: (r) => n(r.n) }, { h: 'LCP 75 %', r: 1, v: (r) => `<span class="chip ${rate('lcp', r.p75)}">${fmt('lcp', r.p75)}</span>` }], d.lcp_elements, { empty: 'Aucune mesure.' })}</section>
                <section class="card"><h2>${ic('history')} Par version du site</h2><p class="sub">Chaque mise en ligne a son numéro : on voit l'effet d'une correction</p>
                    ${table([{ h: 'Version', v: (r) => `<span class="sel">${esc(buildName(r.k))}</span><br><span class="muted mono">${dt(r.first)} au ${dt(r.last)}</span>` },
                        { h: 'Visites', r: 1, v: (r) => n(r.n) }, { h: 'LCP', r: 1, v: (r) => fmt('lcp', r.lcp) }, { h: 'INP', r: 1, v: (r) => fmt('inp', r.inp) }, { h: 'CLS', r: 1, v: (r) => fmt('cls', r.cls) }], d.builds)}</section>
                <section class="card"><h2>LCP par jour (75 %)</h2>${bars(d.trend.map((r) => ({ ...r, v: r.lcp })), { keys: ['v'], labels: ['LCP 75 % (ms)'], h: 150 })}</section>
                <section class="card"><h2>INP par jour (75 %)</h2>${bars(d.trend.map((r) => ({ ...r, v: r.inp })), { keys: ['v'], labels: ['INP 75 % (ms)'], h: 150 })}</section>
                <section class="card span2"><h2>${ic('triangle-alert')} Les mesures les plus lentes</h2><p class="sub">Classées par écart au seuil « bon » de Google ; clique pour voir la visite</p>
                    ${table([
                        { h: 'Quand', v: (r) => `${dt(r.started_at)}<br><span class="muted">${ago(r.started_at)}</span>` },
                        { h: 'Visiteur', v: (r) => `${flag(r.country)} ${devIc(r.device)}<br><span class="muted">${esc(r.browser || '?')} ${esc(r.browser_v || '')} · ${esc(r.os || '')}</span>` },
                        { h: 'Venu de', v: (r) => esc(r.referrer || 'accès direct') + (r.connection ? `<br><span class="muted mono">${esc(r.connection)}</span>` : '') },
                        { h: 'LCP', r: 1, v: (r) => (r.lcp == null ? `<span class="muted">${r.load_state && r.load_state !== 'visible' ? 'arrière-plan' : '—'}</span>` : `<span class="chip ${rate('lcp', r.lcp)}">${fmt('lcp', r.lcp)}</span>`) },
                        { h: 'INP', r: 1, v: (r) => (r.inp == null ? '—' : `<span class="chip ${rate('inp', r.inp)}">${fmt('inp', r.inp)}</span>${r.inp_el ? `<br><span class="muted">${esc(tname(null, r.inp_el))}</span>` : ''}`) },
                        { h: 'CLS', r: 1, v: (r) => (r.cls == null ? '—' : `<span class="chip ${rate('cls', r.cls)}">${fmt('cls', r.cls)}</span>`) },
                        { h: 'Serveur', r: 1, v: (r) => fmt('ttfb', r.ttfb) },
                    ], d.worst, { empty: 'Aucune mesure.', rowAttr: (r) => `class="click" data-visit="${r.id}"` })}</section>
                <section class="card"><h2>Par navigateur</h2>${table([{ h: 'Navigateur', v: (r) => esc(r.k) }, { h: 'Visites', r: 1, v: (r) => n(r.n) }, { h: 'LCP', r: 1, v: (r) => fmt('lcp', r.lcp) }, { h: 'INP', r: 1, v: (r) => fmt('inp', r.inp) }], d.browsers)}</section>
                <section class="card"><h2>Par réseau</h2>${table([{ h: 'Réseau annoncé', v: (r) => esc(r.k === '?' ? 'inconnu (Safari, Firefox)' : r.k) }, { h: 'Visites', r: 1, v: (r) => n(r.n) }, { h: 'LCP', r: 1, v: (r) => fmt('lcp', r.lcp) }, { h: 'Serveur', r: 1, v: (r) => fmt('ttfb', r.ttfb) }], d.connections)}
                    <p class="muted">Seuils Google (75 % des visites) : LCP bon jusqu'à 2 500 ms, INP 200 ms, CLS 0,1, FCP 1 800 ms, TTFB 800 ms.</p></section>
            </div>`);
        const lg = $('#perf-legacy');
        if (lg) lg.addEventListener('click', () => { sessionStorage.setItem('perf-legacy', legacy ? '0' : '1'); vPerf(); });
        bindVisitRows();
    }

    /* ------------------------------------------------------------ Retours */
    async function vReturns() {
        filterBar('Retours');
        const d = await api('returns');
        const t = d.total, counted = +t.counted || 0;
        const rate = counted ? pcs(+t.returning, counted) : '—';
        const c = d.compare;
        const row = (label, f, l) => `<tr><td>${label}</td><td class="r">${f}</td><td class="r">${l}</td></tr>`;
        setView(`
            <div class="note">${ic('info')} Chaque navigateur garde un petit compteur sans identifiant (nombre de visites, jour de la dernière, code du lien de candidature pendant 90 jours).
                Une visite reprise moins de 30 min après la précédente est la même visite. Compté depuis le 13/12/2026${+t.visits - counted > 0 ? ` : ${n(+t.visits - counted)} visite${+t.visits - counted > 1 ? 's' : ''} de la période sans compteur (plus anciennes, ou navigateur qui bloque le stockage)` : ''}.</div><br>
            <div class="kpis">
                ${kpi('Visites de retour', n(t.returning), '', `${rate} des visites comptées`, 'repeat')}
                ${kpi('Premières visites', n(t.first), '', `${pcs(+t.first, counted)} des visites comptées`, 'user-round-check')}
                ${kpi('Candidatures revenues sans le lien', n(t.camp_return), '', 'le recruteur a retapé l\'adresse ou l\'a retrouvée dans son historique', 'undo-2')}
                ${kpi('Rechargements écartés', n(d.reloads), '', 'pages rechargées dans les 30 min : pas un retour', 'refresh-cw')}
            </div>
            <div class="grid g2">
                <section class="card span2"><h2>Nouveaux et revenants par jour</h2>
                    ${bars(d.series.map((r) => ({ ...r, first: +r.first, returning: +r.returning })), { keys: ['first', 'returning'], labels: ['Premières visites', 'Retours'] })}
                    <p class="legend"><span><i data-bg="#2430e6"></i>Premières visites</span><span><i data-bg="#ff5b2e"></i>Retours</span></p></section>
                <section class="card"><h2>Rang de la visite</h2>${hbars(d.rank, { label: (r) => esc(r.k), total: counted, empty: 'Pas encore de visite comptée.' })}</section>
                <section class="card"><h2>Délai avant de revenir</h2>${hbars(d.gap, { label: (r) => esc(r.k), empty: 'Personne n\'est encore revenu.' })}</section>
                <section class="card"><h2>Nouveaux et revenants comparés</h2><div class="table-wrap"><table><thead><tr><th></th><th class="r">Premières visites</th><th class="r">Retours</th></tr></thead><tbody>
                    ${row('Visites', n(c.first.n), n(c.returning.n))}
                    ${row('Durée médiane', dur(c.first.median_ms), dur(c.returning.median_ms))}
                    ${row('Défilement moyen', c.first.n ? c.first.scroll + ' %' : '—', c.returning.n ? c.returning.scroll + ' %' : '—')}
                    ${row('Ouvrent une fiche', pcs(c.first.sheets, c.first.n), pcs(c.returning.sheets, c.returning.n))}
                    ${row('Envoient un message', pcs(c.first.conv, c.first.n), pcs(c.returning.conv, c.returning.n))}
                </tbody></table></div></section>
                <section class="card"><h2>Taux de retour par provenance</h2>${table([{ h: 'Provenance', v: (r) => esc(KIND[r.k] || r.k) }, { h: 'Visites', r: 1, v: (r) => n(r.n) },
                    { h: 'Retours', r: 1, v: (r) => n(r.returning) }, { h: 'Taux', r: 1, v: (r) => pcs(+r.returning, +r.n) }], d.kinds, { empty: 'Pas encore de visite comptée.' })}</section>
                <section class="card span2"><h2>${ic('briefcase')} Candidatures qui reviennent</h2><p class="sub">Un recruteur qui revient compare souvent les candidats : bon moment pour relancer</p>
                    ${table([{ h: 'Candidature', v: (r) => `<b>${esc(r.label)}</b>${r.company ? `<br><span class="muted">${esc(r.company)}</span>` : ''}` },
                        { h: 'Visites', r: 1, v: (r) => n(r.visits) }, { h: 'Retours', r: 1, v: (r) => n(r.returns) }, { h: 'Sans le lien', r: 1, v: (r) => n(r.back) },
                        { h: 'Visites au plus', r: 1, v: (r) => nth(+r.max_n) }, { h: 'Dernier retour', v: (r) => `${dt(r.last_return)}<br><span class="muted">${ago(r.last_return)}</span>` }],
                        d.campaigns, { empty: 'Aucune candidature n\'est encore revenue.', rowAttr: (r) => `class="click" data-camp="${r.id}"` })}</section>
            </div>`);
        $$('[data-camp]', view()).forEach((tr) => tr.addEventListener('click', () => { location.hash = '#/candidatures/' + tr.dataset.camp; }));
    }

    /* ------------------------------------------------------------ Secrets */
    async function vEggs() {
        filterBar('Secrets');
        const d = await api('eggs');
        const T = d.total, g = d.gravity_stats || {};
        const hint = Object.fromEntries(d.hint.map((h) => [h.k, +h.n]));
        const desk = T - d.mobile_visits;
        setView(`
            <div class="kpis">
                ${kpi('Tsunami vu', n(d.tsunami), '', `${pcs(d.tsunami, T)} des visites ont changé de langue`, 'waves')}
                ${kpi('Gravité (code Konami)', n(d.gravity), '', `${pcs(d.gravity, desk)} des visites sur ordinateur`, 'orbit')}
                ${kpi('hire() dans la console', n(d.hire), '', `${pcs(d.hire, T)} des visites`, 'terminal')}
                ${kpi('Démo de chiffrement', n(d.crypto), '', `${pcs(d.crypto, T)} ont tapé dans la démo`, 'lock')}
            </div>
            <div class="grid g3">
                <section class="card"><h2>Secrets trouvés par visite</h2>${hbars(d.found.map((r) => ({ k: r.k, n: r.n })), { label: (r) => `${r.k} secret${r.k > 1 ? 's' : ''}`, total: T })}</section>
                <section class="card"><h2>Gravité</h2><p>Parties : <b>${n(g.n)}</b></p><p>Durée moyenne : <b>${dur(g.avg_ms)}</b> (record ${dur(g.max_ms)})</p>
                    <p>Blocs lancés : <b>${g.avg_throws ?? '—'}</b> en moyenne, record <b>${n(g.max_throws)}</b></p></section>
                <section class="card"><h2>Changements de langue</h2>${hbars(d.lang, { label: (r) => `${r.k === 'en' ? `FR ${ic('arrow-right')} EN` : `EN ${ic('arrow-right')} FR`} <span class="muted">${r.src === 'hint' ? 'via la bulle' : 'bouton'}</span>` })}
                    <p class="muted">Bulle affichée ${n(hint.shown || 0)} fois · cliquée ${n(hint.go || 0)} (${pcs(hint.go || 0, hint.shown || 0)}) · fermée ${n(hint.close || 0)}</p></section>
                <section class="card"><h2>Petits gestes</h2><p>Texte copié : <b>${n(d.copy)}</b> visites</p><p>Menu mobile ouvert : <b>${n(d.menu)}</b> (${pcs(d.menu, d.mobile_visits)} des visites mobiles)</p></section>
            </div>`);
    }

    /* ------------------------------------------------------------ Historique */
    async function vHistory() {
        filterBar('Historique', { filters: false });
        const d = await api('history', { params: '' });
        const rows = Object.entries(d.months).map(([m, v]) => ({ day: m, visits: v.visits || 0, visitors: v.visitors || 0, converted: v.converted || 0, campaign: v.campaign_visits || 0 }));
        setView(`<section class="card"><h2>Par mois (25 mois)</h2>
                ${bars(rows.map((r) => ({ ...r, other: r.visits - r.campaign })), { keys: ['other', 'campaign'], labels: ['Visites', 'Via candidature'], line: 'visitors', fmtX: (m) => new Date(m + '-15').toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' }) })}
                ${table([{ h: 'Mois', v: (r) => esc(r.day) }, { h: 'Visites', r: 1, v: (r) => n(r.visits) }, { h: 'Visiteurs', r: 1, v: (r) => n(r.visitors) }, { h: 'Via candidature', r: 1, v: (r) => n(r.campaign) }, { h: 'Messages', r: 1, v: (r) => n(r.converted) }], rows.slice().reverse())}
            </section><br><section class="card"><h2>Projets les plus ouverts depuis le début</h2>${hbars(d.top_projects, { label: (r) => esc(pname(r.dim)), empty: 'Pas encore de résumé (la tâche de nuit les calcule chaque jour à 4 h 20).' })}</section>`);
    }

    /* ------------------------------------------------------------ Santé */
    async function vHealth() {
        filterBar('Santé du site', { filters: false });
        const d = await api('health', { params: '' });
        const srv = d.server || [], down = srv.filter((c) => !c.ok);
        const REASONS = { too_big: 'Envoi trop gros', cross_site: 'Envoyé depuis un autre site', bad_origin: 'Origine invalide', rate_ip: 'Trop d\'envois (limite)', bad_json: 'JSON invalide',
            bad_visit: 'Identifiant de visite invalide', bad_events: 'Liste d\'événements invalide', bad_event: 'Événement mal formé', bad_time: 'Horodatage invalide', bad_type: 'Type inconnu',
            visit_owner: 'Visite d\'un autre navigateur', visit_payloads: 'Trop d\'envois pour une visite', visit_events: 'Trop d\'événements pour une visite' };
        const tot = d.tables.reduce((s, t) => s + +t.mb, 0);
        setView(`
            <section class="card health ${down.length ? 'health--ko' : ''}">
                <header><h2>${ic(down.length ? 'triangle-alert' : 'circle-check')} ${down.length ? `${down.length} point${down.length > 1 ? 's' : ''} à regarder` : 'Serveur : tout va bien'}</h2>
                    <span class="mono muted">vérifié aussi chaque heure par GitHub, qui envoie un e-mail en cas de panne</span></header>
                <ul class="health__list">${srv.map((c) => `<li class="${c.ok ? '' : 'is-ko'}">${ic(c.ok ? 'circle-check' : 'circle-x')}<b>${esc(c.label)}</b><span class="muted">${esc(c.detail)}</span></li>`).join('')}</ul>
            </section>
            <div class="kpis">
                ${kpi('Envois reçus (30 j)', n(d.payloads), '', `${n(d.events)} événements`)}
                ${kpi('Envois refusés (30 j)', n(d.rejects.reduce((s, r) => s + +r.n, 0)), '', 'voir le détail par raison')}
                ${kpi('Robots écartés (30 j)', n(d.bots.reduce((s, r) => s + +r.n, 0)), '', 'exclus des statistiques, visibles avec « robots »')}
                ${kpi('Taille de la base', `${String(Math.round(tot * 10) / 10).replace('.', ',')} Mo`, '', `données depuis le ${d.oldest ? new Date(d.oldest + 'T12:00').toLocaleDateString('fr-FR') : '—'}`)}
            </div>
            <div class="grid g2">
                <section class="card"><h2>Envois refusés par raison</h2>${hbars(Object.values(d.rejects.reduce((a, r) => { a[r.reason] = a[r.reason] || { k: r.reason, n: 0 }; a[r.reason].n += +r.n; return a; }, {})), { label: (r) => esc(REASONS[r.k] || r.k), orange: true, empty: `${ic('circle-check')} Aucun envoi refusé.` })}</section>
                <section class="card"><h2>Robots reconnus</h2>${hbars(d.bots, { label: (r) => esc(botLabel(r.reason)), empty: 'Aucun robot.' })}
                    <h2 class="section-title">Visites comptées (30 j)</h2>
                    <p>Avec une action humaine : <b>${n(d.humans && d.humans.yes || 0)}</b><br>Sans aucune action (gardées, mais signalées) : <b>${n(d.humans && d.humans.no || 0)}</b><br>
                    <span class="muted">Non mesuré (avant le 14/12/2026) : ${n(d.humans && d.humans.unknown || 0)}</span></p></section>
                <section class="card span-all"><h2>Comment un robot est reconnu</h2>
                    <ol class="timeline">
                        <li><b>Il se déclare</b> : son agent contient bot, crawler, Headless, python, curl… (liste dans Ua.php). Les aperçus de LinkedIn, Facebook, Slack, WhatsApp en font partie.</li>
                        <li><b>Il est piloté</b> : le navigateur annonce navigator.webdriver (Selenium, Puppeteer, Playwright par défaut).</li>
                        <li><b>Son écran est impossible</b> : 800 × 600 (Chrome sans écran) ou fenêtre plus large que l'écran.</li>
                        <li><b>Il vient d'un hébergeur</b> (AWS, Google Cloud, Azure, OVH, Hetzner…) et ne touche ni souris, ni clavier, ni écran. S'il le fait (VPN), la visite redevient humaine.</li>
                        <li><b>Il se comporte en programme</b>, une fois la visite terminée (30 min sans nouvelles) et sans aucune action humaine :
                            page coupée net après l'envoi de la 2<sup>e</sup> seconde, défilement jusqu'en bas sans molette ni toucher, ou page préchargée jamais affichée.</li>
                    </ol>
                    <p class="note">Les robots qui n'exécutent pas JavaScript (la grande majorité : scanners de failles, moteurs) n'envoient rien et ne sont jamais comptés. Une erreur de classement se corrige dans le détail de la visite.</p></section>
                <section class="card span-all"><h2>Derniers robots écartés (30 j)</h2>${table([
                    { h: 'Quand', v: (r) => `${dt(r.started_at)}<br><span class="muted">${ago(r.started_at)}</span>` },
                    { h: 'Raison', v: (r) => esc(botLabel(r.bot_reason)) },
                    { h: 'Navigateur', v: (r) => `${flag(r.country)} ${devIc(r.device)} · ${esc([r.browser, r.browser_v, r.os].filter(Boolean).join(' '))}` },
                    { h: 'Réseau', v: (r) => netChip(r.net_org, r.net_kind) },
                    { h: 'Durée', r: 1, v: (r) => dur(+r.duration_ms) },
                    { h: 'Page', r: 1, v: (r) => `${r.max_scroll} %` },
                ], d.bot_list || [], { empty: 'Aucun robot sur 30 jours.', rowAttr: (r) => `class="click" data-visit="${r.id}"` })}</section>
                <section class="card"><h2>Tables</h2>${table([{ h: 'Table', v: (r) => `<span class="sel">${esc(r.t)}</span>` }, { h: 'Lignes', r: 1, v: (r) => n(r.n) }, { h: 'Mo', r: 1, v: (r) => esc(r.mb) }], d.tables)}</section>
                <section class="card"><h2>Fonctionnement</h2>
                    <p>Dernière tâche de nuit : <b>${d.nightly && d.nightly.at ? dt(d.nightly.at) : 'jamais'}</b><br><span class="muted">${esc(d.nightly && d.nightly.detail || '')}</span></p><br>
                    <p>Table des pays : <b>${n(d.geo_rows)}</b> plages d'adresses · visites sans pays (30 j) : <b>${n(d.unknown_country)}</b></p>
                    <p>Table des réseaux : <b>${n(d.asn_rows)}</b> plages, <b>${n(d.asn_names)}</b> réseaux (DB-IP, mise à jour le 3 de chaque mois)</p><br>
                    <p class="muted mono">PHP ${esc(d.php)} · ${esc(d.db)}</p><br>
                    <div class="row"><a class="btn btn--sm btn--line" href="/stats/api/export?what=visits&${qs()}">Exporter les visites (CSV)</a>
                        <a class="btn btn--sm btn--line" href="/stats/api/export?what=events&${qs()}">Exporter les événements (CSV)</a></div>
                    <p class="muted mono">Export selon les filtres des autres pages (période, appareil, candidature).</p></section>
            </div>`);
        bindVisitRows();
    }

    /* ------------------------------------------------------------ Réglages */
    async function vSettings() {
        filterBar('Réglages', { filters: false });
        const [log, dv] = await Promise.all([api('log', { params: '' }), api('devices', { params: '' })]);
        const ACTIONS = { login: 'Connexion', resume: 'Session reprise (appareil de confiance)', login_fail: 'Échec de connexion', totp_fail: 'Code 2FA refusé', logout: 'Déconnexion', device_new: 'Nouvel appareil',
            device_rename: 'Appareil renommé', device_revoke: 'Appareil déconnecté', device_forget: 'Appareil oublié', totp_on: '2FA activée', totp_off: '2FA désactivée',
            password: 'Mot de passe changé', admin_new: 'Compte créé', nightly: 'Tâche de nuit', purge: 'Suppression de données', export: 'Export CSV',
            campaign_new: 'Lien créé', campaign_edit: 'Lien modifié', campaign_archive: 'Lien archivé', campaign_delete: 'Lien supprimé',
            search: 'Recherche : actualisation Google et Bing', search_keys: 'Recherche : clé enregistrée', search_refresh: 'Recherche : actualisation demandée' };
        const devLabel = (x) => `${esc(x.browser || 'Navigateur inconnu')} ${esc(x.browser_v || '')} · ${esc(x.os || '?')}`;
        const others = dv.devices.filter((x) => !x.current && !x.revoked_at).length;
        const excluded = localStorage.getItem('nostats') === '1';
        setView(`
            <div class="grid g2">
                <section class="card"><h2>Ce navigateur</h2>
                    <p>${excluded ? '<span class="chip chip--ok">exclu des statistiques</span> Tes propres visites sur le site ne sont pas comptées.' : '<span class="chip chip--warn">compté</span> Tes visites sur le site faussent les chiffres.'}</p><br>
                    <button class="btn btn--sm" id="toggle-ex">${excluded ? 'Compter de nouveau ce navigateur' : 'Exclure ce navigateur'}</button>
                    <p class="muted">Sur ton téléphone : ouvre une fois <b>${esc(S.me.host)}/?nostats</b>.</p></section>
                <section class="card"><h2>Double authentification</h2><div id="totp-box">
                    ${S.me.totp ? `<p><span class="chip chip--ok">activée</span></p><br><form class="form" id="totp-off"><div class="field"><label>Code actuel pour la désactiver</label><input name="code" inputmode="numeric" maxlength="6" required></div><button class="btn btn--sm btn--bad">Désactiver</button><p class="err" id="totp-err"></p></form>`
                        : '<p>Un code à 6 chiffres sera demandé à chaque connexion, en plus du mot de passe.</p><br><button class="btn btn--sm btn--blue" id="totp-start">Activer</button>'}
                </div></section>
                <section class="card"><h2>Mot de passe</h2><form class="form" id="pw-form">
                    <div class="field"><label>Actuel</label><input type="password" name="current" autocomplete="current-password" required></div>
                    <div class="field"><label>Nouveau (12 caractères minimum)</label><input type="password" name="new" autocomplete="new-password" minlength="12" required></div>
                    <button class="btn btn--sm">Changer</button><p class="err" id="pw-err"></p></form></section>
                <section class="card"><h2>Supprimer des données</h2><p class="sub">Par exemple les visites de test. Définitif.</p><form class="form" id="purge-form">
                    <div class="two"><div class="field"><label>Du</label><input type="date" name="from" required></div><div class="field"><label>Au</label><input type="date" name="to" required></div></div>
                    <label class="row"><input type="checkbox" name="bots_only"> seulement les robots</label>
                    <div class="field"><label>Tape SUPPRIMER pour confirmer</label><input name="confirm" required pattern="SUPPRIMER"></div>
                    <button class="btn btn--sm btn--bad">Supprimer</button><p class="err" id="purge-msg"></p></form></section>
                <section class="card span2" id="devices"><header><h2>${ic('monitor')} Appareils connectés au tableau de bord</h2>
                    ${others ? `<button class="btn btn--sm btn--bad" id="dev-others">${ic('unplug')} Déconnecter les ${others} autre${others > 1 ? 's' : ''}</button>` : ''}</header>
                    <p class="sub">Chaque navigateur qui se connecte reçoit un cookie d'appareil (${dv.cookie_days} jours ; seule son empreinte est gardée). Donne-leur un nom pour les reconnaître ;
                        « Déconnecter » ferme ses sessions à la requête suivante, il devra repasser mot de passe et code.
                        Un appareil connecté reste ouvert ${dv.stay_days} jours sans redemander le mot de passe, et le code à 6 chiffres n'y est redemandé qu'au bout de ${dv.totp_days} jours.
                        « Se déconnecter » met fin aux ${dv.stay_days} jours sur cet appareil ; changer de mot de passe y met fin sur tous les autres.</p>
                    ${table([
                        { h: 'Nom', v: (x) => `<form class="dev-name" data-id="${x.id}"><input name="name" maxlength="40" value="${esc(x.name || '')}" placeholder="${x.current ? 'Ex. : PC fixe' : 'Sans nom'}" aria-label="Nom de l'appareil"${x.revoked_at ? ' disabled' : ''}><button class="btn btn--sm btn--line" title="Enregistrer le nom"${x.revoked_at ? ' disabled' : ''}>${ic('pencil')}</button></form>` },
                        { h: 'Appareil', v: (x) => `${devIc(x.device)}<br><span class="muted">${devLabel(x)}</span>` },
                        { h: 'Pays', v: (x) => (x.country ? `${flag(x.country)} ${esc(regionName(x.country))}` : '—') },
                        { h: 'Première connexion', v: (x) => dt(x.first_at) },
                        { h: 'Dernière activité', v: (x) => `${dt(x.last_at)}<br><span class="muted">${ago(x.last_at)}</span>` },
                        { h: 'Connexions', r: 1, v: (x) => `${n(x.logins)}<br><span class="muted mono">${n(x.requests)} requêtes</span>` },
                        { h: 'Confiance', v: (x) => (x.revoked_at ? '—' : `${x.stay_until && x.stay_until > dv.now ? `ouvert jusqu'au ${dt(x.stay_until)}` : 'mot de passe demandé'}<br><span class="muted">${x.totp_until && x.totp_until > dv.now ? `code jusqu'au ${dt(x.totp_until)}` : 'code demandé'}</span>`) },
                        { h: 'État', v: (x) => (x.revoked_at ? `<span class="chip">déconnecté ${ago(x.revoked_at)}</span>` : x.current ? `<span class="chip chip--ok">${ic('map-pin')} cet appareil</span>` : '<span class="chip chip--blue">autorisé</span>') },
                        { h: '', v: (x) => (x.revoked_at ? `<button class="btn btn--sm btn--line" data-forget="${x.id}">${ic('trash-2')} Oublier</button>`
                            : `<button class="btn btn--sm btn--bad" data-revoke="${x.id}">${ic('unplug')} Déconnecter</button>`) },
                    ], dv.devices, { empty: 'Aucun appareil enregistré.' })}
                    ${dv.fails.length ? `<h3 class="section-title">${ic('triangle-alert')} Échecs de connexion (30 jours)</h3>${table([{ h: 'Quand', v: (x) => `${dt(x.at)} <span class="muted">${ago(x.at)}</span>` },
                        { h: 'Étape', v: (x) => (x.action === 'totp_fail' ? 'code à 6 chiffres' : 'mot de passe') }, { h: 'Depuis', v: (x) => esc(x.detail || '?') }], dv.fails)}` : `<p class="muted">${ic('circle-check')} Aucun échec de connexion depuis 30 jours.</p>`}
                </section>
                <section class="card span2"><h2>${ic('history')} Journal</h2>${table([{ h: 'Quand', v: (r) => dt(r.at) }, { h: 'Action', v: (r) => esc(ACTIONS[r.action] || r.action) }, { h: 'Détail', v: (r) => esc(r.detail || '') }], log.log)}</section>
            </div>`);
        $$('.dev-name').forEach((f) => f.addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
                await api('device_rename', { body: { id: +f.dataset.id, name: f.elements.name.value } });
                toast('Nom enregistré');
                const me = await api('me', { params: '' }); S.me = { ...S.me, ...me }; shell(); await route();
            } catch { toast('Nom trop long (40 caractères au plus).'); }
        }));
        $$('[data-revoke]').forEach((b) => b.addEventListener('click', async () => {
            const x = dv.devices.find((d) => String(d.id) === b.dataset.revoke);
            if (!confirm(x.current ? 'Déconnecter cet appareil ? Tu devras te reconnecter.' : `Déconnecter « ${x.name || `${x.browser || '?'} · ${x.os || '?'}`} » ?`)) return;
            const res = await api('device_revoke', { body: { id: x.id } });
            if (res.self) { S.me = null; renderLogin('password', 'Cet appareil a été déconnecté.'); return; }
            toast('Appareil déconnecté'); vSettings();
        }));
        $$('[data-forget]').forEach((b) => b.addEventListener('click', async () => { await api('device_forget', { body: { id: +b.dataset.forget } }); toast('Appareil oublié'); vSettings(); }));
        const allOthers = $('#dev-others');
        if (allOthers) allOthers.addEventListener('click', async () => {
            if (!confirm(`Déconnecter les ${others} autres appareils ?`)) return;
            const res = await api('device_revoke', { body: { id: 'others' } });
            toast(`${res.revoked} appareil(s) déconnecté(s)`); vSettings();
        });
        $('#toggle-ex').addEventListener('click', () => { if (excluded) localStorage.removeItem('nostats'); else localStorage.setItem('nostats', '1'); vSettings(); });
        $('#pw-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try { await api('password', { body: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); toast('Mot de passe changé'); }
            catch (err) { $('#pw-err').textContent = err.message === 'current' ? 'Mot de passe actuel incorrect.' : err.message === 'short' ? '12 caractères minimum.' : 'Erreur.'; }
        });
        $('#purge-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.target));
            b.bots_only = !!b.bots_only;
            try { const r = await api('purge', { body: b }); $('#purge-msg').className = 'ok'; $('#purge-msg').textContent = `${n(r.visits)} visites et ${n(r.events)} événements supprimés.`; }
            catch { $('#purge-msg').textContent = 'Confirmation manquante ou dates invalides.'; }
        });
        const start = $('#totp-start');
        if (start) start.addEventListener('click', async () => {
            const r = await api('totp_start', { body: {} });
            $('#totp-box').innerHTML = `<p>1. Scanne ce QR code avec ton application (Google Authenticator, Aegis, 1Password…).</p>
                <div class="qr">${QR.svg(r.uri, { ecl: 'M', border: 2 })}</div><p class="mono muted">ou saisis la clé : ${esc(r.secret.match(/.{1,4}/g).join(' '))}</p><br>
                <form class="form" id="totp-on"><div class="field"><label>2. Code affiché</label><input name="code" inputmode="numeric" maxlength="6" required autofocus></div>
                <button class="btn btn--sm btn--blue">Valider et activer</button><p class="err" id="totp-err"></p></form>`;
            $('#totp-on').addEventListener('submit', async (e) => {
                e.preventDefault();
                try { await api('totp_enable', { body: Object.fromEntries(new FormData(e.target)) }); S.me.totp = true; toast('Double authentification activée'); vSettings(); }
                catch { $('#totp-err').textContent = 'Code incorrect, réessaie avec le suivant.'; }
            });
        });
        const off = $('#totp-off');
        if (off) off.addEventListener('submit', async (e) => {
            e.preventDefault();
            try { await api('totp_disable', { body: Object.fromEntries(new FormData(e.target)) }); S.me.totp = false; toast('Double authentification désactivée'); vSettings(); }
            catch { $('#totp-err').textContent = 'Code incorrect.'; }
        });
    }

    /* ------------------------------------------------------------ Recherche (Google Search Console, Bing Webmaster Tools) */
    const pos = (p) => (p == null || p === '' ? '—' : String(Math.round(+p * 10) / 10).replace('.', ','));
    /** Évolution d'une position : plus petit = mieux placé */
    function posDelta(cur, prev) {
        if (cur == null || prev == null || cur === '' || prev === '') return '<span class="flat">—</span>';
        const d = +prev - +cur;
        if (Math.abs(d) < 0.1) return '<span class="flat">=</span>';
        return `<span class="${d > 0 ? 'up' : 'down'}" title="${d > 0 ? 'Mieux placé' : 'Moins bien placé'} qu'avant (${pos(prev)})">${ic(d > 0 ? 'trending-up' : 'trending-down')} ${pos(Math.abs(d))}</span>`;
    }
    function posKpi(cur, prev) {
        if (cur == null) return '<span class="flat">—</span>';
        if (prev == null) return '<span class="flat">pas de période précédente</span>';
        return `${posDelta(cur, prev)} <span class="flat">places vs période précédente</span>`;
    }
    const short = (u) => String(u || '').replace(/^https?:\/\/[^/]+/, '') || '/';
    const pageCell = (u) => { const p = short(u); return `${esc(pageName(p))} <span class="mono muted">${esc(p)}</span>`; };
    /** Courbe (position moyenne : 1 en haut) */
    function lineChart(rows, { key, x = (r) => r.day, fmtX = day, h = 150, invert = true, label = 'Position moyenne', fmt = pos } = {}) {
        const pts = rows.map((r, i) => [i, r]).filter(([, r]) => r[key] != null && r[key] !== '');
        if (pts.length < 2) return '<p class="empty">Pas encore assez de jours pour une courbe.</p>';
        const W = 760, P = 30;
        const vals = pts.map(([, r]) => +r[key]);
        let lo = Math.min(...vals), hi = Math.max(...vals);
        if (hi - lo < 1) { hi += 0.5; lo = Math.max(0, lo - 0.5); }
        const X = (i) => P + (i * (W - P - 6)) / Math.max(rows.length - 1, 1);
        const Y = (v) => (invert ? 10 + ((v - lo) / (hi - lo)) * (h - 20) : h - 10 - ((v - lo) / (hi - lo)) * (h - 20));
        let g = '';
        [lo, (lo + hi) / 2, hi].forEach((v) => { g += `<line class="grid-l" x1="${P}" x2="${W}" y1="${Y(v)}" y2="${Y(v)}"/><text x="0" y="${Y(v) + 3}">${fmt(v)}</text>`; });
        g += `<polyline class="l" points="${pts.map(([i, r]) => `${X(i)},${Y(+r[key])}`).join(' ')}"/>`;
        pts.forEach(([i, r]) => { g += `<g data-tip="${esc(`${fmtX(x(r))}\n${label} : ${fmt(r[key])}`)}"><circle class="dot" cx="${X(i)}" cy="${Y(+r[key])}" r="3"/><rect class="hit" x="${X(i) - 6}" y="0" width="12" height="${h}" fill="transparent"/></g>`; });
        const step = Math.ceil(rows.length / 8);
        rows.forEach((r, i) => { if (i % step === 0) g += `<text x="${X(i)}" y="${h + 14}" text-anchor="middle">${esc(fmtX(x(r)))}</text>`; });
        return `<svg class="chart" viewBox="0 0 ${W} ${h + 18}" role="img">${g}</svg>`;
    }
    /** Jours manquants remplis (un jour sans affichage n'est pas renvoyé par Google) */
    function fillDays(rows, from, to, keys) {
        const by = Object.fromEntries(rows.map((r) => [r.day, r]));
        const out = [];
        for (let d = new Date(from + 'T12:00'); iso(d) <= to; d.setDate(d.getDate() + 1)) out.push(by[iso(d)] || Object.fromEntries([['day', iso(d)], ...keys.map((k) => [k, 0])]));
        return out;
    }
    const TYPE_NAME = { web: 'Recherche web', image: 'Google Images', video: 'Vidéos', news: 'Onglet Actualités', discover: 'Discover', googleNews: 'Google Actualités', ia: 'Aperçus et mode IA' };
    const VERDICT = { PASS: ['Indexée', 'chip--ok'], NEUTRAL: ['Non indexée', 'chip--warn'], FAIL: ['Erreur', 'chip--bad'], PARTIAL: ['Partielle', 'chip--warn'], VERDICT_UNSPECIFIED: ['Inconnue', ''] };
    const FETCH = { SUCCESSFUL: 'Réussie', SOFT_404: 'Page jugée vide (soft 404)', BLOCKED_ROBOTS_TXT: 'Bloquée par robots.txt', NOT_FOUND: 'Introuvable (404)', ACCESS_DENIED: 'Accès refusé (401)',
        SERVER_ERROR: 'Erreur du serveur (5xx)', REDIRECT_ERROR: 'Erreur de redirection', ACCESS_FORBIDDEN: 'Interdite (403)', BLOCKED_4XX: 'Bloquée (4xx)', INTERNAL_CRAWL_ERROR: 'Erreur interne de Google',
        INVALID_URL: 'Adresse invalide', PAGE_FETCH_STATE_UNSPECIFIED: 'Pas encore explorée' };
    const INDEXING = { INDEXING_ALLOWED: 'Autorisée', BLOCKED_BY_META_TAG: 'Interdite (balise noindex)', BLOCKED_BY_HTTP_HEADER: 'Interdite (en-tête noindex)', BLOCKED_BY_ROBOTS_TXT: 'Interdite (robots.txt)', INDEXING_STATE_UNSPECIFIED: '—' };
    const APPEAR = { REVIEW_SNIPPET: 'Extrait d\'avis', VIDEO: 'Vidéo', RICHCARD: 'Fiche enrichie', AMP_BLUE_LINK: 'Lien AMP', FAQ_RICH_RESULT: 'FAQ', PRODUCT_SNIPPETS: 'Extrait produit',
        MERCHANT_LISTINGS: 'Fiche marchand', TRANSLATED_RESULT: 'Résultat traduit', SPECIAL_ANNOUNCEMENT: 'Annonce spéciale', JOB_LISTING: 'Offre d\'emploi', JOB_DETAILS: 'Détail d\'offre d\'emploi',
        EVENT: 'Événement', LEARNING_VIDEOS: 'Vidéo pédagogique', BREADCRUMB: 'Fil d\'Ariane', SITELINKS: 'Liens annexes' };
    const BING_FLAGS = [[1, 'Redirection 301'], [2, 'Redirection 302'], [4, 'Erreur 4xx'], [8, 'Erreur 5xx'], [16, 'Bloquée par robots.txt'], [32, 'Logiciel malveillant'], [64, 'Page importante bloquée par robots.txt'], [128, 'Erreur DNS'], [256, 'Délai dépassé']];
    const S_TABS = [['synthese', 'Synthèse', 'layout-dashboard'], ['requetes', 'Requêtes Google', 'search'], ['pages', 'Pages Google', 'folder-open'], ['audience', 'Pays, appareils, types', 'globe'],
        ['indexation', 'Indexation', 'list-filter'], ['bing', 'Bing', 'compass'], ['exploration', 'Exploration et liens', 'link'], ['connexions', 'Connexions', 'key-round']];
    const sum = (rows, k) => rows.reduce((s, r) => s + (+r[k] || 0), 0);
    const dateOnly = (d) => (d ? new Date(String(d).replace(' ', 'T')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

    async function vSearch() {
        filterBar('Recherche', { periodOnly: true });
        const key = qs();
        if (!S.sData || S.sData.key !== key) {
            setView('<p class="mono muted">Chargement des chiffres de Google et de Bing…</p>');
            S.sData = { key, d: await api('search') };
        }
        const d = S.sData.d;
        const tab = S_TABS.some(([k]) => k === S.sTab) ? S.sTab : (d.keys.google || d.keys.bing ? 'synthese' : 'connexions');
        const R = { synthese: sSummary, requetes: sQueries, pages: sPages, audience: sAudience, indexation: sIndex, bing: sBing, exploration: sCrawl, connexions: sKeys };
        setView(`<div class="seg seg--tabs" role="tablist">${S_TABS.map(([k, l, i]) => `<button data-st="${k}" class="${k === tab ? 'is-on' : ''}" role="tab">${ic(i)} ${l}</button>`).join('')}</div><br>
            <div id="s-body">${R[tab](d)}</div>`);
        $$('[data-st]', view()).forEach((b) => b.addEventListener('click', () => { S.sTab = b.dataset.st; vSearch(); }));
        $$('[data-go]', view()).forEach((b) => b.addEventListener('click', () => { S.sTab = b.dataset.go; vSearch(); }));
        const filt = $('#s-filter');
        if (filt) filt.addEventListener('input', () => {
            const q = filt.value.trim().toLowerCase();
            $$('#s-qtable tbody tr', view()).forEach((tr) => { tr.hidden = q && !tr.children[0].textContent.toLowerCase().includes(q); });
        });
        if (tab === 'connexions') bindKeys(d);
        $$('[data-refresh]', view()).forEach((b) => b.addEventListener('click', () => refreshSearch(b.dataset.refresh === 'full')));
    }

    async function refreshSearch(full) {
        if (full && !confirm('Tout relire depuis 16 mois ? Une à trois minutes.')) return;
        try {
            await api('search_refresh', { body: { full } });
            toast('Actualisation lancée : une à deux minutes. La page se recharge toute seule.');
            const at = location.hash;
            [40000, 100000].forEach((ms) => setTimeout(() => { if (location.hash === at && location.hash.startsWith('#/recherche')) { S.sData = null; vSearch(); } }, ms));
        } catch (e) { toast(e.status === 429 ? 'Déjà lancée il y a moins de 2 minutes.' : 'Échec : ' + e.message); }
    }

    function noKeys(d, which) {
        const k = which ? d.keys[which] : d.keys.google || d.keys.bing;
        return k ? '' : `<p class="note note--warn">${ic('key-round')} ${which === 'bing' ? 'Bing' : which === 'google' ? 'Google' : 'Ni Google ni Bing'} n'${which ? 'est' : 'sont'} pas encore connecté${which ? '' : 's'}.
            <button class="btn btn--sm" data-go="connexions">Connecter</button></p><br>`;
    }
    function runInfo(d, which) {
        const r = d.meta['run_' + which];
        if (!r) return '<span class="muted">jamais actualisé</span>';
        return `<span class="muted">actualisé ${ago(r.at)}</span>${r.errors && r.errors.length ? ` · <span class="down">${r.errors.length} erreur(s)</span>` : ''}`;
    }

    /* ---------- Synthèse */
    function sSummary(d) {
        const g = d.google, b = d.bing, web = g.types.web;
        const gc = web.cur || {}, gp = web.prev || {};
        const ins = g.inspect, passed = ins.filter((x) => x.verdict === 'PASS').length;
        const gDays = fillDays(g.days.filter((r) => r.type === 'web'), d.from, d.to, ['clicks', 'impressions']);
        const bDays = fillDays(b.days, d.from, d.to, ['clicks', 'impressions']);
        const ownG = (d.own.engines.find((e) => e.k === 'Google') || {}).n || 0;
        const ownB = (d.own.engines.find((e) => e.k === 'Bing') || {}).n || 0;
        const ctrDelta = gc.impressions && gp.impressions ? delta(pc(+gc.clicks, +gc.impressions), pc(+gp.clicks, +gp.impressions), { unit: 'pt' }) : '<span class="flat">—</span>';
        return `${noKeys(d)}
            <p class="note">Chiffres annoncés par Google et Bing : une <b>impression</b> = ton site affiché dans une page de résultats (vu ou non), un <b>clic</b> = quelqu'un a cliqué dessus.
                Google donne les chiffres avec 2 à 3 jours de retard (les derniers jours sont provisoires) ; Bing compte les requêtes par semaine. Google : ${runInfo(d, 'google')} · Bing : ${runInfo(d, 'bing')}</p><br>
            <div class="kpis">
                ${kpi('Clics Google', n(gc.clicks || 0), delta(+gc.clicks || 0, gp.clicks == null ? null : +gp.clicks), '', 'mouse-pointer-click')}
                ${kpi('Impressions Google', n(gc.impressions || 0), delta(+gc.impressions || 0, gp.impressions == null ? null : +gp.impressions), '', 'eye')}
                ${kpi('Taux de clic Google', pcs(+gc.clicks || 0, +gc.impressions || 0), ctrDelta, 'clics ÷ impressions', 'zap')}
                ${kpi('Position moyenne Google', pos(gc.position), posKpi(gc.position, gp.position), '1 = premier résultat', 'trending-up')}
                ${kpi('Clics Bing', n((b.cur || {}).clicks || 0), delta(+(b.cur || {}).clicks || 0, (b.prev || {}).clicks == null ? null : +b.prev.clicks), '', 'mouse-pointer-click')}
                ${kpi('Impressions Bing', n((b.cur || {}).impressions || 0), delta(+(b.cur || {}).impressions || 0, (b.prev || {}).impressions == null ? null : +b.prev.impressions), '', 'eye')}
                ${kpi('Pages indexées par Google', ins.length ? `${passed} / ${ins.length}` : '—', ins.length ? `<span class="flat">vérifié ${ago(ins[0].checked_at)}</span>` : '<span class="flat">pas encore vérifié</span>', 'pages du plan du site', 'circle-check')}
                ${kpi('Pages dans l\'index de Bing', b.crawl_last ? n(b.crawl_last.in_index) : '—', b.crawl_last ? `<span class="flat">au ${day(b.crawl_last.day)}</span>` : '<span class="flat">—</span>', '', 'layers')}
            </div>
            <div class="grid g2">
                <section class="card"><h2>${ic('search')} Google : impressions et clics par jour</h2>${bars(gDays, { keys: ['impressions'], labels: ['Impressions'], line: 'clicks', lineLabel: 'Clics' })}
                    <p class="muted">Barres : impressions · courbe : clics.</p></section>
                <section class="card"><h2>${ic('trending-up')} Google : position moyenne par jour</h2>${lineChart(g.days.filter((r) => r.type === 'web'), { key: 'position' })}
                    <p class="muted">Plus la courbe est haute, mieux le site est placé (1 = premier résultat).</p></section>
                <section class="card"><h2>${ic('compass')} Bing : impressions et clics par jour</h2>${bars(bDays, { keys: ['impressions'], labels: ['Impressions'], line: 'clicks', lineLabel: 'Clics' })}
                    <p class="muted">Bing alimente aussi DuckDuckGo, Ecosia, Yahoo et Qwant (en partie).</p></section>
                <section class="card"><h2>${ic('radio')} Clics annoncés et visites mesurées par le site</h2>
                    ${table([
                        { h: 'Moteur', v: (r) => esc(r.k) },
                        { h: 'Clics annoncés', r: 1, v: (r) => (r.announced == null ? '<span class="muted">—</span>' : n(r.announced)) },
                        { h: 'Visites mesurées', r: 1, v: (r) => n(r.n) },
                        { h: 'Durée moyenne', r: 1, v: (r) => (r.avg_ms == null ? '—' : dur(+r.avg_ms)) },
                        { h: 'Puis une autre page', r: 1, v: (r) => n(r.onward) },
                        { h: 'Messages', r: 1, v: (r) => n(r.conv) },
                    ], [
                        { k: 'Google', announced: +gc.clicks || 0, ...(d.own.engines.find((e) => e.k === 'Google') || { n: 0 }) },
                        { k: 'Bing', announced: +(b.cur || {}).clicks || 0, ...(d.own.engines.find((e) => e.k === 'Bing') || { n: 0 }) },
                        ...d.own.engines.filter((e) => e.k !== 'Google' && e.k !== 'Bing').map((e) => ({ ...e, announced: null })),
                    ])}
                    <p class="muted">Écart normal : la mesure du site écarte les robots et respecte Do Not Track et « Ne pas être mesuré » ; Google compte un clic même si la page n'a pas fini de charger.
                        ${ownG || ownB ? '' : 'Aucune visite venue d\'un moteur mesurée sur la période.'}</p></section>
            </div>
            <p class="row"><button class="btn btn--sm" data-refresh="1">${ic('refresh-cw')} Actualiser maintenant</button>
                <span class="muted">Actualisé tout seul à 7 h 15 et 19 h 15.</span></p>`;
    }

    /* ---------- Requêtes Google */
    function sQueries(d) {
        const g = d.google, Q = g.queries;
        const totI = +(g.types.web.cur || {}).impressions || 0;
        const opp = Q.filter((q) => +q.position >= 4 && +q.position <= 20 && +q.impressions >= 3).sort((a, b) => +b.impressions - +a.impressions);
        const fresh = Q.filter((q) => q.first && q.first >= d.from).sort((a, b) => +b.impressions - +a.impressions);
        const brand = Object.fromEntries(g.branded.map((r) => [r.k, r]));
        const bdays = fillDays(Object.values(g.branded_days.reduce((m, r) => { m[r.day] ??= { day: r.day, BRANDED: 0, NON_BRANDED: 0 }; m[r.day][r.val] = +r.impressions; return m; }, {})), d.from, d.to, ['BRANDED', 'NON_BRANDED']);
        return `${noKeys(d, 'google')}
            <div class="grid g3">
                <section class="card"><h2>${ic('user-check')} Ton nom ou autre chose</h2>
                    ${g.branded.length ? hbars([{ ...brand.BRANDED, k: 'Recherches avec ton nom' }, { ...brand.NON_BRANDED, k: 'Autres recherches' }].filter((r) => r.impressions != null),
                        { label: (r) => esc(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics · pos. ${pos(r.position)}` })
                        : '<p class="empty">Google ne classe pas encore les recherches de ce site (il lui faut un peu de trafic).</p>'}
                    ${g.branded_days.length ? bars(bdays, { keys: ['BRANDED', 'NON_BRANDED'], labels: ['Avec ton nom', 'Autres'], h: 110 }) : ''}
                    <p class="muted">Classement fait par Google (fautes et variantes de ton nom comprises).</p></section>
                <section class="card"><h2>${ic('lightbulb')} Occasions : presque en première page</h2>
                    ${opp.length ? table([
                        { h: 'Requête', v: (r) => esc(r.k) }, { h: 'Impr.', r: 1, v: (r) => n(r.impressions) }, { h: 'Pos.', r: 1, v: (r) => pos(r.position) },
                    ], opp.slice(0, 12)) : '<p class="empty">Aucune requête entre la 4e et la 20e place pour l\'instant.</p>'}
                    <p class="muted">Entre la 4e et la 20e place avec au moins 3 impressions : un titre ou un paragraphe mieux ciblé peut les faire monter.</p></section>
                <section class="card"><h2>${ic('sparkles')} Nouvelles requêtes de la période</h2>
                    ${fresh.length ? table([{ h: 'Requête', v: (r) => esc(r.k) }, { h: 'Depuis', v: (r) => `<span class="nw">${day(r.first)}</span>` }, { h: 'Impr.', r: 1, v: (r) => n(r.impressions) }], fresh.slice(0, 12))
                        : '<p class="empty">Aucune nouvelle requête sur la période.</p>'}</section>
            </div><br>
            <section class="card span-all"><header><h2>${ic('search')} Toutes les requêtes (${n(Q.length)})</h2>
                <label class="ctl"><input id="s-filter" type="search" placeholder="Filtrer…" aria-label="Filtrer les requêtes"></label></header>
                <p class="sub">Ce que les gens ont tapé dans Google avant de voir ton site. Position : moyenne de la place du site (1 = premier résultat).
                    ${g.hidden.impressions ? `Google masque les requêtes trop rares pour protéger ceux qui les tapent : <b>${n(g.hidden.impressions)}</b> impressions (${pcs(g.hidden.impressions, totI)}) et <b>${n(g.hidden.clicks)}</b> clics ne sont attribués à aucune requête.` : ''}</p>
                <div id="s-qtable" class="scroll-y">${table([
                    { h: 'Requête', v: (r) => esc(r.k) },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) },
                    { h: 'Impressions', r: 1, v: (r) => n(r.impressions) },
                    { h: 'Taux de clic', r: 1, v: (r) => pcs(+r.clicks, +r.impressions) },
                    { h: 'Position', r: 1, v: (r) => pos(r.position) },
                    { h: 'Évolution', r: 1, v: (r) => posDelta(r.position, r.prev_position) },
                    { h: 'Pages', r: 1, v: (r) => n(r.pages) },
                    { h: '1re apparition', v: (r) => (r.first ? `<span class="nw">${day(r.first)}</span>` : '—') },
                ], Q, { sort: true, empty: 'Aucune requête sur la période.' })}</div></section><br>
            <section class="card span-all"><h2>${ic('layers')} Requête × page</h2><p class="sub">Quelle page Google montre pour chaque requête (400 premières paires).</p>
                <div class="scroll-y">${table([
                    { h: 'Requête', v: (r) => esc(r.query) }, { h: 'Page', v: (r) => pageCell(r.page) },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) }, { h: 'Impressions', r: 1, v: (r) => n(r.impressions) }, { h: 'Position', r: 1, v: (r) => pos(r.position) }, { h: 'Pays', r: 1, v: (r) => n(r.countries) },
                ], g.pairs, { sort: true, empty: 'Rien sur la période.' })}</div></section>`;
    }

    /* ---------- Pages Google */
    function sPages(d) {
        const g = d.google;
        const others = Object.entries(g.other).filter(([, v]) => v.pages.length || v.queries.length);
        return `${noKeys(d, 'google')}
            <section class="card span-all"><h2>${ic('folder-open')} Pages vues dans Google</h2>
                <p class="sub">Chiffres de Google, puis ce que le site a mesuré des visiteurs arrivés depuis Google sur cette page (visites humaines seulement).</p>
                ${table([
                    { h: 'Page', v: (r) => pageCell(r.k) },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) },
                    { h: 'Impressions', r: 1, v: (r) => n(r.impressions) },
                    { h: 'Taux de clic', r: 1, v: (r) => pcs(+r.clicks, +r.impressions) },
                    { h: 'Position', r: 1, v: (r) => pos(r.position) },
                    { h: 'Requête principale', v: (r) => esc(r.top_query || '—') },
                    { h: 'Visites mesurées', r: 1, v: (r) => n(r.own ? r.own.n : 0) },
                    { h: 'Durée moyenne', r: 1, v: (r) => (r.own && r.own.avg_ms != null ? dur(+r.own.avg_ms) : '—') },
                    { h: 'Puis une autre page', r: 1, v: (r) => n(r.own ? r.own.onward : 0) },
                    { h: 'Messages', r: 1, v: (r) => n(r.own ? r.own.conv : 0) },
                ], g.pages, { sort: true, empty: 'Aucune page affichée par Google sur la période.' })}</section><br>
            ${others.length ? `<div class="grid g2">${others.map(([ty, v]) => `<section class="card"><h2>${esc(TYPE_NAME[ty])}</h2>
                ${hbars(v.pages, { label: (r) => pageCell(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics` })}
                ${v.queries.length ? `<h2 class="section-title">Requêtes</h2>${hbars(v.queries, { label: (r) => esc(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics` })}` : ''}</section>`).join('')}</div>`
                : '<p class="muted">Aucune apparition dans Google Images, Vidéos, Actualités ou Discover sur la période.</p>'}`;
    }

    /* ---------- Pays, appareils, types */
    function sAudience(d) {
        const g = d.google, ia = g.types.ia.cur || {};
        const types = Object.entries(g.types).map(([k, v]) => ({ k, ...(v.cur || {}), prev: v.prev || {} }));
        const hours = g.hours.map((r) => ({ ...r, day: r.k }));
        return `${noKeys(d, 'google')}
            <section class="card span-all"><h2>${ic('layers')} Où le site apparaît dans Google</h2>
                ${table([
                    { h: 'Type de résultat', v: (r) => esc(TYPE_NAME[r.k] || r.k) },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks || 0) },
                    { h: 'Impressions', r: 1, v: (r) => n(r.impressions || 0) },
                    { h: 'Évolution', r: 1, v: (r) => delta(+r.impressions || 0, r.prev.impressions == null ? null : +r.prev.impressions) },
                    { h: 'Taux de clic', r: 1, v: (r) => pcs(+r.clicks || 0, +r.impressions || 0) },
                    { h: 'Position', r: 1, v: (r) => pos(r.position) },
                ], types)}
                <p class="muted">« Aperçus et mode IA » : les réponses générées par l'IA de Google qui citent une page du site (chiffres séparés, depuis le 18/05/2026 ; pas de position).</p></section><br>
            <div class="grid g3">
                <section class="card"><h2>${ic('globe')} Pays</h2>${hbars(g.countries, { label: (r) => `${flag(r.k === '??' ? null : r.k)} ${esc(regionName(r.k))}`, value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics · pos. ${pos(r.position)}`, limit: 15, empty: 'Aucune donnée.' })}</section>
                <section class="card"><h2>${ic('monitor')} Appareils</h2>${hbars(g.devices, { label: (r) => devIc(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics · pos. ${pos(r.position)}`, empty: 'Aucune donnée.' })}
                    <h2 class="section-title">Apparence dans les résultats</h2>${hbars(g.appearance, { label: (r) => esc(APPEAR[r.k] || r.k.toLowerCase().replace(/_/g, ' ')), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics`, empty: 'Aucun résultat enrichi (30 derniers jours).' })}</section>
                <section class="card"><h2>${ic('sparkles')} Aperçus et mode IA</h2>
                    <p><b>${n(ia.impressions || 0)}</b> impressions · <b>${n(ia.clicks || 0)}</b> clics sur la période</p>
                    <h2 class="section-title">Pages citées</h2>${hbars(g.ia.pages, { label: (r) => pageCell(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics`, empty: 'Aucune page citée par l\'IA de Google.' })}
                    <h2 class="section-title">Pays</h2>${hbars(g.ia.countries, { label: (r) => `${flag(r.k === '??' ? null : r.k)} ${esc(regionName(r.k))}`, value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics`, limit: 8, empty: 'Aucune donnée.' })}
                    <h2 class="section-title">Appareils</h2>${hbars(g.ia.devices, { label: (r) => devIc(r.k), value: (r) => +r.impressions, sub: (r) => `${n(r.clicks)} clics`, empty: 'Aucune donnée.' })}
                    <p class="muted">Google ne donne pas les requêtes qui mènent à ses réponses IA.</p></section>
            </div><br>
            <section class="card span-all"><h2>${ic('clock')} Heure par heure (10 derniers jours, heure de Paris)</h2>
                ${hours.length ? bars(hours, { keys: ['impressions'], labels: ['Impressions'], line: 'clicks', lineLabel: 'Clics', fmtX: (k) => String(k).slice(8, 10) + '/' + String(k).slice(5, 7) + ' ' + String(k).slice(11, 13) + ' h', h: 140 })
                    : '<p class="empty">Pas encore de données horaires (Google ne les garde que quelques jours).</p>'}</section>`;
    }

    /* ---------- Indexation */
    function sIndex(d) {
        const g = d.google, b = d.bing, I = g.inspect;
        const cnt = (v) => I.filter((x) => x.verdict === v).length;
        const J = (s) => { try { return JSON.parse(s || 'null'); } catch { return null; } };
        const urlsB = Object.fromEntries(b.urls.map((u) => [u.url, u]));
        return `${noKeys(d)}
            <div class="kpis">
                ${kpi('Indexées par Google', n(cnt('PASS')), `<span class="flat">sur ${n(I.length)} pages vérifiées</span>`, '', 'circle-check')}
                ${kpi('Non indexées', n(cnt('NEUTRAL')), '<span class="flat">connues mais pas (encore) dans Google</span>', '', 'clock')}
                ${kpi('En erreur', n(cnt('FAIL')), cnt('FAIL') ? '<span class="down">à corriger</span>' : '<span class="flat">aucune</span>', '', 'circle-x')}
                ${kpi('Dans l\'index de Bing', b.crawl_last ? n(b.crawl_last.in_index) : '—', b.crawl_last ? `<span class="flat">au ${day(b.crawl_last.day)}</span>` : '<span class="flat">—</span>', '', 'layers')}
            </div>
            <section class="card span-all"><h2>${ic('list-filter')} Google : état de chaque page</h2>
                <p class="sub">Inspection d'URL de la Search Console, refaite à chaque actualisation pour toutes les pages du plan du site.
                    « Explorée, actuellement non indexée » ou « Détectée » est normal les premières semaines d'un site neuf.</p>
                <div class="scroll-y">${table([
                    { h: 'Page', v: (r) => pageCell(r.url) },
                    { h: 'État', v: (r) => { const [l, c] = VERDICT[r.verdict] || [r.verdict || '—', '']; return `<span class="chip ${c}">${esc(l)}</span><br><span class="muted">${esc(r.coverage || '')}</span>`; } },
                    { h: 'Dernière exploration', v: (r) => (r.last_crawl ? `<span class="nw" title="${esc(dt(r.last_crawl))}">${ago(r.last_crawl)}</span><br><span class="muted">robot ${esc({ MOBILE: 'mobile', DESKTOP: 'ordinateur' }[r.crawled_as] || '?')}</span>` : '—') },
                    { h: 'Récupération', v: (r) => esc(FETCH[r.fetch_state] || r.fetch_state || '—') },
                    { h: 'Indexation', v: (r) => esc(INDEXING[r.indexing] || r.indexing || '—') },
                    { h: 'Canonique', v: (r) => (!r.google_canonical ? '—' : r.google_canonical === r.user_canonical ? '<span class="up">identique</span>' : `<span class="down" title="${esc(r.google_canonical)}">Google en choisit une autre</span>`) },
                    { h: 'Résultats enrichis', v: (r) => { const x = J(r.rich); return x && x.items && x.items.length ? x.items.map((it) => `${esc(it.type)}${it.issues.length ? ` <span class="down">(${it.issues.length} pb)</span>` : ''}`).join(', ') : '—'; } },
                    { h: 'Plan du site', v: (r) => ((J(r.sitemaps) || []).length ? 'oui' : '<span class="muted">non</span>') },
                    { h: 'Bing', v: (r) => { const u = urlsB[r.url]; return u ? (u.last_crawled ? `<span class="nw">exploré ${ago(u.last_crawled)}</span>` : u.discovered ? 'découverte' : '—') : '—'; } },
                    { h: '', v: (r) => (r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener" title="Ouvrir dans la Search Console">${ic('external-link')}</a>` : '') },
                ], I, { sort: true, empty: 'Pas encore vérifié : connecte Google puis actualise.' })}</div></section><br>
            <div class="grid g2">
                <section class="card"><h2>${ic('history')} Changements d'état (Google)</h2>
                    <div class="scroll-y">${table([{ h: 'Quand', v: (r) => `<span class="nw">${dt(r.at)}</span>` }, { h: 'Page', v: (r) => pageCell(r.url) },
                        { h: 'État', v: (r) => { const [l, c] = VERDICT[r.verdict] || [r.verdict || '—', '']; return `<span class="chip ${c}">${esc(l)}</span> <span class="muted">${esc(r.coverage || '')}</span>`; } }],
                        g.inspect_log, { empty: 'Aucun changement noté.' })}</div></section>
                <section class="card"><h2>${ic('map-pin')} Plans du site</h2>
                    <h2 class="section-title">Google</h2>
                    ${table([{ h: 'Fichier', v: (r) => esc(short(r.path)) }, { h: 'Envoyé', v: (r) => dateOnly(r.last_submitted) }, { h: 'Lu par Google', v: (r) => (r.last_downloaded ? ago(r.last_downloaded) : '—') },
                        { h: 'Pages', r: 1, v: (r) => n(((JSON.parse(r.contents || '[]') || []).find((c) => c.type === 'web') || {}).submitted || 0) },
                        { h: 'État', v: (r) => (+r.errors ? `<span class="down">${r.errors} erreur(s)</span>` : +r.warnings ? `<span class="down">${r.warnings} avertissement(s)</span>` : +r.is_pending ? 'en attente' : '<span class="up">lu sans erreur</span>') }],
                        g.sitemaps, { empty: 'Aucun plan du site déclaré.' })}
                    <h2 class="section-title">Bing</h2>
                    ${table([{ h: 'Fichier', v: (r) => esc(short(r.url)) }, { h: 'Envoyé', v: (r) => dateOnly(r.submitted) }, { h: 'Lu par Bing', v: (r) => (r.last_crawled ? ago(r.last_crawled) : '—') },
                        { h: 'Pages', r: 1, v: (r) => n(r.url_count) }, { h: 'État', v: (r) => esc(r.status || '—') }], b.feeds, { empty: 'Aucun plan du site connu de Bing.' })}</section>
            </div><br>
            <section class="card span-all"><h2>${ic('compass')} Bing : chaque page</h2>
                <div class="scroll-y">${table([
                    { h: 'Page', v: (r) => pageCell(r.url) },
                    { h: 'Code HTTP', r: 1, v: (r) => (r.http_status ? `<span class="${+r.http_status === 200 ? 'up' : 'down'}">${r.http_status}</span>` : '—') },
                    { h: 'Découverte', v: (r) => dateOnly(r.discovered) },
                    { h: 'Dernière exploration', v: (r) => (r.last_crawled ? `<span class="nw">${ago(r.last_crawled)}</span>` : '—') },
                    { h: 'Taille', r: 1, v: (r) => (+r.size ? `${n(+r.size / 1024)} ko` : '—') },
                    { h: 'Liens vers la page', r: 1, v: (r) => n(r.anchors) },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) }, { h: 'Impressions', r: 1, v: (r) => n(r.impressions) },
                    { h: '', v: (r) => (r.error ? `<span class="down" title="${esc(r.error)}">erreur</span>` : '') },
                ], b.urls, { sort: true, empty: 'Pas encore vérifié : connecte Bing puis actualise.' })}</div></section>`;
    }

    /* ---------- Bing */
    function sBing(d) {
        const b = d.bing, c = b.cur || {}, p = b.prev || {};
        const days = fillDays(b.days, d.from, d.to, ['clicks', 'impressions']);
        const kw = b.keywords;
        return `${noKeys(d, 'bing')}
            <div class="kpis">
                ${kpi('Clics Bing', n(c.clicks || 0), delta(+c.clicks || 0, p.clicks == null ? null : +p.clicks), '', 'mouse-pointer-click')}
                ${kpi('Impressions Bing', n(c.impressions || 0), delta(+c.impressions || 0, p.impressions == null ? null : +p.impressions), '', 'eye')}
                ${kpi('Taux de clic', pcs(+c.clicks || 0, +c.impressions || 0), '<span class="flat">clics ÷ impressions</span>', '', 'zap')}
                ${kpi('Requêtes différentes', n(b.queries.length), '<span class="flat">sur la période</span>', '', 'search')}
            </div>
            <section class="card span-all"><h2>${ic('compass')} Impressions et clics par jour</h2>${bars(days, { keys: ['impressions'], labels: ['Impressions'], line: 'clicks', lineLabel: 'Clics' })}
                <p class="muted">Toutes les surfaces de Bing (web, chat Copilot, actualités, images, vidéos). ${runInfo(d, 'bing')}</p></section><br>
            <div class="grid g2">
                <section class="card"><h2>${ic('search')} Requêtes (${n(b.queries.length)})</h2>
                    ${table([
                        { h: 'Requête', v: (r) => esc(r.k) }, { h: 'Clics', r: 1, v: (r) => n(r.clicks) }, { h: 'Impr.', r: 1, v: (r) => n(r.impressions) },
                        { h: 'Taux', r: 1, v: (r) => pcs(+r.clicks, +r.impressions) }, { h: 'Pos. affichage', r: 1, v: (r) => pos(r.position) }, { h: 'Pos. au clic', r: 1, v: (r) => pos(r.click_position) },
                    ], b.queries, { sort: true, empty: 'Aucune requête sur la période (Bing les compte par semaine).' })}</section>
                <section class="card"><h2>${ic('folder-open')} Pages (${n(b.pages.length)})</h2>
                    ${table([
                        { h: 'Page', v: (r) => pageCell(r.k) }, { h: 'Clics', r: 1, v: (r) => n(r.clicks) }, { h: 'Impr.', r: 1, v: (r) => n(r.impressions) }, { h: 'Pos.', r: 1, v: (r) => pos(r.position) },
                    ], b.pages, { sort: true, empty: 'Aucune page sur la période.' })}</section>
                <section class="card"><h2>${ic('layers')} Requête × page</h2>
                    ${table([{ h: 'Requête', v: (r) => esc(r.query) }, { h: 'Page', v: (r) => pageCell(r.page) }, { h: 'Clics', r: 1, v: (r) => n(r.clicks) }, { h: 'Impr.', r: 1, v: (r) => n(r.impressions) }, { h: 'Pos.', r: 1, v: (r) => pos(r.position) }],
                        b.query_pages, { sort: true, empty: 'Rien sur la période (calculé pour les 25 requêtes les plus vues).' })}</section>
                <section class="card"><h2>${ic('bot')} Volume de recherche sur Bing</h2>
                    <p class="sub">Combien de fois ces mots sont cherchés sur Bing en France chaque semaine, que le site apparaisse ou non (moyenne des 6 derniers mois). « Large » : avec d'autres mots autour.</p>
                    ${table([{ h: 'Recherche', v: (r) => esc(r.k) }, { h: 'Par semaine', r: 1, v: (r) => n(r.impressions) }, { h: 'Large', r: 1, v: (r) => n(r.broad) }, { h: 'Semaines', r: 1, v: (r) => n(r.weeks) }],
                        kw, { sort: true, empty: 'Pas encore de volume connu.' })}</section>
            </div>`;
    }

    /* ---------- Exploration et liens (Bing) */
    function sCrawl(d) {
        const b = d.bing, C = b.crawl, last = b.crawl_last || {};
        const flags = (v) => BING_FLAGS.filter(([f]) => +v & f).map(([, l]) => l).join(', ') || '—';
        const codes = [['2xx (réussies)', 'code2xx'], ['301 (redirection définitive)', 'code301'], ['302 (redirection temporaire)', 'code302'], ['4xx (introuvables, interdites)', 'code4xx'],
            ['5xx (erreur du serveur)', 'code5xx'], ['Bloquées par robots.txt', 'blocked_robots'], ['Délai dépassé', 'timeouts'], ['Erreur DNS', 'dns_failures'], ['Logiciel malveillant', 'malware'], ['Autres codes', 'other_codes']]
            .map(([k, f]) => ({ k, n: sum(C, f) })).filter((r) => r.n);
        const st = (d.meta.bing_settings || {});
        return `${noKeys(d, 'bing')}
            <div class="kpis">
                ${kpi('Pages explorées par Bing', n(sum(C, 'crawled')), '<span class="flat">sur la période</span>', '', 'bot')}
                ${kpi('Dans l\'index', last.in_index != null ? n(last.in_index) : '—', last.day ? `<span class="flat">au ${day(last.day)}</span>` : '', '', 'layers')}
                ${kpi('Liens entrants', last.in_links != null ? n(last.in_links) : '—', '<span class="flat">selon Bing</span>', '', 'link')}
                ${kpi('Erreurs d\'exploration', n(sum(C, 'errors')), sum(C, 'errors') ? '<span class="down">sur la période</span>' : '<span class="flat">aucune</span>', '', 'triangle-alert')}
            </div>
            <div class="grid g2">
                <section class="card"><h2>${ic('bot')} Pages explorées par jour</h2>${bars(C, { keys: ['crawled'], labels: ['Explorées'], line: 'in_index', lineLabel: 'Dans l\'index' })}
                    <p class="muted">Barres : pages lues par le robot de Bing · courbe : pages dans son index (6 derniers mois au plus).</p></section>
                <section class="card"><h2>${ic('server')} Réponses du serveur au robot</h2>${hbars(codes, { label: (r) => esc(r.k), empty: 'Aucune exploration sur la période.' })}</section>
                <section class="card"><h2>${ic('triangle-alert')} Problèmes relevés par Bing</h2>
                    ${table([{ h: 'Adresse', v: (r) => `<span class="mono">${esc(r.url)}</span>` }, { h: 'Code', r: 1, v: (r) => esc(r.http_code) }, { h: 'Problème', v: (r) => esc(flags(r.issues)) }, { h: 'Liens', r: 1, v: (r) => n(r.in_links) }],
                        b.issues, { empty: 'Aucun problème.' })}
                    <p class="muted">Une redirection de l'ancienne adresse ou de http vers https est voulue.</p></section>
                <section class="card"><h2>${ic('link')} Pages qui reçoivent des liens</h2>
                    ${hbars(b.links, { label: (r) => pageCell(r.url), empty: 'Aucun lien entrant connu de Bing.' })}</section>
            </div><br>
            <section class="card span-all"><h2>${ic('link')} Liens entrants (sites qui pointent vers le tien)</h2>
                ${table([{ h: 'Depuis', v: (r) => `<a href="${esc(r.source)}" target="_blank" rel="noopener noreferrer">${esc(r.source.replace(/^https?:\/\//, ''))}</a>` },
                    { h: 'Texte du lien', v: (r) => esc(r.anchor || '—') }, { h: 'Vers', v: (r) => pageCell(r.target) }, { h: 'Vu la 1re fois', v: (r) => dateOnly(r.first_seen) }, { h: 'Dernière fois', v: (r) => dateOnly(r.last_seen) }],
                    b.backlinks, { sort: true, empty: 'Aucun lien entrant connu de Bing.' })}
                <p class="muted">Google ne donne pas ses liens par son API : ils sont seulement dans la Search Console (Liens).</p></section><br>
            <section class="card span-all"><h2>${ic('settings')} Quotas et réglages Bing</h2>
                <p>Envoi d'adresses (IndexNow, outil d'envoi) : <b>${st.url_quota ? `${n(st.url_quota.DailyQuota)} par jour, ${n(st.url_quota.MonthlyQuota)} par mois` : '—'}</b>
                    · envoi de contenu : <b>${st.content_quota ? `${n(st.content_quota.DailyQuota)} par jour` : '—'}</b>
                    · accélération de l'exploration : <b>${st.crawl_settings ? (st.crawl_settings.CrawlBoostEnabled ? 'activée' : st.crawl_settings.CrawlBoostAvailable ? 'disponible, non activée' : 'non disponible') : '—'}</b></p></section>`;
    }

    /* ---------- Connexions */
    function sKeys(d) {
        const k = d.keys, m = d.meta;
        const run = (w) => {
            const r = m['run_' + w];
            if (!r) return '<p class="muted">Jamais actualisé.</p>';
            const L = { rows: 'lignes de détail', dims: 'totaux', inspected: 'pages inspectées', trafic: 'jours de trafic', requetes: 'requêtes', pages: 'pages', requetes_pages: 'requête × page',
                exploration: 'jours d\'exploration', problemes: 'problèmes', liens: 'liens', plans: 'plans du site', urls: 'pages vérifiées', mots_cles: 'volumes de recherche', reglages: 'réglages' };
            const st = Object.entries(r.stored || {}).map(([a, b]) => `${n(b)} ${L[a] || a}`).join(' · ');
            return `<p>${r.ok ? '<span class="chip chip--ok">dernier passage réussi</span>' : '<span class="chip chip--warn">dernier passage avec erreurs</span>'} ${dt(r.at)} · ${n(r.calls)} appels · ${String(r.seconds).replace('.', ',')} s</p>
                <p class="muted">${esc(st)}</p>${(r.errors || []).length ? `<ul class="err-list">${r.errors.slice(0, 12).map((e) => `<li class="down">${esc(e)}</li>`).join('')}</ul>` : ''}`;
        };
        const site = m.gsc_site || {}, bsite = m.bing_site || {};
        return `<p class="note">${ic('lock')} Les clés restent sur le serveur, dans un fichier lisible par lui seul. Le tableau de bord ne les affiche jamais. Accès en <b>lecture seule</b> : rien ne peut être modifié chez Google ni chez Bing.</p><br>
            <div class="grid g2">
                <section class="card"><h2>${ic('search')} Google Search Console</h2>
                    ${k.google ? `<p><span class="chip chip--ok">connecté</span> compte de service <b class="mono">${esc(k.google.email)}</b></p>
                        <p class="muted">Projet ${esc(k.google.project)} · enregistré ${ago(k.google.saved_at)}${site.permission ? ` · droit sur ${esc(d.site)} : ${esc({ siteOwner: 'propriétaire', siteFullUser: 'complet', siteRestrictedUser: 'restreint' }[site.permission] || site.permission)}` : ''}</p>`
                        : '<p><span class="chip chip--warn">non connecté</span></p>'}
                    ${run('google')}
                    <details${k.google ? '' : ' open'}><summary>Comment connecter Google (5 minutes, gratuit)</summary><ol class="steps">
                        <li>Sur <b>console.cloud.google.com</b>, crée un projet (par exemple « folio-recherche »). Aucune carte bancaire n'est demandée pour cette API.</li>
                        <li>« API et services » → « Bibliothèque » → <b>Google Search Console API</b> → Activer.</li>
                        <li>« IAM et administration » → « Comptes de service » → Créer (nom : folio-stats, aucun rôle à donner).</li>
                        <li>Dans le compte créé : « Clés » → « Ajouter une clé » → « Créer une clé » → <b>JSON</b>. Un fichier se télécharge.</li>
                        <li>Dans la <b>Search Console</b> (propriété ${esc(d.site)}) : Paramètres → Utilisateurs et autorisations → Ajouter un utilisateur → l'adresse du compte (…@…iam.gserviceaccount.com), autorisation <b>Complète</b>. Le serveur ne demande que la lecture.</li>
                        <li>Choisis le fichier JSON ci-dessous, puis supprime-le de ton ordinateur.</li></ol></details>
                    <form class="form" id="k-google"><div class="field"><label>Fichier JSON du compte de service</label><input type="file" name="file" accept=".json,application/json" required></div>
                        <button class="btn btn--sm btn--blue">Enregistrer et tester</button> ${k.google ? '<button type="button" class="btn btn--sm btn--line" data-forget="google">Supprimer la clé</button>' : ''}
                        <p class="err" id="k-google-msg"></p></form></section>
                <section class="card"><h2>${ic('compass')} Bing Webmaster Tools</h2>
                    ${k.bing ? `<p><span class="chip chip--ok">connecté</span> clé d'API terminant par <b class="mono">${esc(k.bing.end)}</b></p>
                        <p class="muted">Enregistrée ${ago(k.bing.saved_at)}${bsite.site ? ` · site ${esc(bsite.site)}${bsite.verified ? ' (vérifié)' : ' (non vérifié)'}` : ''}</p>` : '<p><span class="chip chip--warn">non connecté</span></p>'}
                    ${run('bing')}
                    <details${k.bing ? '' : ' open'}><summary>Comment connecter Bing (1 minute)</summary><ol class="steps">
                        <li>Sur <b>bing.com/webmasters</b> : roue des paramètres (en haut à droite) → <b>Accès API</b> → « Clé API » → Générer.</li>
                        <li>Copie la clé et colle-la ci-dessous. Elle n'est pas réaffichée ensuite.</li></ol></details>
                    <form class="form" id="k-bing"><div class="field"><label>Clé d'API Bing</label><input type="password" name="key" autocomplete="off" spellcheck="false" required minlength="16" maxlength="64"></div>
                        <button class="btn btn--sm btn--blue">Enregistrer et tester</button> ${k.bing ? '<button type="button" class="btn btn--sm btn--line" data-forget="bing">Supprimer la clé</button>' : ''}
                        <p class="err" id="k-bing-msg"></p></form></section>
            </div><br>
            <section class="card span-all"><h2>${ic('refresh-cw')} Actualisation</h2>
                <p>Automatique chaque jour à 7 h 15 et 19 h 15 : les 10 derniers jours de Google (provisoires jusqu'à 3 jours), tout ce que Bing donne, et l'état de chaque page.</p><br>
                <p class="row"><button class="btn btn--sm" data-refresh="1">${ic('refresh-cw')} Actualiser maintenant</button>
                    <button class="btn btn--sm btn--line" data-refresh="full">Tout relire (16 mois de Google)</button></p>
                ${k.google || k.bing ? '' : '<p class="muted">Connecte d\'abord Google ou Bing.</p>'}</section>`;
    }

    function bindKeys() {
        const ERR = { not_service_account: 'Ce fichier n\'est pas une clé de compte de service Google (JSON).', email: 'Adresse du compte de service invalide.', private_key: 'Clé privée illisible dans ce fichier.',
            bing_key: 'Clé Bing invalide (16 à 64 lettres et chiffres).', write: 'Le serveur ne peut pas écrire le fichier des clés.', refused: 'Clé refusée, rien n\'est changé' };
        const msg = (err) => (err.message === 'refused' ? `${ERR.refused} : ${(err.data && err.data.detail) || ''}` : ERR[err.message] || 'Erreur : ' + err.message);
        const done = (id, r) => {
            const el = $(id);
            const t = r.test || {};
            el.className = t.ok ? 'ok' : 'err';
            el.textContent = t.ok ? `Connexion réussie${t.permission ? ` (droit : ${t.permission})` : ''}${t.site ? ` (site ${t.site})` : ''}. Clique « Actualiser maintenant ».` : `Enregistrée, mais le test échoue : ${t.error || 'erreur inconnue'}`;
            S.sData = null;
        };
        $('#k-google').addEventListener('submit', async (e) => {
            e.preventDefault();
            const f = e.target.file.files[0];
            if (!f || f.size > 20000) { $('#k-google-msg').textContent = 'Choisis le fichier JSON (quelques ko).'; return; }
            try { done('#k-google-msg', await api('search_keys', { body: { which: 'google', json: await f.text() } })); e.target.reset(); }
            catch (err) { $('#k-google-msg').className = 'err'; $('#k-google-msg').textContent = msg(err); }
        });
        $('#k-bing').addEventListener('submit', async (e) => {
            e.preventDefault();
            try { done('#k-bing-msg', await api('search_keys', { body: { which: 'bing', key: e.target.key.value } })); e.target.reset(); }
            catch (err) { $('#k-bing-msg').className = 'err'; $('#k-bing-msg').textContent = msg(err); }
        });
        $$('[data-forget]', view()).forEach((b) => b.addEventListener('click', async () => {
            if (!confirm(`Supprimer la clé ${b.dataset.forget === 'google' ? 'Google' : 'Bing'} du serveur ? Les chiffres déjà récupérés restent.`)) return;
            await api('search_forget', { body: { which: b.dataset.forget } });
            toast('Clé supprimée'); S.sData = null; vSearch();
        }));
    }

    /* ------------------------------------------------------------ Routeur */
    const VIEWS = { apercu: vOverview, direct: vLive, provenance: vSources, recherche: vSearch, candidatures: vCampaigns, retours: vReturns, chaleur: vHeat, lecture: vReading, projets: vProjects,
        contact: vContact, clics: vClicks, frictions: vFrictions, vitesse: vPerf, secrets: vEggs, historique: vHistory, sante: vHealth, reglages: vSettings };
    async function route() {
        if (!S.me) return;
        const [, name = 'apercu', arg] = (location.hash.match(/^#\/([\w-]+)(?:\/([a-z0-9]+))?/) || []);
        // #/lien/k7f2 (lien donné dans les messages du formulaire) → la candidature correspondante
        if (name === 'lien' && arg) {
            const c = (S.campaigns || []).find((x) => x.code === arg);
            location.replace(c ? '#/candidatures/' + c.id : '#/candidatures');
            return;
        }
        $$('.side__nav a').forEach((a) => a.classList.toggle('is-on', a.dataset.r === name));
        menu(false);
        try {
            if (name === 'candidatures' && /^\d+$/.test(arg || '')) await vCampaign(arg);
            else await (VIEWS[name] || vOverview)();
        } catch (e) {
            if (e.message !== 'auth') setView(`<p class="note note--warn">Erreur de chargement : ${esc(e.message)}${e.data && e.data.detail ? '<br>' + esc(e.data.detail) : ''}</p>`);
        }
        window.scrollTo(0, 0);
    }
    addEventListener('hashchange', route);

    async function boot() {
        try {
            const me = await api('me', { params: '' });
            if (!me.auth) return renderLogin(me.pending ? 'totp' : 'password');
            S.me = me;
            S.host = me.host;
            if (localStorage.getItem('stats-excluded-once') !== '1') {
                localStorage.setItem('nostats', '1');
                localStorage.setItem('stats-excluded-once', '1');
                setTimeout(() => toast('Ce navigateur est désormais exclu des statistiques (modifiable dans Réglages).'), 800);
            }
            const list = await api('campaigns', { params: '' });
            S.campaigns = list.campaigns;
            shell();
            await route();
            poll();
            clearInterval(S.timer);
            S.timer = setInterval(poll, 30000);
        } catch (e) { if (e.message !== 'auth') app.innerHTML = `<p class="note">Impossible de joindre le serveur : ${esc(e.message)}</p>`; }
    }
    boot();
})();
