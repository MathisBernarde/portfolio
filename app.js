/* ==========================================================================
   Portfolio — Mathis Bernardé
   JavaScript sans dépendance.
   Données : projects.js (FR), projects.en.js (EN), i18n.js (interface + frise).
   ========================================================================== */

'use strict';

document.documentElement.classList.add('js');

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/* Mesure d'audience : chaque moment clé est signalé à stats.js (qui l'ignore si la mesure est coupée) */
// Avant que stats.js soit prêt (fiche ouverte par un lien direct au chargement…), les événements attendent dans un tampon.
function track(type, target = null, value = null, meta = null, x = null) {
    const detail = { type, target, value, meta, x };
    if (window.__statsReady) document.dispatchEvent(new CustomEvent('track', { detail }));
    else if ((window.__trackBuf = window.__trackBuf || []).length < 50) window.__trackBuf.push(detail);
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ==========================================================================
   LANGUE
   ========================================================================== */
let LANG = 'fr';
// /en/ : page d'accueil anglaise écrite en HTML (générée par tools/build-seo.mjs)
const PAGE_EN = document.documentElement.dataset.page === 'en';
const t = () => T[LANG];
// Page HTML d'une fiche (pour les moteurs de recherche et l'ouverture dans un nouvel onglet)
const pageOf = (id) => (LANG === 'en' ? `/en/projects/${id}/` : `/projets/${id}/`);
const cats = () => (LANG === 'en' ? CATS_EN : CATS);

/* Projet dans la langue courante */
function L(p) {
    if (LANG !== 'en') return p;
    const e = PROJECTS_EN[p.id] || {};
    return {
        ...p, ...e,
        status: { ...p.status, ...(e.status || {}) },
        cover: { ...p.cover, ...(e.cover || {}) },
        links: (p.links || []).map((l, i) => ({ ...l, label: (e.links && e.links[i]) || l.label })),
    };
}
const project = (id) => PROJECTS.find((p) => p.id === id);

/* Mémorise le français écrit dans le HTML, avant toute transformation */
$$('[data-i18n]').forEach((el) => { el._fr = el.innerHTML; });
$$('[data-i18n-attr]').forEach((el) => {
    el._frAttr = {};
    el.dataset.i18nAttr.split(';').forEach((pair) => {
        const [attr] = pair.split(':');
        el._frAttr[attr] = el.getAttribute(attr);
    });
});

function applyStatic(lang) {
    $$('[data-i18n]').forEach((el) => {
        const html = lang === 'en' ? EN[el.dataset.i18n] : el._fr;
        if (html == null) return;
        el.innerHTML = html;
        if (el.hasAttribute('data-split')) splitLetters(el);
        $$('.reveal', el).forEach((r) => r.classList.add('is-in'));
    });
    $$('[data-i18n-attr]').forEach((el) => {
        el.dataset.i18nAttr.split(';').forEach((pair) => {
            const [attr, key] = pair.split(':');
            const v = lang === 'en' ? EN[key] : el._frAttr[attr];
            if (v != null) el.setAttribute(attr, v);
        });
    });
    document.documentElement.lang = lang;
    document.title = T[lang].title;
    $('meta[name="description"]').setAttribute('content', T[lang].desc);
    setLangButtons(lang);
}
function setLangButtons(lang) {
    $$('.lang__btn').forEach((b) => {
        const on = b.dataset.lang === lang;
        b.classList.toggle('is-on', on);
        if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    $('.lang').dataset.active = lang;
}
/* Rend la main au navigateur jusqu'à l'image suivante : le clic s'affiche (pastille déplacée)
   avant le travail lourd, ce qui garde l'interaction sous 50 ms même sur un téléphone lent. */
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

const langHooks = []; // fonctions à rappeler après un changement de langue
// Liens « Articles » : la version de la langue affichée
langHooks.push(() => $$('a[href$="articles/"]').forEach((a) => a.setAttribute('href', LANG === 'en' ? '/en/articles/' : '/articles/')));

function applyLang(lang) {
    LANG = lang;
    applyStatic(lang);
    langHooks.forEach((fn) => fn());
}

/* La langue du navigateur est suivie par le serveur (server/apache/folio-common.conf) : il envoie sur /en/
   les visiteurs qui ne préfèrent pas le français. Ici, jamais : traduire / sur place donnait deux pages
   anglaises (/ et /en/), et Google refusait la seconde comme doublon. */
function initialLang() {
    if (PAGE_EN) return 'en';
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'fr' || q === 'en') return q;
    try { const s = localStorage.getItem('lang'); if (s === 'fr' || s === 'en') return s; } catch { /* stockage bloqué */ }
    return 'fr';
}

/* ==========================================================================
   Titres découpés en lettres
   ========================================================================== */
function splitLetters(el) {
    const text = el.textContent;
    let i = 0;
    const chars = [...text].map((c) => `<span class="ch" style="--i:${i++}">${esc(c === ' ' ? ' ' : c)}</span>`).join('');
    el.innerHTML = `<span class="sr-only">${esc(text)}</span><span aria-hidden="true">${chars}</span>`;
    if (el.closest('.contact__title')) $$('.ch', el).forEach((c) => { c.style.transitionDelay = 'calc(var(--i) * 30ms)'; });
}
$$('[data-split]').forEach(splitLetters);

// Index continu sur les deux lignes du nom, pour une cascade unique
$$('.hero__name .ch').forEach((c, n) => c.style.setProperty('--i', n));

function intro() {
    document.body.classList.add('is-ready');
    setTimeout(() => $$('.hero__name .ch').forEach((c) => c.style.setProperty('--i', 0)), 1600);
}
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(intro));
setTimeout(intro, 1500);

const contactTitle = $('.contact__title');

/* ==========================================================================
   Nom du hero : typographie variable qui réagit au curseur
   ========================================================================== */
if (!reduceMotion) {
    const chars = $$('.hero__name .ch');
    let px = -9999, py = -9999, raf = 0, centers = null;
    // Sans souris (mobile, tablette), un « curseur » invisible balaie le nom après l'arrivée et à chaque toucher
    const RADIUS = finePointer ? 280 : Math.max(110, innerWidth * 0.32);
    // Positions lues une fois (puis à chaque entrée du curseur) : lire puis écrire lettre par lettre
    // forçait une mise en page complète par lettre et par image.
    const measure = () => {
        const sy = scrollY;
        centers = chars.map((c) => { const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + sy + r.height / 2]; });
    };
    // Lissage en JS, indépendant de la fréquence de l'écran (une transition CSS sur la police
    // recalculait des valeurs à chaque image). Les valeurs sont arrondies à des paliers fins :
    // invisibles à l'œil, mais le navigateur réutilise les glyphes déjà dessinés.
    const STEPS = window.__HSTEPS || 64, TAU = 90; // ms
    const cur = new Float32Array(chars.length), last = new Int16Array(chars.length).fill(-1);
    let prev = 0;
    const paint = (now) => {
        raf = 0;
        if (!centers) measure();
        const dt = prev ? Math.min(64, now - prev) : 16;
        prev = now;
        const a = 1 - Math.exp(-dt / TAU);
        const sy = scrollY;
        let moving = false;
        chars.forEach((c, i) => {
            const d = Math.hypot(px - centers[i][0], py + sy - centers[i][1]);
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
    const hero = $('.hero');
    addEventListener('resize', () => { centers = null; });
    if (finePointer) {
        hero.addEventListener('pointerenter', () => { centers = null; });
        hero.addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; queue(); });
        hero.addEventListener('pointerleave', () => { px = py = -9999; queue(); });
    } else {
        let sweeping = false;
        const sweep = () => {
            if (sweeping) return;
            sweeping = true; centers = null;
            const name = $('.hero__name').getBoundingClientRect();
            const yPage = name.top + scrollY + name.height / 2;
            const from = -RADIUS, to = innerWidth + RADIUS, t0 = performance.now(), dur = 1900;
            const tick = (now) => {
                const p = Math.min(1, (now - t0) / dur);
                const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
                px = from + (to - from) * e; py = yPage - scrollY;
                queue();
                if (p < 1) requestAnimationFrame(tick); else { px = py = -9999; queue(); sweeping = false; }
            };
            requestAnimationFrame(tick);
        };
        $('.hero__name').addEventListener('click', sweep);
        (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(sweep, 1500));
    }
}

/* ==========================================================================
   Apparitions au scroll + compteurs
   ========================================================================== */
const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
    }
}, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
$$('.reveal').forEach((el) => io.observe(el));

new IntersectionObserver((entries, obs) => {
    if (entries[0].isIntersecting) { contactTitle.classList.add('is-ready'); obs.disconnect(); }
}, { threshold: 0.3 }).observe(contactTitle);

