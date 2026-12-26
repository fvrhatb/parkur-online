'use strict';
// İkili ve dörtlü şov: takımları kurar, tur puanlarını toplar. Bir üyesi geçen takım devam eder.

/**
 * Oyuncuları en çok `size` kişilik takımlara böler; sonuç: oyuncu -> takım sırası.
 * Grup arkadaşları (unit) aynı takıma düşer, büyük grup bölünür. Yalnız gelen insanlar
 * önce birbiriyle eşleşir, kalan yerleri botlar doldurur.
 */
function group(list, size, unit = () => null, random = Math.random) {
  const n = Math.ceil(list.length / size), cap = Math.ceil(list.length / n), squads = Array.from({ length: n }, () => []), units = new Map(), chunks = [];
  for (const p of list) { const u = p.bot ? null : unit(p), k = u ?? p; if (!units.has(k)) units.set(k, []); units.get(k).push(p); }
  for (const ps of units.values()) for (let i = 0; i < ps.length; i += size) chunks.push({ ps: ps.slice(i, i + size), r: random() });
  chunks.sort((a, b) => b.ps.length - a.ps.length || !!a.ps[0].bot - !!b.ps[0].bot || a.r - b.r);
  const free = (max, need, most) => squads.filter((s) => s.length + need <= max).sort((a, b) => (most ? b.length - a.length : a.length - b.length))[0];
  for (const { ps } of chunks) {
    const human = !ps[0].bot, at = ps.length > 1 ? squads.find((s) => !s.length) || free(size, ps.length, false) : free(cap, 1, human);
    // Sığmayan küçük grup kalan yerlere dağılır
    if (at) at.push(...ps); else for (const p of ps) free(size, 1, false).push(p);
  }
  const out = new Map();
  squads.filter((s) => s.length).forEach((s, i) => { for (const p of s) out.set(p, i); });
  return out;
}

/** Takımları bozmadan iki tarafa böler: [takım sırası -> 0 ya da 1, kişi farkı]. Eşitler arasından rastgele seçer. */
function halve(list, random = Math.random) {
  const ids = [...new Set(list.map((p) => p.squad))], size = ids.map((s) => list.filter((p) => p.squad === s).length);
  let best = Infinity, pick = [];
  for (let m = 1; m < (1 << ids.length) - 1; m++) {
    const d = Math.abs(size.reduce((a, n, i) => a + (m >> i & 1 ? n : -n), 0));
    if (d < best) { best = d; pick = [m]; } else if (d === best) pick.push(m);
  }
  const m = pick[Math.floor(random() * pick.length)] || 0;
  return { side: new Map(ids.map((s, i) => [s, m >> i & 1])), gap: best };
}

class Squads {
  constructor(room, list, size) {
    this.room = room; this.size = size;
    const side = group(list, size, (p) => (p.member ? room.partyOf?.(p.member.id) : null) ?? null, room.random);
    for (const p of list) p.squad = side.get(p);
    this.count = new Set(side.values()).size;
    this.pts = Array(this.count).fill(0);
  }
  /** Listedeki oyuncuların takımları, ilk görünme sırasıyla. */
  of(list) { return [...new Set(list.map((p) => p.squad))]; }
  /** Tur puanı: sırası yüksek olan çok, sonuncu bir puan kazandırır. */
  score(order) { order.forEach((p, i) => { this.pts[p.squad] += order.length - i; }); }
  /** Takımların sırası: önce kazanan, sonra geçenler, eşitlikte ortak puan. */
  rank(order, passed, winner) {
    const v = (s) => (winner && winner.squad === s ? 1e9 : 0) + (order.some((p) => p.squad === s && passed.has(p)) ? 1e6 : 0) + this.pts[s];
    return this.of(order).sort((a, b) => v(b) - v(a));
  }
}
module.exports = { Squads, group, halve };
