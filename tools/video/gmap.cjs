// Vidéo du projet GMapScraper : la VRAIE application de bureau (copie non modifiée), pilotée par un harnais Python
// (dossier ../gmap-demo : harness.py). Entreprises et numéros INVENTÉS (tranche fictive 01 99 00) : « Google Maps » est
// simulé par des pages locales, aucune requête ne part vers Google.
//
//   node tools/video/gmap.cjs [--out=gmap]
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { recorder, encode, wait } = require('./lib.cjs');

const DEMO = process.env.GMAP_DEMO || path.resolve(__dirname, '..', '..', '..', 'gmap-demo');
const PY = path.resolve(DEMO, '..', 'GMapScraper', 'venv_new', 'Scripts', 'python.exe');
const { chromium } = require(path.resolve(__dirname, '..', '..', '..', 'to-do-list-extention', 'node_modules', '@playwright', 'test'));
const OUT = path.resolve(__dirname, '..', '..', 'assets', 'videos');
const WORK = path.join(os.tmpdir(), 'folio-video-gmap');
const OUT_NAME = (process.argv.find(a => a.startsWith('--out=')) || '--out=gmap').slice(6).replace(/[^\w-]/g, '');
const STAGE = path.join(__dirname, 'stage');
const FONTS = path.resolve(__dirname, '..', '..', 'assets', 'fonts');
const PLATEAU = 'https://plateau.local';
const H = 'http://127.0.0.1:8096';
let debugPage = null, harness = null;

const act = async py => { const r = await (await fetch(H + '/act', { method: 'POST', body: JSON.stringify({ py }) })).json(); if (r.e) throw new Error(`Harnais : ${r.e}\n  ${py}`); return r.r; };
const events = async () => (await (await fetch(H + '/info')).json()).events;

