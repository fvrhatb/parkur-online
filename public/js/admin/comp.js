// Dereceli mod ve turnuvalar.
import { ITEMS } from '/shared/cosmetics.js';
import { COMP_MIN, CUP_PLATE_DAYS } from '/shared/league.js';
import { h, get, act, ask, setting, card, btn, chip, field, num, row, select, table, toggle, n, when } from './core.js';

/** Bir sonraki tam saat, tarayıcının yerel saatiyle. */
export const nextHour = () => { const d = new Date(Math.ceil((Date.now() + 60000) / 3600e3) * 3600e3); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export default {
  title: 'Dereceli ve turnuva',
  async draw() {
    const [{ cfg }, cups] = await Promise.all([get('/overview'), get('/cups')]);
    const F = {
      name: h('input', { type: 'text', minLength: 3, maxLength: 40, required: true, placeholder: 'Örnek: Cuma Kupası' }), start: h('input', { type: 'datetime-local', required: true, value: nextHour() }), minutes: num(60, 30, 120), best: num(5, 1, 10),
      first: num(1000, 0, 20000), second: num(600, 0, 20000), third: num(300, 0, 20000), join: num(50, 0, 2000), item: select([['', 'Yok'], ...ITEMS.filter((i) => i.price).map((i) => [i.id, i.name])], ''),
    }, v = (k) => Number(F[k].value);
    const state = (c) => (c.state === 'done' ? chip('Bitti', 'dim') : c.state === 'cancelled' ? chip('İptal', 'bad') : c.startsAt > Date.now() ? chip('Bekliyor') : c.endsAt > Date.now() ? chip('Sürüyor', 'ok') : chip('Sonuçlanıyor'));
    return [
      card(null, row('Dereceli mod', `Şov ${COMP_MIN} üye toplanınca başlar. Kalabalık azken açarsan oyuncular boşuna bekler; önce İstatistik bölümündeki saatlik kalabalığa bak.`, toggle(cfg.ranked.on, 'Dereceli mod', async (on) => {
        if (await ask(on ? { title: 'Dereceli açılsın mı?', text: 'Üyeler ana ekranda Dereceli düğmesini görür.', ok: 'Aç' } : { title: 'Dereceli kapansın mı?', text: 'Bekleyenler ana ekrana döner, süren şovlar biter. Lig puanları durur.', ok: 'Kapat', bad: true })) setting('ranked', { on });
      }))),
      card('Turnuvalar', table(cups, [['Ad', 0, (c) => h('strong', {}, c.name)], ['Başlangıç', 'when', (c) => when(c.startsAt)], ['Bitiş', 'when', (c) => when(c.endsAt)], ['Oyuncu', 1, (c) => n(c.n)], ['Durum', 0, state],
        ['', 0, (c) => c.state === 'open' && btn('İptal et', async () => { if (await ask({ title: `${c.name} iptal edilsin mi?`, text: 'Süren turnuva şovları hemen kapanır ve ödül dağıtılmaz. Geri alınamaz.', ok: 'İptal et', bad: true })) act('cupCancel', null, { id: c.id }); }, 'danger')]], 'Henüz turnuva kurulmadı.')),
      card('Yeni turnuva', h('p', { className: 'sub' }, `Oyuncular süre boyunca katılır, en iyi şovları sayılır. Birinci ayrıca ${CUP_PLATE_DAYS} gün şampiyon plakası takar. Ödüller bitince kendiliğinden dağıtılır.`),
        h('form', { onsubmit: (e) => { e.preventDefault(); act('cupCreate', null, { name: F.name.value, startsAt: new Date(F.start.value).getTime(), minutes: v('minutes'), best: v('best'), prizes: { first: v('first'), second: v('second'), third: v('third'), join: v('join'), item: F.item.value || null } }); } },
          h('div', { className: 'cells' }, field('Ad', F.name), field('Başlangıç', F.start), field('Süre (dakika)', F.minutes, '30 ile 120 arası'), field('Sayılacak en iyi şov', F.best), field('Birinciye coin', F.first), field('İkinciye coin', F.second), field('Üçüncüye coin', F.third), field('Puan alan herkese coin', F.join), field('Birinciye parça', F.item)),
          h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, 'Turnuvayı kur')))),
    ];
  },
};
