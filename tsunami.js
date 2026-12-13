/* ==========================================================================
   TSUNAMI — bascule de langue
   --------------------------------------------------------------------------
   1. Une copie figée de la page (ancienne langue) recouvre l'écran.
   2. La vraie page passe dans la nouvelle langue, cachée dessous.
   3. Une vague WebGL traverse l'écran depuis le bouton de langue :
      - devant elle, la copie ; chaque bloc touché est arraché et roule dans l'eau ;
      - derrière elle, la page traduite apparaît, encore mouillée.
   Sans dépendance. Repli 2D si WebGL est indisponible.
   ========================================================================== */
(function () {
    'use strict';

    const MOBILE = window.matchMedia('(max-width: 720px), (pointer: coarse)').matches;
    const DPR = Math.min(window.devicePixelRatio || 1, MOBILE ? 1 : 1.5);
    const DURATION = MOBILE ? 2100 : 2600;
    const MAX_DEBRIS = MOBILE ? 18 : 44;

    /* Blocs qui peuvent être emportés (et révélés ensuite) */
    const BLOCKS = [
        '.brand', '.topnav a', '.lang', '.topcta', '.menubtn',
        '.hero__kicker', '.hero__line', '.hero__lead', '.hero__sub', '.hero__cta .btn', '.crypto',
        '.proof', '.eyebrow', '.h2', '.step', '.flagship__links .btn', '.arch__node', '.packet', '.arch__cap', '.stackline li',
        '.feature__lead', '.flow__node', '.flow__arrow', '.modules li', '.figures > div', '.feature__cta > *',
        '.now', '.chip', '.card', '.more li', '.matrix-wrap', '.skills__also',
        '.path__legend li', '.tl', '.path__today', '.path__detail',
        '.about__photo', '.about__text > p', '.about__cta .btn',
        '.contact__title > span', '.mail', '.contact__note', '.socials li', '.form__type', '.field', '.form__privacy', '.form__foot',
        '.footer > *',
    ].join(',');

    /* ---------------------------------------------------------------- Shaders */
    const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
    const FS = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uFront, uBack, uLayer, uDpr, uW;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.02+vec2(1.7,9.2); a*=.5; } return v; }
