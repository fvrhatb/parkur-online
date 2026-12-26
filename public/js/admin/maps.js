// Haritalar ve kurallar.
import { MAPS, KIND_NAMES, TWISTS, twistsFor, RULES, weeklyRule } from '/shared/maps.js';
import { h, get, can, setting, card, row, toggle, chip, mapPic, seg, field, num, resetBtn } from './core.js';

const LEVEL = { 1: 'Kolay', 2: 'Orta', 3: 'Zor' }, RATE = [['low', 'Az'], ['normal', 'Normal'], ['high', 'Çok']];
const pct = (a, b) => `%${Math.round((a / b) * 100)}`;
export default {
  title: 'Haritalar ve kurallar',
  async draw() {
    const [{ cfg }, played] = await Promise.all([get('/overview'), get('/maps')]), off = (m) => cfg.mapsOff.includes(m.id), tw = cfg.twists;
    const use = (m) => { const s = played[m.id], all = s ? s.play + s.quit : 0; return all ? `${pct(s.pass, all)} geçti, ${pct(s.quit, all)} bıraktı` : 'Henüz oynanmadı'; };
    const bots = num(cfg.rules.bots, 0, 60), secs = num(cfg.rules.raceSec, 60, 240);
    const wk = cfg.weekly, pickRule = h('select', { ariaLabel: 'Haftanın modu', onchange: (e) => setting('weekly', { ...wk, pick: e.target.value }) }, [['', 'Kendiliğinden değişsin'], ...Object.entries(RULES).map(([k, r]) => [k, `${r.icon} ${r.name}`])].map(([v, t]) => new Option(t, v, false, v === wk.pick)));
    const twists = (o) => setting('twists', { on: tw.on, off: tw.off || [], ...o });
    return [
      h('p', { className: 'lead' }, 'Değişiklikler bir sonraki turdan itibaren geçerli olur. En az bir yarış ve bir final açık kalmalı. Oranlar son 30 günündür.'),
      h('div', { className: 'acts' }, resetBtn('mapsOff', cfg, 'Bütün haritaları aç'), resetBtn('mapRate', cfg, 'Bütün sıklıkları normale döndür')),
      ...Object.entries(KIND_NAMES).map(([kind, t]) => { const list = MAPS.filter((m) => m.kind === kind); return card(`${t} (${list.filter((m) => !off(m)).length}/${list.length} açık)`, h('div', { className: 'mcards' }, list.map((m) => h('article', { className: 'mcard' + (off(m) ? ' off' : '') },
        h('div', { className: 'cover' }, mapPic(m.id, 'pic'), kind === 'race' && chip(LEVEL[m.level], 'l' + m.level)),
        h('div', { className: 'line' }, h('div', {}, h('strong', {}, m.name), h('small', {}, use(m))), toggle(!off(m), `${m.name} haritası`, (on) => setting('mapsOff', on ? cfg.mapsOff.filter((x) => x !== m.id) : [...cfg.mapsOff, m.id]))),
        h('div', { className: 'rate' }, h('small', {}, 'Çıkma sıklığı'), seg(RATE, cfg.mapRate[m.id] || 'normal', (v) => setting('mapRate', { ...cfg.mapRate, [m.id]: v }), `${m.name} çıkma sıklığı`)))))); }),
      card('Tur sürprizleri', row('Bütün sürprizler', 'Şovun ilk turu dışında bazı turlarda gelir. Dereceli ve turnuvada hiç gelmez.', toggle(tw.on, 'Tur sürprizleri', (on) => twists({ on }))),
        tw.on && Object.entries(TWISTS).map(([id, x]) => row(`${x.icon} ${x.name}`, `${MAPS.filter((m) => twistsFor(m).includes(id)).length} haritada gelebilir`, toggle(!tw.off?.includes(id), `${x.name} sürprizi`, (on) => twists({ off: on ? tw.off.filter((k) => k !== id) : [...(tw.off || []), id] }))))),
      card('Lobi alanı', row('Oda dolarken oyun alanı', 'Top sahası, trambolin ve kule. Kapatınca oyuncular sıradaki haritanın başlangıcında bekler. Açık odalarda bir sonraki lobide geçerli olur.', toggle(cfg.yard.on, 'Lobi alanı', (on) => setting('yard', { on })))),
      can('clubs') && card('Sesli sohbet', row('Oyuncular sesli konuşabilsin', 'Yalnızca arkadaş grubu, takım ve özel oda. Kapatınca süren konuşmalar da hemen kesilir.', toggle(cfg.voice.on, 'Sesli sohbet', (on) => setting('voice', { on })))),
      card('Haftalık özel mod', row('Ana ekranda göster', wk.on ? `Bu hafta: ${RULES[weeklyRule(cfg, Date.now())].name}. ${RULES[weeklyRule(cfg, Date.now())].text}.` : 'Kapalı, kimse göremez.', toggle(wk.on, 'Haftalık özel mod', (on) => setting('weekly', { ...wk, on }))),
        wk.on && row('Hangi mod', 'Kendiliğinden seçilirse her pazartesi 00.00\'da sıradaki gelir. Elle seçersen sen değiştirene kadar kalır.', pickRule)),
      card('Saklambaç', row('Saklambaç modu', 'Kapatınca ana ekranda ve odalarda seçilemez, süren oyun tamamlanır.', toggle(cfg.hide.on, 'Saklambaç modu', (on) => setting('hide', { on })))),
      card('Patron savaşı', row('Patron savaşı modu', 'Kapatınca ana ekranda ve odalarda seçilemez, süren savaş tamamlanır.', toggle(cfg.boss.on, 'Patron savaşı modu', (on) => setting('boss', { on })))),
      card('Mini oyunlar', row('Mini oyun gecesi', 'Kapatınca ana ekranda ve odalarda seçilemez, süren gece tamamlanır.', toggle(cfg.night.on, 'Mini oyun gecesi', (on) => setting('night', { on })))),
      card('Takım şovu', ...[['duo', 'İkili şov', 'İki kişilik takımlar.'], ['quad', 'Dörtlü şov', 'Dört kişilik takımlar.']].map(([k, t, text]) => row(t, `${text} Kapatınca Hızlı oyna'da ve odalarda seçilemez, süren şov tamamlanır.`, toggle(cfg.squads[k], t, (on) => setting('squads', { ...cfg.squads, [k]: on }))))),
      card('Oyun kuralları', h('form', { onsubmit: (e) => { e.preventDefault(); setting('rules', { bots: Number(bots.value), raceSec: Number(secs.value) }); } },
        h('div', { className: 'cells' }, field('Sunucudaki en çok bot', bots, '0 yazarsan hiç bot gelmez. Barındırmanın kendi sınırı daha düşükse o geçerlidir.'), field('Yarış turunun süresi (saniye)', secs, 'Meydan ve takım haritalarının süresi değişmez. Dereceli ve turnuvada hep 120 saniyedir.')),
        h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, 'Kaydet'), resetBtn('rules', cfg)))),
    ];
  },
};
