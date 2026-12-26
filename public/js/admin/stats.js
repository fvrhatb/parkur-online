// İstatistik.
import { h, get, card, tabs, table, mapPic, mapName, shopName, SOURCE, page, n } from './core.js';

/** Tek serili çubuk grafik: üstüne gelince değer çıkar. rows: [{ x, v, tip }] */
export function bars(rows, { label, every, fmt = n }) {
  const top = Math.max(1, ...rows.map((r) => r.v)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => top / s <= 4) || top, max = Math.ceil(top / step) * step;
  const tip = h('p', { className: 'tip', 'aria-hidden': 'true' }), plot = h('div', { className: 'plot', role: 'img', 'aria-label': label });
  for (let v = 0; v <= max; v += step) plot.append(h('i', { className: 'gl', style: `bottom:${(v / max) * 100}%` }, h('span', {}, n(v))));
  rows.forEach((r, i) => {
    const b = h('div', { className: 'col' }, h('b', { style: `height:${(r.v / max) * 100}%` }), i % every === 0 && h('span', {}, r.x));
    b.addEventListener('pointerenter', () => { tip.replaceChildren(h('strong', {}, fmt(r.v)), ' ' + r.tip); tip.style.left = `${((i + 0.5) / rows.length) * 100}%`; tip.dataset.side = i > rows.length / 2 ? 'r' : 'l'; tip.classList.add('on'); });
    plot.append(b);
  });
  plot.addEventListener('pointerleave', () => tip.classList.remove('on'));
  plot.append(tip);
  return plot;
}
const pct = (a, b) => (b ? `%${Math.round((a / b) * 100)}` : 'Veri yok');
const day = (d) => new Date(d + 'T12:00:00').toLocaleDateString('tr', { day: 'numeric', month: 'short' });
const MODES = { quick: 'Hızlı oyun', duo: 'İkili şov', quad: 'Dörtlü şov', weekly: 'Haftalık mod', hide: 'Saklambaç', boss: 'Patron savaşı', night: 'Mini oyunlar', open: 'Herkese açık oda', private: 'Özel oda', ranked: 'Dereceli', cup: 'Turnuva', alone: 'Tek başına deneme' };
const BYE = { yavas: 'Yavaş çalıştı', sikildim: 'Sıkıldım', yer: 'Yer açıyorum', tarayici: 'Tarayıcıda oynayacağım' };
const view = { days: 30 };
/** Önceki dönemle karşılaştırma; veri yoksa boş. */
const versus = (now, old) => { if (!old) return 'Önceki dönemde veri yok'; const d = Math.round((now / old - 1) * 100); if (d > 200) return `Önceki dönemin ${(now / old).toLocaleString('tr', { maximumFractionDigits: now / old < 10 ? 1 : 0 })} katı`; return d === 0 ? 'Önceki dönemle aynı' : `Önceki döneme göre %${n(Math.abs(d))} ${d > 0 ? 'fazla' : 'az'}`; };
const total = (c, k) => Object.values(c).reduce((a, x) => a + x[k], 0);
/** Payı çubukla gösteren tablo hücresi. */
const share = (v, all) => h('div', { className: 'share' }, h('i', { style: `width:${all ? (v / all) * 100 : 0}%` }), h('span', {}, pct(v, all)));
export default {
  title: 'İstatistik',
  async draw() {
    const s = await get('/stats?days=' + view.days), t = s.total, p = s.prev.total, today = s.days.at(-1), one = (v) => v.toLocaleString('tr', { maximumFractionDigits: 1 });
    const tile = (k, v, sub, sub2) => h('section', { className: 'glass card tile' }, h('h3', {}, k), h('strong', {}, v), h('p', { className: 'sub' }, sub), sub2 && h('p', { className: 'sub' }, sub2));
    const maps = Object.entries(s.maps).map(([id, m]) => ({ id, all: m.play + m.quit, ...m })).sort((a, b) => b.all - a.all), allMaps = maps.reduce((a, m) => a + m.all, 0);
    const modes = Object.entries(MODES).map(([k, name]) => ({ name, v: s.modes[k] || 0, old: s.prev.modes[k] || 0 })).filter((m) => m.v || m.old).sort((a, b) => b.v - a.v), allModes = modes.reduce((a, m) => a + m.v, 0);
    const byes = Object.entries(s.bye || {}).filter(([k]) => BYE[k]).sort((a, b) => b[1] - a[1]), allByes = byes.reduce((a, b) => a + b[1], 0);
    const coins = Object.entries(s.coins).sort((a, b) => b[1].in + b[1].out - a[1].in - a[1].out), inn = total(s.coins, 'in'), out = total(s.coins, 'out');
    return [
      tabs([[7, 'Son 7 gün'], [30, 'Son 30 gün'], [90, 'Son 90 gün']], view.days, (v) => { view.days = v; page.render(); }),
      h('p', { className: 'lead' }, 'Sayılar kimliksizdir ve tarayıcı başınadır: aynı kişi telefonda ve bilgisayarda oynarsa iki sayılır.'),
      h('div', { className: 'tiles' },
        tile('Bugün oynayan', n(today.play), `${n(today.new)} kişi ilk kez`),
        tile('Günlük ortalama', one(t.play / s.span), 'oyuncu', versus(t.play, p.play)),
        tile('Yeni oyuncu', n(t.new), versus(t.new, p.new)),
        tile('Ertesi gün dönen', pct(s.d1.n, s.d1.of), s.d1.of ? `${n(s.d1.of)} yeni oyuncudan ${n(s.d1.n)} kişi` : 'İki gün sonra dolar'),
        tile('7. gün dönen', pct(s.d7.n, s.d7.of), s.d7.of ? `${n(s.d7.of)} yeni oyuncudan ${n(s.d7.n)} kişi` : s.span === 7 ? '30 gün seçince görünür' : 'Sekiz gün sonra dolar'),
        tile('Günlük oyun süresi', t.play ? `${one(t.sec / 60 / t.play)} dk` : 'Veri yok', 'Oyuncu başına ortalama', t.play && p.play ? versus(t.sec / t.play, p.sec / p.play) : null),
        tile('Telefondan', pct(t.phone, t.phone + t.pc), `${n(t.phone)} telefon, ${n(t.pc)} bilgisayar`),
        tile('Windows uygulaması', pct(t.app, t.play), t.app ? `${n(t.app)} oyuncu. ${Object.entries(s.apps).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([v, k]) => `${v}: ${n(k)}`).join(', ')}` : 'Henüz oynayan yok', versus(t.app, p.app)),
        tile('Süre yarışı', n(t.trial), `${n(t.trialEnd)} koşu bitti`, versus(t.trial, p.trial)),
        tile('Alıştırmayı bitiren', pct(t.lessonEnd, t.lesson), `${n(t.lesson)} kişi başladı`),
        tile('İlk şovunu bitiren', pct(Math.min(t.firstShow, t.new), t.new), `${n(t.new)} yeni oyuncu`),
        tile('Paylaşımdan gelen', n(t.shared), `${n(t.share)} kez paylaşıldı`)),
      card('Günlük oyuncu', h('div', { className: 'paper pad' }, bars(s.days.map((d) => ({ x: day(d.day), v: d.play, tip: `oyuncu, ${n(d.new)} yeni, ${day(d.day)}` })), { label: `Son ${s.span} günün günlük oyuncu sayısı`, every: { 7: 1, 30: 5, 90: 15 }[s.span] })),
        h('details', {}, h('summary', {}, 'Tablo olarak göster'), table([...s.days].reverse(), [['Gün', 0, (d) => day(d.day)], ['Oyuncu', 1, (d) => n(d.play)], ['Yeni', 1, (d) => n(d.new)]]))),
      card('Saatlere göre ortalama kalabalık', h('div', { className: 'paper pad' }, bars(s.hours.map((v, i) => ({ x: String(i).padStart(2, '0'), v, tip: `oyuncu, saat ${String(i).padStart(2, '0')}:00` })), { label: 'Günün saatlerine göre ortalama oyuncu', every: 3, fmt: one }))),
      card('Oyun modları', h('p', { className: 'sub' }, 'Bir kişinin oynadığı bir tur, bir sayılır.'), table(modes, [['Mod', 0, (m) => h('strong', {}, m.name)], ['Tur', 1, (m) => n(m.v)], ['Payı', 0, (m) => share(m.v, allModes)], ['Değişim', 0, (m) => versus(m.v, m.old)]], 'Henüz veri yok.')),
      byes.length > 0 && card('Uygulamayı kaldırma nedenleri', h('p', { className: 'sub' }, 'Yalnızca neden seçenler görünür; seçmek isteğe bağlıdır.'), table(byes, [['Neden', 0, (b) => h('strong', {}, BYE[b[0]])], ['Kişi', 1, (b) => n(b[1])], ['Payı', 0, (b) => share(b[1], allByes)]])),
      card('Coin hareketi', h('p', { className: 'sub' }, `${n(inn)} coin dağıtıldı, ${n(out)} coin harcandı ya da geri alındı. Dağıtılan: ${versus(inn, total(s.coinsOld, 'in')).toLocaleLowerCase('tr')}. Harcanan: ${versus(out, total(s.coinsOld, 'out')).toLocaleLowerCase('tr')}.`), table(coins, [['Kaynak', 0, ([k]) => h('strong', {}, SOURCE[k] || k)], ['Dağıtılan', 1, ([, c]) => n(c.in)], ['Harcanan ya da alınan', 1, ([, c]) => n(c.out)]], 'Bu dönemde coin hareketi yok.')),
      card('En çok satanlar', table(s.sales, [['Parça', 0, (r) => h('strong', {}, shopName(r.id))], ['Satış', 1, (r) => n(r.n)], ['Harcanan coin', 1, (r) => n(r.coins)]], 'Bu dönemde satış yok.')),
      card('Haritalar', table(maps, [['Harita', 0, (m) => h('div', { className: 'person' }, mapPic(m.id), h('strong', {}, mapName(m.id)))], ['Oynayan', 1, (m) => n(m.all)], ['Payı', 0, (m) => share(m.all, allMaps)], ['Geçen', 1, (m) => pct(m.pass, m.all)], ['Yarıda bırakan', 1, (m) => pct(m.quit, m.all)]], 'Henüz tur oynanmadı.')),
    ];
  },
};
