// Posta ve kodlar: mektup, hediye, promosyon kodu, duyuru ve haber kutusu.
import { ITEMS, ITEM, SLOTS } from '/shared/cosmetics.js';
import { h, get, act, ask, askAct, setting, card, btn, chip, field, num, seg, select, tabs, table, bean, empty, can, page, n, when, tagOf } from './core.js';
import { announce } from './home.js';

/** Yazılan mektup, sekme değişse de durur. */
export const post = { tab: '', to: [], all: false, title: '', body: '', coins: 0, item: '', days: 30 };
const STATE = { live: ['Açık', 'ok'], revoked: ['Geri çekildi', 'dim'], expired: ['Süresi doldu', 'dim'], closed: ['Kapatıldı', 'dim'], full: ['Hakkı bitti', 'dim'] };
export const itemSelect = (value, fn) => { const s = h('select', { onchange: () => fn(s.value) }, h('option', { value: '' }, 'Yok'), [...Object.entries(SLOTS), ['emote', 'İfade']].map(([k, t]) => h('optgroup', { label: t }, ITEMS.filter((i) => i.slot === k && !i.rank).map((i) => h('option', { value: i.id, selected: i.id === value }, i.name))))); return s; };
const giftText = (x) => [x.coins > 0 && `${n(x.coins)} coin`, x.item && ITEM[x.item]?.name].filter(Boolean).join(' + ') || 'Yok';

