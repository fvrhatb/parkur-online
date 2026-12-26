// Karakter paketlerinin ifadeleri; biçim staffemotes.js'deki gösterilerle aynıdır.
import * as THREE from 'three';
import { once, cyl, sph, cone, tor, box } from './kit.js';
import { TAU, ease, pop, small, shock, strand } from './bosscosmetics.js';

const { sin, cos, abs, max, PI } = Math;
const rnd = (v) => (Math.random() - 0.5) * 2 * v, any = (l) => l[(Math.random() * l.length) | 0];
const GOLD = ['#ffd23d', '#fff3b8', '#ffb21a'], FIRE = ['#fff3a0', '#ffc02e', '#ff7a1a', '#f03a10'], SMOKE = ['#8a8fb0', '#c9cde0', '#5b5f80'], TOON = ['#5ff2ff', '#ffffff', '#ff8a2b'], GREEN = ['#8ed67d', '#57b947', '#fff0bf'];
const rise = (s, t, a = 0.1, b = 0.4) => small(pop(t, a, b) * (1 - ease(t, s - 0.4, s - 0.05)));

export const CHAR_SHOWS = {
  // Toprağı kazar, sandık fırlar ve altın saçılır
  emo_kor: {
    s: 4.2,
    pose(t, H, F, P) {
      const dig = ease(t, 0.1, 0.3) * (1 - ease(t, 1.45, 1.6)), k = sin(t * 11) * dig, joy = ease(t, 1.7, 1.95) * (1 - ease(t, 3.8, 4.15)), hop = abs(sin(t * 7)) * joy;
      P.lean = 0.42 * dig + k * 0.13 - 0.1 * joy; P.bob = 0.2 * hop; P.roll = sin(t * 7) * 0.09 * joy;
      H[0].position.set(-0.52 + 0.3 * dig - 0.1 * joy, 0.7 - 0.1 * dig + k * 0.16 + 0.85 * joy, 0.02 + 0.56 * dig); H[1].position.set(0.52 - 0.3 * dig + 0.1 * joy, 0.7 + 0.06 * dig - k * 0.16 + 0.85 * joy, 0.02 + 0.48 * dig);
      for (const f of F) f.position.y = 0.1 + 0.2 * hop;
    },
    build(s) {
      const wood = s.solid('#7a4320', 0.22), dark = s.solid('#4d2912', 0.2), au = s.solid('#ffc928', 0.5), dirt = s.solid('#a9793f', 0.2), red = s.solid('#e0274b', 0.5);
      const pile = s.add(once('korkum', () => new THREE.SphereGeometry(0.62, 18, 8, 0, TAU, 0, PI / 2)), dirt, 0, 0, 1.15), c = s.node(0, 0, 1.15);
      s.add(box(0.95, 0.42, 0.62), wood, 0, 0.21, 0, c); for (const x of [-0.36, 0.36]) s.add(box(0.1, 0.44, 0.65), au, x, 0.21, 0, c); s.add(box(0.98, 0.07, 0.65), dark, 0, 0.42, 0, c); s.add(box(0.16, 0.18, 0.05), au, 0, 0.36, 0.33, c);
      const heap = s.node(0, 0.42, 0, c); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.055 * Math.sqrt(i) * 1.6, m = s.add(cyl(0.09, 0.09, 0.025, 16), au, cos(a) * r * 1.5, 0.1 - r * 0.25, sin(a) * r, heap); m.rotation.set(sin(i * 5) * 0.6, 0, cos(i * 3) * 0.6); }
      s.add(sph(0.075), red, 0.14, 0.17, 0.1, heap);
      const lid = s.node(0, 0.45, -0.31, c), arc = s.add(once('korkapak', () => new THREE.CylinderGeometry(0.31, 0.31, 0.95, 20, 1, false, 0, PI).rotateZ(PI / 2).rotateX(-PI / 2)), wood, 0, 0, 0.31, lid); arc.rotation.x = 0; for (const x of [-0.36, 0.36]) { const b = s.add(tor(0.31, 0.035, PI), au, x, 0, 0.31, lid); b.rotation.y = PI / 2; }
      return (t) => {
        const up = rise(4.2, t, 1.5, 1.8), d = ease(t, 0.3, 1.4) * (1 - ease(t, 3.8, 4.1)); pile.scale.set(small(d), small(d * 0.5), small(d)); c.visible = t > 1.48; c.scale.setScalar(up); c.position.y = 0.22 * up + max(0, sin(ease(t, 1.5, 1.95) * PI)) * 0.55;
        lid.rotation.x = -1.95 * pop(t, 1.95, 2.25) * (1 - ease(t, 3.6, 3.85)); heap.scale.setScalar(small(ease(t, 1.95, 2.2)));
      };
    },
    cues: [...[0.35, 0.92, 1.4].map((q) => [q, (E) => { E.sound('land'); E.burst(0, 0.25, 1.1, ['#a9793f', '#d6a864'], 10, 'spark', 3, 0.16); }]), [1.55, (E) => { E.sound('pad'); E.shake(0.12); }], [2.02, (E) => { E.sound('cash'); E.burst(0, 0.9, 1.15, GOLD, 46, 'star', 5, 0.2); }]],
    every: 0.07, rain(t, E) { if (t > 2.05 && t < 3.6) E.star(rnd(0.3), 0.8, 1.15, rnd(1.6), 3.6 + Math.random() * 1.8, rnd(1.2), { g: 9, size: 0.17, life: 0.9, spin: 6 }, any(GOLD)); },
  },
  // Duman bombasıyla kaybolur, yukarıdan inip duruş alır
  emo_nin: {
    s: 3.4, tag: 0.1,
    pose(t, H, F, P) {
      const sign = ease(t, 0, 0.2) * (1 - ease(t, 0.75, 0.9)), hid = ease(t, 0.9, 1) * (1 - ease(t, 1.5, 1.62)), k = ease(t, 1.6, 1.78) * (1 - ease(t, 3, 3.35)), z = sin(t * 26) * sign;
      P.bob = hid * 7 + max(0, 1 - (t - 1.5) / 0.22) * (t > 1.5 ? 2.4 : 0) - 0.02 * k; P.spin = t > 0.9 && t < 1.8 ? ease(t, 1.5, 1.8) * TAU : 0; P.lean = 0.22 * k; P.turn = -0.45 * k;
      H[0].position.set(-0.52 + 0.42 * sign, 0.7 + (0.2 + z * 0.05) * sign + 0.35 * k, 0.02 + 0.55 * sign + 0.45 * k); H[1].position.set(0.52 - 0.42 * sign + 0.12 * k, 0.7 + (0.3 - z * 0.05) * sign + 0.75 * k, 0.02 + 0.55 * sign - 0.3 * k);
      F[0].position.set(-0.2 - 0.12 * k, 0.1, 0.03 + 0.26 * k); F[1].position.set(0.2 + 0.12 * k, 0.1, 0.03 - 0.26 * k);
    },
    build(s) {
      const g = s.solid('#c9cde0', 0.45), log = s.solid('#9a6236', 0.25), cut = s.solid('#f0cf98', 0.3), n = s.node(0, 0, 0), puff = []; for (let i = 0; i < 11; i++) puff.push([s.add(sph(0.42), g, 0, 0, 0), i * 2.4, 0.3 + (i % 4) * 0.28]);
      s.add(cyl(0.24, 0.24, 0.95, 18), log, 0, 0.47, 0, n); for (const y of [0, 0.95]) s.add(cyl(0.2, 0.2, 0.012, 18), cut, 0, y, 0, n);
      const w = s.shock('#ff4b5f');
      return (t) => {
        for (const [m, a, y] of puff) { let k = 0, q = 0; for (const b of [0.85, 1.52]) { const p = (t - b) / 0.62; if (p > 0 && p < 1) { k = sin(p ** 0.55 * PI); q = p; } } m.visible = k > 0.02; m.scale.setScalar(small(k)); m.position.set(cos(a) * (0.3 + q * 0.75), y + q * 0.4, sin(a) * (0.3 + q * 0.75)); }
        n.visible = t > 0.95 && t < 1.62; n.rotation.z = ease(t, 1.1, 1.45) * 1.4; shock(w, t - 1.72, 2.6, 0.5);
      };
    },
    cues: [[0.86, (E) => { E.sound('boom'); E.burst(0, 0.6, 0, SMOKE, 34, 'spark', 3.4, 0.3); }], [1.5, (E) => E.sound('dive')], [1.72, (E) => { E.sound('slam'); E.shake(0.2); E.burst(0, 0.15, 0, ['#ff4b5f', '#ffffff'], 26, 'spark', 5, 0.14); }]],
    every: 9, rain() {},
  },
  // Şişinip yere vurur ve kükrer
  emo_din: {
    s: 3.6, tag: 0.2, steps: [0.35, 0.75, 1.15],
    pose(t, H, F, P) {
      const r = ease(t, 1.5, 1.68) * (1 - ease(t, 2.9, 3.2)), step = (o) => max(0, sin(max(0, Math.min(1, (t - o + 0.32) / 0.32)) * PI)), a = step(0.35) + step(1.15), b = step(0.75), pre = ease(t, 1.18, 1.38) * (1 - ease(t, 1.5, 1.6));
      P.roll = (b - a) * 0.17 + sin(t * 46) * 0.025 * r; P.lean = -0.3 * pre + 0.4 * r; P.bob = 0.06 * (a + b);
      const paw = 0.12 * sin(t * 12) * (1 - r); H[0].position.set(-0.32 - 0.36 * r, 0.82 + paw + 0.18 * r, 0.42 + 0.1 * r); H[1].position.set(0.32 + 0.36 * r, 0.82 - paw + 0.18 * r, 0.42 + 0.1 * r);
      F[0].position.y = 0.1 + a * 0.32; F[1].position.y = 0.1 + b * 0.32; F[0].position.x = -0.26; F[1].position.x = 0.26;
    },
    build(s) {
      const w = this.steps.map((_, i) => { const m = s.shock('#8ed67d'); m.position.x = i % 2 ? 0.26 : -0.26; return m; }), c = [0, 1, 2, 3].map(() => s.add(once('kukrehalka', () => new THREE.TorusGeometry(0.5, 0.05, 8, 36)), s.light('#d8ffcb', 0), 0, 1.15, 0.7)), word = s.text('ROAAAR!', '#b8ff8a', '#1c4a16');
      return (t) => {
        this.steps.forEach((q, i) => shock(w[i], t - q, 1.7, 0.45)); c.forEach((m, i) => { const k = ((t - 1.62 - i * 0.16) / 0.64), q = k - Math.floor(k), v = k > 0 && t < 2.9; m.visible = v; if (v) { m.position.set(0, 1.12 - q * 0.35, 0.75 + q * 2.4); m.scale.setScalar(0.35 + q * 1.5); m.material.opacity = 0.75 * (1 - q); } });
        const k = t > 1.6 ? pop(t, 1.6, 1.85) * (1 - ease(t, 2.9, 3.2)) : 0; word.visible = k > 0.01; word.scale.set(2.9 * k, 0.85 * k, 1); word.position.set(sin(t * 44) * 0.03, 3.25, 0.2);
      };
    },
    cues: [...[0.35, 0.75, 1.15].map((q, i) => [q, (E) => { E.sound('land'); E.shake(0.12); E.burst(i % 2 ? 0.26 : -0.26, 0.1, 0.1, ['#c9b48a', '#efe0bd'], 9, 'spark', 2.4, 0.14); }]), [1.6, (E) => { E.sound('roar'); E.shake(0.5); E.burst(0, 1.1, 0.8, GREEN, 30, 'spark', 6, 0.18); }]],
    every: 9, rain() {},
  },
  // Kılıcını göğe kaldırır, ışık iner
  emo_sov: {
    s: 4, tag: 1.3,
    pose(t, H, F, P) {
      const kneel = ease(t, 0.05, 0.35) * (1 - ease(t, 0.85, 1.1)), up = ease(t, 0.95, 1.25) * (1 - ease(t, 3.4, 3.85));
      P.lean = 0.24 * kneel - 0.08 * up; P.bob = -0.05 * kneel + 0.06 * up;
      H[0].position.set(-0.52 + 0.4 * kneel + 0.02 * up, 0.7 - 0.02 * kneel - 0.05 * up, 0.02 + 0.5 * kneel + 0.1 * up); H[1].position.set(0.52 - 0.4 * kneel - 0.12 * up, 0.7 + 0.06 * kneel + 1.02 * up, 0.02 + 0.52 * kneel + 0.12 * up); F[0].position.z = 0.03 + 0.24 * kneel;
    },
    build(s) {
      const steel = s.solid('#e4ecf7', 0.4), au = s.solid('#ffc928', 0.5), blue = s.solid('#2b52b8', 0.4), w = s.node(), beam = s.add(cyl(0.55, 0.95, 7, 32), s.light('#ffe9a0', 0), 0, 3.5, 0), core = s.add(cyl(0.2, 0.42, 7, 24), s.light('#ffffff', 0), 0, 3.5, 0), halo = s.add(once('sovhale', () => new THREE.RingGeometry(1.15, 1.32, 48).rotateX(-PI / 2)), s.light('#ffd23d', 0), 0, 0.05, 0), r = s.shock('#ffd23d');
      s.add(once('kilic', () => { const q = new THREE.Shape(); q.moveTo(-0.075, 0); q.lineTo(-0.065, 1.12); q.lineTo(0, 1.3); q.lineTo(0.065, 1.12); q.lineTo(0.075, 0); q.closePath(); return new THREE.ExtrudeGeometry(q, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 1 }).translate(0, 0.12, -0.015); }), steel, 0, 0, 0, w);
      s.add(box(0.42, 0.07, 0.09), au, 0, 0.12, 0, w); s.add(cyl(0.035, 0.035, 0.24, 12), blue, 0, 0, 0, w); s.add(sph(0.06), au, 0, -0.14, 0, w); for (const x of [-0.22, 0.22]) s.add(sph(0.05), au, x, 0.12, 0, w);
      return (t) => {
        const k = rise(4, t, 0.05, 0.3), up = ease(t, 0.95, 1.25) * (1 - ease(t, 3.4, 3.85)), kneel = 1 - ease(t, 0.85, 1.1); w.scale.setScalar(k); w.position.set(0.12 + 0.28 * (1 - kneel), 0.76 + 0.96 * up, 0.54 - 0.4 * up); w.rotation.set(PI * kneel, up * 0.5, 0);
        const g = ease(t, 1.2, 1.5) * (1 - ease(t, 3.1, 3.6)), f = 0.85 + sin(t * 17) * 0.15; beam.material.opacity = 0.28 * g * f; core.material.opacity = 0.4 * g; beam.visible = core.visible = halo.visible = g > 0.01; halo.material.opacity = 0.8 * g; halo.scale.setScalar(small(0.6 + 0.4 * g)); shock(r, t - 1.25, 4);
      };
    },
    cues: [[0.3, (E) => { E.sound('gavel'); E.burst(0.1, 0.1, 0.6, ['#ffffff', '#ffe9a0'], 12, 'spark', 3, 0.1); }], [1.22, (E) => { E.sound('enter'); E.shake(0.2); E.burst(0.4, 2.9, 0.1, GOLD, 50, 'star', 5, 0.2); }]],
    every: 0.05, rain(t, E) { if (t > 1.3 && t < 3.2) { const a = Math.random() * TAU; E.star(cos(a) * 1.05, 0.1, sin(a) * 1.05, 0, 2.2 + Math.random() * 1.6, 0, { g: -0.4, size: 0.12, life: 1.1, spin: 3 }, any(GOLD)); } },
  },
  // Tavayı alevlendirir, krebi havada çevirir
  emo_asc: {
    s: 4, tag: 1.2, tosses: [1.5, 2.5],
    air(t) { for (const q of this.tosses) if (t > q && t < q + 0.8) return (t - q) / 0.8; return 0; },
    pose(t, H, F, P) {
      const k = ease(t, 0.05, 0.3) * (1 - ease(t, 3.65, 3.95)); let f = 0; for (const q of this.tosses) f += ease(t, q - 0.22, q - 0.08) * (1 - ease(t, q - 0.06, q + 0.04)) * -0.16 + ease(t, q - 0.06, q + 0.04) * (1 - ease(t, q + 0.1, q + 0.35)) * 0.3;
      const mix = sin(t * 15) * 0.05 * (t < 1.3 ? k : 0), kiss = ease(t, 3.3, 3.42) * (1 - ease(t, 3.55, 3.75));
      P.lean = 0.1 * k - f * 0.5; P.bob = abs(sin(t * 5)) * 0.05 * k + max(0, f) * 0.25; P.roll = sin(t * 5) * 0.05 * k;
      H[1].position.set(0.52 - 0.16 * k + mix, 0.7 + 0.12 * k + f, 0.02 + 0.5 * k); H[0].position.set(-0.52 + 0.34 * kiss, 0.7 + 0.12 * k + 0.2 * kiss, 0.02 + 0.2 * k + 0.35 * kiss);
    },
    build(s) {
      const iron = s.solid('#2f3547', 0.3), wood = s.solid('#6b3d1c', 0.25), cake = s.solid('#eaa94e', 0.35), rim = s.solid('#c57c28', 0.3), p = s.node(), c = s.node(), fl = [0, 1, 2, 3, 4, 5, 6].map((i) => [s.add(cone(0.12, 0.5, 10), s.light(FIRE[i % 4], 0.85), 0, 0, 0), i]);
      const h = s.add(cyl(0.035, 0.03, 0.46, 12), wood, 0, 0, 0.14, p); h.rotation.x = PI / 2; s.add(cyl(0.34, 0.27, 0.1, 30), iron, 0, 0, 0.64, p); s.add(cyl(0.3, 0.3, 0.012, 30), s.solid('#4a5268', 0.3), 0, 0.048, 0.64, p); s.add(cyl(0.25, 0.25, 0.045, 28), cake, 0, 0, 0, c); s.add(tor(0.245, 0.024), rim, 0, 0, 0, c).rotation.x = PI / 2;
      return (t) => {
        const k = rise(4, t, 0.05, 0.3), a = this.air(t), ph = {}; const H = [{ position: new THREE.Vector3() }, { position: new THREE.Vector3() }]; this.pose(t, H, [], ph); const q = H[1].position;
        p.position.copy(q); p.scale.setScalar(k); p.rotation.x = -max(0, q.y - 0.82) * 1.6; c.scale.setScalar(k); c.position.set(q.x, (a ? 0.94 + 4 * a * (1 - a) * 1.75 : q.y + 0.08), q.z + 0.64); c.rotation.x = a * TAU * 1.5;
        const f = ease(t, 0.5, 0.7) * (1 - ease(t, 1.3, 1.5)) + ease(t, 3.1, 3.2) * (1 - ease(t, 3.45, 3.6)); for (const [m, i] of fl) { m.visible = f > 0.02; const z = i * 0.9; m.position.set(q.x + cos(z) * 0.2, q.y + 0.1 + 0.25 * f, q.z + 0.64 + sin(z) * 0.2); m.scale.set(0.9, small(f * (0.9 + sin(t * 31 + i * 2) * 0.35) * 1.5), 0.9); }
      };
    },
    cues: [[0.55, (E) => { E.sound('dive'); E.burst(0.36, 1.1, 1.15, FIRE, 26, 'spark', 3, 0.16); }], [1.5, (E) => E.sound('jump')], [2.3, (E) => E.sound('land')], [2.5, (E) => E.sound('jump')], [3.3, (E) => { E.sound('checkpoint'); E.burst(0.3, 1.4, 1, GOLD, 30, 'star', 3.6, 0.17); }]],
    every: 0.04, rain(t, E) { if ((t > 0.55 && t < 1.35) || (t > 3.12 && t < 3.45)) E.spark(0.36 + rnd(0.18), 1.2, 1.15 + rnd(0.18), rnd(0.5), 2.2 + Math.random() * 1.6, rnd(0.5), { g: -1, size: 0.12, life: 0.45 }, any(FIRE)); },
  },
  // Kapanır, ekranla yeniden başlar, robot dansı yapar
  emo_rob: {
    s: 4.4, tag: 0.9,
    pose(t, H, F, P) {
      const off = ease(t, 0.1, 0.45) * (1 - ease(t, 1.45, 1.6)), d = ease(t, 1.75, 1.9) * (1 - ease(t, 4, 4.3)), n = Math.floor((t - 1.8) * 4), a = n % 2 ? 1 : -1, snap = ease(((t - 1.8) * 4) % 1, 0, 0.35);
      P.lean = 0.42 * off; P.turn = d * ([0, 0.7, 0, -0.7][((n % 4) + 4) % 4] * snap); P.roll = d * a * 0.12 * snap; P.bob = d * 0.09 * (1 - snap);
      const y = (v) => 0.7 + d * (v > 0 ? 0.62 : -0.12) * snap - 0.2 * off; H[0].position.set(-0.52 - 0.06 * d, y(a), 0.02 + 0.22 * d + 0.3 * off); H[1].position.set(0.52 + 0.06 * d, y(-a), 0.02 + 0.22 * d + 0.3 * off);
    },
    build(s) {
      const panel = s.node(0, 2.55, 0.25), bg = s.add(box(1.9, 0.62, 0.03), s.light('#0c1c30', 0.85), 0, 0, 0, panel), edge = s.add(box(1.98, 0.7, 0.02), s.light('#5ff2ff', 0.9), 0, 0, -0.02, panel); bg.renderOrder = 4; edge.renderOrder = 3;
      const lit = s.light('#48ffb0', 1), cells = [...Array(10)].map((_, i) => { const m = s.add(box(0.13, 0.28, 0.02), lit, -0.72 + i * 0.16, 0, 0.035, panel); m.renderOrder = 5; return m; }), gears = [-1, 1].map((x) => { const g = s.node(x * 0.95, 1.75, -0.15), m = s.solid('#ff8a2b', 0.4); s.add(tor(0.2, 0.06), m, 0, 0, 0, g); for (let i = 0; i < 8; i++) { const b = s.add(box(0.1, 0.12, 0.1), m, cos((i * TAU) / 8) * 0.28, sin((i * TAU) / 8) * 0.28, 0, g); b.rotation.z = (i * TAU) / 8 + PI / 2; } return g; }), tiles = [...Array(9)].map((_, i) => s.add(box(0.72, 0.04, 0.72), s.light(['#5ff2ff', '#ff8a2b', '#ff5d8f'][i % 3], 0), ((i % 3) - 1) * 0.78, 0.03, (((i / 3) | 0) - 1) * 0.78));
      return (t) => {
        const k = small(pop(t, 0.35, 0.6) * (1 - ease(t, 1.55, 1.75))), p = Math.floor(ease(t, 0.65, 1.45) * 10.01); panel.visible = k > 0.01; panel.scale.set(1, k, 1); cells.forEach((m, i) => { m.visible = i < p; });
        const g = rise(4.4, t, 1.75, 2.05); gears.forEach((m, i) => { m.visible = t > 1.75; m.scale.setScalar(g); m.rotation.z = (i ? -1 : 1) * t * 3; });
        const d = ease(t, 1.75, 1.95) * (1 - ease(t, 4, 4.3)), n = Math.floor((t - 1.8) * 4); tiles.forEach((m, i) => { m.visible = d > 0.01; m.material.opacity = d * ((i + n) % 3 === 0 ? 0.85 : 0.22); });
      };
    },
    cues: [[0.12, (E) => E.sound('fall')], ...[0.75, 0.95, 1.15, 1.35].map((q) => [q, (E) => E.sound('click')]), [1.6, (E) => { E.sound('go'); E.burst(0, 1.4, 0.3, TOON, 36, 'spark', 5, 0.16); }], ...[2.05, 2.55, 3.05, 3.55].map((q) => [q, (E) => E.sound('say')])],
    every: 0.16, rain(t, E) { if (t > 0.2 && t < 1.4) E.spark(rnd(0.3), 1.6, 0, rnd(1.6), 2.2, rnd(1.6), { g: 8, size: 0.1, life: 0.5 }, any(['#ffd23d', '#ffffff'])); },
  },
  // Lazerlerin üstünden atlar, altından eğilir, kasayı açar
  emo_ajan: {
    s: 4.6, tag: 0.3,
    pose(t, H, F, P) {
      const hop = max(0, sin(ease(t, 0.75, 1.25) * PI)), duck = ease(t, 1.45, 1.62) * (1 - ease(t, 1.95, 2.15)), spin = ease(t, 2.2, 2.6), win = ease(t, 2.95, 3.15) * (1 - ease(t, 4.2, 4.5));
      P.bob = 0.95 * hop - 0.12 * duck; P.lean = 1.05 * duck + 0.25 * hop; P.turn = spin * TAU + 0.3 * win; P.roll = 0.06 * win;
      H[0].position.set(-0.52 - 0.2 * hop + 0.12 * win, 0.7 + 0.35 * hop - 0.2 * duck + 0.05 * win, 0.02 + 0.3 * duck + 0.32 * win); H[1].position.set(0.52 + 0.2 * hop - 0.3 * win, 0.7 + 0.35 * hop - 0.2 * duck + 0.52 * win, 0.02 + 0.3 * duck + 0.42 * win);
      for (const f of F) f.position.y = 0.1 + 0.26 * hop;
    },
    build(s) {
      const beams = [[0.38, 0.35, 1.3], [1.42, 1.35, 2.05]].map(([y, a, b]) => { const n = s.node(0, y, 0), hot = s.light('#ff5468', 0.95), soft = s.light('#ff2a48', 0.35); for (const [r, m] of [[0.022, hot], [0.07, soft]]) s.add(cyl(r, r, 3.8, 10), m, 0, 0, 0, n).rotation.z = PI / 2; for (const x of [-1.9, 1.9]) s.add(box(0.16, 0.26, 0.26), s.solid('#2a2838', 0.25), x, 0, 0, n); return [n, a, b]; });
      const c = s.node(0, 0, 1.15), dark = s.solid('#3a3f55', 0.25), au = s.solid('#ffc928', 0.45); s.add(box(0.7, 0.62, 0.5), dark, 0, 0.31, 0, c); const door = s.node(-0.35, 0.31, 0.26, c); s.add(box(0.7, 0.62, 0.06), s.solid('#565d7a', 0.3), 0.35, 0, 0, door); s.add(tor(0.12, 0.028), au, 0.38, 0, 0.05, door);
      const gem = s.add(once('elmas', () => new THREE.OctahedronGeometry(0.3)), s.solid('#7fe9ff', 0.7), 0, 0, 0), r = s.shock('#7fe9ff'), word = s.text('GÖREV TAMAM', '#c9a4ff', '#2a1658');
      return (t) => {
        for (const [n, a, b] of beams) { const k = ease(t, a, a + 0.15) * (1 - ease(t, b - 0.12, b)); n.visible = k > 0.01; n.position.z = 1.6 - ((t - a) / (b - a)) * 3; n.scale.set(small(k), 1, 1); }
        const k = rise(4.6, t, 2.05, 2.35); c.visible = t > 2.05; c.scale.setScalar(k); door.rotation.y = -1.9 * ease(t, 2.6, 2.85); const g = ease(t, 2.75, 3.15); gem.visible = t > 2.72; gem.scale.setScalar(small(g * (1 - ease(t, 4.2, 4.5)))); gem.position.set(0.22 * g, 0.45 + 1.15 * g, 1.15 - 0.6 * g); gem.rotation.y = t * 3; shock(r, t - 2.95, 3.2);
        const w = t > 3 ? pop(t, 3, 3.25) * (1 - ease(t, 4.2, 4.5)) : 0; word.visible = w > 0.01; word.scale.set(3 * w, 0.88 * w, 1); word.position.set(0, 3.2, 0.2);
      };
    },
    cues: [[0.4, (E) => E.sound('zap')], [0.78, (E) => E.sound('jump')], [1.4, (E) => E.sound('zap')], [2.2, (E) => E.sound('dive')], [2.62, (E) => E.sound('door')], [2.98, (E) => { E.sound('checkpoint'); E.burst(0.2, 1.7, 0.6, ['#7fe9ff', '#ffffff', '#c9a4ff'], 46, 'star', 5, 0.19); }]],
    every: 9, rain() {},
  },
  // Kementi başının üstünde çevirir, kaktüsü yakalar
  emo_serif: {
    s: 4.6, tag: 0.45,
    pose(t, H, F, P) {
      const w = ease(t, 0.1, 0.35) * (1 - ease(t, 1.72, 1.85)), th = ease(t, 1.75, 1.9) * (1 - ease(t, 2.3, 2.5)), pull = ease(t, 2.35, 2.55) * (1 - ease(t, 4.1, 4.5)), a = t * 13;
      P.lean = 0.3 * th - 0.26 * pull; P.roll = sin(a) * 0.05 * w; P.bob = 0.05 * w * abs(sin(a / 2)); P.turn = 0;
      H[1].position.set(0.52 - 0.14 * w + cos(a) * 0.09 * w - 0.26 * th - 0.34 * pull, 0.7 + 1.05 * w + 0.35 * th + 0.18 * pull + 0.03 * sin(t * 24) * pull, 0.02 + sin(a) * 0.09 * w + 0.75 * th + 0.5 * pull); H[0].position.set(-0.52 + 0.4 * pull, 0.7 + 0.05 * w + 0.12 * pull, 0.02 + 0.32 * pull); F[1].position.z = 0.03 - 0.22 * (th + pull); F[0].position.z = 0.03 + 0.2 * (th + pull);
    },
    build(s) {
      const rope = s.solid('#e0b565', 0.35), green = s.solid('#3f9c4f', 0.3), pink = s.solid('#ff7fae', 0.4), loop = s.add(tor(0.62, 0.028), rope), line = s.add(cyl(0.02, 0.02, 1, 8), rope), c = s.node(0, 0, 2.6), word = s.text('YAKALANDIN!', '#ffcf5a', '#5a2c0c');
      s.add(cyl(0.24, 0.26, 1.05, 16), green, 0, 0.55, 0, c); s.add(sph(0.24), green, 0, 1.07, 0, c); for (const x of [-1, 1]) { const b = s.add(cyl(0.1, 0.1, 0.3, 12), green, x * 0.33, 0.55 + x * 0.1, 0, c); b.rotation.z = PI / 2; s.add(cyl(0.1, 0.1, 0.34, 12), green, x * 0.45, 0.72 + x * 0.1, 0, c); s.add(sph(0.1), green, x * 0.45, 0.89 + x * 0.1, 0, c); s.add(sph(0.1), green, x * 0.45, 0.55 + x * 0.1, 0, c); s.add(sph(0.045), s.solid('#1c1a26', 0.1), x * 0.09, 0.95, 0.225, c); } s.add(sph(0.09), pink, 0.05, 1.33, 0, c); s.add(cyl(0.45, 0.5, 0.07, 22), s.solid('#d8a860', 0.25), 0, 0.03, 0, c);
      const d = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), H = [{ position: new THREE.Vector3() }, { position: new THREE.Vector3() }], F = [{ position: new THREE.Vector3() }, { position: new THREE.Vector3() }], up = new THREE.Vector3(0, 1, 0);
      return (t) => {
        this.pose(t, H, F, {}); A.copy(H[1].position); const fly = ease(t, 1.8, 2.15), drag = ease(t, 2.55, 3.2), q = rise(4.6, t, 0.1, 0.4), a = t * 13, end = 1 - ease(t, 4.15, 4.5);
        c.scale.setScalar(q); c.position.z = 2.6 - 1.15 * drag; c.rotation.x = 0.12 * sin(t * 28) * ease(t, 2.3, 2.5) * end; c.rotation.y = PI * 0;
        const tight = ease(t, 2.15, 2.4); loop.scale.setScalar(small(q * (1 - 0.56 * tight))); B.set(A.x + cos(a) * 0.5 * (1 - fly), 0, A.z + sin(a) * 0.5 * (1 - fly)); loop.position.set(B.x * (1 - fly) + c.position.x * fly, (A.y + 0.32) * (1 - fly) + 0.62 * fly + sin(fly * PI) * 0.9, B.z * (1 - fly) + c.position.z * fly); loop.rotation.set(PI / 2 + sin(a) * 0.18 * (1 - fly), cos(a) * 0.18 * (1 - fly), 0);
        B.copy(loop.position); d.subVectors(A, B); const l = d.length() || 0.01, r0 = 0.62 * loop.scale.x; B.addScaledVector(d, Math.min(1, r0 / l)); d.subVectors(A, B); const len = d.length(); line.position.copy(A).add(B).multiplyScalar(0.5); line.scale.set(q, max(0.01, len), q); line.quaternion.setFromUnitVectors(up, d.normalize());
        const w = t > 2.45 ? pop(t, 2.45, 2.7) * end : 0; word.visible = w > 0.01; word.scale.set(3.1 * w, 0.9 * w, 1); word.position.set(0, 3.45, 0.2);
      };
    },
    cues: [...[0.4, 0.88, 1.36].map((q) => [q, (E) => E.sound('push')]), [1.8, (E) => E.sound('dive')], [2.18, (E) => { E.sound('grab'); E.burst(0, 0.7, 2.6, GOLD, 24, 'star', 3.5, 0.17); }], [2.5, (E) => E.sound('checkpoint')]],
    every: 0.06, rain(t, E) { if (t > 2.6 && t < 3.2) E.spark(rnd(0.4), 0.08, 2.4 - (t - 2.6) * 1.9, rnd(1), 1 + Math.random(), rnd(0.6), { g: 4, size: 0.14, life: 0.5 }, any(['#d9bd8a', '#f2e2bd'])); },
  },
};
