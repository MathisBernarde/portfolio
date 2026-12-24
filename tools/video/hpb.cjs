// Vidéo du projet HPB : le vrai intranet (copie locale, données de démonstration inventées) et le vrai bot,
// sur un serveur Discord de TEST sans aucun membre réel. Rien ne touche au site ni au serveur Discord en production.
//
//   node tools/video/hpb.cjs [--look] [--out=hpb]
//
// Prérequis (hors dépôt, dossier HPB_DEMO, par défaut ../hpb-demo à côté du portfolio) :
//   docker compose up -d (site local + base jetable), node peupler.cjs puis peupler-2.cjs (données de démo),
//   python lancer.py hpb_bot (bot de démo), profil-tournage/ connecté à Discord par Mathis lui-même,
//   plateau.json (adresse du site, mot de passe de démo, identifiants du serveur et des salons de test).
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const { recorder, encode, wait } = require('./lib.cjs');

const DEMO = process.env.HPB_DEMO || path.resolve(__dirname, '..', '..', '..', 'hpb-demo');
const CFG = JSON.parse(fs.readFileSync(path.join(DEMO, 'plateau.json'), 'utf8'));
const { chromium, expect } = require(path.resolve(__dirname, '..', '..', '..', 'to-do-list-extention', 'node_modules', '@playwright', 'test'));
const SITE = CFG.site;
const OUT = path.resolve(__dirname, '..', '..', 'assets', 'videos');
const WORK = path.join(os.tmpdir(), 'folio-video-hpb');
const LOOK = process.argv.includes('--look');
const OUT_NAME = (process.argv.find(a => a.startsWith('--out=')) || '--out=hpb').slice(6).replace(/[^\w-]/g, '');
const STAGE = path.join(__dirname, 'stage');
const FONTS = path.resolve(__dirname, '..', '..', 'assets', 'fonts');
const DISCORD = id => `https://discord.com/channels/${CFG.discordServeur}/${id}`;
let debugPage = null;

