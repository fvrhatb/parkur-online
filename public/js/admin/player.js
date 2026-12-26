// Tek oyuncunun sayfası: 3D karakteri, hızlı işlemler ve sekmeler.
import { MAPS } from '/shared/maps.js';
import { ITEMS } from '/shared/cosmetics.js';
import { MAX_LEVEL, crownsFor } from '/shared/progression.js';
import { ACHIEVEMENTS, TIER_NAMES } from '/shared/growth.js';
import { TRIAL_MEDALS, trialMedal } from '/shared/trials.js';
import { rankName } from '/shared/league.js';
import { CLUB_ROLES } from '/shared/clubs.js';
import { seasonOf } from '/shared/seasons.js';
import { standee } from '../portrait.js';
import { h, get, me, can, above, act, askAct, btn, card, facts, tabs, table, badge, chip, status, field, num, seg, select, note, itemCard, mapPic, mapName, shopName, userLink, SLOT_TABS, SOURCE, REASON, RESULT, link, empty, go, n, when, ago, secs, tagOf, page } from './core.js';
import { post } from './post.js';
import { logTable, logLines } from './log.js';

const view = { tab: 'genel', slot: 'hat', id: 0 };
const TABS = [['genel', 'Genel'], ['dolap', 'Dolap'], ['sure', 'Süreler'], ['coin', 'Coin'], ['gecmis', 'Geçmiş']];

