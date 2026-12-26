// 3. sezon (Masal) parçaları ile mağazadaki Büyücü ve Peri paketleri.
import * as THREE from 'three';
import { once, mat, part, cyl, sph, cone, tor, box, tex } from './kit.js';
import { TAU, SKIN, put, still, glow, strand, skull, on, ease, pop, small, shock } from './bosscosmetics.js';
import { ears, nose, blush, eyes, brows, band, half, wear, line, blob } from './charcosmetics.js';

const { sin, cos, abs, max, min, PI } = Math;
const INK = '#221a2b', GOLD = '#ffc928', rnd = (v) => (Math.random() - 0.5) * 2 * v, any = (l) => l[(Math.random() * l.length) | 0];
const gold = () => mat(GOLD, { emissive: '#7a4e00' });
const lathe = (key, pts, n = 32) => once(key, () => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), n));
const flat = (key, draw, depth = 0.03) => once(key, () => { const s = new THREE.Shape(); draw(s); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 14 }).translate(0, 0, -depth / 2); });
/** Kirpik, duyarga gibi ince parçalar için az köşeli boru. */
const thin = (key, pts, r) => once(key, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 7, r, 5));
/** Küçük süsler için az köşeli küre. */
const dot = (r) => once('kure' + r, () => new THREE.SphereGeometry(r, 9, 7));
/** Alt grubun parçalarını üst gruba taşır; sonra tek modelde birleşirler. */
const spill = (g, f) => { f.updateMatrix(); for (const m of [...f.children]) { m.updateMatrix(); m.matrix.premultiply(f.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); g.add(m); } };
const STAR = () => flat('masalyildiz', (s) => { for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 + PI / 2, r = i % 2 ? 0.48 : 1; s[i ? 'lineTo' : 'moveTo'](cos(a) * r * 0.1, sin(a) * r * 0.1); } });