const counter = new IntersectionObserver((entries) => {
    for (const e of entries) {
        if (!e.isIntersecting) continue;
        counter.unobserve(e.target);
        const el = e.target, end = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
        if (reduceMotion || end < 2) continue;
        const t0 = performance.now(), dur = 1300;
        const step = (now) => {
            const p = Math.min(1, (now - t0) / dur);
            el.textContent = pre + Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
            if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    }
}, { threshold: 0.6 });
$$('[data-count]').forEach((el) => counter.observe(el));

/* ==========================================================================
   Barre du haut : couleur selon la section sous elle
   ========================================================================== */
(function topbar() {
    const bar = $('.topbar');
    const sections = $$('main > section, footer');
    // Bornes des sections mesurées une fois (et quand la page change de hauteur),
    // le défilement ne fait ensuite que comparer des nombres.
    let bounds = [], raf = 0;
    const measure = () => {
        const sy = scrollY;
        bounds = sections.map((s) => { const r = s.getBoundingClientRect(); return [r.top + sy, r.bottom + sy, s.dataset.theme || 'paper']; });
    };
    const update = () => {
        raf = 0;
        const y = scrollY + 32;
        bar.classList.toggle('is-scrolled', scrollY > 10);
        const hit = bounds.find((b) => b[0] <= y && b[1] > y);
        if (hit && bar.dataset.theme !== hit[2]) bar.dataset.theme = hit[2];
    };
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    new ResizeObserver(() => { measure(); update(); }).observe(document.body);
    measure(); update();
    $('#year').textContent = new Date().getFullYear();
})();

/* ==========================================================================
   Démo : chiffrement réel (même principe que la synchro de la to-do list)
   ========================================================================== */
(async function cryptoDemo() {
    const input = $('#crypto-input'), out = $('#crypto-out'), status = $('#crypto-status');
    const subtle = window.crypto && window.crypto.subtle;
    let ms = null, lastNote = null, placeholder = null;
    const relabel = () => {
        status.textContent = !subtle ? t().cryptoNo : ms == null ? t().cryptoDeriving : t().cryptoReady(ms);
        if (lastNote) $('#c-note').textContent = t().cryptoNote(...lastNote);
        if (input.value === T.fr.cryptoDefault || input.value === T.en.cryptoDefault) {
            input.value = t().cryptoDefault;
            input.dispatchEvent(new Event('input'));
            if (placeholder) placeholder(); // clé pas encore prête : l'empreinte suit la longueur du texte
        }
    };
    langHooks.push(relabel);
    relabel();
    if (!subtle) { out.textContent = '—'; return; }

    const enc = new TextEncoder();
    const b64 = (u8) => btoa(String.fromCharCode(...u8));
    const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, '0')).join('');
    const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

    // Le bloc est affiché tout de suite avec sa taille finale (empreinte de la bonne longueur) :
    // le remplir après la dérivation de la clé le faisait grandir et décalait le haut de page (CLS).
    const id = 'task_' + hex(crypto.getRandomValues(new Uint8Array(3)));
    let rev = 41, seq = 0, current = '', anim = 0;
    out.innerHTML = `<span class="k">{\n  "id": </span>"${id}"<span class="k">,\n  "type": </span>"task"<span class="k">,\n  "rev": </span><span id="c-rev">${rev + 1}</span><span class="k">,\n  "blob": </span>"<span id="c-blob"></span>"<span class="k">\n}</span>\n<span class="s" id="c-note"></span>`;
    const elRev = $('#c-rev'), elBlob = $('#c-blob');
    const sizes = () => { const n = enc.encode(input.value).length; return [n, 28 + n]; };
    const b64len = (bytes) => 4 * Math.ceil(bytes / 3);
    placeholder = () => {
        if (ms != null) return;
        // mêmes caractères que le résultat (base64) : même largeur, donc même nombre de lignes
        current = Array.from({ length: b64len(sizes()[1]) }, () => ALPHA[(Math.random() * 64) | 0]).join('');
        elBlob.textContent = current;
        elBlob.classList.add('is-wait');
        lastNote = sizes();
        $('#c-note').textContent = t().cryptoNote(...lastNote);
    };
    placeholder();

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const t0 = performance.now();
    const base = await subtle.importKey('raw', enc.encode('mot-de-passe-de-demonstration'), 'PBKDF2', false, ['deriveBits']);
    const bits = new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' }, base, 512));
    const key = await subtle.importKey('raw', bits.slice(32), { name: 'AES-GCM' }, false, ['encrypt']);
    ms = Math.round(performance.now() - t0);
    status.classList.add('is-ok');


    function scramble(target) {
        cancelAnimationFrame(anim);
        if (reduceMotion) { elBlob.textContent = target; current = target; return; }
        const from = current, t1 = performance.now(), dur = 420;
        const frame = (now) => {
            const p = Math.min(1, (now - t1) / dur);
            const fixed = Math.floor(target.length * p);
            let s = target.slice(0, fixed);
            const len = Math.round(from.length + (target.length - from.length) * p);
            for (let i = fixed; i < len; i++) s += ALPHA[(Math.random() * 64) | 0];
            elBlob.textContent = s;
            if (p < 1) anim = requestAnimationFrame(frame); else current = target;
        };
        anim = requestAnimationFrame(frame);
    }

    async function encryptNow() {
        const my = ++seq;
        const plain = enc.encode(input.value);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
        if (my !== seq) return;
        const blob = new Uint8Array(iv.length + ct.length);
        blob.set(iv); blob.set(ct, iv.length);
        elRev.textContent = ++rev;
        elBlob.classList.remove('is-wait');
        scramble(b64(blob));
        lastNote = [plain.length, blob.length];
        $('#c-note').textContent = t().cryptoNote(...lastNote);
    }

    input.addEventListener('input', encryptNow);
    const typed = (e) => { if (!e.isTrusted) return; track('crypto', 'start'); input.removeEventListener('input', typed); };
    input.addEventListener('input', typed); // seulement une vraie frappe (la démo se déclenche aussi toute seule)
    relabel();
    encryptNow();

    if (!reduceMotion) {
        let visible = false;
        new IntersectionObserver((e) => { visible = e[0].isIntersecting; }).observe(out);
        setInterval(() => { if (visible && document.activeElement !== input && !document.hidden) encryptNow(); }, 3200);
    }
})();

/* ==========================================================================
   Hub projets
   ========================================================================== */
const grid = $('#grid');
let currentFilter = 'all';

function statusHTML(s) {
    const dot = { live: 'dot--live', wip: 'dot--wip', private: 'dot--private', done: '' }[s.kind];
    return `<span class="status">${dot ? `<span class="dot ${dot}" aria-hidden="true"></span>` : ''}${esc(s.label)}</span>`;
}
function coverHTML(p) {
    const long = !p.wide && Math.max(...p.cover.sig.split(' ').map((w) => w.length)) > 7 ? ' is-long' : '';
    const font = p.cover.mono ? ' style="font-family:var(--f-mono);font-weight:600;letter-spacing:-.02em"' : '';
    return `<div class="cover" style="--c-bg:${p.cover.bg};--c-fg:${p.cover.fg}">
        <span class="cover__cat">${cats()[p.cat]}</span><span class="cover__year">${esc(p.year)}</span>
        <span class="cover__sig${long}"${font}>${esc(p.cover.sig)}</span></div>`;
}

// Mobile : 18 cartes l'une sous l'autre faisaient une section de 3 800 px. Les cartes défilent de côté,
// une à la fois (style.css), avec la position sous la rangée. Sur ordinateur rien ne change.
const mobileGrid = window.matchMedia('(max-width: 720px)');
const gridPos = $('#grid-pos');
let gridSwiped = false, posTick = false;
function gridPosition() {
    posTick = false;
    const shown = $$('.card:not(.is-hidden)', grid);
    if (!mobileGrid.matches || shown.length < 2) { gridPos.hidden = true; return; }
    const step = shown[1].offsetLeft - shown[0].offsetLeft;
    const end = grid.scrollLeft >= grid.scrollWidth - grid.clientWidth - 2;
    const i = end ? shown.length - 1 : Math.min(shown.length - 1, Math.round(grid.scrollLeft / step));
    gridPos.hidden = false;
    $('i', gridPos).style.transform = `scaleX(${(i + 1) / shown.length})`;
    $('.grid-pos__n', gridPos).textContent = `${i + 1} / ${shown.length}`;
    // Même mesure qu'avant (« a voulu voir plus de projets ») : une fois arrivé à la 4e carte
    if (!gridSwiped && i >= 3) { gridSwiped = true; track('grid_more'); }
}
grid.addEventListener('scroll', () => { if (!posTick) { posTick = true; requestAnimationFrame(gridPosition); } }, { passive: true });
function applyFilter() {
    const skill = currentFilter.startsWith('skill:') ? SKILLS[+currentFilter.slice(6)] : null;
    $$('.card', grid).forEach((c) => c.classList.toggle('is-hidden',
        skill ? !skill[1].includes(c.dataset.id) : currentFilter !== 'all' && c.dataset.cat !== currentFilter));
    grid.scrollLeft = 0;
    gridPosition();
    renderSkillChip();
}
mobileGrid.addEventListener('change', gridPosition);

