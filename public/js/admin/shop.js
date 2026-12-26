// Mağaza: her parçanın resmi, fiyatı ve satış durumu tek kartta; vitrin, indirim ve en çok satanlar.
import { ITEMS, ITEM, SHOP_SETS } from '/shared/cosmetics.js';
import { showcase, dayKey, setOffer, basePrice, SHOWCASE_N } from '/shared/progression.js';
import { h, get, setting, ask, card, tabs, btn, itemCard, itemPick, toggle, field, num, select, table, resetBtn, shopName, SLOT_TABS, DURS, n, when, page } from './core.js';

const view = { slot: 'vitrin' }, DAYS = [[1, '1 gün'], [3, '3 gün'], [7, '7 gün'], [14, '14 gün'], [30, '30 gün']];
export default {
  title: 'Mağaza',
  async draw() {
    const { cfg } = await get('/overview'), now = Date.now(), hidden = (id) => cfg.hidden.includes(id), pins = cfg.pins.until > now ? cfg.pins.items : [], sale = cfg.sale.until > now ? cfg.sale : null;
    const price = async (id) => {
      const i = num(cfg.prices[id], 1, 1000000);
      if (await ask({ title: `${ITEM[id].name} fiyatı`, text: `Asıl fiyatı ${n(ITEM[id].price)} coin.`, node: field('Yeni fiyat', i), ok: 'Kaydet' })) setting('prices', { ...cfg.prices, [id]: Number(i.value) });
    };
    const pin = async (id) => {
      const d = select(DAYS, 7);
      if (await ask({ title: `${ITEM[id].name} vitrine konsun mu?`, text: `Vitrinde ${SHOWCASE_N} yer var, ${pins.length} tanesi sabit. İlk iki parça %25 indirimli satılır.`, node: field('Ne kadar dursun', d, pins.length ? 'Sabitlenen bütün parçalar için geçerli olur.' : undefined), ok: 'Vitrine koy' })) setting('pins', { items: [...pins, id], until: Date.now() + d.value * 86400e3 });
    };
    const unpin = (id) => { const left = pins.filter((x) => x !== id); setting('pins', { items: left, until: left.length ? cfg.pins.until : 0 }); };
    const cost = (id, now1 = basePrice(id, cfg, now)) => (now1 < cfg.prices[id] ? h('span', {}, h('s', {}, n(cfg.prices[id])), ` ${n(now1)} coin`) : `${n(cfg.prices[id])} coin`);
    const one = (i, small) => itemCard(i.id, small ?? cost(i.id), hidden(i.id) ? 'miss' : '',
      h('div', { className: 'acts' }, btn('Fiyat', () => price(i.id)), !i.tintOf && !hidden(i.id) && (pins.includes(i.id) ? btn('Vitrinden al', () => unpin(i.id)) : pins.length < SHOWCASE_N && btn('Vitrine', () => pin(i.id))),
        toggle(!hidden(i.id), `${i.name} satışta`, (on) => setting('hidden', on ? cfg.hidden.filter((x) => x !== i.id) : [...cfg.hidden, i.id]))));
    const slots = SLOT_TABS.filter(([k]) => ITEMS.some((i) => i.slot === k && i.price));
    const body = {
      vitrin: () => [
        card('Bugünün vitrini', h('p', { className: 'sub' }, `Her gece 00.00'da kendiliğinden değişir. İlk iki parça indirimlidir. ${pins.length ? `${pins.length} parça ${when(cfg.pins.until)} tarihine kadar sabit.` : 'Bir parçayı sabitlemek için kendi sekmesinde Vitrine düğmesine bas.'}`),
          h('div', { className: 'grid shelf' }, showcase(dayKey(now), cfg, now).map((x) => one(ITEM[x.id], cost(x.id, x.price)))), pins.length > 0 && h('div', { className: 'acts' }, resetBtn('pins', cfg, 'Sabitlemeyi kaldır'))),
        saleCard(cfg, sale),
      ],
      paket: () => [card('Karakter paketleri', h('p', { className: 'sub' }, 'Paket fiyatı, parçaların toplamından %25 ucuzdur. Bir parçası satıştan kalkan paket satılmaz.'),
        h('div', { className: 'grid shelf' }, SHOP_SETS.map((s) => { const o = setOffer(s.id, [], cfg, now); return itemCard(s.id, o ? `${n(o.price)} coin` : 'Satışta değil', o ? '' : 'miss'); })))],
      satis: async () => { const rows = await get('/sales'); return [card('En çok satanlar', h('p', { className: 'sub' }, `Son 30 günde ${n(rows.reduce((a, r) => a + r.n, 0))} satış, ${n(rows.reduce((a, r) => a + r.coins, 0))} coin harcandı.`), table(rows.slice(0, 40), [['Parça', 0, (r) => h('strong', {}, shopName(r.id))], ['Satış', 1, (r) => n(r.n)], ['Harcanan coin', 1, (r) => n(r.coins)]], 'Son 30 günde satış yok.'))]; },
    }[view.slot] || (() => [card(null, h('p', { className: 'sub' }, 'Satıştan kalkan parça, onu alanlarda durur.'), h('div', { className: 'grid shelf' }, ITEMS.filter((i) => i.slot === view.slot && i.price).map((i) => one(i))))]);
    return [tabs([['vitrin', 'Vitrin ve indirim'], ['satis', 'En çok satanlar'], ['paket', 'Karakterler'], ...slots], view.slot, (v) => { view.slot = v; page.render(); }), ...await body(),
      h('div', { className: 'acts' }, resetBtn('prices', cfg, 'Bütün fiyatları asıl haline döndür'), resetBtn('hidden', cfg, 'Hepsini satışa aç'))];
  },
};
function saleCard(cfg, sale) {
  const pct = num(sale?.pct || 20, 5, 80), dur = select(DURS, 24), pick = itemPick(sale?.items || [], 'Bütün mağaza');
  return card('Süreli indirim', h('p', { className: 'sub' }, sale ? `%${sale.pct} indirim ${when(sale.until)} tarihine kadar açık: ${sale.items.length ? sale.items.map(shopName).join(', ') : 'bütün mağaza'}.` : 'Seçtiğin parçalar ya da bütün mağaza, süre bitene kadar ucuza satılır. Vitrin indirimiyle toplanmaz, hangisi ucuzsa o geçerli olur.'),
    h('form', { onsubmit: async (e) => { e.preventDefault(); if (await ask({ title: `%${pct.value} indirim başlasın mı?`, text: `${pick.ids.length ? pick.ids.map(shopName).join(', ') : 'Bütün mağaza'}, ${dur.selectedOptions[0].textContent}.`, ok: 'İndirimi başlat' })) setting('sale', { pct: Number(pct.value), items: pick.ids, until: Date.now() + dur.value * 3600e3 }); } },
      h('div', { className: 'cells' }, field('İndirim (yüzde)', pct), field('Süre', dur), pick.node), h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, sale ? 'Yeniden başlat' : 'İndirimi başlat'), sale && btn('İndirimi bitir', () => setting('sale', { pct: 0, items: [], until: 0 }), 'danger'))));
}
