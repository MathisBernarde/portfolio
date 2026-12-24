// Commandes du plateau, appelées par le script de tournage (page.evaluate).
// Toutes les coordonnées sont en pixels écran (1920 × 1080).
(function () {
    const $ = id => document.getElementById(id);
    const params = new URLSearchParams(location.search);
    if (params.get('popup')) $('popup').src = params.get('popup');
    if (params.get('phone')) $('phone-app').src = params.get('phone');
    if (params.get('icon')) $('ext-icon').src = params.get('icon');
    const wait = ms => new Promise(r => setTimeout(r, ms));
    // Filet de sécurité : le plateau ne doit jamais défiler.
    addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }, { passive: true });
    const cur = { x: 960, y: 1200 };
    const SAFE_H = 920; // au-dessous : bande des titres
    const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // Face ID : l'application du téléphone prévient le plateau (message) quand elle demande la vérification.
    window.addEventListener('message', e => {
        const d = e.data || {};
        if (d.faceid === 'start') $('faceid').className = 'faceid on';
        if (d.faceid === 'ok') { $('faceid').className = 'faceid on done'; setTimeout(() => { $('faceid').className = 'faceid'; }, 650); }
    });

    const clip = r => r ? `inset(${r.y}px ${1920 - r.x - r.w}px ${1080 - r.y - r.h}px ${r.x}px round ${r.round || 14}px)` : 'inset(0px 0px 0px 0px round 0px)';

    window.S = {
        ready: () => document.fonts.ready.then(() => true),
        curtain(on) { $('curtain').classList.toggle('off', !on); return wait(800); },

        caption(line, kicker = '') {
            const c = $('caption');
            const show = () => {
                c.querySelector('.line').innerHTML = line || '';
                c.querySelector('.kicker').textContent = kicker;
                if (line) c.classList.add('on');
            };
            if (c.classList.contains('on')) { c.classList.remove('on'); return wait(330).then(show).then(() => wait(400)); }
            show(); return wait(400);
        },

        cursorShow(on) { $('cursor').classList.toggle('on', on); },
        /** Déplacement fluide du curseur jusqu'au point (légère courbe, comme une main). */
        cursorTo(x, y, ms) {
            const el = $('cursor');
            const from = { ...cur };
            const d = Math.hypot(x - from.x, y - from.y);
            ms = ms || Math.max(300, Math.min(850, 220 + d * 0.75));
            const bend = Math.min(50, d * 0.1);
            const t0 = performance.now();
            return new Promise(res => {
                const step = now => {
                    const t = Math.min(1, (now - t0) / ms), e = easeInOut(t);
                    const nx = from.x + (x - from.x) * e, ny = from.y + (y - from.y) * e - Math.sin(Math.PI * e) * bend;
                    el.style.transform = `translate(${nx - 6}px, ${ny - 4}px)`;
                    if (t < 1) requestAnimationFrame(step); else { cur.x = x; cur.y = y; res(); }
                };
                requestAnimationFrame(step);
            });
        },
        /** Retour visuel d'un clic : toujours à l'endroit exact où le clic réel est envoyé. */
        click(x, y) {
            const el = $('cursor'); el.classList.add('press');
            const c = document.createElement('div'); c.className = 'click';
            c.style.left = x + 'px'; c.style.top = y + 'px';
            $('taps').appendChild(c); setTimeout(() => c.remove(), 600);
            setTimeout(() => el.classList.remove('press'), 140);
        },
        tap(x, y) {
            const c = document.createElement('div'); c.className = 'tap';
            c.style.left = x + 'px'; c.style.top = y + 'px';
            $('taps').appendChild(c); setTimeout(() => c.remove(), 700);
        },
        /** Touche du clavier affichée dans la bande des titres (à droite) au moment où elle est pressée. */
        key(label) {
            const k = document.createElement('div'); k.className = 'key'; k.textContent = label;
            $('taps').appendChild(k); setTimeout(() => k.remove(), 1150);
        },
        ring(x, y, w, h, pad = 6) {
            const r = document.createElement('div'); r.className = 'ring';
            Object.assign(r.style, { left: (x - pad) + 'px', top: (y - pad) + 'px', width: (w + 2 * pad) + 'px', height: (h + 2 * pad) + 'px' });
            $('rings').appendChild(r); setTimeout(() => r.remove(), 2500);
        },

        /** Caméra : cadre un rectangle (coordonnées sans zoom) dans la zone libre au-dessus des titres ; null = plan large. */
        zoom(rect, ms = 1000, fill = 0.9) {
            const w = $('world');
            $('rings').innerHTML = ''; // un repère ne doit jamais flotter pendant que la caméra bouge
            w.style.transitionDuration = ms + 'ms';
            if (!rect) w.style.transform = '';
            else {
                const s = Math.min(1920 / rect.w, SAFE_H / rect.h) * fill;
                const tx = 960 - s * (rect.x + rect.w / 2), ty = SAFE_H / 2 - s * (rect.y + rect.h / 2);
                w.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
            }
            return wait(ms);
        },
        /** Convertit un rectangle écran (caméra actuelle) en coordonnées sans zoom, pour y diriger la caméra. */
        toWorld(r) {
            const m = new DOMMatrix(getComputedStyle($('world')).transform).inverse();
            const a = m.transformPoint({ x: r.x, y: r.y }), b = m.transformPoint({ x: r.x + r.w, y: r.y + r.h });
            return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
        },
        /** Rectangle à l'écran d'un élément du plateau (après zoom). */
        rect(sel) { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; },

        /** Carte plein écran qui s'ouvre depuis un rectangle (from) : l'élément « devient » la carte. */
        card(html, cls = '', from = null, ms = 750) {
            const c = $('card');
            // Carte déjà ouverte : on la fige dessous pendant que la nouvelle s'ouvre par-dessus.
            if (c.style.visibility === 'visible') {
                const under = c.cloneNode(true);
                under.id = ''; under.classList.add('card-under');
                c.after(under); setTimeout(() => under.remove(), ms + 100);
            }
            c.className = cls;
            c.innerHTML = `<div class="c-wrap c-in">${html}</div>`;
            // Carte sombre : elle s'ouvre en fondu en plus, pour ne jamais montrer un rectangle vide à la place d'une fenêtre.
            const fade = !cls.includes('blue');
            c.style.transition = 'none';
            c.style.clipPath = clip(from || { x: 0, y: 1080, w: 1920, h: 0, round: 0 });
            c.style.opacity = fade ? '0' : '1';
            c.style.visibility = 'visible';
            void c.offsetWidth;
            c.style.transition = `clip-path ${ms}ms cubic-bezier(.7,0,.2,1), opacity ${ms}ms ease`;
            c.style.clipPath = clip(null);
            c.style.opacity = '1';
            return wait(ms);
        },
        /** Ferme la carte en la refermant sur un rectangle (to) : on « entre » dans l'élément suivant. */
        cardOff(to = null, ms = 750) {
            const c = $('card');
            const wrap = c.querySelector('.c-wrap'); if (wrap) wrap.style.opacity = '0';
            const fade = !c.classList.contains('blue');
            return wait(200).then(() => {
                c.style.transition = `clip-path ${ms}ms cubic-bezier(.7,0,.2,1), opacity ${ms}ms ease`;
                c.style.clipPath = clip(to || { x: 0, y: 0, w: 1920, h: 0, round: 0 });
                if (fade) c.style.opacity = '0';
                return wait(ms);
            }).then(() => { c.style.visibility = 'hidden'; });
        },

        /** Frappe au clavier dans la carte, caractère par caractère, avec un curseur. */
        typeInto(sel, text, cps = 18) {
            const el = document.querySelector(sel); let i = 0;
            return new Promise(res => {
                const tick = () => {
                    i++; el.innerHTML = '';
                    el.append(text.slice(0, i));
                    const c = document.createElement('i'); c.className = 'caret'; el.append(c);
                    if (i < text.length) setTimeout(tick, 1000 / cps); else res();
                };
                tick();
            });
        },
        /** Chiffrement visible : le texte clair se brouille lettre à lettre puis devient le vrai bloc chiffré. */
        encrypt(sel, plain, cipher, ms = 1600) {
            const el = document.querySelector(sel);
            const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
            const t0 = performance.now();
            return new Promise(res => {
                const step = now => {
                    const t = Math.min(1, (now - t0) / ms);
                    const len = Math.round(plain.length + (cipher.length - plain.length) * easeInOut(t));
                    let out = '';
                    for (let i = 0; i < len; i++) {
                        const lock = i / Math.max(1, len) < t * 1.15 - 0.15; // la vague de chiffrement avance de gauche à droite
                        if (lock) out += cipher[i] || '';
                        else if (i < plain.length && t < 0.2) out += plain[i];
                        else out += pool[(Math.random() * pool.length) | 0];
                    }
                    el.textContent = out;
                    if (t < 1) requestAnimationFrame(step); else { el.textContent = cipher; res(); }
                };
                requestAnimationFrame(step);
            });
        },
        stepOn(sel) { document.querySelector(sel).classList.add('on'); },
    };
})();