// ---- Başlıklar: y=0 baş tepesi ----
export const HATS = {
  // Kafada duran kale kulesi, tepesinde dalgalanan bayrak
  hat_tower(g) {
    const stone = '#d9cbb4', dark = '#b5a288';
    g.add(part(cyl(0.4, 0.45, 0.2, 28), dark, 0, -0.1, 0), part(cyl(0.31, 0.36, 0.46, 28), stone, 0, 0.2, 0), part(cyl(0.39, 0.31, 0.1, 28), dark, 0, 0.46, 0));
    for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; g.add(put(part(box(0.15, 0.13, 0.1), stone, sin(a) * 0.35, 0.56, cos(a) * 0.35), 0, a)); }
    for (const [a, y] of [[0.5, 0.1], [1.7, 0.26], [2.8, 0.08], [3.9, 0.28], [5.2, 0.14], [5.9, 0.33]]) g.add(put(part(box(0.13, 0.07, 0.03), dark, sin(a) * 0.335, y, cos(a) * 0.335), 0, a));
    // Kapı ve pencere
    g.add(part(cyl(0.085, 0.085, 0.06, 20), '#6b3d1c', 0, 0.12, 0.335), part(box(0.17, 0.13, 0.06), '#6b3d1c', 0, 0.05, 0.34)); g.children.at(-2).rotation.x = PI / 2;
    g.add(part(box(0.09, 0.13, 0.05), mat('#ffe27a', { emissive: '#8a5a00' }), 0, 0.32, 0.315), part(cyl(0.02, 0.02, 0.38, 8), '#6b3d1c', 0, 0.62, 0), part(sph(0.035), gold(), 0, 0.82, 0));
    const f = part(flat('kulebayrak', (s) => { s.moveTo(0, 0); s.lineTo(0.36, -0.03); s.lineTo(0.25, -0.115); s.lineTo(0.36, -0.2); s.lineTo(0, -0.23); s.closePath(); }, 0.015), '#e0364c', 0.015, 0.79, 0); f.scale.setScalar(0.8); g.add(f);
    return (t, run) => { f.rotation.y = 0.5 + run * 1.05 + sin(t * (3.4 + run * 9)) * (0.3 - run * 0.1); };
  },
  // Yüzün üstünde duran ejderha başı
  hat_ejder(g) {
    const skin = '#3f8f6b', dark = '#2a6a50', belly = '#f2d487';
    g.add(put(part(half(0.505, 1.18), skin, 0, -0.45, -0.01), -0.3));
    const h = new THREE.Group(); h.position.set(0, 0, 0.17); g.add(h);
    h.add(put(part(sph(0.31), skin, 0, 0.02, -0.02), 0, 0, 0, 1.05, 0.66, 1.1), put(part(sph(0.22), skin, 0, -0.03, 0.26), 0, 0, 0, 1, 0.56, 1.05), put(part(sph(0.21), belly, 0, -0.075, 0.25), 0, 0, 0, 0.95, 0.4, 1));
    for (const s of [-1, 1]) {
      h.add(part(sph(0.038), dark, s * 0.09, 0.07, 0.43), part(sph(0.016), INK, s * 0.095, 0.085, 0.463));
      h.add(part(sph(0.09), mat('#ffd23d', { emissive: '#7a4e00' }), s * 0.18, 0.16, 0.1), put(part(sph(0.05), INK, s * 0.192, 0.165, 0.165), 0, 0, 0, 0.42, 1.35, 0.6), put(part(box(0.17, 0.05, 0.12), dark, s * 0.18, 0.245, 0.1), 0.2, 0, s * 0.42));
      h.add(part(strand('ejderboynuz' + s, [[s * 0.15, 0.17, -0.1], [s * 0.23, 0.34, -0.2], [s * 0.26, 0.45, -0.36], [s * 0.22, 0.6, -0.46]], 0.065, 0.1), belly, 0, 0, 0));
      h.add(put(part(cone(0.1, 0.32, 4), dark, s * 0.4, 0.05, -0.1), 0, 0, -s * 1.15, 1, 1, 0.35), put(part(cone(0.027, 0.09, 6), '#ffffff', s * 0.12, -0.12, 0.42), PI));
    }
    for (let i = 0; i < 4; i++) { const a = 0.1 + i * 0.42; g.add(put(part(cone(0.085 - i * 0.008, 0.2, 4), '#ff9a3c', 0, -0.45 + cos(a) * 0.56, -sin(a) * 0.56), -a, 0, 0, 0.5, 1, 1)); }
    return (t, run) => { h.rotation.x = -abs(sin(t * (1.4 + run * 8))) * (0.04 + run * 0.08); };
  },
  // Çiçek tacı ve duyargalar
  hat_per(g) {
    g.add(part(half(0.482, 1.72), '#ff9a4d', 0, -0.45, -0.012)); g.children[0].rotation.x = -0.94;
    for (const s of [-1, 1]) g.add(part(strand('perisac' + s, [[s * 0.1, -0.02, 0.36], [s * 0.36, -0.1, 0.3], [s * 0.47, -0.32, 0.12], [s * 0.5, -0.62, 0.05], [s * 0.42, -0.78, 0.08]], 0.1, 0.35), '#ff8a36', 0, 0, 0));
    g.add(put(part(tor(0.44, 0.03), '#5aa84a', 0, -0.13, 0), PI / 2 - 0.16));
    ['#ff7ab0', '#ffffff', '#c08bff', '#ff7ab0', '#ffffff', '#c08bff', '#ff7ab0', '#ffffff', '#c08bff'].forEach((c, i) => {
      const a = (i * TAU) / 9, f = new THREE.Group(); f.position.set(sin(a) * 0.45, -0.12 - cos(a) * 0.07 + 0.03, cos(a) * 0.45); f.rotation.set(-0.25, a, 0, 'YXZ');
      for (let k = 0; k < 5; k++) { const b = (k * TAU) / 5; f.add(put(part(dot(0.045), c, cos(b) * 0.055, sin(b) * 0.055, 0), 0, 0, 0, 1, 1, 0.5)); }
      f.add(part(dot(0.032), '#ffd23d', 0, 0, 0.022)); spill(g, f);
    });
    const list = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.12, 0.0, 0.08); p.add(part(thin('periduyarga' + s, [[0, 0, 0], [s * 0.05, 0.2, 0.02], [s * 0.15, 0.34, 0.08]], 0.015), '#7a4aa8', 0, 0, 0), still(part(dot(0.05), mat('#ffe98a', { emissive: '#c99a20' }), s * 0.15, 0.36, 0.08))); g.add(p); return [p, s]; });
    return (t, run) => { for (const [p, s] of list) p.rotation.z = -s * 0.08 + sin(t * (2.6 + run * 11) + s) * (0.08 + run * 0.16); };
  },
};

