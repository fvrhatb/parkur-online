// Sezon.
import { SEASONS, seasonOf } from '/shared/seasons.js';
import { h, get, ask, setting, card, btn, numbers, select, when, itemPic } from './core.js';

export default {
  title: 'Sezon',
  async draw() {
    const { cfg } = await get('/overview'), live = cfg.season.until > Date.now() && seasonOf(cfg.season.id), weeks = select([4, 5, 6, 8, 10].map((w) => [w, `${w} hafta`]), 6, { 'aria-label': 'Süre' }), until = () => Date.now() + weeks.value * 7 * 86400e3;
    return [
      card(live ? `${live.name} sezonu sürüyor` : 'Şu an sezon yok', h('p', { className: 'sub' }, live ? `${when(cfg.season.until)} tarihinde kendiliğinden biter.` : 'Başlatınca oyuncular tur ve görevlerden puan toplar, basamak ödüllerini açar. Hepsi bedava.'),
        h('div', { className: 'acts' }, weeks, live && btn('Bitişi bugünden sayarak değiştir', async () => { if (await ask({ title: 'Sezonun bitişi değişsin mi?', text: `Sezon bugünden ${weeks.value} hafta sonra bitecek. Oyuncuların puanı değişmez.`, ok: 'Değiştir' })) setting('season', { id: live.id, until: until() }); }),
          live && btn('Sezonu bitir', async () => { if (await ask({ title: 'Sezon şimdi bitsin mi?', text: 'Puan kazanma durur. Açılan parçalar oyuncularda kalır. Aynı sezonu yeniden başlatırsan puanlar kaldığı yerden sürer.', ok: 'Bitir', bad: true })) setting('season', { id: '', until: 0 }); }, 'danger'))),
      h('div', { className: 'cols' }, SEASONS.map((s) => card(h('header', { className: 'chead' }, h('h2', {}, s.name), live && live.id === s.id ? h('span', { className: 'chip ok' }, 'Sürüyor') : !live && btn('Başlat', async () => { if (await ask({ title: `${s.name} sezonu başlasın mı?`, text: `${weeks.value} hafta sürecek.`, ok: 'Başlat' })) setting('season', { id: s.id, until: until() }); }, 'buy')),
        h('p', { className: 'sub' }, `${s.steps.length} basamak, ${s.steps.filter((x) => x.item).length} özel parça`), h('div', { className: 'strip' }, s.steps.filter((x) => x.item).map((x) => itemPic(x.item)))))),
      card('Sezon puanları', h('p', { className: 'sub' }, 'Her basamak 100 puandır. Turlardan günde en çok 100, botlu turlardan en çok 30 puan gelir.'), numbers('points', [['round', 'Tur oynama'], ['pass', 'Turu geçme'], ['win', 'Şov kazanma'], ['daily', 'Günlük görev'], ['weekly', 'Haftalık görev']], cfg.points, { max: 1000 })),
    ];
  },
};
