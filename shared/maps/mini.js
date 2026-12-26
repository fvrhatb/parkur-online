// Mini oyun gecesinin alanları.
import { hash } from '../obstacles.js';
import { arena } from './survival.js';
import { room } from './hide.js';
import { GAMES, NIGHT } from '../party.js';

const box = (x, z, w, d, h, mat, y = 0) => ({ type: 'box', x, y: y + h / 2, z, w, h, d, mat });
const meta = (id, o) => { const g = GAMES.find((x) => x.id === id); return { id: 'mini-' + id, mini: id, name: g.name, goal: g.rule, kind: 'mini', extra8: true, respawn: true, limitMs: g.s * 1000, camera: { dist: 11, pitch: 0.55 }, spawn: { r: 5 }, ...o }; };
const both = (f) => [-1, 1].flatMap(f);
/** Kapalı düz alan. */
const pen = (id, hx, hz, floor, wall, inner, o) => room(hx, hz, floor, wall, 1.4, inner, meta(id, o));

export const sandalye = () => pen('sandalye', 11, 11, ['start', 'floor'], 'block', [], { theme: 'dusk' });
export const renk = () => pen('renk', 11, 11, ['floor', 'floor'], 'frame', [], { theme: 'night', spawn: { r: 2.9, flat: true } });
export const bombaPasi = () => pen('bombapasi', 11, 11, ['start', 'start'], 'block', both((s) => [box(s * 5, 5, 3, 1, 1.5, 'low'), box(s * 5, -5, 1, 3, 1.5, 'low')]), { theme: 'day', spawn: { r: 3.4, flat: true } });
export const isik = () => pen('isik', 6, NIGHT.TRACK + 3, ['floor', 'start'], 'frame', both((s) => [box(s * 3.4, -6, 2.2, 1, 0.9, 'low'), box(s * 1.2, 4, 2.2, 1, 0.9, 'low'), box(s * 4, 12, 1.6, 1, 1.3, 'low')]), { theme: 'day', spawn: { r: 3, line: 9, z: -NIGHT.TRACK } });
export const balon = () => pen('balon', 12, 12, ['start', 'floor'], 'block', [...both((s) => [box(s * 6, 5, 4, 4, 1.2, 'mover'), box(s * 6, -5, 4, 4, 1.2, 'tilt')]), box(0, 0, 3.4, 3.4, 1.6, 'checkpoint')], { theme: 'day', spawn: { r: 3.3, flat: true } });
export const spot = () => pen('spot', 11, 11, ['floor', 'floor'], 'frame', [], { theme: 'night', spawn: { r: 6 } });
export const zaman = () => pen('zaman', 8, 8, ['start', 'start'], 'block', [], { theme: 'space', spawn: { r: 4.5 } });
/** Dıştan içe düşen buz kareleri. */
export function buz(seed) {
  const N = 9, w = 2.1, els = [], mid = (N - 1) / 2;
  for (let i = 0; i < N * N; i++) {
    const c = (i % N) - mid, r = Math.floor(i / N) - mid, ring = Math.max(Math.abs(c), Math.abs(r));
    els.push({ type: 'tile', x: c * w, y: -0.4, z: r * w, w: w - 0.04, h: 0.8, d: w - 0.04, mat: 'ice', grip: 0.22, ...(ring > 0 && { dropAt: 5 + (mid - ring) * 8.5 + hash(seed, i) * 6 }) });
  }
  return arena(els, meta('buz', { theme: 'dusk', respawn: false, tiles: true, spawn: { r: 6 } }));
}
