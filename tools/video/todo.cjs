// Vidéo du projet To-Do List : tournée automatiquement, sur la vraie extension et la vraie application iPhone (PWA),
// synchronisées par le vrai serveur (Docker local du dépôt to-do-list-extention), avec un compte et des données de démo.
//
//   node tools/video/todo.cjs [--look] [--out=todo-v3]
//   --look : prépare le plateau et prend une capture, sans tourner ; --out : nom des fichiers produits (défaut todo)
//
// Prérequis : dépôt to-do-list-extention à côté (npm install, npm run build:pwa,
// docker compose -f server/docker-compose.yml up -d) et ffmpeg (variable FFMPEG ou dans le PATH).
// Règles de tournage (titres, clics, transitions) : docs/VIDEOS.md, section « Vidéos tournées par script ».
const fs = require('fs');
const path = require('path');
const os = require('os');
const { copyStage, recorder, encode, wait } = require('./lib.cjs');

const TODO = process.env.TODO_REPO || path.resolve(__dirname, '..', '..', '..', 'to-do-list-extention');
const { chromium, expect } = require(path.join(TODO, 'node_modules', '@playwright', 'test'));
const { SERVER, invite, sql, prepareServer, uniq } = require(path.join(TODO, 'tests', 'server-helpers.js'));
const OUT = path.resolve(__dirname, '..', '..', 'assets', 'videos');
const WORK = path.join(os.tmpdir(), 'folio-video-todo');
const LOOK = process.argv.includes('--look');
const OUT_NAME = (process.argv.find(a => a.startsWith('--out=')) || '--out=todo').slice(6).replace(/[^\w-]/g, '');
// Le téléphone passe par « localhost » : Face ID (WebAuthn) refuse une adresse IP comme domaine.
const PHONE = SERVER.replace('127.0.0.1', 'localhost');
let debugPage = null;

const EXT_FILES = ['manifest.json', 'background.js', 'popup.html', 'popup.css', 'popup.js', 'popup-sync.js', 'popup-calendar.js', 'popup-notes.js', 'popup-calendar-link.js', 'sync-worker.js', 'alarm.html', 'alarm.js', 'alarm.css', 'offscreen.html', 'offscreen.js', 'core', 'fonts', 'icons', 'libs', '_locales'];
const HOOK = 'Réserver le train pour Lyon';
const fr = n => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Copie de l'extension + plateau. Seul changement : la page du plateau peut afficher l'application du téléphone. */
function buildExtension() {
    const dir = path.join(WORK, 'ext');
    fs.rmSync(dir, { recursive: true, force: true });
    for (const f of EXT_FILES) fs.cpSync(path.join(TODO, f), path.join(dir, f), { recursive: true });
    copyStage(path.join(dir, 'stage'));
    const mf = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    mf.content_security_policy.extension_pages += `; frame-src 'self' ${PHONE}`;
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(mf, null, 2));
    return dir;
}

function demoTasks() {
    const day = (d, h) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
    const base = { done: false, deleted: false, description: '', subtasks: [], priority: 'none', recurrence: 'none' };
    return [
        { ...base, id: 'demo-sport', text: 'Séance de sport', recurrence: 'weekly', priority: 'medium', dueDate: day(1, 18), createdAt: 5, order: 0 },
        { ...base, id: 'demo-courses', text: 'Courses de la semaine', createdAt: 4, order: 1,
            subtasks: [{ text: 'Café', done: false, description: '' }, { text: 'Pâtes', done: true, description: '' }, { text: 'Lessive', done: false, description: '' }] },
        { ...base, id: 'demo-partiel', text: 'Réviser le partiel de réseaux', priority: 'high', dueDate: day(2, 14), createdAt: 3, order: 2 },
        { ...base, id: 'demo-garage', text: 'Appeler le garage', priority: 'low', dueDate: day(4, 10), createdAt: 2, order: 3 },
        { ...base, id: 'demo-loyer', text: 'Payer le loyer', recurrence: 'monthly', dueDate: day(10, 9), createdAt: 1, order: 4 },
    ];
}

