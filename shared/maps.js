// Harita listesi ve haritadan bağımsız kurallar. Haritalar maps/ altındadır.
import { sekerVadisi, kapiTelasi, donenTepeler, sarkacGecidi, meyveFirtinasi, geceFirtinasi, balcikTirmanisi, buzPisti, ruzgarKoprusu, yayliKule, trenGari, devLangirt, kaydirakVadisi } from './maps/race.js';
import { slimeY } from './obstacles.js';
import { cubukArenasi, duvarAkini, meyveEslestirme, kuyrukKapmaca, meteorYagmuru, kacisBandi, donenVaril, bombaKimde } from './maps/survival.js';
import { sonPetek, zirveKosusu, ucanTac, yukselenLav, taciKoru, yildizKulesi } from './maps/final.js';
import { devTop, yumurtaKapmaca, takimKuyrugu, boyaSavasi } from './maps/team.js';
import { alistirma } from './maps/lesson.js';
import { lobiAlani } from './maps/yard.js';
import { satoBahcesi, oyuncakOdasi, limanDeposu } from './maps/hide.js';
import { hamurMeydani, demirAtolye, ejderYuvasi } from './maps/boss.js';
import { sandalye, renk, bombaPasi, isik, balon, spot, buz, zaman } from './maps/mini.js';
import { applyTwist } from './twists.js';
import { applyRule } from './modes.js';

export * from './twists.js';
export * from './modes.js';
export * from './hide.js';
export * from './extra.js';
export * from './boss.js';
export * from './party.js';

const MAKERS = [
  sekerVadisi, kapiTelasi, donenTepeler, sarkacGecidi, meyveFirtinasi, geceFirtinasi, balcikTirmanisi,
  cubukArenasi, duvarAkini, meyveEslestirme, sonPetek, zirveKosusu,
  kuyrukKapmaca, ucanTac,
  devTop, yumurtaKapmaca, takimKuyrugu,
  buzPisti, ruzgarKoprusu, yayliKule,
  yukselenLav, taciKoru, meteorYagmuru, kacisBandi, boyaSavasi,
  trenGari, devLangirt, kaydirakVadisi, donenVaril, bombaKimde, yildizKulesi,
];
const OUTSIDE = [alistirma, lobiAlani, satoBahcesi, oyuncakOdasi, limanDeposu, hamurMeydani, demirAtolye, ejderYuvasi, sandalye, renk, bombaPasi, isik, balon, spot, buz, zaman];
const COUNT = MAKERS.push(...OUTSIDE) - OUTSIDE.length;   // alıştırma, lobi alanı ve ayrı modların haritaları hep sonda ve listenin dışında
export const KIND_NAMES = { race: 'Yarış', survival: 'Hayatta kalma', final: 'Final', team: 'Takım oyunu', hide: 'Saklambaç', boss: 'Patron savaşı', mini: 'Mini oyun' };
export const RACE_LIMIT_MS = 120000;
const make = (i, seed) => { const m = MAKERS[i](seed); return { limitMs: RACE_LIMIT_MS, timed: !m.arena, ...m, index: i, seed }; };

/** Haritaların tohumsuz hali: ad, tür ve sabit bilgiler için. */
export const MAPS = MAKERS.slice(0, COUNT).map((_, i) => make(i, 0));
export const LESSON = make(COUNT, 0);
/** Oda dolarken oynanan alan. */
export const YARD = make(COUNT + 1, 0);
/** Saklambaç haritaları; şovda, oylamada ve süre yarışında çıkmaz. */
export const HIDE_MAPS = [2, 3, 4].map((k) => make(COUNT + k, 0));
/** Patron savaşının alanları, zorluk sırasıyla. */
export const BOSS_MAPS = [5, 6, 7].map((k) => make(COUNT + k, 0));
/** Mini oyunların alanları. */
export const MINI_MAPS = [8, 9, 10, 11, 12, 13, 14, 15].map((k) => make(COUNT + k, 0));
export const EXTRA_MAPS = [...HIDE_MAPS, ...BOSS_MAPS, ...MINI_MAPS];
/** Odanın harita sırasından harita; alıştırma ve ayrı modlar da bulunur. */
export const mapAt = (i) => MAPS[i] || EXTRA_MAPS.find((m) => m.index === i) || LESSON;
/** Turda oynanan harita; toplar, duvarlar ve meyveler tohuma göre değişir. twist: o turun sürprizi (twists.js), rule: şovun özel kuralı (modes.js). */
export const mapFor = (i, seed, twist = null, rule = null) => applyRule(applyTwist(make(i, seed), twist), rule);

