// Vidéo du projet SASP : le vrai référentiel (copie locale), avec des comptes et une activité de DÉMONSTRATION inventés.
// Rien ne touche au site en ligne ni à ses comptes.
//
//   node tools/video/sasp.cjs [--look] [--out=sasp]
//
// Prérequis (hors dépôt) : dossier SASP_DEMO (par défaut ../sasp-demo à côté du portfolio) avec docker compose up -d
// (site local sur le port 8091 + base jetable), le dépôt sasp-revision à côté (son .env local pointe sur la base de démo).
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');
const { recorder, encode, wait } = require('./lib.cjs');

const DEMO = process.env.SASP_DEMO || path.resolve(__dirname, '..', '..', '..', 'sasp-demo');
const REPO = path.resolve(DEMO, '..', 'sasp-revision');
const { chromium } = require(path.resolve(__dirname, '..', '..', '..', 'to-do-list-extention', 'node_modules', '@playwright', 'test'));
const SITE = 'http://localhost:8091';
const MDP = 'demo-portfolio-2026';
const OUT = path.resolve(__dirname, '..', '..', 'assets', 'videos');
const WORK = path.join(os.tmpdir(), 'folio-video-sasp');
const LOOK = process.argv.includes('--look');
const OUT_NAME = (process.argv.find(a => a.startsWith('--out=')) || '--out=sasp').slice(6).replace(/[^\w-]/g, '');
const STAGE = path.join(__dirname, 'stage');
const FONTS = path.resolve(__dirname, '..', '..', 'assets', 'fonts');
const FICHE = 'proc-delais-avocat';               // fiche corrigée pendant la vidéo
const AJOUT = ' À appeler dès la mise en cellule.'; // repris du texte complet de la même fiche
let debugPage = null;

const dc = (...a) => execFileSync('docker', ['compose', ...a], { cwd: DEMO, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }).trim();
const sql = q => dc('exec', '-T', 'db', 'mariadb', '-usasp', '-pdemo-locale', 'sasp', '-N', '-e', q);

/** Remet la démo dans son état de départ : comptes et activité inventés, modifications de fiches d'origine. */
function resetDemo() {
    fs.copyFileSync(path.join(REPO, 'data', 'modifications.json'), path.join(REPO, 'storage', 'data', 'modifications.json'));
    console.log(' ', dc('exec', '-T', 'app', 'php', '/demo/peupler.php'));
}