void main(){
  vec2 fc = gl_FragCoord.xy / uDpr;
  float x = fc.x, y = uRes.y - fc.y, yn = y / uRes.y;
  /* Front de vague : crête qui s'enroule vers l'avant en haut, bord déchiqueté */
  float curl = pow(max(0., 1. - yn * 1.25), 2.6) * .18 * uW;
  float front = uFront - curl + (fbm(vec2(yn * 7., uTime * 1.3)) - .5) * 70.;
  float back = uBack + (fbm(vec2(yn * 5. + 4., uTime * .8)) - .5) * 120. + sin(yn * 11. + uTime * 4.) * 14.;
  float d = x - front;
  if (uLayer < .5) {
    /* Corps de la vague (sous les débris) */
    if (d < 0. || x > back) { gl_FragColor = vec4(0.); return; }
    float k = clamp(d / max(back - front, 1.), 0., 1.);
    vec3 deep = vec3(.035, .055, .30), ultra = vec3(.141, .188, .902), cyan = vec3(.36, .80, .96);
    vec3 col = mix(cyan, ultra, smoothstep(0., .22, k));
    col = mix(col, deep, smoothstep(.15, 1., yn) * .75 + k * .15);
    float s = fbm(vec2((x + uTime * 520.) / 160., y / 38.));
    col += vec3(.25, .35, .6) * smoothstep(.55, .8, s) * .35;
    float c = fbm(vec2((x + uTime * 300.) / 60., (y - uTime * 40.) / 60.));
    col += vec3(.5, .7, 1.) * pow(c, 4.) * .9 * (1. - yn);
    float lip = 1. - smoothstep(0., 16., d);
    float foam = max(lip, smoothstep(.5, .72, fbm(vec2(y / 18., (x + uTime * 350.) / 18.))) * (1. - smoothstep(10., 90., d)));
    foam = max(foam, smoothstep(.45, .7, fbm(vec2(x / 26. + uTime * 3., y / 26.))) * (1. - smoothstep(0., .22, yn)) * (1. - smoothstep(0., 220., d)));
    col = mix(col, vec3(.95, .98, 1.), clamp(foam, 0., 1.));
    float tail = smoothstep(0., 120., back - x);
    float lace = smoothstep(.55, .7, fbm(vec2(x / 20., y / 20. + uTime)));
    col = mix(col, vec3(.9, .95, 1.), lace * (1. - tail) * .8);
    float a = max(tail, lace * (1. - tail) * .7);
    gl_FragColor = vec4(col * a, a);
  } else {
    /* Surface (au-dessus des débris) : teinte translucide, écume, reflet mouillé derrière */
    vec4 o = vec4(0.);
    if (d >= 0. && x <= back) {
      vec3 tint = mix(vec3(.2, .5, .95), vec3(.08, .12, .6), yn);
      float a = .38 + .2 * smoothstep(.3, 1., yn);
      float s = fbm(vec2((x + uTime * 600.) / 120., y / 24.));
      vec3 col = tint + vec3(.6, .8, 1.) * smoothstep(.6, .85, s) * .6;
      float lip = 1. - smoothstep(0., 40., d);
      a = max(a, lip * .9);
      col = mix(col, vec3(1.), lip);
      a *= smoothstep(0., 140., back - x);
      o = vec4(col * a, a);
    } else if (x > back && x < back + 220.) {
      float q = 1. - (x - back) / 220.;
      float r = .5 + .5 * sin(x / 9. + y / 31. + uTime * 6.);
      float a = q * q * .2 * (.6 + .4 * r);
      o = vec4(vec3(.7, .85, 1.) * a, a);
    }
    gl_FragColor = o;
  }
}`;

    function glLayer(canvas) {
        const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, depth: false });
        if (!gl) return null;
        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
        const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
        if (!vs || !fs) return null;
        const prog = gl.createProgram();
        gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
        gl.useProgram(prog);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const u = {};
        ['uRes', 'uTime', 'uFront', 'uBack', 'uLayer', 'uDpr', 'uW'].forEach((n) => { u[n] = gl.getUniformLocation(prog, n); });
        return (layer, w, h, time, front, back) => {
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.uniform2f(u.uRes, w, h); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uFront, front);
            gl.uniform1f(u.uBack, back); gl.uniform1f(u.uLayer, layer); gl.uniform1f(u.uDpr, DPR); gl.uniform1f(u.uW, w);
            gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
    }

    /* Repli sans WebGL : une vague dessinée en 2D */
    function flatLayer(canvas) {
        const ctx = canvas.getContext('2d');
        return (layer, w, h, time, front, back) => {
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
            ctx.clearRect(0, 0, w, h);
            if (layer > 0.5) return;
            const g = ctx.createLinearGradient(front, 0, back, 0);
            g.addColorStop(0, '#eaf6ff'); g.addColorStop(0.06, '#5bcdf5'); g.addColorStop(0.3, '#2430e6'); g.addColorStop(0.85, '#0b1352'); g.addColorStop(1, 'rgba(11,19,82,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            for (let y = 0; y <= h; y += 12) {
                const yn = y / h;
                const fx = front - Math.pow(Math.max(0, 1 - yn * 1.25), 2.6) * 0.18 * w + Math.sin(yn * 14 + time * 5) * 18;
                y === 0 ? ctx.moveTo(fx, y) : ctx.lineTo(fx, y);
            }
            for (let y = h; y >= 0; y -= 12) ctx.lineTo(back + Math.sin(y / 40 + time * 4) * 20, y);
            ctx.closePath();
            ctx.fill();
        };
    }

    /* ---------------------------------------------------------------- Outils */
    const el = (tag, cls, css) => { const n = document.createElement(tag); if (cls) n.className = cls; if (css) n.style.cssText = css; return n; };
    const visible = (r, W, H) => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W;

    /* Les blocs visibles à l'écran, sans doublon parent / enfant */
    function pickBlocks(root, W, H, limit, selector = BLOCKS) {
        const out = [];
        root.querySelectorAll(selector).forEach((n) => {
            if (root === document && n.closest('.ts-root')) return;
            const r = n.getBoundingClientRect();
            if (!visible(r, W, H) || r.width * r.height > W * H * 0.7) return;
            if (out.some((o) => o.n.contains(n))) return;
            for (let i = out.length - 1; i >= 0; i--) if (n.contains(out[i].n)) out.splice(i, 1);
            out.push({ n, r });
        });
        out.sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
        return out.slice(0, limit);
    }

    /* Copie un bloc dans la couche des débris en recréant ses ancêtres en display:contents,
       pour qu'il garde exactement ses styles (couleurs du thème, typo, variables CSS). */
    function detach(node, r, host, stop) {
        const chain = [];
        for (let a = node.parentElement; a && a !== stop; a = a.parentElement) if (!a.classList.contains('ts-page')) chain.unshift(a);
        let parent = host;
        chain.forEach((a) => {
            const c = a.cloneNode(false);
            c.removeAttribute('id');
            c.classList.add('ts-chain');
            c.style.cssText = 'display:contents';
            parent.appendChild(c);
            parent = c;
        });
        const c = node.cloneNode(true);
        c.classList.add('ts-debris');
        c.style.cssText += `;position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;margin:0;box-sizing:border-box;transform-origin:50% 50%;will-change:transform,filter,opacity;`;
        parent.appendChild(c);
        node.style.visibility = 'hidden';
        return c;
    }

    /* Copie d'un conteneur où seuls les enfants visibles sont clonés.
       Les autres deviennent un bloc vide de même hauteur (écart jusqu'à l'enfant suivant).
       Si un enfant a une marge verticale (les marges fusionnent), on copie tout : plus lent mais exact. */
    function copyVisible(container, H) {
        const kids = Array.from(container.children);
        const rects = kids.map((k) => k.getBoundingClientRect());
        const margins = kids.some((k) => { const cs = getComputedStyle(k); return parseFloat(cs.marginTop) || parseFloat(cs.marginBottom) || cs.position === 'absolute' || cs.position === 'fixed'; });
        if (margins || getComputedStyle(container).display !== 'block') return container.cloneNode(true);
        const copy = container.cloneNode(false);
        const end = container.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(container).paddingBottom) || 0);
        kids.forEach((k, i) => {
            const r = rects[i];
            if (r.bottom > -60 && r.top < H + 60) { copy.appendChild(k.cloneNode(true)); return; }
            const next = i + 1 < kids.length ? rects[i + 1].top : end;
            copy.appendChild(el('div', 'ts-gap', `display:block;margin:0;padding:0;height:${Math.max(0, next - r.top)}px;`));
        });
        return copy;
    }

    /* ---------------------------------------------------------------- Animation */
    async function run(swap, origin) {
        const DUR = DURATION * (window.__TS_SLOW || 1); // __TS_SLOW : ralenti pour les tests
        const W = document.documentElement.clientWidth, H = window.innerHeight;
        const html = document.documentElement;

        // Fige le défilement pendant la vague
        html.style.setProperty('--sbw', (window.innerWidth - W) + 'px');
        html.classList.add('is-locked', 'is-tsunami');

        const root = el('div', 'ts-root', 'position:fixed;inset:0;z-index:2147483000;pointer-events:auto;cursor:progress;');
        document.body.appendChild(root);

        /* 1. Copie figée de la page, dans l'ancienne langue.
              Seules les sections visibles sont copiées ; les autres sont remplacées par un vide
              de même hauteur. Copier toute la page doublait le DOM et la mise en page
              (~2 000 nœuds de plus, 150 ms sur un téléphone moyen). */
        const old = el('div', 'ts-old', `position:absolute;inset:0;overflow:hidden;background:${getComputedStyle(document.body).backgroundColor};`);
        const page = el('div', 'ts-page', `position:absolute;left:0;top:${-window.scrollY}px;width:${W}px;`);
        const topbar = document.querySelector('.topbar').cloneNode(true);
        page.append(copyVisible(document.querySelector('main'), H), copyVisible(document.querySelector('.footer'), H));
        old.append(page, topbar);
        [page, topbar].forEach((n) => n.querySelectorAll('[id],[data-i18n],[data-i18n-attr],[data-split]').forEach((x) => {
            x.removeAttribute('id'); x.removeAttribute('data-i18n'); x.removeAttribute('data-i18n-attr'); x.removeAttribute('data-split');
        }));
        root.appendChild(old);
        // La copie recouvre l'écran : on laisse le navigateur l'afficher avant la suite,
        // pour découper le travail en tâches courtes (pas de gel de 200 ms sur mobile).
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

        /* 2. La vraie page change de langue, cachée dessous */
        swap();
        await new Promise((r) => setTimeout(r, 0));
        const fresh = pickBlocks(document, W, H, 400);
        fresh.forEach(({ n }) => n.classList.add('ts-pending'));

        /* 3. Couches de la vague */
        const mkCanvas = (z) => {
            const c = el('canvas', '', `position:absolute;inset:0;width:${W}px;height:${H}px;z-index:${z};`);
            c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
            root.appendChild(c);
            return c;
        };
        const cBody = mkCanvas(2);
        const debrisLayer = el('div', 'ts-debris-layer', 'position:absolute;inset:0;z-index:3;');
        root.appendChild(debrisLayer);
        const cSurf = mkCanvas(4);
        const cSpray = mkCanvas(5);
        const drawBody = glLayer(cBody) || flatLayer(cBody);
        const drawSurf = glLayer(cSurf) || flatLayer(cSurf);
        const spray = cSpray.getContext('2d');

        const oldBlocks = pickBlocks(old, W, H, 400);
        const ox = origin ? origin.left + origin.width / 2 : W;
        const startFront = Math.max(W, ox) + W * 0.22;
        const BAND = Math.max(W * 0.5, 420);
        // Le dos de la vague (front + BAND, plus ses remous) doit avoir quitté l'écran à la fin.
        // Sur mobile la vague est plus large que l'écran : -W * 0.62 la laissait coupée au bord gauche.
        const endFront = Math.min(-W * 0.62, -BAND * 0.85 - 150);
        const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

        const debris = [];
        const particles = [];
        let swallowed = 0;
        const t0 = performance.now();
        let last = t0, prevFront = startFront;

        await new Promise((resolve) => {
            const frame = (now) => {
                const k = Math.min(1, (now - t0) / DUR);
                const dt = Math.min(0.05, (now - last) / 1000) / (window.__TS_SLOW || 1);
                last = now;
                const time = (now - t0) / 1000 / (window.__TS_SLOW || 1);
                const front = startFront + (endFront - startFront) * ease(k);
                const back = front + BAND * Math.min(1, k * 4) * (1 - 0.15 * k);
                const speed = (prevFront - front) / Math.max(dt, 0.001); // px/s vers la gauche
                prevFront = front;

                /* Copie : visible seulement devant la vague (+ léger tremblement à l'impact) */
                const cut = Math.max(0, front + 40);
                old.style.webkitMaskImage = old.style.maskImage = `linear-gradient(to right, #000 ${cut}px, transparent ${cut + 1}px)`;
                const shake = front < W && front > W * 0.2 ? (1 - k) * 2.2 : 0;
                page.style.transform = shake ? `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)` : '';

                /* Les blocs atteints par le front sont arrachés */
                for (const b of oldBlocks) {
                    if (b.gone || front > b.r.right - b.r.width * 0.25) continue;
                    b.gone = true;
                    if (swallowed >= MAX_DEBRIS) { b.n.style.visibility = 'hidden'; continue; }
                    swallowed++;
                    const node = detach(b.n, b.r, debrisLayer, old);
                    const heavy = Math.min(1, (b.r.width * b.r.height) / (W * H * 0.15));
                    debris.push({
                        node, x: 0, y: 0, rot: 0, age: 0,
                        vx: -speed * (0.35 + Math.random() * 0.25),
                        vy: -(140 + Math.random() * 320) * (1 - heavy * 0.6),
                        vr: (Math.random() - 0.5) * (220 - heavy * 160),
                        sink: 0.5 + Math.random() * 0.5,
                    });
                }

                /* Débris : emportés, soulevés, ils tournent et s'enfoncent dans l'eau */
                for (const d of debris) {
                    d.age += dt;
                    d.vx += (-speed * 0.7 - d.vx) * dt * 1.6;  // le courant les entraîne
                    d.vy += 620 * d.sink * dt;
                    d.vy *= 1 - 0.9 * dt;                      // frottement de l'eau
                    d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
                    const s = Math.max(0.45, 1 - d.age * 0.32);
                    const blur = Math.min(5, d.age * 3.2);
                    d.node.style.transform = `translate(${d.x}px, ${d.y}px) rotate(${d.rot}deg) scale(${s})`;
                    d.node.style.filter = `blur(${blur}px) saturate(${1 - Math.min(.6, d.age * .5)}) brightness(${1 - Math.min(.35, d.age * .25)})`;
                    d.node.style.opacity = String(Math.max(0, 1 - Math.max(0, d.age - 0.7) * 1.1));
                }
                // Les débris disparaissent quand l'eau se retire (devant le front, la vague les pousse)
                debrisLayer.style.webkitMaskImage = debrisLayer.style.maskImage =
                    `linear-gradient(to right, #000 0px, #000 ${back - 170}px, transparent ${back - 30}px)`;

                /* La page traduite apparaît quand l'eau se retire */
                for (const f of fresh) {
                    if (f.shown || back > f.r.left + f.r.width * 0.5) continue;
                    f.shown = true;
                    f.n.classList.add('ts-in');
                    f.n.classList.remove('ts-pending');
                }

                /* Embruns arrachés à la crête et au front */
                if (front > -W * 0.2 && front < W + 40) {
                    const n = MOBILE ? 3 : 7;
                    for (let i = 0; i < n; i++) {
                        const top = Math.random() < 0.6;
                        const yy = top ? Math.random() * H * 0.35 : Math.random() * H;
                        const yn = yy / H;
                        const fx = front - Math.pow(Math.max(0, 1 - yn * 1.25), 2.6) * 0.18 * W;
                        particles.push({
                            x: fx + Math.random() * 20, y: yy,
                            vx: -speed * (0.6 + Math.random() * 0.7) - 80, vy: -(80 + Math.random() * (top ? 520 : 200)),
                            r: 0.8 + Math.random() * (top ? 3.2 : 2), life: 0.5 + Math.random() * 0.7, age: 0,
                        });
                    }
                }
                spray.setTransform(DPR, 0, 0, DPR, 0, 0);
                spray.clearRect(0, 0, W, H);
                for (let i = particles.length - 1; i >= 0; i--) {
                    const p = particles[i];
                    p.age += dt;
                    if (p.age > p.life) { particles.splice(i, 1); continue; }
                    p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
                    const a = (1 - p.age / p.life) * 0.85;
                    spray.fillStyle = `rgba(240,248,255,${a})`;
                    spray.beginPath(); spray.arc(p.x, p.y, p.r, 0, Math.PI * 2); spray.fill();
                }

                drawBody(0, W, H, time, front, back);
                drawSurf(1, W, H, time, front, back);

                if (k < 1 || particles.length) requestAnimationFrame(frame); else resolve();
            };
            requestAnimationFrame(frame);
        });

        /* Nettoyage */
        fresh.forEach((f) => { f.n.classList.remove('ts-pending'); f.n.classList.add('ts-in'); });
        root.remove();
        html.classList.remove('is-locked', 'is-tsunami');
        setTimeout(() => fresh.forEach((f) => f.n.classList.remove('ts-in')), 900);
    }

    window.Tsunami = { run, pickBlocks, detach, BLOCKS }; // pickBlocks / detach servent aussi à gravity.js
})();
