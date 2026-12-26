import { Builder } from './builder.js';
import { arena } from './survival.js';
import { hash } from '../obstacles.js';

export const HEX = 1.3;   // altıgenin merkezden köşeye uzunluğu

export function sonPetek() {
  const els = [], rings = 4, gap = 5.5, dx = Math.sqrt(3) * (HEX + 0.04), dz = 1.5 * (HEX + 0.04);
  for (let layer = 0; layer < 3; layer++) for (let r = -rings; r <= rings; r++) {
    for (let q = Math.max(-rings, -r - rings); q <= Math.min(rings, -r + rings); q++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
      // Uzayan finalde katlar üstten başlayarak, dıştan içe düşer
      const dropAt = 62 + layer * 17 + (rings - ring) * 3 + ((q * 5 + r * 3 + 40) % 4) * 0.35;
      els.push({ type: 'tile', x: dx * (q + r / 2), y: -0.25 - layer * gap, z: dz * r, r: HEX, h: 0.5, layer, mat: 'hex', step: true, dropAt });
    }
  }
  return arena(els, {
    id: 'petek', name: 'Son Petek', theme: 'dusk', kind: 'final', goal: 'Bastığın petek kaybolur, son kalan kazanır', tiles: true, breaks: true,
    spawn: { r: 6.5 }, killY: -26, outY: -14, limitMs: 118000, camera: { dist: 10, pitch: 0.6 },
  });
}

export function zirveKosusu(seed) {
  const b = new Builder(seed).start();
  const slope = (len, w, rise, count, o) => {
    const z = b.z, y = b.y;
    b.floor(3, w).ramp(len, w, rise).floor(6, w);
    b.balls([[b.z - 0.5, b.y], [z + 3 + len, b.y], [z + 3, y], [z + 2, y]], count, { lanes: [-5.5, -2.8, 0, 2.8, 5.5], ...o });
  };
  slope(28, 15, 8, 4, { speed: 8, period: 6.4 });
  b.floor(12, 16).slabRow(6, 4, 4, { period: 3.2, open: 1.7 });
  b.checkpoint(6, 14);
  slope(26, 14, 8, 4, { speed: 9, period: 5.4, lanes: [-5, -2.5, 0, 2.5, 5] });
  b.gap(1.4).disc(6, 1.1).sweeper(6, 5.4, -1.2).gap(1.4);
  b.checkpoint(6, 14);
  b.floor(12, 10).pendulum(8, { period: 2.8 }).pendulum(3, { period: 2.8, phase: 1.5 });
  slope(30, 13, 11, 5, { speed: 10, period: 5, lanes: [-4.8, -2.4, 0, 2.4, 4.8] });
  b.finish();
  return b.build({ id: 'zirve', name: 'Zirve Koşusu', theme: 'dusk', kind: 'final', goal: 'Taca ilk dokunan kazanır', climb: true, crown: { y: b.y + 1.4, z: b.finishZ } });
}

/** Ortada inip kalkan tacı ilk tutan kazanır; basamaklar dıştan içe düşer. */
export function ucanTac(seed = 0) {
  const els = [], ring = (n, R, r, y, from, span, turn = 0) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + turn) / n) * 2 * Math.PI;
      els.push({ type: 'tile', x: Math.sin(a) * R, y: y(i) - 0.25, z: Math.cos(a) * R, r, h: 0.5, layer: els.length % 3, mat: 'hex', dropAt: from + hash(seed, n, i) * span });
    }
  };
  ring(20, 14, 2.15, () => 0, 24, 20);
  ring(10, 9.2, 1.75, (i) => 0.3 + (i % 2) * 0.5, 48, 16, 0.5);
  ring(6, 5.5, 1.4, (i) => 0.8 + (i % 2) * 0.4, 70, 14);
  els.push(
    { type: 'disc', x: 0, y: 0.7, z: 0, r: 3.3, h: 1, speed: 0.35, phase: 0, mat: 'disc' },
    { type: 'box', x: 0, y: 1.6, z: 0, w: 0.9, h: 0.8, d: 0.9, mat: 'hub' },
    { type: 'sweeper', x: 0, y: 1.8, z: 0, len: 6, rad: 0.24, speed: -0.9, phase: 1, wait: 6, accel: -0.012, until: 70 },
  );
  return arena(els, {
    id: 'ucantac', name: 'Uçan Taç', theme: 'night', kind: 'final', goal: 'Taç alçalınca zıpla ve havada tut', spawn: { r: 14, flat: true },
    flying: { first: 6.9, step: 0.75, low: 4.3, high: 9, ground: 3, wait: 12, period: 9, landAt: 90 }, limitMs: 115000, camera: { dist: 11, pitch: 0.42 },
  });
}

