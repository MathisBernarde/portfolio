// Outils communs aux vidéos des projets : plateau, enregistrement image par image (CDP), montage ffmpeg.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const STAGE = path.join(__dirname, 'stage');
const FONTS = path.join(__dirname, '..', '..', 'assets', 'fonts');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Copie le plateau (et les polices du portfolio) dans un dossier. */
function copyStage(dir) {
    fs.mkdirSync(path.join(dir, 'fonts'), { recursive: true });
    for (const f of fs.readdirSync(STAGE)) fs.copyFileSync(path.join(STAGE, f), path.join(dir, f));
    for (const f of ['archivo-latin.woff2', 'geist-latin.woff2', 'geist-mono-latin.woff2']) fs.copyFileSync(path.join(FONTS, f), path.join(dir, 'fonts', f));
}

/**
 * Enregistreur : capture chaque image peinte par Chrome (Page.startScreencast) avec son horodatage,
 * puis ffmpeg en fait une vidéo à cadence fixe. Les images ne changent que si l'écran change.
 */
async function recorder(page, dir) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    let on = false;
    cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
        if (on) {
            const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
            fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
            frames.push({ file, t: metadata.timestamp });
        }
        cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    });
    return {
        async start() {
            on = true;
            await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
            this.t0 = Date.now() / 1000;
        },
        async stop(holdSeconds = 1) {
            const end = Date.now() / 1000; // une image fixe à la fin (carte de fin) ne produit plus d'images : la garder jusqu'ici
            await cdp.send('Page.stopScreencast');
            on = false;
            const dur = frames.length ? frames[frames.length - 1].t - frames[0].t : 0;
            console.log(`  ${frames.length} images en ${dur.toFixed(1)} s (${(frames.length / dur).toFixed(1)} images/s)`);
            const lines = [];
            frames.forEach((f, i) => {
                const d = i + 1 < frames.length ? frames[i + 1].t - f.t : Math.max(holdSeconds, end - f.t);
                lines.push(`file '${f.file}'`, `duration ${Math.max(0.001, d).toFixed(4)}`);
            });
            lines.push(`file '${frames[frames.length - 1].file}'`);
            fs.writeFileSync(path.join(dir, 'list.txt'), lines.join('\n'));
            return frames;
        },
    };
}

/** Assemble les images en MP4 : une version maître (haute qualité) et une version web (< 20 Mo) + affiche. */
function encode(dir, outBase, { posterAt = 3, crf = 24 } = {}) {
    const ff = (...a) => execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
    const master = path.join(dir, '..', path.basename(outBase) + '-maitre.mp4'); // hors du dépôt
    ff('-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
        '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', master);
    ff('-i', master, '-c:v', 'libx264', '-crf', String(crf), '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', outBase + '.mp4');
    ff('-ss', String(posterAt), '-i', master, '-frames:v', '1', '-vf', 'scale=1600:-2', '-q:v', '3', outBase + '.jpg');
    const mb = f => (fs.statSync(f).size / 1048576).toFixed(1) + ' Mo';
    console.log(`  ${outBase}.mp4 : ${mb(outBase + '.mp4')} · maître ${mb(master)}`);
}

module.exports = { copyStage, recorder, encode, wait, FFMPEG };
