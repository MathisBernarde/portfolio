// Vidéo du projet ADP Assistant : la vraie extension (dossier ../adp-assistant-extension, non modifié), sur un portail RH
// SIMULÉ avec un historique de pointages inventé. Aucune donnée réelle, aucun accès au vrai portail ni à ntfy.sh.
//
//   node tools/video/adp.cjs [--look] [--out=adp]
//
// Fuseau : le navigateur affiche une fin de journée (≈ 17 h) quelle que soit l'heure du tournage (fuseau émulé, pages et
// service worker), pour que les heures à l'écran soient celles d'une vraie journée de travail.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { recorder, encode, wait } = require('./lib.cjs');

const EXT = process.env.ADP_EXT || path.resolve(__dirname, '..', '..', '..', 'adp-assistant-extension');
const { chromium } = require(path.resolve(__dirname, '..', '..', '..', 'to-do-list-extention', 'node_modules', 'playwright'));
const C = require(path.join(EXT, 'lib', 'core.js'));
const PLAN = require(path.join(EXT, 'lib', 'planning.js')).PLANNING;
const OUT = path.resolve(__dirname, '..', '..', 'assets', 'videos');
const WORK = path.join(os.tmpdir(), 'folio-video-adp');
const LOOK = process.argv.includes('--look');
const OUT_NAME = (process.argv.find(a => a.startsWith('--out=')) || '--out=adp').slice(6).replace(/[^\w-]/g, '');
const STAGE = path.join(__dirname, 'stage');
const FONTS = path.resolve(__dirname, '..', '..', 'assets', 'fonts');
const PLATEAU = 'https://plateau.local';
const AOID = 'DEMO0PORTFOLIO0';
const PORT = 9556;
let debugPage = null;

// Fuseau émulé : heure locale ≈ 17 h au moment du tournage.
const utcH = new Date().getUTCHours();
const off = ((17 - utcH) % 24 + 24 + 12) % 24 - 12; // −12…+11
const ZONE = off === 0 ? 'Etc/GMT' : `Etc/GMT${off > 0 ? '-' : '+'}${Math.abs(off)}`;
const localParts = (t = Date.now()) => { const d = new Date(t + off * 3600e3); return { date: d.toISOString().slice(0, 10), h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds() }; };
const pad = n => String(n).padStart(2, '0');
const hm = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const dur = min => `${min < 0 ? '-' : ''}PT${Math.floor(Math.abs(min) / 60)}H${Math.abs(min) % 60}M`;
const tzOffset = '+01:00'; // décembre, heure de Paris (format des API ADP)

/* ---------- Données inventées : journées d'entreprise depuis le 28/09/2026, au format des API ADP ---------- */
let seed = 2026;
const rnd = (a, b) => { seed = (seed * 1103515245 + 12345) % 2147483648; return a + Math.floor((seed / 2147483648) * (b - a + 1)); };
const EXPECTED = 7 * 60 + 38;
function buildDays(today, todayPunches) {
    const days = [];
    for (const d of C.dateRange('2026-09-28', today)) {
        if (d === today) { days.push({ date: d, punches: todayPunches, today: true }); continue; }
        if (PLAN[d] !== 'Entreprise' || C.weekday(d) >= 5) continue;
        const a = 8 * 60 + rnd(48, 86), l1 = 12 * 60 + rnd(0, 40), pause = rnd(38, 62), worked = EXPECTED + rnd(-14, 18);
        const l2 = l1 + pause, out = a + worked + pause;
        if (d === '2026-12-15') { days.push({ date: d, punches: [a, l1, l2], worked: l1 - a, balance: l1 - a - EXPECTED }); continue; } // sortie oubliée : l'extension la signale
        days.push({ date: d, punches: [a, l1, l2, out], worked, balance: worked - EXPECTED });
    }
    return days;
}
function dayEntry(day, today) {
    const ts = day.punches.map(hm);
    const e = { entryDate: day.date, totalPeriodTimeDuration: day.today ? 'PT0H0M' : dur(day.worked), timeEntries: [
        { entryTypeCode: { codeValue: 'dayPeriodEntry' }, entryCode: { codeValue: '', shortName: 'Déclaration collaborateur' }, dayPeriodCode: { codeValue: 'J', shortName: ts.join(' / ') }, entryID: '__COMM__' }] };
    if (!day.today) e.timeEntries.push({ entryTypeCode: { codeValue: 'hoursEntry' }, timeDuration: dur(day.balance), entryCode: { codeValue: '____DC', shortName: 'Balance journalière' } });
    ts.forEach(t => e.timeEntries.push({ entryTypeCode: { codeValue: 'timePairEntry' }, entryCode: { codeValue: 'W_PRES', shortName: 'Pointage' }, startPeriod: { startDateTime: `${day.date}T${t}:00${tzOffset}` } }));
    if (day.today) e.dayStatusCode = { effectiveDate: today, codeValue: 'computing' };
    else if (C.daysBetween ? C.daysBetween(day.date, today) > 14 : day.date < '2026-12-10') e.dayStatusCode = { effectiveDate: today, codeValue: 'locked', longName: 'Votre manager a enregistré votre journée.', shortName: 'Journée hors dates limites de modification' };
    return e;
}