const quick = (u, name) => {
  const id = u.id, self = me.id === id, out = [], add = (perm, ...b) => { if (can(perm)) out.push(...b); };
  add('eco', btn('Coin', () => {
    const mode = seg([['add', 'Ekle'], ['sub', 'Çıkar'], ['set', 'Ayarla']], 'add', null, 'İşlem'), amount = num('', 0, 10000000);
    askAct({ title: `${name}: coin`, text: `Şu an ${n(u.coins)} coini var.`, node: h('div', { className: 'stack' }, mode, field('Miktar', amount)), reason: true, ok: 'Kaydet' }, 'coins', id, () => ({ mode: mode.value, amount: Number(amount.value) }));
  }, 'buy'), btn('Seviye', () => {
    const kind = seg([['level', 'Seviye'], ['crowns', 'Taç']], 'level', (v) => { lvl.parentNode.hidden = v !== 'level'; crw.parentNode.hidden = v === 'level'; }, 'Neyi değiştir');
    const lvl = select(Array.from({ length: MAX_LEVEL + 1 }, (_, i) => [i, `Seviye ${i} (${i ? crownsFor(i) : 0} taç)`]), Math.min(MAX_LEVEL, u.level + 1)), crw = num(u.crowns, 0, 100000), rew = h('input', { type: 'checkbox', checked: true });
    const a = field('Yeni seviye', lvl), b = field('Yeni taç sayısı', crw); b.hidden = true;
    askAct({ title: `${name}: seviye`, text: `Şu an seviye ${u.level}, ${n(u.crowns)} taç. Düşerse üst seviyelere özel parçalar geri alınır.`, node: h('div', { className: 'stack' }, kind, a, b, h('label', { className: 'check' }, rew, 'Yükselince seviye ödüllerini ver')), reason: true, ok: 'Kaydet' },
      'level', id, () => ({ ...(kind.value === 'level' ? { level: Number(lvl.value) } : { crowns: Number(crw.value) }), rewards: rew.checked }));
  }, 'buy'));
  if (u.nick) add('rename', btn('Ad ve etiket', () => {
    const nk = h('input', { type: 'text', value: u.nick, minLength: 3, maxLength: 14, required: true }), tg = h('input', { type: 'text', value: u.tag, pattern: '[0-9]{4}', maxLength: 4, required: true, inputMode: 'numeric', title: '4 rakam' });
    askAct({ title: `${name}: ad ve etiket`, text: 'Yeni ad oyuncunun ekranında hemen görünür.', node: h('div', { className: 'pair' }, field('Takma ad', nk), field('Etiket', tg)), ok: 'Değiştir' }, 'rename', id, () => ({ nick: nk.value.trim(), tag: tg.value }));
  }));
  if (u.nick) add('nick', btn('Adı sıfırla', () => askAct({ title: 'Takma ad sıfırlansın mı?', text: 'Adı "Oyuncu" olur, hemen yenisini seçebilir.', ok: 'Sıfırla' }, 'nick', id)));
  if (u.nick) add('mail', btn('Mektup', () => { post.to = [u]; post.tab = 'write'; go('posta'); }));
  add('reset', btn('Görevleri sıfırla', () => askAct({ title: 'Bugünkü görevler sıfırlansın mı?', text: 'Oyuncu bugünün görevlerini yeniden yapıp ödülünü tekrar alabilir.', ok: 'Sıfırla' }, 'quests', id)));
  if (u.status === 'playing') add('room', btn('Odadan at', () => askAct({ title: `${name} odadan atılsın mı?`, ok: 'Odadan at' }, 'kick', id)));
  if (!self) {
    add('warn', btn('Uyar', () => askAct({ title: `${name}: uyarı`, text: 'Yazdığını oyuncu görür ve "Okudum" demeden kapatamaz. Çevrimdışıysa girişte görür.', reason: true, ok: 'Uyarıyı gönder' }, 'warn', id)));
    add('warn', btn(u.voice ? 'Sesini aç' : 'Sesini durdur', () => {
      if (u.voice) { askAct({ title: `${name} yeniden konuşabilsin mi?`, text: `Ses ${when(u.voice)} tarihine kadar durdurulmuş.`, ok: 'Sesini aç' }, 'voice', id, { hours: 0 }); return; }
      const dur = select([[1, '1 saat'], [24, '1 gün'], [168, '7 gün'], [720, '30 gün']], 24);
      askAct({ title: `${name}: sesli sohbeti durdur`, text: 'Oyuncu bu süre boyunca kimseyle sesli konuşamaz ve sebebi görür. Oyunu oynamaya devam eder. Ses kaydı tutulmadığı için şikâyetleri doğrulayamazsın, dikkatli karar ver.', node: field('Süre', dur), reason: true, ok: 'Durdur', bad: true }, 'voice', id, () => ({ hours: Number(dur.value) }));
    }));
    if (u.ban) add('ban', btn('Yasağı kaldır', () => askAct({ title: 'Yasak kaldırılsın mı?', ok: 'Kaldır' }, 'unban', id)));
    add('ban', btn(u.ban ? 'Yasağı değiştir' : 'Yasakla', () => {
      const dur = select([[1, '1 saat'], [24, '1 gün'], [168, '7 gün'], ...(can('banLong') ? [[720, '30 gün'], [0, 'Kalıcı']] : [])], 24);
      askAct({ title: `${name} yasaklansın mı?`, text: 'Sebebi oyuncu da görür. Yasaklı kişi üyeliğini kullanamaz ama misafir olarak oynayabilir.', node: field('Süre', dur), reason: true, ok: 'Yasakla', bad: true }, 'ban', id, () => ({ hours: Number(dur.value) }));
    }, 'danger'));
    if (me.role === 'owner') out.push(btn('Hesabı sil', async () => { if (await askAct({ title: `${name} tamamen silinsin mi?`, text: 'Coin, taç, parça ve yarış kayıtlarının hepsi silinir. Geri alınamaz.', reason: true, confirm: 'SİL', ok: 'Hesabı sil', bad: true }, 'delete', id, null, { redraw: false })) go('oyuncular'); }, 'danger'));
  }
  return out;
};

/** Yalnızca yetkililerin gördüğü notlar. */
function notes(u) {
  const t = h('textarea', { maxLength: 400, minLength: 3, required: true, placeholder: 'Yalnızca yetkililer görür', 'aria-label': 'Yetkili notu' });
  return card('Yetkili notları',
    u.notes.map((x) => h('div', { className: 'memo' }, h('p', {}, x.text), h('small', {}, `${x.nick ? tagOf(x) : 'Silinmiş hesap'}, ${when(x.created_at)}`), (x.by_id === me.id || me.role === 'owner') && link('Sil', () => askAct({ title: 'Not silinsin mi?', ok: 'Sil', bad: true }, 'noteDelete', u.id, { id: x.id })))),
    (above(u) || me.role === 'owner') && h('form', { className: 'stack', onsubmit: (e) => { e.preventDefault(); act('note', u.id, { text: t.value }); } }, t, h('button', { className: 'btn small' }, 'Not ekle')));
}