/* Pastille « Compétence : PHP ✕ » quand la grille est filtrée depuis la matrice */
function renderSkillChip() {
    let chip = $('#skill-chip');
    if (!currentFilter.startsWith('skill:')) { if (chip) chip.remove(); return; }
    const si = +currentFilter.slice(6);
    const label = LANG === 'en' ? SKILLS_EN[si] : SKILLS[si][0];
    if (!chip) {
        chip = document.createElement('button');
        chip.id = 'skill-chip';
        chip.className = 'chip chip--skill is-on';
        chip.addEventListener('click', () => {
            currentFilter = 'all';
            $$('.chip[data-filter]').forEach((b) => { const on = b.dataset.filter === 'all'; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
            applyFilter();
        });
        $('.filters').appendChild(chip);
    }
    chip.setAttribute('aria-label', t().skillClear);
    chip.innerHTML = `${t().skillFilter} : <strong>${esc(label)}</strong> <span aria-hidden="true">✕</span>`;
}

function renderGrid() {
    grid.innerHTML = PROJECTS.map((raw) => {
        const p = L(raw);
        return `
        <li class="card${p.wide ? ' is-wide' : ''}" data-cat="${p.cat}" data-id="${p.id}">
            <a class="card__btn" href="${pageOf(p.id)}" data-open="${p.id}" aria-haspopup="dialog">
                ${coverHTML(p)}
                <div class="card__body">
                    <div class="card__top"><h3 class="card__name">${esc(p.name)}</h3>${statusHTML(p.status)}</div>
                    <p class="card__pitch">${esc(p.pitch)}</p>
                    <ul class="tags">${p.stack.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
                    <span class="card__more">${t().seeSheet}</span>
                </div>
            </a>
        </li>`;
    }).join('');
    grid.style.gridAutoFlow = 'dense';
    applyFilter();
}

function renderMore() {
    $('#more').innerHTML = MORE.map((m, i) => {
        const name = LANG === 'en' ? MORE_NAMES_EN[i] : m.name;
        const what = LANG === 'en' ? MORE_EN[i] : m.what;
        const open = m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">` : '<span>';
        return `<li>${open}<strong>${esc(name)}</strong><span class="more__what">${esc(what)}</span><span class="mono more__stack">${esc(m.stack)}${m.url ? ' ↗' : t().privateRepo}</span>${m.url ? '</a>' : '</span>'}</li>`;
    }).join('');
}

$$('[data-n]').forEach((el) => {
    const k = el.dataset.n;
    el.textContent = k === 'all' ? PROJECTS.length : PROJECTS.filter((p) => p.cat === k).length;
});

$$('.chip[data-filter]').forEach((btn) => btn.addEventListener('click', () => {
    currentFilter = btn.dataset.filter;
    track('filter', btn.dataset.filter);
    $$('.chip[data-filter]').forEach((b) => { const on = b === btn; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    applyFilter();
}));

/* ==========================================================================
   Fiche projet
   ========================================================================== */
const sheet = $('#sheet'), sheetBody = $('#sheet-body'), sheetMini = $('#sheet-mini'), sheetProgress = $('#sheet-progress');
let sheetId = null;

/* Vidéo : video: { src, poster } (fichier dans assets/videos/) ou video: { embed } (YouTube, Vimeo…) — voir docs/VIDEOS.md */
function videoHTML(p) {
    const v = p.video, tt = t();
    let screen;
    if (v && v.embed) {
        screen = `<iframe src="${esc(v.embed)}" title="${esc(tt.videoLabel(p.name))}" loading="lazy"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    } else if (v && v.src) {
        const type = v.src.endsWith('.webm') ? 'video/webm' : 'video/mp4';
        screen = `<video controls muted playsinline preload="metadata"${v.poster ? ` poster="${esc(v.poster)}"` : ''} aria-label="${esc(tt.videoLabel(p.name))}">
            <source src="${esc(v.src)}" type="${type}"></video>`;
    } else {
        screen = `<div class="vid__ph" style="--c-bg:${p.cover.bg};--c-fg:${p.cover.fg}">
            <span class="vid__sig"${p.cover.mono ? ' data-mono' : ''} aria-hidden="true">${esc(p.cover.sig)}</span>
            <span class="vid__play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.2v13.6L19 12z"/></svg></span>
            <span class="vid__soon mono">${tt.videoSoon}</span>
        </div>`;
    }
    return `<figure class="vid${v ? '' : ' is-empty'}">
        <div class="vid__chrome" aria-hidden="true"><i></i><i></i><i></i><span class="mono">${esc(p.name)} — ${tt.videoTitle}</span></div>
        <div class="vid__screen">${screen}</div>
        ${v ? '' : `<figcaption class="vid__cap">${tt.videoWait} <a href="#contact" data-prefill="demo" data-project="${p.id}">${tt.videoAsk}</a></figcaption>`}
    </figure>`;
}

function renderSheet(id, { animate = true } = {}) {
    const i = PROJECTS.findIndex((x) => x.id === id);
    if (i < 0) return false;
    const p = L(PROJECTS[i]), tt = t();
    const prev = L(PROJECTS[(i - 1 + PROJECTS.length) % PROJECTS.length]);
    const next = L(PROJECTS[(i + 1) % PROJECTS.length]);
    let n = 0;
    const d = () => `style="--d:${n++}"`;
    const list = (arr) => arr.map((x) => `<li>${esc(x)}</li>`).join('');
    const links = (p.links || []).map((l) =>
        `<a class="btn btn--line" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('');

    sheetBody.innerHTML = `
        <header class="sx sheet__head" ${d()}>
            <p class="sheet__kicker mono"><span>${cats()[p.cat]}</span><span>${esc(p.year)}</span>${statusHTML(p.status)}</p>
            <h3 id="sheet-title">${esc(p.name)}</h3>
            <p class="sheet__tagline">${esc(p.tagline || p.pitch)}</p>
        </header>
        <div class="sx" ${d()}>${videoHTML(p)}</div>
        ${p.metrics ? `<dl class="sx sheet__metrics" ${d()}>${p.metrics.map((m) =>
            `<div><dt class="mono">${esc(m.l)}</dt><dd>${esc(m.n)}</dd></div>`).join('')}</dl>` : ''}
        ${p.role ? `<p class="sx sheet__role" ${d()}><span class="mono">${tt.role}</span><span>${esc(p.role)}</span></p>` : ''}
        ${p.quote ? `<figure class="sx sheet__quote" ${d()}><blockquote><p>${esc(p.quote.text)}</p></blockquote><figcaption class="mono">${esc(p.quote.who)}</figcaption></figure>` : ''}
        <div class="sx sheet__duo" ${d()}>
            <section><h4 class="mono">${tt.need}</h4><p>${esc(p.need)}</p></section>
            <section><h4 class="mono">${tt.delivered}</h4><p>${esc(p.delivered)}</p></section>
        </div>
        <section class="sx sheet__value" ${d()}><h4 class="mono">${tt.value}</h4><ul>${list(p.value)}</ul></section>
        <section class="sx" ${d()}>
            <h4 class="mono">${tt.tech}</h4>
            <div class="sheet__tech">${p.tech.map((g) => `<article><h5>${esc(g.t)}</h5><ul>${list(g.items)}</ul></article>`).join('')}</div>
        </section>
        <section class="sx" ${d()}><h4 class="mono">${tt.stack}</h4><ul class="tags tags--lg">${list(p.stack)}</ul></section>
        <footer class="sx sheet__cta" ${d()}>
            <div class="sheet__actions">
                <a class="btn btn--blue" href="#contact" data-prefill="talk" data-project="${p.id}">${tt.talk}</a>
                ${links}
                ${links ? '' : `<span class="mono sheet__priv">${tt.privateCode}</span>`}
            </div>
            <nav class="sheet__nav" aria-label="${tt.others}">
                <button data-open="${prev.id}"><span class="mono">${tt.prev}</span>${esc(prev.name)}</button>
                <button data-open="${next.id}"><span class="mono">${tt.next}</span>${esc(next.name)}</button>
            </nav>
        </footer>`;
    sheetMini.textContent = p.name;
    if (animate) {
        sheetBody.classList.remove('is-anim');
        void sheetBody.offsetWidth;
        sheetBody.classList.add('is-anim');
        // Chaque titre se « déchiffre » quand son bloc apparaît, les chiffres clés comptent
        $$('.sx', sheetBody).forEach((block) => {
            const delay = parseInt(block.style.getPropertyValue('--d') || 0, 10) * 70 + 160;
            $$('h4.mono', block).forEach((h) => setTimeout(() => decrypt(h), delay));
            $$('.sheet__metrics dd', block).forEach((dd) => countUp(dd, delay));
        });
    }
    return true;
}

let sheetOpenedAt = 0, sheetRead = 0;
function sheetDone() {
    if (!sheetId) return;
    flushWatch(); // la mémoire des secondes vues reste : rouvrir la fiche ne recompte pas
    track('sheet_close', sheetId, Math.round(performance.now() - sheetOpenedAt), null, Math.round(sheetRead * 100));
}
function openSheet(id, src = 'other') {
    if (sheet.open && sheetId && sheetId !== id) sheetDone(); // fiche suivante / précédente
    if (!renderSheet(id)) return;
    if (sheetId !== id) { track('sheet_open', id, null, src); sheetOpenedAt = performance.now(); sheetRead = 0; }
    sheetId = id;
    $$('.vid__ph', sheetBody).forEach((ph) => ph.addEventListener('click', () => track('video', id, null, 'placeholder')));
    $$('video', sheetBody).forEach((v) => {
        // Seul un lancement par le visiteur compte (pas le démarrage automatique ni la reprise après défilement)
        v.addEventListener('play', () => { if (v.dataset.auto) delete v.dataset.auto; else track('video', id, null, 'play'); });
        watchVideo(v, id);
        autoPlay(v);
    });
    if (!sheet.open) {
        const root = document.documentElement;
        root.style.setProperty('--sbw', (window.innerWidth - root.clientWidth) + 'px');
        root.classList.add('is-locked'); // la page derrière ne défile plus
        sheet.showModal();
    }
    sheet.scrollTop = 0;
    requestAnimationFrame(() => { sheetRead = Math.max(sheetRead, sheet.clientHeight / Math.max(sheet.scrollHeight, 1)); });
    sheet.classList.remove('is-scrolled', 'has-scrolled');
    sheetProgress.style.setProperty('--p', 0);
    history.replaceState(null, '', '#projet-' + id);
}
function closeSheet() { sheet.close(); }

/* Vidéo de la fiche : démarre seule, sans son, dès l'ouverture. Jamais si le visiteur demande moins d'animations
   ou d'économiser ses données (ou en 2G) : il garde l'affiche et le bouton lecture. Elle se met en pause quand on
   la fait défiler hors de vue et reprend en revenant, sauf si le visiteur l'a mise en pause lui-même. */
let videoIO = null;

/* Temps de visionnage : seules les secondes réellement lues (vidéo qui joue, visible, onglet au premier plan,
   sans saut en avant), et chacune une seule fois : revoir le début après avoir refermé puis rouvert la fiche
   n'ajoute rien. Envoyé en morceaux (fermeture de la fiche, onglet caché, départ) : value = secondes nouvelles
   depuis l'envoi précédent, x = point le plus loin atteint (%). Le tableau de bord additionne par visite : une
   vidéo est « regardée » à partir de 15 s distinctes ou de 90 % atteints. Mémoire de la page seulement. */
const watch = new Map();
function watchVideo(v, id) {
    const w = watch.get(id) || { seen: new Set(), fresh: 0, pct: 0 };
    watch.set(id, w);
    let last = null;
    v.addEventListener('timeupdate', () => {
        const t = v.currentTime;
        if (last !== null && !v.paused && document.visibilityState === 'visible' && t > last && t - last < 1.5) {
            for (let s = Math.floor(last); s < Math.floor(t); s++) if (!w.seen.has(s)) { w.seen.add(s); w.fresh++; }
        }
        last = t;
        if (v.duration) w.pct = Math.max(w.pct, Math.min(100, Math.round(t / v.duration * 100)));
    });
    v.addEventListener('seeking', () => { last = null; });
    v.addEventListener('ended', () => { w.pct = 100; });
}
function flushWatch() {
    for (const [id, w] of watch) {
        if (w.fresh >= 1) { track('video', id, w.fresh, 'watch', w.pct); w.fresh = 0; }
    }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushWatch(); });
addEventListener('pagehide', flushWatch);
function autoPlay(v) {
    const c = navigator.connection;
    if (reduceMotion || (c && (c.saveData || /2g/.test(c.effectiveType || '')))) return;
    const start = () => { v.dataset.auto = '1'; v.play().catch(() => delete v.dataset.auto); };
    v.preload = 'auto';
    start();
    if (videoIO) videoIO.disconnect();
    videoIO = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting && !v.paused) { v.dataset.away = '1'; v.pause(); }
        else if (e.isIntersecting && v.dataset.away) { delete v.dataset.away; if (!v.ended) start(); }
    }, { root: sheet, threshold: 0.25 });
    videoIO.observe(v);
}

sheet.addEventListener('close', () => {
    sheetDone();
    sheet.classList.remove('no-slide');
    document.documentElement.classList.remove('is-locked');
    $$('video', sheetBody).forEach((v) => v.pause());
    if (videoIO) { videoIO.disconnect(); videoIO = null; }
    sheetId = null;
    history.replaceState(null, '', location.pathname + location.search);
    // Vider la fiche (des centaines de nœuds) après l'affichage : la fermeture reste instantanée
    nextPaint().then(() => { if (!sheet.open) sheetBody.innerHTML = ''; });
});
sheet.addEventListener('scroll', () => {
    const max = sheet.scrollHeight - sheet.clientHeight;
    sheetProgress.style.setProperty('--p', max > 0 ? (sheet.scrollTop / max).toFixed(3) : 0);
    sheetRead = Math.max(sheetRead, max > 0 ? (sheet.scrollTop + sheet.clientHeight) / sheet.scrollHeight : 1);
    sheet.classList.toggle('is-scrolled', sheet.scrollTop > 160);
    if (sheet.scrollTop > 140) sheet.classList.add('has-scrolled'); // l'indication de défilement a servi
}, { passive: true });
$('#sheet-close').addEventListener('click', closeSheet);
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

/* ==========================================================================
   Matrice compétences × projets
   ========================================================================== */
const matrixTable = $('#matrix');
function renderMatrix() {
    const tt = t(), cols = PROJECTS.map(L);
    let d = 0;
    $$('thead, tbody', matrixTable).forEach((n) => n.remove());
    const head = `<thead><tr><th scope="col"><span class="sr-only">${tt.skill}</span></th>${cols.map((p) =>
        `<th scope="col" data-col="${p.id}"><button data-open="${p.id}" title="${esc(tt.openSheet(p.name))}"><span>${esc(p.short)}</span></button></th>`).join('')
        }<th scope="col"><span class="sr-only">${tt.count}</span></th></tr></thead>`;
    const body = `<tbody>${SKILLS.map(([skillFr, ids], si) => {
        const skill = LANG === 'en' ? SKILLS_EN[si] : skillFr;
        return `<tr data-skill="${si}"><th scope="row"><button class="skill-btn" data-skill="${si}" title="${esc(tt.skillGo)}">${esc(skill)}<span aria-hidden="true">→</span></button></th>${cols.map((p) =>
            `<td data-col="${p.id}">${ids.includes(p.id) ? `<span class="cell" style="--d:${d++}" title="${esc(skill)} — ${esc(p.name)}"></span><span class="sr-only">${tt.yes}</span>` : ''}</td>`).join('')
            }<td class="count">${ids.length}</td></tr>`;
    }).join('')}</tbody>`;
    matrixTable.insertAdjacentHTML('beforeend', head + body);
    // Sur mobile, la grille de points devient une liste repliée : chaque compétence et son nombre de projets,
    // ouverte d'un toucher (les projets qui la prouvent, et le filtre de la grille)
    $('#skills-m').innerHTML = SKILLS.map(([skillFr, ids], si) => {
        const skill = LANG === 'en' ? SKILLS_EN[si] : skillFr;
        const ps = cols.filter((p) => ids.includes(p.id));
        return `<li><details><summary><span>${esc(skill)}</span><span class="skills-m__n mono">${tt.skillN(ps.length)}</span></summary>
            <div class="skills-m__p">${ps.map((p) => `<button data-open="${p.id}">${esc(p.short)}</button>`).join('')}</div>
            <button class="skill-btn skills-m__go mono" data-skill="${si}">${esc(tt.skillGo)}<span aria-hidden="true">→</span></button></details></li>`;
    }).join('');
    // Les 10 premières (les plus prouvées), les 16 autres sur demande
    const more = $('#skills-more'), lis = $$('#skills-m > li');
    lis.forEach((li, i) => li.classList.toggle('is-folded', !skillsOpen && i >= SKILLS_SHOWN));
    more.hidden = skillsOpen || lis.length <= SKILLS_SHOWN;
    more.textContent = tt.skillsMore(lis.length - SKILLS_SHOWN);
}
const SKILLS_SHOWN = 10;
let skillsOpen = false;
$('#skills-more').addEventListener('click', (e) => {
    skillsOpen = true;
    $$('#skills-m > li').forEach((li) => li.classList.remove('is-folded'));
    e.currentTarget.hidden = true;
});
new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { matrixTable.classList.add('is-in'); o.disconnect(); } }, { threshold: 0.2 }).observe(matrixTable);
matrixTable.addEventListener('pointerover', (e) => {
    const cell = e.target.closest('[data-col]');
    $$('.col-hl', matrixTable).forEach((c) => c.classList.remove('col-hl'));
    if (cell) $$(`[data-col="${cell.dataset.col}"]`, matrixTable).forEach((c) => c.classList.add('col-hl'));
});
matrixTable.addEventListener('pointerleave', () => $$('.col-hl', matrixTable).forEach((c) => c.classList.remove('col-hl')));

