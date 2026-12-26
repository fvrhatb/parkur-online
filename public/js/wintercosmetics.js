// 2. sezon (Kış) parçaları ve ifadeleri.
import * as THREE from 'three';
import { once, part, cyl, sph, cone, tor, box, tex } from './kit.js';

const { sin, cos, min, max, abs, PI } = Math, TAU = PI * 2, ink = '#2b1b4d';
const rnd = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const at = (m, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); return m; };
const dome = (r) => sph(r, 0, TAU, 0, PI / 2);
/** Altı kollu kar tanesi; canvas üzerinde. */
function flake(g, x, y, r, turn = 0) {
  g.save(); g.translate(x, y); g.rotate(turn); g.lineCap = 'round'; g.lineWidth = Math.max(2, r * 0.13);
  for (let i = 0; i < 6; i++) {
    g.rotate(PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r);
    for (const k of [0.45, 0.72]) { const d = r * 0.24; g.moveTo(-d, -r * k - d); g.lineTo(0, -r * k); g.lineTo(d, -r * k - d); }
    g.stroke();
  }
  g.restore();
}

export const HATS = {
  hat_beanie(g) {
    g.add(at(part(dome(0.475), '#d9344f', 0, -0.17, 0), 1, 1.02, 1), at(part(cyl(0.487, 0.487, 0.15), '#fff7ea', 0, -0.13, 0), 1, 1, 1));
    for (const [y, r] of [[0.03, 0.445], [0.15, 0.36]]) g.add(at(part(tor(r, 0.028), '#fff7ea', 0, y, 0), 1, 1, 1, PI / 2));
    for (let i = 0; i < 16; i++) { const a = (i * TAU) / 16; g.add(part(box(0.03, 0.15, 0.03), '#e9dcc8', sin(a) * 0.485, -0.13, cos(a) * 0.485)); }
    const p = new THREE.Group(); p.position.y = 0.36; p.add(part(sph(0.15), '#fffdf7', 0, 0.05, 0));
    for (let i = 0; i < 9; i++) { const a = (i * TAU) / 9; p.add(part(sph(0.065), '#ffffff', sin(a) * 0.12, 0.05 + (i % 3 - 1) * 0.07, cos(a) * 0.12)); }
    g.add(p);
    return (t, run) => { p.rotation.z = sin(t * (3 + run * 8)) * (0.06 + run * 0.16); };
  },
  hat_penguin(g) {
    // Yüzün üstünde duran penguen başı: siyah kubbe, beyaz yanaklar, gaga
    g.add(at(part(dome(0.51), '#27304d', 0, -0.24, 0), 1, 1.18, 1), at(part(tor(0.5, 0.045), '#1d243c', 0, -0.24, 0), 1, 1, 1, PI / 2));
    for (const s of [-1, 1]) {
      g.add(at(part(sph(0.19), '#fffdf7', s * 0.155, 0.06, 0.32), 1, 1.1, 0.62), at(part(sph(0.06), ink, s * 0.15, 0.09, 0.432), 1, 1.25, 0.6), part(sph(0.02), '#ffffff', s * 0.15 - 0.02, 0.125, 0.464));
      g.add(at(part(sph(0.045), '#ff9db5', s * 0.265, -0.02, 0.4), 1, 0.7, 0.5));
    }
    g.add(at(part(cone(0.095, 0.24, 14), '#ffab2e', 0, -0.03, 0.52), 1.25, 1, 0.75, PI / 2));
    for (const [x, r] of [[-0.05, 0.4], [0, 0], [0.05, -0.4]]) g.add(at(part(cone(0.03, 0.18, 8), '#27304d', x, 0.42, -0.02), 1, 1, 1, 0, 0, r));
    const wings = [-1, 1].map((s) => { const w = new THREE.Group(); w.position.set(s * 0.48, -0.1, 0); w.add(at(part(sph(0.15), '#27304d', s * 0.05, -0.12, 0), 0.4, 1.35, 0.9)); g.add(w); return w; });
    return (t, run) => { const k = 0.25 + run * 0.7 * abs(sin(t * 12)) + sin(t * 2) * 0.05; wings[0].rotation.z = -k; wings[1].rotation.z = k; };
  },
};

export const FACES = {
  face_snowman: { plate: ['#ffffff'], build(g) {
    for (const s of [-1, 1]) g.add(at(part(sph(0.055), '#1f1b2e', s * 0.115, 1.1, 0.475), 1, 1.1, 0.6));
    const n = part(cone(0.05, 0.3, 12), '#ff8a2b', 0, 1.03, 0.62); n.rotation.x = PI / 2; g.add(n);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.36; g.add(part(sph(0.022), '#1f1b2e', sin(a) * 0.16, 1.035 - cos(a) * 0.13, 0.478 - abs(i - 2) * 0.008)); }
    for (const s of [-1, 1]) g.add(at(part(sph(0.04), '#ffb0c4', s * 0.2, 1, 0.435), 1, 0.7, 0.5));
  } },
};