/** Başlangıç zemini bu saniyeden sonra düşmeye başlar; doğma yeri öndeki şerittir. */
const LATE = 4.5;

/** cp = geçilen checkpoint sayısı (0 = başlangıç), slot = odadaki sıra, t = tur zamanı (sn). */
export function spawnPoint(map, cp, slot, t = -1) {
  if (map.team) {
    // Çift sıralar turuncu (-z), tek sıralar mavi (+z); beşerli dizilir ve sahaya bakar
    const s = slot % 2 ? 1 : -1, k = slot >> 1, { x, z, dz } = map.spawn;
    return { x: ((k % 5) - 2) * (x / 2.5) * s, y: 0.05, z: s * (z + Math.floor(k / 5) * dz), ry: s > 0 ? Math.PI : 0 };
  }
  if (map.yard) return { x: ((slot % 5) - 2) * 2.4, y: 0.05, z: -3.8 - Math.floor(slot / 5) * 1.5 };   // herkes topa bakar
  if (map.spawn?.line && map.extra8) return { x: ((slot * 3 % 8) / 7 - 0.5) * map.spawn.line, y: 0.05, z: map.spawn.z };   // sekiz kişilik modlar
  if (map.spawn?.line) return { x: ((slot * 7 % 20) / 19 - 0.5) * map.spawn.line, y: 0.05, z: map.spawn.z || 0 };
  if (map.arena) {
    const r = map.spawn.r - (slot % 2 && !map.spawn.flat ? 1.6 : 0), a = (slot * 7 % 20) / 20 * 2 * Math.PI;
    return { x: Math.sin(a) * r, y: 0.05, z: Math.cos(a) * r };
  }
  if (cp === 0) {
    if (t > LATE) return { x: ((slot % 10) - 4.5) * 1.5, y: 0.05, z: slot < 10 ? 7.3 : 6.5 };
    return { x: ((slot % 5) - 2) * 2.6, y: 0.05, z: 2.5 - Math.floor(slot / 5) * 3 };
  }
  const c = map.checkpoints[cp - 1];
  const spread = Math.min(1.7, (c.w - 3) / 4);
  return { x: ((slot % 5) - 2) * spread, y: c.y + 0.05, z: c.z0 + 1.2 + Math.floor(slot / 5) * 1.1 };
}

/** Sıradaki checkpoint'e girildiyse yeni cp değerini döndürür; atlamak olmaz. */
export function nextCheckpoint(map, cp, p) {
  const c = map.checkpoints[cp];
  if (c && p.z >= c.z0 && p.z <= c.z1 && Math.abs(p.x) <= c.w / 2 + 1 && p.y > c.y - 1) return cp + 1;
  return cp;
}

export function hasFinished(map, cp, p) {
  return !map.arena && cp === map.checkpoints.length && p.z >= map.finishZ && Math.abs(p.x) < 9 && p.y > map.killY;
}

export function progressOf(map, z) {
  return map.arena ? 0 : Math.max(0, Math.min(1, z / map.finishZ));
}

/** Bu yüksekliğin altındaki oyuncu düşmüştür; arenada yükselen lav da sayılır. t: tur zamanı (sn). */
export function fallY(map, cp, t = -1) {
  if (map.arena) return Math.max(map.outY, slimeY(map, t) - 0.1);
  // Aşağı inen parkurda sınır sıradaki kontrol noktasına göre konur
  const from = cp ? map.checkpoints[cp - 1].y : 0;
  return Math.max(map.killY, Math.min(from, map.checkpoints[cp]?.y ?? map.endY ?? from) - 14);
}
