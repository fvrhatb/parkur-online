// Lobi alanı: oda dolarken oynanan küçük bahçe. Şovda, oylamada ve panel listesinde çıkmaz; kazanılacak bir şey yoktur.
import { arena } from './survival.js';

const F = { hw: 8, hl: 12, gw: 3, gh: 4 }, W = 24, POCKET = 3;
const box = (x, y, z, w, h, d, mat, extra = {}) => ({ type: 'box', x, y, z, w, h, d, mat, ...extra });
/** Üst yüzü `top` olan, yerden yükselen basamak. */
const step = (x, top, z, w, d, mat) => box(x, top / 2, z, w, top, d, mat);
const pad = (x, z, vy, size = 3) => ({ type: 'pad', x, y: 0.1, z, w: size, h: 0.3, d: size, vy, vz: 0, mat: 'pad' });

export function lobiAlani() {
  const els = [box(0, -0.5, -8, 16, 1, 8, 'teamA'), box(0, -0.5, 0, 16, 1, 8, 'floor'), box(0, -0.5, 8, 16, 1, 8, 'teamB')];
  for (const s of [-1, 1]) {
    // Yan bahçelerin zemini ve dış camı
    els.push(box(s * (F.hw + W) / 2, -0.5, 0, W - F.hw, 1, F.hl * 2, 'start'), box(s * (W + 0.15), 1.9, 0, 0.3, 3.8, F.hl * 2 + 0.6, 'glass'));
    els.push(box(s * (F.hw + W) / 2, 1.9, F.hl + 0.15, W - F.hw, 3.8, 0.3, 'glass'), box(s * (F.hw + W) / 2, 1.9, -F.hl - 0.15, W - F.hw, 3.8, 0.3, 'glass'));
    // Sahanın kenarı: iki geçit bırakan alçak çit
    for (const [z, d] of [[-9, 6], [0, 6], [9, 6]]) els.push(box(s * (F.hw + 0.15), 0.6, z, 0.3, 1.2, d, 'glass'));
    // Kale
    const z = s * F.hl, side = F.hw - F.gw, m = s < 0 ? 'teamA' : 'teamB';
    for (const x of [-1, 1]) els.push(box(x * (F.gw + side / 2), 1.9, z + s * 0.15, side, 3.8, 0.3, 'glass'), box(x * (F.gw + 0.13), F.gh / 2, z + s * 0.2, 0.26, F.gh, 0.26, m), box(x * (F.gw + 0.15), 1.9, z + s * (POCKET / 2 + 0.3), 0.3, 3.8, POCKET, 'glass'));
    els.push(box(0, F.gh + 0.13, z + s * 0.2, F.gw * 2 + 0.52, 0.26, 0.26, m), box(0, -0.5, z + s * (POCKET / 2), F.gw * 2, 1, POCKET, m), box(0, 1.9, z + s * (POCKET + 0.3), F.gw * 2 + 0.6, 3.8, 0.3, 'glass'));
  }
  // Doğu bahçesi: basamaklarla ya da trambolinle çıkılan kule, tepeden aşağı kaydırak
  els.push(step(11.5, 1.4, 7.5, 3, 3, 'floor'), step(14.8, 2.8, 9.6, 3, 3, 'checkpoint'), step(18.4, 4.2, 9.6, 3, 3, 'floor'), step(21.6, 5.6, 7, 3, 3, 'checkpoint'), step(20.4, 7, 2, 5, 5, 'finish'));
  const len = 9.4, rise = 6.7, a = Math.atan2(rise, len), z0 = -9.9;
  els.push(box(20.4, 0.3 + rise / 2 - 0.5 * Math.cos(a), z0 + len / 2 + 0.5 * Math.sin(a), 4, 1, len / Math.cos(a), 'tilt', { rx: -a, slide: 15 }));
  els.push(pad(16, 3.5, 21), pad(12, -3, 17), pad(12, -8.5, 17), pad(16, -6, 14));
  // Batı bahçesi: dönen çubuk, dönen tabla ve üstünden atlanan basamaklar
  els.push({ type: 'sweeper', x: -16, y: 0.75, z: -5, len: 5, rad: 0.28, speed: 1.1, phase: 0 }, box(-16, 0.65, -5, 1, 1.3, 1, 'hub'));
  els.push({ type: 'disc', x: -16, y: 0.3, z: 6, r: 3.4, h: 1, speed: 1.1, phase: 0, mat: 'disc' }, step(-21.5, 1.3, 8.5, 3, 3, 'floor'), step(-21.5, 2.6, 4.5, 3, 3, 'checkpoint'), pad(-21.5, 0.5, 14));
  return arena(els, { id: 'lobi', name: 'Lobi alanı', theme: 'day', kind: 'lobi', yard: true, respawn: true, field: F, goal: 'Oda dolana kadar serbestsin', camera: { dist: 7.8, pitch: 0.4 }, maxY: 32 });
}
