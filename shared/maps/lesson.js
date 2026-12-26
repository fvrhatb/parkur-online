import { Builder } from './builder.js';

/**
 * Alıştırma parkuru. Şovda, oylamada ve panel listesinde çıkmaz.
 * lesson: ekrandaki adımlar; z'ye gelince sıradaki adıma geçilir. dummy: çalışma botunun yeri.
 */
export function alistirma() {
  const b = new Builder(0), steps = [], step = (id) => steps.push({ id, z: b.z });
  const glass = { mat: 'glass' };
  b.box(0, 0, -10, 18, 16, 1, { mat: 'start' });
  for (const x of [-7.9, 7.9]) b.box(x, 3, -10, 15.9, 0.3, 3, glass);
  b.box(0, 3, -10.1, 0.3, 16, 3, glass);
  b.gateZ = 5.5;
  b.add({ type: 'gate', x: 0, y: 1.5, z: b.gateZ, w: 16, h: 3, d: 0.4, mat: 'gate' });
  step('run');
  b.z = 8; b.floor(9, 10);
  step('jump');
  b.gap(2.6).floor(6, 10).gap(3.2).floor(3, 10);
  b.checkpoint(5, 10);
  step('dive');
  b.gap(7).floor(5, 10);
  b.checkpoint(5, 10);
  step('hang');
  b.y += 2.6; b.box(0, b.y, b.z, 7, 10, 4); b.z += 7;
  b.checkpoint(5, 10);
  step('grab');
  const dummy = { x: 0, y: b.y, z: b.z + 7 };
  b.floor(16, 12);
  b.checkpoint(5, 10);
  step('sweep');
  b.floor(14, 11).sweeper(7, 5, 1.1);
  step('end');
  b.finish();
  return b.build({ id: 'ders', name: 'Alıştırma', theme: 'day', kind: 'ders', goal: 'Adımları izle, bitişe var', limitMs: 300000, lesson: steps, dummy });
}