const sql = q => execFileSync('docker', ['compose', 'exec', '-T', 'db', 'mariadb', '-uhpb', '-pdemo-locale', 'hpb', '-N', '-e', q],
    { cwd: DEMO, encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' } }).trim();

/** Heure des relevés du bot (toutes les 10 s), notée par le lanceur de démo dans releves.log : pour envoyer juste avant un relevé. */
function watchBotPolls() {
    const file = path.join(DEMO, 'releves.log');
    return {
        stop() {},
        msToNextPoll() {
            const times = fs.readFileSync(file, 'utf8').trim().split('\n').map(Number).filter(Boolean);
            // Repère : le dernier relevé espacé de 10 s du précédent (le bot fait parfois un relevé de plus, hors cadence).
            let i = times.length - 1;
            while (i > 0 && Math.abs(times[i] - times[i - 1] - 10) > 0.3) i--;
            const last = times[i] * 1000, now = Date.now();
            let next = last + 10000;
            while (next <= now + 200) next += 10000;
            return next - now;
        },
    };
}

/** Remet la démo dans son état de départ (base locale jetable et salon de test seulement) : on peut retourner autant de fois que nécessaire. */
function resetDemo() {
    sql(`DELETE v FROM poll_voters v JOIN users u ON u.id = v.user_id WHERE u.login_name = 'tony';
        DELETE a FROM audit_log a JOIN stock_movements m ON a.entity_type = 'stock_movement' AND a.entity_id = m.id WHERE m.comment = 'Arrivage du port';
        DELETE FROM stock_movements WHERE comment = 'Arrivage du port';
        DELETE FROM notifications WHERE created_at > (SELECT MIN(created_at) + INTERVAL 1 HOUR FROM users);
        DELETE FROM audit_log WHERE action_type = 'auth.login';
        UPDATE poll_options SET anonymous_votes = CASE label WHEN 'Garage d''El Burro' THEN 2 WHEN 'Entrepôt du port' THEN 1 WHEN 'On reste à Grove Street' THEN 1 ELSE anonymous_votes END;`);
    // Le message du vote sur Discord est réécrit par le bot (même événement que quand un vote change), pour afficher le bon nombre de votants.
    sql(`INSERT INTO outbox_events (event_type, entity_type, entity_id, payload_json) SELECT 'poll.changed', 'poll', id, '{}' FROM polls WHERE question LIKE 'Nouveau QG%'`);
    execFileSync(path.join(DEMO, 'venv', 'Scripts', 'python.exe'), ['lancer.py', 'outils.vider', 'a-verifier'], { cwd: DEMO, stdio: 'ignore', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
}

/**
 * Raccordement à la fenêtre Discord par le protocole du navigateur, au plus simple : capture d'image, taille d'affichage,
 * recherche d'éléments (XPath, domaine DOM), clics souris. Jamais de script exécuté dans la page, jamais de rechargement :
 * Discord détecte les outils d'automatisation habituels (et déconnecte le compte), pas ces commandes-là.
 */
async function rawDiscord(port) {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const t = targets.find(x => x.type === 'page' && x.url.startsWith('https://discord.com/'));
    if (!t) throw new Error('Aucun onglet Discord ouvert dans la fenêtre de tournage (port ' + port + ')');
    if (/\/login/.test(t.url)) throw new Error('Discord n\'est plus connecté : Mathis doit se reconnecter dans la fenêtre Edge');
    // Fenêtre réduite : Windows ne la dessine plus. On la rouvre (état normal) par le canal du navigateur.
    {
        const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
        const bw = new WebSocket(version.webSocketDebuggerUrl);
        await new Promise((res, rej) => { bw.onopen = res; bw.onerror = rej; });
        const call = (n, method, params) => new Promise(res => { bw.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === n) { bw.removeEventListener('message', h); res(m.result || {}); } }); bw.send(JSON.stringify({ id: n, method, params })); });
        const { windowId } = await call(1, 'Browser.getWindowForTarget', { targetId: t.id });
        if (windowId) await call(2, 'Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
        bw.close();
    }
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const waiting = new Map(), listeners = {};
    ws.onmessage = ev => {
        const m = JSON.parse(ev.data);
        if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
        else if (m.method && listeners[m.method]) listeners[m.method](m.params);
    };
    const send = (method, params = {}) => new Promise((res, rej) => { const n = ++id; waiting.set(n, { res, rej }); ws.send(JSON.stringify({ id: n, method, params })); });
    const on = (method, fn) => { listeners[method] = fn; };
    /** Nœuds trouvés par une expression XPath, dans l'ordre du document. */
    const find = async xpath => {
        await send('DOM.getDocument', { depth: 0 });
        const { searchId, resultCount } = await send('DOM.performSearch', { query: xpath });
        const ids = resultCount ? (await send('DOM.getSearchResults', { searchId, fromIndex: 0, toIndex: resultCount })).nodeIds : [];
        await send('DOM.discardSearchResults', { searchId }).catch(() => {});
        return ids;
    };
    const boxOf = async nodeId => {
        const { model } = await send('DOM.getBoxModel', { nodeId });
        const q = model.border; const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
        return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    };
    /** Équivalent minimal d'un « locator » : le dernier élément qui correspond. */
    const x = xpath => ({
        xpath,
        async boundingBox() { const ids = await find(xpath); if (!ids.length) throw new Error('Discord : introuvable ' + xpath); return boxOf(ids[ids.length - 1]); },
        async count() { return (await find(xpath)).length; },
        async waitFor({ timeout = 20000 } = {}) {
            const end = Date.now() + timeout;
            while (Date.now() < end) { if ((await find(xpath)).length) return; await wait(250); }
            throw new Error('Discord : jamais apparu ' + xpath);
        },
    });
    const click = async (cx, cy) => {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
        await wait(60);
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
        await wait(70);
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
    };
    await send('Page.enable');
    await send('DOM.enable');
    await send('CSS.enable');
    const { frameTree } = await send('Page.getFrameTree');
    /** Règle de style ajoutée par le protocole (sans script) : flou du pseudo Discord du compte de démo. */
    const addCss = async rule => {
        const { styleSheetId } = await send('CSS.createStyleSheet', { frameId: frameTree.frame.id });
        await send('CSS.addRule', { styleSheetId, ruleText: rule, location: { startLine: 0, startColumn: 0, endLine: 0, endColumn: 0 } });
    };
    return { send, on, x, click, addCss, close: () => ws.close() };
}

(async () => {
    resetDemo();
    // Plateau : navigateur sans fenêtre, sans aucune session Discord.
    const stageBrowser = await chromium.launch({ headless: true, args: ['--hide-scrollbars'] });
    const context = await stageBrowser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris', viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
    // Discord : la fenêtre Edge que Mathis garde ouverte, déjà connectée (lancée une fois avec --remote-debugging-port=9333).
    // On s'y raccorde sans jamais la relancer ni la fermer : la session reste ouverte d'un tournage à l'autre.
    // NO_DISCORD=1 : aperçu du plateau sans toucher à la fenêtre Discord.
    const D = process.env.NO_DISCORD ? null : await rawDiscord(9333);
    // Le site refuse d'être affiché dans un cadre : levé pour le plateau seulement.
    const unframe = h => {
        delete h['x-frame-options'];
        if (h['content-security-policy']) h['content-security-policy'] = h['content-security-policy'].replace(/frame-ancestors[^;]*;?/g, '');
        return h;
    };
    // Une session par fenêtre du site (cadres « a » et « c ») : deux comptes connectés en même temps sur la même adresse.
    const sessions = { a: '', c: '' };
    await context.route(SITE + '/**', async route => {
        const req = route.request();
        let name = '';
        try { name = req.frame().name(); } catch (_) { /* requête sans cadre */ }
        const own = Object.prototype.hasOwnProperty.call(sessions, name);
        const headers = { ...req.headers() };
        // Cookie toujours explicite : sinon la réserve commune du contexte ajouterait la session d'une autre fenêtre.
        if (own) headers.cookie = sessions[name] ? 'HPBSESSID=' + sessions[name] : 'hpb-plateau=1';
        const res = await route.fetch({ headers, maxRedirects: 0 });
        await context.clearCookies().catch(() => {});
        const h = unframe(res.headers());
        if (own) {
            for (const { name: n, value } of res.headersArray()) {
                const m = n.toLowerCase() === 'set-cookie' && /HPBSESSID=([^;]*)/.exec(value);
                if (m) sessions[name] = m[1];
            }
            delete h['set-cookie'];
        }
        if (process.env.DEBUG_ROUTE && req.resourceType() === 'document') console.log('  [route]', name, req.url(), res.status(), Object.keys(h).filter(k => /frame|security/.test(k)));
        await route.fulfill({ response: res, headers: h });
    });
    // Connexion perdue : on s'arrête, on ne tente jamais de se connecter à la place de Mathis.
    // Le plateau est servi depuis l'adresse du site (même origine que les cadres du site).
    await context.route(SITE + '/__plateau/**', route => {
        const file = decodeURIComponent(new URL(route.request().url()).pathname.replace('/__plateau/', ''));
        const src = file.startsWith('fonts/') ? path.join(FONTS, path.basename(file)) : path.join(STAGE, path.basename(file));
        const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2' }[path.extname(src)];
        route.fulfill({ path: src, contentType: type });
    });
    for (const f of ['archivo-latin.woff2', 'geist-latin.woff2', 'geist-mono-latin.woff2']) if (!fs.existsSync(path.join(FONTS, f))) throw new Error('Police absente : ' + f);

    const page = await context.newPage();
    debugPage = page;
    page.on('pageerror', e => console.log('  [plateau]', e.message));
    await page.goto(SITE + '/__plateau/duo.html');
    await page.evaluate(() => S.ready());
    const S = (fn, ...a) => page.evaluate(([fn, a]) => window.S[fn](...a), [fn, a]);
    const frameOf = name => page.frames().find(f => f.name() === name);
    const A = page.frameLocator('#frame-a'), C = page.frameLocator('#frame-c');
    // Discord tourne dans son propre onglet (il refuse les cadres), recopié dans la fenêtre B image par image.
    const B = D ? { locator: () => { throw new Error('utiliser B.x(xpath)'); }, x: D.x } : null;
    const dcdp = D || { send: async () => {}, on() {} };
    let DW = 1600, cropX = 312; // largeur rendue de Discord, et partie masquée à gauche (listes des serveurs et des salons), mesurée plus bas
    let cropA = 0; // fenêtre du site : largeur de la navigation masquée à gauche (scènes 1 et 2)
    await dcdp.send('Emulation.setDeviceMetricsOverride', { width: DW, height: 760, deviceScaleFactor: 1.5, mobile: false });
    const releaseDiscord = () => dcdp.send('Emulation.clearDeviceMetricsOverride').catch(() => {});
    global.releaseDiscord = releaseDiscord;
    let pending = null, pushing = false;
    const onMirror = async ({ data, sessionId }) => {
        dcdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
        pending = data;
        if (pushing) return;
        pushing = true;
        while (pending) { const d = pending; pending = null; await page.evaluate(x => { document.getElementById('mirror-b').src = 'data:image/jpeg;base64,' + x; }, d).catch(() => {}); }
        pushing = false;
    };
    // Une fenêtre cachée derrière une autre n'est plus dessinée par Windows : on la met au premier plan, et on vérifie qu'elle envoie des images.
    let mirrorFrames = 0;
    if (D) D.on('Page.screencastFrame', p => { mirrorFrames++; onMirror(p); });
    await dcdp.send('Page.bringToFront');
    await dcdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 2600, maxHeight: 1200, everyNthFrame: 1 });
    /** Change de salon comme un membre : clic sur le salon dans la liste (hors cadre dans la vidéo), sans recharger. */
    const openChannel = async channelId => {
        const link = D.x(`//a[contains(@href, '/channels/${CFG.discordServeur}/${channelId}')]`);
        await link.waitFor({ timeout: 15000 });
        const b = await link.boundingBox();
        await D.click(b.x + b.width / 2, b.y + b.height / 2);
        await D.x(`//*[contains(@class, 'chatContent')]`).waitFor({ timeout: 15000 });
        await wait(800);
    };
    /** Ferme les réponses « Toi seul(e) peux voir » des prises précédentes (Discord les garde jusqu'au rechargement). */
    const dismissEphemeral = async () => {
        for (let i = 0; i < 20; i++) {
            const l = D.x(`//*[text()='Rejeter le message']`);
            if (!(await l.count())) return;
            const b = await l.boundingBox();
            await D.click(b.x + b.width / 2, b.y + b.height / 2);
            await wait(400);
        }
    };
    const discordBox = async loc => {
        const r = await loc.boundingBox();
        const f = await page.evaluate(() => { const el = document.getElementById('mirror-b'), b = el.getBoundingClientRect(); return { x: b.x, y: b.y, k: b.width / el.offsetWidth }; });
        const hit = true;
        const b = { x: f.x + r.x * f.k, y: f.y + r.y * f.k, width: r.width * f.k, height: r.height * f.k, hit: hit && r.x >= cropX, local: { x: r.x + r.width / 2, y: r.y + r.height / 2 } };
        return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 };
    };

    // ---- Outils : vrais clics souris, au point exact où l'effet s'affiche (voir docs/VIDEOS.md, section 8).
    const screenBox = async (frameSel, loc) => {
        if (frameSel === 'discord') return discordBox(loc);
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
                const visible = await page.evaluate(([x, y, s]) => { const el = document.elementFromPoint(x, y); return !!el && el === document.querySelector(s); }, [b.cx, b.cy, frameSel === 'discord' ? '#mirror-b' : frameSel]);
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
        let b = await stableBox(frameSel, loc, what);
        await S('cursorShow', true);
        await S('cursorTo', b.cx, b.cy);
        b = await stableBox(frameSel, loc, what);
        await S('cursorTo', b.cx, b.cy, 120);
        await wait(80);
        await S('click', b.cx, b.cy);
        if (frameSel === 'discord') await D.click(b.local.x, b.local.y); else await page.mouse.click(b.cx, b.cy);
    };
    const quietClick = async (frameSel, loc, what) => { const b = await stableBox(frameSel, loc, what); await page.mouse.click(b.cx, b.cy); };
    const ring = async (frameSel, loc, pad = 6) => { const b = await screenBox(frameSel, loc); await S('ring', b.x, b.y, b.width, b.height, pad); };
    const camOn = async (rect, ms = 900, fill = 0.92) => S('zoom', await S('toWorld', rect), ms, fill);
    const boxRect = b => ({ x: b.x, y: b.y, w: b.width, h: b.height });
    const typeHuman = (text, delay = 38) => page.keyboard.type(text, { delay });
    const scrollFrame = (name, sel, offset = 20) => frameOf(name).evaluate(([s, o]) => {
        const el = document.querySelector(s); const sc = document.scrollingElement;
        sc.scrollTop = el.getBoundingClientRect().top + sc.scrollTop - o;
    }, [sel, offset]);

    // ---- Préparation hors caméra (rideau noir).
    const loginFrame = async (name, L, login) => {
        await frameOf(name).goto(SITE + '/connexion');
        await L.locator('#login_name').fill(login);
        await L.locator('#password').fill(CFG.motDePasse);
        await L.locator('#password').press('Enter'); // hors caméra, fenêtre parfois masquée : validation au clavier
        await L.locator('.app-shell').waitFor({ timeout: 15000 });
        await frameOf(name).evaluate(() => { try { sessionStorage.setItem('hpb-discord-plus-tard', '1'); } catch (_) {} });
    };
    // Le pseudo Discord du compte de démonstration est flouté (seul le personnage du site, Tony Vega, apparaît en clair).
    const hideDiscordNames = async () => {};
    if (D) {
        await D.addCss('span[class*="mention"], [class*="repliedMessage"] [class*="username"], [class*="repliedTextPreview"], [class*="panels"] { filter: blur(7px) !important; }');
        await D.addCss('[class*="newMessagesBar"], [class*="divider"][class*="isUnread"] { display: none !important; }');
        await openChannel(CFG.salonAVerifier);
        await dismissEphemeral();
    }
    // Recadrage de Discord : on garde la colonne du salon seule, en 1280 px de large comme le site.
    if (D) cropX = Math.round((await D.x(`//*[contains(@class, 'chatContent')]`).boundingBox()).x);
    DW = 1280 + cropX;
    await dcdp.send('Emulation.setDeviceMetricsOverride', { width: DW, height: 760, deviceScaleFactor: 1.5, mobile: false });
    await S('content', 'a', 1280, 760);
    await S('content', 'b', 1280, 760, cropX);
    await S('content', 'c', 760, 700);
    await S('place', 'a', 'solo', 0);
    await S('place', 'b', 'offR', 0);
    await S('place', 'c', 'offR', 0);
    const label = (kind, who, extra = '') => `<span class="tag ${kind}">${kind === 'site' ? 'Site HPB' : 'Discord'}</span>${who}<small>${extra}</small>`;
    await S('who', 'a', label('site', 'Rico Banks', 'grade Gangster'));
    await S('who', 'b', label('discord', 'Tony Vega', 'grade Lead · salon #a-verifier'));
    await S('who', 'c', label('site', 'Tony Vega', 'grade Lead'));
    await loginFrame('a', A, 'rico');
    await frameOf('a').goto(SITE + '/stocks/nouveau');
    await A.locator('#movement_type').waitFor();
    // Site : la colonne de navigation est coupée à gauche (comme les listes de Discord), pour qu'aucun cadrage ne la montre à moitié.
    cropA = Math.round(await A.locator('.app-sidebar').evaluate(e => e.getBoundingClientRect().width));
    await S('content', 'a', 1280, 760, cropA);
    await wait(300);
    const sideNow = Math.round(await A.locator('.app-sidebar').evaluate(e => e.getBoundingClientRect().width));
    if (sideNow !== cropA) throw new Error(`Largeur de la navigation instable : ${cropA} puis ${sideNow}`);
    await loginFrame('c', C, 'tony');
    await frameOf('c').goto(SITE + '/carte?zone=1');
    await C.locator('.leaflet-container').waitFor();
    await wait(1500);
    const polls = watchBotPolls();
    await wait(2500);

    if (D) {
        for (let i = 0; i < 30 && mirrorFrames === 0; i++) await wait(200);
        if (mirrorFrames === 0) throw new Error('La fenêtre Discord n\'envoie aucune image (réduite ou cachée) : la laisser visible');
    }
    if (LOOK) {
        await S('curtain', false);
        await S('caption', 'Déclaré sur le site…', 'Site ⇄ Discord');
        fs.mkdirSync(WORK, { recursive: true });
        console.log(await page.evaluate(() => ['win-a', 'win-b', 'win-c', 'caption', 'world'].map(id => { const b = document.getElementById(id).getBoundingClientRect(); return id + ' ' + [b.x, b.y, b.width, b.height].map(Math.round).join(','); }).join(' | ') + ' · vue ' + innerWidth + 'x' + innerHeight));
        await page.screenshot({ path: path.join(WORK, 'look.png') });
        console.log('Capture :', path.join(WORK, 'look.png'));
        polls.stop(); await releaseDiscord(); await stageBrowser.close(); process.exit(0);
    }

    // Le bot relève le site toutes les 10 s : on ouvre le rideau pour que l'envoi tombe juste avant un relevé
    // (durée de saisie mesurée à la prise précédente), plutôt que de faire attendre la vidéo.
    const timingFile = path.join(WORK, 'duree-saisie.json');
    const formMs = fs.existsSync(timingFile) ? JSON.parse(fs.readFileSync(timingFile, 'utf8')).ms : 9000;
    await wait(((polls.msToNextPoll() - formMs - 1100) % 10000 + 20000) % 10000);
    const rec = await recorder(page, path.join(WORK, 'frames'));

    await rec.start();
    const t0 = Date.now();
    let posterAt = 8;
    console.log('Tournage…');
    const step = n => console.log('  étape :', n);
    // Rectangle d'un élément dans la page d'un cadre (pour la caméra intérieure de sa fenêtre).
    const inPage = loc => loc.evaluate(e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; });
    const inA = async loc => { const r = await inPage(loc); return { ...r, x: r.x - cropA }; }; // fenêtre du site, navigation coupée
    const inDiscord = async loc => { const b = await loc.boundingBox(); return { x: b.x - cropX, y: b.y, w: b.width, h: b.height }; };
    const msgWith = text => B.x(`//li[starts-with(@id, 'chat-messages-')]${text ? `[contains(., '${text}')]` : ''}`);
    const button = text => B.x(`//button[contains(., '${text}')]`);
    const pad = (r, px, py = px) => ({ x: r.x - px, y: r.y - py, w: r.w + 2 * px, h: r.h + 2 * py });

    // ---- 1. Accroche, en trois temps, une application à la fois.
    step('1');
    const formEl = A.locator('form[action="/stocks/mouvements"]');
    {   // Cadre de départ : du titre de la page jusqu'au bouton, rien de coupé en haut.
        const f = await inA(formEl), h = await inA(A.locator('.page-heading').first());
        await S('punch', 'a', { x: f.x - 24, y: h.y - 24, w: f.w + 48, h: f.y + f.h + 24 - (h.y - 24) }, 1, 0.98);
    }
    await S('curtain', false);
    await S('caption', 'Rico déclare un dépôt <em>pour Tony</em>, sur le site.', '1 · Sur le site');
    const sel = async (id, label) => { await click('#frame-a', A.locator(id), id); await A.locator(id).selectOption({ label }); await wait(150); };
    await sel('#item_id', 'Métal (unité)');
    await click('#frame-a', A.locator('#quantity'), 'quantité');
    await typeHuman('120');
    await sel('#to_house_id', 'Entrepôt de Grove Street');
    await sel('#member_user_id', 'Tony Vega');
    await click('#frame-a', A.locator('#comment'), 'commentaire');
    await typeHuman('Arrivage du port', 34);
    // Le curseur se pose sur « Enregistrer », puis le clic part 0,5 s avant le relevé suivant du bot.
    const submitBtn = A.locator('form[action="/stocks/mouvements"] button[type=submit]');
    const sb = await stableBox('#frame-a', submitBtn, 'Enregistrer');
    await S('cursorShow', true);
    await S('cursorTo', sb.cx, sb.cy);
    fs.writeFileSync(timingFile, JSON.stringify({ ms: Date.now() - t0 }));
    const toPoll = polls.msToNextPoll();
    console.log(`  relevé suivant dans ${toPoll} ms (saisie ${Date.now() - t0} ms, prévue ${formMs} ms)`);
    if (toPoll > 500 && toPoll < 4500) await wait(toPoll - 500);
    const submittedAt = Date.now();
    await S('click', sb.cx, sb.cy);
    await page.mouse.click(sb.cx, sb.cy);
    const pendingRow = A.locator('tr.row--pending').first();
    await pendingRow.waitFor({ timeout: 15000 });
    await S('cursorShow', false);
    await S('punch', 'a', pad(await inA(A.locator('table').first()), 20, 40), 800, 0.96);
    await ring('#frame-a', pendingRow, 4);
    await S('caption', 'Le dépôt attend la réponse de Tony.', '1 · Sur le site');
    // La fenêtre Discord arrive (le site glisse hors champ) : on voit le bot poster le message.
    const yes = button('est vrai');
    // On ne passe sur Discord qu'une fois le message du bot posté : jamais de salon vide à l'écran.
    const shown = Date.now();
    await yes.waitFor({ timeout: 25000 });
    console.log(`  message du bot visible ${Date.now() - submittedAt} ms après l'envoi`);
    await hideDiscordNames();
    await wait(Math.max(300, 1400 - (Date.now() - shown)));
    S('place', 'a', 'offL');
    await S('place', 'b', 'solo');
    await S('caption', 'Le bot le poste aussitôt sur Discord…', '2 · Sur Discord');
    const msg = msgWith('a déclaré pour');
    await wait(500);
    await S('punch', 'b', pad(await inDiscord(msg), 30, 40), 800, 0.9);
    await S('caption', '… et Tony confirme <em>d\'un clic</em>, sans ouvrir le site.', '2 · Sur Discord');
    await click('discord', yes, 'bouton C\'est vrai (Discord)');
    await msgWith('mouvement confirmé sur le site').waitFor({ timeout: 15000 });
    await wait(300);
    await S('cursorShow', false);
    // Pendant ce temps, hors champ : la fenêtre du site recharge la liste des mouvements et se cadre sur la ligne.
    const siteReady = (async () => {
        await frameOf('a').goto(SITE + '/stocks/mouvements');
        const row = A.locator('tr.row--confirmed', { hasText: 'Arrivage du port' }).first();
        await row.waitFor({ timeout: 15000 });
        await S('punch', 'a', pad(await inA(row), 30, 120), 1, 0.95);
        return row;
    })();
    await ring('discord', msgWith('mouvement confirmé sur le site'), 4);
    await wait(1400);
    const done = await siteReady;
    // Retour sur le site, déjà à jour (sans rechargement à l'écran).
    S('place', 'b', 'offR');
    S('caption', 'Sur le site, c\'est <em>déjà à jour</em>.', '3 · De retour sur le site');
    await S('place', 'a', 'solo', 850, true);
    await ring('#frame-a', done, 4);
    posterAt = (Date.now() - t0) / 1000 + 0.5;
    await wait(1800);

    // ---- 2. Le problème : la fenêtre du site devient la carte.
    step('2');
    await S('caption', null);
    await S('card', `<p class="c-kicker">Pourquoi cet intranet</p>
        <h2 class="c-title">Avant : des salons Discord<br>et des <em>tableurs</em>.</h2>
        <p class="c-sub">Aucune trace de qui a fait quoi, des droits flous. Maintenant, le site décide et Discord suit.</p>`,
        'blue', await S('rect', '#win-a'));
    // Derrière la carte : les deux comptes côte à côte, en largeur de téléphone, chacun sur la carte du territoire.
    await S('content', 'a', 760, 700);
    await S('place', 'a', 'left', 0);
    await S('place', 'c', 'right', 0);
    await S('who', 'a', label('site', 'Rico Banks', 'grade Gangster'));
    await page.mouse.move(960, 1060); // hors des cartes : aucune infobulle de survol
    await frameOf('a').goto(SITE + '/carte?zone=1');
    await A.locator('.leaflet-container').waitFor();
    for (const [n, L] of [['a', A], ['c', C]]) {
        await wait(500);
        await L.locator('.leaflet-popup-close-button').evaluate(e => e.click()).catch(() => {});
        // Les cases des calques juste sous la barre fixe du site, dans les deux fenêtres (le Lead a des boutons en plus au-dessus).
        await frameOf(n).evaluate(() => {
            const sc = document.scrollingElement, el = document.querySelector('.map-layers');
            const top = document.querySelector('.app-topbar'), bar = top ? top.getBoundingClientRect().bottom : 0;
            sc.scrollTop += el.getBoundingClientRect().top - bar - 12;
        });
    }
    await wait(700);
    await S('cardOff', await S('rect', '#win-a'));

    // ---- 3. Carte filtrée par grade.
    step('3');
    await S('caption', 'Même carte : la planque n\'existe <em>que pour le Lead</em>.', 'Droits par grade');
    const secret = C.locator('.leaflet-marker-icon[title="Planque secrète"]');
    await wait(600);
    await ring('#frame-c', secret, 14);
    await wait(2200);
    const namesFor = f => f.evaluate(async () => (await (await fetch('/api/carte', { headers: { 'X-HPB-Request': '1' } })).json()).pois.map(p => p.name));
    const [ricoPois, tonyPois] = [await namesFor(frameOf('a')), await namesFor(frameOf('c'))];
    if (ricoPois.includes('Planque secrète') || !tonyPois.includes('Planque secrète')) throw new Error('Filtrage de la carte inattendu');
    const list = names => names.map(n => n === 'Planque secrète' ? `<span class="hl">${n}</span>` : n).join('\n');
    await S('caption', null);
    await S('card', `<p class="c-kicker">Sous le capot · ce que le serveur envoie à chacun</p>
        <div class="proof-cols">
            <div><h3>À Rico, Gangster <small>${ricoPois.length} points</small></h3><div class="codebox">${list(ricoPois)}</div></div>
            <div><h3>À Tony, Lead <small>${tonyPois.length} points</small></h3><div class="codebox">${list(tonyPois)}</div></div>
        </div>
        <p class="p-foot">Le point réservé est filtré par la base de données : il <b>n'arrive jamais</b> dans le navigateur de Rico.</p>`, '', await S('rect', '#win-c'));
    // Derrière la carte : Discord revient en grand, sur le salon des annonces (le vote).
    const switchChannel = openChannel(CFG.salonAnnonces);
    await S('place', 'a', 'offL', 0);
    await S('place', 'c', 'offR', 0);
    await S('who', 'b', label('discord', 'Tony Vega', 'grade Lead · salon #annonces'));
    await wait(2600);
    await switchChannel;
    await dismissEphemeral();
    const pollMsg = msgWith('Nouveau QG');
    await pollMsg.waitFor({ timeout: 30000 });
    await hideDiscordNames();
    await S('place', 'b', 'solo', 0);
    await S('punch', 'b', pad(await inDiscord(pollMsg), 30, 30), 1, 0.92);
    await wait(400);
    await S('cardOff', await S('rect', '#win-b'));

    // ---- 4. Vote anonyme, depuis Discord.
    step('4');
    await S('caption', 'Un vote anonyme, directement sur Discord.', 'Votes');
    // Pendant ce temps, la fenêtre C (hors champ) se connecte en maintenance et ouvre le journal d'audit.
    const auditReady = (async () => {
        sessions.c = '';
        await S('content', 'c', 1280, 760);
        await S('who', 'c', label('site', 'Maintenance', 'journal d\'audit'));
        await loginFrame('c', C, 'demo');
        await frameOf('c').goto(SITE + '/admin/audit');
        await C.locator('h1', { hasText: 'Journal d' }).waitFor();
    })();
    await click('discord', button('Entrepôt du port'), 'option de vote (Discord)');
    const reply = msgWith('enregistré nulle part');
    await reply.waitFor({ timeout: 15000 });
    await hideDiscordNames();
    await S('cursorShow', false);
    await S('punch', 'b', pad(await inDiscord(reply), 30, 30), 800, 0.92);
    await ring('discord', reply, 4);
    await S('caption', 'Les résultats après avoir voté, et <em>aucun nom</em> derrière le choix.', 'Votes');
    await wait(2400);
    const poll = sql("SELECT id FROM polls WHERE question LIKE 'Nouveau QG%'");
    const voters = sql(`SELECT GROUP_CONCAT(u.rp_name ORDER BY u.rp_name SEPARATOR ', ') FROM poll_voters v JOIN users u ON u.id = v.user_id WHERE v.poll_id = ${poll}`);
    const counts = sql(`SELECT CONCAT(label, ' : ', anonymous_votes) FROM poll_options WHERE poll_id = ${poll} ORDER BY id`).split('\n');
    const byMember = sql(`SELECT COUNT(*) FROM poll_votes pv JOIN poll_options o ON o.id = pv.option_id WHERE o.poll_id = ${poll}`);
    await S('caption', null);
    await S('card', `<p class="c-kicker">Sous le capot · la base de données du vote</p>
        <div class="proof-cols">
            <div><h3>Qui a voté <small>seulement des noms, sans le choix</small></h3><div class="codebox">${voters.split(', ').join('\n')}</div></div>
            <div><h3>Combien par réponse <small>seulement des compteurs, sans les noms</small></h3><div class="codebox">${counts.join('\n')}</div></div>
        </div>
        <p class="p-foot">Aucune ligne ne relie un membre à sa réponse (votes nominatifs enregistrés : ${byMember}), et le choix n'entre jamais dans le journal.</p>`, '', await S('rect', '#win-b'));
    // Derrière la carte : le journal d'audit en grand, cadré sur la confirmation faite depuis Discord.
    await auditReady;
    await S('place', 'b', 'offR', 0);
    await S('place', 'c', 'solo', 0);
    const tonyEntry = C.locator('.audit__entry', { hasText: 'a répondu à une déclaration' }).first();
    const h1 = await inPage(C.locator('h1', { hasText: 'Journal d' }));
    const te = await inPage(tonyEntry);
    await S('punch', 'c', { x: h1.x - 30, y: h1.y - 40, w: Math.max(te.w, 900) + 60, h: te.y + te.h - h1.y + 80 }, 1, 0.95);
    await wait(2200);
    await S('cardOff', await S('rect', '#win-c'));

    // ---- 5. Journal d'audit.
    step('5');
    await S('caption', 'Chaque action est tracée, <em>avec son auteur</em>.', 'Journal d\'audit');
    await ring('#frame-c', tonyEntry, 4);
    await wait(2800);

    // ---- 6. Fin.
    step('6');
    const lines = (() => {
        try { return execFileSync('bash', ['-c', `cd "${path.join(DEMO, '..', 'hpb')}" && find . -path ./.git -prune -o -path ./public/assets/vendor -prune -o -path ./tests -prune -o -path ./bot/tests -prune -o -type f \\( -name '*.js' -o -name '*.css' -o -name '*.php' -o -name '*.py' -o -name '*.sql' -o -name '*.sh' \\) -print | xargs cat | wc -l`], { encoding: 'utf8' }).trim(); } catch (_) { return ''; }
    })();
    const thousands = Math.round(Number(lines) / 1000);
    console.log(`  lignes de code (hors tests et bibliothèques) : ${lines}`);
    await S('caption', null);
    await S('card', `<p class="c-kicker">HPB · intranet en production</p>
        <h2 class="c-title">Le site décide.<br><em>Discord suit.</em></h2>
        <div class="end-stats">
            <div><b>48 h</b><span>du cahier des charges à la mise en production</span></div>
            <div><b>~${thousands} 000</b><span>lignes de code écrites et livrées seul</span></div>
            <div><b>0</b><span>framework : tout le socle est maison</span></div>
        </div>
        <div class="end-foot"><span>mathis-bernarde.fr</span><span class="cta">Démo complète sur demande</span></div>`, 'blue', await S('rect', '#win-c'));
    await wait(2600);

    await rec.stop(0.5);
    polls.stop();
    // Discord : on rend la main sans jamais attendre indéfiniment une réponse de la fenêtre.
    const soon = (p, ms = 3000) => Promise.race([p, wait(ms)]).catch(() => {});
    await soon(dcdp.send('Page.stopScreencast'));
    await soon(releaseDiscord());
    if (D) D.close();
    await soon(stageBrowser.close(), 5000);
    console.log('Montage…');
    encode(path.join(WORK, 'frames'), path.join(OUT, OUT_NAME), { posterAt });
    process.exit(0); // la connexion à la fenêtre Discord (laissée ouverte) garderait sinon le script en vie
})().catch(async e => {
    console.error(e);
    if (debugPage) await debugPage.screenshot({ path: path.join(WORK, 'echec.png') }).catch(() => {});
    if (global.releaseDiscord) await global.releaseDiscord();
    console.error('Capture de l\'échec :', path.join(WORK, 'echec.png'));
    process.exit(1);
});
