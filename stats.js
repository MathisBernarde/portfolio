/* ==========================================================================
   STATS — mesure d'audience maison, sans cookie, sans dépendance
   --------------------------------------------------------------------------
   • Rien n'est écrit sur l'appareil (sauf le choix « ne pas être mesuré »).
   • Aucun texte tapé n'est envoyé : seulement des étapes, des clés d'éléments,
     des positions en % et des durées.
   • Désactivé si Do Not Track / Global Privacy Control, après ?nostats,
     et en local (file://).
   • Envoi groupé : une requête toutes les 15 s au plus, et une à la sortie.
   ========================================================================== */
(function () {
    'use strict';

    const W = window, D = document, L = location;
    const ENDPOINT = '/collect';
    const params = new URLSearchParams(L.search);

    const store = {
        get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
        set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* bloqué */ } },
    };
    if (params.has('nostats')) store.set('nostats', '1');
    if (params.has('stats')) store.set('nostats', null);

    // Paramètres d'arrivée (lien court ?c=, utm_…) : lus puis retirés de la barre d'adresse
    const arrival = {
        c: (params.get('c') || '').toLowerCase().slice(0, 16) || null,
        us: params.get('utm_source'), um: params.get('utm_medium'), uc: params.get('utm_campaign'),
    };
    const heatmap = params.get('heatmap');
    W.__heatmapParams = heatmap !== null ? Object.fromEntries(params) : null;
    (function cleanUrl() {
        let changed = false;
        ['c', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'nostats', 'stats', 'heatmap', 'hm_from', 'hm_to', 'hm_device', 'hm_mode']
            .forEach((k) => { if (params.has(k)) { params.delete(k); changed = true; } });
        if (changed) history.replaceState(history.state, '', L.pathname + (params.toString() ? '?' + params : '') + L.hash);
    })();

    const dnt = navigator.doNotTrack === '1' || W.doNotTrack === '1' || navigator.globalPrivacyControl === true;
    const local = L.protocol === 'file:';
    W.Stats = {
        status: () => (local ? 'local' : dnt ? 'dnt' : store.get('nostats') === '1' ? 'off' : 'on'),
        optOut: () => store.set('nostats', '1'),
        optIn: () => store.set('nostats', null),
    };

    // Mode carte de chaleur (depuis le tableau de bord) : on affiche le calque, on ne mesure rien
    if (heatmap !== null) {
        const s = D.createElement('script');
        s.src = '/stats/heatmap.js';
        D.head.appendChild(s);
        return;
    }
    if (W.Stats.status() !== 'on') return;

    /* ------------------------------------------------------------ État */
    const now = () => Math.round(performance.now());
    const rnd = () => {
        const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => a[b % 62]).join('');
    };
    const visit = rnd();
    let seq = 0;
    const queue = [];
    const st = { d: 0, a: 0, sc: 0, se: 0, eg: 0 };
    const SECTIONS = ['.hero', '#preuves', '#phare', '#hpb', '#projets', '#competences', '#parcours', '.about', '#contact', '.footer'];
    const EGGS = { tsunami: 1, gravity: 2, hire: 4 };

    const refHost = (() => { try { return D.referrer ? new URL(D.referrer).hostname.toLowerCase() : null; } catch { return null; } })();
    const mq = (q) => (W.matchMedia(q).matches ? 1 : 0);
    const init = {
        r: refHost, c: arrival.c, us: arrival.us, um: arrival.um, uc: arrival.uc,
        l: navigator.language, sl: D.documentElement.lang === 'en' ? 'en' : 'fr',
        sw: screen.width, vw: innerWidth, tp: navigator.maxTouchPoints || 0,
        dk: mq('(prefers-color-scheme: dark)'), rm: mq('(prefers-reduced-motion: reduce)'),
        cn: navigator.connection && navigator.connection.effectiveType || null,
        h: /^#[\w-]{1,39}$/.test(L.hash) ? L.hash : null,
        wd: navigator.webdriver ? 1 : 0,
    };
    Object.keys(init).forEach((k) => { if (init[k] == null) delete init[k]; });

    /* Un événement : [t, type, cible, section, x, y, valeur, méta] (les valeurs vides de fin sont coupées) */
    function ev(type, target, section, x, y, value, meta) {
        const e = [now(), type, target ?? null, section ?? null, x ?? null, y ?? null, value ?? null, meta == null ? null : String(meta).slice(0, 160)];
        while (e.length > 2 && e[e.length - 1] === null) e.pop();
        queue.push(e);
        if (queue.length >= 60) flush();
    }

    /* ------------------------------------------------------------ Envoi */
    function payload(events) {
        const p = { v: visit, s: seq++, i: init, st: { ...st, t: now() }, e: events };
        if (vitals.lcp != null) p.st.lcp = vitals.lcp;
        if (vitals.inp() != null) p.st.inp = vitals.inp();
        if (vitals.cls != null) p.st.cls = Math.round(vitals.cls * 1000);
        if (vitals.fcp != null) p.st.fcp = vitals.fcp;
        if (vitals.ttfb != null) p.st.ttfb = vitals.ttfb;
        return JSON.stringify(p);
    }
    function send(body) {
        const blob = new Blob([body], { type: 'text/plain' });
        if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, blob)) return;
        fetch(ENDPOINT, { method: 'POST', body: blob, keepalive: true, credentials: 'omit' }).catch(() => {});
    }
    let lastSent = 0;
    function flush() {
        tick();
        dwellOut();
        // Plusieurs paquets si besoin : 150 événements et 30 Ko au plus chacun
        do {
            const events = queue.splice(0, 150);
            let body = payload(events);
            while (body.length > 30000 && events.length > 1) {
                queue.unshift(...events.splice(Math.ceil(events.length / 2)));
                seq--; body = payload(events);
            }
            send(body);
        } while (queue.length);
        lastSent = Date.now();
    }

    /* ------------------------------------------------------------ Repères de la page */
    const sectionEls = SECTIONS.map((s) => D.querySelector(s[0] === '#' ? s : (s === '.footer' ? 'footer' : 'section') + s));
    const sheet = D.getElementById('sheet');
    function sectionOf(el) {
        if (!el || !el.closest) return null;
        if (el.closest('#sheet')) return '#sheet';
        if (el.closest('#mnav')) return '#mnav';
        if (el.closest('.topbar')) return '.topbar';
        const s = el.closest('main > section, footer');
        if (!s) return null;
        return s.id ? '#' + s.id : '.' + s.classList[0];
    }
    const rootOf = (sec) => (!sec ? D : sec[0] === '#' ? D.getElementById(sec.slice(1)) : D.querySelector((sec === '.footer' ? 'footer' : sec === '.topbar' ? 'header' : 'section') + sec)) || D;
    const sheetProject = () => (sheet && sheet.open && /^#projet-[\w-]+$/.test(L.hash) ? L.hash.slice(8) : null);

    /* Clé stable d'un élément, relisible par la carte de chaleur :
       sélecteur court, « |n » si plusieurs éléments y répondent dans la même section */
    const KEY_ATTRS = ['data-open', 'data-prefill', 'data-filter', 'data-tl', 'data-lang', 'data-skill', 'data-project'];
    function keyFor(n, sec) {
        if (n.id) return '#' + n.id;
        const tag = n.tagName.toLowerCase();
        let sel = null;
        for (const a of KEY_ATTRS) {
            const v = n.getAttribute(a);
            if (v != null && /^[\w:.-]{1,40}$/.test(v)) { sel = `${tag}[${a}="${v}"]`; break; }
        }
        const href = tag === 'a' && n.getAttribute('href');
        if (!sel && href && !/["\\]/.test(href) && href.length <= 70) sel = `a[href="${href}"]`;
        if (!sel && n.name && /^(input|select|textarea)$/.test(tag)) sel = `${tag}[name="${n.name}"]`;
        if (!sel) {
            const cls = [...n.classList].find((c) => !/^(is-|has-|no-|reveal$|ts-|sx$|ch$|btn--)/.test(c));
            sel = cls ? `${tag}.${cls}` : tag;
        }
        try {
            const list = rootOf(sec).querySelectorAll(sel);
            if (list.length > 1) { const i = Array.prototype.indexOf.call(list, n); if (i >= 0) sel += '|' + i; }
        } catch { /* sélecteur exotique : gardé tel quel */ }
        return sel.slice(0, 96);
    }

    /* ------------------------------------------------------------ Temps, défilement, sections */
    const dwell = {};
    let lastTick = now(), lastInput = now(), visible = !D.hidden;
    const MILESTONES = [25, 50, 75, 90, 100];
    function tick() {
        const t = now(), dt = Math.min(t - lastTick, 5000);
        lastTick = t;
        if (!visible) return;
        st.d += dt;
        if (t - lastInput < 15000) st.a += dt;

        const H = innerHeight;
        const doc = D.documentElement;
        const pct = Math.min(100, Math.round(((scrollY + H) / Math.max(doc.scrollHeight, 1)) * 100));
        if (pct > st.sc) {
            MILESTONES.forEach((m) => { if (st.sc < m && pct >= m) ev('scroll', null, null, null, null, m); });
            st.sc = pct;
        }
        if (sheet && sheet.open) { const p = sheetProject(); if (p) dwell['#sheet|' + p] = (dwell['#sheet|' + p] || 0) + dt; return; }
        // section dominante (la plus visible) + sections vues
        let best = -1, bestArea = 0;
        sectionEls.forEach((el, i) => {
            if (!el) return;
            const r = el.getBoundingClientRect();
            const vis = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0));
            if (vis > bestArea) { bestArea = vis; best = i; }
            if (!(st.se & (1 << i)) && (vis >= H * 0.4 || (r.height > 0 && vis >= r.height * 0.6))) {
                st.se |= 1 << i;
                ev('sec', SECTIONS[i], SECTIONS[i], null, null, t);
            }
        });
        if (best >= 0) dwell[SECTIONS[best]] = (dwell[SECTIONS[best]] || 0) + dt;
    }
    function dwellOut() {
        Object.keys(dwell).forEach((k) => {
            if (dwell[k] < 300) return;
            const [sec, project] = k.split('|');
            ev('dwell', project || null, sec, null, null, dwell[k]);
            delete dwell[k];
        });
    }
    setInterval(tick, 1000);
    ['scroll', 'pointerdown', 'keydown', 'touchstart', 'pointermove', 'wheel'].forEach((n) =>
        addEventListener(n, () => { lastInput = now(); }, { passive: true, capture: true }));

    /* ------------------------------------------------------------ Clics : chaleur, clics morts, clics rageurs */
    const INTERACTIVE = 'a,button,input,select,textarea,label,summary,[role="button"],[data-open],[data-prefill],[data-tl],[tabindex]:not([tabindex="-1"])';
    const BLOCKS = '.card,.proof,.step,.arch__node,.flow__node,.modules li,.figures > div,.crypto,.chip,.tags li,.skills-m li,.matrix td,'
        + '.tl,.path__detail,.about__photo,.mail,.field,.sheet__metrics div,.sheet__value li,.sheet__tech article,.vid,.cover,.hero__name,'
        + '.hero__lead,.hero__sub,.h2,.eyebrow,.more li,.socials li,.contact__note,.brand,p,li,h1,h2,h3,h4,h5,dd,dt,img,figure,pre';
    const recent = [];
    let rageUntil = 0;

    addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        const el = e.target instanceof Element ? e.target : null;
        if (!el || el.closest('.gv-root, .ts-root')) return;
        const sec = sectionOf(el);
        const it = el.closest(INTERACTIVE);
        const node = it || el.closest(BLOCKS) || el;
        const key = keyFor(node, sec);
        let x = null, y = null;
        if (e.detail > 0 && e.clientX + e.clientY > 0) {
            const r = node.getBoundingClientRect();
            if (r.width && r.height) {
                x = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
                y = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
            }
        }
        const project = sec === '#sheet' ? sheetProject() : null;
        ev('click', key, sec, x, y, null, project);

        // Lien sortant
        const a = el.closest('a[href]');
        if (a) {
            const href = a.getAttribute('href');
            if (href.startsWith('mailto:')) ev('out', 'mailto', sec);
            else if (/^https?:/i.test(href)) { try { const u = new URL(href); if (u.host !== L.host) ev('out', (u.host + u.pathname).slice(0, 96), sec); } catch { /* lien invalide */ } }
        }
        // Clic rageur : 3 clics ou plus en 800 ms dans un rayon de 40 px
        const t = now();
        recent.push({ t, x: e.clientX, y: e.clientY });
        while (recent.length && t - recent[0].t > 800) recent.shift();
        if (recent.length >= 3 && t > rageUntil && recent.every((c) => Math.hypot(c.x - e.clientX, c.y - e.clientY) < 40)) {
            ev('rage', key, sec, x, y, recent.length, project);
            rageUntil = t + 1000;
        }
        // Clic mort : rien de cliquable, et rien ne se passe dans les 700 ms
        if (!it && !/^(HTML|BODY|MAIN|SECTION)$/.test(el.tagName) && !String(W.getSelection()).trim()) {
            let reacted = false;
            const zone = el.closest('main > section, footer, header, dialog') || D.body;
            const NOISE = /^(is-offscreen|is-in|is-ready|is-scrolled|is-anim|is-inviting|is-on)$/; // animations de fond, pas une réaction
            const mo = new MutationObserver((list) => {
                for (const m of list) {
                    if (m.attributeName === 'open') { reacted = true; return; }
                    if (!zone.contains(m.target)) continue;
                    // texte qui change tout seul (compteurs, effet de déchiffrement) : pas une réaction au clic
                    if (m.type === 'childList' && m.addedNodes.length && [...m.addedNodes].every((x) => x.nodeType === 3)) continue;
                    if (m.attributeName === 'class') {
                        const before = new Set((m.oldValue || '').split(/\s+/)), after = new Set(m.target.classList);
                        const diff = [...after].filter((c) => !before.has(c)).concat([...before].filter((c) => c && !after.has(c)));
                        if (diff.every((c) => NOISE.test(c))) continue;
                    }
                    reacted = true; return;
                }
            });
            mo.observe(D.body, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'open', 'hidden', 'aria-expanded', 'aria-pressed'] });
            const sy = scrollY, hash = L.hash, sheetOpen = sheet && sheet.open;
            let pointer = false;
            for (let n = el, i = 0; n && i < 4; n = n.parentElement, i++) if (getComputedStyle(n).cursor === 'pointer') { pointer = true; break; }
            setTimeout(() => {
                mo.disconnect();
                if (reacted || scrollY !== sy || L.hash !== hash || (sheet && sheet.open) !== sheetOpen) return;
                ev('dead', key, sec, x, y, null, (pointer || /^(IMG|SVG|PATH|FIGURE)$/i.test(el.tagName) || el.closest('.cover,.vid,.chip,.tags,.tl,.proof') ? 'ui' : 'text') + (project ? ':' + project : ''));
            }, 700);
        }
    }, true);

    addEventListener('copy', () => {
        const n = String(W.getSelection()).length;
        if (n) ev('copy', null, sectionOf(D.getSelection().anchorNode && D.getSelection().anchorNode.parentElement), null, null, n);
    });

    /* ------------------------------------------------------------ Formulaire (étapes seulement, jamais le contenu) */
    const form = D.getElementById('form');
    if (form) {
        const seen = new Set();
        form.addEventListener('focusin', (e) => {
            const name = e.target.name;
            if (!seen.size) ev('form', 'start', '#contact');
            if (name && !seen.has(name) && /^(name|email|message)$/.test(name)) { seen.add(name); ev('form', 'field:' + name, '#contact'); }
            if (!seen.size) seen.add('_');
        });
        new IntersectionObserver((entries, obs) => {
            if (entries.some((x) => x.isIntersecting)) { ev('form', 'view', '#contact'); obs.disconnect(); }
        }, { threshold: 0.5 }).observe(form);
    }

    /* ------------------------------------------------------------ Événements envoyés par le site (app.js, gravity.js) */
    D.addEventListener('track', (e) => {
        const d = e.detail || {};
        if (typeof d.type !== 'string') return;
        if (d.type === 'egg' && EGGS[d.target]) st.eg |= EGGS[d.target];
        const sec = d.type.startsWith('sheet') || d.type === 'video' ? '#sheet' : d.section || null;
        ev(d.type, d.target == null ? null : String(d.target).slice(0, 96), sec, d.x, null, d.value, d.meta);
        if (d.type === 'form' && (d.target === 'sent' || d.target === 'fail')) flush();
    });
    // Événements survenus avant le chargement de ce script (fiche ouverte par un lien direct…)
    W.__statsReady = true;
    (W.__trackBuf || []).splice(0).forEach((detail) => D.dispatchEvent(new CustomEvent('track', { detail })));

    /* ------------------------------------------------------------ Vitesse réelle (Core Web Vitals) et erreurs */
    const vitals = { lcp: null, cls: null, fcp: null, ttfb: null, inter: new Map(), inp() {
        if (!this.inter.size) return null;
        const d = [...this.inter.values()].sort((a, b) => b - a);
        return Math.round(d[Math.min(d.length - 1, Math.floor(d.length / 50))]);
    } };
    const po = (type, cb, extra) => { try { new PerformanceObserver((l) => l.getEntries().forEach(cb)).observe({ type, buffered: true, ...extra }); } catch { /* non géré */ } };
    po('largest-contentful-paint', (en) => { vitals.lcp = Math.round(en.startTime); });
    po('paint', (en) => { if (en.name === 'first-contentful-paint') vitals.fcp = Math.round(en.startTime); });
    let clsWin = 0, clsFirst = 0, clsLast = 0;
    po('layout-shift', (en) => {
        if (en.hadRecentInput) return;
        if (en.startTime - clsLast < 1000 && en.startTime - clsFirst < 5000) clsWin += en.value;
        else { clsWin = en.value; clsFirst = en.startTime; }
        clsLast = en.startTime;
        vitals.cls = Math.max(vitals.cls || 0, clsWin);
    });
    po('event', (en) => { if (en.interactionId) vitals.inter.set(en.interactionId, Math.max(vitals.inter.get(en.interactionId) || 0, en.duration)); }, { durationThreshold: 16 });
    try { const nav = performance.getEntriesByType('navigation')[0]; if (nav) vitals.ttfb = Math.max(0, Math.round(nav.responseStart)); } catch { /* ancien navigateur */ }

    let errors = 0;
    const err = (msg, file, line) => {
        if (errors++ >= 10) return;
        const f = String(file || '').split('/').pop().split('?')[0];
        ev('err', f || null, null, null, null, line || null, String(msg || 'erreur').slice(0, 120));
    };
    addEventListener('error', (e) => { if (e.message) err(e.message, e.filename, e.lineno); });
    addEventListener('unhandledrejection', (e) => err('promesse : ' + (e.reason && e.reason.message || e.reason), '', 0));

    /* ------------------------------------------------------------ Rythme des envois */
    D.addEventListener('visibilitychange', () => {
        if (D.hidden) { tick(); visible = false; flush(); } else { visible = true; lastTick = now(); }
    });
    addEventListener('pagehide', () => { if (visible) { tick(); flush(); } });
    setTimeout(flush, 2000);                                     // la visite apparaît tout de suite dans « En direct »
    setInterval(() => { if (queue.length && Date.now() - lastSent > 14000) flush(); }, 15000);
})();
