/* ==========================================================================
   STATS — mesure d'audience hébergée sur mon serveur, sans cookie, sans dépendance
   --------------------------------------------------------------------------
   • Sur l'appareil, un seul compteur sans identifiant (stockage local « folio-v ») :
     nombre de visites, jour de la dernière, et le code du lien de candidature
     pendant 90 jours. Il sert à savoir si les visiteurs reviennent. Effacé après
     13 mois, ou dès « ne pas être mesuré ».
   • Une visite continue d'une page à l'autre dans le même onglet (une fiche, puis
     l'accueil) : l'onglet garde le numéro de la visite, tiré au hasard, et l'efface
     à sa fermeture (stockage de session « folio-s »).
   • Aucun texte tapé n'est envoyé : seulement des étapes, des clés d'éléments,
     des positions en % et des durées.
   • Vitesse : une page préchargée ou ouverte en arrière-plan (lien ouvert dans
     un nouvel onglet, aperçu Instagram / Facebook) n'envoie pas de temps de
     chargement, qui mesurerait le moment où l'onglet est regardé.
   • Désactivé si Do Not Track / Global Privacy Control, après ?nostats,
     et en local (file://).
   • Envoi groupé : une requête toutes les 15 s au plus, et une à la sortie.
   ========================================================================== */
