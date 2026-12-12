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
    const flag = (cc) => (cc && /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐');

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
    async function api(name, { params = null, body = null, method = body ? 'POST' : 'GET' } = {}) {
        const url = `/stats/api/${name}${method === 'GET' ? '?' + (params ?? qs()) : ''}`;
        const res = await fetch(url, {
            method, credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', ...(S.me && S.me.csrf ? { 'X-CSRF': S.me.csrf } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        if (res.status === 401) { S.me = null; renderLogin(); throw new Error('auth'); }
        const data = await res.json().catch(() => ({}));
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
        return `<span class="${cls}">${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${sign}${String(Math.round(d * 10) / 10).replace('.', ',')} ${unit === 'pt' ? 'pt' : '%'}</span> <span class="flat">vs période précédente</span>`;
    }
    function kpi(label, value, d, hint = '') {
        return `<div class="kpi"><p class="kpi__l mono">${label}</p><p class="kpi__v num">${value}</p><p class="kpi__d">${d}</p>${hint ? `<p class="kpi__hint">${hint}</p>` : ''}</div>`;
    }
    /* Barres verticales (une série, ou deux empilées) avec infobulle */
    function bars(rows, { keys = ['n'], labels = ['Valeur'], x = (r) => r.day, fmtX = day, h = 180, line = null } = {}) {
        if (!rows.length) return '<p class="empty">Aucune donnée sur cette période.</p>';
        const W = 760, P = 26, bw = (W - P) / rows.length;
        const tot = (r) => keys.reduce((s, k) => s + (+r[k] || 0), 0);
        const max = Math.max(...rows.map(tot), line ? Math.max(...rows.map((r) => +r[line] || 0)) : 0, 1);
        const y = (v) => h - (v / max) * (h - 16);
        let g = '';
        [0, .5, 1].forEach((t) => { const v = Math.round(max * t); g += `<line class="grid-l" x1="${P}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 3}">${n(v)}</text>`; });
        rows.forEach((r, i) => {
            let base = 0;
            const tip = [fmtX(x(r)), ...keys.map((k, j) => `${labels[j]} : ${n(r[k])}`), ...(line ? [`Visiteurs : ${n(r[line])}`] : [])].join('\n');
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
        return `<div class="table-wrap"><table><thead><tr>${cols.map((c, i) => `<th class="${c.r ? 'r' : ''}${sort ? ' sortable' : ''}" data-col="${i}">${c.h}</th>`).join('')}</tr></thead>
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
        ['apercu', 'Vue d\'ensemble'], ['direct', 'En direct'], ['provenance', 'Provenance'], ['candidatures', 'Candidatures'],
        ['_', 'Comportement'], ['lecture', 'Lecture de la page'], ['projets', 'Projets'], ['contact', 'Contact'], ['clics', 'Clics et carte de chaleur'],
        ['frictions', 'Frictions'], ['vitesse', 'Vitesse réelle'], ['secrets', 'Secrets'],
        ['_', 'Données'], ['historique', 'Historique'], ['sante', 'Santé de la collecte'], ['reglages', 'Réglages'],
    ];
    function shell() {
        app.className = 'shell';
        app.innerHTML = `
            <aside class="side" id="side">
                <a class="side__brand" href="#/apercu"><img src="/assets/img/favicon.svg" alt="">Statistiques</a>
                <nav class="side__nav">${ROUTES.map(([k, l]) => (k === '_' ? `<p class="side__group mono">${l}</p>`
                    : `<a href="#/${k}" data-r="${k}">${l}${k === 'direct' ? '<span class="badge" id="live-badge" hidden>0</span>' : ''}</a>`)).join('')}</nav>
                <div class="side__foot">
                    <a class="mono" href="/" target="_blank" rel="noopener">↗ Voir le site</a>
                    <span class="mono">${esc(S.me.login)}${S.me.totp ? ' · 2FA ✓' : ''}</span>
                    <button class="mono" id="logout">Se déconnecter</button>
                </div>
            </aside>
            <div class="main">
                <div class="bar" id="bar"></div>
                <div id="view"></div>
            </div>`;
        $('#logout').addEventListener('click', async () => { await api('logout', { body: {} }).catch(() => {}); S.me = null; renderLogin(); });
        $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) $('#side').classList.remove('is-open'); });
    }
    function filterBar(title, { filters = true } = {}) {
        const [from, to] = range();
        const presets = [['today', 'Aujourd\'hui'], ['7', '7 j'], ['30', '30 j'], ['90', '90 j'], ['365', '12 mois'], ['all', 'Tout']];
        $('#bar').innerHTML = `
            <button class="side__toggle" id="side-toggle" aria-label="Menu">☰</button>
            <h1>${title}</h1>
            ${filters ? `
            <div class="seg" role="group" aria-label="Période">${presets.map(([k, l]) => `<button data-range="${k}" class="${S.f.range === k ? 'is-on' : ''}">${l}</button>`).join('')}</div>
            <label class="ctl ctl--dates">du <input type="date" id="f-from" value="${from}"> au <input type="date" id="f-to" value="${to}"></label>
            <label class="ctl"><select id="f-device" aria-label="Appareil">
                ${[['all', 'Tous appareils'], ['desktop', 'Ordinateur'], ['mobile', 'Mobile'], ['tablet', 'Tablette']].map(([k, l]) => `<option value="${k}"${S.f.device === k ? ' selected' : ''}>${l}</option>`).join('')}
            </select></label>
            <label class="ctl"><select id="f-campaign" aria-label="Candidature">
                <option value="">Toutes les visites</option>
                ${S.campaigns.map((c) => `<option value="${c.id}"${String(S.f.campaign) === String(c.id) ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}
            </select></label>
            <label class="ctl"><input type="checkbox" id="f-bots"${S.f.bots ? ' checked' : ''}> robots</label>` : ''}
            <a class="live-pill${S.live ? ' is-on' : ''}" href="#/direct"><i></i><span id="live-n">${S.live}</span> en ce moment</a>`;
        $('#side-toggle').addEventListener('click', () => $('#side').classList.toggle('is-open'));
        if (!filters) return;
        const save = () => { sessionStorage.setItem('stats-f', JSON.stringify(S.f)); route(); };
        $$('[data-range]').forEach((b) => b.addEventListener('click', () => { S.f.range = b.dataset.range; save(); }));
        ['f-from', 'f-to'].forEach((id) => $('#' + id).addEventListener('change', () => { S.f.range = 'custom'; S.f.from = $('#f-from').value; S.f.to = $('#f-to').value; save(); }));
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
        setView(`${news}
            <div class="kpis">
                ${kpi('Visites', n(k.visits), delta(k.visits, p.visits), `${n(k.from_campaign)} via un lien de candidature`)}
                ${kpi('Visiteurs', n(k.visitors), delta(k.visitors, p.visitors), 'Comptés par jour (aucun suivi d\'un jour à l\'autre)')}
                ${kpi('Durée médiane', dur(k.median_ms), delta(k.median_ms, p.median_ms), `25 % restent plus de ${dur(k.p75_ms)}`)}
                ${kpi('Visites engagées', `${String(k.engaged).replace('.', ',')} %`, delta(k.engaged, p.engaged, { unit: 'pt' }), '30 s de lecture active, une fiche ouverte ou le formulaire commencé')}
                ${kpi('Ouvrent une fiche', `${String(k.sheet_rate).replace('.', ',')} %`, delta(k.sheet_rate, p.sheet_rate, { unit: 'pt' }))}
                ${kpi('Arrivent au contact', `${String(k.contact_seen).replace('.', ',')} %`, delta(k.contact_seen, p.contact_seen, { unit: 'pt' }), `Défilement moyen : ${String(k.avg_scroll).replace('.', ',')} % de la page`)}
                ${kpi('Messages envoyés', n(k.converted), delta(k.converted, p.converted), `${String(k.conversion).replace('.', ',')} % des visites · ${n(k.form_started)} formulaires commencés`)}
                ${kpi('Rebond', `${String(k.bounce).replace('.', ',')} %`, delta(k.bounce, p.bounce, { unit: 'pt', invert: true }), 'Moins de 10 s, aucun clic, moins de la moitié de la page')}
            </div>
            <div class="grid g2">
                <section class="card span2"><header><h2>Visites par jour</h2><span class="mono muted">${day(d.range[0])} → ${day(d.range[1])} · ${d.range[2]} jours</span></header>
                    ${bars(d.series.map((r) => ({ ...r, other: r.visits - r.campaign })), { keys: ['other', 'campaign'], labels: ['Visites', 'Dont candidatures'], line: 'visitors' })}
                    <p class="legend"><span><i data-bg="#2430e6"></i>Visites</span><span><i data-bg="#ff5b2e"></i>Via une candidature</span><span><i data-bg="#0f1013"></i>Visiteurs</span></p>
                </section>
                <section class="card"><h2>Provenance</h2>${hbars(d.sources, { label: (r) => `${esc(r.name === 'direct' ? 'Accès direct' : r.name)} <span class="muted mono">${KIND[r.kind] || ''}</span>`, sub: (r) => (+r.conv ? `${r.conv} msg` : '') })}</section>
                <section class="card"><h2>Projets les plus ouverts</h2>${hbars(d.projects, { label: (r) => esc(pname(r.id)), value: (r) => +r.opens, total: k.visits, sub: (r) => `${r.visits} visites` })}</section>
                <section class="card span2"><h2>Quand viennent les visiteurs</h2><p class="sub">Heure de Paris, jour de la semaine × heure</p>${heat}</section>
                <section class="card span2"><header><h2>Dernières visites via une candidature</h2><a class="mono" href="#/candidatures">Toutes les candidatures →</a></header>
                    ${table([
                        { h: 'Candidature', v: (r) => `<b>${esc(r.label)}</b>${r.company ? `<br><span class="muted">${esc(r.company)}</span>` : ''}` },
                        { h: 'Quand', v: (r) => `${dt(r.started_at)}<br><span class="muted">${ago(r.started_at)}</span>` },
                        { h: 'Durée', r: 1, v: (r) => dur(r.duration_ms) },
                        { h: 'Fiches', r: 1, v: (r) => n(r.sheets) },
                        { h: 'Appareil', v: (r) => `${flag(r.country)} ${esc(r.device)}` },
                        { h: 'Message', v: (r) => (+r.converted ? '<span class="chip chip--ok">envoyé</span>' : '') },
                    ], d.campaign_visits, { empty: 'Aucune visite via un lien de candidature sur cette période.', rowAttr: (r) => `class="click" data-visit="${r.id}"` })}
                </section>
            </div>`);
        bindVisitRows();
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
            case 'egg': return `🥚 secret trouvé : ${esc({ tsunami: 'le tsunami', gravity: 'la gravité', hire: 'hire() dans la console' }[e.target] || e.target)}`;
            case 'filter': return `filtre : ${esc(filterName(e.target || ''))}`;
            case 'out': return `lien sortant : ${esc(e.target)}`;
            case 'timeline': return `frise : ${esc(e.target)}`;
            case 'video': return `essaie de lancer la vidéo de ${esc(pname(e.target))}`;
            case 'scroll': return `descend à ${v} % de la page`;
            case 'dwell': return `${dur(v)} sur « ${sname(e.section)} »${e.target ? ' (' + esc(pname(e.target)) + ')' : ''}`;
            case 'err': return `<span class="down">erreur JavaScript</span> : ${esc(e.meta)}`;
            case 'gravity': return `gravité : ${dur(v)}, ${esc(e.meta)} blocs lancés`;
            case 'hint': return `bulle de langue : ${esc(e.target)}`;
            case 'crypto': return 'tape dans la démo de chiffrement';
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
        dlg.innerHTML = `<header><h2>Visite du ${dt(v.started_at)}</h2><button class="btn btn--sm btn--line" data-close>Fermer</button></header>
            <p class="row">${flag(v.country)} ${esc(regionName(v.country))} · ${esc(v.device)} · ${esc(v.browser || '')} ${esc(v.browser_v || '')} · ${esc(v.os || '')}
                · ${dur(v.duration_ms)} (actif ${dur(v.active_ms)}) · ${v.max_scroll} % de la page${v.campaign ? ` · <span class="chip chip--blue">${esc(v.campaign)}</span>` : ''}
                ${v.referrer ? ` · depuis ${esc(v.referrer)}` : ''}${+v.converted ? ' · <span class="chip chip--ok">message envoyé</span>' : ''}</p>
            <ol class="timeline">${d.events.filter((e) => e.type !== 'dwell' || +e.value > 3000).map((e) => `<li><span class="t">${clock(e.t_ms)}</span>${describe(e)}</li>`).join('') || '<li>Aucun événement.</li>'}</ol>`;
        dlg.style.maxWidth = '760px'; dlg.style.width = 'calc(100% - 24px)'; dlg.style.maxHeight = '86vh'; dlg.style.margin = 'auto';
        document.body.appendChild(dlg);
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
                    <p>${notif === 'granted' ? '<span class="chip chip--ok">activée</span> Une notification apparaît quand un lien de candidature est ouvert, tant qu\'un onglet du tableau de bord reste ouvert.'
                        : notif === 'unsupported' ? 'Ce navigateur ne gère pas les notifications.' : '<button class="btn btn--sm" id="notif">Me prévenir quand une candidature ouvre le portfolio</button>'}</p>
                    ${d.last_campaign && d.last_campaign.label ? `<p class="muted mono">Dernière : ${esc(d.last_campaign.label)} · ${ago(d.last_campaign.started_at)}</p>` : ''}</section>
            </div>
            <h2 class="section-title">Visiteurs présents</h2>
            <div class="grid g3">${d.visits.map((v) => `<article class="live-card" data-visit="${v.id}">
                <p><b>${flag(v.country)} ${esc(regionName(v.country))}</b> · ${esc(v.device)} · ${esc(v.browser || '')}</p>
                <p>Sur : <b>${esc(sname(v.section))}</b> · ${dur(v.duration_ms)} · ${v.max_scroll} %</p>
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
                <section class="card"><h2>Pays</h2>${hbars(d.countries, { label: (r) => `${flag(r.k)} ${esc(regionName(r.k))}`, total: T, limit: 15 })}</section>
                <section class="card"><h2>Langue du navigateur</h2>${hbars(d.langs, { label: (r) => esc(langName(r.k)), total: T })}
                    <h2 class="section-title">Langue affichée à l'arrivée</h2>${hbars(d.site_langs, { label: (r) => (r.k === 'en' ? 'Anglais' : r.k === 'fr' ? 'Français' : '?'), total: T })}</section>
                <section class="card"><h2>Appareils</h2>${hbars(d.devices, { label: (r) => esc({ desktop: 'Ordinateur', mobile: 'Mobile', tablet: 'Tablette' }[r.k] || r.k), total: T, sub: (r) => `${dur(r.avg_ms)} · ${r.scroll} %` })}
                    <h2 class="section-title">Largeur de fenêtre</h2>${hbars(d.screens, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Navigateurs</h2>${hbars(d.browsers, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Systèmes</h2>${hbars(d.os, { label: (r) => esc(r.k), total: T })}
                    <h2 class="section-title">Réseau</h2>${hbars(d.connections, { label: (r) => esc(r.k), total: T })}</section>
                <section class="card"><h2>Arrivée</h2>${hbars(d.entries, { label: (r) => esc(r.k.startsWith('#projet-') ? 'Fiche ' + pname(r.k.slice(8)) : r.k), total: T })}
                    <h2 class="section-title">Préférences</h2>
                    <p>Mode sombre : <b>${d.prefs.dark ?? '—'} %</b> · animations réduites : <b>${d.prefs.reduced ?? '—'} %</b></p>
                    <p class="muted">Avec « animations réduites », le tsunami et la gravité sont désactivés.</p></section>
            </div>`);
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
                        <div class="field"><label for="c-label">Libellé *</label><input id="c-label" name="label" required maxlength="80" placeholder="Acme : alternance développeur"></div>
                        <div class="two"><div class="field"><label for="c-company">Entreprise</label><input id="c-company" name="company" maxlength="80"></div>
                            <div class="field"><label for="c-position">Poste</label><input id="c-position" name="position" maxlength="80"></div></div>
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
                    { h: 'Lien', v: (c) => `<button class="chip chip--blue" data-copy="https://${esc(linkOf(c))}">/${esc(c.code)} ⧉</button><br><span class="mono muted">${esc(CHANNEL[c.channel] || c.channel)}</span>` },
                    { h: 'État', v: status },
                    { h: 'Clics lien', r: 1, v: (c) => `${n(+c.hits - +c.qr_hits)}${+c.bot_hits ? `<br><span class="muted mono">+${c.bot_hits} aperçus</span>` : ''}` },
                    { h: 'Scans QR', r: 1, v: (c) => n(c.qr_hits) },
                    { h: 'Visites', r: 1, v: (c) => n(c.visits) },
                    { h: 'Temps total', r: 1, v: (c) => dur(+c.total_ms) },
                    { h: 'Projets vus', r: 1, v: (c) => n(c.projects) },
                    { h: 'Message', v: (c) => (+c.converted ? '<span class="chip chip--ok">reçu</span>' : +c.form_started ? '<span class="chip chip--warn">commencé</span>' : '') },
                ], rows, { empty: 'Aucun lien pour l\'instant.', rowAttr: (c) => `class="click" data-camp="${c.id}"`, sort: true })}
            </section>`);
        $('#show-arch').addEventListener('change', (e) => { sessionStorage.setItem('stats-archived', e.target.checked ? '1' : '0'); vCampaigns(); });
        $$('[data-copy]', view()).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); copy(b.dataset.copy); }));
        $$('[data-camp]', view()).forEach((tr) => tr.addEventListener('click', () => { location.hash = '#/candidatures/' + tr.dataset.camp; }));
        $('#camp-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.target));
            try {
                const r = await api('campaign_save', { body });
                const c = { id: r.id, code: r.code };
                $('#camp-new').innerHTML = `<br><div class="link-box"><code>${esc(S.host)}/${esc(r.code)}</code><button class="btn btn--sm btn--blue" data-copy="https://${esc(S.host)}/${esc(r.code)}">Copier</button></div><br>${qrBlock(c)}`;
                $$('[data-copy]', $('#camp-new')).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy)));
                bindQr(c);
                e.target.reset();
                $('#camp-err').textContent = '';
                const list = await api('campaigns', { params: '' });
                S.campaigns = list.campaigns;
                toast('Lien créé : /' + r.code);
            } catch (err) {
                $('#camp-err').textContent = { code_taken: 'Ce code est déjà pris.', code_format: 'Code : 2 à 16 lettres minuscules ou chiffres, hors mots réservés.', label: 'Le libellé est obligatoire.' }[err.message] || 'Erreur : ' + err.message;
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
            if (!visits.length && sentDays != null && sentDays >= 7) advice = `<div class="advice"><span>⏰</span><div><b>Pas encore ouverte, ${sentDays} jours après l'envoi.</b>Une relance courte est le bon réflexe à ce stade.</div></div>`;
            else if (last && !visits.some((v) => +v.converted)) {
                const tl = d.timeline[last.id] || [];
                const read = tl.filter((e) => e.type === 'sheet_close').sort((a, b) => b.value - a.value)[0];
                advice = `<div class="advice"><span>💡</span><div><b>Ouverte ${ago(last.started_at)}, ${dur(+last.duration_ms)} sur le site${read ? `, surtout « ${esc(pname(read.target))} » (${dur(+read.value)})` : ''}.</b>
                    C'est le bon moment pour relancer${read ? ` en parlant de ${esc(pname(read.target))}` : ''}.</div></div>`;
            }
        }
        setView(`
            <p class="row"><a class="mono" href="#/candidatures">← Toutes les candidatures</a></p><br>
            <div class="grid g2">
                <section class="card"><header><h2>${esc(c.label)}</h2>${status({ ...c, visits: visits.length, last_visit: last && last.started_at })}</header>
                    <p class="muted">${esc([c.company, c.position, CHANNEL[c.channel]].filter(Boolean).join(' · '))}${c.sent_at ? ` · envoyée le ${new Date(c.sent_at + 'T12:00').toLocaleDateString('fr-FR')}` : ''} · créée ${ago(c.created_at)}</p>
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
                    <span>${flag(v.country)} ${esc(v.device)} · ${esc(v.browser || '')}</span><span>${dur(+v.duration_ms)}</span><span>${v.max_scroll} % de la page</span>
                    ${+v.converted ? '<span class="chip chip--ok">message envoyé</span>' : +v.form_started ? '<span class="chip chip--warn">formulaire commencé</span>' : ''}
                    ${+v.is_bot ? '<span class="chip">robot</span>' : ''}<button class="btn btn--sm btn--line" data-visit="${v.id}">Tout le détail</button></summary>
                    <ol class="timeline"><li><span class="t">0:00</span>arrivée</li>${tl.map((e) => `<li><span class="t">${clock(e.t_ms)}</span>${describe(e)}</li>`).join('')}</ol></details>`;
            }).join('') || '<p class="empty">Aucune visite avec JavaScript pour ce lien.</p>'}</section>
            <h2 class="section-title">Passages par le lien</h2>
            <section class="card">${table([
                { h: 'Quand', v: (h) => `${dt(h.at)} <span class="muted">${ago(h.at)}</span>` },
                { h: 'Via', v: (h) => (+h.is_bot ? `<span class="chip">aperçu ${esc(h.browser)}</span>` : +h.via_qr ? 'QR code' : 'lien') },
                { h: 'Pays', v: (h) => `${flag(h.country)} ${esc(regionName(h.country))}` },
                { h: 'Appareil', v: (h) => `${esc(h.device)}${+h.is_bot ? '' : ' · ' + esc(h.browser || '')}` },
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
                <section class="card span2"><header><h2>Jusqu'où les visiteurs vont</h2><a class="btn btn--sm btn--line" href="/?heatmap=1&hm_mode=scroll&${hmParams()}" target="_blank" rel="noopener">Voir sur le site ↗</a></header>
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
                    { h: 'Vidéo tentée', r: 1, v: (r) => n(r.video) },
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
        filterBar('Clics et carte de chaleur');
        const d = await api('clicks');
        const open = (dev, mode) => {
            const url = `/?heatmap=1&hm_mode=${mode}&${hmParams({ hm_device: dev })}`;
            if (dev === 'mobile') window.open(url, 'heatmap-mobile', 'width=390,height=844'); else window.open(url, '_blank', 'noopener');
        };
        setView(`
            <section class="card card--blue"><h2>Carte de chaleur sur le vrai site</h2>
                <p>Le site s'ouvre avec un calque : chaque clic est replacé sur l'élément cliqué (et non sur des coordonnées d'écran), donc la carte reste juste à toutes les largeurs, même après une modification du site.</p><br>
                <div class="row">
                    <button class="btn" data-hm="desktop:click">Clics · ordinateur</button>
                    <button class="btn" data-hm="mobile:click">Clics · mobile (fenêtre 390 × 844)</button>
                    <button class="btn" data-hm="all:dead">Clics sans effet</button>
                    <button class="btn" data-hm="all:rage">Clics répétés</button>
                    <button class="btn" data-hm="all:scroll">Défilement</button>
                    <button class="btn" data-hm="all:attention">Attention par section</button>
                </div></section><br>
            <section class="card"><header><h2>Éléments cliqués</h2><span class="mono muted">${n(d.clicks)} clics · ${n(d.total)} visites</span></header>
                ${table([
                    { h: 'Élément', v: (r) => `<b>${esc(tname(r.section, r.target))}</b><br><span class="sel">${esc(r.target)}</span>` },
                    { h: 'Section', v: (r) => esc(sname(r.section)) + (r.section === '#sheet' && r.project ? ` (${esc(pname(r.project))})` : '') },
                    { h: 'Clics', r: 1, v: (r) => n(r.clicks) },
                    { h: 'Visites', r: 1, v: (r) => `${n(r.visits)}<br><span class="muted">${pcs(+r.visits, d.total)}</span>` },
                    { h: 'Mobile', r: 1, v: (r) => pcs(+r.mobile, +r.clicks) },
                    { h: 'Sans effet', r: 1, v: (r) => (+r.dead_ui ? `<span class="down">${n(r.dead_ui)}</span>` : '0') + (+r.dead_text ? `<br><span class="muted">+${r.dead_text} texte</span>` : '') },
                    { h: 'Répétés', r: 1, v: (r) => (+r.rage ? `<span class="down">${n(r.rage)}</span>` : '0') },
                ], d.targets, { sort: true })}</section>`);
        $$('[data-hm]').forEach((b) => b.addEventListener('click', () => { const [dev, mode] = b.dataset.hm.split(':'); open(dev, mode); }));
    }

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
            ${d.video_wanted.length ? `<div class="advice"><span>🎬</span><div><b>Des visiteurs essaient de lancer des vidéos qui n'existent pas encore :</b>
                ${d.video_wanted.map((v) => `${esc(pname(v.id))} (${v.visits} visite${v.visits > 1 ? 's' : ''})`).join(', ')}. Ce sont les vidéos à tourner en premier (voir docs/VIDEOS.md).</div></div><br>` : ''}
            <div class="grid g2">
                <section class="card"><h2>Clics sans effet sur des éléments d'interface</h2><p class="sub">Les visiteurs pensent que c'est cliquable : à rendre cliquable ou à clarifier</p>
                    ${table([{ h: 'Élément', v: (r) => `${esc(tname(r.section, r.target))}<br><span class="sel">${esc(sname(r.section))}</span>` }, { h: 'Clics', r: 1, v: (r) => n(r.n) }, { h: 'Visites', r: 1, v: (r) => n(r.visits) }], ui, { empty: 'Aucun.' })}</section>
                <section class="card"><h2>Clics répétés</h2>${table([{ h: 'Élément', v: (r) => esc(tname(r.section, r.target)) }, { h: 'Fois', r: 1, v: (r) => n(r.n) }, { h: 'Max d\'affilée', r: 1, v: (r) => n(r.max_clicks) }], d.rage, { empty: 'Aucun.' })}
                    <h2 class="section-title">Clics sur du texte</h2>${table([{ h: 'Élément', v: (r) => esc(tname(r.section, r.target)) }, { h: 'Clics', r: 1, v: (r) => n(r.n) }], txt.slice(0, 10), { empty: 'Aucun.' })}</section>
                <section class="card span2"><h2>Erreurs JavaScript</h2>${table([
                    { h: 'Message', v: (r) => `<span class="sel">${esc(r.message)}</span>` }, { h: 'Fichier', v: (r) => esc(`${r.file || '?'}:${r.line || '?'}`) },
                    { h: 'Fois', r: 1, v: (r) => n(r.n) }, { h: 'Visites', r: 1, v: (r) => n(r.visits) }, { h: 'Navigateurs', v: (r) => esc(r.browsers || '') }, { h: 'Dernière', v: (r) => ago(r.last) },
                ], d.errors, { empty: 'Aucune erreur JavaScript. 👌' })}</section>
            </div>`);
    }

    /* ------------------------------------------------------------ Vitesse */
    async function vPerf() {
        filterBar('Vitesse réelle');
        const d = await api('perf');
        const NAMES = { lcp: ['Plus grand élément affiché (LCP)', 'ms'], inp: ['Réactivité aux clics (INP)', 'ms'], cls: ['Stabilité visuelle (CLS)', ''], fcp: ['Premier affichage (FCP)', 'ms'], ttfb: ['Réponse du serveur (TTFB)', 'ms'] };
        const fmt = (m, v) => (v == null ? '—' : m === 'cls' ? (v / 1000).toFixed(3).replace('.', ',') : `${n(v)} ms`);
        const rate = (m, v) => { const [g, p] = d.thresholds[m]; return v == null ? '' : v <= g ? 'chip--ok' : v <= p ? 'chip--warn' : 'chip--bad'; };
        const devs = Object.keys(d.devices);
        setView(`${devs.length ? devs.map((dev) => `<h2 class="section-title">${esc({ all: 'Tous les appareils', desktop: 'Ordinateur', mobile: 'Mobile', tablet: 'Tablette' }[dev])}</h2>
            <div class="grid g4">${Object.entries(d.devices[dev]).map(([m, s]) => `<section class="card vital">
                <p class="mono muted">${NAMES[m][0]}</p><p class="vital__v"><span class="chip ${rate(m, s.p75)}">${fmt(m, s.p75)}</span></p>
                <p class="muted">75 % des visites font mieux · médiane ${fmt(m, s.p50)} · 95 % : ${fmt(m, s.p95)}</p>
                <div class="vital__bar"><i data-w="${s.good ?? 0}"></i><i data-w="${s.good == null ? 0 : 100 - s.good - s.poor}"></i><i data-w="${s.poor ?? 0}"></i></div>
                <p class="mono muted">${s.good ?? '—'} % bon · ${s.poor ?? '—'} % mauvais · ${n(s.n)} mesures</p></section>`).join('')}</div>`).join('') : '<p class="empty">Aucune mesure sur cette période.</p>'}
            <div class="grid g2"><section class="card"><h2>LCP par jour (75ᵉ centile)</h2>${bars(d.trend.map((r) => ({ ...r, v: r.p75 })), { keys: ['v'], labels: ['LCP p75 (ms)'] })}</section>
            <section class="card"><h2>LCP par navigateur</h2>${table([{ h: 'Navigateur', v: (r) => esc(r.browser) }, { h: 'p75', r: 1, v: (r) => fmt('lcp', r.p75) }, { h: 'Mesures', r: 1, v: (r) => n(r.n) }], d.browsers)}
                <p class="muted">Seuils Google : LCP bon ≤ 2 500 ms, INP ≤ 200 ms, CLS ≤ 0,1, FCP ≤ 1 800 ms, TTFB ≤ 800 ms.</p></section></div>`);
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
                ${kpi('🌊 Tsunami vu', n(d.tsunami), '', `${pcs(d.tsunami, T)} des visites ont changé de langue`)}
                ${kpi('🪐 Gravité (code Konami)', n(d.gravity), '', `${pcs(d.gravity, desk)} des visites sur ordinateur`)}
                ${kpi('⌨️ hire() dans la console', n(d.hire), '', `${pcs(d.hire, T)} des visites`)}
                ${kpi('🔐 Démo de chiffrement', n(d.crypto), '', `${pcs(d.crypto, T)} ont tapé dans la démo`)}
            </div>
            <div class="grid g3">
                <section class="card"><h2>Secrets trouvés par visite</h2>${hbars(d.found.map((r) => ({ k: r.k, n: r.n })), { label: (r) => `${r.k} secret${r.k > 1 ? 's' : ''}`, total: T })}</section>
                <section class="card"><h2>Gravité</h2><p>Parties : <b>${n(g.n)}</b></p><p>Durée moyenne : <b>${dur(g.avg_ms)}</b> (record ${dur(g.max_ms)})</p>
                    <p>Blocs lancés : <b>${g.avg_throws ?? '—'}</b> en moyenne, record <b>${n(g.max_throws)}</b></p></section>
                <section class="card"><h2>Changements de langue</h2>${hbars(d.lang, { label: (r) => `${r.k === 'en' ? 'FR → EN' : 'EN → FR'} <span class="muted">${r.src === 'hint' ? 'via la bulle' : 'bouton'}</span>` })}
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
        filterBar('Santé de la collecte', { filters: false });
        const d = await api('health', { params: '' });
        const REASONS = { too_big: 'Envoi trop gros', cross_site: 'Envoyé depuis un autre site', bad_origin: 'Origine invalide', rate_ip: 'Trop d\'envois (limite)', bad_json: 'JSON invalide',
            bad_visit: 'Identifiant de visite invalide', bad_events: 'Liste d\'événements invalide', bad_event: 'Événement mal formé', bad_time: 'Horodatage invalide', bad_type: 'Type inconnu',
            visit_owner: 'Visite d\'un autre navigateur', visit_payloads: 'Trop d\'envois pour une visite', visit_events: 'Trop d\'événements pour une visite' };
        const tot = d.tables.reduce((s, t) => s + +t.mb, 0);
        setView(`
            <div class="kpis">
                ${kpi('Envois reçus (30 j)', n(d.payloads), '', `${n(d.events)} événements`)}
                ${kpi('Envois refusés (30 j)', n(d.rejects.reduce((s, r) => s + +r.n, 0)), '', 'voir le détail par raison')}
                ${kpi('Robots écartés (30 j)', n(d.bots.reduce((s, r) => s + +r.n, 0)), '', 'exclus des statistiques, visibles avec « robots »')}
                ${kpi('Taille de la base', `${String(Math.round(tot * 10) / 10).replace('.', ',')} Mo`, '', `données depuis le ${d.oldest ? new Date(d.oldest + 'T12:00').toLocaleDateString('fr-FR') : '—'}`)}
            </div>
            <div class="grid g2">
                <section class="card"><h2>Envois refusés par raison</h2>${hbars(Object.values(d.rejects.reduce((a, r) => { a[r.reason] = a[r.reason] || { k: r.reason, n: 0 }; a[r.reason].n += +r.n; return a; }, {})), { label: (r) => esc(REASONS[r.k] || r.k), orange: true, empty: 'Aucun envoi refusé. 👌' })}</section>
                <section class="card"><h2>Robots reconnus</h2>${hbars(d.bots, { label: (r) => esc(r.reason), empty: 'Aucun robot.' })}</section>
                <section class="card"><h2>Tables</h2>${table([{ h: 'Table', v: (r) => `<span class="sel">${esc(r.t)}</span>` }, { h: 'Lignes', r: 1, v: (r) => n(r.n) }, { h: 'Mo', r: 1, v: (r) => esc(r.mb) }], d.tables)}</section>
                <section class="card"><h2>Fonctionnement</h2>
                    <p>Dernière tâche de nuit : <b>${d.nightly && d.nightly.at ? dt(d.nightly.at) : 'jamais'}</b><br><span class="muted">${esc(d.nightly && d.nightly.detail || '')}</span></p><br>
                    <p>Table des pays : <b>${n(d.geo_rows)}</b> plages d'adresses · visites sans pays (30 j) : <b>${n(d.unknown_country)}</b></p><br>
                    <p class="muted mono">PHP ${esc(d.php)} · ${esc(d.db)}</p><br>
                    <div class="row"><a class="btn btn--sm btn--line" href="/stats/api/export?what=visits&${qs()}">Exporter les visites (CSV)</a>
                        <a class="btn btn--sm btn--line" href="/stats/api/export?what=events&${qs()}">Exporter les événements (CSV)</a></div>
                    <p class="muted mono">Export selon les filtres des autres pages (période, appareil, candidature).</p></section>
            </div>`);
    }

    /* ------------------------------------------------------------ Réglages */
    async function vSettings() {
        filterBar('Réglages', { filters: false });
        const log = await api('log', { params: '' });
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
                <section class="card span2"><h2>Journal</h2>${table([{ h: 'Quand', v: (r) => dt(r.at) }, { h: 'Action', v: (r) => `<span class="sel">${esc(r.action)}</span>` }, { h: 'Détail', v: (r) => esc(r.detail || '') }], log.log)}</section>
            </div>`);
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

    /* ------------------------------------------------------------ Routeur */
    const VIEWS = { apercu: vOverview, direct: vLive, provenance: vSources, candidatures: vCampaigns, lecture: vReading, projets: vProjects, contact: vContact,
        clics: vClicks, frictions: vFrictions, vitesse: vPerf, secrets: vEggs, historique: vHistory, sante: vHealth, reglages: vSettings };
    async function route() {
        if (!S.me) return;
        const [, name = 'apercu', arg] = (location.hash.match(/^#\/([\w-]+)(?:\/(\d+))?/) || []);
        $$('.side__nav a').forEach((a) => a.classList.toggle('is-on', a.dataset.r === name));
        const side = $('#side');
        if (side) side.classList.remove('is-open');
        try {
            if (name === 'candidatures' && arg) await vCampaign(arg);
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
