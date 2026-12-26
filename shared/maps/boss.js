// Patron savaşının alanları: düşme olmayan, dört yanı kapalı meydanlar.
import { room } from './hide.js';
import { BOSS, BOSSES } from '../boss.js';

const make = (i, floor, wall, theme) => {
  const b = BOSSES[i];
  return room(BOSS.ARENA, BOSS.ARENA, floor, wall, 3, [], { id: 'patron-' + b.id, name: b.name, kind: 'boss', extra8: true, boss: i, theme, spawn: { r: 9, line: 16, z: -9.5 }, goal: 'Bombayı tut, patrona fırlat', camera: { dist: 11, pitch: 0.5 }, limitMs: BOSS.LIMIT_S * 1000 });
};
export const hamurMeydani = () => make(0, ['start', 'floor'], 'block', 'day');
export const demirAtolye = () => make(1, ['floor', 'floor'], 'frame', 'dusk');
export const ejderYuvasi = () => make(2, ['checkpoint', 'floor'], 'frame', 'volcano');