async function write() {
  const { users: total } = await get('/overview'), D = post, canGift = can('gift'), coin = canGift || can('eco'), item = canGift || can('item');
  if (!canGift) D.all = false;
  const people = h('div', { className: 'words' }), found = h('div', { className: 'pick' }), sum = h('p', { role: 'status', className: 'sum' });
  const q = h('input', { type: 'search', placeholder: 'Takma ad yaz ve seç', 'aria-label': 'Kişi ara' });
  const count = () => (D.all ? total : D.to.length);
  const draw = () => {
    people.replaceChildren(...D.to.map((u) => h('button', { type: 'button', 'aria-label': `${tagOf(u)} kişisini çıkar`, onclick: () => { D.to = D.to.filter((x) => x.id !== u.id); draw(); } }, tagOf(u))));
    sum.textContent = !count() ? 'Henüz kimse seçilmedi.' : `${n(count())} kişiye gidecek.${D.coins > 0 ? ` En çok ${n(count() * D.coins)} coin dağıtılır.` : ''}`;
  };
  let t, turn = 0;
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(async () => {
    const mine = ++turn, v = q.value.trim();
    if (v.length < 2) return found.replaceChildren();
    const { rows } = await get('/users?' + new URLSearchParams({ q: v })).catch(() => ({ rows: [] }));
    if (mine === turn) found.replaceChildren(...(rows.length ? rows.filter((u) => u.nick).slice(0, 8).map((u) => h('button', { type: 'button', onclick: () => { if (!D.to.some((x) => x.id === u.id)) D.to.push(u); q.value = ''; found.replaceChildren(); draw(); q.focus(); } }, bean(u.color), tagOf(u))) : [empty('Sonuç yok.')]));
  }, 220); });
  const list = h('div', { className: 'stack' }, q, found, people), title = h('input', { type: 'text', minLength: 3, maxLength: 60, required: true, value: D.title, oninput: () => { D.title = title.value; } });
  const body = h('textarea', { minLength: 3, maxLength: 600, required: true, value: D.body, oninput: () => { D.body = body.value; } });
  const coins = num(D.coins, 0, 100000, { oninput: () => { D.coins = Number(coins.value); draw(); } }), days = select([[7, '7 gün'], [14, '14 gün'], [30, '30 gün'], [90, '90 gün']], D.days, { onchange: () => { D.days = Number(days.value); } });
  list.hidden = D.all; draw();
  return [h('form', { className: 'glass card letterform', onsubmit: async (e) => {
    e.preventDefault();
    if (!count()) return q.focus();
    const gift = giftText(D);
    if (!await ask({ title: `${n(count())} kişiye gönderilsin mi?`, text: `"${D.title}"${gift === 'Yok' ? '' : `. Kişi başı hediye: ${gift}${D.coins > 0 ? `, toplam en çok ${n(count() * D.coins)} coin` : ''}`}.`, ok: 'Gönder' })) return;
    const sent = { to: D.all ? 'all' : D.to.map((u) => u.id), title: D.title, body: D.body, coins: D.coins, item: D.item || null, days: D.days };
    if (await act('mail', null, sent, null, { done: 'Mektup gönderildi', redraw: false })) { Object.assign(D, { to: [], title: '', body: '', coins: 0, item: '', tab: 'sent' }); page.render(); }
  } },
  canGift && seg([[false, 'Seçtiğim kişiler'], [true, 'Bütün üyeler']], D.all, (v) => { D.all = v; list.hidden = v; draw(); }, 'Kime'), list,
  field('Başlık', title), field('Mektup', body),
  (coin || item) && h('div', { className: 'cells' }, coin && field('Hediye coin (kişi başı)', coins), item && field('Hediye parça', itemSelect(D.item, (v) => { D.item = v; })), field('Ne kadar dursun', days)),
  sum, h('div', { className: 'acts' }, h('button', { className: 'btn buy' }, 'Gönder')))];
}
const sent = async () => [table(await get('/mails'), [
  ['Gönderildi', 'when', (m) => when(m.created_at)], ['Başlık', 0, (m) => h('strong', {}, m.title)], ['Kime', 0, (m) => m.who || (m.audience === 'all' ? `Bütün üyeler (${n(m.people)})` : `${n(m.people)} kişi`)], ['Hediye', 0, giftText],
  ['Okuyan', 1, (m) => n(m.seen)], ['Alan', 1, (m) => (m.coins || m.item ? n(m.claimed) : '')], ['Gönderen', 0, (m) => (m.by_nick ? tagOf({ nick: m.by_nick, tag: m.by_tag }) : 'Silinmiş hesap')], ['Durum', 0, (m) => chip(...STATE[m.state])],
  ['', 0, (m) => m.state === 'live' && btn('Geri çek', () => askAct({ title: `"${m.title}" geri çekilsin mi?`, text: 'Hediyesini alanlarda kalır, almayanlar artık göremez.', ok: 'Geri çek', bad: true }, 'mailRevoke', null, { id: m.id }), 'danger')],
], 'Henüz mektup gönderilmedi.')];