/** Alt grupları da birleştirilebilen parçalar: içlerinde tek başına oynayan gölgeli parça yok. */
export const DEEP = new Set(['hat_ejder', 'hat_per', 'face_buy', 'face_per', 'back_ejder', 'back_per']);
export const FACES = {
  // Kova miğfer: haç yarığı, delikler ve parlayan gözler
  face_migfer: { plate: ['#7d879b'], head: skull, build(g) {
    const steel = '#97a2b6', dark = '#5b6579';
    g.add(part(band(0.488, 0.44, 1.3, 0.482), steel, 0, 1.03, 0), part(band(0.494, 0.075, 0.8), '#0d0e16', 0, 1.1, 0));
    for (const y of [0.825, 1.235]) g.add(part(band(0.497, 0.045, 1.34), dark, 0, y, 0));
    for (const y of [1.045, 1.155]) g.add(part(band(0.499, 0.03, 0.86), gold(), 0, y, 0));
    g.add(part(box(0.05, 0.4, 0.03), gold(), 0, 1.03, 0.5)); for (const y of [0.84, 1.22]) g.add(put(part(sph(0.035), gold(), 0, y, 0.515), 0, 0, 0, 1, 1, 0.5));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const a = s * (0.22 + i * 0.16); g.add(put(part(cyl(0.016, 0.016, 0.02, 8), '#0d0e16', sin(a) * 0.49, 0.9 + j * 0.065, cos(a) * 0.49), PI / 2, 0, -a)); }
    const e = [-1, 1].map((s) => { const m = still(put(part(sph(0.042), mat('#ffd76a', { emissive: '#ff9a1f' }), s * 0.15, 1.1, 0.468), 0, s * 0.3, 0, 1.3, 0.7, 0.7)); g.add(m); return m; });
    return (t) => { const c = t % 3.9 < 0.12 ? 0.1 : 0.7; for (const m of e) m.scale.y = c; };
  } },
  // Uzun ak sakal, çalı kaşlar, yarım ay gözlük
  face_buy: { plate: [SKIN], head: skull, build(g) {
    ears(g); nose(g, 1.5, '#f2a07c'); blush(g, '#f5a08c');
    const w = '#f7f5fb', w2 = '#dcd8ea', b = new THREE.Group(); b.position.set(0, 0.92, 0.42); g.add(b);
    for (const [i, [x, l, z]] of [[-0.2, 0.36, -0.05], [-0.1, 0.5, 0.02], [0.2, 0.36, -0.05], [0.1, 0.5, 0.02], [0, 0.6, 0.05]].entries()) b.add(part(strand('aksakal' + i, [[x * 1.35, 0.03, z - abs(x) * 0.25], [x * 1.15, -l * 0.4, z + 0.09], [x * 0.55, -l, z + 0.07]], 0.095, 0.3), i % 2 ? w2 : w, 0, 0, 0));
    for (const s of [-1, 1]) {
      g.add(part(strand('akbiyik' + s, [on(s * 0.0, 0.945, 0.035), on(s * 0.11, 0.935, 0.05), on(s * 0.2, 0.88, 0.045), on(s * 0.27, 0.8, 0.04)], 0.045, 0.2), w, 0, 0, 0));
      g.add(part(strand('akkas' + s, [on(s * 0.27, 1.21, 0.03), on(s * 0.16, 1.265, 0.035), on(s * 0.05, 1.22, 0.03)], 0.042, 0.3), w, 0, 0, 0));
      g.add(put(part(tor(0.085, 0.011, PI), gold(), ...on(s * 0.145, 1.05, 0.05)), 0, s * 0.3, PI));
    }
    g.add(part(box(0.1, 0.012, 0.012), gold(), 0, 1.05, 0.535));
    const tick = eyes(g, { iris: '#6a4fd0', lids: [1.15, 1.15], r: 0.085, y: 1.1 });
    return (t, run = 0) => { tick(t); b.rotation.x = -0.05 + sin(t * 2) * 0.03 - run * 0.12; };
  } },
  // Çilli, ışıltılı gözlü peri
  face_per: { plate: ['#ffd9c2'], head: skull, build(g) {
    ears(g, '#ffd9c2'); nose(g, 0.85, '#ffc0a4'); blush(g, '#ff9fb5'); brows(g, 'perikas', '#e0762a', 0.015, -0.004, 0.017);
    for (const s of [-1, 1]) {
      for (const [x, y] of [[0.18, 1.0], [0.225, 0.985], [0.2, 0.96]]) g.add(put(part(dot(0.011), '#e0906c', ...on(s * x, y, 0.002)), 0, 0, 0, 1, 1, 0.4));
      g.add(put(part(cone(0.055, 0.2, 8), '#ffd9c2', s * 0.55, 1.13, 0.0), 0, 0, -s * 0.95, 1, 1, 0.6));
      for (const [k, dx, dy] of [[0, 0.255, 1.165], [1, 0.27, 1.125]]) g.add(part(thin(`perikirpik${s}${k}`, [on(s * 0.215, 1.12 + (1 - k) * 0.03, 0.02), on(s * dx, dy, 0.02)], 0.009), INK, 0, 0, 0));
    }
    g.add(put(part(tor(0.06, 0.013, PI), '#c4475e', ...on(0, 0.91, 0.006)), 0.1, 0, PI));
    return eyes(g, { iris: '#2fae8c', lids: [0.45, 0.45], skin: '#ffc4dc', r: 0.108 });
  } },
};

