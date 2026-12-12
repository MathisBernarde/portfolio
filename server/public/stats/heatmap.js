/* ==========================================================================
   Calque « carte de chaleur » posé sur le vrai site (/?heatmap=1&…)
   Chargé par stats.js uniquement avec ?heatmap ; la mesure est alors coupée.
   Les clics sont replacés sur l'élément cliqué (clé + position en % dans l'élément) :
   la carte reste juste à toutes les largeurs d'écran.
   Modes : click | dead | rage | scroll | attention
   ========================================================================== */
(function () {
    'use strict';
    const W = window, D = document;
    const P = W.__heatmapParams || {};
    const S = { mode: P.hm_mode || 'click', device: P.hm_device || 'all', from: P.hm_from, to: P.hm_to, data: null, radius: 26, labels: true };
    const SEC = { '.hero': 'Accueil', '#preuves': 'Chiffres clés', '#phare': 'Projet phare', '#hpb': 'HPB', '#projets': 'Projets', '#competences': 'Compétences',
        '#parcours': 'Parcours', '.about': 'À propos', '#contact': 'Contact', '.footer': 'Pied de page' };
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /* ---------------- Calques */
    const canvas = D.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;';
    const panel = D.createElement('aside');
    panel.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483601;width:min(330px,calc(100vw - 28px));max-height:70vh;overflow:auto;'
        + 'padding:14px;border-radius:16px;background:#0f1013;color:#eeeee9;font:13px/1.45 system-ui,sans-serif;box-shadow:0 20px 50px -20px rgba(0,0,0,.6);';
    const ctx = canvas.getContext('2d');
    const heat = D.createElement('canvas'), hctx = heat.getContext('2d', { willReadFrequently: true });
    const sheet = D.getElementById('sheet');
    function host() { return sheet && sheet.open ? sheet : D.body; }
    function mount() { const h = host(); if (canvas.parentNode !== h) { h.appendChild(canvas); h.appendChild(panel); } }

    /* Dégradé : bleu → cyan → vert → jaune → rouge */
    const palette = (() => {
        const c = D.createElement('canvas'); c.width = 256; c.height = 1;
        const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 256, 0);
        [[0, 'rgba(36,48,230,0)'], [0.15, '#2430e6'], [0.4, '#16c4e6'], [0.6, '#22c55e'], [0.8, '#facc15'], [1, '#ff2e2e']].forEach(([o, col]) => gr.addColorStop(o, col));
        g.fillStyle = gr; g.fillRect(0, 0, 256, 1);
        return g.getImageData(0, 0, 256, 1).data;
    })();

    /* ---------------- Résolution des clés d'éléments */
    function rootOf(sec) {
        if (!sec) return D;
        if (sec === '#sheet') return sheet && sheet.open ? sheet : null;
        if (sec[0] === '#') return D.getElementById(sec.slice(1));
        return D.querySelector((sec === '.footer' ? 'footer' : sec === '.topbar' ? 'header' : 'section') + sec);
    }
    const openProject = () => (/^#projet-[\w-]+$/.test(location.hash) ? location.hash.slice(8) : null);
    function resolve(t) {
        if (t.section === '#sheet' && t.project !== openProject()) return null;
        const root = rootOf(t.section);
        if (!root) return null;
        const [sel, idx] = t.target.split('|');
        try {
            const list = root.querySelectorAll(sel);
            return list[idx ? +idx : 0] || null;
        } catch { return null; }
    }

    /* ---------------- Dessin */
    let raf = 0;
    const queue = () => { if (!raf) raf = requestAnimationFrame(draw); };
    function draw() {
        raf = 0;
        mount();
        const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = w * dpr; canvas.height = h * dpr;
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        const d = S.data;
        if (!d) return;
        if (S.mode === 'scroll') return drawScroll(w, h);
        if (S.mode === 'attention') return drawAttention(w, h);

        const sc = 0.5; // calque de chaleur à demi-résolution
        heat.width = Math.ceil(w * sc); heat.height = Math.ceil(h * sc);
        hctx.clearRect(0, 0, heat.width, heat.height);
        const r = S.radius * sc;
        const stamp = D.createElement('canvas'); stamp.width = stamp.height = r * 2;
        const sg = stamp.getContext('2d'), grd = sg.createRadialGradient(r, r, 0, r, r, r);
        grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
        sg.fillStyle = grd; sg.fillRect(0, 0, r * 2, r * 2);
        const maxN = Math.max(1, ...d.targets.map((t) => t.n));
        hctx.globalAlpha = Math.min(0.9, Math.max(0.08, 3 / Math.sqrt(maxN)));
        const boxes = [];
        let hidden = 0;
        d.targets.forEach((t) => {
            const el = resolve(t);
            const rect = el && el.getBoundingClientRect();
            if (!rect || !rect.width || !rect.height || getComputedStyle(el).visibility === 'hidden') { hidden += t.n; return; }
            boxes.push({ t, rect });
            if (rect.bottom < -50 || rect.top > h + 50) return;
            const pts = t.pts.length ? t.pts : [[50, 50]];
            const weight = t.n / pts.length; // clics sans coordonnées (clavier) : répartis
            pts.forEach(([x, y]) => {
                const px = (rect.left + (x / 100) * rect.width) * sc, py = (rect.top + (y / 100) * rect.height) * sc;
                for (let k = 0; k < Math.min(4, Math.round(weight)); k++) hctx.drawImage(stamp, px - r, py - r);
            });
        });
        // colorisation
        const img = hctx.getImageData(0, 0, heat.width, heat.height), px = img.data;
        for (let i = 3; i < px.length; i += 4) {
            const a = px[i];
            if (!a) continue;
            px[i - 3] = palette[a * 4]; px[i - 2] = palette[a * 4 + 1]; px[i - 1] = palette[a * 4 + 2]; px[i] = Math.min(230, a * 1.4);
        }
        hctx.putImageData(img, 0, 0);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(heat, 0, 0, w, h);

        // contours et étiquettes des éléments les plus cliqués
        boxes.sort((a, b) => b.t.n - a.t.n);
        const total = d.total || 1;
        ctx.font = '600 11px ui-monospace, Consolas, monospace';
        boxes.forEach(({ t, rect }, i) => {
            if (rect.bottom < 0 || rect.top > h) return;
            const hot = t.n / maxN;
            ctx.strokeStyle = `rgba(255,${Math.round(200 - hot * 150)},46,${0.35 + hot * 0.6})`;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(rect.left + 0.5, rect.top + 0.5, rect.width - 1, rect.height - 1);
            if (!S.labels || i >= 40) return;
            const label = `${t.n} · ${Math.round((t.n / total) * 1000) / 10} %`;
            const tw = ctx.measureText(label).width + 10;
            const lx = Math.max(2, Math.min(rect.left, w - tw - 2)), ly = Math.max(2, rect.top - 18 < 0 ? rect.top + 2 : rect.top - 18);
            ctx.fillStyle = hot > 0.5 ? '#ff5b2e' : '#0f1013';
            ctx.fillRect(lx, ly, tw, 16);
            ctx.fillStyle = hot > 0.5 ? '#0f1013' : '#fff';
            ctx.fillText(label, lx + 5, ly + 12);
        });
        renderPanel(hidden, boxes.length);
    }

    function docTop() { return -D.documentElement.getBoundingClientRect().top; }
    function drawScroll(w, h) {
        const d = S.data, total = d.total || 1, H = D.documentElement.scrollHeight, top = docTop();
        // Chaque bande de 5 % de la page est assombrie selon la part des visites qui ne l'ont pas atteinte
        d.reach.forEach((n, i) => {
            const p = i * 5, y0 = (p / 100) * H - top, y1 = ((p + 5) / 100) * H - top;
            if (y1 < 0 || y0 > h) return;
            const share = n / total;
            ctx.fillStyle = `rgba(15,16,19,${(1 - share) * 0.72})`;
            ctx.fillRect(0, y0, w, y1 - y0);
            if (p % 10 === 0 && p > 0) {
                ctx.fillStyle = '#ff5b2e'; ctx.fillRect(0, y0 - 1, w, 2);
                const label = `${Math.round(share * 100)} % des visites ont vu jusqu'ici (${p} % de la page)`;
                ctx.font = '600 12px system-ui, sans-serif';
                const tw = ctx.measureText(label).width + 14;
                ctx.fillStyle = '#ff5b2e'; ctx.fillRect(w - tw - 12, y0 - 22, tw, 20);
                ctx.fillStyle = '#0f1013'; ctx.fillText(label, w - tw - 5, y0 - 8);
            }
        });
        renderPanel(0, 0);
    }
    function drawAttention(w, h) {
        const d = S.data, total = d.total || 1;
        const dw = Object.fromEntries(d.dwell.map((r) => [r.section, +r.ms]));
        const max = Math.max(1, ...Object.values(dw));
        Object.keys(SEC).forEach((sec) => {
            const el = rootOf(sec);
            if (!el) return;
            const r = el.getBoundingClientRect();
            if (r.bottom < 0 || r.top > h) return;
            const v = dw[sec] || 0, k = v / max;
            const c = palette.slice(Math.round(40 + k * 215) * 4, Math.round(40 + k * 215) * 4 + 3);
            ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.38)`;
            ctx.fillRect(0, r.top, w, r.height);
            const label = `${SEC[sec]} · ${Math.round(v / total / 1000)} s par visite en moyenne`;
            ctx.font = '700 15px system-ui, sans-serif';
            const tw = ctx.measureText(label).width + 20, y = Math.max(r.top + 12, 70);
            if (y < r.bottom - 30) {
                ctx.fillStyle = '#0f1013'; ctx.fillRect(16, y, tw, 28);
                ctx.fillStyle = '#fff'; ctx.fillText(label, 26, y + 19);
            }
        });
        renderPanel(0, 0);
    }

    /* ---------------- Panneau de commande */
    const MODES = [['click', 'Clics'], ['dead', 'Clics sans effet'], ['rage', 'Clics répétés'], ['scroll', 'Défilement'], ['attention', 'Attention']];
    let lastPanel = '';
    function renderPanel(hidden, shown) {
        const d = S.data || {};
        const html = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px">
                <b style="font-size:15px">Carte de chaleur</b><a href="/stats#/clics" style="color:#c9ccff;font-size:12px">Tableau de bord →</a></div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:10px">${MODES.map(([k, l]) => `<button data-mode="${k}" style="padding:5px 9px;border-radius:999px;border:0;cursor:pointer;font:inherit;font-size:12px;background:${S.mode === k ? '#2430e6' : '#2a2c33'};color:#fff">${l}</button>`).join('')}</div>
            <label style="display:flex;gap:6px;align-items:center;margin-bottom:6px">Appareil
                <select data-device style="flex:1;font:inherit;padding:3px;border-radius:6px">${[['all', 'Tous'], ['desktop', 'Ordinateur'], ['mobile', 'Mobile'], ['tablet', 'Tablette']].map(([k, l]) => `<option value="${k}"${S.device === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            ${['click', 'dead', 'rage'].includes(S.mode) ? `<label style="display:flex;gap:6px;align-items:center">Rayon <input data-radius type="range" min="10" max="60" value="${S.radius}" style="flex:1"></label>
                <label style="display:flex;gap:6px;align-items:center;margin:6px 0"><input data-labels type="checkbox"${S.labels ? ' checked' : ''}> chiffres sur les éléments</label>
                <div style="height:8px;border-radius:6px;margin:8px 0 4px;background:linear-gradient(90deg,#2430e6,#16c4e6,#22c55e,#facc15,#ff2e2e)"></div>
                <div style="display:flex;justify-content:space-between;font-size:11px;opacity:.7"><span>peu</span><span>beaucoup</span></div>` : ''}
            <p style="margin-top:10px;opacity:.8">${esc(S.from || '')} → ${esc(S.to || '')} · ${d.total ?? '…'} visites${['click', 'dead', 'rage'].includes(S.mode) ? ` · ${(d.targets || []).reduce((s, t) => s + t.n, 0)} clics sur ${shown} élément(s) visible(s)` : ''}</p>
            ${hidden ? `<p style="margin-top:6px;color:#ffb199">${hidden} clic(s) sur des éléments non affichés : ouvre une fiche projet, déplie les projets ou change de filtre pour les voir.</p>` : ''}
            ${S.device !== 'all' && S.device !== (innerWidth < 720 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop') ? `<p style="margin-top:6px;color:#facc15">Clics « ${S.device} » affichés sur une fenêtre de ${innerWidth} px : les positions restent justes, la mise en page peut différer.</p>` : ''}
            <button data-hide style="margin-top:10px;padding:6px 10px;border-radius:999px;border:1px solid #444;background:none;color:#fff;cursor:pointer;font:inherit;font-size:12px">Masquer le calque (H)</button>`;
        if (html === lastPanel) return;
        lastPanel = html;
        panel.innerHTML = html;
    }
    panel.addEventListener('click', (e) => {
        const m = e.target.closest('[data-mode]');
        if (m) { S.mode = m.dataset.mode; load(); }
        if (e.target.closest('[data-hide]')) toggle();
    });
    panel.addEventListener('change', (e) => {
        if (e.target.matches('[data-device]')) { S.device = e.target.value; load(); }
        if (e.target.matches('[data-labels]')) { S.labels = e.target.checked; queue(); }
    });
    panel.addEventListener('input', (e) => { if (e.target.matches('[data-radius]')) { S.radius = +e.target.value; queue(); } });
    function toggle() { const off = canvas.style.display !== 'none'; canvas.style.display = off ? 'none' : ''; }
    addEventListener('keydown', (e) => { if (e.key === 'h' && !e.target.closest('input, textarea')) toggle(); });

    /* ---------------- Données */
    async function load() {
        const q = new URLSearchParams({ from: S.from || '', to: S.to || '', device: S.device, mode: ['dead', 'rage'].includes(S.mode) ? S.mode : 'click' });
        try {
            const res = await fetch('/stats/api/heatmap?' + q, { credentials: 'same-origin' });
            if (res.status === 401) { panel.innerHTML = '<b>Connexion requise</b><p style="margin-top:6px">Connecte-toi d\'abord au <a href="/stats" style="color:#c9ccff">tableau de bord</a>, puis rouvre la carte.</p>'; mount(); return; }
            S.data = await res.json();
            S.from = S.data.range[0]; S.to = S.data.range[1];
            lastPanel = '';
            queue();
        } catch { panel.textContent = 'Données indisponibles.'; mount(); }
    }

    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    addEventListener('hashchange', queue);
    new MutationObserver(queue).observe(D.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open', 'hidden'] });
    if (sheet) sheet.addEventListener('close', () => setTimeout(queue, 50));
    D.documentElement.classList.add('is-heatmap');
    load();
})();