async function codes() {
  const code = h('input', { type: 'text', maxLength: 16, pattern: '[A-Za-z0-9]{4,16}', placeholder: 'Boş bırakırsan rastgele olur', title: '4 ile 16 arası İngilizce harf ve rakam' }), coins = num(100, 0, 100000), max = num(100, 1, 100000), days = num(7, 1, 365);
  let item = '';
  return [
    card('Yeni kod', h('p', { className: 'sub' }, 'Oyuncu kodu Posta kutusuna yazar. Her üye bir kez kullanabilir.'),
      h('form', { onsubmit: async (e) => {
        e.preventDefault();
        const p = { code: code.value.trim() || null, coins: Number(coins.value), item: item || null, max: Number(max.value), days: Number(days.value) };
        if (!await ask({ title: 'Kod oluşturulsun mu?', text: `Kişi başı ${giftText(p)}, en çok ${n(p.max)} kişi.${p.coins ? ` Toplam en çok ${n(p.coins * p.max)} coin.` : ''}`, ok: 'Oluştur' })) return;
        const r = await act('codeCreate', null, p, null, { done: 'Kod hazır' });
        if (r?.code) ask({ title: r.code, text: 'Kod hazır. Listeden her zaman bakabilirsin.', ok: 'Kopyala' }).then((ok) => ok && navigator.clipboard?.writeText(r.code));
      } }, h('div', { className: 'cells' }, field('Kod', code), field('Coin', coins), field('Parça', itemSelect('', (v) => { item = v; })), field('En çok kaç kişi', max), field('Kaç gün geçerli', days)),
      h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, 'Kodu oluştur')))),
    table(await get('/codes'), [['Kod', 0, (c) => h('strong', { className: 'codeword' }, c.code)], ['Hediye', 0, giftText], ['Kullanan', 1, (c) => `${n(c.used)} / ${n(c.max_uses)}`], ['Son gün', 'when', (c) => when(c.expires_at)], ['Durum', 0, (c) => chip(...STATE[c.state])],
      ['', 0, (c) => c.state === 'live' && btn('Kapat', () => askAct({ title: `${c.code} kapatılsın mı?`, text: 'Kullananlarda hediye kalır, yeni kimse kullanamaz.', ok: 'Kodu kapat', bad: true }, 'codeClose', null, { id: c.id }), 'danger')]], 'Henüz kod yok.'),
  ];
}
async function news() {
  const { cfg } = await get('/overview'), on = cfg.news.until > Date.now(), t = h('input', { type: 'text', minLength: 3, maxLength: 200, required: true, value: on ? cfg.news.text : '', placeholder: 'Örnek: Kış sezonu başladı, ödüllere göz at' }), d = select([[1, '1 gün'], [3, '3 gün'], [7, '7 gün'], [30, '30 gün']], 7);
  const wn = cfg.whatsnew, wt = h('input', { type: 'text', maxLength: 60, required: true, value: wn.title, placeholder: 'Örnek: Kış güncellemesi' }), wb = h('textarea', { maxLength: 900, required: true, value: wn.text, placeholder: 'Yeni harita: Buz Sarayı\nMağazaya 12 parça eklendi' });
  return [
    card('Anlık duyuru', h('p', { className: 'sub' }, 'Şu an oyunda olan herkesin ekranında 15 saniye durur.'), announce()),
    card('Yenilikler', h('p', { className: 'sub' }, `${wn.id ? `Son yayın: ${when(wn.id)}. ` : ''}Herkes oyuna girince bir kez görür; ilk kez gelenlere gösterilmez. Her satır bir madde olur.`),
      h('form', { onsubmit: (e) => { e.preventDefault(); setting('whatsnew', { title: wt.value, text: wb.value }); } }, field('Başlık', wt), field('Maddeler', wb),
        h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, wn.id ? 'Yeniden yayınla' : 'Yayınla'), wn.id > 0 && btn('Kaldır', () => setting('whatsnew', { title: '', text: '' }), 'danger')))),
    card('Haber kutusu', h('p', { className: 'sub' }, on ? `Ana ekranda görünüyor, ${when(cfg.news.until)} tarihinde kalkar.` : 'Ana ekranda, seçtiğin tarihe kadar durur.'),
      h('form', { className: 'inline', onsubmit: (e) => { e.preventDefault(); setting('news', { text: t.value, until: Date.now() + d.value * 86400e3 }); } }, field('Haber', t), field('Süre', d), h('button', { className: 'btn small buy' }, on ? 'Güncelle' : 'Yayınla'), on && btn('Kaldır', () => setting('news', { text: '', until: 0 }), 'danger'))),
  ];
}
const TABS = { write: ['Mektup yaz', 'mail', write], sent: ['Gönderilenler', 'mail', sent], codes: ['Promosyon kodları', 'gift', codes], news: ['Duyuru ve haber', 'say', news] };
export default {
  title: 'Posta ve kodlar',
  async draw() {
    const mine = Object.entries(TABS).filter(([, [, perm]]) => can(perm) || (perm === 'mail' && can('gift')));
    if (!mine.some(([k]) => k === post.tab)) post.tab = mine[0][0];
    return [tabs(mine.map(([k, [t]]) => [k, t]), post.tab, (v) => { post.tab = v; page.render(); }), ...await TABS[post.tab][2]()];
  },
};
