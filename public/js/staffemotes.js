// Yetkililere özel ifadeler. Her gösteri: süre, duruş, sahne parçaları ve zamanlı olaylar.
// Yalnızca görüntüdür; çarpışmayı ve oyunun kurallarını etkilemez.
import * as THREE from 'three';
import { WINTER_SHOWS } from './wintercosmetics.js';
import { TALE_SHOWS } from './talecosmetics.js';
import { BOSS_SHOWS } from './bosscosmetics.js';
import { CHAR_SHOWS } from './charshows.js';

const { sin, cos, abs, min, max, PI } = Math;
const TAU = PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v) => min(1, max(0, v));
/** a..b arasında 0'dan 1'e yumuşak geçiş. */
const ease = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Hedefi biraz aşıp oturan büyüme. */
const pop = (t, a, b) => { const k = clamp((t - a) / (b - a)) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const rnd = (v) => (Math.random() - 0.5) * 2 * v;
const any = (l) => l[(Math.random() * l.length) | 0];

const geos = new Map();
const G = (key, make) => { if (!geos.has(key)) geos.set(key, make()); return geos.get(key); };
const box = (x, y, z) => G(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
const ball = (r) => G(`s${r}`, () => new THREE.SphereGeometry(r, 18, 14));
const cone = (r, h, n = 10) => G(`c${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
const tube = (a, b, h, n = 18) => G(`y${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const ring = (r, w) => G(`t${r},${w}`, () => new THREE.TorusGeometry(r, w, 8, 48));
const flatRing = () => G('ring', () => new THREE.RingGeometry(0.78, 1, 56).rotateX(-PI / 2));
const disc = () => G('disc', () => new THREE.CircleGeometry(1, 48).rotateX(-PI / 2));
const rays = () => G('rays', () => {
  const p = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.push(0, 0, 0, cos(a) * 2.7, sin(a) * 2.7, 0, cos(a + 0.24) * 2.7, sin(a + 0.24) * 2.7, 0); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
});
const crack = () => G('crack', () => {
  const p = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + (i % 2) * 0.2, l = 1.3 + (i % 3) * 0.45, x = cos(a), z = sin(a), k = 0.13;
    p.push(-z * k, 0, x * k, x * l * 0.5 + z * 0.12, 0, z * l * 0.5 - x * 0.12, z * k, 0, -x * k, x * l * 0.45, 0, z * l * 0.45, x * l - z * 0.2, 0, z * l + x * 0.2, x * l * 0.5 + z * 0.12, 0, z * l * 0.5 - x * 0.12);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
});

/** Bir gösterinin sahnesi: parçalar kapanışta malzemeleriyle birlikte silinir. */
class Set3 {
  constructor() { this.group = new THREE.Group(); this.mats = []; }
  solid(color, glow = 0.25) { const m = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow, side: THREE.DoubleSide }); this.mats.push(m); return m; }
  light(color, opacity = 1) { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, fog: false }); this.mats.push(m); return m; }
  add(geo, mat, x = 0, y = 0, z = 0, to = this.group) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = !mat.transparent; to.add(m); return m; }
  node(x = 0, y = 0, z = 0, to = this.group) { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; }
  /** Yerde açılan şok halkası; her karede wave(m, geçen süre) ile sürülür. */
  shock(color) { const m = this.add(flatRing(), this.light(color, 0), 0, 0.05, 0); m.visible = false; return m; }
  text(str, color, edge = '#0c3b2a') {
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 150;
    for (let px = 116; px > 40; px -= 4) { g.font = `800 ${px}px "Baloo 2", sans-serif`; if (g.measureText(str).width < 480) break; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 26; g.strokeStyle = edge; g.strokeText(str, 256, 82); g.fillStyle = color; g.fillText(str, 256, 82);
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }); this.mats.push(mat);
    const s = new THREE.Sprite(mat); s.renderOrder = 6; this.group.add(s); return s;
  }
  dispose() { this.group.removeFromParent(); for (const m of this.mats) { m.map?.dispose(); m.dispose(); } }
}
const wave = (m, t, r = 4.5, life = 0.7, alpha = 0.9) => {
  const k = t / life; m.visible = k > 0 && k < 1;
  if (m.visible) { const s = 0.3 + r * (1 - (1 - k) ** 2.4); m.scale.set(s, 1, s); m.material.opacity = alpha * (1 - k); }
};

const GOLD = ['#ffd23d', '#fff3b8', '#ffb21a'], FIRE = ['#fff3a0', '#ffc02e', '#ff7a1a', '#f03a10'], VOLT = ['#5ff2ff', '#ffffff', '#b45cff'], LEAF = ['#48ffb0', '#eafff6', '#17c97f'];

const stand = ([hl, hr], [fl, fr]) => { fl.position.set(-0.2, 0.1, 0.03); fr.position.set(0.2, 0.1, 0.03); hl.position.set(-0.52, 0.7, 0.02); hr.position.set(0.52, 0.7, 0.02); };