export const PATTERNS = {
  pat_snow: () => ({
    limb: '#2f6fc4',
    map: tex('snowp', 512, 256, (g, w, h) => {
      const r = rnd(11), q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#2b62b8'); q.addColorStop(1, '#63aef0'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffffff';
      for (const [x, y, R] of [[50, 60, 30], [150, 150, 24], [255, 58, 34], [345, 168, 28], [450, 80, 26], [60, 205, 22], [235, 205, 22], [455, 212, 26]]) flake(g, x, y, R, r());
      g.fillStyle = '#eaf6ff'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(r() * w, r() * h, 1.6 + r() * 2.6, 0, TAU); g.fill(); }
    }),
  }),
  pat_ice: () => ({
    limb: '#8fdcf5', glow: 0.16,
    map: tex('icep', 512, 256, (g, w, h) => {
      const r = rnd(23), q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#d3f6ff'); q.addColorStop(1, '#6cc9ee'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      // Kırık buz yüzeyleri: 64 px'lik ızgaranın oynatılmış köşeleri; sağ kenar sola bağlanır
      const N = 8, M = 4, P = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: N }, (_, i) => [(i + (r() - 0.5) * 0.7) * 64, (j + (j % M ? (r() - 0.5) * 0.7 : 0)) * 64]));
      const p = (i, j) => { const [x, y] = P[j][i % N]; return [x + (i >= N ? w : 0), y]; };
      const cols = ['#e9fcff', '#b5ecfb', '#8edbf5', '#73cbee', '#c9f3ff', '#a2e2f8'];
      for (const off of [0, -w]) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) for (const [n, T] of [[p(i, j), p(i + 1, j), p(i, j + 1)], [p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]].entries()) {
        g.fillStyle = cols[(i * 5 + j * 3 + n * 2) % 6]; g.beginPath(); T.forEach(([x, y], k) => g[k ? 'lineTo' : 'moveTo'](x + off, y)); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
      }
    }),
  }),
};

export const PLATES = {
  plate_frost: { bg: ['#e8f8ff', '#8fd3f7'], ink: '#123a63', edge: '#ffffff', shine: true },
  plate_blizzard: { bg: ['#123a7a', '#3f8fe0', '#c9f0ff'], ink: '#ffffff', edge: '#ffffff', stars: true, shine: true },
};

export const BACKS = {
  back_sled(g) {
    // Sırtta dik taşınan ahşap kızak
    const r = new THREE.Group(); r.position.set(0, 0.86, -0.56); r.rotation.z = 0.32;
    for (const x of [-0.18, 0, 0.18]) r.add(part(box(0.14, 0.86, 0.045), '#c9803c', x, 0, 0));
    for (const y of [-0.27, 0.24]) r.add(part(box(0.56, 0.08, 0.05), '#8a4f1f', 0, y, 0.035));
    for (const x of [-1, 1]) {
      r.add(at(part(cyl(0.028, 0.028, 0.86, 8), '#e2384f', x * 0.23, -0.04, -0.13), 1, 1, 1));
      const c = part(tor(0.13, 0.028, PI * 0.62), '#e2384f', x * 0.23, 0.39, 0); c.rotation.set(0, PI / 2, 0); r.add(c);
      for (const y of [-0.27, 0.2]) r.add(part(box(0.035, 0.05, 0.13), '#e2384f', x * 0.23, y, -0.07));
    }
    const rope = part(tor(0.17, 0.018, PI), '#fff3d6', 0, 0.42, 0); r.add(rope); g.add(r);
    return (t, run) => { r.rotation.z = 0.32 + sin(t * (2 + run * 10)) * (0.015 + run * 0.05); };
  },
};

