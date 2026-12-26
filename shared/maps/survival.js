// Hayatta kalma arenaları: merkez (0, 0, 0), zemin yüzeyi y = 0.
import { hash } from '../obstacles.js';

/** Arenaların ortak alanları. */
export function arena(els, meta) {
  els.forEach((el, i) => { el.i = i; });
  return {
    arena: true, checkpoints: [], doors: [], gateZ: Infinity, finishZ: Infinity, endZ: 20,
    killY: -14, outY: -5, maxY: 20, camera: { dist: 10.5, pitch: 0.55 }, limitMs: 70000, ...meta, els,
  };
}

export function cubukArenasi() {
  const y = 0.75, high = 2.4;
  const els = [
    { type: 'disc', x: 0, y: -0.5, z: 0, r: 9, h: 1, speed: 0, phase: 0, mat: 'disc' },
    { type: 'sweeper', x: 0, y, z: 0, len: 9.2, rad: 0.28, speed: 0.95, accel: 0.03, until: 75, wait: 2, phase: 0.16 },
    { type: 'sweeper', x: 0, y: high, z: 0, len: 5, rad: 0.28, speed: -0.7, accel: -0.012, until: 75, wait: 2, phase: 1.7 },
    { type: 'box', x: 0, y: 1.6, z: 0, w: 1.3, h: 3.2, d: 1.3, mat: 'hub' },
  ];
  return arena(els, { id: 'cubuk', name: 'Çubuk Arenası', theme: 'dusk', kind: 'survival', level: 1, goal: 'Alt çubuğun üstünden zıpla, düşme', spawn: { r: 6 } });
}

export function duvarAkini(seed = 0) {
  const W = 15, cell = 3, els = [{ type: 'box', x: 0, y: -0.5, z: 0, w: W, h: 1, d: 13, mat: 'floor' }];
  const waves = [];
  let t = 4;
  for (let k = 0; t < 76; k++) {
    const v = Math.min(9, 5 + k * 0.28), p = Math.floor(hash(seed, k) * 5), row = [];
    // 0: yer yok, 1: üstünden atlanır, 3: geçilmez
    const kind = k < 2 ? 0 : Math.floor(hash(seed, k, 7) * 4);
    for (let c = 0; c < 5; c++) {
      let h = 3;
      if (kind === 0) h = c === p || (k < 8 && c === (p + 1) % 5) ? 0 : 3;
      else if (kind === 1) h = 1;
      else if (kind === 2) h = c === p ? 0 : c === (p + 2) % 5 ? 1 : 3;
      else h = c === p || c === (p + 3) % 5 ? 1 : 3;
      row.push(h);
      if (h) els.push({ type: 'wall', x: (c - 2) * cell, y: h / 2, z: 34, w: cell, h, d: 0.8, v, t0: t, zEnd: -11, mat: h > 1 ? 'wall' : 'low' });
    }
    waves.push({ t0: t, v, row });
    t += Math.max(2.5, 5 - k * 0.17);
  }
  return arena(els, { id: 'duvar', name: 'Duvar Akını', theme: 'night', kind: 'survival', level: 2, goal: 'Boşluktan geç ya da üstünden atla', waves, spawn: { r: 4.5 } });
}

export const FRUITS = ['Çilek', 'Muz', 'Karpuz', 'Portakal', 'Üzüm', 'Elma'];

export function meyveEslestirme(seed = 0) {
  const N = 4, size = 4.1, calls = [];
  let t = 2;
  for (let k = 0; k < 9; k++) {
    const show = t, call = show + (k < 3 ? 3 : 4), drop = call + Math.max(2.5, 4 - k * 0.2), back = drop + 2;
    const kinds = Math.min(6, 3 + Math.floor(k / 2)), target = Math.floor(hash(seed, k, 99) * kinds);
    const right = Math.max(2, 5 - Math.floor(k / 2));
    // Doğru kareler karıştırılmış sıradan seçilir; diğerleri başka meyve olur
    const order = [...Array(N * N).keys()].sort((a, b) => hash(seed, k, a) - hash(seed, k, b));
    const syms = Array(N * N);
    order.forEach((cell, i) => { syms[cell] = i < right ? target : (target + 1 + Math.floor(hash(seed, k, 200 + cell) * (kinds - 1))) % kinds; });
    calls.push({ show, call, drop, back, target, syms, hide: k >= 3 });
    t = back + 0.6;
  }
  const els = [];
  for (let i = 0; i < N * N; i++) {
    els.push({
      type: 'tile', x: ((i % N) - (N - 1) / 2) * size, y: -0.4, z: (Math.floor(i / N) - (N - 1) / 2) * size, w: size - 0.06, h: 0.8, d: size - 0.06, mat: 'fruitTile',
      calls: calls.map((c) => ({ drop: c.drop, back: c.back, ok: c.syms[i] === c.target })),
    });
  }
  return arena(els, { id: 'esles', name: 'Meyve Eşleştirme', theme: 'day', kind: 'survival', level: 2, goal: 'Söylenen meyvenin karesine koş', calls, tiles: true, spawn: { r: 6 }, limitMs: Math.round(t * 1000), camera: { dist: 11, pitch: 0.75 } });
}