(function stats() {
    'use strict';

    const W = window, D = document, L = location;
    const BUILD = '__BUILD__'; // remplacé par le numéro de version au déploiement (server/deploy/installer.sh)
    // Page préchargée par le navigateur (et peut-être jamais affichée) : on attend qu'elle soit ouverte
    if (D.prerendering) { D.addEventListener('prerenderingchange', stats, { once: true }); return; }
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
        ['c', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'nostats', 'stats', 'heatmap', 'hm_from', 'hm_to', 'hm_device', 'hm_mode', 'hm_embed', 'hm_radius', 'hm_labels']
            .forEach((k) => { if (params.has(k)) { params.delete(k); changed = true; } });
        if (changed) history.replaceState(history.state, '', L.pathname + (params.toString() ? '?' + params : '') + L.hash);
    })();

    const dnt = navigator.doNotTrack === '1' || W.doNotTrack === '1' || navigator.globalPrivacyControl === true;
    const local = L.protocol === 'file:';
    W.Stats = {
        status: () => (local ? 'local' : dnt ? 'dnt' : store.get('nostats') === '1' ? 'off' : 'on'),
        optOut: () => { store.set('nostats', '1'); store.set('folio-v', null); },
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
    const navEntry = (() => { try { return performance.getEntriesByType('navigation')[0] || null; } catch { return null; } })();
    const activation = navEntry && navEntry.activationStart > 0 ? navEntry.activationStart : 0; // page préchargée : temps depuis l'ouverture
    let offset = 0; // page suivante d'une visite déjà commencée : temps depuis le début de la visite
    const now = () => offset + Math.round(performance.now() - activation);
    // Onglet caché avant l'affichage (ouvert en arrière-plan) : les temps de chargement n'ont pas de sens
    let hiddenAt = D.visibilityState === 'hidden' ? 0 : Infinity;
    try { performance.getEntriesByType('visibility-state').forEach((e) => { if (e.name === 'hidden') hiddenAt = Math.min(hiddenAt, e.startTime); }); } catch { /* ancien navigateur */ }
    addEventListener('visibilitychange', (e) => { if (D.visibilityState === 'hidden') hiddenAt = Math.min(hiddenAt, e.timeStamp); }, true);
    const loadState = activation ? 'prerender' : hiddenAt !== Infinity ? 'hidden' : 'visible';
    const rnd = () => {
        const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => a[b % 62]).join('');
    };
    let visit = rnd();
    let seq = 0;
    const queue = [];
    const SECTIONS = ['.hero', '#preuves', '#phare', '#hpb', '#projets', '#competences', '#parcours', '.about', '#contact', '.footer'];
    const EGGS = { tsunami: 1, gravity: 2, hire: 4 };

    /* Retours : compteur local sans identifiant. Une visite = une session (30 min sans activité la termine).
       Rien n'est lu ni écrit si la mesure est refusée (Do Not Track, GPC, « ne pas être mesuré »). */
    const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const days = (a, b) => Math.round((Date.parse(b + 'T12:00') - Date.parse(a + 'T12:00')) / 86400000);
    const ret = (() => {
        let m = null;
        try { m = JSON.parse(store.get('folio-v') || 'null'); } catch { m = null; }
        if (!m || typeof m.n !== 'number' || !/^\d{4}-\d{2}-\d{2}$/.test(m.f || '') || days(m.f, today) > 395 || days(m.f, today) < 0) m = null; // 13 mois au plus
        const same = !!(m && typeof m.t === 'number' && Date.now() - m.t < 30 * 60000);
        const out = { n: m ? (same ? m.n : m.n + 1) : 1, ds: m && !same && m.l ? Math.max(0, days(m.l, today)) : null, same };
        let c = m && m.c && /^[a-z0-9]{2,16}$/.test(m.c) && days(m.cd, today) <= 90 ? m.c : null, cd = c ? m.cd : null;
        if (arrival.c) { c = arrival.c; cd = today; } else if (c) out.rc = c; // revenu sans le lien : la candidature est retrouvée
        out.save = () => store.set('folio-v', JSON.stringify({ n: out.n, f: m ? m.f : today, l: today, t: Date.now(), c, cd }));
        out.save();
        return out;
    })();

    /* Visite de l'onglet (stockage de session, effacé à la fermeture de l'onglet) : la page suivante
       (une fiche, puis l'accueil) continue la même visite au lieu d'en ouvrir une seconde. */
    const SKEY = 'folio-s';
    const pageStart = Date.now() - Math.round(performance.now() - activation);
    const tab = (() => { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch { return null; } })();
    const cont = !!(ret.same && tab && /^[A-Za-z0-9]{16}$/.test(tab.v) && typeof tab.t0 === 'number'
        && pageStart >= tab.t0 && pageStart - tab.t0 < 5 * 3600000); // 6 h au plus côté serveur
    const st = { d: 0, a: 0, sc: 0, se: 0, eg: 0 };
    if (cont) {
        visit = tab.v;
        offset = pageStart - tab.t0;
        st.d = +tab.d || 0; st.a = +tab.a || 0; st.eg = +tab.eg || 0;
        if (typeof tab.hi === 'number') { st.hi = tab.hi; st.hk = tab.hk; }
    }
    const t0 = cont ? tab.t0 : pageStart;
    const saveTab = () => { try { sessionStorage.setItem(SKEY, JSON.stringify({ v: visit, t0, d: st.d, a: st.a, eg: st.eg, hi: st.hi, hk: st.hk })); } catch { /* bloqué */ } };
    saveTab();

    const refHost = (() => { try { return D.referrer ? new URL(D.referrer).hostname.toLowerCase() : null; } catch { return null; } })();
    const mq = (q) => (W.matchMedia(q).matches ? 1 : 0);
    const platform = (p) => (/^Win/.test(p) ? 'win' : /^Mac/.test(p) ? 'mac' : /^iP(hone|od)/.test(p) ? 'iph' : /^iPad/.test(p) ? 'ipa'
        : /Linux.*(arm|aarch)/i.test(p) ? 'larm' : /Linux/.test(p) ? 'lin' : 'x');
    const init = {
        r: refHost, c: arrival.c, us: arrival.us, um: arrival.um, uc: arrival.uc,
        l: navigator.language, sl: D.documentElement.lang === 'en' ? 'en' : 'fr',
        sw: screen.width, sh: screen.height, vw: innerWidth, tp: navigator.maxTouchPoints || 0,
        dk: mq('(prefers-color-scheme: dark)'), rm: mq('(prefers-reduced-motion: reduce)'),
        cn: navigator.connection && navigator.connection.effectiveType || null,
        h: /^#[\w-]{1,39}$/.test(L.hash) ? L.hash : null,
        wd: navigator.webdriver ? 1 : 0, ih: 1,
        // Moteur réel et système déclarés par le navigateur : un robot qui se fait passer pour un iPhone reste Chromium
        en: navigator.userAgentData ? 'b' : CSS.supports('-moz-orient', 'inline') ? 'g' : 'GestureEvent' in W ? 'w' : 'x',
        pf: platform(navigator.platform || ''),
        ls: loadState, nt: navEntry ? String(navEntry.type).slice(0, 12) : null,
        b: /^[0-9a-f]{7,12}$/.test(BUILD) ? BUILD : null,
        vn: ret.n, ds: ret.ds, ss: ret.same ? 1 : 0, rc: ret.rc || null,
        pg: /^\/(projets\/[a-z0-9]{2,16}\/|en\/(projects\/[a-z0-9]{2,16}\/)?)?$/.test(L.pathname) ? L.pathname : null, // accueil ou page d'une fiche
    };
    Object.keys(init).forEach((k) => { if (init[k] == null) delete init[k]; });
    // Page vue : la première ouvre la visite, les suivantes tracent le parcours (fiche → accueil…)
    queue.push([now(), 'page', init.pg || null, null, null, null, null, cont ? 'suite:' + (init.nt || '') : (init.nt || null)]);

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
        if (cont) return JSON.stringify(p); // page suivante : la vitesse mesurée reste celle de la page d'arrivée
        if (vitals.lcp != null) { p.st.lcp = vitals.lcp; if (vitals.lcpEl) p.st.lcpe = vitals.lcpEl; }
        const inp = vitals.inp();
        if (inp) { p.st.inp = inp.d; p.st.inpe = inp.el; p.st.inpt = inp.ev; p.st.inpw = inp.w; p.st.inpc = inp.c; p.st.inpp = inp.p; }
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
        ret.save(); // dernière activité : une visite reprise dans les 30 min reste la même session
        saveTab();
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
    // Première vraie action humaine. Le défilement seul ne compte pas (un robot fait défiler sans souris ni toucher),
    // ni un mouvement de souris isolé (les robots en envoient un) : il faut plusieurs positions pendant au moins 0,2 s.
    const KIND = { pointerdown: 'clic', keydown: 'clavier', touchstart: 'toucher', wheel: 'molette' };
    let moves = 0, spots = 0, firstMove = 0, lastXY = '';
    ['scroll', 'pointerdown', 'keydown', 'touchstart', 'pointermove', 'wheel'].forEach((n) =>
        addEventListener(n, (e) => {
            lastInput = now();
            if (st.hi != null || n === 'scroll' || !e.isTrusted) return;
            if (n === 'pointermove') {
                const xy = e.clientX + ',' + e.clientY;
                if (xy !== lastXY) { lastXY = xy; spots++; }
                if (!moves++) firstMove = now();
                if (moves < 6 || spots < 4 || now() - firstMove < 200) return;
            }
            st.hi = Math.round(now()); st.hk = KIND[n] || 'souris';
        }, { passive: true, capture: true }));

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
    /* INP : la pire interaction (approximation du 98ᵉ centile : une sur 50 est ignorée), avec l'élément
       touché et le découpage du temps : attente (le navigateur était occupé), code (gestionnaires), affichage. */
    const vitals = { lcp: null, lcpEl: null, cls: null, fcp: null, ttfb: null, inter: new Map(), inp() {
        if (!this.inter.size) return null;
        const list = [...this.inter.values()].sort((a, b) => b.d - a.d);
        const it = list[Math.min(list.length - 1, Math.floor(list.length / 50))];
        return { ...it, d: Math.round(it.d) };
    } };
    const elKey = (n) => { try { return n && n.isConnected ? keyFor(n, sectionOf(n)) : null; } catch { return null; } };
    const po = (type, cb, extra) => { try { new PerformanceObserver((l) => l.getEntries().forEach(cb)).observe({ type, buffered: true, ...extra }); } catch { /* non géré */ } };
    const shown = (t) => t < hiddenAt; // mesuré pendant que la page était visible
    po('largest-contentful-paint', (en) => {
        if (!shown(en.startTime)) return;
        vitals.lcp = Math.max(0, Math.round(en.startTime - activation));
        vitals.lcpEl = elKey(en.element);
    });
    po('paint', (en) => { if (en.name === 'first-contentful-paint' && shown(en.startTime)) vitals.fcp = Math.max(0, Math.round(en.startTime - activation)); });
    let clsWin = 0, clsFirst = 0, clsLast = 0;
    po('layout-shift', (en) => {
        if (en.hadRecentInput) return;
        if (en.startTime - clsLast < 1000 && en.startTime - clsFirst < 5000) clsWin += en.value;
        else { clsWin = en.value; clsFirst = en.startTime; }
        clsLast = en.startTime;
        vitals.cls = Math.max(vitals.cls || 0, clsWin);
    });
    po('event', (en) => {
        if (!en.interactionId) return;
        const prev = vitals.inter.get(en.interactionId);
        if (prev && prev.d >= en.duration) return;
        const target = en.target instanceof Element ? en.target.closest(INTERACTIVE) || en.target : null;
        vitals.inter.set(en.interactionId, {
            d: en.duration, ev: String(en.name).slice(0, 16), el: elKey(target) || (prev && prev.el) || null,
            w: Math.max(0, Math.round(en.processingStart - en.startTime)), c: Math.max(0, Math.round(en.processingEnd - en.processingStart)),
            p: Math.max(0, Math.round(en.startTime + en.duration - en.processingEnd)),
        });
    }, { durationThreshold: 16 });
    // Réponse du serveur : seulement si la page a été chargée sous nos yeux (pas préchargée, pas en arrière-plan)
    if (navEntry && loadState === 'visible') vitals.ttfb = Math.max(0, Math.round(navEntry.responseStart));

    let errors = 0;
    const err = (msg, file, line) => {
        if (errors++ >= 10) return;
        const f = String(file || '').split('/').pop().split('?')[0];
        ev('err', f || null, null, null, null, line || null, String(msg || 'erreur').slice(0, 120));
    };
    addEventListener('error', (e) => { if (e.message) err(e.message, e.filename, e.lineno); });
    addEventListener('unhandledrejection', (e) => err('promesse : ' + (e.reason && e.reason.message || e.reason), '', 0));

    /* ------------------------------------------------------------ Vidéo d'une page projet (/projets/<id>/, arrivée depuis un moteur)
       Même mesure que dans la fiche de l'accueil (app.js) : secondes distinctes réellement lues, point le plus loin. */
    const pm = /^\/(?:projets|en\/projects)\/([\w-]+)\/?$/.exec(location.pathname);
    const pv = pm && !D.getElementById('sheet') && D.querySelector('.vid video');
    let pvFlush = () => {};
    if (pv) {
        const seen = new Set();
        let fresh = 0, pct = 0, last = null;
        pv.addEventListener('timeupdate', () => {
            const t = pv.currentTime;
            if (last !== null && !pv.paused && !D.hidden && t > last && t - last < 1.5) {
                for (let s = Math.floor(last); s < Math.floor(t); s++) if (!seen.has(s)) { seen.add(s); fresh++; }
            }
            last = t;
            if (pv.duration) pct = Math.max(pct, Math.min(100, Math.round(t / pv.duration * 100)));
        });
        pv.addEventListener('seeking', () => { last = null; });
        pv.addEventListener('ended', () => { pct = 100; });
        pv.addEventListener('play', () => ev('video', pm[1], '#sheet', null, null, null, 'play'), { once: true });
        pvFlush = () => { if (fresh >= 1) { ev('video', pm[1], '#sheet', pct, null, fresh, 'watch'); fresh = 0; } };
    }

    /* ------------------------------------------------------------ Rythme des envois */
    D.addEventListener('visibilitychange', () => {
        if (D.hidden) { pvFlush(); tick(); visible = false; flush(); } else { visible = true; lastTick = now(); }
    });
    addEventListener('pagehide', () => { pvFlush(); if (visible) { tick(); flush(); } });
    setTimeout(flush, 2000);                                     // la visite apparaît tout de suite dans « En direct »
    setInterval(() => { if (queue.length && Date.now() - lastSent > 14000) flush(); }, 15000);
})();