(async () => {
    // Données de départ (inventées) puis lancement de l'application.
    for (const f of ['scraper_database.json', 'extraction_sans_site.json', 'extraction_sans_site.csv']) fs.copyFileSync(path.join(DEMO, 'output', f + '.depart'), path.join(DEMO, 'output', f));
    try { fs.unlinkSync(path.join(DEMO, 'output', 'carte_interactive.html')); } catch (_) {}
    harness = spawn(PY, ['harness.py'], { cwd: DEMO, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    await new Promise((res, rej) => { harness.stdout.on('data', d => { if (/prêt/.test(d)) res(); }); harness.on('exit', c => rej(new Error('Harnais arrêté : ' + c))); setTimeout(() => rej(new Error('Harnais trop long')), 40000); });
    harness.stderr.on('data', () => {});
    // Réglages hors champ : une seule zone, 40 fiches, 10 navigateurs (fenêtres invisibles).
    await act(`(app.deep_search_combo.set("Désactivé"), app.var_infinite.set(False), app.toggle_infinite(), app.target_entry.delete(0,"end"), app.target_entry.insert(0,"40"), app.workers_entry.delete(0,"end"), app.workers_entry.insert(0,"10"), app.type_entry.delete(0,"end"), app.location_entry.delete(0,"end"))`);

    const browser = await chromium.launch({ headless: true, args: ['--hide-scrollbars'] });
    const ctx = await browser.newContext({ locale: 'fr-FR', viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
    await ctx.route(PLATEAU + '/**', route => {
        const p = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
        if (p === 'carte') return route.fulfill({ path: path.join(DEMO, 'output', 'carte_interactive.html'), contentType: 'text/html; charset=utf-8' });
        const src = p.startsWith('fonts/') ? path.join(FONTS, path.basename(p)) : path.join(STAGE, path.basename(p));
        route.fulfill({ path: src, contentType: { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' }[path.extname(src)] });
    });
    const page = await ctx.newPage();
    debugPage = page;
    page.on('pageerror', e => console.log('  [plateau]', e.message));
    await page.goto(PLATEAU + '/desk.html');
    await page.evaluate(() => S.ready());
    const S = (fn, ...a) => page.evaluate(([fn, a]) => window.S[fn](...a), [fn, a]);

    // Recopie de la fenêtre de l'application (~25 images/s).
    let mirrorOn = true, frames = 0, imgW = 1522;
    const mirror = (async () => {
        while (mirrorOn) {
            try {
                const b = Buffer.from(await (await fetch(H + '/frame')).arrayBuffer());
                if (b.length) { frames++; await page.evaluate(d => new Promise(r => { const im = document.getElementById('mirror'); im.onload = r; im.onerror = r; im.src = 'data:image/jpeg;base64,' + d; }), b.toString('base64')); }
            } catch (_) { await wait(40); }
        }
    })();
    for (let i = 0; i < 50 && !frames; i++) await wait(100);
    if (!frames) throw new Error('La fenêtre de l\'application n\'envoie aucune image');
    imgW = (await (await fetch(H + '/info')).json()).size[0];

    // Coordonnées : widget (pixels de la fenêtre capturée) → écran du plateau, caméra comprise.
    const toScreen = async r => { const m = await page.evaluate(() => { const b = document.getElementById('mirror').getBoundingClientRect(); return { x: b.x, y: b.y, k: b.width }; }); const k = m.k / imgW; return { x: m.x + r.x * k, y: m.y + r.y * k, w: r.w * k, h: r.h * k }; };
    const toWorld = async r => { const s = await toScreen(r); return S('toWorld', s); };
    const rectOf = w => act(`rect(${w})`);
    const click = async (w, py, what) => {
        const s = await toScreen(await rectOf(w)); const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
        if (cy > 925) throw new Error('Action sous la bande des titres : ' + what);
        await S('cursorShow', true); await S('cursorTo', cx, cy); await wait(80); await S('click', cx, cy);
        if (py) await act(py);
    };
    const ring = async (w, pad = 8) => { const s = await toScreen(await rectOf(w)); await S('ring', s.x, s.y, s.w, s.h, pad); };
    const zoomOn = async (w, pad = 30, ms = 1000, fill = .92) => { const r = await rectOf(w); const z = await toWorld({ x: r.x - pad, y: r.y - pad, w: r.w + 2 * pad, h: r.h + 2 * pad }); await S('zoom', z, ms, fill); };
    const typeIn = async (w, text, delay = 75) => { await act(`type_text(${w}, ${JSON.stringify(text)}, ${delay})`); await wait(text.length * delay + 250); };
    const tab = name => `app.tabview._segmented_button._buttons_dict[${JSON.stringify(name)}]`;
    const openTab = async name => { await click(tab(name), `(app.tabview.set(${JSON.stringify(name)}), app.on_tab_change())`, 'onglet ' + name); };
    await wait(1200);

    const rec = await recorder(page, path.join(WORK, 'frames'));
    await rec.start();
    const t0 = Date.now();
    let posterAt = 10;
    console.log('Tournage…');
    const step = n => console.log('  étape :', n, `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);

    // ---- 1. Extraction : on tape la recherche, on lance, les compteurs montent.
    step('1');
    await S('curtain', false);
    await S('caption', 'Trouver les commerces <em>sans site web</em> : des clients potentiels.', '1 · Extracteur');
    await zoomOn('app.config_frame', 24, 1000, .95);
    await click('app.type_entry', null, 'type d\'entreprise');
    await typeIn('app.type_entry', 'boulangeries');
    await click('app.location_entry', null, 'zone');
    await typeIn('app.location_entry', '75011 Paris France');
    await wait(400);
    await S('zoom', null, 900);
    await click('app.start_btn', null, 'Lancer l\'extraction');
    const started = Date.now();
    await act('app.start_btn.invoke()');
    await S('cursorShow', false);
    await S('caption', '10 navigateurs en parallèle, invisibles, <em>fiche après fiche</em>.', '1 · Extraction');
    {   // compteurs + journal : tout ce qui bouge, au-dessus de la bande des titres
        const a = await rectOf('app.live_stats_frame'), b = await rectOf('app.log_textbox');
        const z = await toWorld({ x: b.x - 20, y: a.y - 16, w: b.w + 40, h: b.y + b.h - a.y + 32 });
        await S('zoom', z, 900, .97);
    }
    let done = false;
    for (let i = 0; i < 300 && !done; i++) { await wait(200); done = (await act('app.is_scraping')) === false && Date.now() - started > 2000; }
    const secs = ((Date.now() - started) / 1000).toFixed(0);
    const counts = await act('(app.live_total_lbl.cget("text"), app.live_with_lbl.cget("text"), app.live_without_lbl.cget("text"))');
    console.log(`  extraction : ${counts.join(' · ')} en ${secs} s`);
    const found = (counts[2].match(/\d+/) || ['0'])[0];
    await ring('app.live_without_lbl', 10);
    await S('caption', `40 fiches analysées en ${secs} s : <em>${found} sans site</em>, gardées.`, '1 · Extraction');
    const notif = (await events()).find(e => e.notify);
    if (notif) await S('toast', notif.notify.title, notif.notify.message);
    posterAt = (Date.now() - t0) / 1000;
    await wait(2600);
    await page.evaluate(() => { document.getElementById('toast').hidden = true; });

    // ---- 2. Analyses.
    step('2');
    await S('zoom', null, 800);
    await openTab('Analyses');
    await wait(700);
    await S('cursorShow', false);
    await S('caption', 'Tableau de bord : <em>temps gagné</em>, taux de conversion, heure de pointe.', '2 · Analyses');
    await zoomOn('app.stats_panel.nerd_frame', 20, 900, .9);
    await wait(1500);
    await zoomOn('app.stats_panel.adv_frame', 20, 900, .9);
    await S('caption', 'Les quartiers <em>les moins digitalisés</em>, là où chercher.', '2 · Analyses');
    await ring('app.stats_panel.top_arr_lbl', 10);
    await wait(2000);
    await zoomOn('app.stats_panel.canvas', 30, 900, .9);
    await wait(1400);

    // ---- 3. Carte intégrée.
    step('3');
    await S('zoom', null, 800);
    await S('caption', 'Sur la carte, les commerces sans site, <em>regroupés par quartier</em>.', '3 · Carte');
    await openTab('Carte');
    await wait(1800);
    await click('app.map_panel.btn_without_map', 'app.map_panel.set_filter("without")', 'carte sans site');
    await S('cursorShow', false);
    await wait(900);
    await zoomOn('app.map_panel.map_widget', 6, 1000, .97);
    await wait(2600);
    await S('zoom', null, 800);

    // ---- 4. Carte web exportée.
    step('4');
    await click('app.map_panel.btn_gen_without', 'app.map_panel.generate_leaflet("without")', 'carte web sans site');
    await S('cursorShow', false);
    let opened = null;
    for (let i = 0; i < 30 && !opened; i++) { opened = (await events()).find(e => e.open); if (!opened) await wait(100); }
    if (!opened) throw new Error('Carte web non générée');
    await page.evaluate(src => { document.getElementById('webframe').src = src; }, PLATEAU + '/carte');
    await page.frameLocator('#webframe').locator('.leaflet-container').waitFor({ timeout: 15000 });
    await wait(1500);
    await page.evaluate(() => document.body.classList.add('show-web'));
    await S('caption', 'Exportée en <em>carte web interactive</em>, prête à partager.', '4 · Export');
    await wait(1300);
    // Le plus gros groupe de la carte (le quartier le plus fourni), cliqué pour de vrai.
    const big = await page.frameLocator('#webframe').locator('.marker-cluster').evaluateAll(els => {
        let best = -1, n = -1; els.forEach((e, i) => { const v = parseInt(e.textContent, 10) || 0; if (v > n) { n = v; best = i; } }); return best; });
    const cluster = page.frameLocator('#webframe').locator('.marker-cluster').nth(Math.max(0, big));
    if (big >= 0) {
        const b = await cluster.boundingBox();
        await S('cursorShow', true); await S('cursorTo', b.x + b.width / 2, b.y + b.height / 2); await wait(80);
        await S('click', b.x + b.width / 2, b.y + b.height / 2); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await wait(1600); await S('cursorShow', false);
    }
    await wait(1200);
    await page.evaluate(() => document.body.classList.remove('show-web'));
    await wait(900);

    // ---- 5. Recherche floue.
    step('5');
    await openTab('Recherche');
    await wait(900);
    await click('app.search_panel.search_entry', null, 'recherche');
    await S('caption', 'Recherche floue, par nom ou <em>par téléphone</em>.', '5 · Recherche');
    // Le téléphone d'un commerce trouvé pendant la prise (ses premiers chiffres).
    const fresh = fs.readFileSync(path.join(DEMO, 'output', 'extraction_sans_site.csv'), 'utf8').trim().split(/\r?\n/).slice(-1)[0];
    const q = (fresh.match(/01 99 00 \d\d/) || ['01 99 00'])[0];
    await act(`type_text(app.search_panel.search_entry, ${JSON.stringify(q)}, 110, app.search_panel.on_type)`); // la touche relâchée lance la recherche
    await wait(q.length * 110 + 700);
    await wait(900);
    await S('cursorShow', false);
    await zoomOn('app.search_panel.results_scroll._parent_frame', 10, 900, .95);
    await wait(2400);
    await S('zoom', null, 800);

    // ---- 6. Preuve : le fichier écrit par l'application.
    step('6');
    const csv = fs.readFileSync(path.join(DEMO, 'output', 'extraction_sans_site.csv'), 'utf8').trim().split(/\r?\n/);
    const before = fs.readFileSync(path.join(DEMO, 'output', 'extraction_sans_site.csv.depart'), 'utf8').trim().split(/\r?\n/).length;
    const added = csv.length - before;
    const cols = csv[0].split(',').slice(0, 4);
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const last = csv.slice(-3).map(l => l.split(',').slice(0, 1).concat(l.match(/01 99 00 \d\d \d\d/) || []).join(' · '));
    await S('caption', null);
    await S('card', `<p class="c-kicker">Sous le capot · ce que l'application écrit</p>
        <div class="proof-cols">
            <div><h3>extraction_sans_site.csv <small>+${added} lignes pendant la prise</small></h3><div class="codebox">${esc(cols.join(' | '))}…\n${last.map(esc).join('\n')}</div></div>
            <div><h3>Prêt pour la prospection <small>Excel, CRM, publipostage</small></h3><div class="codebox">${csv.length - 1} commerces sans site\nnom, adresse, téléphone,\nnote, catégorie, horaires</div></div>
        </div>
        <p class="p-foot">Démo : entreprises et numéros <b>inventés</b> (tranche fictive 01 99 00). La vraie recherche interroge Google Maps.</p>`, '', await S('rect', '#appwin'));
    await wait(4400);

    // ---- 7. Fin.
    step('7');
    await S('card', `<p class="c-kicker">GMapScraper · outil de prospection</p>
        <h2 class="c-title">Des clients potentiels,<br><em>en quelques clics.</em></h2>
        <div class="end-stats">
            <div><b>${secs} s</b><span>pour analyser 40 fiches, 10 navigateurs en parallèle</span></div>
            <div><b>100 %</b><span>des prospects gardés n'ont pas de site</span></div>
            <div><b>V10</b><span>dix versions itérées sur l'usage réel</span></div>
        </div>
        <div class="end-foot"><span>mathis-bernarde.fr</span><span class="cta">Code source sur GitHub</span></div>`, 'blue', await S('rect', '#card'));
    await wait(2600);

    await rec.stop(0.5);
    mirrorOn = false; await mirror;
    await browser.close();
    harness.kill();
    console.log('Montage…');
    encode(path.join(WORK, 'frames'), path.join(OUT, OUT_NAME), { posterAt, crf: 28 }); // fonds de carte très détaillés : fichier allégé
    process.exit(0);
})().catch(async e => {
    console.error(e);
    if (debugPage) await debugPage.screenshot({ path: path.join(WORK, 'echec.png') }).catch(() => {});
    if (harness) harness.kill();
    console.error('Capture de l\'échec :', path.join(WORK, 'echec.png'));
    process.exit(1);
});