/** Lav yükselir, yeni basamaklar sırayla belirir; son kalan kazanır. */
export function yukselenLav(seed = 0) {
  const step = 1.45, beat = 6.4, N = [11, 8, 9, 7, 8, 6, 7, 5, 5, 3, 1], R = [8, 5.8, 7.6, 5.4, 6.8, 4.8, 6, 4, 4.8, 3.1, 0];
  const els = [{ type: 'disc', x: 0, y: -0.5, z: 0, r: 10.5, h: 1, speed: 0, phase: 0, mat: 'disc' }];
  N.forEach((n, i) => {
    const k = i + 1, turn = hash(seed, k) * 2 * Math.PI, r = n === 1 ? 2.1 : k < 7 ? 1.5 : 1.4;
    for (let j = 0; j < n; j++) {
      const a = turn + (j / n) * 2 * Math.PI;
      els.push({ type: 'tile', x: Math.sin(a) * R[i], y: k * step - 0.25, z: Math.cos(a) * R[i], r, h: 0.5, layer: i % 3, mat: 'hex', step: k, showAt: 2.5 + i * beat + hash(seed, k, j) * 1.4 });
    }
  });
  const top = 8 * step;
  els.push({ type: 'box', x: 0, y: top / 2, z: 0, w: 0.9, h: top, d: 0.9, mat: 'hub' });
  for (const [k, speed] of [[2, 0.8], [5, -0.95], [8, 1.1]]) els.push({ type: 'sweeper', x: 0, y: k * step + 0.75, z: 0, len: R[k - 1] + 1.6, rad: 0.24, speed, phase: k, wait: 2.5 + (k - 1) * beat + 3 });
  return arena(els, {
    id: 'lav', name: 'Yükselen Lav', theme: 'volcano', kind: 'final', goal: 'Lav yükseliyor, yukarı kaç; son kalan kazanır', steps: true, lava: true,
    slime: { from: -2, speed: step / beat, delay: 3, max: N.length * step + 4 }, outY: -5, maxY: 40, spawn: { r: 8 }, limitMs: 100000, camera: { dist: 11, pitch: 0.5 },
  });
}

/** Taç kimdeyse süresi işler; toplamı `keep` saniyeye ilk ulaşan kazanır. Düşenin tacı ortaya döner. */
export function taciKoru() {
  const box = (x, y, z, w, h, d, mat = 'floor') => ({ type: 'box', x, y, z, w, h, d, mat }), els = [];
  for (const s of [-1, 1]) els.push(box(0, -0.5, s * 10.25, 26, 1, 5.5), box(s * 10.25, -0.5, 0, 5.5, 1, 15));
  els.push(box(0, -0.5, 0, 8.8, 1, 8.8, 'checkpoint'), { type: 'disc', x: 0, y: 0.35, z: 0, r: 1.9, h: 0.7, speed: 0.5, phase: 0, mat: 'disc' });
  for (const s of [-1, 1]) {
    els.push(box(0, -0.5, s * 5.95, 3, 1, 3.1, 'mover'));
    els.push({ type: 'mover', x: s * 5.95, y: -0.4, z: 0, w: 2.6, h: 0.8, d: 2.6, axis: 'z', amp: 2.6, period: 6, phase: s, mat: 'mover' });
    els.push({ type: 'sweeper', x: s * 10.25, y: 0.75, z: 0, len: 2.7, rad: 0.26, speed: s * 1.3, phase: 0.6, wait: 4 }, box(s * 10.25, 0.65, 0, 0.8, 1.3, 0.8, 'hub'));
    for (const q of [-1, 1]) els.push(box(s * 11.4, 0.6, q * 11.4, 3.2, 1.2, 3.2, 'low'));
  }
  return arena(els, {
    id: 'tacikoru', name: 'Tacı Koru', theme: 'space', kind: 'final', goal: 'Tacı kap ve kaç; 25 saniye taşıyan kazanır', tails: true, keep: 25, crownAt: { x: 0, y: 0.7, z: 0 },
    respawn: true, spawn: { r: 11.4, flat: true }, limitMs: 110000, camera: { dist: 11, pitch: 0.55 },
  });
}

/** Yer çekimi bölgeleriyle tırmanış: mavide uzun uçulur, kırmızıda zıplanmaz. */
export function yildizKulesi(seed) {
  const b = new Builder(seed).start(), LOW = 10, HIGH = 46;
  // Hafif bölge kenardan 4 m önce başlar ki atlayış baştan uzun olsun
  const zone = (g, fn) => { const z = b.z - (g === LOW ? 4 : 0), y = b.y; fn(); const top = b.y, len = b.z - z; b.y = y; b.grav(len, len, g, { top: top - y + 12 }); b.y = top; };
  b.floor(4, 12);
  zone(LOW, () => { for (let i = 0; i < 4; i++) { b.gap(6).up(2.4); b.box(i % 2 ? 1.3 : -1.3, b.y, b.z, 7, 7.5, 1, { mat: 'block' }); b.z += 7; } b.gap(4); });
  b.checkpoint(6, 13);
  zone(HIGH, () => { b.floor(22, 9).pendulum(17, { period: 3 }).pendulum(10, { period: 3, phase: 1.5 }).bumper(4, -2).bumper(4, 2); b.gap(0.8).floor(4, 8).ramp(14, 8, 6).floor(3, 9); });
  b.checkpoint(6, 13);
  zone(LOW, () => { b.gap(6).up(2.4).disc(4.5, 0.9).gap(6).up(2.8).mover(5, 6, 'x', 4, 5).gap(6).up(2.8).disc(4.5, -1.1).sweeper(4.5, 4, 1.4).gap(4); });
  b.checkpoint(6, 13);
  zone(HIGH, () => { b.floor(15, 12).slabRow(11, 3, 4, { period: 3.2, open: 1.8 }).slabRow(3, 3, 4, { period: 3, open: 1.6, phase: 1.1 }); });
  b.floor(5, 12);
  zone(LOW, () => { for (let i = 0; i < 4; i++) b.gap(6.6).up(3).mover(6.6, 7, i % 2 ? 'x' : 'y', i % 2 ? 2.6 : 0.6, 5, i); b.gap(4).up(1.2); });
  b.finish();
  return b.build({ id: 'yildiz', name: 'Yıldız Kulesi', theme: 'space', kind: 'final', goal: 'Mavi alanda uç, kırmızıda koş; tacı ilk alan kazanır', climb: true, crown: { y: b.y + 1.4, z: b.finishZ } });
}