/* ==========================================================================
   Parcours : frise chronologique
   ========================================================================== */
const path = { scroller: $('#path-scroller'), track: $('#path-track'), detail: $('#path-detail'), selected: 'mki', w: 0, drawnW: 0 };
/* Les années récentes, plus denses en projets, ont plus de place */
const YEAR_W = { 2021: 0.6, 2022: 0.6, 2023: 0.7, 2024: 1, 2025: 1.8, 2026: 2.7, 2027: 1 };
const YEARS = Object.keys(YEAR_W).map(Number);
const YEAR_SUM = YEARS.reduce((a, y) => a + YEAR_W[y], 0);

/* Largeur de la frise : lue par un ResizeObserver (après la mise en page du navigateur).
   La lire ici (clientWidth) forçait une mise en page complète de la page à chaque rendu :
   ~75 ms au chargement et à chaque changement de langue sur un téléphone moyen. */
function renderTimeline() {
    const W = Math.max(path.w, 1500);
    path.drawnW = W;
    const pad = 24, unit = (W - pad * 2) / YEAR_SUM;
    const x = (y) => {
        let acc = pad;
        for (const yr of YEARS) {
            if (y < yr + 1) return acc + Math.max(0, y - yr) * YEAR_W[yr] * unit;
            acc += YEAR_W[yr] * unit;
        }
        return acc;
    };
    const tt = t();
    const ROW = 44;
    const LANES = { edu: { top: 56, rows: 2 }, work: { top: 56 + 2 * ROW + 26, rows: 2 } };
    LANES.proj = { top: LANES.work.top + 2 * ROW + 26, rows: 5 };

    // Rangées : on place chaque élément sur la première rangée libre de sa voie
    const rowsEnd = { edu: [], work: [], proj: [] };
    const placed = TIMELINE.map((it) => {
        const x0 = x(it.from);
        // une période trop courte pour son libellé est affichée comme un point
        const bar = it.to && x(it.to) - x0 >= 130;
        const x1 = bar ? x(it.to) : x0;
        const need = it.lane === 'proj' ? 135 : (bar ? x1 - x0 + 12 : 250);
        const ends = rowsEnd[it.lane];
        let r = 0;
        while (r < LANES[it.lane].rows - 1 && ends[r] != null && ends[r] > x0) r++;
        ends[r] = x0 + need;
        return { it, x0, x1, bar, top: LANES[it.lane].top + r * ROW };
    });

    let years = '';
    for (const y of YEARS) years += `<span class="path__year" style="left:${x(y)}px">${y}</span>`;
    const lanes = ['edu', 'work', 'proj'].map((k) =>
        `<span class="path__lane is-${k}" style="top:${LANES[k].top - 8}px;height:${LANES[k].rows * ROW}px"></span>`).join('');

    const items = placed.map(({ it, x0, x1, bar, top }) => {
        const tx = it[LANG] || it.fr;
        const sel = it.id === path.selected ? ' is-sel' : '';
        if (it.lane === 'proj') {
            return `<button class="tl tl--dot is-proj${sel}" data-tl="${it.id}" style="left:${x0}px;top:${top}px"><i></i><span>${esc(tx.title)}</span></button>`;
        }
        if (bar) {
            return `<button class="tl tl--bar is-${it.lane}${sel}" data-tl="${it.id}" style="left:${x0}px;width:${Math.max(x1 - x0, 26)}px;top:${top}px"><span>${esc(tx.title)}</span></button>`;
        }
        return `<button class="tl tl--pt is-${it.lane}${sel}" data-tl="${it.id}" style="left:${x0}px;top:${top}px"><i></i><span>${esc(tx.title)}</span></button>`;
    }).join('');

    const H = LANES.proj.top + LANES.proj.rows * ROW + 10;
    path.track.style.width = W + 'px';
    path.track.style.height = H + 'px';
    path.track.innerHTML = `<div class="path__axis">${years}</div>${lanes}
        <span class="path__today" style="left:${x(TODAY)}px"><em class="mono">${tt.today}</em></span>${items}`;
    renderTimelineDetail();
    path.todayX = x(TODAY);
}

