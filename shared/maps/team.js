// Takım oyunları: 0. takım (turuncu) -z ucunda, 1. takım (mavi) +z ucunda başlar.
import { arena } from './survival.js';

export const TEAMS = [
  { name: 'Turuncu', mark: '▲', color: '#ff7a1a' },
  { name: 'Mavi', mark: '●', color: '#2f7dff' },
];
const floor = (w, z0, z1, mat) => ({ type: 'box', x: 0, y: -0.5, z: (z0 + z1) / 2, w, h: 1, d: z1 - z0, mat });
const box = (x, y, z, w, h, d, mat) => ({ type: 'box', x, y, z, w, h, d, mat });

export function devTop() {
  const F = { hw: 11, hl: 17, gw: 4.2, gh: 5 }, back = 3.4, els = [];
  els.push(floor(22, -F.hl, -6, 'teamA'), floor(22, -6, 6, 'floor'), floor(22, 6, F.hl, 'teamB'));
  for (const s of [-1, 1]) {
    const m = s < 0 ? 'teamA' : 'teamB', z = s * F.hl;
    els.push(box(s * (F.hw + 0.15), 1.9, 0, 0.3, 3.8, F.hl * 2 + 0.6, 'glass'));
    // Kale: direkler, üst çubuk ve arkasındaki cep
    const side = F.hw - F.gw;
    for (const x of [-1, 1]) {
      els.push(box(x * (F.gw + side / 2), 1.9, z + s * 0.15, side, 3.8, 0.3, 'glass'));
      els.push(box(x * (F.gw + 0.25), F.gh / 2, z + s * 0.2, 0.5, F.gh, 0.5, m));
      els.push(box(x * (F.gw + 0.15), 1.9, z + s * (back / 2 + 0.3), 0.3, 3.8, back, 'glass'));
    }
    els.push(box(0, F.gh + 0.25, z + s * 0.2, F.gw * 2 + 1, 0.5, 0.5, m));
    els.push(box(0, -0.5, z + s * (back / 2), F.gw * 2, 1, back, m), box(0, 1.9, z + s * (back + 0.3), F.gw * 2 + 0.6, 3.8, 0.3, 'glass'));
  }
  return arena(els, {
    id: 'devtop', name: 'Dev Top', theme: 'day', kind: 'team', level: 1, team: 'ball', respawn: true, field: F, goal: 'Topu rakip kaleye it, dalarak sert vur',
    spawn: { x: 9, z: 8, dz: 2.6 }, limitMs: 90000, camera: { dist: 12, pitch: 0.5 },
  });
}

/** Yuva: merkez ±z, yarı en ve yarı derinlik. */
const NEST = { z: 13, hx: 5, hz: 3 };
export function yumurtaKapmaca() {
  const els = [
    floor(22, -16, -10, 'teamA'), floor(22, -10, 10, 'floor'), floor(22, 10, 16, 'teamB'),
    { type: 'sweeper', x: 0, y: 0.75, z: -6.6, len: 4.4, rad: 0.28, speed: 1.05, phase: 0.4, wait: 3 }, box(0, 0.65, -6.6, 1, 1.3, 1, 'hub'),
    { type: 'sweeper', x: 0, y: 0.75, z: 6.6, len: 4.4, rad: 0.28, speed: 1.05, phase: 0.4 + Math.PI, wait: 3 }, box(0, 0.65, 6.6, 1, 1.3, 1, 'hub'),
  ];
  for (const x of [-8, 8]) els.push(box(x, 0.35, 0, 2.6, 0.7, 5, 'low'));
  // Yuvaların kenarlığı: önü açık, arkadan düşülmez
  for (const s of [-1, 1]) {
    const m = s < 0 ? 'teamA' : 'teamB';
    for (const x of [-1, 1]) els.push(box(x * (NEST.hx + 0.25), 0.2, s * NEST.z, 0.5, 0.8, NEST.hz * 2, m));
    els.push(box(0, 0.4, s * 16.2, 22, 1.8, 0.4, m));
  }
  return arena(els, {
    id: 'yumurta', name: 'Yumurta Kapmaca', theme: 'dusk', kind: 'team', level: 2, team: 'egg', respawn: true, nest: NEST, goal: 'Yumurtayı tut, yuvana taşı, rakibinkini çal',
    spawn: { x: 9, z: 9.2, dz: 1.2 }, limitMs: 90000, camera: { dist: 11, pitch: 0.55 },
  });
}

export function takimKuyrugu() {
  const els = [
    floor(20, -14, -5, 'teamA'), floor(20, -5, 5, 'floor'), floor(20, 5, 14, 'teamB'),
    { type: 'sweeper', x: 0, y: 0.75, z: 0, len: 4.6, rad: 0.28, speed: 1.1, phase: 0.4, wait: 3 }, box(0, 1, 0, 1.1, 2, 1.1, 'hub'),
    { type: 'mover', x: 0, y: 0.35, z: 0, w: 2.2, h: 0.7, d: 3, axis: 'z', amp: 7, period: 8, phase: 0, mat: 'mover' },
  ];
  const last = els[els.length - 1];
  last.x = -7.4; els.push({ ...last, x: 7.4, phase: Math.PI });
  for (const s of [-1, 1]) for (const x of [-4.5, 4.5]) els.push(box(x, 0.35, s * 8.5, 3.4, 0.7, 2, 'low'));
  return arena(els, {
    id: 'takimkuyruk', name: 'Takım Kuyruğu', theme: 'night', kind: 'team', level: 1, team: 'tail', tails: true, respawn: true, goal: 'Rakip takımın kuyruklarını kap, sizinkileri koru',
    spawn: { x: 8, z: 7.2, dz: 2.6 }, limitMs: 60000, camera: { dist: 11, pitch: 0.55 },
  });
}

/** Bastığın kare takımının rengine döner. Kareler sunucuda tutulur (server/teams.js). */
export function boyaSavasi() {
  const P = { nx: 12, nz: 16, size: 1.7, skip: [] }, W = P.nx * P.size, L = P.nz * P.size, els = [floor(W, -L / 2, L / 2, 'floor')];
  // Engeller kareleri tam örter; altları boyanmaz ve sayılmaz
  const block = (i, k, n, m, h, mat) => {
    for (let c = i; c < i + n; c++) for (let r = k; r < k + m; r++) P.skip.push(r * P.nx + c);
    els.push(box((i + n / 2 - P.nx / 2) * P.size, h / 2, (k + m / 2 - P.nz / 2) * P.size, n * P.size, h, m * P.size, mat));
  };
  block(5, 7, 2, 2, 1.2, 'low');
  for (const [i, k] of [[2, 4], [8, 4], [2, 11], [8, 11]]) block(i, k, 2, 1, 0.8, 'low');
  for (const s of [-1, 1]) els.push({ type: 'sweeper', x: s * 6, y: 0.75, z: 0, len: 2.6, rad: 0.26, speed: s * 1.2, phase: 0.5, wait: 4 }, box(s * 6, 0.65, 0, 0.8, 1.3, 0.8, 'hub'));
  return arena(els, {
    id: 'boya', name: 'Boya Savaşı', theme: 'day', kind: 'team', level: 1, team: 'paint', respawn: true, paint: P, goal: 'Koştuğun yeri boya, dalarak geniş boya',
    spawn: { x: 8, z: 10, dz: 1.8 }, limitMs: 60000, camera: { dist: 12, pitch: 0.62 },
  });
}