/** Kuyruğu olan geçer: `tails` haritasında düşen elenmez, geri doğar. */
export function kuyrukKapmaca() {
  const els = [
    { type: 'disc', x: 0, y: -0.5, z: 0, r: 12, h: 1, speed: 0, phase: 0, mat: 'disc' },
    { type: 'sweeper', x: 0, y: 0.75, z: 0, len: 4.2, rad: 0.28, speed: 1.15, phase: 0.4, wait: 3 },
    { type: 'box', x: 0, y: 1, z: 0, w: 1.1, h: 2, d: 1.1, mat: 'hub' },
  ];
  const H = 1.3, L = 3.6, a = Math.atan2(H, L);
  for (const x of [-7, 7]) {
    els.push({ type: 'box', x, y: H / 2, z: 0, w: 3.6, h: H, d: 4.4, mat: 'low' });
    for (const s of [-1, 1]) els.push({
      type: 'box', x, y: H / 2 - 0.25 * Math.cos(a), z: s * (2.2 + L / 2 - 0.25 * Math.sin(a)), w: 3.6, h: 0.5, d: L / Math.cos(a) + 0.1, rx: s * a, mat: 'floor',
    });
  }
  for (const z of [-8, 8]) els.push({ type: 'mover', x: 0, y: 0.4, z, w: 3, h: 0.8, d: 1.6, axis: 'x', amp: 3, period: 5, phase: z > 0 ? 0 : Math.PI, mat: 'mover' });
  return arena(els, { id: 'kuyruk', name: 'Kuyruk Kapmaca', theme: 'day', kind: 'survival', level: 1, tails: true, respawn: true, goal: 'Kuyruğu tutarak kap, süre bitince sende olsun', spawn: { r: 10.8 }, limitMs: 60000 });
}

/** Meteorun yeri önce gölgeyle görünür; düştüğü kareler kopar. Kareler merkezden uzak olandan başlar. */
export function meteorYagmuru(seed = 0) {
  const N = 8, size = 2.4, els = [], meteors = [];
  for (let i = 0; i < N * N; i++) els.push({ type: 'tile', x: ((i % N) - (N - 1) / 2) * size, y: -0.4, z: (Math.floor(i / N) - (N - 1) / 2) * size, w: size - 0.05, h: 0.8, d: size - 0.05, mat: (i + Math.floor(i / N)) % 2 ? 'floor' : 'start' });
  const mid = (N - 1) / 2, order = els.map((_, i) => i).sort((a, b) => rank(b) - rank(a));
  function rank(i) { return Math.hypot((i % N) - mid, Math.floor(i / N) - mid) * 0.02 + hash(seed, i); }
  const hit = (t, i, big) => {
    const c = i % N, r = Math.floor(i / N), cells = big ? [i, c && i - 1, c < N - 1 && i + 1, r && i - N, r < N - 1 && i + N].filter((x) => x !== false && x !== 0) : [i];
    for (const k of cells) els[k].dropAt = Math.min(els[k].dropAt ?? Infinity, t + 0.12);
    meteors.push({ t, x: els[i].x, z: els[i].z, r: big ? 1.9 : 1.1 });
  };
  let t = 3.5;
  for (let k = 0; order.length; k++) {
    const i = order.shift();
    if (els[i].dropAt !== undefined) continue;
    hit(t, i, k > 2 && order.length > 10 && hash(seed, k, 5) < 0.4);
    t += Math.max(0.9, 1.7 - k * 0.022) * (0.75 + hash(seed, k, 9) * 0.5);
  }
  return arena(els, {
    id: 'meteor', name: 'Meteor Yağmuru', theme: 'dusk', kind: 'survival', level: 1, goal: 'Gölgeden kaç, zemin parçalanıyor', tiles: true, meteors, spawn: { r: 6.4 }, limitMs: 70000, camera: { dist: 11, pitch: 0.62 },
  });
}