(async () => {
    resetDemo();
    const base = JSON.parse(fs.readFileSync(path.join(REPO, 'storage', 'data', 'sasp.json'), 'utf8'));
    const fiche = base.entrees.find(e => e.id === FICHE);
    if (!fiche.reponse_complete.includes('dès que la personne est placée en cellule')) throw new Error('Le texte complet de la fiche a changé : revoir l\'ajout');
    const browser = await chromium.launch({ headless: true, args: ['--hide-scrollbars'] });
    const context = await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5, colorScheme: 'light' });
    const unframe = h => {
        delete h['x-frame-options'];
        if (h['content-security-policy']) h['content-security-policy'] = h['content-security-policy'].replace(/frame-ancestors[^;]*;?/g, '');
        return h;
    };
    // Une session par fenêtre (cadres « a » et « c ») : deux comptes connectés en même temps sur la même adresse.
    const sessions = { a: '', c: '' };
    const beats = { a: [], c: [] }; // heure de chaque vérification de session (toutes les 6 s), par fenêtre
    await context.route(SITE + '/**', async route => {
        const req = route.request();
        let name = '';
        try { name = req.frame().name(); } catch (_) { /* requête sans cadre */ }
        const own = Object.prototype.hasOwnProperty.call(sessions, name);
        if (own && req.url().endsWith('/api/session')) beats[name].push(Date.now());
        const headers = { ...req.headers() };
        if (own) headers.cookie = sessions[name] ? 'SASPSESSID=' + sessions[name] : 'sasp-plateau=1';
        let res;
        try { res = await route.fetch({ headers, maxRedirects: 0 }); } catch (_) { return route.abort().catch(() => {}); } // plateau fermé
        await context.clearCookies().catch(() => {});
        const h = unframe(res.headers());
        if (own) {
            for (const { name: n, value } of res.headersArray()) {
                const m = n.toLowerCase() === 'set-cookie' && /SASPSESSID=([^;]*)/.exec(value);
                if (m) sessions[name] = m[1];
            }
            delete h['set-cookie'];
        }
        await route.fulfill({ response: res, headers: h }).catch(() => {});
    });
    await context.route(SITE + '/__plateau/**', route => {
        const file = decodeURIComponent(new URL(route.request().url()).pathname.replace('/__plateau/', ''));
        const src = file.startsWith('fonts/') ? path.join(FONTS, path.basename(file)) : path.join(STAGE, path.basename(file));
        const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' }[path.extname(src)];
        route.fulfill({ path: src, contentType: type });
    });

    const page = await context.newPage();
    debugPage = page;
    page.on('pageerror', e => console.log('  [plateau]', e.message));
    await page.goto(SITE + '/__plateau/duo.html');
    await page.evaluate(() => S.ready());
    const S = (fn, ...a) => page.evaluate(([fn, a]) => window.S[fn](...a), [fn, a]);
    const frameOf = name => page.frames().find(f => f.name() === name);
    const A = page.frameLocator('#frame-a'), C = page.frameLocator('#frame-c');

    // ---- Outils : vrais clics souris, au point exact où l'effet s'affiche (voir docs/VIDEOS.md, section 8).
    const screenBox = async (frameSel, loc) => {
        const r = await loc.evaluate(e => {
            const b = e.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            return { x: b.x, y: b.y, w: b.width, h: b.height, hit: !!hit && (hit === e || e.contains(hit) || hit.contains(e)) };
        });
        const f = await page.evaluate(s => { const el = document.querySelector(s), b = el.getBoundingClientRect(); return { x: b.x, y: b.y, k: b.width / el.offsetWidth }; }, frameSel);
        const b = { x: f.x + r.x * f.k, y: f.y + r.y * f.k, width: r.w * f.k, height: r.h * f.k, hit: r.hit };
        return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    };
    const stableBox = async (frameSel, loc, what) => {
        await loc.waitFor({ timeout: 20000 });
        let a = await screenBox(frameSel, loc);
        for (let i = 0; i < 40; i++) {
            await wait(80);
            const b = await screenBox(frameSel, loc);
            if (Math.abs(a.cx - b.cx) < 0.5 && Math.abs(a.cy - b.cy) < 0.5) {
                const visible = await page.evaluate(([x, y, s]) => { const el = document.elementFromPoint(x, y); return !!el && el === document.querySelector(s); }, [b.cx, b.cy, frameSel]);
                if (!visible) throw new Error(`Clic impossible sur ${what} : hors du cadre ou caché par le plateau`);
                if (!b.hit) throw new Error(`Clic impossible sur ${what} : caché par un autre élément`);
                if (b.cy > 925) throw new Error(`Action sous la bande des titres (${what}) : recadrer`);
                return b;
            }
            a = b;
        }
        throw new Error('Élément jamais immobile : ' + what);
    };
    const click = async (frameSel, loc, what) => {
        // Élément hors de la fenêtre : la page défile en douceur jusqu'à lui, à l'écran (jamais de saut).
        await loc.waitFor({ timeout: 20000 });
        const moved = await loc.evaluate(e => {
            const r = e.getBoundingClientRect(), h = innerHeight;
            if (r.top >= 60 && r.bottom <= h - 30) return false;
            document.scrollingElement.scrollBy({ top: r.bottom > h - 30 ? r.bottom - (h - 60) : r.top - 80, behavior: 'smooth' });
            return true;
        });
        if (moved) await wait(800);
        let b = await stableBox(frameSel, loc, what);
        await S('cursorShow', true);
        await S('cursorTo', b.cx, b.cy);
        b = await stableBox(frameSel, loc, what);
        await S('cursorTo', b.cx, b.cy, 120);
        await wait(80);
        await S('click', b.cx, b.cy);
        await page.mouse.click(b.cx, b.cy);
    };
    const ring = async (frameSel, loc, pad = 6) => { const b = await screenBox(frameSel, loc); await S('ring', b.x, b.y, b.width, b.height, pad); };
    const typeHuman = (text, delay = 40) => page.keyboard.type(text, { delay });
    const inPage = loc => loc.evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    const pad = (r, px, py = px) => ({ x: r.x - px, y: r.y - py, w: r.w + 2 * px, h: r.h + 2 * py });
    const scrollTo = (name, sel, offset = 24) => frameOf(name).evaluate(([s, o]) => {
        const el = document.querySelector(s); const sc = document.scrollingElement;
        sc.scrollTop = el.getBoundingClientRect().top + sc.scrollTop - o;
    }, [sel, offset]);
    const suspendBtnOf = c => c.locator('button', { hasText: 'Suspendre 2 h' });
    const label = (who, extra) => `<span class="tag site">Référentiel SASP</span>${who}<small>${extra}</small>`;

    // ---- Préparation hors caméra (rideau noir).
    const loginFrame = async (name, L, matricule) => {
        sessions[name] = '';
        await frameOf(name).goto(SITE + '/connexion');
        await L.locator('input[name=matricule]').fill(matricule);
        await L.locator('input[name=password]').fill(MDP);
        await L.locator('input[name=password]').press('Enter');
        await frameOf(name).waitForURL(u => !/connexion/.test(u.pathname), { timeout: 15000 });
    };
    await S('content', 'a', 1280, 760);
    await S('content', 'c', 1280, 760);
    await S('content', 'b', 1280, 760);
    await S('place', 'b', 'offR', 0); // fenêtre Discord du plateau : inutile ici
    await S('place', 'c', 'solo', 0);
    await S('place', 'a', 'offR', 0);
    await S('who', 'c', label('Jayden Cole', 'rookie · matricule 631'));
    await S('who', 'a', label('Lena Ortiz', 'admin · matricule 412'));
    await loginFrame('c', C, '631');
    await C.locator('#q').waitFor();
    await loginFrame('a', A, '412');
    await frameOf('a').goto(SITE + '/rookies');
    const card = A.locator('section.carte-rookie', { hasText: 'Jayden Cole' });
    await card.waitFor();
    // Carte de Jayden en haut de la fenêtre (elle est plus haute que la fenêtre : on descendra jusqu'au bouton à l'écran).
    await card.evaluate(e => { const sc = document.scrollingElement; sc.scrollTop += e.getBoundingClientRect().top - 16; });
    await wait(1500);

    if (LOOK) {
        await S('curtain', false);
        fs.mkdirSync(WORK, { recursive: true });
        await page.screenshot({ path: path.join(WORK, 'look.png') });
        console.log('Capture :', path.join(WORK, 'look.png'));
        await browser.close(); process.exit(0);
    }

    const rec = await recorder(page, path.join(WORK, 'frames'));
    await rec.start();
    const t0 = Date.now();
    let posterAt = 8;
    console.log('Tournage…');
    const step = n => console.log('  étape :', n);

    // ---- 1. Accroche : un rookie révise, une admin coupe son accès pendant le test, il est déconnecté tout seul.
    step('1');
    await S('curtain', false);
    await S('caption', 'Jayden, nouvel arrivant, révise avant son test.', '1 · Le référentiel');
    await click('#frame-c', C.locator('#q'), 'barre de recherche');
    await typeHuman('palpation', 70);
    const best = C.locator('.res.best');
    await best.waitFor();
    await wait(400);
    await S('cursorShow', false);
    await S('punch', 'c', pad(await inPage(C.locator('#info, .info').first()).then(async i => {
        const b = await inPage(best); return { x: b.x, y: i.y, w: b.w, h: b.y + b.h - i.y };
    }), 24, 30), 800, 0.95);
    await ring('#frame-c', C.locator('.info').first(), 4);
    const ms = parseFloat(((await C.locator('.info').first().textContent()).match(/([\d.,]+)\s*ms/) || [])[1].replace(',', '.'));
    console.log('  recherche :', ms, 'ms');
    await S('caption', `La bonne fiche en premier, <em>${ms < 1 ? 'en moins d\'une milliseconde' : 'en ' + String(ms).replace('.', ',') + ' ms'}</em>.`, '1 · Le référentiel');
    await wait(2200);

    // Lena (admin) arrive : la carte de Jayden, avec ses résultats d'entraînement.
    S('place', 'c', 'offL');
    S('caption', 'Le test commence : Lena <em>suspend son accès</em>.', '2 · Côté admin');
    await S('place', 'a', 'solo');
    await wait(900);
    // On descend jusqu'au bouton, en douceur (la carte est plus haute que la fenêtre).
    const down = await suspendBtnOf(card).evaluate(b => { const d = b.getBoundingClientRect().bottom - (innerHeight - 40); if (d > 0) document.scrollingElement.scrollBy({ top: d, behavior: 'smooth' }); return d > 0; });
    if (down) await wait(900);
    // La vérification de session de Jayden passe toutes les 6 s : le clic part pour qu'elle tombe peu après l'arrivée sur sa fenêtre.
    const nextBeat = () => { const t = beats.c; const last = t[t.length - 1]; let n = last + 6000; while (n <= Date.now() + 100) n += 6000; return n - Date.now(); };
    const suspendBtn = suspendBtnOf(card);
    {   // temps prévu entre le début du clic et l'arrivée sur la fenêtre de Jayden : ~1,1 s (clic) + 1,6 s (boîte) + 1,0 s (glissement)
        const extra = ((nextBeat() - 4200) % 6000 + 6000) % 6000;
        await wait(Math.min(extra, 3000));
    }
    // confirm() du site : une vraie boîte bloquerait tout le plateau (même page) et le navigateur sans écran ne la dessine pas.
    // Le plateau la redessine avec le texte exact ; au clic sur OK, le même formulaire repart avec la réponse « oui ».
    await frameOf('a').evaluate(() => {
        window.confirm = msg => { if (window.__oui) { window.__oui = false; return true; } window.__question = msg; return false; };
    });
    await click('#frame-a', suspendBtn, 'Suspendre 2 h (test)');
    let question = null;
    for (let i = 0; i < 50 && !question; i++) { await wait(40); question = await frameOf('a').evaluate(() => window.__question || null); }
    if (!question) throw new Error('Aucune boîte de confirmation');
    const ok = await S('dialog', 'a', 'localhost:8091 indique', question);
    await wait(500);
    {   // la boîte reste lisible ; on ajuste ici le reste de l'attente pour la vérification de session
        const left = nextBeat() - 1900;
        if (left > 0 && left < 3500) await wait(left);
    }
    await S('cursorTo', ok.x + ok.w / 2, ok.y + ok.h / 2);
    await wait(120);
    await S('click', ok.x + ok.w / 2, ok.y + ok.h / 2);
    const accepted = Date.now();
    await S('dialog', null);
    await suspendBtn.evaluate(b => { window.__oui = true; b.closest('form').requestSubmit(b); });
    let kicked = 0;
    frameOf('c').waitForURL(u => /connexion/.test(u.pathname), { timeout: 15000 }).then(() => { kicked = Date.now(); });
    await A.locator('section.carte-rookie.suspendu', { hasText: 'Jayden Cole' }).waitFor({ timeout: 10000 });
    await S('cursorShow', false);
    await ring('#frame-a', A.locator('section.carte-rookie.suspendu .msg-warn').first(), 4);
    await wait(900);
    // Retour sur la fenêtre de Jayden : elle part vers la connexion sans que personne ne touche à rien.
    S('place', 'a', 'offR');
    await S('place', 'c', 'solo', 850, true);
    for (let i = 0; i < 200 && !kicked; i++) await wait(50);
    if (!kicked) throw new Error('Jayden n\'a jamais été déconnecté');
    const delay = ((kicked - accepted) / 1000).toFixed(1).replace('.', ',');
    console.log(`  déconnecté ${kicked - accepted} ms après la suspension`);
    await C.locator('input[name=matricule]').waitFor();
    await S('punch', 'c', null, 1);
    await wait(300);
    const msg = C.locator('.msg, .alert, [role=alert]').first();
    await S('caption', `Jayden est déconnecté tout seul, <em>${delay} s</em> après.`, '3 · Sans recharger la page');
    if (await msg.count()) {
        await S('punch', 'c', pad(await inPage(msg), 120, 160), 800, 0.95);
        await ring('#frame-c', msg, 4);
    }
    posterAt = (Date.now() - t0) / 1000 - 1;
    await wait(2600);

    // ---- 2. Le problème.
    step('2');
    await S('caption', null);
    await S('card', `<p class="c-kicker">Pourquoi ce référentiel</p>
        <h2 class="c-title">Avant : un wiki externe<br>et des <em>consignes orales</em>.</h2>
        <p class="c-sub">Aucun parcours pour les nouveaux, aucune visibilité sur qui avait accès à quoi.</p>`, 'blue', await S('rect', '#win-c'));
    // Derrière la carte : la fenêtre devient celle d'Ava, autre nouvelle arrivée, sur l'entraînement.
    await S('who', 'c', label('Ava Brooks', 'rookie · matricule 644'));
    await S('punch', 'c', null, 0);
    await loginFrame('c', C, '644');
    await frameOf('c').goto(SITE + '/#/entrainement');
    const chip = C.locator('#main button, #main .chip, #main label', { hasText: /^10-codes/ }).first();
    await chip.waitFor();
    await chip.click();
    await wait(1800);
    await S('cardOff', await S('rect', '#win-c'));

    // ---- 3. Entraînement.
    step('3');
    await S('caption', 'Les nouveaux s\'entraînent : <em>QCM</em>, quiz chronométré, reprise de leurs erreurs.', '4 · Formation');
    await click('#frame-c', C.locator('#main').getByText('Commencer →').nth(1), 'QCM libre');
    await C.locator('.prompt').waitFor();
    const answer = await frameOf('c').evaluate(async () => {
        const j = u => fetch(u, { headers: { Accept: 'application/json' } }).then(r => r.json());
        const [db, mod] = await Promise.all([j('/api/donnees/base'), j('/api/donnees/modifications')]);
        const prompt = document.querySelector('.prompt').textContent.trim();
        const opts = [...document.querySelectorAll('[data-opt]')].map(b => b.textContent.replace(/^\s*\d\s*/, '').trim());
        const val = (e, k) => { const c = mod.objets && mod.objets[e.id] && mod.objets[e.id].champs && mod.objets[e.id].champs[k]; return c ? c.valeur : e[k]; };
        for (const e of db.entrees) {
            for (const k of ['titre', 'code', 'reponse_courte']) {
                const v = val(e, k), i = opts.indexOf(v);
                if (i >= 0 && ((k !== 'code' && prompt.includes(e.code || '\u0000')) || (k === 'code' && prompt.includes(val(e, 'titre'))))) return i;
            }
        }
        return -1;
    });
    if (answer < 0) throw new Error('Bonne réponse introuvable');
    await wait(900);
    await click('#frame-c', C.locator(`[data-opt="${answer}"]`), 'bonne réponse');
    const verdict = C.locator('.src').first();
    await verdict.waitFor();
    if (!/Bonne réponse/.test(await verdict.textContent())) throw new Error('Réponse choisie fausse');
    await S('cursorShow', false);
    await ring('#frame-c', C.locator('.opt.ok').first(), 4);
    await wait(2000);

    // ---- 4. Correction d'une fiche, visible de tous avec l'avant / après.
    step('4');
    await frameOf('a').goto(SITE + '/#/modifier/' + FICHE);
    const area = A.locator('textarea[data-path="reponse_courte"]');
    await area.waitFor();
    await S('punch', 'a', null, 0);
    S('place', 'c', 'offL');
    S('caption', 'Une précision manque ? Lena <em>corrige la fiche</em>.', '5 · Fiches à jour');
    await S('place', 'a', 'solo');
    await click('#frame-a', area, 'réponse courte');
    await page.keyboard.press('Control+End');
    await typeHuman(AJOUT, 45);
    await wait(400);
    await click('#frame-a', A.locator('input[data-note]'), 'motif');
    await typeHuman('Repris du texte complet de la fiche', 30);
    await wait(400);
    await click('#frame-a', A.locator('form[data-form] button[type=submit]'), 'Enregistrer');
    // Enregistré côté serveur : la ligne du fichier des modifications fait foi.
    let saved = null;
    for (let i = 0; i < 60 && !saved; i++) {
        await wait(100);
        const m = JSON.parse(fs.readFileSync(path.join(REPO, 'storage', 'data', 'modifications.json'), 'utf8'));
        saved = m.objets[FICHE] && m.objets[FICHE].champs && m.objets[FICHE].champs.reponse_courte;
    }
    if (!saved) throw new Error('Modification jamais enregistrée');
    await S('cursorShow', false);
    await wait(1200);
    // Ava ouvre le référentiel (hors champ) et cherche la fiche : elle voit la correction.
    await frameOf('c').goto(SITE + '/');
    await C.locator('#q').waitFor();
    S('place', 'a', 'offR');
    S('caption', 'Tous les agents voient la correction, <em>avec l\'avant / après</em>.', '5 · Fiches à jour');
    await S('place', 'c', 'solo');
    await click('#frame-c', C.locator('#q'), 'barre de recherche');
    await typeHuman('délai avocat', 70);
    const hit = C.locator('.res a.titre', { hasText: /^Avocat — délais$/ }).first();
    await hit.waitFor();
    await wait(500);
    await click('#frame-c', hit, 'fiche Avocat — délais');
    const modifs = C.locator('#modifs');
    await modifs.waitFor();
    await S('cursorShow', false);
    await wait(600);
    // La fiche s'ouvre en haut (titre « modifiée ») ; la caméra descend sur l'avant / après.
    await scrollTo('c', '#modifs', 200);
    await wait(300);
    await S('punch', 'c', pad(await inPage(modifs), 24, 30), 900, 0.95);
    await ring('#frame-c', modifs.locator('.diff ins').last(), 4);
    await wait(2600);

    // Preuve : ce qui est enregistré (l'original reste intact) et le journal.
    const jline = sql("SELECT CONCAT(DATE_FORMAT(created_at, '%d/%m/%Y %H:%i'), ' · matricule ', COALESCE(matricule, ''), ' · ', detail) FROM journal WHERE action = 'fiches_modifiees' ORDER BY id DESC LIMIT 1");
    const stillOriginal = JSON.parse(fs.readFileSync(path.join(REPO, 'storage', 'data', 'sasp.json'), 'utf8')).entrees.find(e => e.id === FICHE).reponse_courte;
    if (stillOriginal !== fiche.reponse_courte) throw new Error('La base de référence a été modifiée');
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    await S('caption', null);
    await S('card', `<p class="c-kicker">Sous le capot · ce qui est enregistré</p>
        <div class="proof-cols">
            <div><h3>Fiche d'origine <small>sasp.json, jamais réécrite</small></h3><div class="codebox">${esc(stillOriginal)}</div></div>
            <div><h3>Correction <small>modifications.json, à part</small></h3><div class="codebox">${esc(saved.original)}<span class="hl">${esc(saved.valeur.slice(saved.original.length))}</span></div></div>
        </div>
        <p class="p-foot">Journal : <b>${esc(jline)}</b></p>`, '', await S('rect', '#win-c'));
    await wait(4200);

    // ---- 5. Fin.
    step('5');
    const nbFiches = base.entrees.length + Object.keys(JSON.parse(fs.readFileSync(path.join(REPO, 'data', 'modifications.json'), 'utf8')).objets).filter(k => !base.entrees.some(e => e.id === k)).length;
    console.log('  fiches (base + ajoutées) :', nbFiches);
    await S('card', `<p class="c-kicker">SASP · référentiel en production</p>
        <h2 class="c-title">Un seul endroit fiable.<br><em>Un accès maîtrisé.</em></h2>
        <div class="end-stats">
            <div><b>3 jours</b><span>d'un outil local à un intranet en ligne</span></div>
            <div><b>${nbFiches}</b><span>fiches de référence, à jour</span></div>
            <div><b>6 s</b><span>au plus pour couper un accès retiré</span></div>
        </div>
        <div class="end-foot"><span>mathis-bernarde.fr</span><span class="cta">Démo complète sur demande</span></div>`, 'blue', await S('rect', '#card'));
    await wait(2600);

    await rec.stop(0.5);
    await browser.close();
    console.log('Montage…');
    encode(path.join(WORK, 'frames'), path.join(OUT, OUT_NAME), { posterAt });
    process.exit(0);
})().catch(async e => {
    console.error(e);
    if (debugPage) await debugPage.screenshot({ path: path.join(WORK, 'echec.png') }).catch(() => {});
    console.error('Capture de l\'échec :', path.join(WORK, 'echec.png'));
    process.exit(1);
});