const BODY = {
  genel: (u) => [
    h('div', { className: 'cols' },
      card('Oyun', facts([['Oynadığı tur', n(u.stats.races)], ['Geçtiği tur', n(u.stats.finishes)], ['Kazandığı şov', n(u.stats.wins)], ['Finalde ilk üç', n(u.stats.podiums)]])),
      card('İlerleme', facts([['Günlük seri', u.streak ? `${u.streak} gün` : 'Yok'], ['Lig', u.league ? `${rankName(u.league.rank)}, ${n(u.league.points)} puan` : 'Dereceli oynamadı'], ['Kulüp', u.club ? `[${u.club.tag}] ${u.club.name}, ${CLUB_ROLES[u.club.role].toLocaleLowerCase('tr')}` : 'Yok'],
        ...u.seasons.map((s) => [`${seasonOf(s.season)?.name || s.season} sezonu`, `${n(s.points)} puan`])])),
      card('Hesap', facts([['Üyelik', when(u.created)], ['Son giriş', ago(u.seen)], ['Arkadaş', n(u.friends)], ['Parça', n(u.items.length)]]))),
    card('Başarımlar', h('div', { className: 'cells ach' }, ACHIEVEMENTS.map((a) => { const got = u.achievements[a.id] || 0, t = a.goals.filter((g) => got >= g).length, next = a.goals[t]; return h('div', { className: 'achv t' + t }, h('strong', {}, a.name), h('small', {}, next ? `${n(got)} / ${n(next)}` : 'Tamam'), h('small', {}, t ? TIER_NAMES[t - 1] : 'Henüz yok')); }))),
  ],
  dolap: (u, eco) => {
    const list = ITEMS.filter((i) => i.slot === view.slot && !i.rank), has = (i) => u.items.includes(i.id);
    return [card(null, tabs(SLOT_TABS.map(([k, t]) => [k, `${t} ${ITEMS.filter((i) => i.slot === k && !i.rank && has(i)).length}`]), view.slot, (v) => { view.slot = v; page.render(); }),
      h('div', { className: 'grid shelf' }, [...list].sort((a, b) => has(b) - has(a)).map((i) => itemCard(i.id, u.look[view.slot] === i.id ? 'Üstünde' : has(i) ? 'Var' : 'Yok', has(i) ? 'own' : 'miss',
        can('item') && eco && btn(has(i) ? 'Geri al' : 'Ver', () => askAct({ title: `${i.name} ${has(i) ? 'geri alınsın' : 'verilsin'} mi?`, reason: true, ok: has(i) ? 'Geri al' : 'Ver', bad: has(i) }, 'item', u.id, { item: i.id, give: !has(i) }), has(i) ? '' : 'buy')))))];
  },
  sure: (u, eco) => [['Şovdaki en iyi süreler', u.bests, false, 'Hileli süreleri sıralamadan kaldırmak içindir.'], ['Süre yarışı rekorları', u.trials, true, 'Süre ve hayaleti kalkar. Verilen madalya coini geri alınmaz.']].map(([t, data, trial, text]) => {
    const maps = MAPS.filter((m) => data[m.id]);
    return card(t, maps.length ? h('div', { className: 'mtimes' }, maps.map((m) => h('div', { className: 'mtime' }, mapPic(m.id), h('div', {}, h('strong', {}, m.name), h('small', {}, secs(data[m.id]), trial && trialMedal(m.id, data[m.id]) ? `, ${TRIAL_MEDALS[trialMedal(m.id, data[m.id]) - 1].toLocaleLowerCase('tr')}` : '')),
      can('reset') && eco && btn('Sil', () => askAct({ title: `${m.name} süresi silinsin mi?`, text, reason: true, ok: 'Sil', bad: true }, 'best', u.id, trial ? { map: m.id, trial: true } : { map: m.id }), 'danger')))) : empty('Kayıtlı süresi yok.'));
  }),
  coin: (u) => [card('Son 30 coin hareketi', table(u.wallet, [['Zaman', 'when', (w) => when(w.created_at)], ['Kaynak', 0, (w) => (SOURCE[w.source] || w.source) + (w.source === 'shop' ? `: ${shopName(w.ref)}` : '')], ['Miktar', 1, (w) => h('strong', { className: w.delta > 0 ? 'plus' : 'minus' }, (w.delta > 0 ? '+' : '') + n(w.delta))]], 'Hareket yok.'))],
  gecmis: async (u) => [
    h('div', { className: 'cols' },
      card('Ceza geçmişi', u.record.length ? h('div', { className: 'lines' }, logLines(u.record)) : empty('Uyarı ya da yasak almamış.'),
        u.warnings.some((w) => !w.read_at) && h('p', { className: 'sub' }, `${u.warnings.filter((w) => !w.read_at).length} uyarıyı henüz okumadı.`)),
      u.notes && notes(u)),
    u.reports && card('Hakkındaki şikâyetler', table(u.reports, [['Zaman', 'when', (r) => when(r.created_at)], ['Sebep', 0, (r) => REASON[r.reason]], ['Bildiren', 0, (r) => r.reporter_name || 'Silinmiş hesap'], ['Harita', 0, (r) => mapName(r.map_id)], ['Sonuç', 0, (r) => (r.status === 'open' ? chip('Bekliyor') : r.result ? chip(RESULT[r.result], r.result === 'right' ? 'bad' : 'dim') : 'Kapandı')]], 'Hiç şikâyet edilmemiş.')),
    card('Son 20 tur', table(u.races, [['Zaman', 'when', (r) => when(r.created_at)], ['Harita', 0, (r) => mapName(r.map_id)], ['Sıra', 1, (r) => `${r.place}/${r.racers}`], ['Sonuç', 0, (r) => (r.crowns ? chip('Kazandı', 'ok') : r.qualified === null ? '' : r.qualified ? 'Geçti' : 'Elendi')], ['Süre', 1, (r) => secs(r.time_ms)], ['Coin', 1, (r) => n(r.coins)]], 'Hiç tur oynamamış.')),
    can('log') && card('Bu oyuncuya yapılan bütün işlemler', logTable(await get('/log?target=' + u.id), false)),
  ],
};

