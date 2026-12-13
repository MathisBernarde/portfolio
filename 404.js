/* ==========================================================================
   Page 404 : langue (même choix que le site), adresse demandée, suggestion,
   et le « 404 » qui réagit au curseur comme le nom en haut de l'accueil.
   Aucune mesure d'audience sur cette page.
   ========================================================================== */
(() => {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);

    const T = {
        fr: {
            title: 'Page introuvable — Mathis Bernardé',
            kicker: 'Erreur 404 · page introuvable',
            lead: 'Cette page n\'existe pas, <em>ou plus</em>.',
            sub: 'L\'adresse est peut-être mal recopiée, ou le lien est ancien. Le reste du site, lui, répond.',
            home: 'Retour à l\'accueil', projects: 'Voir les projets', contact: 'Me contacter',
            termhead: 'Réponse du serveur', term: 'Réponse du serveur',
            alive: '// l\'accueil, lui, répond',
            none: '// aucune page à cette adresse',
            short: '// ce lien court n\'existe pas, ou il a été archivé',
            maybe: (what) => `// vous cherchiez peut-être ${what}`,
            what: { projets: 'les projets', contact: 'le contact', competences: 'les compétences', parcours: 'le parcours' },
        },
        en: {
            title: 'Page not found — Mathis Bernardé',
            kicker: 'Error 404 · page not found',
            lead: 'This page doesn\'t exist, <em>or no longer does</em>.',
            sub: 'The address may have been mistyped, or the link is old. The rest of the site is still here.',
            home: 'Back to the homepage', projects: 'See the projects', contact: 'Contact me',
            termhead: 'Server response', term: 'Server response',
            alive: '// the homepage is still up',
            none: '// nothing at this address',
            short: '// this short link doesn\'t exist, or it has been archived',
            maybe: (what) => `// maybe you were looking for ${what}`,
            what: { projets: 'the projects', contact: 'the contact form', competences: 'the skills', parcours: 'the background' },
        },
    };

    /* Langue : celle choisie sur le site, sinon celle du navigateur */
    let lang = 'fr';
    try { const s = localStorage.getItem('lang'); if (s === 'fr' || s === 'en') lang = s; else if (!/^fr\b/i.test(navigator.language || 'fr')) lang = 'en'; } catch { /* stockage bloqué */ }

    /* Adresse demandée : affichée en texte, jamais interprétée */
    let path = '/';
    try { path = decodeURIComponent(location.pathname); } catch { path = location.pathname; }
    if (path.length > 72) path = path.slice(0, 71) + '…';
    const isShort = /^\/[A-Za-z0-9]{2,16}\/?$/.test(location.pathname);
    const SUGGEST = [
        [/projet|project|portfolio|work|hpb|sasp|todo|to-do|crypto|chiffr|extension/i, 'projets'],
        [/contact|mail|hire|embauch|recrut|message/i, 'contact'],
        [/competen|compéten|skill|stack|techno/i, 'competences'],
        [/parcours|path|cv|resume|résumé|experien|formation|about/i, 'parcours'],
    ];
    const hit = isShort ? null : SUGGEST.find(([re]) => re.test(path));

    function render() {
        const t = T[lang];
        document.documentElement.lang = lang;
        document.title = t.title;
        document.querySelectorAll('[data-t]').forEach((el) => {
            const v = t[el.dataset.t];
            if (typeof v !== 'string') return;
            if (v.includes('<em>')) el.innerHTML = v; else el.textContent = v;   // textes fixes de ce fichier uniquement
        });
        document.querySelectorAll('[data-t-attr]').forEach((el) => {
            const [attr, key] = el.dataset.tAttr.split(':');
            el.setAttribute(attr, t[key]);
        });
        document.querySelectorAll('.lang button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));

        // Réponse du serveur, construite nœud par nœud (l'adresse ne passe jamais par innerHTML)
        const pre = $('#trace');
        const span = (cls, text) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; return s; };
        const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; return a; };
        const nl = () => document.createTextNode('\n');
        pre.replaceChildren(
            span('k', 'GET'), document.createTextNode(' '), span('', path), nl(),
            span('bad', '← 404'), document.createTextNode(' '), span('c', isShort ? t.short : t.none), nl(),
            ...(hit ? [span('ok', '→ 200'), document.createTextNode(' '), link('/#' + hit[1], '/#' + hit[1]), document.createTextNode(' '), span('c', t.maybe(t.what[hit[1]])), nl()] : []),
            span('ok', '→ 200'), document.createTextNode(' '), link('/', '/'), document.createTextNode(' '), span('c', t.alive), nl(),
            (() => { const c = span('cursor', ''); c.setAttribute('aria-hidden', 'true'); return c; })(),
        );
    }
    render();

    document.querySelectorAll('.lang button').forEach((b) => b.addEventListener('click', () => {
        lang = b.dataset.lang;
        try { localStorage.setItem('lang', lang); } catch { /* stockage bloqué */ }
        render();
    }));

    /* « 404 » : la graisse et la largeur suivent le curseur (sur mobile, un balayage à l'arrivée et à chaque toucher) */
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const chars = [...document.querySelectorAll('.code span')];
    const finePointer = matchMedia('(pointer: fine)').matches;
    const RADIUS = finePointer ? 320 : Math.max(120, innerWidth * 0.34);
    const STEPS = 64, TAU = 90;
    const cur = new Float32Array(chars.length), last = new Int16Array(chars.length).fill(-1);
    let px = -9999, py = -9999, raf = 0, prev = 0, centers = null;
    const measure = () => { centers = chars.map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); };
    const paint = (now) => {
        raf = 0;
        if (!centers) measure();
        const dt = prev ? Math.min(64, now - prev) : 16;
        prev = now;
        const a = 1 - Math.exp(-dt / TAU);
        let moving = false;
        chars.forEach((c, i) => {
            const d = Math.hypot(px - centers[i][0], py - centers[i][1]);
            const k = Math.max(0, 1 - d / RADIUS);
            const target = k * k * (3 - 2 * k);
            cur[i] += (target - cur[i]) * a;
            if (Math.abs(target - cur[i]) > 0.002) moving = true; else cur[i] = target;
            const q = Math.round(cur[i] * STEPS);
            if (q === last[i]) return;
            last[i] = q;
            const e = q / STEPS;
            c.style.fontVariationSettings = q ? `'wdth' ${(125 - e * 60).toFixed(1)}, 'wght' ${Math.round(900 - e * 650)}` : '';
        });
        if (moving) queue(); else prev = 0;
    };
    const queue = () => { if (!raf) raf = requestAnimationFrame(paint); };
    addEventListener('resize', () => { centers = null; });
    addEventListener('scroll', () => { centers = null; }, { passive: true });
    if (finePointer) {
        document.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; queue(); });
        document.documentElement.addEventListener('mouseleave', () => { px = py = -9999; queue(); });
    } else {
        let sweeping = false;
        const sweep = () => {
            if (sweeping) return;
            sweeping = true; centers = null;
            const box = $('.code').getBoundingClientRect();
            const y = box.top + box.height / 2, from = -RADIUS, to = innerWidth + RADIUS, t0 = performance.now(), dur = 1900;
            const tick = (now) => {
                const p = Math.min(1, (now - t0) / dur);
                const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
                px = from + (to - from) * e; py = y;
                queue();
                if (p < 1) requestAnimationFrame(tick); else { px = py = -9999; queue(); sweeping = false; }
            };
            requestAnimationFrame(tick);
        };
        $('.code').addEventListener('click', sweep);
        (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(sweep, 900));
    }
})();
