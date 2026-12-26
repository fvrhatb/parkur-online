// Denetim: şikâyetler, şüpheliler ve kelime süzgeci.
import { h, get, act, ask, askAct, setting, card, btn, chip, field, seg, tabs, table, tags, person, userLink, can, above, go, empty, note, page, toast, n, when, secs, mapName, REASON, RESULT } from './core.js';
import { clubs } from './clubs.js';

export const view = { tab: '' };
const RES = [['right', 'Haklı'], ['wrong', 'Haksız'], ['weak', 'Yetersiz']];

async function open() {
  const groups = new Map();
  for (const r of await get('/reports')) { const k = r.target_id || (r.club_id ? 'k' + r.club_id : 'g' + r.id); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  if (!groups.size) return [card(null, empty('Bekleyen şikâyet yok.'))];
  const close = async (r) => {
    const res = seg(RES, 'right', null, 'Sonuç');
    if (await ask({ title: `${r.target_name}: sonuç`, text: 'Bu kişi hakkındaki bütün açık şikâyetler kapanır. Yetersiz: karar verecek bilgi yok.', node: res, ok: 'Kapat' })) act('report', null, { id: r.id, result: res.value });
  };
  return [h('p', { className: 'lead' }, 'Hakkında en çok bildirim olan en üstte. Karar vermeden önce oyuncunun sayfasına ve odasına bak.'), ...[...groups.values()].map((list) => {
    const r = list[0], ok = r.target_id && above({ id: r.target_id, role: r.role });
    return card(h('header', { className: 'chead' }, h('h2', {}, r.target_id ? userLink(r.target_id, r.nick ? `${r.nick}#${r.tag}` : r.target_name) : r.target_name),
      h('div', { className: 'chips' }, chip(`${n(r.club_id ? list.length : r.total)} bildirim`, 'bad'), tags(r), r.live && chip('Odası açık', 'ok'))),
    table(list, [['Zaman', 'when', (x) => when(x.created_at)], ['Sebep', 0, (x) => h('strong', {}, REASON[x.reason])], ['Bildiren', 0, (x) => (x.reporter_id ? userLink(x.reporter_id, x.reporter_name) : x.reporter_name || 'Silinmiş hesap')],
      ['Oda ve harita', 0, (x) => (x.club_id ? '' : `${x.room_code}, ${mapName(x.map_id)}`)], ['Sunucunun gördüğü', 0, (x) => x.info || '']]),
    list.some((x) => x.reason === 'voice') && note('Sesli sohbet kaydedilmez. Ses şikâyetini dinleyerek doğrulayamazsın; farklı kişilerden gelen bildirimlere bak.'),
    h('div', { className: 'acts' }, btn('Sonuçlandır', () => close(r), 'buy'),
      r.club_id && btn('Kulübe git', () => { clubs.q = r.target_name.replace(/^\[.*?\] /, ''); go('kulupler'); }),
      ok && can('warn') && btn('Uyar', () => askAct({ title: `${r.target_name}: uyarı`, text: 'Yazdığını oyuncu görür.', reason: true, ok: 'Uyarıyı gönder' }, 'warn', r.target_id)),
      ok && r.nick && can('nick') && btn('Adı sıfırla', () => askAct({ title: `${r.nick} adı sıfırlansın mı?`, ok: 'Sıfırla' }, 'nick', r.target_id)),
      ok && !r.banned && can('ban') && btn('24 saat yasakla', () => askAct({ title: `${r.nick || 'Oyuncu'} 24 saat yasaklansın mı?`, reason: true, ok: 'Yasakla', bad: true }, 'ban', r.target_id, { hours: 24 }), 'danger')));
  })];
}
const closed = async () => [table(await get('/reports?state=done'), [
  ['Kapandı', 'when', (r) => when(r.handled_at)], ['Hakkında', 0, (r) => (r.target_id ? userLink(r.target_id, r.target_name) : r.target_name)], ['Sebep', 0, (r) => REASON[r.reason]], ['Bildiren', 0, (r) => r.reporter_name || 'Silinmiş hesap'],
  ['Sonuç', 0, (r) => (r.result ? chip(RESULT[r.result], r.result === 'right' ? 'bad' : 'dim') : 'Kapandı')], ['Kapatan', 0, (r) => (r.by_nick ? `${r.by_nick}#${r.by_tag}` : 'Silinmiş hesap')],
], 'Kapanmış şikâyet yok.')];

const WHY = {
  time: (x) => `${mapName(x.map)}${x.trial ? ' süre yarışı' : ''}: ${secs(x.time)}. Ortalama ${secs(x.avg)}.`,
  coins: (x) => `${new Date(x.day).toLocaleDateString('tr', { day: 'numeric', month: 'long' })} günü ${n(x.sum)} coin kazandı. Olağan üst sınır ${n(x.usual)}.`,
  fixes: (x) => `Son 7 günde ${n(x.rounds)} turda ${n(x.fixes)} konum düzeltmesi aldı.`,
};
const suspects = async () => {
  const rows = await get('/suspects');
  return [note('Bu liste yalnızca işaret eder. Yavaş bağlantı da konum düzeltmesi yapar, iyi oyuncu da kısa süre yapar. Ceza vermeden önce izle.'),
    table(rows, [['Oyuncu', 0, person], ['Neden', 0, (u) => h('div', {}, u.why.map((w) => h('div', {}, WHY[w.kind](w.info))))], ['Seviye', 1, (u) => u.level], ['Not', 1, (u) => u.notes || '']], 'Şüpheli bir durum yok.')];
};

async function words() {
  const { cfg } = await get('/overview'), W = cfg.words;
  const list = (k, title, text) => {
    const i = h('input', { type: 'text', minLength: 3, maxLength: 20, required: true, placeholder: 'Kelime', 'aria-label': `${title} ekle` });
    return card(`${title} (${W[k].length})`, h('p', { className: 'sub' }, text),
      h('form', { className: 'inline', onsubmit: (e) => { e.preventDefault(); setting('words', { ...W, [k]: [...W[k], i.value] }); } }, i, h('button', { className: 'btn small buy' }, 'Ekle')),
      W[k].length ? h('div', { className: 'words' }, W[k].map((w) => h('button', { type: 'button', 'aria-label': `${w} kelimesini çıkar`, onclick: () => setting('words', { ...W, [k]: W[k].filter((x) => x !== w) }) }, w))) : empty('Henüz kelime eklenmedi.'));
  };
  const name = h('input', { type: 'text', maxLength: 14, required: true, placeholder: 'Denenecek ad', 'aria-label': 'Denenecek ad' }), out = h('p', { role: 'status' });
  return [
    card('Bir adı dene', h('form', { className: 'inline', onsubmit: async (e) => {
      e.preventDefault();
      try { const { result } = await get('/word?name=' + encodeURIComponent(name.value)); out.replaceChildren(result === 'bad' ? chip('Uygunsuz, alınamaz', 'bad') : result === 'reserved' ? chip('Yalnızca yetkililer alabilir') : chip('Uygun, alınabilir', 'ok')); } catch (x) { toast(x.message, true); }
    } }, name, h('button', { className: 'btn small buy' }, 'Dene')), out),
    h('div', { className: 'cols' },
      list('bad', 'Yasaklı kelimeler', 'Oyunun hazır listesine eklenir. Takma ad, misafir adı ve kulüp adında geçerlidir. Var olan adları değiştirmez.'),
      list('ok', 'İzinli kelimeler', 'Süzgece yanlışlıkla takılan zararsız kelimeler.')),
  ];
}

async function problems() {
  const rows = await get('/feedback');
  return [h('p', { className: 'lead' }, 'Oyuncuların Ayarlar bölümünden yazdığı sorunlar. 60 gün saklanır.'), table(rows, [
    ['Zaman', 'when', (f) => when(f.at)], ['Kim', 0, (f) => (f.user_id ? userLink(f.user_id, f.nick ? `${f.nick}#${f.tag}` : 'Takma ad seçmemiş') : 'Misafir')],
    ['Sorun', 0, (f) => [h('div', { className: 'err' }, f.text), f.info && h('small', { className: 'err' }, f.info)]],
    ['Durum', 0, (f) => (f.done_at ? h('div', {}, chip('Çözüldü', 'ok'), h('small', {}, ` ${f.done_by || ''}`)) : btn('Çözüldü', () => act('feedbackDone', null, { id: f.id })))],
  ], 'Bildirilen sorun yok.')];
}

const TABS = { open: ['Bekleyen', 'report', open], done: ['Kapanan', 'report', closed], bug: ['Sorunlar', 'report', problems], sus: ['Şüpheliler', 'report', suspects], words: ['Kelime süzgeci', 'words', words] };
export default {
  title: 'Denetim',
  get every() { return view.tab === 'open' ? 30000 : 0; },
  async draw() {
    const mine = Object.entries(TABS).filter(([, [, perm]]) => can(perm));
    if (!mine.some(([k]) => k === view.tab)) view.tab = mine[0][0];
    return [tabs(mine.map(([k, [t]]) => [k, t]), view.tab, (v) => { view.tab = v; page.render(); }), ...await TABS[view.tab][2]()];
  },
};
