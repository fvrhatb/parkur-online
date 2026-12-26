// Takvim: ileri tarihe kurulan işler.
import { ITEM } from '/shared/cosmetics.js';
import { SEASONS, seasonOf } from '/shared/seasons.js';
import { PLAN, WEEK, spanOf, clashes } from '/shared/plan.js';
import { h, get, act, ask, askAct, card, btn, chip, field, num, select, table, note, can, go, page, itemPick, n, when } from './core.js';
import { itemSelect } from './post.js';

const HOUR = 3600e3, DAY = 24 * HOUR, view = { off: 0 };
const input = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const clock = (ms) => new Date(ms).toLocaleTimeString('tr', { hour: '2-digit', minute: '2-digit' });
const SPANS = { h: [[1, '1 saat'], [3, '3 saat'], [6, '6 saat'], [12, '12 saat'], [24, '1 gün'], [48, '2 gün'], [72, '3 gün'], [168, '7 gün']] };
const long = (ms) => (ms >= DAY && ms % DAY === 0 ? `${ms / DAY} gün` : ms >= HOUR && ms % HOUR === 0 ? `${ms / HOUR} saat` : `${ms / 60000} dakika`);
const what = (x) => { const p = x.payload; return p.name || p.title || p.text || (p.pct ? `%${p.pct}, ${p.items.length ? `${p.items.length} parça` : 'bütün mağaza'}` : p.id ? seasonOf(p.id)?.name : '') || ''; };
const span = (x) => (spanOf(x) ? long(spanOf(x)) : '');

/** Türe göre alanlar; değerleri okuyan işlevle birlikte. */
function fields(kind, p = {}) {
  const text = (max, ph, need = true) => h('input', { type: 'text', minLength: need ? 3 : 0, maxLength: max, required: need, value: p.text || '', placeholder: ph }), hours = select(SPANS.h.some(([v]) => v === p.hours) || !p.hours ? SPANS.h : [...SPANS.h, [p.hours, long(p.hours * HOUR)]], p.hours || 24);
  if (kind === 'event') return [[field('Süre', hours)], () => ({ hours: Number(hours.value) })];
  if (kind === 'sale') { const pct = num(p.pct || 20, 5, 80), pick = itemPick(p.items || [], 'Bütün mağaza'); return [[field('İndirim (yüzde)', pct), field('Süre', hours), pick.node], () => ({ pct: Number(pct.value), hours: Number(hours.value), items: pick.ids })]; }
  if (kind === 'season') { const id = select(SEASONS.map((s) => [s.id, s.name]), p.id), weeks = select([4, 5, 6, 8, 10].map((w) => [w, `${w} hafta`]), p.weeks || 6); return [[field('Sezon', id), field('Süre', weeks)], () => ({ id: id.value, weeks: Number(weeks.value) })]; }
  if (kind === 'announce') { const t = text(160, 'Örnek: Kupa 10 dakika sonra başlıyor'); return [[field('Duyuru', t)], () => ({ text: t.value })]; }
  if (kind === 'news') { const t = text(200, 'Ana ekranda duracak yazı'), d = select([[1, '1 gün'], [3, '3 gün'], [7, '7 gün'], [30, '30 gün']], p.days || 7); return [[field('Haber', t), field('Süre', d)], () => ({ text: t.value, days: Number(d.value) })]; }
  if (kind === 'maintenance') { const t = text(160, 'Boş bırakırsan hazır yazı çıkar', false), m = num(p.minutes || 30, 5, 1440); return [[field('Süre (dakika)', m, 'Bitince bakım kendiliğinden kapanır.'), field('Oyunculara yazı', t)], () => ({ text: t.value, minutes: Number(m.value) })]; }
  if (kind === 'gift') {
    const title = h('input', { type: 'text', minLength: 3, maxLength: 60, required: true, value: p.title || '' }), body = h('textarea', { minLength: 3, maxLength: 600, required: true, value: p.body || '' }), coins = num(p.coins ?? 100, 0, 100000), days = select([[7, '7 gün'], [14, '14 gün'], [30, '30 gün'], [90, '90 gün']], p.days || 30);
    let item = p.item || '';
    return [[field('Başlık', title), field('Mektup', body), field('Kişi başı coin', coins), field('Parça', itemSelect(item, (v) => { item = v; })), field('Ne kadar dursun', days)], () => ({ title: title.value, body: body.value, coins: Number(coins.value), item: item || null, days: Number(days.value) })];
  }
  const z = p.prizes || { first: 1000, second: 600, third: 300, join: 50, item: null }, name = h('input', { type: 'text', minLength: 3, maxLength: 40, required: true, value: p.name || '', placeholder: 'Örnek: Cuma Kupası' }), mins = num(p.minutes || 60, 30, 120), best = num(p.best || 5, 1, 10), N = Object.fromEntries(['first', 'second', 'third', 'join'].map((k) => [k, num(z[k], 0, k === 'join' ? 2000 : 20000)]));
  return [[field('Ad', name), field('Süre (dakika)', mins), field('Sayılacak en iyi şov', best), field('Birinciye coin', N.first), field('İkinciye coin', N.second), field('Üçüncüye coin', N.third), field('Puan alan herkese coin', N.join)], () => ({ name: name.value, minutes: Number(mins.value), best: Number(best.value), prizes: { ...Object.fromEntries(Object.entries(N).map(([k, i]) => [k, Number(i.value)])), item: z.item || null } })];
}