function renderTimelineDetail() {
    const it = TIMELINE.find((i) => i.id === path.selected) || TIMELINE[0];
    const tx = it[LANG] || it.fr, tt = t();
    const lane = { edu: EN.lane_edu, work: EN.lane_work, proj: EN.lane_proj };
    const laneFr = { edu: 'Formation', work: 'Expérience', proj: 'Projet' };
    let body = '';
    if (it.lane === 'proj') {
        const p = L(project(it.project));
        body = `<p>${esc(p.pitch)}</p>`;
    } else {
        body = `${tx.place ? `<p class="path__place mono">${esc(tx.place)}</p>` : ''}<p>${esc(tx.text)}</p>`;
    }
    path.detail.className = `path__detail is-${it.lane}`;
    path.detail.innerHTML = `
        <p class="path__when mono"><span>${LANG === 'en' ? lane[it.lane] : laneFr[it.lane]}</span>${esc(tx.when)}</p>
        <h3>${esc(tx.title)}</h3>
        ${body}
        ${it.project ? `<button class="btn btn--line" data-open="${it.project}">${tt.seeProject}</button>` : ''}`;
}

path.track.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tl]');
    if (!b) return;
    path.selected = b.dataset.tl;
    track('timeline', b.dataset.tl);
    $$('.tl', path.track).forEach((n) => n.classList.toggle('is-sel', n === b));
    renderTimelineDetail();
});

// Glisser pour faire défiler la frise à la souris
(function dragScroll() {
    const s = path.scroller;
    let down = false, sx = 0, sl = 0, moved = false;
    s.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse') return;
        down = true; moved = false; sx = e.clientX; sl = s.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dx = e.clientX - sx;
        if (Math.abs(dx) > 4) { moved = true; s.classList.add('is-drag'); }
        s.scrollLeft = sl - dx;
    });
    window.addEventListener('pointerup', () => { down = false; s.classList.remove('is-drag'); });
    s.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
})();

new ResizeObserver((entries) => {
    const w = Math.round(entries[0].contentRect.width);
    if (!w) return;
    path.w = w;
    if (Math.max(w, 1500) !== path.drawnW) renderTimeline();
    // On ouvre la frise sur « aujourd'hui » (une seule fois, la mise en page est déjà faite ici)
    if (!path.scrolled) { path.scroller.scrollLeft = path.todayX - w * 0.7; path.scrolled = true; }
}).observe(path.scroller);

/* ==========================================================================
   Formulaire : pré-remplissage depuis n'importe quel bouton
   data-prefill="hello | cv | demo | talk" (+ data-project="id")
   ========================================================================== */
const form = $('#form');
const msgField = form.querySelector('textarea[name="message"]');

const currentType = () => form.querySelector('input[name="type"]:checked').value;

/* kind : un type du formulaire (opportunity, project, cv, other), « demo » ou « talk » (+ id de projet) */
function prefillText(kind, pid) {
    const pf = t().prefill;
    const name = pid ? L(project(pid)).name : '';
    if (kind === 'demo') return pf.demo(name);
    if (kind === 'talk') return pf.talk(name);
    if (kind === 'console') return pf.console;
    return pf.types[kind] || pf.types.opportunity;
}

function prefill(kind, pid) {
    if (kind === 'hello') kind = currentType();
    const type = { cv: 'cv', demo: 'project', opportunity: 'opportunity', project: 'project', other: 'other', console: 'opportunity' }[kind];
    if (type) form.querySelector(`input[name="type"][value="${type}"]`).checked = true;
    const text = prefillText(kind, pid);
    // On ne remplace jamais un message que la personne a déjà commencé à écrire
    if (!msgField.value.trim() || msgField.value === msgField.dataset.auto) {
        msgField.value = text;
        msgField.dataset.auto = text;
        msgField.dataset.kind = kind;
        msgField.dataset.pid = pid || '';
    }
}

/* Amène vraiment la personne sur le formulaire (pas seulement en haut de la section) */
function goToForm() {
    if (sheet.open) closeSheet();
    const top = form.getBoundingClientRect().top + window.scrollY - (innerWidth < 900 ? 80 : 120);
    window.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' });
    const nameField = form.querySelector('input[name="name"]');
    let done = false;
    const land = () => {
        if (done) return;
        done = true;
        const target = nameField.value.trim() ? msgField : nameField;
        target.focus({ preventScroll: true });
        if (target === msgField) msgField.setSelectionRange(msgField.value.length, msgField.value.length);
        form.classList.remove('is-flash');
        void form.offsetWidth;
        form.classList.add('is-flash');
    };
    if (reduceMotion) land();
    else {
        window.addEventListener('scrollend', land, { once: true });
        setTimeout(land, 1100); // navigateurs sans « scrollend »
    }
}

// Chaque type du formulaire a son propre modèle de message
form.addEventListener('change', (e) => {
    if (e.target.name === 'type') { track('form', 'type:' + e.target.value); prefill(e.target.value); }
});

// Message automatique traduit si la langue change avant que la personne n'écrive
langHooks.push(() => {
    if (msgField.value && msgField.value === msgField.dataset.auto) {
        const text = prefillText(msgField.dataset.kind, msgField.dataset.pid);
        msgField.value = text;
        msgField.dataset.auto = text;
    }
});

/* ==========================================================================
   Clics globaux : ouverture de fiche, pré-remplissage
   ========================================================================== */