export const PATTERNS = {
  // Gövdeyi saran levha zırh; mağazadaki Aslan zırhından farkı: önlük yok, perçinli koyu çelik ve ejder arması
  pat_zirh: () => wear('zirhkiyafet', { limb: '#5b6579', top: '#97a2b6' }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    bar('#7d879b', y0 - 8, h); bar('#a9b4c8', y0 - 8, 62); bar(GOLD, y0 - 12, 8);
    for (const [y, c] of [[54, '#97a2b6'], [82, '#8791a6'], [110, '#7d879b'], [138, '#727c91'], [166, '#677186']]) { bar('#4a5366', y0 + y - 4, 5); bar(c, y0 + y + 1, 23); for (let x = 16; x < w; x += 48) dot('#dfe5ef', x - cx, y0 + y + 12, 3.5); }
    g.strokeStyle = '#4a5366'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, y0 - 8); g.lineTo(cx, y0 + 50); g.stroke();
    poly('#8f1f30', [-34, y0], [34, y0], [34, y0 + 40], [0, y0 + 68], [-34, y0 + 40]); poly('#c4283f', [-28, y0 + 5], [28, y0 + 5], [28, y0 + 37], [0, y0 + 60], [-28, y0 + 37]);
    poly(GOLD, [-18, y0 + 36], [-6, y0 + 12], [0, y0 + 24], [8, y0 + 10], [20, y0 + 18], [10, y0 + 28], [16, y0 + 42], [2, y0 + 36], [-4, y0 + 48]);
    bar('#4a2c14', y0 + 102, 14); g.fillStyle = GOLD; g.fillRect(cx - 17, y0 + 97, 34, 24); g.fillStyle = '#4a2c14'; g.fillRect(cx - 8, y0 + 104, 16, 10);
  }),
  pat_pul: () => ({
    limb: '#2a6a50',
    map: tex('ejderpul', 512, 256, (g, w, h) => {
      g.fillStyle = '#2f7a5a'; g.fillRect(0, 0, w, h);
      const cols = ['#3f8f6b', '#4aa67c', '#37845f', '#58b88b'];
      for (let r = 0, y = h + 10; y > -30; y -= 20, r++) for (let i = -1; i < 17; i++) {
        const x = i * 32 + (r % 2) * 16; g.fillStyle = '#1f5540'; g.beginPath(); g.arc(x + 16, y - 16, 18, 0, PI); g.lineTo(x - 2, y - 26); g.lineTo(x + 34, y - 26); g.fill();
        g.fillStyle = cols[(((i + 16) % 16) * 3 + r * 5) % 4]; g.beginPath(); g.arc(x + 16, y - 19, 16, 0, PI); g.lineTo(x, y - 28); g.lineTo(x + 32, y - 28); g.fill();
        g.fillStyle = 'rgba(255,240,170,.28)'; g.beginPath(); g.ellipse(x + 11, y - 17, 3, 6, 0.4, 0, TAU); g.fill();
      }
      // Karın: krem renkli kat kat plakalar
      g.save(); g.beginPath(); g.ellipse(w / 4, h * 0.62, 58, h * 0.34, 0, 0, TAU); g.clip(); g.fillStyle = '#f2d487'; g.fillRect(0, 0, w, h); g.fillStyle = '#d6ab52'; for (let y = 20; y < h; y += 20) g.fillRect(0, y, w, 4); g.restore();
    }),
  }),
  pat_buy: () => wear('buyucukiyafet', { limb: '#3d2a8f', hand: SKIN, top: SKIN }, (g, { w, h, cx, y0, poly, bar }) => {
    const q = g.createLinearGradient(0, y0, 0, h); q.addColorStop(0, '#5a3fc4'); q.addColorStop(1, '#34227a'); g.fillStyle = q; g.fillRect(0, y0 - 8, w, h);
    g.fillStyle = '#ffe98a'; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 26; i++) { const x = (i * 41 + r() * 20) % w, y = y0 + 16 + r() * (h - y0 - 40), R = 5 + r() * 8; if (abs(x - cx) < 40) continue; g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * PI) / 5 - PI / 2, d = k % 2 ? R * 0.45 : R; g.lineTo(x + cos(a) * d, y + sin(a) * d); } g.fill(); }
    g.beginPath(); g.arc(cx + 100, y0 + 60, 18, 0, TAU); g.fill(); g.fillStyle = '#4c34a8'; g.beginPath(); g.arc(cx + 108, y0 + 55, 15, 0, TAU); g.fill();
    poly('#2a1c66', [-34, y0 - 8], [34, y0 - 8], [28, h], [-28, h]); for (const x of [-34, 28]) poly(GOLD, [x, y0 - 8], [x + 7, y0 - 8], [x + 7 - Math.sign(x + 1) * 5, h], [x - Math.sign(x + 1) * 5, h]);
    bar(GOLD, y0 - 12, 9); bar('#c4283f', y0 + 98, 20); poly('#c4283f', [18, y0 + 112], [38, y0 + 112], [48, y0 + 190], [24, y0 + 190]); poly(GOLD, [22, y0 + 180], [50, y0 + 180], [52, y0 + 196], [22, y0 + 196]);
    bar(GOLD, h - 50, 8);
  }),
  pat_per: () => wear('perikiyafet', { limb: '#ffd9c2', hand: '#ffd9c2', top: '#ffd9c2' }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    bar('#ff7ab0', y0 - 4, h);
    // Kat kat taç yaprağı etek
    for (const [y, c, n] of [[150, '#ffd1e4', 16], [118, '#ffa9cc', 14], [88, '#ff8fbd', 16]].map((x) => x)) { bar(c, y0 + y - 26, 26); for (let i = 0; i <= n; i++) { g.fillStyle = c; g.beginPath(); g.ellipse((i * w) / n, y0 + y, w / n / 2 + 3, 26, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse((i * w) / n, y0 + y + 6, 5, 13, 0, 0, TAU); g.fill(); } }
    bar('#ff5d9e', y0 - 4, 66); poly('#5aa84a', [-60, y0 - 8], [-20, y0 + 16], [-6, y0 - 8]); poly('#5aa84a', [60, y0 - 8], [20, y0 + 16], [6, y0 - 8]); poly('#76c462', [-30, y0 - 8], [0, y0 + 24], [30, y0 - 8]);
    bar('#5aa84a', y0 + 58, 12); for (let k = 0; k < 5; k++) dot('#ffffff', cos((k * TAU) / 5) * 11, y0 + 64 + sin((k * TAU) / 5) * 11, 9); dot('#ffd23d', 0, y0 + 64, 8);
  }),
};