/** Şeritler arkadaki kenara iter; hızları yer değiştirir ve artar. Rampadan toplar iner. */
export function kacisBandi(seed = 0) {
  const lanes = 4, w = 3.8, L = 16, els = [], beat = 7, V = [2.4, 4, 4.8, 6];
  for (let c = 0; c < lanes; c++) {
    const plan = [];
    for (let k = 0; k < 12; k++) {
      const order = V.map((_, i) => i).sort((a, b) => hash(seed, k, a) - hash(seed, k, b));
      plan.push({ t: k ? 2 + k * beat : 1.5, v: -V[order[c]] * (0.75 + k * 0.17), kind: order[c] });
    }
    els.push({ type: 'box', x: (c - (lanes - 1) / 2) * w, y: -0.5, z: 0, w: w - 0.04, h: 1, d: L, mat: 'belt', belt: { plan } });
  }
  const W = lanes * w, rise = 4.6, run = 8, a = Math.atan2(rise, run), z0 = L / 2;
  els.push({ type: 'box', x: 0, y: rise / 2 - 0.5 * Math.cos(a), z: z0 + run / 2 + 0.5 * Math.sin(a), w: W, h: 1, d: run / Math.cos(a), rx: -a, slide: 16, mat: 'tilt' });
  for (const s of [-1, 1]) els.push({ type: 'box', x: s * (W / 2 + 0.15), y: 1.5, z: 0.5 * run + 1, w: 0.3, h: 3, d: L + run - 2, mat: 'glass' });
  const pts = [[z0 + run, rise], [z0, 0], [-z0, 0], [-z0 - 8, -9]];
  let len = 0;
  const path = pts.map(([z, y], i) => { if (i) len += Math.hypot(z - pts[i - 1][0], y - pts[i - 1][1]); return { z, y, s: len }; });
  [3.5, 9, 18, 28, 38, 48, 58].forEach((from, i) => els.push({
    type: 'ball', x: 0, y: rise, z: pts[0][0], rad: 0.85, speed: 7.5 + i * 0.7, period: 5, phase: (i * 0.37) % 1, from, lanes: [-1.5, -0.5, 0.5, 1.5].map((x) => x * w), path, total: len, hop: i % 3 === 2 ? 1.6 : 0, hopLen: 5, seed, mat: 'ball',
  }));
  return arena(els, { id: 'bant', name: 'Kaçış Bandı', theme: 'night', kind: 'survival', level: 2, goal: 'Bant kenara itiyor; yavaş şeridi bul, toplardan kaç', spawn: { r: 5.4 }, belts: { w, lanes, L }, limitMs: 70000, camera: { dist: 10.5, pitch: 0.5 } });
}

/** Yan yana dev variller ters yönlere döner ve hızlanır; üstlerindeki tümsekler süpürür. */
export function donenVaril(seed = 0) {
  const R = 7, n = 6, len = 4.6, els = [];
  for (let k = 0; k < n; k++) {
    const dir = k % 2 ? -1 : 1, spin = { speed: dir * (0.2 + hash(seed, k) * 0.08), accel: dir * (0.0118 + hash(seed, k, 1) * 0.0022), until: 70, wait: 3, phase: 0 }, x = (k - (n - 1) / 2) * (len + 0.12);
    els.push({ type: 'drum', x, y: -R, z: 0, r: R, h: 2 * R, len, ...spin, mat: 'drum' });
    // Tümsekler başlangıçta tepede olmaz
    for (let i = 0; i < 3; i++) els.push({ type: 'knob', x: x + (hash(seed, k, 10 + i) - 0.5) * (len - 2.4), y: -R, z: 0, R: R - 0.15, rad: 0.85, ...spin, phase: ((i + 0.5) / 3) * 2 * Math.PI + (hash(seed, k, 20 + i) - 0.5) * 0.7, mat: 'knob' });
  }
  return arena(els, { id: 'varil', name: 'Dönen Varil', theme: 'space', kind: 'survival', level: 2, goal: 'Varile ters koş, tümseklerden atla', drums: true, spawn: { line: 24 }, outY: -6, killY: -16, limitMs: 75000, camera: { dist: 11, pitch: 0.5 } });
}

/** Bombayı taşıyan, süre bitince elenir; değdiğine geçer. at: patlama anları (sn). */
export function bombaKimde() {
  const S = 11, box = (x, y, z, w, h, d, mat = 'low') => ({ type: 'box', x, y, z, w, h, d, mat });
  const els = [box(0, -0.5, 0, 2 * S, 1, 2 * S, 'floor')];
  for (const s of [-1, 1]) els.push(box(s * (S + 0.15), 2, 0, 0.3, 4, 2 * S + 0.6, 'glass'), box(0, 2, s * (S + 0.15), 2 * S, 4, 0.3, 'glass'));
  for (const s of [-1, 1]) {
    els.push(box(s * 6, 0.65, s * -5.5, 4, 1.3, 3), box(s * 7.4, 0.65, s * 5, 2.4, 1.3, 4.4));
    els.push({ type: 'bumper', x: s * 3.6, y: 0.75, z: s * 3.6, r: 0.95, h: 1.5, power: 11, mat: 'bumper' });
    els.push({ type: 'bumper', x: s * 9.6, y: 0.75, z: s * -9.6, r: 0.95, h: 1.5, power: 11, mat: 'bumper' });
  }
  els.push({ type: 'sweeper', x: 0, y: 0.75, z: 0, len: 3.4, rad: 0.28, speed: 1.2, phase: 0.4, wait: 3 }, box(0, 1, 0, 1.1, 2, 1.1, 'hub'));
  return arena(els, { id: 'bomba', name: 'Bomba Kimde', theme: 'day', kind: 'survival', level: 1, goal: 'Bomba sendeyse birine değ, süre bitince patlar', bomb: { at: [15, 29, 42, 54, 65], wait: 2.6 }, respawn: true, spawn: { r: 8.6 }, limitMs: 68000 });
}
