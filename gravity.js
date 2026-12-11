/* ==========================================================================
   GRAVITÉ — easter egg du code Konami (↑ ↑ ↓ ↓ ← → ← → B A)
   Sur mobile : glisser ↑ ↑ ↓ ↓ ← → ← → puis toucher deux fois l'écran.
   --------------------------------------------------------------------------
   Chaque bloc visible se détache et tombe. Moteur physique écrit à la main,
   sans dépendance : boîtes orientées, collisions par axes séparateurs (SAT)
   avec découpage de face (2 points de contact), impulsions séquentielles avec
   frottement, sous-pas, mise en sommeil des blocs immobiles. On peut attraper
   les blocs et les lancer. Échap (ou le bouton) remet tout en place.
   ========================================================================== */
(function () {
    'use strict';

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const MOBILE = matchMedia('(max-width: 720px), (pointer: coarse)').matches;

    /* --------------------------------------------------------------- Réglages */
    const GRAVITY = 2600;          // px/s²
    const SUBSTEPS = 4, ITER = 8;
    const SLOP = 0.6, BAUMGARTE = 0.22;
    const FRICTION = 0.55, RESTITUTION = 0.14;
    const SLEEP_V = 14, SLEEP_W = 0.12, SLEEP_T = 0.55;
    const MAX_BODIES = MOBILE ? 34 : 70;

    const STR = {
        fr: { on: 'Gravité activée. Attrape les blocs et lance-les.', back: 'Tout remettre en place', esc: 'Échap' },
        en: { on: 'Gravity is on. Grab the blocks and throw them.', back: 'Put everything back', esc: 'Esc' },
    };

    /* ---------------------------------------------------------------- Corps */
    function body(x, y, hw, hh, isStatic) {
        const m = isStatic ? 0 : hw * hh * 4 * 0.001;
        const I = m * ((2 * hw) ** 2 + (2 * hh) ** 2) / 12;
        return {
            x, y, a: 0, vx: 0, vy: 0, w: 0, hw, hh,
            im: isStatic ? 0 : 1 / m, ii: isStatic ? 0 : 1 / I, m,
            isStatic, asleep: false, idle: 0, wakeAt: 0,
        };
    }
    const axes = (b) => { const c = Math.cos(b.a), s = Math.sin(b.a); return [c, s, -s, c]; };
    const aabb = (b) => {
        const [c, s] = axes(b);
        const ex = Math.abs(c) * b.hw + Math.abs(s) * b.hh, ey = Math.abs(s) * b.hw + Math.abs(c) * b.hh;
        return [b.x - ex, b.y - ey, b.x + ex, b.y + ey];
    };

    /* ----------------------------------------------- Collision boîte / boîte */
    // Renvoie les points de contact (normale de A vers B, profondeur) ou null.
    function collide(A, B) {
        const ua = axes(A), ub = axes(B);
        const dx = B.x - A.x, dy = B.y - A.y;
        const list = [[ua[0], ua[1], 0], [ua[2], ua[3], 0], [ub[0], ub[1], 1], [ub[2], ub[3], 1]];
        let best = null;
        for (const [nx, ny, owner] of list) {
            const ra = A.hw * Math.abs(ua[0] * nx + ua[1] * ny) + A.hh * Math.abs(ua[2] * nx + ua[3] * ny);
            const rb = B.hw * Math.abs(ub[0] * nx + ub[1] * ny) + B.hh * Math.abs(ub[2] * nx + ub[3] * ny);
            const d = dx * nx + dy * ny;
            const overlap = ra + rb - Math.abs(d);
            if (overlap < 0) return null;
            // On préfère une face de A (stabilité), sauf si celle de B est nettement meilleure
            const score = owner === 0 ? overlap : overlap * 1.05 + 0.1;
            if (!best || score < best.score) best = { score, overlap, nx: d < 0 ? -nx : nx, ny: d < 0 ? -ny : ny, owner };
        }
        // Boîte de référence R (porte la face), boîte incidente I ; nr : normale sortante de R vers I
        const R = best.owner === 0 ? A : B, I = best.owner === 0 ? B : A;
        const nrx = best.owner === 0 ? best.nx : -best.nx, nry = best.owner === 0 ? best.ny : -best.ny;
        const ur = best.owner === 0 ? ua : ub, ui = best.owner === 0 ? ub : ua;
        // face de référence
        const d0 = ur[0] * nrx + ur[1] * nry, d1 = ur[2] * nrx + ur[3] * nry;
        let ext, tx, ty, len;
        if (Math.abs(d0) > Math.abs(d1)) { ext = R.hw; tx = ur[2]; ty = ur[3]; len = R.hh; }
        else { ext = R.hh; tx = ur[0]; ty = ur[1]; len = R.hw; }
        const fcx = R.x + nrx * ext, fcy = R.y + nry * ext;
        // face incidente : la plus opposée à nr
        const cands = [[ui[0], ui[1], I.hw, ui[2], ui[3], I.hh], [-ui[0], -ui[1], I.hw, ui[2], ui[3], I.hh],
            [ui[2], ui[3], I.hh, ui[0], ui[1], I.hw], [-ui[2], -ui[3], I.hh, ui[0], ui[1], I.hw]];
        let inc = cands[0], low = Infinity;
        for (const c of cands) { const dd = c[0] * nrx + c[1] * nry; if (dd < low) { low = dd; inc = c; } }
        const icx = I.x + inc[0] * inc[2], icy = I.y + inc[1] * inc[2];
        let pts = [[icx + inc[3] * inc[5], icy + inc[4] * inc[5]], [icx - inc[3] * inc[5], icy - inc[4] * inc[5]]];
        // découpage par les deux côtés de la face de référence
        const tc = tx * fcx + ty * fcy;
        pts = clip(pts, tx, ty, tc + len);
        if (pts.length < 2) return null;
        pts = clip(pts, -tx, -ty, -tc + len);
        if (pts.length < 2) return null;
        const out = [];
        const fc = nrx * fcx + nry * fcy;
        for (const [px, py] of pts) {
            const sep = nrx * px + nry * py - fc;
            if (sep <= 0) out.push({ x: px, y: py, depth: -sep });
        }
        if (!out.length) return null;
        return { nx: best.nx, ny: best.ny, pts: out };
    }
    function clip(pts, nx, ny, off) {
        const [a, b] = pts;
        const da = nx * a[0] + ny * a[1] - off, db = nx * b[0] + ny * b[1] - off;
        const out = [];
        if (da <= 0) out.push(a);
        if (db <= 0) out.push(b);
        if (da * db < 0) { const t = da / (da - db); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
        return out;
    }

    /* ------------------------------------------------------------- Monde */
    let world = null;

    function step(dt) {
        const { bodies, statics, grab } = world;
        const now = performance.now();
        // intégration des vitesses
        for (const b of bodies) {
            if (b.asleep) { if (b.wakeAt && now >= b.wakeAt) { b.asleep = false; b.wakeAt = 0; } else continue; }
            b.vy += GRAVITY * dt;
            b.vx *= 0.9995; b.vy *= 0.9995; b.w *= 0.998;
        }
        // contacts
        const all = bodies.concat(statics);
        const boxes = all.map(aabb);
        const contacts = [];
        for (let i = 0; i < all.length; i++) {
            const A = all[i];
            for (let j = i + 1; j < all.length; j++) {
                const B = all[j];
                const sa = A.isStatic || A.asleep, sb = B.isStatic || B.asleep;
                if (sa && sb) continue;
                const p = boxes[i], q = boxes[j];
                const key = A.id + '|' + B.id;
                if (p[2] < q[0] || q[2] < p[0] || p[3] < q[1] || q[3] < p[1]) { world.ignore.delete(key); continue; }
                if (world.ignore.has(key)) continue;
                const m = collide(A, B);
                if (!m) continue;
                // un bloc rapide réveille celui qu'il touche
                if (A.asleep && !A.wakeAt && Math.hypot(B.vx, B.vy) > 60) wake(A);
                if (B.asleep && !B.wakeAt && Math.hypot(A.vx, A.vy) > 60) wake(B);
                for (const pt of m.pts) contacts.push(prep(A, B, m.nx, m.ny, pt, dt));
            }
        }
        // bloc tenu à la souris / au doigt
        let joint = null;
        if (grab) joint = prepGrab(grab, dt);
        for (let it = 0; it < ITER; it++) {
            if (joint) solveGrab(joint);
            for (const c of contacts) solve(c);
        }
        // intégration des positions + sommeil
        for (const b of bodies) {
            if (b.asleep) continue;
            b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt;
            const slow = Math.hypot(b.vx, b.vy) < SLEEP_V && Math.abs(b.w) < SLEEP_W && (!grab || grab.b !== b);
            b.idle = slow ? b.idle + dt : 0;
            if (b.idle > SLEEP_T) { b.asleep = true; b.vx = b.vy = b.w = 0; }
        }
    }
    function wake(b) { b.asleep = false; b.idle = 0; b.wakeAt = 0; }
    // un bloc dormant compte comme fixe tant qu'on ne l'a pas réveillé
    const im = (b) => (b.asleep ? 0 : b.im), ii = (b) => (b.asleep ? 0 : b.ii);

    function prep(A, B, nx, ny, pt, dt) {
        const rax = pt.x - A.x, ray = pt.y - A.y, rbx = pt.x - B.x, rby = pt.y - B.y;
        const tx = -ny, ty = nx;
        const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
        const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
        const kn = im(A) + im(B) + ii(A) * ran * ran + ii(B) * rbn * rbn;
        const kt = im(A) + im(B) + ii(A) * rat * rat + ii(B) * rbt * rbt;
        const dvx = (B.vx - B.w * rby) - (A.vx - A.w * ray), dvy = (B.vy + B.w * rbx) - (A.vy + A.w * rax);
        const vn = dvx * nx + dvy * ny;
        let bias = (BAUMGARTE / dt) * Math.max(0, pt.depth - SLOP);
        if (vn < -120) bias = Math.max(bias, -RESTITUTION * vn);
        return { A, B, nx, ny, tx, ty, rax, ray, rbx, rby, mn: kn > 0 ? 1 / kn : 0, mt: kt > 0 ? 1 / kt : 0, bias, pn: 0, pt: 0 };
    }
    function impulse(c, px, py) {
        const { A, B } = c;
        A.vx -= im(A) * px; A.vy -= im(A) * py; A.w -= ii(A) * (c.rax * py - c.ray * px);
        B.vx += im(B) * px; B.vy += im(B) * py; B.w += ii(B) * (c.rbx * py - c.rby * px);
    }
    function solve(c) {
        const { A, B } = c;
        let dvx = (B.vx - B.w * c.rby) - (A.vx - A.w * c.ray), dvy = (B.vy + B.w * c.rbx) - (A.vy + A.w * c.rax);
        // normale
        const vn = dvx * c.nx + dvy * c.ny;
        let d = c.mn * (-vn + c.bias);
        const pn0 = c.pn; c.pn = Math.max(0, pn0 + d); d = c.pn - pn0;
        impulse(c, c.nx * d, c.ny * d);
        // frottement
        dvx = (B.vx - B.w * c.rby) - (A.vx - A.w * c.ray); dvy = (B.vy + B.w * c.rbx) - (A.vy + A.w * c.rax);
        const vt = dvx * c.tx + dvy * c.ty;
        let dt = c.mt * -vt;
        const max = FRICTION * c.pn, pt0 = c.pt;
        c.pt = Math.max(-max, Math.min(max, pt0 + dt)); dt = c.pt - pt0;
        impulse(c, c.tx * dt, c.ty * dt);
    }

    /* Attraper : ressort doux entre le point saisi et le pointeur (comme un « mouse joint ») */
    function prepGrab(g, dt) {
        const b = g.b; wake(b);
        const [c, s] = axes(b);
        const rx = c * g.lx - s * g.ly, ry = s * g.lx + c * g.ly;
        const k11 = b.im + b.ii * ry * ry, k12 = -b.ii * rx * ry, k22 = b.im + b.ii * rx * rx;
        const det = k11 * k22 - k12 * k12;
        b.w *= 0.96;
        return { b, rx, ry, i11: k22 / det, i12: -k12 / det, i22: k11 / det,
            cx: (b.x + rx - g.tx) * (0.35 / dt), cy: (b.y + ry - g.ty) * (0.35 / dt), max: b.m * 9000 * dt };
    }
    function solveGrab(j) {
        const b = j.b;
        const vx = b.vx - b.w * j.ry + j.cx, vy = b.vy + b.w * j.rx + j.cy;
        let px = -(j.i11 * vx + j.i12 * vy), py = -(j.i12 * vx + j.i22 * vy);
        const n = Math.hypot(px, py);
        if (n > j.max) { px *= j.max / n; py *= j.max / n; }
        b.vx += b.im * px; b.vy += b.im * py; b.w += b.ii * (j.rx * py - j.ry * px);
    }

    /* ------------------------------------------------------------ Mise en scène */
    function start() {
        if (world || !window.Tsunami || document.documentElement.classList.contains('is-tsunami')) return;
        const sheet = document.getElementById('sheet');
        if (sheet && sheet.open) sheet.close();
        const html = document.documentElement;
        const W = html.clientWidth, H = innerHeight;
        html.style.setProperty('--sbw', (innerWidth - W) + 'px');
        html.classList.add('is-locked', 'is-gravity');

        const layer = document.createElement('div');
        layer.className = 'gv-root';
        document.body.appendChild(layer);

        // Mêmes blocs que la vague, mais les grands titres tombent lettre par lettre
        // (et les cartes, la démo crypto se vident morceau par morceau : plus de place pour tomber)
        const sel = window.Tsunami.BLOCKS
            .replace('.hero__line', '.hero__name .ch')
            .replace('.contact__title > span', '.contact__title .ch')
            .replace('.crypto', '.crypto > *')
            .replace('.card,', '.card .cover, .card__top, .card__pitch, .card .tags li, .card__more,') + ', .menubtn';
        // seuls les blocs entièrement visibles tombent ; ceux coupés par le bord restent en décor
        const picked = window.Tsunami.pickBlocks(document, W, H, 400, sel)
            .filter((p) => p.r.top >= 0 && p.r.bottom <= H && p.r.left >= -1 && p.r.right <= W + 1)
            .slice(0, MAX_BODIES);
        const floorY = H;
        const bodies = [];
        const now = performance.now();
        picked.forEach(({ n, r }) => {
            const el = window.Tsunami.detach(n, r, layer, document.body);
            el.removeAttribute('id');
            el.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
            el.setAttribute('aria-hidden', 'true');
            const b = body(r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2, false);
            Object.assign(b, { id: bodies.length, el, node: n, x0: b.x, y0: b.y });
            // départs décalés : la page se décroche par morceaux, de bas en haut
            b.asleep = true; b.wakeAt = now + 120 + (1 - r.top / H) * 380 + Math.random() * 260;
            b.w = (Math.random() - 0.5) * 0.6;
            bodies.push(b);
        });
        const T = 600;
        const statics = [
            body(W / 2, floorY + T, W * 2, T, true), // sol
            body(-T, H / 2 - H, T, H * 3, true),    // mur gauche
            body(W + T, H / 2 - H, T, H * 3, true), // mur droit
            body(W / 2, -H * 2.5 - T, W * 2, T, true), // plafond lointain
        ];

        const lang = html.lang === 'en' ? 'en' : 'fr';
        const bar = document.createElement('div');
        bar.className = 'gv-bar';
        bar.innerHTML = `<span>${STR[lang].on}</span><button type="button">${STR[lang].back}${MOBILE ? '' : ` <kbd>${STR[lang].esc}</kbd>`}</button>`;
        document.body.appendChild(bar);
        requestAnimationFrame(() => bar.classList.add('is-on'));

        // blocs qui se chevauchent déjà au départ (marges négatives) : on les laisse se séparer
        const ignore = new Set();
        for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) if (collide(bodies[i], bodies[j])) ignore.add(bodies[i].id + '|' + bodies[j].id);
        world = { bodies, statics, layer, bar, ignore, grab: null, raf: 0, last: now, map: new Map(bodies.map((b) => [b.el, b])) };

        /* boucle */
        const frame = (t) => {
            const dt = Math.min(1 / 30, (t - world.last) / 1000);
            world.last = t;
            const h = dt / SUBSTEPS;
            for (let i = 0; i < SUBSTEPS; i++) step(h);
            for (const b of bodies) b.el.style.transform = `translate(${(b.x - b.x0).toFixed(1)}px, ${(b.y - b.y0).toFixed(1)}px) rotate(${b.a.toFixed(4)}rad)`;
            world.raf = requestAnimationFrame(frame);
        };
        world.raf = requestAnimationFrame(frame);

        /* attraper / lancer */
        layer.addEventListener('pointerdown', (e) => {
            const el = e.target.closest('.ts-debris');
            const b = el && world.map.get(el);
            if (!b) return;
            e.preventDefault();
            const [c, s] = axes(b);
            const dx = e.clientX - b.x, dy = e.clientY - b.y;
            world.grab = { b, lx: c * dx + s * dy, ly: -s * dx + c * dy, tx: e.clientX, ty: e.clientY };
            layer.setPointerCapture(e.pointerId);
            layer.classList.add('is-grabbing');
            // ce qui repose dessus doit pouvoir tomber
            bodies.forEach((o) => { if (o.asleep && !o.wakeAt) wake(o); });
        });
        layer.addEventListener('pointermove', (e) => { if (world && world.grab) { world.grab.tx = e.clientX; world.grab.ty = e.clientY; } });
        const release = () => { if (world) { world.grab = null; layer.classList.remove('is-grabbing'); } };
        layer.addEventListener('pointerup', release);
        layer.addEventListener('pointercancel', release);
        layer.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true);
        bar.querySelector('button').addEventListener('click', stop);
    }

    /* Tout remet en place : chaque bloc revient à sa position d'origine */
    function stop() {
        if (!world || world.leaving) return;
        world.leaving = true;
        cancelAnimationFrame(world.raf);
        const { bodies, layer, bar } = world;
        bar.classList.remove('is-on');
        const order = bodies.slice().sort((a, b) => a.y0 - b.y0);
        const done = order.map((b, i) => b.el.animate(
            [{ transform: b.el.style.transform }, { transform: 'translate(0px, 0px) rotate(0rad)' }],
            { duration: 650, delay: i * 14, easing: 'cubic-bezier(.2, .9, .25, 1.12)', fill: 'forwards' }).finished);
        Promise.all(done).then(() => {
            bodies.forEach((b) => { b.node.style.visibility = ''; });
            layer.remove();
            bar.remove();
            document.documentElement.classList.remove('is-locked', 'is-gravity');
            world = null;
            document.dispatchEvent(new CustomEvent('secret', { detail: 'gravity' }));
        });
    }

    /* ---------------------------------------------------- Déclencheurs */
    const SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
    let pos = 0;
    addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && world) { stop(); return; }
        if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (k === SEQ[pos]) {
            if (++pos === SEQ.length) { pos = 0; if (world) stop(); else start(); }
        } else pos = k === SEQ[0] ? 1 : 0;
    });

    // Mobile : la même séquence en glissements, puis deux touchers
    const SWIPES = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'tap', 'tap'];
    let tpos = 0, t0 = null, tLast = 0;
    addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) { t0 = null; return; }
        t0 = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    }, { passive: true });
    addEventListener('touchend', (e) => {
        if (!t0 || world) return;
        const t = e.changedTouches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y, now = performance.now();
        let g = null;
        if (Math.hypot(dx, dy) < 12 && now - t0.t < 300) g = 'tap';
        else if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) g = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
        else if (Math.abs(dy) > 45 && Math.abs(dy) > Math.abs(dx) * 1.5) g = dy < 0 ? 'ArrowUp' : 'ArrowDown';
        t0 = null;
        if (!g) return;
        if (now - tLast > 2500) tpos = 0;
        tLast = now;
        if (g === SWIPES[tpos]) { if (++tpos === SWIPES.length) { tpos = 0; start(); } }
        else tpos = g === SWIPES[0] ? 1 : 0;
    }, { passive: true });

    window.Gravity = { start, stop };
})();