// Plateau duo : emplacements des fenêtres, taille du contenu, et caméra intérieure à chaque fenêtre.
(function () {
    const SLOTS = {
        solo: { x: 224, y: 2, scale: 1.15 },      // 1280 × 760 → 1472 × 874 (+ barre 44) : bas à 920
        left: { x: 104, y: 60, scale: 1.1 },       // 760 × 700 → 836 × 770
        right: { x: 980, y: 60, scale: 1.1 },
        offL: { x: -1900, y: 2, scale: 1.15 },
        offR: { x: 2100, y: 2, scale: 1.15 },
    };
    const state = {}; // par fenêtre : contenu (w, h), recadrage à gauche, emplacement
    const el = id => document.getElementById('win-' + id);
    const content = id => el(id).querySelector('iframe, img');
    const apply = (id, ms) => {
        const st = state[id], slot = SLOTS[st.slot], w = el(id);
        const s = slot.scale;
        w.style.transitionDuration = ms + 'ms';
        Object.assign(w.style, { left: slot.x + 'px', top: slot.y + 'px', width: st.w * s + 'px', height: 44 + st.h * s + 'px' });
        const c = content(id);
        c.style.width = (st.w + st.cropX) + 'px'; c.style.height = st.h + 'px';
        c.style.marginLeft = -st.cropX + 'px';
        const sc = w.querySelector('.scaler');
        sc.style.transitionDuration = ms + 'ms';
        const p = st.punch;
        if (!p) sc.style.transform = `scale(${s})`;
        else {
            // Gros plan à l'intérieur de la fenêtre : le rectangle remplit la fenêtre, sans jamais montrer de vide autour.
            const z = Math.max(s, Math.min(st.w * s / p.w, st.h * s / p.h) * (p.fill || .92));
            let tx = st.w * s / 2 - z * (p.x + p.w / 2), ty = st.h * s / 2 - z * (p.y + p.h / 2);
            tx = Math.min(0, Math.max(st.w * s - st.w * z, tx)); ty = Math.min(0, Math.max(st.h * s - st.h * z, ty));
            sc.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
        }
    };
    Object.assign(window.S, {
        /** Écran verrouillé du téléphone (plateau ADP) : heure et date affichées. */
        lock(time, date) { document.getElementById('lock-time').textContent = time; document.getElementById('lock-status').textContent = time; document.getElementById('lock-date').textContent = date; },
        /** Notification Windows dessinée en bas à droite du navigateur (texte réellement passé au système par l'extension). */
        toast(title, body) {
            const t = document.getElementById('toast');
            document.getElementById('toast-icon').src = document.getElementById('ext-icon').src;
            document.getElementById('toast-title').textContent = title; document.getElementById('toast-body').textContent = body;
            t.hidden = false;
        },
        /** Notification sur l'écran verrouillé, avec le titre et le texte réellement envoyés. */
        notif(app, title, body) {
            const n = document.createElement('div'); n.className = 'lnotif';
            n.innerHTML = '<span class="ic"></span><b></b><small>maintenant</small><p></p>';
            n.querySelector('.ic').textContent = app; n.querySelector('b').textContent = title; n.querySelector('p').textContent = body;
            document.getElementById('lock-notifs').prepend(n);
            const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height };
        },
        /** Boîte confirm() redessinée en haut au centre de la fenêtre id ; renvoie le rectangle du bouton OK. null = fermée. */
        dialog(id, host, text) {
            const d = document.getElementById('dlg');
            if (!id) { d.hidden = true; return null; }
            d.querySelector('.dlg-host').textContent = host;
            d.querySelector('.dlg-text').textContent = text;
            const w = el(id).getBoundingClientRect();
            d.style.left = (w.x + w.width / 2 - 260) + 'px'; d.style.top = (w.y + 44 + 14) + 'px';
            d.hidden = false;
            const b = d.querySelector('.dlg-ok').getBoundingClientRect();
            return { x: b.x, y: b.y, w: b.width, h: b.height };
        },
        who(id, html) { document.getElementById('who-' + id).innerHTML = html; },
        /** Taille du contenu affiché (en pixels CSS de la page) et partie masquée à gauche (Discord : listes des serveurs et salons). */
        content(id, w, h, cropX = 0) { state[id] = { ...(state[id] || { slot: 'offR' }), w, h, cropX, punch: null }; apply(id, 0); },
        place(id, slot, ms = 850, keepPunch = false) { if (ms > 0) document.getElementById('rings').innerHTML = ''; state[id].slot = slot; if (!keepPunch) state[id].punch = null; apply(id, ms); return new Promise(r => setTimeout(r, ms + 30)); },
        punch(id, rect, ms = 900, fill = .9) { state[id].punch = rect ? { ...rect, fill } : null; apply(id, ms); return new Promise(r => setTimeout(r, ms + 30)); },
    });
})();