(async () => {
    prepareServer();
    const account = { user: uniq('demo'), pass: 'Démo du portfolio 2026' };
    const extDir = buildExtension();
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-video-profile-'));
    const context = await chromium.launchPersistentContext(profile, {
        headless: false, locale: 'fr-FR', timezoneId: 'Europe/Paris',
        viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2,
        args: ['--headless=new', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--hide-scrollbars'],
    });
    // L'application refuse d'être affichée dans un cadre (frame-ancestors 'none') : levé pour le plateau seulement.
    await context.route(PHONE + '/app/**', async route => {
        const res = await route.fetch();
        const headers = res.headers();
        if (headers['content-security-policy']) headers['content-security-policy'] = headers['content-security-policy'].replace(/;?\s*frame-ancestors [^;]+/, '');
        await route.fulfill({ response: res, headers });
    });
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent('serviceworker');
    const EXT = `chrome-extension://${worker.url().split('/')[2]}`;

    // 1. Compte de démo créé depuis l'extension, avec les tâches de démo.
    const setup = await context.newPage();
    await setup.goto(EXT + '/popup.html');
    await setup.waitForSelector('#task-list');
    await setup.evaluate(t => new Promise(r => chrome.storage.local.set({ 'todo-list-tasks': t }, r)), demoTasks());
    await setup.reload(); await setup.waitForSelector('#task-list');
    await setup.click('#btn-settings');
    await setup.fill('#sync-server', SERVER);
    await setup.fill('#sync-username', account.user);
    await setup.fill('#sync-password', account.pass);
    await setup.click('.sync-details summary >> nth=0');
    await setup.fill('#sync-invite', invite());
    await setup.click('#sync-create');
    await expect(setup.locator('#sync-recovery-value')).toHaveText(/-/, { timeout: 20000 });
    await setup.click('#sync-recovery-done');
    await expect(setup.locator('#sync-state')).toContainText('Synchronisé', { timeout: 20000 });
    await setup.close();

    // 2. Plateau : la popup de l'extension et l'application du téléphone, côte à côte.
    const page = await context.newPage();
    debugPage = page;
    page.on('pageerror', e => console.log('  [plateau]', e.message));
    page.on('console', m => { if (/error|warn/i.test(m.type())) console.log('  [console]', m.type(), m.text().slice(0, 300)); });
    await page.goto(`${EXT}/stage/stage.html?popup=../popup.html&phone=${encodeURIComponent(PHONE + '/app/')}&icon=../icons/icon48.png`);
    await page.evaluate(() => S.ready());
    const S = (fn, ...a) => page.evaluate(([fn, a]) => window.S[fn](...a), [fn, a]);
    const P = page.frameLocator('#popup'), M = page.frameLocator('#phone-app');
    const popupFrame = () => page.frames().find(f => f.url().endsWith('/popup.html'));
    const phoneFrame = () => page.frames().find(f => f.url().startsWith(PHONE + '/app/'));
    await P.locator('#task-list').waitFor();
    await M.locator('#btn-settings').waitFor();

    // ---- Outils d'interaction : de VRAIS clics souris, envoyés à l'endroit exact où l'effet visuel s'affiche.
    // Position à l'écran = rectangle dans l'iframe × échelle du cadre (zoom de la caméra compris).
    const screenBox = async (frameSel, loc) => {
        const r = await loc.evaluate(e => {
            const b = e.getBoundingClientRect();
            const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            return { x: b.x, y: b.y, w: b.width, h: b.height, hit: !!hit && (hit === e || e.contains(hit)), inView: cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight };
        });
        const f = await page.evaluate(s => { const el = document.querySelector(s), b = el.getBoundingClientRect(); return { x: b.x, y: b.y, k: b.width / el.offsetWidth }; }, frameSel);
        const b = { x: f.x + r.x * f.k, y: f.y + r.y * f.k, width: r.w * f.k, height: r.h * f.k, hit: r.hit, inView: r.inView };
        return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    };
    /** Attend que l'élément ne bouge plus (animations, caméra) et vérifie qu'il est bien sous le point visé. */
    const stableBox = async (frameSel, loc, what) => {
        await loc.waitFor({ timeout: 15000 });
        let a = await screenBox(frameSel, loc);
        for (let i = 0; i < 30; i++) {
            await wait(80);
            const b = await screenBox(frameSel, loc);
            if (Math.abs(a.cx - b.cx) < 0.5 && Math.abs(a.cy - b.cy) < 0.5) {
                // Rien du plateau (titre, fenêtre Face ID…) ne doit se trouver entre le pointeur et l'application.
                const top = await page.evaluate(([x, y, s]) => document.elementFromPoint(x, y) === document.querySelector(s), [b.cx, b.cy, frameSel]);
                if (!top) throw new Error(`Clic intercepté par le plateau sur ${what || 'l\'élément'}`);
                if (!b.inView || !b.hit) throw new Error(`Clic impossible sur ${what || 'l\'élément'} : ${!b.inView ? 'hors de l\'écran' : 'caché par un autre élément'}`);
                if (b.cy > 925) throw new Error(`Action sous la bande des titres (${what}) : recadrer`);
                return b;
            }
            a = b;
        }
        throw new Error(`Élément jamais immobile : ${what}`);
    };
    // Préparation hors caméra : on peut faire défiler jusqu'à l'élément (jamais pendant le tournage).
    const realClick = async (frameSel, loc, what) => { await loc.evaluate(e => {
        // Défile seulement le document de l'iframe (scrollIntoView ferait aussi défiler le plateau).
        const r = e.getBoundingClientRect();
        if (r.top < 80 || r.bottom > innerHeight - 20) document.scrollingElement.scrollTop += r.top - innerHeight / 2;
    }); const b = await stableBox(frameSel, loc, what); await page.mouse.click(b.cx, b.cy); };
    const clickPC = async (loc, what) => {
        let b = await stableBox('#popup', loc, what);
        await S('cursorShow', true);
        await S('cursorTo', b.cx, b.cy);
        b = await stableBox('#popup', loc, what);
        await S('cursorTo', b.cx, b.cy, 120);
        await wait(80);
        await S('click', b.cx, b.cy);
        await page.mouse.click(b.cx, b.cy);
    };
    const tapPhone = async (loc, what) => {
        await S('cursorShow', false);
        const b = await stableBox('#phone-app', loc, what);
        await S('tap', b.cx, b.cy);
        await page.mouse.click(b.cx, b.cy);
    };
    const ring = async (frameSel, loc, pad) => { const b = await screenBox(frameSel, loc); await S('ring', b.x, b.y, b.width, b.height, pad); };
    const typeHuman = (text, delay = 40) => page.keyboard.type(text, { delay });
    /** Touche affichée à l'écran au moment où elle est pressée. */
    const pressKey = async (key, label) => { await S('key', label); await wait(180); await page.keyboard.press(key); };
    const camOn = async (rect, ms = 900, fill = 0.92) => S('zoom', await S('toWorld', rect), ms, fill);
    const frameRect = sel => S('rect', sel);

    // ---- Téléphone : connexion, Face ID (authentificateur virtuel avec PRF), une note verrouillée prête.
    const cdp = await context.newCDPSession(phoneFrame());
    await cdp.send('WebAuthn.enable', { enableUI: false });
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, hasPrf: true } });
    await realClick('#phone-app', M.locator('#btn-settings'));
    await M.locator('#sync-username').fill(account.user);
    await M.locator('#sync-password').fill(account.pass);
    await realClick('#phone-app', M.locator('#sync-login'));
    await expect(M.locator('#sync-state')).toContainText('Synchronisé', { timeout: 20000 });
    await realClick('#phone-app', M.locator('#settings-back'));

    await realClick('#phone-app', M.locator('#btn-notes'), 'Notes (téléphone)');
    if (await M.locator('.nf-row[data-filter="all"]').isVisible()) await realClick('#phone-app', M.locator('.nf-row[data-filter="all"]'));
    await realClick('#phone-app', M.locator('#notes-new'));
    await expect(M.locator('#ne-content')).toBeFocused();
    for (const [i, line] of ['Codes d’accès', 'Portail : 4821B', 'Wi-Fi invités : soleil-2026'].entries()) { if (i) await page.keyboard.press('Enter'); await page.keyboard.type(line); }
    await realClick('#phone-app', M.locator('#ne-lock'), 'verrou');
    await M.locator('#lock-new').fill('mot de passe des notes');
    await M.locator('#lock-confirm').fill('mot de passe des notes');
    await realClick('#phone-app', M.locator('#app-dialog [data-action="ok"]'));
    await realClick('#phone-app', M.locator('#app-dialog [data-action="yes"]'), 'proposition Face ID');
    await expect(M.locator('#ne-content')).toHaveCount(0, { timeout: 15000 });
    const bio = await phoneFrame().evaluate(() => TodoNoteLock.biometricMode());
    if (bio !== 'prf') throw new Error('Face ID non activé sur le téléphone : ' + bio);
    // Le plateau affiche la fenêtre Face ID pendant la vraie vérification (WebAuthn + PRF).
    await phoneFrame().evaluate(() => {
        const get = navigator.credentials.get.bind(navigator.credentials);
        navigator.credentials.get = async opts => {
            parent.postMessage({ faceid: 'start' }, '*');
            const started = Date.now();
            const res = await get(opts);
            await new Promise(r => setTimeout(r, Math.max(0, 1100 - (Date.now() - started))));
            parent.postMessage({ faceid: 'ok' }, '*');
            await new Promise(r => setTimeout(r, 350));
            return res;
        };
    });
    await realClick('#phone-app', M.locator('#btn-list'));

    for (const L of [P, M]) {
        await expect(L.locator('li.task', { hasText: 'Payer le loyer' })).toBeVisible({ timeout: 15000 });
        await L.locator('#sort-select').selectOption('newest');
    }
    // Cadrage : le formulaire en haut de la popup, la liste en haut du téléphone (sous l'en-tête collé).
    const scrollTo = (frame, sel, offset) => frame.evaluate(([s, o]) => {
        const el = document.querySelector(s);
        const scroller = document.scrollingElement;
        const top = Math.max(0, ...[...document.querySelectorAll('body *')]
            .filter(e => /sticky|fixed/.test(getComputedStyle(e).position) && e.getBoundingClientRect().top < 5 && e.offsetHeight < 200)
            .map(e => e.getBoundingClientRect().height));
        scroller.scrollTop = el.getBoundingClientRect().top + scroller.scrollTop - top - o;
    }, [sel, offset]);
    await scrollTo(popupFrame(), '#task-form', 10);
    await scrollTo(phoneFrame(), '#search-input', 14);
    await page.mouse.move(960, 1079);
    await wait(600);
    const wide = { pop: await frameRect('#popup'), phone: await frameRect('#phone'), screen: await frameRect('.phone-screen') };

    if (LOOK && process.env.DEBUG_FACEID) {
        await realClick('#phone-app', M.locator('#btn-notes'));
        await realClick('#phone-app', M.locator('.note-card', { hasText: 'Codes d’accès' }));
        await wait(4000);
        console.log('contenu :', await M.locator('#ne-content').count() ? await M.locator('#ne-content').innerText() : '(fermée)');
        console.log('faceid :', await page.evaluate(() => document.getElementById('faceid').className));
        await page.screenshot({ path: path.join(WORK, 'faceid.png') });
        await context.close(); return;
    }
    if (LOOK) {
        await S('curtain', false);
        await S('caption', 'Une tâche ajoutée sur le PC…', 'Extension Chrome / Edge + iPhone');
        fs.mkdirSync(WORK, { recursive: true });
        await page.screenshot({ path: path.join(WORK, 'look.png') });
        console.log('Capture :', path.join(WORK, 'look.png'));
        await context.close(); return;
    }

    // Mesure réelle du délai PC → iPhone : heure de l'envoi dans la popup, heure d'apparition sur le téléphone.
    await popupFrame().evaluate(() => document.getElementById('task-form').addEventListener('submit', () => { window.__sent = Date.now(); }, true));
    await phoneFrame().evaluate(text => {
        new MutationObserver((_, obs) => {
            const hit = [...document.querySelectorAll('#task-list .task-text-content')].some(e => e.textContent === text);
            if (hit) { window.__seen = Date.now(); obs.disconnect(); }
        }).observe(document.getElementById('task-list'), { childList: true, subtree: true });
    }, HOOK);

    const rec = await recorder(page, path.join(WORK, 'frames'));
    await rec.start();
    const t0 = Date.now();
    let posterAt = 7;
    console.log('Tournage…');

    // ---- 1. Accroche : gros plan sur le formulaire, plan large quand la tâche part vers l'iPhone.
    await S('zoom', { x: wide.pop.x, y: wide.pop.y, w: wide.pop.w, h: 300 }, 1, 0.92);
    await S('curtain', false);
    await S('caption', 'Une tâche ajoutée sur le PC…', 'Extension Chrome / Edge + iPhone');
    await clickPC(P.locator('#task-input'), 'champ Nouvelle tâche');
    await typeHuman(HOOK, 38);
    await wait(200);
    await pressKey('Enter', 'Entrée ↵');
    // La popup ne se redessine pas pendant une saisie (voulu) : on quitte le champ pour qu'elle suive le téléphone.
    await P.locator('#task-input').evaluate(e => e.blur());
    await S('cursorShow', false);
    const zoomOut = S('zoom', null, 850);
    const phoneRow = M.locator('li.task', { hasText: HOOK });
    await phoneRow.waitFor({ timeout: 15000 });
    await zoomOut;
    const latency = ((await phoneFrame().evaluate(() => window.__seen)) - (await popupFrame().evaluate(() => window.__sent))) / 1000;
    console.log(`  délai PC → iPhone mesuré : ${latency} s`);
    await ring('#phone-app', phoneRow, 4);
    await S('caption', '… <em>déjà sur l’iPhone.</em>', `synchronisé en ${fr(latency)} s · chiffré de bout en bout`);
    posterAt = (Date.now() - t0) / 1000 + 0.5;
    await wait(1700);

    // ---- 2. Le problème : la caméra entre dans la tâche du téléphone, qui devient la carte.
    let r = await screenBox('#phone-app', phoneRow);
    await camOn({ x: r.x, y: r.y, w: r.width, h: r.height }, 650, 0.8);
    r = await screenBox('#phone-app', phoneRow);
    await S('caption', null);
    await S('card', `<p class="c-kicker">Le problème</p>
        <h2 class="c-title">Synchronisé <em>ou</em> privé :<br>il fallait choisir.</h2>
        <p class="c-sub">Les applis de tâches restent sur un seul appareil, ou gardent vos listes en clair chez un tiers. Celle-ci fait les deux.</p>`,
        'blue', { x: r.x, y: r.y, w: r.width, h: r.height });
    // Derrière la carte, la caméra se place déjà sur la séance de sport du téléphone.
    await S('zoom', null, 1);
    const sp = await screenBox('#phone-app', M.locator('li.task[data-task-id="demo-sport"]'));
    await S('zoom', { x: wide.screen.x, y: sp.y - 170, w: wide.screen.w, h: 520 }, 1, 0.96);
    await wait(2100);
    const sportRow = await screenBox('#phone-app', M.locator('li.task[data-task-id="demo-sport"]'));
    await S('cardOff', { x: sportRow.x, y: sportRow.y, w: sportRow.width, h: sportRow.height });

    // ---- 3. Récurrence : cochée sur l'iPhone, la caméra file vers le PC.
    await S('caption', 'Cochée sur l’iPhone…', 'Tâches récurrentes');
    await tapPhone(M.locator('li.task[data-task-id="demo-sport"] > input[type=checkbox]'), 'case Séance de sport');
    await P.locator('li.task[data-task-id="demo-sport"]').waitFor({ state: 'detached', timeout: 15000 });
    await wait(700);
    const pcSport = P.locator('li.task', { hasText: 'Séance de sport' });
    r = await screenBox('#popup', pcSport);
    await camOn({ x: r.x, y: r.y - 90, w: r.width, h: r.height + 180 }, 950, 0.9);
    await ring('#popup', pcSport, 4);
    await S('caption', '… et la <em>séance suivante</em> déjà planifiée sur le PC.', 'Tâches récurrentes');
    await wait(1900);

    // ---- 4. Calendrier : les deux appareils basculent ensemble.
    await S('zoom', null, 800);
    await S('caption', 'Chaque échéance arrive dans le <em>calendrier</em>.', 'Calendrier');
    await clickPC(P.locator('#btn-calendar'), 'onglet Calendrier (PC)');
    // Le calendrier reprend la position de défilement de la liste : on le recale sur aujourd'hui.
    await P.locator('#calendar-today').evaluate(e => e.click());
    await tapPhone(M.locator('#btn-calendar'), 'onglet Calendrier (téléphone)');
    await M.locator('#calendar-today').evaluate(e => e.click());
    await wait(500);
    await S('zoom', wide.pop, 900, 0.98);
    await wait(1500);

    // ---- 5. Notes : écrite sur le PC (liste de contrôle, calcul automatique), ouverte sur l'iPhone.
    await S('zoom', null, 800);
    await S('caption', 'Des notes avec listes et <em>calculs automatiques</em>…', 'Notes');
    await tapPhone(M.locator('#btn-notes'), 'onglet Notes (téléphone)');
    if (await M.locator('.nf-row[data-filter="all"]').isVisible()) await tapPhone(M.locator('.nf-row[data-filter="all"]'));
    await clickPC(P.locator('#btn-notes'), 'onglet Notes (PC)');
    await wait(250);
    await clickPC(P.locator('#notes-new'), 'Nouvelle note');
    await expect(P.locator('#ne-content')).toBeFocused();
    await S('zoom', wide.pop, 800, 0.98);
    await typeHuman('Cadeaux de Noël', 40);
    await page.keyboard.press('Enter');
    await clickPC(P.locator('#ne-checklist'), 'bouton Liste de contrôle');
    for (const item of ['Livre de cuisine', 'Écharpe', 'Jeu de société']) { await typeHuman(item, 36); await page.keyboard.press('Enter'); }
    await page.keyboard.press('Enter');
    await typeHuman('Budget : 25 + 18 + 32 =', 45);
    const hint = P.locator('#ne-content .math-hint');
    await expect(hint).toHaveText(' 75');
    await ring('#popup', hint, 6);
    await wait(900);
    await pressKey('Tab', 'Tab ⇥');
    await wait(600);
    await S('cursorShow', false);
    await S('zoom', null, 800);
    const card = M.locator('.note-card', { hasText: 'Cadeaux de Noël' });
    await tapPhone(card, 'note Cadeaux de Noël (téléphone)');
    const phoneNote = M.locator('#ne-content');
    await expect(phoneNote).toContainText('75', { timeout: 15000 });
    await ring('#phone-app', phoneNote, 2);
    await S('caption', '… écrites sur le PC, <em>ouvertes sur l’iPhone.</em>', 'Notes');
    await wait(1800);

    // ---- 6. Face ID : une note verrouillée s'ouvre d'un regard.
    await S('caption', 'Une note verrouillée ? <em>Face ID</em> suffit.', 'Notes verrouillées');
    await S('zoom', wide.phone, 900, 1);
    await tapPhone(M.locator('#ne-back'), 'retour aux notes');
    const locked = M.locator('.note-card', { hasText: 'Codes d’accès' });
    await wait(400);
    await tapPhone(locked, 'note verrouillée');
    await expect(M.locator('#ne-content')).toContainText('4821B', { timeout: 15000 });
    await wait(300);
    await ring('#phone-app', M.locator('#ne-content'), 2);
    await wait(1600);

    // ---- 7. Preuve : la caméra entre dans l'écran du téléphone, qui devient la carte.
    const hookId = await popupFrame().evaluate(t => tasks.find(x => x.text === t).id, HOOK);
    const [, , payload] = sql(`SELECT id, rev, payload FROM records WHERE id = '${hookId.replace(/[^\w-]/g, '')}'`).split('\t');
    const scr = await frameRect('.phone-screen');
    await S('caption', null);
    await S('card', `<p class="c-kicker">Sous le capot · chiffrement de bout en bout</p>
        <div class="steps">
            <div class="step s1"><span class="n">1</span><div><h3>Vous écrivez</h3><div class="field"><span id="plain"></span></div></div></div>
            <div class="step s2"><span class="n">2</span><div><h3>Chiffré sur votre appareil <small>AES-256-GCM</small></h3><div class="blob" id="blob"></div></div></div>
            <div class="step s3"><span class="n">3</span><div><h3>Le serveur ne reçoit et ne garde que ce bloc</h3><p class="p-foot" style="margin-top:0">La clé ne quitte jamais le PC ni le téléphone : <b>même l’hébergeur ne peut rien lire.</b></p></div></div>
        </div>`, '', { ...scr, round: 46 });
    await S('stepOn', '.s1');
    await S('typeInto', '#plain', HOOK, 22);
    await wait(500);
    await S('stepOn', '.s2');
    await S('encrypt', '#blob', HOOK, payload.slice(0, 236) + '…', 1800);
    await wait(500);
    await S('stepOn', '.s3');
    await wait(2200);

    // ---- 8. Fin : le bloc chiffré s'ouvre sur la carte de fin.
    const blob = await frameRect('#blob');
    await S('card', `<p class="c-kicker">To-Do List · v2.5.2 en production</p>
        <h2 class="c-title">Vos tâches partout.<br><em>Lisibles par vous seul.</em></h2>
        <div class="end-stats">
            <div><b>AES-256</b><span>chiffrement de bout en bout, sur l’appareil</span></div>
            <div><b>169</b><span>tests automatisés à chaque modification</span></div>
            <div><b>${fr(latency)} s</b><span>du PC à l’iPhone, mesuré pendant ce tournage</span></div>
        </div>
        <div class="end-foot"><span>mathis-bernarde.fr</span><span class="cta">Démo complète sur demande</span></div>`, 'blue', blob);
    await wait(3600);

    await rec.stop(0.5);
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
    console.log('Montage…');
    encode(path.join(WORK, 'frames'), path.join(OUT, OUT_NAME), { posterAt });
})().catch(async e => {
    console.error(e);
    if (debugPage) await debugPage.screenshot({ path: path.join(WORK, 'echec.png') }).catch(() => {});
    console.error('Capture de l\'échec :', path.join(WORK, 'echec.png'));
    process.exit(1);
});