document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open]');
    if (open) {
        // Carte = lien vers la page de la fiche : Ctrl/Cmd/Maj + clic l'ouvre dans un onglet, un clic simple ouvre le panneau
        if (open.tagName === 'A') {
            if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button) return;
            e.preventDefault();
        }
        const cover = open.classList.contains('card__btn') ? $('.cover', open) : null;
        const src = open.closest('#grid') ? 'card' : open.closest('#competences') ? 'skills' : open.closest('#parcours') ? 'timeline'
            : open.closest('.sheet__nav') ? 'sheet-nav' : open.closest('#phare, #hpb') ? 'feature' : 'other';
        if (cover) morphOpen(open.dataset.open, cover); else openSheet(open.dataset.open, src);
        return;
    }

    // Matrice : une compétence filtre la grille des projets
    const sk = e.target.closest('.skill-btn');
    if (sk) {
        currentFilter = 'skill:' + sk.dataset.skill;
        track('filter', 'skill:' + sk.dataset.skill);
        $$('.chip[data-filter]').forEach((b) => { b.classList.remove('is-on'); b.setAttribute('aria-pressed', false); });
        applyFilter();
        $('#projets').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        return;
    }

    const pre = e.target.closest('[data-prefill]');
    if (pre) {
        e.preventDefault();
        track('prefill', pre.dataset.prefill, null, pre.dataset.project || null);
        prefill(pre.dataset.prefill, pre.dataset.project);
        goToForm();
    }
});

const deep = location.hash.match(/^#projet-(\w+)$/);

/* ==========================================================================
   Email protégé : jamais écrit en clair dans le code ni dans la page.
   Il n'est reconstitué qu'après un vrai clic (event.isTrusted).
   ========================================================================== */
(function mail() {
    const X = '3772b01648e8133876b61040e9593f53a31340f2517470ab13';
    const K = [0x5a, 0x13, 0xc4, 0x7e, 0x21, 0x9b, 0x3d];
    const decode = () => X.match(/../g).map((h, i) => String.fromCharCode(parseInt(h, 16) ^ K[i % K.length])).join('');

    const reveal = $('#mail-reveal'), addrEl = $('#mail-addr'), hint = $('#mail-hint');
    const actions = $('#mail-actions'), copy = $('#mail-copy'), write = $('#mail-write');
    let addr = null;

    const show = () => {
        addrEl.textContent = addr;
        hint.textContent = t().mailHint;
    };
    reveal.addEventListener('click', (e) => {
        if (!e.isTrusted || addr) return; // un script qui « clique » ne déclenche rien
        addr = decode();
        hint.removeAttribute('data-i18n');
        show();
        write.href = 'mailto:' + addr;
        reveal.hidden = true;
        actions.hidden = false;
        track('mail', 'reveal');
        $('#mail').classList.add('is-open');
    });
    copy.addEventListener('click', async (e) => {
        if (!e.isTrusted || !addr) return;
        try {
            await navigator.clipboard.writeText(addr);
            track('mail', 'copy');
            hint.textContent = t().mailCopied;
            setTimeout(show, 2200);
        } catch { location.href = 'mailto:' + addr; }
    });
    write.addEventListener('click', () => track('mail', 'open'));
    langHooks.push(() => { if (addr) show(); });
})();

/* ==========================================================================
   Envoi du formulaire (Web3Forms)
   Protections : pots de miel, temps minimum, limite d'envois, validation.
   ========================================================================== */
(function sendForm() {
    const status = $('#form-status'), send = $('#send');
    /* Code du lien de candidature retenu par le compteur de visites (stats.js), s'il a moins de 90 jours */
    const campaignCode = () => {
        try {
            const m = JSON.parse(localStorage.getItem('folio-v') || 'null');
            if (!m || !/^[a-z0-9]{2,16}$/.test(m.c || '') || !/^\d{4}-\d{2}-\d{2}$/.test(m.cd || '')) return null;
            return Date.now() - Date.parse(m.cd + 'T12:00') <= 90.5 * 86400000 ? m.c : null;
        } catch { return null; }
    };
    const loadedAt = Date.now();
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    const setStatus = (kind, text) => { status.className = 'form__status mono' + (kind ? ' is-' + kind : ''); status.textContent = text; };

    const checks = {
        name: (v) => v.trim().length >= 2,
        email: (v) => EMAIL_RE.test(v.trim()),
        message: (v) => v.trim().length >= 10,
    };
    form.addEventListener('input', (e) => {
        const f = e.target.closest('.field');
        if (f && f.classList.contains('is-bad') && checks[e.target.name](e.target.value)) f.classList.remove('is-bad');
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const tt = t(), fd = new FormData(form);

        // Robot : un champ invisible a été rempli → on fait semblant que tout va bien
        if (fd.get('website') || fd.get('botcheck')) { track('form', 'honeypot'); form.reset(); setStatus('ok', tt.sent); return; }

        let first = null;
        for (const [name, ok] of Object.entries(checks)) {
            const el = form.elements[name];
            const bad = !ok(el.value);
            el.closest('.field').classList.toggle('is-bad', bad);
            if (bad && !first) first = el;
        }
        // Le modèle pré-rempli doit être complété, pas envoyé tel quel
        if (!first && msgField.value === msgField.dataset.auto && msgField.dataset.kind !== 'demo' && msgField.dataset.kind !== 'talk') {
            msgField.closest('.field').classList.add('is-bad');
            first = msgField;
        }
        if (first) {
            track('form', 'error', null, $$('.field.is-bad', form).map((f) => (f.querySelector('[name]') || {}).name).join(',')
                + (msgField.value === msgField.dataset.auto ? ',template' : ''));
            first.focus(); setStatus('err', tt.missing); return;
        }

        if (Date.now() - loadedAt < 3000) { track('form', 'too_fast'); setStatus('err', tt.tooFast); return; }
        let log = [];
        try { log = JSON.parse(localStorage.getItem('pf-sent') || '[]').filter((ts) => Date.now() - ts < 600000); } catch { /* stockage bloqué */ }
        if (log.length >= 3) { track('form', 'too_many'); setStatus('err', tt.tooMany); return; }

        const type = fd.get('type');
        const name = fd.get('name').trim();
        const payload = {
            access_key: fd.get('access_key'),
            subject: T.fr.subject(T.fr.types[type], name),
            from_name: 'Portfolio — Mathis Bernardé',
            name,
            email: fd.get('email').trim(),
            replyto: fd.get('email').trim(),
            type: T.fr.types[type],
            message: fd.get('message').trim(),
            langue: LANG.toUpperCase(),
            page: location.origin + location.pathname,
        };
        // Arrivé par un lien de candidature (gardé 90 jours par le compteur de visites, absent si la mesure est refusée)
        const camp = campaignCode();
        if (camp) payload.lien_candidature = `${location.host}/${camp} (statistiques : ${location.origin}/stats/#/lien/${camp})`;

        send.disabled = true;
        send.classList.add('is-busy');
        setStatus('', tt.sending);
        try {
            // FormData : requête « simple », sans pré-vérification CORS
            const body = new FormData();
            Object.entries(payload).forEach(([k, v]) => body.append(k, v));
            const res = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { Accept: 'application/json' }, body });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || data.success === false) throw new Error(data.message || res.status);
            log.push(Date.now());
            try { localStorage.setItem('pf-sent', JSON.stringify(log)); } catch { /* stockage bloqué */ }
            form.reset();
            msgField.dataset.auto = '';
            send.classList.add('is-done');
            setTimeout(() => send.classList.remove('is-done'), 3000);
            setStatus('ok', tt.sent);
            track('form', 'sent', null, type);
        } catch (err) {
            track('form', 'fail', null, String(err && err.message || '').slice(0, 60));
            setStatus('err', tt.failed);
        } finally {
            send.disabled = false;
            send.classList.remove('is-busy');
        }
    });
})();

/* ==========================================================================
   Onglet en arrière-plan : titre et favicon qui rappellent la page
   ========================================================================== */
(function tabAway() {
    const icon = $('#favicon');
    const normal = icon.getAttribute('href');
    const away = 'assets/img/favicon-away.svg';
    let blink = 0;
    // Onglet caché : le logo clignote orange / bleu, repérable parmi les autres onglets
    document.addEventListener('visibilitychange', () => {
        clearInterval(blink);
        if (document.hidden) {
            document.title = t().away;
            let on = true;
            icon.setAttribute('href', away);
            blink = setInterval(() => { on = !on; icon.setAttribute('href', on ? away : normal); }, 1000);
        } else {
            document.title = t().title;
            icon.setAttribute('href', normal);
        }
    });
})();

/* ==========================================================================
   ANIMATIONS
   ========================================================================== */