(async () => {
    if (!fs.existsSync(path.join(EXT, 'manifest.json'))) throw new Error('Extension introuvable : ' + EXT);
    // Le départ (balance du jour = 0) tombe sur une minute pleine, environ 2 min après la préparation.
    const now = localParts(Date.now() + 120e3);
    const today = now.date;
    const departMin = now.h * 60 + now.m + 1;
    const l1 = 12 * 60 + 24, pause = 47, l2 = l1 + pause;
    const arrival = departMin - EXPECTED - pause;
    const days = buildDays(today, [arrival, l1, l2]);
    const cumul = days.filter(d => !d.today).reduce((s, d) => s + d.balance, 0);
    console.log(`  fuseau ${ZONE} · aujourd'hui ${today} · arrivée ${hm(arrival)} · départ prévu ${hm(departMin)} · cumul ${cumul} min sur ${days.length - 1} jours`);

    const requests = []; // tout ce que la page envoie au portail RH
    const months = (start, end) => ({ timeCards: [{ timeCardID: 'x', associateOID: AOID, totalPeriodTimeDuration: 'PT0H0M', exceptionCounts: [], timePeriod: { startDate: start, endDate: end },
        dayEntries: Array.from(C.dateRange(start, end)).map(d => { const day = days.find(x => x.date === d); return day ? dayEntry(day, today) : { entryDate: d, totalPeriodTimeDuration: 'PT0H0M' }; }) }] });
    const FERIES = ['2026-11-01', '2026-11-11', '2026-12-25', '2027-01-01'];
    const calendar = (start, end) => ({ calendarDetail: { calendarConfiguration: { timeNotationCode: '24h' }, calendar: { calendarID: 'business', calendarEvents: Array.from(C.dateRange(start, end)).map(d => {
        const subject = FERIES.includes(d) ? 'Férié' : C.weekday(d) >= 5 ? 'Repos' : 'HA';
        return { timePeriod: { duration: subject === 'HA' ? 'PT07H38M' : 'PT0H', startDateTime: `${d}T00:00:00${tzOffset}`, endDateTime: `${d}T00:00:00${tzOffset}` }, eventType: { name: 'Horaire', code: 'WS' }, category: { name: 'GTA', code: 'T' }, subject };
    }) } } });
    const balances = () => ({ timeOffBalances: [{ timeOffPolicyBalances: [
        { timeOffPolicyCode: { shortName: 'Balance Cumulée' }, policyBalances: [{ balanceTypeCode: { shortName: 'Solde' }, totalTime: { timeValue: `${cumul < 0 ? '-' : ''}${hm(Math.abs(cumul))}` } }] },
        { timeOffPolicyCode: { shortName: 'RTT' }, policyBalances: [{ balanceTypeCode: { shortName: 'Solde RTT Total' }, totalQuantity: { quantityValue: 2, unitTimeCode: { codeValue: 'day' } } }] }] }] });
    // Portail RH simulé, neutre (aucune marque) : une grille du mois, comme la fiche de présence.
    const first = '2026-11-30';
    const PORTAL = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Fiche de présence</title>
<style>body{font-family:system-ui,"Segoe UI",sans-serif;margin:0;background:#eef1f5;color:#1d2433} header{background:#2b3446;color:#fff;padding:16px 28px;font-size:17px;display:flex;gap:14px;align-items:center}
header small{opacity:.7;font-size:13px} h1{font-size:20px;margin:22px 28px 6px} p.s{margin:0 28px 14px;color:#5b6478;font-size:13px}
.wd{display:grid;grid-template-columns:repeat(7,150px);gap:8px;padding:0 28px;font-size:12px;color:#5b6478;text-transform:uppercase;letter-spacing:.06em}
.grid{display:grid;grid-template-columns:repeat(7,150px);gap:8px;padding:8px 28px} .cell{background:#fff;border:1px solid #d5dae3;border-radius:8px;height:92px;padding:8px;font-size:12px;box-sizing:border-box}
.cell.off{background:#f6f7f9;color:#9aa1b0} .cell .day-header{font-weight:600;font-size:13px}</style></head>
<body><header>Portail RH <small>simulation · données inventées</small></header><h1>Fiche de présence · décembre 2026</h1><p class="s">Pointages et balances du mois.</p>
<div class="wd"><span>lun.</span><span>mar.</span><span>mer.</span><span>jeu.</span><span>ven.</span><span>sam.</span><span>dim.</span></div><div class="grid" id="g"></div>
<script>
  const g=document.getElementById('g'), start=new Date('${first}T12:00:00Z');
  for(let i=0;i<35;i++){const d=new Date(start.getTime()+i*864e5),n=d.getUTCDate(),m=d.getUTCMonth();const c=document.createElement('div');c.className='cell'+(m!==11||i%7>4?' off':'');c.setAttribute('role','gridcell');c.setAttribute('data-e2e','day-cell');c.innerHTML='<div data-e2e="day-date" class="day-header"><span data-e2e="day-number"> '+n+' </span></div><div class="content"></div>';g.appendChild(c);}
  fetch("/time/v2/workers/${AOID}/time-cards?$expand=dayEntries&$filter=timeCards/timePeriod/startDate%20eq%20%272026-12-01%27%20and%20timeCards/timePeriod/endDate%20eq%20%272026-12-31%27",{headers:{roleCode:'employee',Accept:'application/json'}});
</script></body></html>`;
    const api = url => {
        const u = new URL(url), p = u.pathname, q = decodeURIComponent(u.search);
        if (p.startsWith('/static/')) return { body: PORTAL, type: 'text/html' };
        if (p === '/redboxapi/identity/v1/self') return { body: JSON.stringify({ associateoid: AOID, profile: {}, mode: 'x', realm: 'x' }) };
        if (/\/time-cards$/.test(p)) { const m = /startDate eq '(\d{4}-\d{2})/.exec(q); const mk = m ? m[1] : today.slice(0, 7); const s = mk === '2026-09' ? '2026-09-28' : mk + '-01'; return { body: JSON.stringify(months(s, C.monthEnd(mk))) }; }
        if (/myCalendar$/.test(p)) return { body: JSON.stringify(calendar(u.searchParams.get('startdate'), u.searchParams.get('enddate'))) };
        if (/time-off-requests$/.test(p)) return { body: JSON.stringify({ timeOffRequests: [], meta: { totalNumber: 0 } }) };
        if (/time-off-balances$/.test(p)) return { body: JSON.stringify(balances()) };
        return { status: 404, body: '{}' };
    };

    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-adp-'));
    const ctx = await chromium.launchPersistentContext(profile, {
        headless: false, locale: 'fr-FR', timezoneId: ZONE, viewport: null, colorScheme: 'light',
        args: ['--headless=new', '--window-size=1280,800', '--force-device-scale-factor=1.5', `--remote-debugging-port=${PORT}`, `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--hide-scrollbars', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'],
    });
    const pageNtfy = []; // un rappel peut aussi partir du script de contenu : ntfy simulé là aussi
    await ctx.route('https://ntfy.sh/**', route => { const r = route.request(); pageNtfy.push({ method: r.method(), body: r.postData() || '', at: Date.now() }); route.fulfill({ status: 200, contentType: 'application/json', body: '{"id":"demo","event":"message"}' }); });
    await ctx.route('https://mon.adp.com/**', async route => {
        const req = route.request();
        requests.push({ method: req.method(), path: new URL(req.url()).pathname, t: Date.now() });
        if (req.method() !== 'GET') return route.abort();
        const r = api(req.url());
        await route.fulfill({ status: r.status || 200, contentType: r.type || 'application/json', body: r.body });
    });
    // Plateau : un second navigateur, à part. L'onglet du portail reste ainsi au premier plan dans le sien (sinon,
    // onglet d'arrière-plan, il n'est redessiné qu'une fois par seconde et la recopie saccade).
    const stageBrowser = await chromium.launch({ headless: true, args: ['--hide-scrollbars'] });
    const stageCtx = await stageBrowser.newContext({ locale: 'fr-FR', timezoneId: ZONE, viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
    await stageCtx.route(PLATEAU + '/**', route => {
        const file = decodeURIComponent(new URL(route.request().url()).pathname.slice(1));
        const src = file.startsWith('fonts/') ? path.join(FONTS, path.basename(file)) : path.join(STAGE, path.basename(file));
        const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png' }[path.extname(src)];
        route.fulfill({ path: src, contentType: type });
    });

    // Service worker de l'extension : même fuseau que les pages, et ntfy.sh simulé (le message est noté, rien ne part).
    const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 20000 });
    const extId = sw.url().split('/')[2];
    const target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(x => x.type === 'service_worker' && x.url.includes(extId));
    const swCdp = new WebSocket(target.webSocketDebuggerUrl); // reste ouvert : garde le service worker actif et le fuseau émulé
    await new Promise((res, rej) => { swCdp.onopen = res; swCdp.onerror = rej; });
    swCdp.send(JSON.stringify({ id: 1, method: 'Emulation.setTimezoneOverride', params: { timezoneId: ZONE } }));
    await wait(300);
    await sw.evaluate(() => {
        self.__ntfy = []; self.__notifs = [];
        const realFetch = self.fetch.bind(self);
        self.fetch = (u, o = {}) => {
            if (String(u).startsWith('https://ntfy.sh')) { self.__ntfy.push({ url: String(u), method: o.method || 'GET', body: o.body || '', at: Date.now() }); return Promise.resolve(new Response('{"id":"demo","event":"message"}', { status: 200, headers: { 'content-type': 'application/json' } })); }
            return realFetch(u, o);
        };
        const create = chrome.notifications.create.bind(chrome.notifications);
        chrome.notifications.create = (id, opt) => { self.__notifs.push({ title: opt.title, message: opt.message, at: Date.now() }); return create(id, opt); };
    });
    if (!/17|16|18/.test(String(await sw.evaluate(() => new Date().getHours())))) throw new Error('Fuseau non appliqué au service worker');
    await sw.evaluate(async (t) => chrome.storage.local.set({ settings: {
        planningOverrides: { [t]: 'Entreprise' },
        phone: { enabled: true, topic: 'demo-portfolio-video', condition: 'always', backup: false },
        capsule: { mode: 'pill' },
    } }), today);

    // Onglet du portail (1280 × 800), recopié dans le navigateur du plateau.
    const tab = ctx.pages()[0] || await ctx.newPage();
    tab.on('pageerror', e => console.log('  [portail]', e.message));
    await tab.goto('https://mon.adp.com/static/redbox/#/time/timecard');
    const host = tab.locator('#adp-assistant-host');
    await host.locator('.pill').waitFor({ timeout: 20000 });
    // Premier chargement : l'extension relit tout l'historique (quelques requêtes GET), puis recalcule les rappels.
    for (let i = 0; i < 80; i++) {
        const snap = await sw.evaluate(() => chrome.storage.local.get('snapshot').then(r => r.snapshot));
        if (snap && snap.punchCount >= 3) break;
        await wait(250);
    }
    console.log('  requêtes au portail :', requests.map(r => r.method + ' ' + r.path.replace(AOID, '…')).join(' | '));
    await wait(1500);

    const page = await stageCtx.newPage();
    debugPage = page;
    page.on('pageerror', e => console.log('  [plateau]', e.message));
    await page.goto(PLATEAU + '/adp.html');
    await page.evaluate(() => S.ready());
    const S = (fn, ...a) => page.evaluate(([fn, a]) => window.S[fn](...a), [fn, a]);
    await page.evaluate(src => { document.getElementById('ext-icon').src = src; }, 'data:image/png;base64,' + fs.readFileSync(path.join(EXT, 'icons', 'icon48.png')).toString('base64'));

    // Recopie de l'onglet : un onglet d'arrière-plan n'est plus redessiné de lui-même, on lui demande donc une image
    // en continu (capture d'écran du navigateur, ~15 images/s), affichée aussitôt dans le plateau.
    const tcdp = await ctx.newCDPSession(tab);
    {   // Fenêtre de l'onglet : 1280 × 800 utiles (la recopie prend la surface réelle de la fenêtre)
        const { targetInfo } = await tcdp.send('Target.getTargetInfo');
        const bws = new WebSocket((await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json()).webSocketDebuggerUrl);
        await new Promise((res, rej) => { bws.onopen = res; bws.onerror = rej; });
        const call = (id, method, params) => new Promise(res => { bws.addEventListener('message', function h(ev) { const m = JSON.parse(ev.data); if (m.id === id) { bws.removeEventListener('message', h); res(m); } }); bws.send(JSON.stringify({ id, method, params })); });
        const { result } = await call(1, 'Browser.getWindowForTarget', { targetId: targetInfo.targetId });
        for (let i = 0; i < 4; i++) {
            const size = await tab.evaluate(() => [innerWidth, innerHeight]);
            if (size[0] === 1280 && size[1] === 800) break;
            const b = (await call(10 + i, 'Browser.getWindowBounds', { windowId: result.windowId })).result.bounds;
            await call(20 + i, 'Browser.setWindowBounds', { windowId: result.windowId, bounds: { width: b.width + 1280 - size[0], height: b.height + 800 - size[1] } });
            await wait(400);
        }
        bws.close();
        console.log('  onglet :', (await tab.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])).join(' × '));
    }
    let frames = 0, mirrorOn = true, pending = null, busy = false;
    const show = async () => { if (busy || !pending) return; busy = true; const d = pending; pending = null;
        await page.evaluate(x => new Promise(res => { const im = document.getElementById('mirror'); im.onload = res; im.onerror = res; im.src = 'data:image/jpeg;base64,' + x; }), d).catch(() => {});
        busy = false; show(); };
    tcdp.on('Page.screencastFrame', ({ data, sessionId, metadata }) => { if (!frames) console.log('  surface de l\'onglet :', Math.round(metadata.deviceWidth), '×', Math.round(metadata.deviceHeight)); frames++; pending = data; show(); tcdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
    await tcdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 1920, maxHeight: 1200, everyNthFrame: 1 });
    const mirrorLoop = Promise.resolve();
    for (let i = 0; i < 50 && !frames; i++) await wait(100);
    if (!frames) throw new Error('L\'onglet du portail n\'envoie aucune image');
    { const f0 = frames; await wait(2000); console.log(`  recopie : ${((frames - f0) / 2).toFixed(1)} images/s`); }
    // Heure de l'écran verrouillé, tenue à jour.
    const lockTick = async () => { const p = localParts(); await S('lock', `${p.h}:${pad(p.m)}`, new Date(Date.now()).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONE })).catch(() => {}); };
    await lockTick();
    const lockTimer = setInterval(lockTick, 1000);

    // Outils : coordonnées de l'onglet ↔ plateau, vrais clics dans l'onglet.
    const k = await page.evaluate(() => { const r = document.getElementById('mirror').getBoundingClientRect(); return { x: r.x, y: r.y, s: r.width / 1280 }; });
    const toStage = b => ({ x: k.x + b.x * k.s, y: k.y + b.y * k.s, w: b.width * k.s, h: b.height * k.s }); // plan large (coordonnées de la caméra)
    // À l'écran, caméra comprise (gros plan) : pour le curseur, les ondes et les repères.
    const toScreen = async b => { const m = await page.evaluate(() => { const r = document.getElementById('mirror').getBoundingClientRect(); return { x: r.x, y: r.y, s: r.width / 1280 }; }); return { x: m.x + b.x * m.s, y: m.y + b.y * m.s, w: b.width * m.s, h: b.height * m.s }; };
    const boxOf = async loc => { await loc.waitFor({ timeout: 15000 }); let a = await loc.boundingBox(); for (let i = 0; i < 30; i++) { await wait(80); const b = await loc.boundingBox(); if (Math.abs(a.x - b.x) < .5 && Math.abs(a.y - b.y) < .5) return b; a = b; } return a; };
    const click = async (loc, what) => {
        await loc.waitFor({ timeout: 15000 });
        // Dans le panneau (qui défile), l'élément est d'abord amené à l'écran, en douceur.
        const moved = await loc.evaluate(e => {
            const p = e.closest('.panel'); if (!p) return false;
            const r = e.getBoundingClientRect(), pr = p.getBoundingClientRect();
            if (r.top >= pr.top + 8 && r.bottom <= pr.bottom - 8) return false;
            p.scrollTo({ top: p.scrollTop + r.top - pr.top - 60, behavior: 'smooth' }); return true;
        });
        if (moved) await wait(750);
        const b = await boxOf(loc);
        const s = await toScreen(b), cx = s.x + s.w / 2, cy = s.y + s.h / 2;
        if (cy > 925) throw new Error('Action sous la bande des titres : ' + what);
        await S('cursorShow', true);
        await S('cursorTo', cx, cy);
        await wait(80);
        await S('click', cx, cy);
        await tab.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    };
    const ring = async (loc, padPx = 6) => { const s = await toScreen(await boxOf(loc)); await S('ring', s.x, s.y, s.w, s.h, padPx); };
    const zoomOn = async (loc, padPx = 40, ms = 900, fill = .9) => { const s = toStage(await boxOf(loc)); await S('zoom', { x: s.x - padPx, y: s.y - padPx, w: s.w + 2 * padPx, h: s.h + 2 * padPx }, ms, fill); };

    // Heure exacte du rappel « tu peux partir », programmé par l'extension elle-même.
    let canLeave = null;
    for (let i = 0; i < 40 && !canLeave; i++) {
        const sch = await sw.evaluate(() => chrome.storage.local.get('schedule').then(r => r.schedule));
        const it = sch && Object.values(sch.items || {}).find(r => r.id === 'canLeave');
        if (it) canLeave = it.epoch;
        else await wait(250);
    }
    if (!canLeave) {
        console.log(JSON.stringify(await sw.evaluate(() => chrome.storage.local.get('cache').then(r => r.cache.lastErrors))));
        console.log(JSON.stringify(await sw.evaluate(() => chrome.storage.local.get(null).then(all => Object.fromEntries(Object.entries(all).map(([k, v]) => [k, JSON.stringify(v).length]))))));
        console.log(JSON.stringify(await sw.evaluate((t) => chrome.storage.local.get(null).then(all => { const out = {}; for (const [k, v] of Object.entries(all)) { const j = JSON.stringify(v); const i = j.indexOf(t); if (i >= 0) out[k] = j.slice(Math.max(0, i - 50), i + 600); } return out; }), today)).slice(0, 4000));
        await tab.screenshot({ path: path.join(WORK, 'onglet.png') });
        throw new Error('Rappel « tu peux partir » non programmé');
    }
    console.log(`  rappel programmé par l'extension dans ${Math.round((canLeave - Date.now()) / 1000)} s`);

    if (LOOK) {
        await S('curtain', false);
        fs.mkdirSync(WORK, { recursive: true });
        await page.screenshot({ path: path.join(WORK, 'look.png') });
        await tab.screenshot({ path: path.join(WORK, 'onglet.png') });
        console.log('rAF/s :', await tab.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); })), 'focus', await tab.evaluate(() => document.hasFocus()));
        console.log('images recopiées :', frames, 'pastille :', await host.locator('.pill').count(), await host.locator('.pill').boundingBox(), await tab.evaluate(() => document.visibilityState));
        console.log('Capture :', path.join(WORK, 'look.png'));
        mirrorOn = false; clearInterval(lockTimer); await ctx.close(); await stageBrowser.close(); process.exit(0);
    }

    // Les scènes 1 à 6 durent ~42 s : le tournage démarre pour que le rappel tombe pendant la scène 4.
    const SCENES_MS = 52000;
    const lead = canLeave - Date.now() - SCENES_MS;
    if (lead < 0) throw new Error(`Préparation trop longue (${Math.round(-lead / 1000)} s de retard) : relancer`);
    await wait(lead);

    const rec = await recorder(page, path.join(WORK, 'frames'));
    await rec.start();
    const t0 = Date.now();
    let posterAt = 6;
    console.log('Tournage…');
    const step = n => console.log('  étape :', n, `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);

    const scrollPanel = (to, smooth = true) => panel.evaluate((p, [t, sm]) => p.scrollTo({ top: t === 'bottom' ? p.scrollHeight : t, behavior: sm ? 'smooth' : 'auto' }), [to, smooth]);
    const panelTop = (loc, off = 12) => loc.evaluate((e, o) => { const p = e.closest('.panel'); p.scrollTo({ top: p.scrollTop + e.getBoundingClientRect().top - p.getBoundingClientRect().top - o, behavior: 'smooth' }); }, off);
    const panel = host.locator('.panel');

    // ---- 1. Accroche : la pastille donne le temps restant, à la seconde.
    step('1');
    await S('curtain', false);
    await S('caption', 'Le portail RH donne les heures, <em>jamais l\'heure de départ</em>.', '1 · Le constat');
    await wait(1300);
    await zoomOn(host.locator('.pill'), 30, 1000, .55);
    await S('caption', 'La pastille, elle, compte le temps qui reste.', '1 · ADP Assistant');
    await wait(1700);
    await S('zoom', null, 800);

    // ---- 2. Aujourd'hui : départs calculés, simulateur.
    step('2');
    await click(host.locator('.pill'), 'pastille');
    await panel.waitFor();
    await wait(500);
    await click(host.locator('[data-aact=wide]'), 'agrandir le panneau');
    await wait(700);
    await S('cursorShow', false);
    await S('caption', 'Heures de départ, pause, balance : <em>tout est calculé</em>, à la seconde.', '2 · Aujourd\'hui');
    {   // Gros plan sur le panneau, cadré pour que le bord droit tombe entre le navigateur et le téléphone (rien de coupé)
        const pb = toStage(await boxOf(panel)), h = pb.h + 24, w = 1920 * h / 920;
        await S('zoom', { x: 1352 - w, y: pb.y - 12, w, h }, 1000, 1);
    }
    await wait(1600);
    const plus = host.locator('[data-sim]', { hasText: '+00:15' }).first();
    await panelTop(host.locator('[data-in=sim]'), 120);
    await wait(700);
    await S('caption', 'Et si je reste un quart d\'heure de plus ?', '2 · Simulateur');
    await click(plus, 'simulateur +00:15');
    await wait(500);
    await S('cursorShow', false);
    await ring(host.locator('[data-in=sim]').locator('xpath=ancestor::*[.//text()[contains(., "Travail :")]][1]'), 6);
    await wait(1700);

    // ---- 3. Objectifs : un objectif d'heures sup, ce qu'il faut faire chaque jour.
    step('3');
    await click(host.locator('[data-tab=obj]'), 'onglet Objectifs');
    await scrollPanel(0, false);
    await wait(500);
    await S('caption', 'Un objectif d\'heures sup ? <em>Combien par jour</em>, et à quelle heure partir.', '3 · Objectifs');
    await click(host.locator('[data-aact=addgoal]'), 'Ajouter l\'objectif');
    await wait(900);
    await S('cursorShow', false);
    await wait(1800);

    // ---- 4. Anomalies : la sortie oubliée.
    step('4');
    await click(host.locator('[data-tab=ano]'), 'onglet Anomalies');
    await scrollPanel(0, false);
    await wait(400);
    await S('cursorShow', false);
    await S('caption', 'Un pointage oublié ? <em>Repéré tout seul</em>, avec la balance corrigée.', '4 · Anomalies');
    {   const odd = host.getByText('15/12', { exact: false }).first();
        if (await odd.count()) await ring(odd.locator('xpath=ancestor::tr[1]'), 6).catch(() => {});
    }
    await wait(2300);

    // ---- 5. Statistiques : la page la plus riche, parcourue de haut en bas.
    step('5');
    await click(host.locator('[data-tab=stats]'), 'onglet Stats');
    await scrollPanel(0, false);
    await wait(500);
    await S('cursorShow', false);
    await S('caption', 'Toutes les journées en chiffres : moyennes, records, <em>courbes</em>.', '5 · Statistiques');
    await wait(1500);
    for (const [label, off] of [['BALANCE CUMULÉE', 40], ['HEURES D\'ARRIVÉE', 40], ['CARTE DE PRÉSENCE', 40]]) {
        const h = host.getByText(label, { exact: false }).first();
        if (!(await h.count())) continue;
        await panelTop(h, off);
        await wait(1500);
    }
    await S('caption', 'Même la <em>carte de présence</em>, demi-heure par demi-heure.', '5 · Statistiques');
    await wait(1200);

    // ---- 6. Réglages des rappels : PC ou téléphone, texte avec variables, aperçu en direct.
    step('6');
    await click(host.locator('[data-tab=set]'), 'onglet Réglages');
    await scrollPanel(0, false);
    await wait(400);
    await click(host.locator('[data-setsearch]'), 'recherche des réglages');
    await tab.keyboard.type('partir', { delay: 70 });
    await wait(600);
    const txt = await panel.innerText();
    if (/G2S|Groupama/i.test(txt)) throw new Error('Nom de l\'employeur visible dans les réglages filtrés');
    await S('caption', 'Chaque rappel se règle : <em>PC, téléphone</em>, priorité, texte avec 101 variables.', '6 · Rappels');
    const sec = host.locator('details[data-sec=rappels]');
    if (!(await sec.evaluate(d => d.open))) await click(sec.locator('summary').first(), 'section Rappels');
    const item = host.locator('details[data-tpl=canLeave]');
    await click(item.locator('summary .grow'), 'rappel « Tu peux partir »');
    await wait(600);
    const title = item.locator('[data-f=title]');
    await panelTop(item, 10);
    await wait(600);
    await click(title, 'titre du rappel');
    await tab.keyboard.press('End');
    await tab.keyboard.type(' à {depart}', { delay: 80 });
    await wait(700);
    await S('cursorShow', false);
    await S('caption', 'Aperçu en direct, calculé avec les données du jour.', '6 · Rappels');
    await ring(item.locator('[data-preview]'), 6);
    await wait(1600);

    // ---- 7. Le rappel tombe, sur le PC et sur l'iPhone, même dans une autre page du panneau.
    step('7');
    await S('zoom', null, 900);
    await S('caption', 'À l\'heure dite, le rappel part : <em>sur le PC et sur l\'iPhone</em>.', '7 · Le moment');
    let sent = null;
    for (let i = 0; i < 400 && !sent; i++) {
        const n = await sw.evaluate(() => self.__ntfy.filter(x => x.method === 'POST')).catch(() => []);
        if (n.length) sent = n[0];
        else if (pageNtfy.length) sent = pageNtfy[0];
        else await wait(100);
    }
    if (!sent) throw new Error('Aucun message ntfy envoyé par l\'extension');
    const msg = JSON.parse(sent.body);
    const pc = (await sw.evaluate(() => self.__notifs).catch(() => []))[0];
    console.log(`  ntfy : « ${msg.title} » · ${msg.message} (${sent.at - canLeave} ms après l'heure prévue) · PC : ${pc ? pc.title : 'aucune'}`);
    if (pc) await S('toast', pc.title, pc.message);
    await S('notif', 'ntfy', msg.title, msg.message);
    await wait(700);
    const nb = await S('rect', '.lnotif');
    await S('ring', nb.x, nb.y, nb.w, nb.h, 6);
    posterAt = (Date.now() - t0) / 1000;
    await wait(3200);

    // ---- 8. Preuve : ce que l'extension a demandé au portail RH pendant toute la prise.
    step('8');
    const all = requests.slice();
    const gets = all.filter(r => r.method === 'GET').length;
    const paths = [...new Set(all.filter(r => !r.path.startsWith('/static/')).map(r => r.path.replace(AOID, '…').replace(/\/\d{4}-\d{2}.*$/, '')))];
    await S('caption', null);
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    await S('card', `<p class="c-kicker">Sous le capot · tout ce qui est parti vers le portail RH</p>
        <div class="proof-cols">
            <div><h3>${all.length} requêtes <small>pendant toute la prise</small></h3><div class="codebox">${gets} GET\n<span class="hl">${all.length - gets} écriture</span></div></div>
            <div><h3>Adresses lues <small>liste blanche de l'extension</small></h3><div class="codebox">${paths.map(esc).join('\n')}</div></div>
        </div>
        <p class="p-foot">Méthode GET codée en dur : l'extension est <b>incapable</b> de modifier quoi que ce soit dans le portail RH.</p>`, '', await S('rect', '#abrowser'));
    await wait(4200);

    // ---- 9. Fin.
    step('9');
    await S('card', `<p class="c-kicker">ADP Assistant · usage personnel</p>
        <h2 class="c-title">Des heures brutes<br><em>aux bonnes décisions.</em></h2>
        <div class="end-stats">
            <div><b>0</b><span>écriture possible sur le portail RH</span></div>
            <div><b>102</b><span>tests automatisés (74 unitaires, 28 de bout en bout)</span></div>
            <div><b>PC + iPhone</b><span>rappels, même quand le PC dort</span></div>
        </div>
        <div class="end-foot"><span>mathis-bernarde.fr</span><span class="cta">Démo sur demande</span></div>`, 'blue', await S('rect', '#card'));
    await wait(2600);

    await rec.stop(0.5);
    mirrorOn = false; await tcdp.send('Page.stopScreencast').catch(() => {});
    clearInterval(lockTimer);
    swCdp.close();
    await ctx.close().catch(() => {});
    await stageBrowser.close().catch(() => {});
    console.log('Montage…');
    encode(path.join(WORK, 'frames'), path.join(OUT, OUT_NAME), { posterAt });
    process.exit(0);
})().catch(async e => {
    console.error(e);
    if (debugPage) await debugPage.screenshot({ path: path.join(WORK, 'echec.png') }).catch(() => {});
    console.error('Capture de l\'échec :', path.join(WORK, 'echec.png'));
    process.exit(1);
});