export default {
  parent: 'oyuncular', extra: [],
  async draw(id) {
    const u = await get('/users/' + id), self = me.id === u.id, ok = above(u), name = tagOf(u);
    if (view.id !== id) Object.assign(view, { id, tab: 'genel', slot: 'hat' });
    const cv = h('canvas', { role: 'img', 'aria-label': `${name} karakteri` });
    const body = await BODY[view.tab](u, ok);
    queueMicrotask(() => requestAnimationFrame(() => { if (cv.isConnected) standee(cv, { color: u.color, look: u.look }); }));
    return [
      h('div', { className: 'glass card hero' },
        h('div', { className: 'stage' }, cv),
        h('div', { className: 'info' },
          h('div', { className: 'names' }, h('h1', {}, u.nick || 'Adsız oyuncu', u.nick && h('small', {}, '#' + u.tag)), h('div', { className: 'chips' }, badge(u.role), status(u.status), u.club && chip(`[${u.club.tag}] ${u.club.name}`), u.banned && chip('Yasaklı', 'bad'))),
          h('div', { className: 'quad' }, [[n(u.level), 'seviye'], [n(u.crowns), 'taç'], [n(u.coins), 'coin'], [n(u.stats.wins), 'şov kazandı']].map(([v, t]) => h('p', {}, h('strong', {}, v), t))),
          u.ban && note(`Yasaklı: ${u.ban.reason} (${u.ban.until ? when(u.ban.until) + ' tarihine kadar' : 'kalıcı'})`, 'bad'),
          ok ? h('div', { className: 'acts quick' }, quick(u, name)) : h('p', { className: 'sub' }, self ? 'Kendi hesabında değişiklik yapamazsın.' : 'Bu kişi seninle aynı ya da daha yüksek yetkide, değişiklik yapamazsın.'))),
      tabs(TABS, view.tab, (v) => { view.tab = v; page.render(); }),
      ...body,
    ];
  },
};