/** Yeni iş ya da var olanı değiştirme. */
async function edit(all, x = null, day = null) {
  const kinds = Object.entries(PLAN).filter(([, k]) => can(k.perm)).map(([k, v]) => [k, v.name]);
  if (!kinds.length) return;
  const kind = select(kinds, x?.kind || kinds[0][0]), first = Math.ceil((Date.now() + 60000) / HOUR) * HOUR, start = h('input', { type: 'datetime-local', required: true, value: input(x ? x.startsAt : day ? Math.max(first, day + 20 * HOUR) : first) });
  const weekly = h('input', { type: 'checkbox', checked: !!x?.weekly }), rep = h('label', { className: 'check' }, weekly, 'Her hafta aynı gün ve saatte tekrarla'), box = h('div', { className: 'cells' }), warn = h('p', { className: 'clash', role: 'status' });
  let read;
  const now = () => ({ id: x?.id, kind: kind.value, startsAt: new Date(start.value).getTime(), weekly: weekly.checked && kind.value !== 'season', payload: read() });
  const check = () => { let c = []; try { c = clashes(now(), all); } catch { /* alan henüz boş */ } warn.hidden = !c.length; warn.textContent = c.length ? `Çakışıyor: ${c.slice(0, 3).map(({ row, at }) => `${PLAN[row.kind].name} ${what(row)} (${when(at)})`).join(', ')}. Yine de kurabilirsin; sonra başlayan öncekinin yerine geçer.` : ''; };
  const draw = () => { const [nodes, r] = fields(kind.value, x?.kind === kind.value ? x.payload : {}); read = r; box.replaceChildren(...nodes); rep.hidden = kind.value === 'season'; check(); };
  kind.addEventListener('change', draw); draw();
  const node = h('div', { className: 'stack', oninput: check, onchange: check }, h('div', { className: 'cells' }, field('İş', kind), field('Başlangıç', start, kind.value === 'cup' ? 'Turnuva bir gün önceden ana ekranda görünür.' : undefined)), box, rep, warn);
  if (!await ask({ title: x ? 'İşi değiştir' : 'Takvime ekle', node, ok: x ? 'Kaydet' : 'Takvime ekle', wide: true })) return;
  await act('planSave', null, now(), null, { done: x ? 'İş değişti' : 'Takvime eklendi' });
}
const RESULT = { done: ['Yapıldı', 'ok'], missed: ['Kaçırıldı', 'bad'], fail: ['Yapılamadı', 'bad'], cancel: ['İptal', 'dim'] };