/* 1. Effet « déchiffrement » : le texte part de caractères aléatoires */
// Pas de « / » ni de « - » : ils créent des coupures de ligne que le vrai texte n'a pas
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&+=<>';
const decrypting = new WeakSet();
function decrypt(el) {
    if (reduceMotion || el.children.length || decrypting.has(el)) return;
    el.normalize(); // un seul nœud texte : on réécrit tout le texte, jamais un morceau
    const final = el.textContent, n = final.length;
    if (!n) return;
    decrypting.add(el);
    const keep = (c) => /[\s·.,:;!?'’()\-—]/.test(c);
    const dur = Math.min(900, 28 * n + 260), t0 = performance.now();
    // Hauteur figée pendant l'effet : un texte brouillé qui passe sur une ligne de plus
    // décalait tout le haut de page (0,043 de CLS mesuré sur mobile).
    const lockH = el.getBoundingClientRect().height;
    el.style.height = lockH + 'px'; el.style.overflow = 'hidden';
    let written = final;
    const done = () => { decrypting.delete(el); el.style.height = ''; el.style.overflow = ''; };
    const step = (now) => {
        if (el.textContent !== written) return done(); // le texte a changé entre-temps (langue) : on s'arrête
        const p = Math.min(1, (now - t0) / dur);
        const fixed = Math.floor(n * p);
        let s = final.slice(0, fixed);
        for (let i = fixed; i < n; i++) s += keep(final[i]) ? final[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        written = p < 1 ? s : final;
        el.textContent = written;
        if (p < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
}
const decryptIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
        if (!e.isIntersecting) continue;
        decryptIO.unobserve(e.target);
        decrypt(e.target);
    }
}, { threshold: 0.6 });
$$('.eyebrow, .step__t .mono, .hero__kicker').forEach((el) => decryptIO.observe(el));

/* 7. Compteurs : les chiffres clés montent jusqu'à leur valeur */
function countUp(el, delay = 0) {
    if (reduceMotion) return;
    const raw = el.textContent;
    const m = raw.match(/^([^\d]*?)(\d[\d\s,.\u202f]*\d|\d)(.*)$/);
    if (!m || /[A-Za-z€$]/.test(m[1]) || /^\//.test(m[3])) return;
    const num = parseInt(m[2].replace(/[^\d]/g, ''), 10);
    if (!(num >= 5)) return;
    const grouped = /[\s,.\u202f]/.test(m[2]);
    const fmt = new Intl.NumberFormat(t().locale);
    const t0 = performance.now() + delay, dur = 1200;
    let written = null;
    const step = (now) => {
        if (written !== null && el.textContent !== written) return;
        const p = Math.max(0, Math.min(1, (now - t0) / dur));
        const v = Math.round(num * (1 - Math.pow(1 - p, 3)));
        el.textContent = written = p < 1 ? m[1] + (grouped ? fmt.format(v) : v) + m[3] : raw;
        if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
}
const figuresIO = new IntersectionObserver((entries) => {
    for (const e of entries) {
        if (!e.isIntersecting) continue;
        figuresIO.unobserve(e.target);
        $$('dd', e.target).forEach((dd, i) => countUp(dd, i * 120));
    }
}, { threshold: 0.6 });
$$('.figures').forEach((f) => figuresIO.observe(f));

/* 2. Cartes éclairées : un halo suit le curseur, le bord s'illumine */
if (finePointer && !reduceMotion) {
    grid.addEventListener('pointermove', (e) => {
        const b = e.target.closest('.card__btn');
        if (!b) return;
        const r = b.getBoundingClientRect();
        b.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        b.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
}

/* 3. Transition carte → fiche : la couverture devient l'écran vidéo de la fiche */
function morphOpen(id, cover) {
    if (!document.startViewTransition || reduceMotion || sheet.open) { openSheet(id, 'card'); return; }
    const from = cover.getBoundingClientRect();
    let to = null;
    cover.style.viewTransitionName = 'proj-media';
    sheet.classList.add('no-slide');
    document.documentElement.classList.add('is-morph'); // la fiche n'apparaît qu'à l'impact
    const tr = document.startViewTransition(() => {
        cover.style.viewTransitionName = '';
        openSheet(id, 'card');
        const screen = $('.vid__screen', sheetBody);
        if (screen) { screen.style.viewTransitionName = 'proj-media'; to = screen.getBoundingClientRect(); }
    });
    tr.ready.then(() => { if (to) slime(from, to); }).catch(() => { /* transition annulée */ });
    tr.finished.finally(() => {
        document.documentElement.classList.remove('is-morph');
        const screen = $('.vid__screen', sheetBody);
        if (screen) screen.style.viewTransitionName = '';
        // no-slide reste jusqu'à la fermeture : l'enlever ici relançait l'animation de glissement
    });
}

/* Effet « slime » : la couverture prend de la vitesse en s'étirant dans le sens du mouvement,
   s'écrase en arrivant puis rebondit comme une gelée avant de se stabiliser.
   Le déplacement lui-même (::view-transition-group) est réglé en CSS : il accélère et arrive vite. */
const FLIGHT = 520, WOBBLE = 640;
function slime(from, to) {
    const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dy = (to.top + to.height / 2) - (from.top + from.height / 2);
    const ang = Math.atan2(dy, dx) * 180 / Math.PI;
    const f = FLIGHT / (FLIGHT + WOBBLE);
    // étirement le long de la trajectoire : rotate(a) scale(long, large) rotate(-a)
    const k = (offset, along, across, radius, blur = 0) => ({
        offset, borderRadius: radius, filter: `blur(${blur}px)`, easing: 'cubic-bezier(.35, 0, .65, 1)',
        transform: `rotate(${ang}deg) scale(${along}, ${across}) rotate(${-ang}deg)`,
    });
    const end = '0px 0px 16px 16px';
    // La page de la fiche reste cachée pendant le vol : elle s'ouvre en cercle depuis le point
    // d'impact, comme si la goutte s'étalait. L'ancienne page reste visible dessous jusque-là.
    const cx = to.left + to.width / 2, cy = to.top + to.height / 2;
    const R = Math.hypot(Math.max(cx, innerWidth - cx), Math.max(cy, innerHeight - cy));
    const SPLASH = 520;
    document.documentElement.animate([
        { offset: 0, clipPath: `circle(0px at ${cx}px ${cy}px)` },
        { offset: FLIGHT * 0.92 / (FLIGHT + SPLASH), clipPath: `circle(0px at ${cx}px ${cy}px)`, easing: 'cubic-bezier(.25, .7, .2, 1)' },
        { offset: 1, clipPath: `circle(${Math.ceil(R)}px at ${cx}px ${cy}px)` },
    ], { duration: FLIGHT + SPLASH, fill: 'both', pseudoElement: '::view-transition-new(root)' });
    document.documentElement.animate([
        k(0, 1, 1, '14px'),
        k(f * 0.22, 0.93, 1.06, '18px'),                                          // il se ramasse avant de partir
        k(f * 0.7, 1.3, 0.8, '46% 54% 42% 58% / 52% 44% 56% 48%', 1.2),           // pleine vitesse : étiré, déformé
        k(f, 0.8, 1.18, '30% 34% 28% 32% / 26% 30% 34% 28%'),                     // impact : écrasé
        k(f + (1 - f) * 0.2, 1.11, 0.91, '16% 20% 18% 22%'),
        k(f + (1 - f) * 0.42, 0.95, 1.05, '8px'),
        k(f + (1 - f) * 0.64, 1.025, 0.978, '4px 4px 16px 16px'),
        k(f + (1 - f) * 0.84, 0.993, 1.007, end),
        k(1, 1, 1, end),
    ], {
        duration: FLIGHT + WOBBLE,
        easing: 'linear',
        pseudoElement: '::view-transition-image-pair(proj-media)',
    });
}

/* 6. Barre du haut : section en cours soulignée + progression de lecture */
(function sectionIndicator() {
    const links = $$('.topnav a');
    const ind = $('.topnav__ind');
    const byId = { phare: 0, hpb: 0, projets: 1, competences: 2, parcours: 3 };
    const move = (a) => {
        links.forEach((l) => l.classList.toggle('is-current', l === a));
        if (!a) { ind.style.opacity = 0; return; }
        ind.style.opacity = 1;
        ind.style.transform = `translateX(${a.offsetLeft}px) scaleX(${a.offsetWidth / 100})`; // transform seul : pas de mise en page
    };
    let current = null;
    const io2 = new IntersectionObserver((entries) => {
        for (const e of entries) {
            if (e.isIntersecting) current = e.target.id;
            else if (current === e.target.id) current = null;
        }
        move(current != null && current in byId ? links[byId[current]] : null);
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main > section[id]').forEach((s) => io2.observe(s));
    langHooks.push(() => { const a = $('.topnav a.is-current'); if (a) move(a); });

    // Progression : CSS pur si le navigateur gère les animations liées au défilement
    if (!CSS.supports('animation-timeline: scroll()')) {
        const bar = $('.topbar__progress');
        const upd = () => {
            const max = document.documentElement.scrollHeight - innerHeight;
            bar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
        };
        addEventListener('scroll', upd, { passive: true });
        upd();
    }
})();

/* ==========================================================================
   Rendu complet + bascule de langue
   ========================================================================== */
function renderDynamic() {
    renderGrid();
    renderMore();
    renderMatrix();
    renderTimeline();
    if (sheetId && sheet.open) renderSheet(sheetId, { animate: false });
}
langHooks.unshift(renderDynamic);

let switching = false;
async function switchLang(lang, btn, src = 'button') {
    if (lang === LANG || switching) return;
    switching = true;
    setLangButtons(lang);
    track('lang', lang, null, src);
    // La page anglaise n'a pas le texte français : on rejoint la page française
    if (PAGE_EN && lang === 'fr') {
        try { localStorage.setItem('lang', 'fr'); } catch { /* stockage bloqué */ }
        location.href = '/?lang=fr' + location.hash;   // ?lang : le serveur ne renvoie pas vers /en/
        return;
    }
    if (window.Tsunami && !reduceMotion) track('egg', 'tsunami');
    try { localStorage.setItem('lang', lang); } catch { /* stockage bloqué */ }
    await nextPaint();
    if (window.Tsunami && !reduceMotion) {
        await window.Tsunami.run(() => applyLang(lang), btn.getBoundingClientRect());
    } else {
        document.body.classList.add('is-fading');
        await new Promise((r) => setTimeout(r, reduceMotion ? 0 : 180));
        applyLang(lang);
        document.body.classList.remove('is-fading');
    }
    switching = false;
}
// Liens /  et /en/ (lisibles par les moteurs) ; un clic simple garde la bascule animée sans recharger la page
$$('.lang__btn').forEach((b) => b.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // nouvel onglet : le lien fait son travail
    e.preventDefault();
    hideLangHint('used');
    switchLang(b.dataset.lang, b);
}));

/* Invitation à lire le site dans l'autre langue.
   Apparaît à chaque visite et reste tant que la personne est en haut de page : elle se range
   quand on descend et revient quand on remonte. Elle s'arrête quand on change de langue,
   ou pour tout l'onglet si on la ferme. ?hint la force (pour tester). */
const langHint = $('#langhint');
let hintReady = false, hintDone = false, hintOn = false, hintT = 0, hintRaf = 0, hintShownOnce = false;
function showLangHint(on) {
    if (on === hintOn) return;
    hintOn = on;
    clearTimeout(hintT);
    cancelAnimationFrame(hintRaf);
    $('.lang').classList.toggle('is-inviting', on);
    if (on) {
        langHint.hidden = false;
        // la pointe de la bulle vise le bouton de l'autre langue
        const target = $(`.lang__btn[data-lang="${LANG === 'fr' ? 'en' : 'fr'}"]`).getBoundingClientRect();
        const box = langHint.getBoundingClientRect();
        langHint.style.setProperty('--ax', Math.round(box.right - (target.left + target.width / 2) - 6) + 'px');
        hintRaf = requestAnimationFrame(() => langHint.classList.add('is-on'));
        if (!hintShownOnce) { hintShownOnce = true; track('hint', 'shown'); }
    } else {
        langHint.classList.remove('is-on');
        hintT = setTimeout(() => { langHint.hidden = true; }, 400);
    }
}
const updateLangHint = () => showLangHint(hintReady && !hintDone && !switching && !sheet.open && scrollY < innerHeight * 0.5);
function hideLangHint(reason) {
    hintDone = true;
    showLangHint(false);
    if (reason === 'closed') { try { sessionStorage.setItem('langhint-closed', '1'); } catch { /* stockage bloqué */ } }
}
(function inviteLang() {
    try { hintDone = sessionStorage.getItem('langhint-closed') === '1'; } catch { /* stockage bloqué */ }
    if (new URLSearchParams(location.search).has('hint')) hintDone = false;
    if (hintDone) return;
    setTimeout(() => { hintReady = true; updateLangHint(); }, 4000);
    let raf = 0;
    addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; updateLangHint(); }); }, { passive: true });
    sheet.addEventListener('close', () => nextPaint().then(updateLangHint)); // lit des positions : après l'affichage
    $('#langhint-go').addEventListener('click', () => {
        hideLangHint('used');
        track('hint', 'go');
        const other = $(`.lang__btn[data-lang="${LANG === 'fr' ? 'en' : 'fr'}"]`);
        switchLang(other.dataset.lang, other, 'hint');
    });
    $('#langhint-x').addEventListener('click', () => { track('hint', 'close'); hideLangHint('closed'); });
})();

/* Performance : chaque section hors de l'écran met ses animations en boucle en pause */
const offIO = new IntersectionObserver((entries) => {
    for (const e of entries) e.target.classList.toggle('is-offscreen', !e.isIntersecting);
}, { rootMargin: '120px 0px' });
$$('main > section, footer').forEach((s) => offIO.observe(s));

/* Premier affichage */
// Déjà venu et français choisi, mais envoyé sur /en/ par le serveur : retour à la version choisie
// (un lien ouvert directement vers /en/ reste en anglais)
if (PAGE_EN && performance.getEntriesByType('navigation')[0]?.redirectCount > 0) {
    let chosen = null;
    try { chosen = localStorage.getItem('lang'); } catch { /* stockage bloqué */ }
    if (chosen === 'fr') location.replace('/?lang=fr' + location.hash);
}
const startLang = initialLang();
// ?lang=fr a servi : l'adresse redevient /
if (!PAGE_EN && /^\?lang=fr$/.test(location.search)) history.replaceState(history.state, '', '/' + location.hash);
if (startLang === 'en') applyLang('en');
else { applyStatic('fr'); renderDynamic(); }
if (deep) openSheet(deep[1], 'link');
prefill(currentType()); // le message part toujours d'un modèle adapté au type choisi
// #parler-todo : bouton « Parler de ce projet » d'une page de fiche → formulaire pré-rempli
const talk = location.hash.match(/^#parler-(\w+)$/);
if (talk && project(talk[1])) {
    track('prefill', 'talk', null, talk[1]);
    prefill('talk', talk[1]);
    history.replaceState(null, '', location.pathname + location.search + '#contact');
    goToForm();
}

/* ==========================================================================
   Easter egg n°1 : un message pour celles et ceux qui ouvrent la console (F12)
   ========================================================================== */
(function consoleHello() {
    const c = t().console;
    // Le logo est dessiné en image (le vrai favicon) : la console n'a pas accès à la police du site,
    // un « M. » en texte y sortait écrasé.
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#FF5B2E"/><path d="M10 47V17h9l8 13 8-13h9v30h-8V31l-7 11h-4l-7-11v16z" fill="#0F1013"/><rect x="48" y="39" width="8" height="8" rx="2" fill="#2430E6"/></svg>';
    const logo = `font-size: 1px; line-height: 56px; padding: 28px 28px; background: url("data:image/svg+xml;base64,${btoa(svg)}") center / 56px 56px no-repeat;`;
    const big = 'font: 700 15px system-ui, sans-serif; color: inherit; padding-top: 10px;';
    const text = 'font: 13px system-ui, sans-serif; color: inherit; line-height: 1.5;';
    const cmd = 'font: 600 13px ui-monospace, Consolas, monospace; color: #fff; background: #2430e6; padding: 2px 8px; border-radius: 4px;';
    const soft = 'font: italic 12px system-ui, sans-serif; color: #ff5b2e;';
    const [before, after] = c.cta.split('hire()');
    console.log(`%c %c\n%c${c.hello}\n%c${c.body}\n\n%c${before}%chire()%c${after}\n%c${c.hint}`,
        logo, '', big, text, text, cmd, text, soft);
    const hire = () => { track('egg', 'hire'); track('prefill', 'console'); prefill('console'); goToForm(); return t().console.done; };
    hire.toString = () => 'hire() → ' + t().console.cta; // si quelqu'un tape « hire » sans parenthèses
    window.hire = hire;
})();

/* ==========================================================================
   Menu mobile
   ========================================================================== */
(function mobileMenu() {
    const btn = $('#menubtn'), nav = $('#mnav');
    let t = 0;
    const set = (open) => {
        clearTimeout(t);
        btn.setAttribute('aria-expanded', open);
        document.documentElement.classList.toggle('is-menu', open);
        if (open) { nav.hidden = false; requestAnimationFrame(() => nav.classList.add('is-open')); }
        else { nav.classList.remove('is-open'); t = setTimeout(() => { nav.hidden = true; }, 450); }
    };
    btn.addEventListener('click', () => { const open = btn.getAttribute('aria-expanded') !== 'true'; if (open) track('menu', 'open'); set(open); });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !nav.hidden) set(false); });
    addEventListener('resize', () => { if (innerWidth > 820 && !nav.hidden) set(false); });
})();