export const SHOWS = {
  ...WINTER_SHOWS,
  ...TALE_SHOWS,
  ...BOSS_SHOWS,
  ...CHAR_SHOWS,
  // ---- Kurucu ----
  emo_throne: {
    s: 5.2, tag: 1.1,
    /** Taht bir tam tur döner; arkadan bakan da yüzünü görür. */
    turn: (t) => ease(t, 0.95, 4.6) * TAU,
    pose(t, H, F, P) {
      const sit = ease(t, 0.35, 0.8) * (1 - ease(t, 4.8, 5.2)), w = sin(t * 5);
      P.bob = sit * 0.62 + sin(clamp((t - 0.35) / 0.45) * PI) * 0.5; P.lean = -0.1 * sit; P.roll = w * 0.03; P.turn = this.turn(t);
      F[0].position.z = F[1].position.z = 0.03 + sit * 0.42; F[0].position.y = F[1].position.y = 0.1 + sit * 0.12;
      H[0].position.set(-0.6, 0.62, 0.25);
      H[1].position.set(0.62, 1.05 + max(0, w) * 0.12, 0.3);
    },
    build(s) {
      const gold = s.solid('#f7b718', 0.3), pale = s.solid('#ffe07a', 0.35), red = s.solid('#c4163f', 0.25), gem = s.solid('#ff3d7f', 0.7), ice = s.solid('#53d8ff', 0.7);
      const floor = s.add(disc(), s.light('#ffd23d', 0.45), 0, 0.03), edge = s.add(ring(1.75, 0.05), s.light('#fff3b8', 0.95), 0, 0.06); edge.rotation.x = PI / 2;
      const seat = s.node(0, 0, -0.1);
      s.add(box(1.9, 0.16, 1.6), pale, 0, 0.08, 0, seat); s.add(box(1.5, 0.42, 1.2), gold, 0, 0.35, 0, seat);
      s.add(box(1.2, 0.12, 1), red, 0, 0.6, 0.06, seat);
      s.add(box(1.5, 1.9, 0.2), gold, 0, 1.45, -0.6, seat); s.add(box(1.16, 1.6, 0.1), red, 0, 1.45, -0.47, seat);
      const top = s.add(tube(0.75, 0.75, 0.2, 32), gold, 0, 2.4, -0.6, seat); top.rotation.x = PI / 2;
      const inner = s.add(tube(0.58, 0.58, 0.1, 32), red, 0, 2.4, -0.47, seat); inner.rotation.x = PI / 2;
      for (const x of [-1, 1]) {
        s.add(box(0.2, 0.5, 1.1), gold, x * 0.74, 0.8, 0, seat); s.add(ball(0.17), pale, x * 0.74, 1.08, 0.52, seat);
        s.add(tube(0.11, 0.15, 2.5, 12), pale, x * 0.86, 1.35, -0.6, seat); s.add(ball(0.2), x < 0 ? gem : ice, x * 0.86, 2.72, -0.6, seat);
      }
      const crown = s.node(0, 3.35, -0.6, seat);
      s.add(tube(0.42, 0.36, 0.22, 24), pale, 0, 0, 0, crown);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.add(cone(0.12, 0.4, 8), pale, cos(a) * 0.34, 0.26, sin(a) * 0.34, crown); s.add(ball(0.07), i % 2 ? gem : ice, cos(a) * 0.34, 0.5, sin(a) * 0.34, crown); }
      const sun = s.add(rays(), s.light('#ffd23d', 0.55), 0, 2.1, -0.95), sun2 = s.add(rays(), s.light('#fff3b8', 0.5), 0, 2.1, -1);
      const rod = s.node(0.62, 1.7, 0.32); s.add(tube(0.04, 0.05, 1.2, 10), pale, 0, 0, 0, rod); s.add(ball(0.16), gem, 0, 0.68, 0, rod);
      const w1 = s.shock('#ffd23d'), w2 = s.shock('#fff3b8');
      return (t) => {
        const k = max(0.001, pop(t, 0.05, 0.6) * (1 - ease(t, 4.85, 5.2))), l = ease(t, 0.5, 1) * (1 - ease(t, 4.7, 5.1));
        s.group.rotation.y = this.turn(t); seat.scale.set(k, k, k); rod.scale.setScalar(max(0.001, l)); rod.rotation.z = sin(t * 5) * 0.12; rod.position.y = 1.72 + max(0, sin(t * 5)) * 0.12;
        floor.scale.setScalar(max(0.001, 1.75 * k)); edge.scale.setScalar(k);
        sun.rotation.z = t * 0.5; sun2.rotation.z = -t * 0.35; sun.scale.setScalar(max(0.001, l)); sun2.scale.setScalar(max(0.001, l * 0.8));
        crown.rotation.y = t * 1.6; crown.position.y = 3.35 + sin(t * 3) * 0.08;
        wave(w1, t - 0.45, 4.5); wave(w2, t - 4.1, 5.5);
      };
    },
    cues: [
      [0.05, (E) => { E.sound('enter'); E.pillar('#ffc928'); }],
      [0.45, (E) => { E.sound('slam'); E.shake(0.25); E.burst(0, 0.4, 0, GOLD, 34, 'star', 6, 0.2); }],
      ...[1.3, 2, 2.7, 3.4].map((t, i) => [t, (E) => { E.sound('boom'); E.burst(i % 2 ? 2.2 : -2.2, 3.4 + (i % 3) * 0.5, -0.8, [GOLD, ['#ff2f5b', '#ffd23d'], ['#ffffff', '#ffd23d'], ['#a66bff', '#ffe27a']][i], 40, 'star', 6, 0.24); }]),
      [4.1, (E) => { E.sound('boom'); E.burst(0, 3.6, -0.5, GOLD, 80, 'star', 9, 0.32); }],
    ],
    rain: (t, E) => { if (t > 0.6 && t < 4.6) E.star(rnd(1.9), 4.2, rnd(1.2) - 0.3, 0, -1.4, 0, { g: 0.4, size: 0.24, life: 1.7, spin: 4 }, any(GOLD)); },
    every: 0.05,
  },

  emo_dragon: {
    s: 4.6, tag: 1.75,
    pose(t, H, F, P) {
      const blow = ease(t, 1.05, 1.25) * (1 - ease(t, 3.7, 4)), inh = ease(t, 0.2, 0.9) * (1 - ease(t, 1, 1.15));
      P.lean = -0.4 * inh + 0.2 * blow; P.turn = sin((t - 1.1) * 2.4) * 0.45 * blow; P.bob = blow * abs(sin(t * 30)) * 0.02;
      H[0].position.set(-0.62, 0.75 + blow * 0.55, 0.1 + blow * 0.35); H[1].position.set(0.62, 0.75 + blow * 0.55, 0.1 + blow * 0.35);
      F[0].position.x = -0.2 - blow * 0.1; F[1].position.x = 0.2 + blow * 0.1;
    },
    build(s) {
      const skin = s.solid('#d8261c', 0.32), dark = s.solid('#8a1020', 0.3), gold = s.solid('#ffc12e', 0.45), eye = s.solid('#fff27a', 1), tooth = s.solid('#fff8e8', 0.4), throat = s.solid('#ff7a1a', 1);
      const head = s.node(0, 2.85, -0.4), jaw = s.node(0, -0.28, 0.05);
      s.add(ball(0.72), skin, 0, 0, 0, head).scale.set(1, 0.82, 1.05);
      s.add(box(0.86, 0.42, 1.15), skin, 0, -0.02, 0.85, head); s.add(box(0.7, 0.14, 1), dark, 0, 0.24, 0.8, head);
      for (const x of [-1, 1]) {
        s.add(ball(0.15), skin, x * 0.27, 0.24, 1.36, head); s.add(ball(0.07), dark, x * 0.27, 0.28, 1.48, head);
        s.add(ball(0.19), eye, x * 0.46, 0.3, 0.42, head); s.add(box(0.07, 0.3, 0.06), dark, x * 0.5, 0.31, 0.6, head);
        const brow = s.add(box(0.42, 0.12, 0.3), dark, x * 0.44, 0.52, 0.42, head); brow.rotation.z = x * 0.4;
        const horn = s.add(cone(0.17, 1.05), gold, x * 0.45, 0.72, -0.45, head); horn.rotation.set(-0.95, 0, -x * 0.35);
        const fin = s.add(cone(0.3, 0.85, 4), dark, x * 0.85, 0.05, -0.3, head); fin.rotation.set(-0.5, 0, -x * 1.2);
        for (const z of [0.7, 1, 1.3]) { s.add(cone(0.07, 0.24, 6), tooth, x * 0.36, -0.3, z, head).rotation.x = PI; s.add(cone(0.06, 0.2, 6), tooth, x * 0.32, 0.14, z - 0.08, jaw); }
      }
      for (let i = 0; i < 4; i++) s.add(cone(0.14, 0.42, 4), gold, 0, 0.62 - i * 0.12, -0.05 - i * 0.24, head).rotation.x = -0.5 - i * 0.2;
      head.add(jaw); s.add(box(0.74, 0.18, 1.1), skin, 0, 0, 0.75, jaw); s.add(box(0.5, 0.06, 0.9), throat, 0, 0.11, 0.75, jaw);
      const glow = s.add(disc(), s.light('#ff6a1a', 0.4), 0, 0.03), w1 = s.shock('#ff7a1a'), w2 = s.shock('#ffd23d');
      return (t) => {
        const k = max(0.001, pop(t, 0.1, 0.7) * (1 - ease(t, 4.2, 4.6))), blow = ease(t, 1.05, 1.2) * (1 - ease(t, 3.7, 3.95));
        head.scale.setScalar(k * 1.08); head.position.set(0, 2.75 + sin(t * 3) * 0.1, -0.4 - ease(t, 0.5, 0.95) * 0.3 * (1 - blow));
        head.rotation.set(-0.35 * ease(t, 0.5, 0.95) * (1 - blow) + 0.12 * blow + rnd(0.012) * blow, sin((t - 1.1) * 2.4) * 0.45 * blow, 0);
        jaw.rotation.x = 0.12 + blow * 0.5; glow.scale.setScalar(max(0.001, 1.7 * k + blow * 0.2 * sin(t * 25)));
        wave(w1, t - 1.05, 4.5); wave(w2, t - 3.7, 4);
      };
    },
    cues: [
      [0.1, (E) => { E.sound('growl'); E.burst(0, 2.8, -0.4, FIRE, 40, 'spark', 5, 0.24); }],
      [1.05, (E) => { E.sound('roar'); E.shake(0.4); }], [2.3, (E) => E.shake(0.25)],
      [4.2, (E) => { E.sound('boom'); E.burst(0, 2.8, -0.2, FIRE, 60, 'spark', 7, 0.3); }],
    ],
    rain(t, E) {
      if (t > 0.3 && t < 1) { const a = Math.random() * TAU, r = 1.8; E.spark(cos(a) * r, 2.8 + sin(a) * r, 1, -cos(a) * r * 2.6, -sin(a) * r * 2.6, 0, { g: 0, size: 0.16, life: 0.36 }, any(FIRE)); }
      if (t < 1.1 || t > 3.75) return;
      const y = sin((t - 1.1) * 2.4) * 0.45;
      for (let i = 0; i < 4; i++) { const v = 8 + Math.random() * 4, d = y + rnd(0.17); E.spark(sin(y) * 1.5, 2.5, cos(y) * 1.4, sin(d) * v, 0.4 + rnd(1), cos(d) * v, { g: -1.5, drag: 1.1, size: 0.3 + Math.random() * 0.42, life: 0.5 + Math.random() * 0.3 }, any(FIRE)); }
    },
    every: 0.016,
  },

  emo_meteor: {
    s: 4,
    lift: (t) => (t < 0.4 ? 0 : t < 1.05 ? 5 * (1 - (1 - (t - 0.4) / 0.65) ** 2) : t < 1.55 ? 5 + sin((t - 1.05) * 6) * 0.12 : t < 1.8 ? 5 * (1 - ((t - 1.55) / 0.25) ** 2) : 0),
    pose(t, H, F, P) {
      P.bob = this.lift(t);
      if (t < 0.4) { P.bob = -ease(t, 0, 0.3) * 0.12; P.lean = 0.25; H[0].position.set(-0.5, 0.5, -0.3); H[1].position.set(0.5, 0.5, -0.3); }
      else if (t < 1.05) { H[0].position.set(-0.3, 1.5, 0.1); H[1].position.set(0.3, 1.5, 0.1); F[0].position.y = F[1].position.y = -0.05; }
      else if (t < 1.8) { P.spin = ease(t, 1.05, 1.6) * TAU * 2; H[0].position.set(-0.45, 0.6, 0.3); H[1].position.set(0.45, 0.6, 0.3); }
      else if (t < 2.5) { P.lean = 0.42; H[0].position.set(-0.62, 1, -0.35); H[1].position.set(0.4, 0.22, 0.5); F[0].position.z = -0.25; F[1].position.set(0.3, 0.1, 0.25); }
      else { const w = abs(sin(t * 8)); H[0].position.set(-0.55, 1.35 + w * 0.15, 0.1); H[1].position.set(0.55, 1.35 + w * 0.15, 0.1); P.bob = w * 0.12; P.lean = -0.12; }
    },
    build(s) {
      const aim = s.add(ring(1.5, 0.06), s.light('#ff5a14', 0.9), 0, 0.07); aim.rotation.x = PI / 2; const dot = s.add(disc(), s.light('#ff5a14', 0.3), 0, 0.04);
      const ball0 = s.node(0, 0, 0), core = s.add(ball(0.95), s.light('#ff7a1a', 0.55), 0, 0, 0, ball0), hot = s.add(ball(0.78), s.light('#ffd23d', 0.4), 0, 0, 0, ball0), tail = s.add(cone(0.9, 3.4, 18), s.light('#ff5a14', 0.5), 0, 1.75, 0, ball0);
      const hole = s.add(crack(), s.light('#ff6a1a', 1), 0, 0.06), burn = s.add(disc(), s.light('#5a1608', 0.5), 0, 0.045), fires = [];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, f = s.node(cos(a) * 1.75, 0, sin(a) * 1.75); s.add(cone(0.3, 1.3, 9), s.light('#ff6a1a', 0.85), 0, 0.65, 0, f); s.add(cone(0.17, 0.8, 9), s.light('#ffe27a', 0.95), 0, 0.4, 0, f); fires.push(f); }
      const w1 = s.shock('#ffd23d'), w2 = s.shock('#ff5a14'), w3 = s.shock('#ffffff');
      return (t) => {
        const mark = ease(t, 0.7, 1) * (t < 1.8 ? 1 : 0); aim.scale.setScalar(max(0.001, mark * (1.5 - ease(t, 1, 1.8) * 0.8))); dot.scale.setScalar(max(0.001, mark * 1.4));
        ball0.visible = t > 1.05 && t < 1.8; ball0.position.y = this.lift(t) + 0.75; ball0.scale.setScalar(0.6 + ease(t, 1.05, 1.5) * 0.55 + sin(t * 60) * 0.03); tail.visible = t > 1.55; hot.rotation.y = core.rotation.y = t * 9;
        const open = t > 1.8 ? pop(t, 1.8, 2) * (1 - ease(t, 3.4, 4)) : 0; hole.scale.set(max(0.001, open), 1, max(0.001, open)); burn.scale.setScalar(max(0.001, open * 1.25));
        fires.forEach((f, i) => { const q = t > 1.85 ? pop(t, 1.85 + i * 0.03, 2.2 + i * 0.03) * (1 - ease(t, 3.3, 3.9)) : 0; f.scale.set(max(0.001, q), max(0.001, q * (0.85 + 0.25 * sin(t * 17 + i * 2))), max(0.001, q)); });
        wave(w1, t - 1.8, 7, 0.8); wave(w2, t - 1.92, 5.5, 0.8); wave(w3, t - 0.4, 2.5, 0.5);
      };
    },
    cues: [
      [0.4, (E) => { E.sound('pad'); E.dust(20); }], [1.1, (E) => E.sound('growl')],
      [1.8, (E) => { E.sound('slam'); E.sound('boom'); E.shake(0.7); E.dust(26); E.burst(0, 0.5, 0, FIRE, 90, 'star', 11, 0.34); }],
      [2.5, (E) => { E.sound('boom'); E.burst(0, 3.4, 0, GOLD, 50, 'star', 7, 0.26); }],
    ],
    rain(t, E) {
      if (t > 0.4 && t < 1.8) for (let i = 0; i < 2; i++) E.spark(rnd(0.35), this.lift(t) + (t > 1.55 ? 1.6 : 0.1), rnd(0.35), rnd(1), t > 1.55 ? 3 : -1.5, rnd(1), { g: -1, size: 0.34, life: 0.5 }, any(FIRE));
      if (t > 1.9 && t < 3.4) { const a = Math.random() * TAU; E.spark(cos(a) * 1.75, 0.6, sin(a) * 1.75, rnd(0.4), 2.2 + Math.random() * 2, rnd(0.4), { g: -0.8, size: 0.18, life: 0.8 }, any(FIRE)); }
    },
    every: 0.02,
  },

  // ---- Yönetici ----
  emo_storm: {
    s: 4.4,
    pose(t, H, F, P) {
      const up = ease(t, 0.3, 0.9) * (1 - ease(t, 3.9, 4.3)), hit = ease(t, 2.9, 3) * (1 - ease(t, 3.1, 3.5));
      P.bob = up * (1 + sin(t * 4) * 0.08); P.lean = -0.18 * up; P.roll = hit * rnd(0.12);
      H[0].position.set(-0.52 - up * 0.1, 0.7 + up * 0.85, 0.1); H[1].position.set(0.52 + up * 0.1, 0.7 + up * 0.85, 0.1);
      F[0].position.y = 0.1 - up * 0.1; F[1].position.set(0.2, 0.1 - up * 0.02, 0.03 - up * 0.15);
    },
    build(s) {
      const cloud = s.node(0, 4.5, 0), dark = s.solid('#3b2a75', 0.35), mid = s.solid('#5a3fae', 0.4);
      for (const [x, y, z, r] of [[0, 0, 0, 1], [-1.1, -0.05, 0.2, 0.75], [1.15, 0, -0.1, 0.8], [0.4, 0.1, 0.8, 0.75], [-0.4, 0.15, -0.8, 0.75], [-1.8, 0, -0.2, 0.5], [1.9, -0.05, 0.3, 0.5]]) s.add(ball(1), r > 0.7 ? dark : mid, x, y, z, cloud).scale.set(r, r * 0.62, r);
      const rune = s.node(0, 0.05, 0), a = s.add(ring(1.9, 0.045), s.light('#5ff2ff', 0.95), 0, 0, 0, rune), b = s.add(ring(1.45, 0.03), s.light('#b45cff', 0.95), 0, 0, 0, rune); a.rotation.x = b.rotation.x = PI / 2;
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; s.add(disc(), s.light(i % 2 ? '#5ff2ff' : '#b45cff', 0.9), cos(q) * 1.68, 0.01, sin(q) * 1.68, rune).scale.setScalar(0.13); }
      const shell = s.add(ball(1.05), s.light('#5ff2ff', 0.2), 0, 1.7), beam = s.add(tube(0.32, 0.5, 4.4), s.light('#dffcff', 0.9), 0, 2.2), w1 = s.shock('#5ff2ff'), w2 = s.shock('#b45cff');
      return (t) => {
        const k = max(0.001, pop(t, 0.1, 0.8) * (1 - ease(t, 4, 4.4))); cloud.scale.setScalar(k); cloud.rotation.y = t * 0.7; rune.scale.setScalar(k); rune.rotation.y = -t * 1.5;
        const f = strikes.some((q) => t > q && t < q + 0.1) ? 1.2 : 0.35; dark.emissiveIntensity = f; mid.emissiveIntensity = f;
        shell.scale.setScalar(max(0.001, ease(t, 0.6, 1) * (1 - ease(t, 3.8, 4.1)) * (1 + 0.05 * sin(t * 30)))); beam.visible = t > 2.9 && t < 3.25; beam.scale.x = beam.scale.z = max(0.01, 1 - ease(t, 2.95, 3.25));
        wave(w1, t - 2.92, 7, 0.8); wave(w2, t - 3.05, 5, 0.8);
      };
    },
    cues: [
      [0.1, (E) => E.sound('growl')],
      ...[1, 1.3, 1.6, 1.9, 2.2, 2.5].map((t, i) => [t, (E) => { const a = i * 2.4, x = cos(a) * 2, z = sin(a) * 2; E.sound('zap'); E.bolt(x, 0, 4.2, z, '#dffcff'); E.bolt(x, 0, 4.2, z, '#5ff2ff'); E.burst(x, 0.15, z, VOLT, 14, 'spark', 4, 0.14); }]),
      [2.9, (E) => { E.sound('zap'); E.sound('slam'); E.shake(0.5); for (const c of VOLT) E.bolt(0, 0, 4.4, 0, c); E.burst(0, 1.7, 0, VOLT, 80, 'spark', 10, 0.26); }],
    ],
    rain(t, E) { if (t > 0.8 && t < 3.9) { const a = t * 7, r = 1.1; E.spark(cos(a) * r, 1.1 + ((t * 2) % 1.4), sin(a) * r, 0, 0.8, 0, { g: 0, size: 0.1, tall: 3, spin: 0, life: 0.45 }, any(VOLT)); } },
    every: 0.025,
  },

  emo_zerog: {
    s: 4.8,
    pose(t, H, F, P) {
      const up = ease(t, 0.15, 0.9) * (1 - ease(t, 4.3, 4.75));
      P.bob = up * (0.95 + sin(t * 2.4) * 0.12); P.turn = ease(t, 0.7, 4.2) * TAU; P.lean = -0.05;
      F[0].position.set(0.2 - 0.4 * (1 - up), 0.1 + up * 0.08, 0.03 + up * 0.42); F[1].position.set(-0.2 + 0.4 * (1 - up), 0.1 + up * 0.08, 0.03 + up * 0.36);
      H[0].position.set(-0.52, 0.7 - up * 0.12, 0.02 + up * 0.32); H[1].position.set(0.52, 0.7 - up * 0.12, 0.02 + up * 0.32);
    },
    build(s) {
      const mid = s.node(0, 1.75, 0), rings = [[1.35, '#5ff2ff'], [1.6, '#b45cff'], [1.85, '#ff5cc8']].map(([r, c]) => s.add(ring(r, 0.05), s.light(c, 0.95), 0, 0, 0, mid));
      const cubes = Array.from({ length: 10 }, (_, i) => s.add(box(0.24, 0.24, 0.24), s.solid(['#5ff2ff', '#b45cff', '#ff5cc8'][i % 3], 0.8), 0, 0, 0, mid));
      const pad = s.node(0, 0.05, 0); [0.7, 1.2, 1.7].forEach((r, i) => { s.add(ring(r, 0.025), s.light(i % 2 ? '#b45cff' : '#5ff2ff', 0.9), 0, 0, 0, pad).rotation.x = PI / 2; });
      const cone0 = s.add(tube(1.5, 0.6, 1.5, 32), s.light('#5ff2ff', 0.16), 0, 0.75), w1 = s.shock('#ff5cc8'), w2 = s.shock('#5ff2ff');
      return (t) => {
        const k = max(0.001, pop(t, 0.2, 0.9)), end = ease(t, 4.05, 4.5);
        rings.forEach((m, i) => { m.rotation.set(t * (1.3 + i * 0.4) + i, t * (0.9 - i * 0.5), i); m.scale.setScalar(k * (1 + end * 2.2)); m.material.opacity = 0.95 * (1 - end); });
        cubes.forEach((m, i) => { const a = (i / 10) * TAU + t * 1.6, r = (2.15 + sin(t * 2 + i) * 0.12) * k * (1 + end * 1.6); m.position.set(cos(a) * r, sin(a * 2 + t) * 0.75, sin(a) * r); m.rotation.set(t * 2 + i, t * 3, 0); m.scale.setScalar(max(0.001, k * (1 - end))); });
        pad.scale.setScalar(k * (1 - end) + 0.001); pad.rotation.y = t; cone0.scale.set(k, 1, k); cone0.material.opacity = 0.16 * min(1, k) * (1 - end);
        wave(w1, t - 4.1, 6, 0.7); wave(w2, t - 0.25, 3, 0.6);
      };
    },
    cues: [[0.15, (E) => E.sound('warp')], [2, (E) => E.sound('warp')], [4.1, (E) => { E.sound('boom'); E.shake(0.2); E.burst(0, 1.75, 0, ['#5ff2ff', '#ff5cc8', '#b45cff', '#ffffff'], 90, 'spark', 9, 0.22); }]],
    rain(t, E) { if (t < 4.1) { const a = Math.random() * TAU, r = Math.random() * 1.6; E.spark(cos(a) * r, 0.1, sin(a) * r, 0, 1.8, 0, { g: 0, size: 0.09, tall: 3, spin: 0, life: 0.9 }, any(['#5ff2ff', '#b45cff', '#ff5cc8'])); } },
    every: 0.04,
  },

  // ---- Moderatör ----
  emo_dome: {
    s: 4.2,
    pose(t, H, F, P) {
      const jump = t < 0.55 ? sin((t / 0.55) * PI) * 0.9 : 0, hold = ease(t, 0.55, 0.65) * (1 - ease(t, 3.6, 3.9)), up = t < 0.55 ? 1 : 0;
      P.bob = jump; P.lean = 0.28 * hold * (1 - ease(t, 1, 1.3)); const w = sin(t * 9) * 0.05;
      H[0].position.set(-0.52 - hold * 0.18, 0.7 + up * 0.8 + ease(t, 1, 1.3) * hold * 0.6 + w, 0.05 + hold * 0.15); H[1].position.set(0.52 + hold * 0.18, 0.7 + up * 0.8 + ease(t, 1, 1.3) * hold * 0.6 - w, 0.05 + hold * 0.15);
      F[0].position.x = -0.2 - hold * 0.12; F[1].position.x = 0.2 + hold * 0.12;
    },
    build(s) {
      const geo = G('dome', () => new THREE.IcosahedronGeometry(2.3, 2)), wire = G('domeWire', () => new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(2.31, 2)));
      const dome = s.node(0, 0.2, 0), skin = s.add(geo, s.light('#2fe0a0', 0.2), 0, 0, 0, dome); skin.material.side = THREE.BackSide;
      const lm = new THREE.LineBasicMaterial({ color: '#eafff6', transparent: true, opacity: 0.9, fog: false }); s.mats.push(lm); dome.add(new THREE.LineSegments(wire, lm));
      const plate = G('shield', () => { const q = new THREE.Shape(); q.moveTo(0, 0.5); q.quadraticCurveTo(0.2, 0.4, 0.42, 0.4); q.quadraticCurveTo(0.45, -0.15, 0, -0.55); q.quadraticCurveTo(-0.45, -0.15, -0.42, 0.4); q.quadraticCurveTo(-0.2, 0.4, 0, 0.5); return new THREE.ExtrudeGeometry(q, { depth: 0.1, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03, bevelSegments: 2 }); });
      const star = G('shieldStar', () => { const q = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 + PI / 2, r = i % 2 ? 0.1 : 0.23; q[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } return new THREE.ShapeGeometry(q); });
      const green = s.solid('#17a56d', 0.4), white = s.solid('#f4fff9', 0.7), orbit = s.node(0, 1.15, 0), plates = [];
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, n = s.node(sin(a) * 1.55, 0, cos(a) * 1.55, orbit); n.rotation.y = a; s.add(plate, green, 0, 0, 0, n); s.add(star, white, 0, 0.02, 0.15, n); plates.push(n); }
      const w = [s.shock('#48ffb0'), s.shock('#ffffff'), s.shock('#17c97f')];
      return (t) => {
        const k = t < 0.55 ? 0.001 : max(0.001, pop(t, 0.55, 0.95)) * (1 + 0.02 * sin(t * 12)) * (1 + ease(t, 3.55, 3.75) * 0.25), out = ease(t, 3.55, 3.8);
        dome.scale.setScalar(k); dome.rotation.y = t * 0.3; skin.material.opacity = (0.2 + 0.1 * sin(t * 6)) * (1 - out); lm.opacity = 0.9 * (1 - out);
        orbit.rotation.y = t * 2.2; plates.forEach((n, i) => { n.scale.setScalar(max(0.001, (t < 0.8 ? 0 : pop(t, 0.8 + i * 0.08, 1.15 + i * 0.08)) * (1 - out))); n.position.y = sin(t * 3 + i) * 0.14; });
        wave(w[0], t - 0.55, 6); wave(w[1], t - 0.68, 4.5); wave(w[2], t - 3.6, 7, 0.6);
      };
    },
    cues: [
      [0.02, (E) => E.sound('jump')], [0.55, (E) => { E.sound('slam'); E.sound('warp'); E.shake(0.4); E.dust(16); E.burst(0, 0.4, 0, LEAF, 40, 'spark', 7, 0.2); }],
      [3.6, (E) => { E.sound('boom'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; E.burst(cos(a) * 1.8, 1.3, sin(a) * 1.8, LEAF, 12, 'star', 5, 0.22); } }],
    ],
    rain(t, E) { if (t > 0.8 && t < 3.5) { const a = Math.random() * TAU; E.spark(cos(a) * 2.2, 0.2, sin(a) * 2.2, 0, 1.6, 0, { g: 0, size: 0.14, life: 0.9 }, any(LEAF)); } },
    every: 0.045,
  },

  emo_gavel: {
    s: 3.9,
    hits: [0.8, 1.45, 2.3],
    /** 1: tokmak havada, 0: yerde. */
    swing(t) {
      for (const [i, h] of this.hits.entries()) { const from = i ? this.hits[i - 1] : 0; if (t <= h) { const up = ease(t, from + 0.12, h - 0.16), d = clamp((t - (h - 0.13)) / 0.13); return up * (1 - d * d) * (i === 2 ? 1.18 : 1); } }
      return ease(t, 2.9, 3.3) * 0.8;
    },
    pose(t, H, F, P) {
      const u = this.swing(t); P.lean = 0.3 - u * 0.55; P.bob = u * 0.16;
      H[0].position.set(-0.2, 0.72 + u * 0.75, 0.52 - u * 0.25); H[1].position.set(0.2, 0.8 + u * 0.8, 0.56 - u * 0.25);
      F[0].position.x = -0.28; F[1].position.set(0.28, 0.1, 0.15);
    },
    build(s) {
      const wood = s.solid('#8a4a22', 0.25), green = s.solid('#17a56d', 0.4), gold = s.solid('#ffcb3d', 0.45);
      const arm = s.node(0, 0.7, 0.45); s.add(tube(0.08, 0.1, 2, 12), wood, 0, 1, 0, arm); s.add(ball(0.15), gold, 0, 0, 0, arm);
      const head = s.node(0, 2.05, 0, arm); head.rotation.x = PI / 2;
      s.add(tube(0.5, 0.5, 1.05, 28), green, 0, 0, 0, head); for (const y of [-0.52, 0.52]) s.add(tube(0.57, 0.57, 0.2, 28), gold, 0, y, 0, head); s.add(tube(0.53, 0.53, 0.12, 28), gold, 0, 0, 0, head);
      const base = s.node(0, 0, 2.45); s.add(tube(0.75, 0.85, 0.16, 32), wood, 0, 0.08, 0, base); s.add(tube(0.62, 0.62, 0.06, 32), gold, 0, 0.18, 0, base);
      const waves = this.hits.map((_, i) => { const m = s.shock(i === 2 ? '#ffcb3d' : '#48ffb0'); m.position.z = 2.45; return m; }), last = s.shock('#48ffb0'); last.position.z = 2.45;
      const word = s.text('DÜZEN!', '#7bffc4');
      return (t) => {
        const k = max(0.001, pop(t, 0.02, 0.4) * (1 - ease(t, 3.5, 3.9))), u = this.swing(t); arm.scale.setScalar(k); base.scale.setScalar(k);
        arm.position.set(0, 0.62 + u * 0.75, 0.5 - u * 0.2); arm.rotation.x = 1.62 - u * 1.85;
        this.hits.forEach((h, i) => wave(waves[i], t - h, i === 2 ? 7 : 3.4)); wave(last, t - 2.42, 5);
        const w = t > 2.3 ? pop(t, 2.3, 2.55) * (1 - ease(t, 3.5, 3.8)) : 0; word.visible = w > 0.01; word.scale.set(3.4 * w, w, 1); word.position.set(0, 4.1, 0.6);
      };
    },
    cues: [
      [0.8, (E) => { E.sound('gavel'); E.shake(0.2); E.burst(0, 0.3, 2.45, LEAF, 22, 'spark', 5, 0.18); }], [1.45, (E) => { E.sound('gavel'); E.shake(0.25); E.burst(0, 0.3, 2.45, LEAF, 26, 'spark', 5, 0.18); }],
      [2.3, (E) => { E.sound('gavel'); E.sound('slam'); E.shake(0.6); E.burst(0, 0.4, 2.45, ['#ffcb3d', '#48ffb0', '#ffffff'], 80, 'star', 9, 0.28); }],
    ],
    every: 9, rain() {},
  },
};