export default {
  title: 'Takvim',
  async draw() {
    const [{ wait, old, cups }, { cfg }] = await Promise.all([get('/plan'), get('/overview')]), now = Date.now(), live = (x) => x.until > now;
    const running = [live(cfg.event) && { kind: 'event', until: cfg.event.until }, live(cfg.sale) && { kind: 'sale', until: cfg.sale.until }, live(cfg.season) && { kind: 'season', until: cfg.season.until }, live(cfg.news) && { kind: 'news', until: cfg.news.until }, cfg.maintenance.on && { kind: 'maintenance', until: cfg.maintenance.until }].filter(Boolean);
    // Süren işler de çakışma hesabına girer
    const spans = { event: 'hours', sale: 'hours', season: 'weeks', news: 'days', maintenance: 'minutes' }, unit = { hours: HOUR, weeks: WEEK, days: DAY, minutes: 60000 };
    const all = [...wait, ...cups, ...running.filter((r) => r.until).map((r) => ({ kind: r.kind, startsAt: now, payload: { [spans[r.kind]]: (r.until - now) / unit[spans[r.kind]], items: [] } }))];
    const mid = new Date(); mid.setDate(1); mid.setMonth(mid.getMonth() + view.off); mid.setHours(0, 0, 0, 0);
    const start = new Date(mid); start.setDate(1 - ((mid.getDay() + 6) % 7));
    const days = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; }).filter((d, i, a) => i < 35 || a[35].getMonth() === mid.getMonth()), end = days.at(-1).getTime() + DAY;
    const shows = [...wait, ...cups].flatMap((x) => { const out = [{ x, at: x.startsAt }]; if (x.weekly) while (out.at(-1).at + WEEK < end) out.push({ x, at: out.at(-1).at + WEEK, again: true }); return out; }).sort((a, b) => a.at - b.at);
    const open = (x) => (x.cup ? can('comp') && go('yarisma') : can(PLAN[x.kind].perm) ? edit(all, x) : null);
    const pill = ({ x, at, again }) => h('button', { type: 'button', className: `pill k-${x.kind}${again ? ' again' : ''}`, title: `${PLAN[x.kind].name} ${what(x)}`, onclick: (e) => { e.stopPropagation(); open(x); } }, h('b', {}, clock(at)), ` ${PLAN[x.kind].name}`);
    const shift = (d) => () => { view.off += d; page.render(); };
    return [
      running.length > 0 && card('Şu an sürenler', h('div', { className: 'chips' }, running.map((r) => chip(`${PLAN[r.kind].name}${r.until ? `, ${when(r.until)} tarihine kadar` : ', elle bitirilecek'}`, r.kind === 'maintenance' ? 'bad' : 'ok')))),
      card(h('header', { className: 'chead' }, h('h2', {}, mid.toLocaleDateString('tr', { month: 'long', year: 'numeric' })), h('div', { className: 'acts' }, btn('Önceki ay', shift(-1)), view.off !== 0 && btn('Bugün', () => { view.off = 0; page.render(); }), btn('Sonraki ay', shift(1)), btn('Takvime ekle', () => edit(all), 'buy'))),
        h('div', { className: 'paper month' }, ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((d) => h('span', { className: 'dow' }, d)),
          days.map((d) => { const mine = shows.filter((s) => sameDay(s.at, d)), past = d.getTime() + DAY <= now; return h('div', { className: `day${d.getMonth() === mid.getMonth() ? '' : ' out'}${sameDay(d, now) ? ' today' : ''}${mine.length ? '' : ' bare'}${past ? ' past' : ''}`, onclick: past ? null : () => edit(all, null, d.getTime()) }, h('span', { className: 'dn' }, d.getDate(), h('i', {}, d.toLocaleDateString('tr', { month: 'long', weekday: 'long' }))), mine.map(pill)); })),
        !shows.some((s) => s.at >= days[0] && s.at < end) && h('p', { className: 'sub' }, 'Bu ayda kurulmuş iş yok. Bir güne dokunup ekleyebilirsin.')),
      card('Bekleyen işler', table(wait, [['Ne zaman', 'when', (x) => when(x.startsAt)], ['İş', 0, (x) => h('strong', {}, PLAN[x.kind].name)], ['Ayrıntı', 0, (x) => [what(x), span(x)].filter(Boolean).join(', ')], ['Tekrar', 0, (x) => (x.weekly ? 'Her hafta' : '')], ['Kuran', 0, (x) => x.by],
        ['Son çalışma', 0, (x) => x.result && [chip(...RESULT[x.result]), x.info && h('small', {}, x.info)]], ['', 0, (x) => can(PLAN[x.kind].perm) && h('div', { className: 'acts' }, btn('Değiştir', () => edit(all, x)), btn('İptal et', () => askAct({ title: 'Bu iş iptal edilsin mi?', text: `${PLAN[x.kind].name}, ${when(x.startsAt)}${x.weekly ? '. Sonraki haftalar da iptal olur' : ''}.`, ok: 'İptal et', bad: true }, 'planCancel', null, { id: x.id }), 'danger'))]], 'Bekleyen iş yok.')),
      old.length > 0 && card('Geçmiş', table(old, [['Kurulan saat', 'when', (x) => when(x.startsAt)], ['İş', 0, (x) => h('strong', {}, PLAN[x.kind].name)], ['Ayrıntı', 0, (x) => [what(x), span(x)].filter(Boolean).join(', ')], ['Sonuç', 0, (x) => [chip(...RESULT[x.state]), x.info && h('small', {}, x.info)]], ['Kuran', 0, (x) => x.by]])),
    ];
  },
};
