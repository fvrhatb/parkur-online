// Fiziği ileri sararak yol seçen basit sürücü. Testler ve botlar kullanır.
import { stepBody } from './physics.js';
import { STEP } from './constants.js';
import { beltSpeed, crownInReach, crownY, dropTime, METEOR_WARN, slimeY } from './obstacles.js';

const ANGLES = [0, 0.35, -0.35, 0.8, -0.8, 1.35, -1.35];
const AROUND = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

function rollout(w, b0, dir, jump, t, targetX) {
  const b = { ...b0 }, ev = [];
  const inp = { x: dir.x, z: dir.z, jump };
  const floor = Math.max(w.map.killY + 6, b0.y - 13);
  let hits = 0;
  let i = 1;
  for (; i <= 130; i++) {
    stepBody(w, b, inp, t + i * STEP, STEP, ev);
    inp.jump = false;
    for (const e of ev) if (e.type === 'hit') hits++;
    ev.length = 0;
    if (b.y < floor) return -1000 + i * 0.1;
    if (i >= 30 && b.grounded) break;
  }
  if (!b.grounded) return -500;
  const z = b.z, x = b.x;
  // İndikten sonra durabiliyor mu?
  inp.x = 0; inp.z = 0;
  for (let k = 1; k <= 20; k++) stepBody(w, b, inp, t + (i + k) * STEP, STEP, ev);
  if (!b.grounded && b.fly <= 0) return -300 + z * 0.1;
  for (const e of ev) if (e.type === 'hit') hits += 0.5;
  return z - hits * 6 - Math.abs(x - targetX) * 0.7;
}

/** Arenada bir yöne gidip durmanın değeri: düşme ve darbe kötü, hedefe yakınlık iyi. */
function survive(w, b0, dir, jump, t, go, value) {
  const b = { ...b0 }, ev = [], inp = { x: dir.x, z: dir.z, jump };
  const base = b0.y;
  for (let i = 1; i <= 66; i++) {
    if (i > go) { inp.x = 0; inp.z = 0; }
    stepBody(w, b, inp, t + i * STEP, STEP, ev);
    inp.jump = false;
    for (const e of ev) if (e.type === 'hit') return -400 + i;
    ev.length = 0;
    if (b.y < base - 2.5) return -1000 + i;
    if (b.y < -1 && base > -1) return -900 + i;
    if (w.map.lava && b.y < slimeY(w.map, t + i * STEP) + 0.05) return -1000 + i;
  }
  if (!b.grounded && b.y < base - 0.1) return -800 + (w.map.breaks ? 300 : 0);
  return value(b, t + 66 * STEP) - (jump ? 0.15 : 0);
}

/** Yalnızca karakterin birkaç saniyede ulaşabileceği parçaları içeren dünya. */
function nearby(w, b, r) {
  const v = Object.create(w);
  v.items = w.items.filter((it) => b.z > it.z0 - r && b.z < it.z1 + r && b.x > it.x0 - r && b.x < it.x1 + r && b.y > it.y0 - r && b.y < it.y1 + r);
  v.near = [];
  return v;
}

export class Autopilot {
  constructor(world, { interval = 0.15, noise = 0 } = {}) {
    this.w = world; this.interval = world.map.size < 1 ? interval * 0.6 : interval;   // küçükken kenarlar daha az affeder, daha sık karar verir
    this.noise = noise;
    this.fake = new Set(); this.next = -Infinity; this.stopAt = Infinity;
    this.inp = { x: 0, z: 0, jump: false };
  }
  targetX(b) {
    const { doors } = this.w.map;
    for (let r = 0; r < doors.length; r++) {
      const d = doors[r];
      if (b.z > d.z + 0.5 || b.z < d.z - 11) continue;
      const ids = d.xs.map((_, i) => i);
      let ok = ids.filter((i) => this.w.openDoors.has(r + ':' + i));
      if (!ok.length) ok = ids.filter((i) => !this.fake.has(r + ':' + i));
      ok.sort((p, q) => Math.abs(d.xs[p] - b.x) - Math.abs(d.xs[q] - b.x));
      return ok.length ? d.xs[ok[0]] : 0;
    }
    return 0;
  }
  input(b, t) {
    this.inp.jump = false;
    if (this.w.map.arena && t >= this.stopAt) { this.inp.x = 0; this.inp.z = 0; }
    if (t < this.next && t > this.next - 1) return this.inp;
    this.next = t + this.interval;
    if (!b.grounded || b.dive) return this.inp;
    if (this.w.map.arena) return this.arena(b, t);
    const tx = this.targetX(b);
    let best = -Infinity;
    const consider = (dir, jump) => {
      const s = rollout(this.w, b, dir, jump, t, tx) + (jump ? -0.2 : 0) + Math.random() * this.noise;
      if (s > best) { best = s; this.inp.x = dir.x; this.inp.z = dir.z; this.inp.jump = jump; }
    };
    for (const a of ANGLES) {
      const dir = { x: Math.sin(a), z: Math.cos(a) };
      consider(dir, false); consider(dir, true);
    }
    consider({ x: 0, z: 0 }, false);
    consider({ x: 0, z: -1 }, false);
    return this.inp;
  }