export const PLATES = {
  plate_scroll: { bg: ['#fff0c4', '#e9c98a'], ink: '#5a3210', edge: '#a8702c', mark(g) { for (let k = 0; k < 4; k++) { g.save(); g.rotate((k * PI) / 2); g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(3, -4, 6, 0); g.lineTo(-6, 0); g.quadraticCurveTo(-3, -4, 0, -24); g.fill(); g.restore(); } for (const [x, y] of [[-15, -14], [15, 14]]) blob(g, x, y, 3.5); } },
  plate_castle: { bg: ['#6a4fb8', '#e0708f', '#ffc27a'], ink: '#ffffff', edge: '#fff0c4', shine: true, mark(g, hole) { g.fillRect(-22, -4, 44, 26); for (const x of [-22, 0, 22]) { g.fillRect(x - 6, -14, 12, 36); g.beginPath(); g.moveTo(x - 9, -13); g.lineTo(x, -26); g.lineTo(x + 9, -13); g.fill(); } g.fillStyle = hole; g.beginPath(); g.arc(0, 12, 6, PI, 0); g.lineTo(6, 22); g.lineTo(-6, 22); g.fill(); } },
  plate_buy: { bg: ['#6a4fd0', '#2a1c66'], ink: '#ffffff', edge: '#ffe27a', stars: true, mark(g, hole) { blob(g, 0, 0, 21); g.fillStyle = hole; blob(g, 9, -5, 17); } },
  plate_per: { bg: ['#ffe3f0', '#ff9cc6'], ink: '#7a1f52', edge: '#ffffff', shine: true, mark(g, hole) { for (let k = 0; k < 5; k++) blob(g, sin((k * TAU) / 5) * 13, -cos((k * TAU) / 5) * 13, 10); g.fillStyle = hole; blob(g, 0, 0, 7); } },
};

/** Yarasa kanadı biçimi; parmak kemikleri ayrı çizilir. */
const wing = () => flat('ejderkanat', (s) => { s.moveTo(0, 0); s.quadraticCurveTo(0.2, 0.5, 0.52, 0.72); s.quadraticCurveTo(0.8, 0.62, 1.02, 0.34); s.quadraticCurveTo(0.84, 0.32, 0.8, 0.06); s.quadraticCurveTo(0.62, 0.1, 0.52, -0.16); s.quadraticCurveTo(0.32, 0, 0, -0.22); s.closePath(); }, 0.015);
export const BACKS = {
  back_ejder(g) {
    const bone = '#2a6a50', list = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * 0.1, 0.88, -0.44); w.scale.x = s; g.add(w); list.push([w, s]);
      w.add(part(wing(), mat('#ff9a3c', { emissive: '#7a2c00' }), 0, 0, 0));
      for (const [i, p] of [[[0, 0], [0.2, 0.46], [0.52, 0.72]], [[0.52, 0.72], [0.8, 0.6], [1.02, 0.34]], [[0.52, 0.72], [0.7, 0.4], [0.8, 0.06]], [[0.52, 0.72], [0.54, 0.3], [0.52, -0.16]]].entries()) w.add(part(strand('kanatkemik' + i, p.map(([x, y]) => [x, y, 0.005]), i ? 0.026 : 0.045, 0.4), bone, 0, 0, 0));
      w.add(put(part(cone(0.045, 0.15, 8), '#f2d487', 0.53, 0.79, 0), 0, 0, -0.2));
    }
    return (t, run) => { const k = 0.35 + sin(t * (2 + run * 8)) * (0.13 + run * 0.3); for (const [w, s] of list) w.rotation.y = s * k; };
  },
  // Elde taşınan asa: kıvrık dal ve ışıyan kristal
  back_buy(g) {
    const c = new THREE.Group(); g.userData.grip = c;
    c.add(part(strand('asa', [[0.03, -0.62, 0.04], [0.02, -0.1, 0.04], [0.04, 0.42, 0.04], [0.1, 0.68, 0.04], [0.05, 0.86, 0.04], [-0.1, 0.84, 0.04], [-0.12, 0.7, 0.04]], 0.04, 0.7), '#7a4a24', 0, 0, 0));
    const x = still(part(once('asakristal', () => new THREE.OctahedronGeometry(0.1, 0)), mat('#8fe6ff', { emissive: '#2a9fd8' }), 0, 0.7, 0.04)); x.scale.y = 1.4; c.add(x, still(part(sph(0.17), glow('#8fe6ff', 0.25), 0, 0.7, 0.04)));
    for (const y of [0.08, 0.32]) c.add(put(part(tor(0.045, 0.013), gold(), 0.03, y, 0.04), PI / 2));
    return (t) => { x.rotation.y = t * 1.6; x.position.y = 0.7 + sin(t * 2.4) * 0.02; };
  },
  // Dört ince, saydam kanat
  back_per(g) {
    const geo = once('perikanat', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.15, 0.24, 0.6, 0.34, 0.86, 0.12); s.bezierCurveTo(0.8, -0.06, 0.3, -0.14, 0, 0); return new THREE.ShapeGeometry(s, 16); });
    const vein = once('periDamar', () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.4, 0.14, 0.78, 0.11); s.quadraticCurveTo(0.4, 0.09, 0, -0.02); return new THREE.ShapeGeometry(s, 10); }), list = [];
    for (const s of [-1, 1]) for (const [r, k, c] of [[0.62, 1.05, '#bff7ff'], [-0.22, 0.8, '#ffd0f0']]) {
      const p = new THREE.Group(), w = new THREE.Group(); p.position.set(s * 0.06, 0.9, -0.46); p.scale.x = s; w.rotation.z = r; w.scale.setScalar(k); p.add(w); g.add(p); list.push([p, s, r > 0 ? 0 : 0.7]);
      w.add(still(part(geo, glow(c, 0.62), 0, 0, 0))); w.add(part(vein, once('peridamarrenk', () => new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide })), 0, 0, -0.004), part(dot(0.032), mat('#fff6c0', { emissive: '#c9a030' }), 0.84, 0.12, 0)); for (const m of w.children) m.castShadow = false;
    }
    g.add(put(part(sph(0.06), '#ff5d9e', 0, 0.9, -0.47), 0, 0, 0, 1, 1.5, 0.7));
    return (t, run) => { for (const [p, s, d] of list) p.rotation.y = s * (0.35 + sin(t * (7 + run * 22) + d) * (0.2 + run * 0.18)); };
  },
};