// ---- İfadeler (staffemotes.js'deki gösterilerle aynı biçim) ----
const ease = (t, a, b) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const WHITE = ['#ffffff', '#dff3ff', '#bfe6ff'];
export const WINTER_SHOWS = {
  emo_snowball: {
    s: 2.6,
    // Eğilip kar toplar, yuvarlar, gerilip fırlatır
    pose(t, H, F, P) {
      const down = ease(t, 0, 0.3) * (1 - ease(t, 0.55, 0.85)), roll = ease(t, 0.6, 0.85) * (1 - ease(t, 1.15, 1.3)), back = ease(t, 1.2, 1.5) * (1 - ease(t, 1.62, 1.74)), go = ease(t, 1.62, 1.74) * (1 - ease(t, 2.1, 2.5));
      P.lean = 0.5 * down - 0.2 * back + 0.34 * go; P.turn = 0.5 * back - 0.35 * go; P.bob = -0.05 * down;
      const w = sin(t * 26) * 0.07 * roll;
      H[0].position.set(-0.52 + 0.4 * down + 0.4 * roll, 0.7 - 0.24 * down + 0.2 * roll + w + 0.3 * back, 0.02 + 0.5 * down + 0.5 * roll + 0.35 * back);
      H[1].position.set(0.52 - 0.4 * down - 0.4 * roll + 0.05 * back - 0.25 * go, 0.7 - 0.24 * down + 0.2 * roll - w + 0.85 * back + 0.15 * go, 0.02 + 0.5 * down + 0.5 * roll - 0.42 * back + 0.62 * go);
      F[0].position.z = 0.03 + 0.2 * go;
    },
    build(s) {
      const snow = s.solid('#ffffff', 0.35), b = s.add(once('kartopu', () => new THREE.IcosahedronGeometry(0.17, 2)), snow), pile = s.add(once('karyigin', () => new THREE.SphereGeometry(0.34, 16, 8, 0, TAU, 0, PI / 2)), snow, 0, 0, 0.62);
      return (t) => {
        const f = max(0, t - 1.68), show = t > 0.35 && f < 0.75; b.visible = show;
        const carry = ease(t, 0.55, 0.85), back = ease(t, 1.2, 1.5);
        if (f > 0) b.position.set(0.25, 1.35 + f * 3.2 - f * f * 7, 0.55 + f * 9); else b.position.set(0.52 * back, 0.42 + 0.52 * carry + 0.72 * back, 0.6 - 0.95 * back);
        b.scale.setScalar(show ? 0.35 + 0.65 * ease(t, 0.4, 1.1) : 0.001); b.rotation.set(t * 7, t * 5, 0);
        const k = ease(t, 0, 0.2) * (1 - ease(t, 0.5, 0.95)); pile.scale.set(max(0.001, k), max(0.001, k * 0.45), max(0.001, k)); pile.visible = k > 0.01;
      };
    },
    cues: [[0.35, (E) => { E.sound('land'); E.burst(0, 0.2, 0.6, WHITE, 10, 'spark', 2, 0.12); }], [1.68, (E) => E.sound('push')], [2.42, (E) => { E.sound('land'); E.burst(0.25, 0.15, 7, WHITE, 34, 'spark', 4.5, 0.2); }]],
    every: 9, rain() {},
  },
  emo_skate: {
    s: 4.2, tag: 0.1,
    // Buz pistinde yay çizer, sonunda tek ayak üstünde döner
    path: (t) => { const k = ease(t, 0.2, 0.7) * (1 - ease(t, 2.3, 2.8)), a = t * 2.9; return [sin(a) * 0.75 * k, sin(a * 2) * 0.3 * k]; },
    pose(t, H, F, P) {
      const spin = ease(t, 2.7, 3) * (1 - ease(t, 3.8, 4.15)), k = ease(t, 0.2, 0.6) * (1 - ease(t, 2.3, 2.8)), s = sin(t * 2.9 * 2);
      P.turn = cos(t * 2.9) * 1.1 * k + ease(t, 2.75, 3.95) * TAU * 4; P.roll = -s * 0.24 * k; P.lean = 0.16 * k; P.bob = 0.06 * min(1, k + spin);
      H[0].position.set(-0.6 + 0.32 * spin, 0.85 + 0.75 * spin, 0.02 - s * 0.2 * k); H[1].position.set(0.6 - 0.32 * spin, 0.85 + 0.75 * spin, 0.02 + s * 0.2 * k);
      F[0].position.set(-0.2 + 0.08 * spin, 0.1 + max(0, s) * 0.16 * k, 0.03 - max(0, s) * 0.3 * k); F[1].position.set(0.2 - 0.04 * spin, 0.1 + max(0, -s) * 0.16 * k + 0.26 * spin, 0.03 - max(0, -s) * 0.3 * k + 0.12 * spin);
    },
    build(s) {
      const disc = s.add(once('buzpist', () => new THREE.CircleGeometry(1.75, 40).rotateX(-PI / 2)), s.light('#aee9ff', 0.75), 0, 0.03), rim = s.add(once('buzkenar', () => new THREE.TorusGeometry(1.75, 0.055, 8, 48).rotateX(PI / 2)), s.solid('#ffffff', 0.4), 0, 0.05);
      const line = s.light('#ffffff', 0.9), marks = [0.55, 1, 1.4].map((r, i) => { const m = s.add(once('buziz' + i, () => new THREE.RingGeometry(r, r + 0.035, 40, 1, i * 2, 2.6).rotateX(-PI / 2)), line, 0, 0.045); return m; });
      return (t) => { const k = max(0.001, ease(t, 0, 0.35) * (1 - ease(t, 3.85, 4.2))); for (const m of [disc, rim]) m.scale.set(k, 1, k); marks.forEach((m, i) => { const q = max(0.001, k * ease(t, 0.5 + i * 0.6, 0.9 + i * 0.6)); m.scale.set(q, 1, q); }); };
    },
    cues: [[0.05, (E) => E.sound('checkpoint')], [2.8, (E) => { E.sound('warp'); E.burst(0, 0.15, 0, WHITE, 26, 'spark', 3.5, 0.14); }], [3.9, (E) => E.burst(0, 1.6, 0, WHITE, 36, 'star', 4, 0.16)]],
    every: 0.05,
    rain(t, E) { if (t > 0.5 && t < 3.8) { const a = Math.random() * TAU, v = t > 2.7 ? 2.4 : 1; E.spark(cos(a) * 0.25, 0.08, sin(a) * 0.25, cos(a) * v, 0.9, sin(a) * v, { g: 3, size: 0.08, life: 0.5, spin: 3 }, WHITE[(Math.random() * 3) | 0]); } },
  },
};
