/* ==========================================================================
   Images d'aperçu (1200 × 630) affichées quand un lien du site est partagé
   (LinkedIn, Slack, Discord, WhatsApp…) : accueil FR / EN et une par projet.
   Depuis la racine du dépôt, avec Playwright installé n'importe où :
     node tools/og-images.mjs <dossier contenant node_modules/playwright>
   Sortie : assets/img/og/*.png (à committer), <id>.png en français et <id>-en.png en anglais. Rien n'est envoyé nulle part.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || process.cwd();
const { chromium } = createRequire(join(base, 'package.json'))('playwright');

const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(['projects.js', 'projects.en.js', 'i18n.js'].map(read).join('\n;\n') + '\n;globalThis.__D = { PROJECTS, CATS, CATS_EN, PROJECTS_EN };', ctx);
const { PROJECTS, CATS, CATS_EN, PROJECTS_EN } = ctx.__D;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const font = (f) => pathToFileURL(join(ROOT, 'assets/fonts', f)).href;
const CSS = `
@font-face { font-family: 'Archivo'; font-weight: 100 900; font-stretch: 62% 125%; src: url(${font('archivo-latin.woff2')}) format('woff2'); }
@font-face { font-family: 'Archivo'; font-weight: 100 900; font-stretch: 62% 125%; src: url(${font('archivo-latin-ext.woff2')}) format('woff2'); unicode-range: U+0100-02BA, U+1E00-1EFF; }
@font-face { font-family: 'Geist'; font-weight: 300 700; src: url(${font('geist-latin.woff2')}) format('woff2'); }
@font-face { font-family: 'Geist Mono'; font-weight: 400 600; src: url(${font('geist-mono-latin.woff2')}) format('woff2'); }
@font-face { font-family: 'Geist Mono'; font-weight: 400 600; src: url(${font('geist-mono-symbols.woff2')}) format('woff2'); unicode-range: U+2000-2001, U+2004-2008, U+200A, U+23B8-23BD, U+2500-259F; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { position: relative; background: var(--bg); color: var(--fg); font-family: 'Geist', sans-serif; -webkit-font-smoothing: antialiased; }
.grid { position: absolute; inset: 0; opacity: .13;
  background-image: linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px);
  background-size: 60px 60px; background-position: -1px -1px; }
.in { position: absolute; inset: 56px 64px; display: flex; flex-direction: column; justify-content: space-between; }
.top, .bot { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; }
.mono { font-family: 'Geist Mono', monospace; font-size: 22px; letter-spacing: .04em; text-transform: uppercase; }
.dim { opacity: var(--dim, .72); }
.big { font-family: 'Archivo', sans-serif; font-weight: 900; font-stretch: 125%; line-height: .86; letter-spacing: -.045em; white-space: nowrap; }
.sig[data-mono] { font-family: 'Geist Mono', monospace; font-weight: 600; font-stretch: normal; letter-spacing: -.04em; }
.name { font-family: 'Archivo', sans-serif; font-weight: 800; font-stretch: 112%; font-size: 64px; line-height: 1; letter-spacing: -.03em; }
.tags { display: flex; gap: 10px; margin-top: 18px; flex-wrap: wrap; max-width: 820px; }
.tags span { font-family: 'Geist Mono', monospace; font-size: 19px; padding: 6px 12px; border-radius: 8px; border: 1.5px solid currentColor; opacity: .85; }
.lead { font-size: 32px; line-height: 1.25; max-width: 760px; font-weight: 450; }
.nowrap { white-space: nowrap; }
.dot { display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: #ff5b2e; margin-right: 12px; vertical-align: 1px; }
`;

/* Réduit la taille d'un texte jusqu'à ce qu'il tienne dans sa largeur */
const FIT = `<script>
document.fonts.ready.then(() => {
  for (const el of document.querySelectorAll('[data-fit]')) {
    let s = parseFloat(el.dataset.fit);
    el.style.fontSize = s + 'px';
    while (el.scrollWidth > el.clientWidth && s > 20) { s -= 2; el.style.fontSize = s + 'px'; }
  }
  document.body.dataset.ready = '1';
});
</script>`;

/* Opacité des textes secondaires : la plus faible qui garde un contraste de 4,5:1 (même règle que --muted sur le site) */
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
function dim(bg, fg) {
    const B = hex(bg), F = hex(fg);
    for (let a = 0.72; a < 1; a += 0.01) if (ratio(F.map((f, i) => Math.round(f * a + B[i] * (1 - a))), B) >= 4.5) return a.toFixed(2);
    return '1';
}
const page = (vars, body) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${CSS}</style></head>
<body style="${vars}"><div class="grid"></div><div class="in">${body}</div>${FIT}</body></html>`;

const HOME = {
    fr: { job: 'Développeur full-stack', lead: 'Intranets en production, applications web chiffrées de bout en bout, extensions navigateur, serveurs.' },
    en: { job: 'Full-stack developer', lead: 'Intranets in production, end-to-end encrypted web apps, browser extensions, servers.' },
};

const jobs = [];
for (const lang of ['fr', 'en']) {
    jobs.push([`accueil-${lang}`, page(`--bg:#2430e6;--fg:#eeeee9;--dim:${dim('#2430e6', '#eeeee9')}`, `
        <div class="top"><span class="mono"><span class="dot"></span>${HOME[lang].job}</span><span class="mono dim">Portfolio</span></div>
        <div><div class="big" data-fit="168" style="width:100%">MATHIS</div><div class="big" data-fit="168" style="width:100%">BERNARDÉ</div></div>
        <div class="bot"><p class="lead">${HOME[lang].lead}</p><span class="mono dim nowrap">mathis-bernarde<br>.duckdns.org</span></div>`)]);
}
for (const raw of PROJECTS) for (const lang of ['fr', 'en']) {
    // Même fusion que L() dans app.js : seuls les champs traduits changent
    const p = lang === 'en' ? { ...raw, ...(PROJECTS_EN[raw.id] || {}), cover: raw.cover, stack: raw.stack } : raw;
    jobs.push([lang === 'en' ? `${p.id}-en` : p.id, page(`--bg:${p.cover.bg};--fg:${p.cover.fg};--dim:${dim(p.cover.bg, p.cover.fg)}`, `
        <div class="top"><span class="mono">Mathis Bernardé · ${esc((lang === 'en' ? CATS_EN : CATS)[p.cat])}</span><span class="mono dim">${esc(p.year)}</span></div>
        <div class="big sig" data-fit="200" style="width:100%"${p.cover.mono ? ' data-mono' : ''}>${esc(p.cover.sig)}</div>
        <div class="bot"><div><p class="name">${esc(p.name)}</p><div class="tags">${p.stack.slice(0, 4).map((s) => `<span>${esc(s)}</span>`).join('')}</div></div>
        <span class="mono dim">mathis-bernarde<br>.duckdns.org</span></div>`)]);
}

const out = join(ROOT, 'assets/img/og');
mkdirSync(out, { recursive: true });
const tmp = join(tmpdir(), `og-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, html] of jobs) {
    const f = join(tmp, name + '.html');
    writeFileSync(f, html);
    await tab.goto(pathToFileURL(f).href);
    await tab.waitForSelector('body[data-ready="1"]');
    await tab.screenshot({ path: join(out, name + '.png') });
}
await browser.close();
rmSync(tmp, { recursive: true });
console.log(`${jobs.length} images écrites dans assets/img/og/`);
