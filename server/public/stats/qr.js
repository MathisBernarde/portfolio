/* ==========================================================================
   QR code (ISO/IEC 18004), mode octet, versions 1 à 10, correction L/M/Q/H.
   Sans dépendance. Sert aux liens courts imprimés (CV) et à la double authentification.
   QR.matrix(texte, 'M')         → tableau de lignes de booléens (true = noir)
   QR.svg(texte, { ecl, border }) → chaîne SVG
   ========================================================================== */
(function (root) {
    'use strict';

    /* Blocs par version et niveau : [codes correcteurs par bloc, nb blocs groupe 1, données par bloc g1, nb blocs g2, données g2] */
    const BLOCKS = {
        L: [null, [7, 1, 19, 0, 0], [10, 1, 34, 0, 0], [15, 1, 55, 0, 0], [20, 1, 80, 0, 0], [26, 1, 108, 0, 0], [18, 2, 68, 0, 0], [20, 2, 78, 0, 0], [24, 2, 97, 0, 0], [30, 2, 116, 0, 0], [18, 2, 68, 2, 69]],
        M: [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]],
        Q: [null, [13, 1, 13, 0, 0], [22, 1, 22, 0, 0], [18, 2, 17, 0, 0], [26, 2, 24, 0, 0], [18, 2, 15, 2, 16], [24, 4, 19, 0, 0], [18, 2, 14, 4, 15], [22, 4, 18, 2, 19], [20, 4, 16, 4, 17], [24, 6, 19, 2, 20]],
        H: [null, [17, 1, 9, 0, 0], [28, 1, 16, 0, 0], [22, 2, 13, 0, 0], [16, 4, 9, 0, 0], [22, 2, 11, 2, 12], [28, 4, 15, 0, 0], [26, 4, 13, 1, 14], [26, 4, 14, 2, 15], [24, 4, 12, 4, 13], [28, 6, 15, 2, 16]],
    };
    const ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
    const FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };
    const REMAINDER = [0, 0, 7, 7, 7, 7, 7, 0, 0, 0, 0];

    const dataCapacity = (v, ecl) => { const b = BLOCKS[ecl][v]; return b[1] * b[2] + b[3] * b[4]; };

    /* ---------------- Reed-Solomon sur GF(256), polynôme 0x11D */
    function gmul(x, y) {
        let z = 0;
        for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; }
        return z & 0xff;
    }
    function rsDivisor(deg) {
        const r = new Array(deg).fill(0);
        r[deg - 1] = 1;
        let root = 1;
        for (let i = 0; i < deg; i++) {
            for (let j = 0; j < r.length; j++) { r[j] = gmul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
            root = gmul(root, 0x02);
        }
        return r;
    }
    function rsRemainder(data, div) {
        const r = div.map(() => 0);
        for (const b of data) {
            const f = b ^ r.shift();
            r.push(0);
            div.forEach((c, i) => { r[i] ^= gmul(c, f); });
        }
        return r;
    }

    /* ---------------- Données : mode octet, remplissage, blocs, entrelacement */
    function codewords(bytes, v, ecl) {
        const bits = [];
        const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
        put(0b0100, 4);
        put(bytes.length, v < 10 ? 8 : 16);
        bytes.forEach((b) => put(b, 8));
        const cap = dataCapacity(v, ecl) * 8;
        put(0, Math.min(4, cap - bits.length));
        while (bits.length % 8) bits.push(0);
        for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8);
        const data = [];
        for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

        const [ec, n1, d1, n2, d2] = BLOCKS[ecl][v];
        const div = rsDivisor(ec);
        const blocks = [];
        let k = 0;
        for (let i = 0; i < n1 + n2; i++) {
            const len = i < n1 ? d1 : d2;
            const d = data.slice(k, k + len);
            k += len;
            blocks.push({ d, e: rsRemainder(d, div) });
        }
        const out = [];
        for (let i = 0; i < Math.max(d1, d2); i++) blocks.forEach((b) => { if (i < b.d.length) out.push(b.d[i]); });
        for (let i = 0; i < ec; i++) blocks.forEach((b) => out.push(b.e[i]));
        return out;
    }

    /* ---------------- Matrice */
    function build(bytes, v, ecl, mask) {
        const size = v * 4 + 17;
        const m = Array.from({ length: size }, () => new Array(size).fill(false));
        const fn = Array.from({ length: size }, () => new Array(size).fill(false));
        const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };

        // motifs de repérage + séparateurs
        const finder = (cx, cy) => {
            for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
                const x = cx + dx, y = cy + dy;
                if (x < 0 || y < 0 || x >= size || y >= size) continue;
                const d = Math.max(Math.abs(dx), Math.abs(dy));
                set(x, y, d !== 2 && d !== 4);
            }
        };
        finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
        // lignes de synchronisation
        for (let i = 0; i < size; i++) { if (!fn[6][i]) set(i, 6, i % 2 === 0); if (!fn[i][6]) set(6, i, i % 2 === 0); }
        // motifs d'alignement
        const al = ALIGN[v];
        al.forEach((y, i) => al.forEach((x, j) => {
            if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }));
        // zones réservées : format (rempli à la fin) et version
        const format = (msk) => {
            const data = (FORMAT_BITS[ecl] << 3) | msk;
            let rem = data;
            for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
            const bits = ((data << 10) | rem) ^ 0x5412;
            const b = (i) => ((bits >>> i) & 1) === 1;
            for (let i = 0; i <= 5; i++) set(8, i, b(i));
            set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
            for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
            for (let i = 0; i < 8; i++) set(size - 1 - i, 8, b(i));
            for (let i = 8; i < 15; i++) set(8, size - 15 + i, b(i));
            set(8, size - 8, true); // module sombre
        };
        format(0);
        if (v >= 7) {
            let rem = v;
            for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
            const bits = (v << 12) | rem;
            for (let i = 0; i < 18; i++) {
                const dark = ((bits >>> i) & 1) === 1, a = size - 11 + (i % 3), b = Math.floor(i / 3);
                set(a, b, dark); set(b, a, dark);
            }
        }
        // données en zigzag
        const data = codewords(bytes, v, ecl);
        const total = data.length * 8 + REMAINDER[v];
        let i = 0;
        for (let right = size - 1; right >= 1; right -= 2) {
            if (right === 6) right = 5;
            for (let vert = 0; vert < size; vert++) {
                for (let j = 0; j < 2; j++) {
                    const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
                    if (fn[y][x] || i >= total) continue;
                    m[y][x] = i < data.length * 8 ? ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1 : false;
                    i++;
                }
            }
        }
        // masque
        const MASKS = [
            (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
            (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
            (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
        ];
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[mask](x, y)) m[y][x] = !m[y][x];
        format(mask);
        return m;
    }

    /* ---------------- Pénalités (choix du masque le plus lisible) */
    function penalty(m) {
        const n = m.length;
        let p = 0;
        const line = (get) => {
            for (let a = 0; a < n; a++) {
                let run = 1;
                for (let b = 1; b <= n; b++) {
                    if (b < n && get(a, b) === get(a, b - 1)) { run++; continue; }
                    if (run >= 5) p += 3 + (run - 5);
                    run = 1;
                }
                // motif 1:1:3:1:1 précédé ou suivi de 4 modules clairs
                for (let b = 0; b + 11 <= n; b++) {
                    const s = Array.from({ length: 11 }, (_, k) => (get(a, b + k) ? 1 : 0)).join('');
                    if (s === '10111010000' || s === '00001011101') p += 40;
                }
            }
        };
        line((r, c) => m[r][c]);
        line((c, r) => m[r][c]);
        for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
            const c = m[y][x];
            if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3;
        }
        const dark = m.reduce((s, r) => s + r.filter(Boolean).length, 0);
        p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
        return p;
    }

    function matrix(text, ecl = 'M', forceMask = null) {
        const bytes = Array.from(new TextEncoder().encode(String(text)));
        let v = 1;
        while (v <= 10 && dataCapacity(v, ecl) < bytes.length + 2 + (v < 10 ? 0 : 1)) v++;
        if (v > 10) throw new Error('Texte trop long pour un QR code de version 10');
        if (forceMask !== null) return build(bytes, v, ecl, forceMask);
        let best = null, bestP = Infinity;
        for (let k = 0; k < 8; k++) {
            const m = build(bytes, v, ecl, k);
            const p = penalty(m);
            if (p < bestP) { best = m; bestP = p; }
        }
        return best;
    }

    function svg(text, { ecl = 'M', border = 4, fg = '#0f1013', bg = '#ffffff', size = null } = {}) {
        const m = matrix(text, ecl);
        const n = m.length + border * 2;
        let d = '';
        m.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + border} ${y + border}h1v1h-1z`; }));
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}"${size ? ` width="${size}" height="${size}"` : ''} shape-rendering="crispEdges">`
            + `<rect width="${n}" height="${n}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
    }

    root.QR = { matrix, svg, version: (text, ecl = 'M') => (matrix(text, ecl).length - 17) / 4 };
})(typeof window !== 'undefined' ? window : globalThis);
