// Takvim: ileri tarihe kurulan işlerin türleri, süreleri ve çakışmaları. Sunucu ve panel aynı hesabı kullanır.
const HOUR = 3600e3, DAY = 24 * HOUR;
/** perm: işin kendi izni (Takvim iznine ek). span: ne kadar sürdüğü (ms), 0 anlık iş. lead: kaç ms önceden çalışır. late: anlık işin gecikme payı. */
export const PLAN = {
  event: { name: '2x coin', perm: 'rewards', span: (p) => p.hours * HOUR },
  sale: { name: 'İndirim', perm: 'shop', span: (p) => p.hours * HOUR },
  cup: { name: 'Turnuva', perm: 'comp', span: (p) => p.minutes * 60000, lead: DAY, late: 60000 },
  season: { name: 'Sezon', perm: 'season', span: (p) => p.weeks * 7 * DAY },
  gift: { name: 'Toplu hediye', perm: 'gift', span: () => 0, late: 3 * DAY },
  announce: { name: 'Duyuru', perm: 'say', span: () => 0, late: 10 * 60000 },
  news: { name: 'Haber', perm: 'say', span: (p) => p.days * DAY },
  maintenance: { name: 'Bakım', perm: 'system', span: (p) => p.minutes * 60000 },
};
export const WEEK = 7 * DAY;
export const spanOf = (x) => PLAN[x.kind].span(x.payload);
/** Bu saatten sonra başlatmanın anlamı kalmaz. */
export const deadline = (x) => x.startsAt + (PLAN[x.kind].late ?? spanOf(x));

/** Aynı anda süremeyecek ya da birbirini bozan türler. */
const apart = (a, b) => (a === b ? !['gift', 'announce'].includes(a) : [a, b].includes('maintenance') && ['event', 'cup', 'announce'].some((k) => k === a || k === b));
const times = (x, until) => { const out = [x.startsAt]; if (x.weekly) while (out.at(-1) + WEEK <= until && out.length < 60) out.push(out.at(-1) + WEEK); return out; };
/** x ile çakışan işler: { row, at }. Haftalık işlerde önümüzdeki 8 haftaya bakılır. */
export function clashes(x, list) {
  const last = Math.max(x.startsAt, ...list.map((r) => r.startsAt)) + (x.weekly || list.some((r) => r.weekly) ? 8 * WEEK : 0), out = [], mine = times(x, last), len = Math.max(1, spanOf(x));
  for (const r of list) {
    if ((r.id && r.id === x.id) || !apart(x.kind, r.kind)) continue;
    const n = Math.max(1, spanOf(r)), at = times(r, last).find((t) => mine.some((m) => m < t + n && t < m + len));
    if (at !== undefined) out.push({ row: r, at });
  }
  return out;
}