  // ---- Arenalar ----
  arena(b, t) {
    const value = this.goal(b, t), w = nearby(this.w, b, this.w.map.lava ? 6 : 9);
    const run = w.map.lava ? 32 : 24;
    this.stopAt = t + run * STEP;
    let best = -Infinity;
    const consider = (x, z, jump, go) => {
      const s = survive(w, b, { x, z }, jump, t, go, value) + Math.random() * this.noise;
      if (s > best) { best = s; this.inp.x = x; this.inp.z = z; this.inp.jump = jump; }
    };
    consider(0, 0, false, 0); consider(0, 0, true, 0);
    for (const a of AROUND) for (const j of [false, true]) consider(Math.sin(a), Math.cos(a), j, run);
    return this.inp;
  }
  /** Takım oyunu; social'a botlar takım, top ve yumurtaları yazar. */
  teamGoal(b) {
    const { map } = this.w, s = this.social || {};
    if (map.team === 'paint') { const T = s.spot; return T ? (q) => -Math.hypot(q.x - T.x, q.z - T.z) : (q) => -Math.hypot(q.x, q.z) * 0.1; }
    if (map.team === 'ball') {
      const B = s.ball || { x: 0, z: 0, vx: 0, vz: 0 }, d = s.team ? -1 : 1, bx = B.x + B.vx * 0.35, bz = B.z + B.vz * 0.35;
      // Kaleci: top uzaktayken kendi kalesiyle top arasında bekler
      if (s.keeper && (bz + d * map.field.hl) * d > 14) return (q) => -Math.hypot(q.x - bx * 0.35, q.z + d * (map.field.hl - 4));
      const ax0 = -bx, az0 = d * (map.field.hl + 1) - bz, l = Math.hypot(ax0, az0) || 1, ax = ax0 / l, az = az0 / l;
      const rx = b.x - bx, rz = b.z - bz, along = rx * ax + rz * az, side = Math.sign(rx * az - rz * ax) || 1;
      if (along > -0.8) return (q) => -Math.hypot(q.x - (bx - ax * 2.6 + az * side * 2.7), q.z - (bz - az * 2.6 - ax * side * 2.7));
      return (q) => { const x = q.x - bx, z = q.z - bz; return -Math.abs(x * az - z * ax) * 1.6 - Math.abs(x * ax + z * az + 0.6); };
    }
    const home = (s.team ? 1 : -1) * map.nest.z;
    if (s.carry) return (q) => -Math.hypot(q.x * 0.6, q.z - home);
    const T = s.egg;
    return T ? (q) => -Math.hypot(q.x - T.x, q.z - T.z) : (q) => -Math.hypot(q.x, q.z);
  }
  goal(b, t) {
    const { map } = this.w;
    if (map.team && map.team !== 'tail') return this.teamGoal(b);
    if (map.flying) {
      const up = crownY(map, t + 0.4) < 6.2;
      return (q, at) => -Math.hypot(q.x, q.z) + q.y * 0.3 + (up && crownInReach(map, at, q) ? 5 : 0);
    }
    if (map.tails) {
      // social: { mine, tails: [{x,z}], others: [{x,z}] }; botlar her adımda günceller
      const s = this.social || { tails: [], others: [] }, near = (q, l, far) => Math.min(far, ...l.map((o) => Math.hypot(q.x - o.x, q.z - o.z)));
      const edge = map.keep ? (q, m) => Math.max(0, Math.max(Math.abs(q.x), Math.abs(q.z)) - 12.4 + m) : map.team ? (q, m) => Math.max(0, Math.abs(q.x) - 9.6 + m) + Math.max(0, Math.abs(q.z) - 13.6 + m) : (q, m) => Math.max(0, Math.hypot(q.x, q.z) - 10.5 + m);
      if (s.mine) return (q) => near(q, s.others, 9) - edge(q, 1) * 2;
      return (q) => -near(q, s.tails, 60) - edge(q, 0) * 2;
    }
    if (map.bomb) {
      // Bomba kendindeyse en yakına koşar, değilse taşıyandan ve köşelerden uzak durur
      const s = this.social || { tails: [], others: [] }, near = (q, l, far) => Math.min(far, ...l.map((o) => Math.hypot(q.x - o.x, q.z - o.z))), edge = (q) => Math.max(0, Math.max(Math.abs(q.x), Math.abs(q.z)) - 9);
      if (s.mine) return (q) => -near(q, s.others, 40);
      return (q) => near(q, s.tails, 9) - edge(q) * 1.5;
    }
    if (map.drums) return (q) => -Math.abs(q.z) * 1.2;
    if (map.lava) {
      // Bir üstteki, belirmiş ya da az sonra belirecek basamaklar
      const steps = map.els.filter((e) => e.showAt && t > e.showAt - 0.6 && e.y + 0.25 > b.y + 0.5 && e.y + 0.25 < b.y + 1.8);
      if (steps.length) return (q) => q.y * 6 - Math.min(...steps.map((e) => Math.max(0.3, Math.hypot(e.x - q.x, e.z - q.z) - e.r)));
      const on = map.els.filter((e) => e.showAt && t > e.showAt && Math.abs(e.y + 0.25 - b.y) < 0.4);
      return (q) => q.y * 6 - (on.length ? Math.min(...on.map((e) => Math.hypot(e.x - q.x, e.z - q.z))) * 0.5 : Math.abs(Math.hypot(q.x, q.z) - 7) * 0.2);
    }
    if (map.meteors) {
      // Yalnızca gölgesi görünen meteorlardan kaçar; gerisini oyuncu gibi bilmez
      const seen = map.meteors.filter((m) => m.t > t && m.t < t + METEOR_WARN);
      const left = map.els.filter((e) => !(e.dropAt < t + METEOR_WARN));
      return (q) => -(left.length ? Math.min(...left.map((e) => Math.hypot(e.x - q.x, e.z - q.z))) : 0) * 1.5 - Math.hypot(q.x, q.z) * 0.12
        - seen.reduce((s, m) => s + Math.max(0, m.r + 2.4 - Math.hypot(m.x - q.x, m.z - q.z)) * 3, 0);
    }
    if (map.belts) {
      const strips = map.els.filter((e) => e.belt).map((e) => [e.x, beltSpeed(e, t + 0.3)]);
      return (q) => -Math.abs(q.z - 3) * 0.8 - Math.min(...strips.map(([x, v]) => Math.abs(q.x - x) * 0.7 - v * 0.9));
    }
    if (map.waves) {
      const next = map.waves.find((v) => 34 - v.v * (t - v.t0) > b.z - 1);
      const xs = next ? next.row.map((h, i) => [(i - 2) * 3, h]).filter(([, h]) => h < 3) : [[0, 0]];
      return (q) => -Math.min(...xs.map(([x, h]) => Math.abs(q.x - x) + h * 1.5)) - Math.abs(q.z - 2.5) * 0.25;
    }
    if (map.calls) {
      const c = map.calls.find((k) => t < k.back);
      const good = c && t > c.call ? map.els.filter((e, i) => e.calls && c.syms[i] === c.target) : [];
      if (!good.length) return (q) => -Math.hypot(q.x, q.z) * 0.2;
      return (q) => -Math.min(...good.map((e) => Math.hypot(q.x - e.x, q.z - e.z)));
    }
    if (map.breaks) {
      const left = map.els.filter((e) => Math.abs(e.y + 0.25 - b.y) < 2 && dropTime(e, this.w) > t + 1.5 && !this.w.broken.has(e.i));
      return (q) => {
        let s = q.y * 4;
        for (const e of left) { const d = Math.hypot(e.x - q.x, e.z - q.z); if (d < 1) s += 3; else if (d < 5) s += 1 / d; }
        return s;
      };
    }
    return (q) => -Math.abs(Math.hypot(q.x, q.z) - 6.2) * 0.4;
  }
}