/** İsim etiketinin gösteri boyunca ne kadar yükseleceği. */
export const tagLift = (id, t) => (SHOWS[id].tag || 0) * ease(t, 0.05, 0.5) * (1 - ease(t, SHOWS[id].s - 0.4, SHOWS[id].s));

/** Çalışan bir gösteri. root: karakterin kök düğümü, stage: oyunun efekt kapısı (küçük resimde yok). */
export class Show {
  constructor(id, root, stage) {
    this.def = SHOWS[id]; this.root = root; this.stage = stage; this.at = 0; this.t = 0; this.next = 0;
    this.set = new Set3(); this.tick = this.def.build(this.set); this.tick(0); root.add(this.set.group);
    const P = stage?.particles, S = () => sin(root.rotation.y), C = () => cos(root.rotation.y), pos = root.position;
    const wx = (x, z) => x * C() + z * S(), wz = (x, z) => z * C() - x * S();
    const put = (pool) => (x, y, z, vx, vy, vz, o, c) => P.pool(pool).emit({ x: pos.x + wx(x, z), y: pos.y + y, z: pos.z + wz(x, z), vx: wx(vx, vz), vy, vz: wz(vx, vz), ...o }, c);
    this.E = stage && {
      star: put('star'), spark: put('spark'), bill: put('bill'),
      burst: (x, y, z, ...r) => P.burst(pos.x + wx(x, z), pos.y + y, pos.z + wz(x, z), ...r),
      bolt: (x, y0, y1, z, c) => P.bolt(pos.x + wx(x, z), pos.y + y0, pos.y + y1, pos.z + wz(x, z), c),
      dust: (n) => P.dust(pos.x, pos.y, pos.z, n), pillar: (c) => P.pillar(pos.x, pos.y, pos.z, c),
      sound: (n) => stage.sound(n, pos), shake: (k) => stage.shake(k, pos),
    };
  }
  update(t) {
    const { def, E } = this;
    this.tick(t);
    if (!E) return;
    while (this.next < def.cues.length && def.cues[this.next][0] <= t) def.cues[this.next++][1](E);
    // Yavaş karede geçen süre kadar, ama bir karede en çok 6 parçacık turu
    this.at = min(this.at + t - this.t, def.every * 6); this.t = t;
    for (const step = def.every * (calm ? 1.7 : 1); this.at >= step; this.at -= step) def.rain(t, E);
  }
  dispose() { this.set.dispose(); }
}
const strikes = SHOWS.emo_storm.cues.map(([t]) => t).slice(1);
export function poseShow(id, t, H, F, P) { stand(H, F); SHOWS[id].pose(t, H, F, P); return P; }
