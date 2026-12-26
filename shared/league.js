// Dereceli mod ve turnuva kuralları. Saf fonksiyonlar.
import { TR_OFFSET, dayKey } from './progression.js';

/** Yarışmalı odada şovun başlaması için gereken üye sayısı ve bekleme süreleri. */
export const COMP_MIN = 4, COMP_WAIT_MS = 90000, COMP_GATHER_MS = 20000, COMP_FULL_MS = 5000;

/** coins: ay sonunda o ligde bitirene verilen. */
export const LEAGUES = [
  { id: 'bronz', name: 'Bronz', coins: 100, colors: ['#e8a877', '#a8612f'] },
  { id: 'gumus', name: 'Gümüş', coins: 200, colors: ['#eef2f8', '#9aa7bb'] },
  { id: 'altin', name: 'Altın', coins: 350, colors: ['#ffe27a', '#e09a00'] },
  { id: 'platin', name: 'Platin', coins: 550, colors: ['#9ff0e2', '#22a08c'] },
  { id: 'elmas', name: 'Elmas', coins: 800, colors: ['#a9d4ff', '#5a5cf0'] },
];
export const RANK_STEP = 100, RANK_STEPS = 3, RANK_MONTH_GAMES = 5;
const TOP = LEAGUES.length * RANK_STEPS - 1;
/** Puanın basamağı: 0 Bronz 1, 14 Elmas 3. */
export const rankOf = (points) => Math.min(TOP, Math.max(0, Math.floor(points / RANK_STEP)));
export const leagueOf = (rank) => LEAGUES[Math.floor(rank / RANK_STEPS)];
export const rankName = (rank) => `${leagueOf(rank).name} ${(rank % RANK_STEPS) + 1}`;

/** Dereceli dönem: Türkiye saatine göre ay, '2026-12'. */
export const monthKey = (now) => dayKey(now).slice(0, 7);
export function monthEnd(now) {
  const d = new Date(now + TR_OFFSET);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - TR_OFFSET;
}
/** Yeni ayda başlanan puan. */
export const carry = (points) => Math.floor((points * 7) / 10);

const K = 80;
/** Aynı gün kaçıncı kez karşılaşıldığına göre maçın ağırlığı. */
export const meetWeight = (times) => (times < 3 ? 1 : times < 5 ? 0.5 : times < 8 ? 0.2 : 0);
/**
 * Bir şovun puan değişimleri. list: [{ points, place, quit }], met(i, j): bugün daha önce kaç kez karşılaştılar.
 * Her rakip ayrı sayılır: güçlüyü geçmek çok, zayıfı geçmek az kazandırır. Bırakan herkese yenilmiş sayılır.
 */
export function ratePoints(list, met = () => 0) {
  return list.map((a, i) => {
    let sum = 0;
    list.forEach((b, j) => {
      if (i === j) return;
      const expect = 1 / (1 + 10 ** ((b.points - a.points) / 400)), got = !a.quit && a.place < b.place ? 1 : 0;
      sum += (a.quit ? 1 : meetWeight(met(i, j))) * (got - expect);
    });
    let d = (K * sum) / Math.max(1, list.length - 1);
    // Yeni başlayan yenildikçe batmasın; oyunu bırakana bu kolaylık yok
    if (d < 0 && !a.quit && a.points < RANK_STEP * RANK_STEPS) d /= 2;
    return Math.max(-a.points, Math.round(d)) || 0;
  });
}

/** Turnuvada bir şovun puanı: geçilen rakip oranı ve ilk üçe ek. Bırakan puan almaz. */
export const cupScore = (place, players, quit) => (quit ? 0 : Math.round((100 * (players - place)) / Math.max(1, players - 1)) + ([25, 15, 10][place - 1] || 0));
export const CUP_PLATE = 'plate_cup', CUP_PLATE_DAYS = 30;