// ---- İfadeler (biçim staffemotes.js'deki gösterilerle aynı) ----
const MAGIC = ['#c9a0ff', '#8fe6ff', '#ffe98a', '#ffffff'], ROSE = ['#ff7ab0', '#ffd1e4', '#ffffff', '#ffe98a'], GOLDS = ['#ffd23d', '#fff3b8', '#ffb21a'];
const life = (t, S, a = 0.1, b = 0.4) => small(pop(t, a, b) * (1 - ease(t, S - 0.4, S - 0.05)));
/** Yere çizilen büyü dairesi. */
function rune(s, color) {
  const g = s.node(0, 0.05, 0), m = s.light(color, 0.9);
  for (const r of [1.25, 1.02]) s.add(once('rune' + r, () => new THREE.RingGeometry(r, r + 0.05, 48).rotateX(-PI / 2)), m, 0, 0, 0, g);
  for (const q of [0, PI / 3]) s.add(once('runeucgen', () => new THREE.RingGeometry(0.96, 1.03, 3).rotateX(-PI / 2)), m, 0, 0.004, 0, g).rotation.y = q;
  return g;
}
export const TALE_SHOWS = {
  // Değneğiyle daire çizer, elinde büyüyen ışık patlayıp yıldız olur
  emo_spell: {
    s: 3.6, tag: 0.5,
    pose(t, H, F, P) {
      const k = ease(t, 0.1, 0.4) * (1 - ease(t, 2.1, 2.3)), up = ease(t, 2.1, 2.3) * (1 - ease(t, 3.1, 3.5)), a = t * 7;
      H[1].position.set(0.52 - 0.2 * k + cos(a) * 0.2 * k, 0.7 + (0.35 + sin(a) * 0.2) * k + 0.85 * up, 0.02 + 0.5 * k + 0.1 * up); H[0].position.set(-0.52 + 0.1 * k, 0.7 + 0.2 * k + 0.6 * up, 0.02 + 0.3 * k);
      P.lean = 0.1 * k - 0.12 * up; P.bob = 0.14 * abs(sin(up * PI)) + sin(t * 5) * 0.02 * k; P.roll = sin(a) * 0.04 * k;
    },
    build(s) {
      const r = rune(s, '#c9a0ff'), w = s.node(), orb = s.add(sph(0.3), s.light('#d9b8ff', 0.6), 0, 1.15, 0.95), core = s.add(sph(0.16), s.solid('#ffffff', 1), 0, 1.15, 0.95), st = s.add(STAR(), s.solid('#ffe98a', 0.8), 0, 0, 0, w), sh = s.shock('#c9a0ff');
      s.add(cyl(0.02, 0.028, 0.5, 8), s.solid('#7a4a24', 0.3), 0, -0.25, 0, w); st.position.y = 0.04;
      return (t) => {
        const k = life(t, 3.6, 0.05, 0.35), h = [{ position: new THREE.Vector3() }, { position: new THREE.Vector3() }]; this_pose(t, h); w.position.copy(h[1].position); w.position.y += 0.42; w.scale.setScalar(k); w.rotation.z = -0.2;
        r.scale.setScalar(small(ease(t, 0.2, 0.7) * (1 - ease(t, 3.1, 3.5)))); r.rotation.y = t * 1.3;
        const o = ease(t, 0.6, 2.05), up = ease(t, 2.1, 2.42), on = t > 0.6 && t < 2.45; orb.visible = core.visible = on; for (const m of [orb, core]) { m.position.y = 1.15 + up * 2; m.scale.setScalar(small(o * (1 + sin(t * 22) * 0.08))); } shock(sh, t - 2.1, 4);
      };
    },
    cues: [[0.2, (E) => E.sound('checkpoint')], [2.1, (E) => E.sound('enter')], [2.44, (E) => { E.sound('burst'); E.shake(0.12); E.burst(0, 3.15, 0.95, MAGIC, 70, 'star', 6, 0.24); }]],
    every: 0.04, rain(t, E) { if (t > 0.5 && t < 2.1) { const a = Math.random() * TAU; E.star(cos(a) * 1.1, 0.1, sin(a) * 1.1, -cos(a) * 0.7, 1.4, 0.4 - sin(a) * 0.7, { g: -0.4, size: 0.11, life: 0.9, spin: 4 }, any(MAGIC)); } },
  },
  // Kılıcını yüzünün önüne kaldırır, yana indirir ve eğilir
  emo_salute: {
    s: 3.2, tag: 0.6,
    pose(t, H, F, P) {
      const up = ease(t, 0.1, 0.45) * (1 - ease(t, 1.35, 1.6)), side = ease(t, 1.35, 1.6) * (1 - ease(t, 2.75, 3.1)), bow = ease(t, 1.6, 1.85) * (1 - ease(t, 2.45, 2.75));
      H[1].position.set(0.52 - 0.42 * up + 0.18 * side, 0.7 + 0.22 * up + 0.05 * side, 0.02 + 0.55 * up + 0.1 * side); H[0].position.set(-0.52 + 0.4 * bow, 0.7 + 0.1 * bow, 0.02 + 0.42 * bow);
      P.lean = 0.5 * bow - 0.04 * up; F[0].position.z = 0.03 + 0.18 * bow;
    },
    build(s) {
      const w = s.node(), au = s.solid('#ffc928', 0.5), fl = s.light('#ffffff', 0), sp = s.add(STAR(), fl, 0, 0, 0);
      s.add(flat('selamkilic', (q) => { q.moveTo(-0.055, 0); q.lineTo(-0.045, 0.92); q.lineTo(0, 1.06); q.lineTo(0.045, 0.92); q.lineTo(0.055, 0); q.closePath(); }, 0.025), s.solid('#e8eef8', 0.45), 0, 0.1, 0, w);
      s.add(box(0.36, 0.06, 0.08), au, 0, 0.1, 0, w); s.add(cyl(0.032, 0.032, 0.2, 10), s.solid('#8f1f30', 0.3), 0, 0, 0, w); s.add(sph(0.05), au, 0, -0.12, 0, w);
      return (t) => {
        const k = life(t, 3.2, 0.02, 0.25), side = ease(t, 1.35, 1.6) * (1 - ease(t, 2.75, 3.1)), up = ease(t, 0.1, 0.45) * (1 - ease(t, 1.35, 1.6)); w.scale.setScalar(k); w.position.set(0.52 - 0.42 * up + 0.18 * side, 0.7 + 0.22 * up + 0.05 * side, 0.1 + 0.55 * up + 0.1 * side); w.rotation.set(0.1, 0, -2.2 * side);
        const g = max(0, 1 - abs(t - 0.8) * 3.5); sp.visible = g > 0.01; fl.opacity = g; sp.position.set(0.1, 1.95, 0.7); sp.scale.setScalar(small(g * 2.6)); sp.rotation.z = t * 3;
      };
    },
    cues: [[0.15, (E) => E.sound('push')], [0.8, (E) => { E.sound('checkpoint'); E.burst(0.1, 1.95, 0.7, GOLDS, 14, 'star', 2.4, 0.13); }], [1.45, (E) => E.sound('dive')], [1.8, (E) => E.burst(0, 0.1, 0.5, GOLDS, 16, 'spark', 2.6, 0.12)]],
    every: 9, rain() {},
  },
  // Asasını yere vurur; gezegenler ve ay çevresinde döner
  emo_buy: {
    s: 4.4, tag: 1.1,
    pose(t, H, F, P) {
      const lift = ease(t, 0.15, 0.4) * (1 - ease(t, 0.5, 0.62)), k = ease(t, 0.62, 0.9) * (1 - ease(t, 3.8, 4.2));
      H[1].position.set(0.55, 0.75 + 0.45 * lift + 0.12 * k, 0.12); H[0].position.set(-0.52 - 0.1 * k, 0.7 + 0.75 * k + sin(t * 4) * 0.06 * k, 0.02 + 0.1 * k);
      P.bob = (0.35 + sin(t * 3) * 0.06) * k; P.lean = -0.1 * k; P.roll = sin(t * 2.2) * 0.05 * k;
    },
    build(s) {
      const r = rune(s, '#8fb8ff'), a = s.node(0.6, 0, 0.14), o = s.node(0, 1.35, 0), sh = s.shock('#8fe6ff');
      s.add(cyl(0.035, 0.03, 1.5, 10), s.solid('#7a4a24', 0.25), 0, 0.75, 0, a); const x = s.add(once('asakristal', () => new THREE.OctahedronGeometry(0.1, 0)), s.solid('#8fe6ff', 0.9), 0, 1.62, 0, a); x.scale.set(1.5, 2.1, 1.5);
      const line = s.light('#c9d8ff', 0.5), ps = [[1.15, 0.13, '#ff9a5c', 1.9, 0], [1.5, 0.19, '#8fe6a0', 1.35, 2], [1.85, 0.24, '#ffe27a', 1, 4]].map(([R, q, c, v, f]) => { s.add(once('yorunge' + R, () => new THREE.TorusGeometry(R, 0.012, 6, 64).rotateX(PI / 2)), line, 0, 0, 0, o); const m = s.add(sph(q), s.solid(c, 0.45), 0, 0, 0, o); return [m, R, v, f]; });
      s.add(tor(0.34, 0.035), s.solid('#fff3b8', 0.5), 0, 0, 0, ps[2][0]).rotation.x = PI / 2.4;
      return (t) => {
        const k = life(t, 4.4, 0.62, 1.05), lift = ease(t, 0.15, 0.4) * (1 - ease(t, 0.5, 0.62)); a.scale.setScalar(life(t, 4.4, 0, 0.2)); a.position.y = lift * 0.45; x.rotation.y = t * 3;
        r.scale.setScalar(small(1.35 * ease(t, 0.62, 0.95) * (1 - ease(t, 4, 4.35)))); r.rotation.y = -t; o.scale.setScalar(k); o.rotation.set(0.28, 0, 0.12); o.visible = t > 0.62; for (const [m, R, v, f] of ps) m.position.set(cos(t * v * 1.7 + f) * R, 0, sin(t * v * 1.7 + f) * R); shock(sh, t - 0.62, 4);
      };
    },
    cues: [[0.62, (E) => { E.sound('gavel'); E.shake(0.2); E.burst(0.6, 0.1, 0.14, MAGIC, 26, 'spark', 4, 0.15); }], [0.95, (E) => E.sound('enter')], [4, (E) => E.burst(0, 1.4, 0, MAGIC, 46, 'star', 5, 0.18)]],
    every: 0.05, rain(t, E) { if (t > 0.8 && t < 3.9) { const a = Math.random() * TAU, R = 1 + Math.random(); E.star(cos(a) * R, 0.1 + Math.random() * 2.2, sin(a) * R, 0, 0.5, 0, { g: 0, size: 0.1, life: 0.8, spin: 3 }, any(MAGIC)); } },
  },
  // Yere dokunur, altında dev bir çiçek açar ve üstünde süzülür
  emo_per: {
    s: 4.4, tag: 1,
    pose(t, H, F, P) {
      const d = ease(t, 0.1, 0.35) * (1 - ease(t, 0.6, 0.85)), k = ease(t, 0.95, 1.5) * (1 - ease(t, 3.7, 4.2));
      P.lean = 0.42 * d; P.bob = (0.95 + sin(t * 3) * 0.08) * k; P.turn = ease(t, 1.4, 3.4) * TAU * 2;
      H[0].position.set(-0.52 + 0.1 * d - 0.1 * k, 0.7 - 0.2 * d + (0.45 + sin(t * 6) * 0.1) * k, 0.02 + 0.3 * d); H[1].position.set(0.52 - 0.15 * d + 0.1 * k, 0.7 - 0.28 * d + (0.45 - sin(t * 6) * 0.1) * k, 0.02 + 0.5 * d);
      F[0].position.set(-0.14, 0.1 - 0.05 * k, 0.03 - 0.12 * k); F[1].position.set(0.14, 0.1 - 0.05 * k, 0.03 - 0.02 * k);
    },
    build(s) {
      const f = s.node(), leaf = s.solid('#5aa84a', 0.25), geo = once('peritac', () => new THREE.SphereGeometry(0.5, 14, 10).scale(0.62, 0.16, 1).translate(0, 0, 0.62)), rows = [];
      s.add(cyl(0.07, 0.1, 0.7, 10), leaf, 0, 0.35, 0, f); const head = s.node(0, 0.7, 0, f); s.add(sph(0.3), s.solid('#ffd23d', 0.5), 0, 0.02, 0, head).scale.y = 0.5;
      for (const [n, c, q, k] of [[8, '#ff7ab0', 0.2, 1.1], [8, '#ffb8d6', 0.55, 0.85], [6, '#fff0f7', 0.95, 0.6]]) for (let i = 0; i < n; i++) { const h = s.node(0, 0, 0, head), p = s.node(0, 0, 0, h); h.rotation.y = (i * TAU) / n + q; s.add(geo, s.solid(c, 0.35), 0, 0, 0, p); p.scale.setScalar(k); rows.push([p, q]); }
      for (const a of [0.8, 3.6]) { const l = s.add(geo, leaf, 0, 0.25, 0, f); l.rotation.set(-0.35, a, 0, 'YXZ'); l.scale.setScalar(0.7); }
      return (t) => { const k = life(t, 4.4, 0.55, 1.1), o = pop(t, 0.95, 1.6) * (1 - ease(t, 3.7, 4.15)); f.visible = t > 0.55; f.scale.set(k, k, k); for (const [p, q] of rows) p.rotation.x = -1.45 + (1.45 - q) * o + sin(t * 3 + q) * 0.03; head.rotation.y = t * 0.3; };
    },
    cues: [[0.4, (E) => { E.sound('checkpoint'); E.burst(0.35, 0.15, 0.55, ROSE, 16, 'star', 2.4, 0.12); }], [1.05, (E) => { E.sound('enter'); E.burst(0, 0.9, 0, ROSE, 50, 'star', 5, 0.2); }], [3.9, (E) => E.sound('pad')]],
    every: 0.045, rain(t, E) { if (t > 1.1 && t < 3.8) { const a = Math.random() * TAU; E.star(cos(a) * 0.9, 0.8, sin(a) * 0.9, cos(a) * 0.4, 1.8, sin(a) * 0.4, { g: 0.6, size: 0.12, life: 1.2, spin: 3 }, any(ROSE)); } },
  },
};
const this_pose = (t, H) => TALE_SHOWS.emo_spell.pose(t, H, [], {});
