// Şovun planı: kaç tur, her turdan kaç kişi geçer, hangi harita gelir. Saf fonksiyonlar.

const KINDS = { 1: ['race'], 2: ['race', 'final'], 3: ['race', 'survival', 'final'], 4: ['race', 'survival', 'race', 'final'] };

/** Oda sahibinin harita seçebildiği yuvalar ve açıldıkları kişi sayısı. */
export const SLOTS = { race: 1, survival: 5, race2: 10, final: 2 };
/** Takım boyları: tek, ikili, dörtlü. */
export const SQUAD_SIZES = [1, 2, 4];
export const SQUAD_NAMES = { 1: 'Tek', 2: 'İkili', 4: 'Dörtlü' };
/** Takım şovunda takımların adı ve rengi; sıra p.squad. */
export const SQUADS = [
  ['Roketler', '#ff5d8f'], ['Penguenler', '#3f8cff'], ['Ananaslar', '#ffb800'], ['Kaktüsler', '#22a95c'], ['Ahtapotlar', '#9a5be8'],
  ['Balkabakları', '#ff7a1a'], ['Yunuslar', '#13b5b1'], ['Kirazlar', '#d8274a'], ['Bulutlar', '#6f7fa8'], ['Çikolatalar', '#8a5638'],
].map(([name, color]) => ({ name, color }));
/** Panelden kapatılabilir; ayar okunamıyorsa açık sayılır. */
export const squadOn = (n, cfg) => n === 1 || cfg?.squads?.[n === 2 ? 'duo' : 'quad'] !== false;
/** Bu yuvanın açılması için gereken kişi sayısı. */
export const slotNeed = (slot, squad = 1) => (squad === 4 ? { race: 1, final: 2, survival: 13, race2: 17 } : squad === 2 ? { race: 1, final: 2, survival: 7, race2: 10 } : SLOTS)[slot];
/** Şovun bu turu hangi yuvadan harita alır. */
export const slotOf = (stage, kind) => (kind === 'race' && stage > 0 ? 'race2' : kind);
/** Bu harita bu yuvaya konabilir mi? */
export const fitsSlot = (map, slot) => slot === 'single' || map.kind === (slot === 'race2' ? 'race' : slot) || (slot === 'survival' && map.kind === 'team');
/** Kalabalık şovun hayatta kalma turu bu olasılıkla takım oyununa döner; daha az kişiyle takım kurulmaz. */
export const TEAM_CHANCE = 0.4, TEAM_MIN = 4;

/**
 * n oyuncu için turlar: { kind, quota }. Finalde kontenjan 1, tek kişilik denemede 0.
 * units: takım şovunda takım sayısı; kontenjan o zaman kişiyi değil takımı sayar.
 * single: tek harita modunda oynanacak harita; süreli haritada herkes bitirebilir.
 */
export function planShow(n, single = null, units = 0) {
  if (single) return [{ kind: single.kind, quota: n <= 1 ? 0 : single.timed ? n : 1 }];
  if (n <= 1) return [{ kind: 'race', quota: 0 }];
  if (units) return rounds(KINDS[units <= 2 ? 2 : units <= 4 || n < 10 ? 3 : 4], units);
  return rounds(KINDS[n <= 4 ? 2 : n <= 9 ? 3 : 4], n);
}
function rounds(kinds, n) {
  const last = kinds.length - 1;
  const finalists = Math.max(2, Math.min(5, Math.ceil(n / 4)));
  return kinds.map((kind, i) => ({ kind, quota: i === last ? 1 : Math.round(n * (finalists / n) ** ((i + 1) / last)) }));
}

/** Oylama için n farklı aday harita kimliği. kind 'any' ise her türden. */
export const RATE = { low: 0.3, high: 2.5 };
export function voteCandidates(MAPS, { kind, off = [], recent = [], skip = [], n = 3, rate = {}, random = Math.random }) {
  const all = MAPS.filter((m) => (kind === 'any' || m.kind === kind) && !off.includes(m.id) && !skip.includes(m.id));
  return all.map((m) => ({ id: m.id, r: -Math.log(1 - random()) / (RATE[rate[m.id]] || 1) + (recent.includes(m.id) ? 1e6 : 0) })).sort((a, b) => a.r - b.r).slice(0, n).map((x) => x.id);
}
/** En çok oy alan aday; eşitlikte ya da hiç oy yoksa eşitler arasından rastgele. */
export function countVotes(candidates, votes, random = Math.random) {
  const n = candidates.map((id) => votes.filter((v) => v === id).length), top = Math.max(...n);
  const best = candidates.filter((_, i) => n[i] === top);
  return best[Math.floor(random() * best.length)];
}

/** Türe uygun haritalardan ağırlıklı seçim; harita sırasını döndürür. kind 'any' her türü kapsar. */
export function pickMap(MAPS, { kind, round = 0, used = [], recent = [], off = [], rate = {}, random = Math.random }) {
  const pool = (k, skip) => MAPS.map((m, i) => ({ m, i })).filter(({ m }) => (k === 'any' || m.kind === k) && !off.includes(m.id) && !skip.includes(m.id));
  let list = pool(kind, used);
  if (!list.length && kind === 'survival') list = pool('race', used);
  if (!list.length) list = pool(kind, []);
  if (!list.length) list = pool('race', []);
  if (!list.length) return 0;
  const weight = ({ m }) => (m.level && kind !== 'any' && (round === 0 ? m.level > 1 : m.level < 2 && kind === 'race') ? 0.12 : 1) * (recent.includes(m.id) ? 0.1 : 1) * (RATE[rate[m.id]] || 1);
  let r = random() * list.reduce((a, x) => a + weight(x), 0);
  for (const x of list) if ((r -= weight(x)) < 0) return x.i;
  return list[list.length - 1].i;
}
