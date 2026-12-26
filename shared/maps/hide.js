// Saklambaç haritaları: düşme olmayan, dört yanı kapalı alanlar. Eşyaları sunucu dağıtır (shared/hide.js, layProps).
import { arena } from './survival.js';

const box = (x, z, w, d, h, mat, y = 0) => ({ type: 'box', x, y: y + h / 2, z, w, h, d, mat });
/** Zemin, duvarlar ve üstlerindeki görünmez engel. */
export function room(hx, hz, floor, wall, wallH, inner, meta) {
  const els = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) els.push(box((x * hx) / 2, (z * hz) / 2, hx, hz, 1, x * z > 0 ? floor[0] : floor[1], -1));
  for (const s of [-1, 1]) {
    els.push(box(s * (hx + 0.5), 0, 1, hz * 2 + 2, wallH, wall), box(0, s * (hz + 0.5), hx * 2, 1, wallH, wall));
    els.push(box(s * (hx + 0.5), 0, 0.3, hz * 2 + 2, 9 - wallH, 'glass', wallH), box(0, s * (hz + 0.5), hx * 2, 0.3, 9 - wallH, 'glass', wallH));
  }
  return arena([...els, ...inner], { kind: 'hide', respawn: true, half: { x: hx, z: hz }, spawn: { r: 3 }, level: 1, goal: 'Eşya ol, saklan, yakalanma', camera: { dist: 7, pitch: 0.42 }, limitMs: 120000, ...meta });
}
const both = (f) => [-1, 1].flatMap((s) => f(s));

export function satoBahcesi() {
  const inner = [
    // Köşe kuleleri ve aralarındaki çitler
    ...both((s) => both((t) => [box(s * 17.5, t * 14.5, 5, 5, 5, 'frame'), box(s * 9, t * 11.5, 7, 1.2, 1.9, 'block'), box(s * 13.2, t * 6, 1.2, 6, 1.9, 'block'), box(s * 5.5, t * 7, 1.2, 3.6, 1.9, 'block')])),
    // Yan teraslar
    ...both((s) => [box(s * 17.6, 0, 4, 6, 1.2, 'floor')]), box(0, 14.4, 6, 3, 1.2, 'floor'), box(0, -14.4, 6, 3, 1.2, 'floor'),
  ];
  return room(20, 17, ['start', 'start'], 'frame', 3, inner, { id: 'satobahce', name: 'Şato Bahçesi', theme: 'day', kinds: ['saksi', 'cali', 'varil', 'sandik', 'tabela', 'lamba', 'top'], props: 58 });
}

export function oyuncakOdasi() {
  const inner = [
    // Dev bloklar
    box(-13, -10, 4, 4, 2.6, 'teamA'), box(-9.4, -11, 3, 3, 1.3, 'mover'), box(12, -10.5, 7, 2, 2, 'checkpoint'), box(15.4, -6.6, 2, 5.4, 2, 'tilt'),
    box(-14.5, 3, 2, 8, 2, 'mover'), box(-10.5, 9.5, 6, 2, 2, 'checkpoint'), box(9, 4.5, 3, 3, 1.3, 'teamB'), box(13.5, 8.5, 4, 4, 2.6, 'tilt'), box(8.6, 11.5, 3, 3, 1.3, 'teamA'),
    // Kitap rafı ve masa ayakları
    box(0, 13.2, 8, 1.4, 3, 'frame'), ...both((s) => [box(s * 3.4, -9.4, 0.9, 0.9, 3.2, 'frame'), box(s * 3.4, -13.2, 0.9, 0.9, 3.2, 'frame')]), box(0, -11.3, 8.4, 5.4, 0.5, 'tilt', 3.2),
  ];
  return room(18, 15, ['floor', 'floor'], 'block', 3.4, inner, { id: 'oyuncak', name: 'Oyuncak Odası', theme: 'dusk', kinds: ['top', 'kutu', 'koni', 'tabure', 'lamba', 'sandik', 'saksi'], props: 54 });
}

export function limanDeposu() {
  const inner = [
    // Konteyner sıraları
    ...both((s) => [box(s * 9, -9.5, 3, 8, 3, s < 0 ? 'teamA' : 'teamB'), box(s * 9, 9.5, 3, 8, 3, s < 0 ? 'mover' : 'tilt'), box(s * 16, -11, 3, 6, 3, 'block'), box(s * 16, 11, 3, 6, 3, 'checkpoint')]),
    ...both((s) => [box(s * 12.5, 0, 6, 3, 1.3, 'checkpoint'), box(0, s * 10.5, 6, 2.4, 1.3, 'frame'), box(0, s * 14.4, 2.4, 3, 3, 'block')]),
  ];
  return room(20, 16, ['floor', 'floor'], 'frame', 3.6, inner, { id: 'liman', name: 'Liman Deposu', theme: 'night', kinds: ['kutu', 'varil', 'koni', 'sandik', 'tabela', 'lamba', 'top'], props: 58 });
}
