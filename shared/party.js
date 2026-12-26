// Mini oyun gecesi: oyunlar, süreler ve puan. Three.js'ten bağımsızdır.
/** s: oyunun en uzun süresi. rule: geri sayımdaki tek cümle. */
export const GAMES = [
  { id: 'sandalye', name: 'Sandalye Kapmaca', icon: '🪑', s: 48, rule: 'Müzik susunca boş mindere otur.' },
  { id: 'renk', name: 'Renk Hafızası', icon: '🎨', s: 50, rule: 'Yanan renkleri aklında tut, aynı sırayla bas.' },
  { id: 'bombapasi', name: 'Bomba Pası', icon: '💣', s: 45, rule: 'Bomba patlarken sende olmasın. Birine değince geçer.' },
  { id: 'isik', name: 'Kırmızı Işık', icon: '🚦', s: 45, rule: 'Yeşilde koş, kırmızıda kıpırdama. Çizgiye ilk ulaş.' },
  { id: 'balon', name: 'Balon Avı', icon: '🎈', s: 35, rule: 'Balonlara değip patlat. Altın balon üç puan.' },
  { id: 'spot', name: 'Işıkta Kal', icon: '🔦', s: 35, rule: 'Gezen ışığın içinde en uzun sen dur.' },
  { id: 'buz', name: 'Eriyen Buz', icon: '🧊', s: 45, rule: 'Küçülen buzda kal, rakiplerini it.' },
  { id: 'zaman', name: 'Tam Zamanında', icon: '⏱️', s: 34, rule: 'Saat gizlenince tam söylenen saniyede zıpla.' },
];
export const GAME_IDS = GAMES.map((g) => g.id);
export const gameOf = (id) => GAMES.find((g) => g.id === id);
export const NIGHT = {
  COUNTS: [4, 6, 8], END_MS: 5000,
  POINTS: [10, 7, 5, 4, 3, 2, 1, 1],
  SIT_R: 1, CHAIRS: 4, BOOMS: 3, PASS: 1.25, PASS_MS: 700,
  PADS: [[0, 6.4], [6.4, 0], [0, -6.4], [-6.4, 0]], PAD_R: 2.1, SEQ: [3, 4, 5], FLASH_S: 0.75,
  RED_GRACE_S: 0.55, RED_MOVE: 0.4, TRACK: 21, POP_R: 1.05, GOLD: 3, SPOT_V: 3.6, TRIES: 2, HIDE_S: 3,
};
export const spotR = (n) => 2.5 + n * 0.12;
export const seatsFor = (n) => Math.max(1, Math.floor(n * 0.65));
/** Yerdeki renk düğmesi; hiçbirinde değilse -1. */
export const padAt = (x, z) => NIGHT.PADS.findIndex(([px, pz]) => Math.hypot(x - px, z - pz) < NIGHT.PAD_R);
/** Gezen ışığın yeri. leg: { x0, z0, x, z, t0, t1 } */
export const legAt = (l, t) => { const u = Math.max(0, Math.min(1, (t - l.t0) / (l.t1 - l.t0))), k = u * u * (3 - 2 * u); return { x: l.x0 + (l.x - l.x0) * k, z: l.z0 + (l.z - l.z0) * k }; };
/** Eşit değerler aynı puanı alır. list: [{ id, v }], büyük v önde. Döndürdüğü: Map(id -> { rank, pts }) */
export function scoreGame(list, last = false) {
  const out = new Map(), s = [...list].sort((a, b) => b.v - a.v);
  s.forEach((x, i) => { const rank = i && s[i - 1].v === x.v ? out.get(s[i - 1].id).rank : i + 1; out.set(x.id, { rank, pts: (NIGHT.POINTS[rank - 1] ?? 1) * (last ? 2 : 1) }); });
  return out;
}
/** Gecenin oyunları: kapatılanlar çıkmaz, istenen sayı kadar açık oyun yoksa olanlar oynanır. */
export function pickGames(count, off, random) {
  const l = GAME_IDS.filter((x) => !off.includes(x));
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l.slice(0, count);
}