/* ==========================================================================
   Confidentialité : ce qui est mesuré, et le choix de ne pas l'être
   ========================================================================== */
(function privacy() {
    const dlg = $('#privacy'), status = $('#privacy-status'), toggle = $('#privacy-toggle');
    const render = () => {
        const p = t().privacy, s = window.Stats ? window.Stats.status() : 'local';
        status.textContent = p[s];
        status.dataset.state = s;
        toggle.hidden = s !== 'on' && s !== 'off';
        toggle.textContent = s === 'on' ? p.stop : p.resume;
    };
    $('#privacy-open').addEventListener('click', () => { render(); dlg.showModal(); });
    $('#privacy-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    toggle.addEventListener('click', () => {
        if (window.Stats.status() === 'on') window.Stats.optOut(); else window.Stats.optIn();
        render();
    });
    langHooks.push(() => { if (dlg.open) render(); });
    // #confidentialite : lien « Confidentialité » des pages de fiche
    if (location.hash === '#confidentialite') {
        history.replaceState(null, '', location.pathname + location.search);
        render(); dlg.showModal();
    }
})();

/* Mentions légales : même fenêtre que Confidentialité ; #mentions-legales l'ouvre depuis les pages de fiche */
(function legal() {
    const dlg = $('#legal');
    $('#legal-open').addEventListener('click', () => dlg.showModal());
    $('#legal-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    if (location.hash === '#mentions-legales') {
        history.replaceState(null, '', location.pathname + location.search);
        dlg.showModal();
    }
})();
