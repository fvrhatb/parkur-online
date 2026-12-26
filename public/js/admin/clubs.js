// Kulüpler.
import { COLORS } from '/shared/constants.js';
import { h, get, ask, askAct, act, setting, card, btn, chip, table, row, toggle, field, userLink, can, n, when, page } from './core.js';

export const clubs = { q: '' };
export default {
  title: 'Kulüpler',
  async draw() {
    const [{ cfg }, rows] = await Promise.all([get('/overview'), get('/clubs?q=' + encodeURIComponent(clubs.q))]);
    const i = h('input', { type: 'search', value: clubs.q, placeholder: 'Kulüp adı ya da kısaltması', 'aria-label': 'Kulüp ara' });
    const rename = async (c) => {
      const name = h('input', { type: 'text', maxLength: 18, value: c.name, required: true }), tag = h('input', { type: 'text', maxLength: 4, value: c.tag, required: true });
      if (await ask({ title: `[${c.tag}] ${c.name}`, node: h('div', { className: 'pair' }, field('Ad', name), field('Kısaltma', tag)), ok: 'Kaydet' })) act('clubRename', null, { id: c.id, name: name.value, tag: tag.value });
    };
    return [
      can('clubs') && card(null, row('Kulüp özelliği', 'Kapatınca kulüp penceresi ve isimlerdeki kısaltma gizlenir, tur sayılmaz. Kulüpler silinmez.', toggle(cfg.clubs.on, 'Kulüp özelliği', (on) => setting('clubs', { on })))),
      h('form', { className: 'glass card inline', onsubmit: (e) => { e.preventDefault(); clubs.q = i.value.trim(); page.render(); } }, i, h('button', { className: 'btn small buy' }, 'Ara')),
      table(rows, [['Kulüp', 0, (c) => h('div', { className: 'person' }, h('span', { className: 'club', style: `--c:${COLORS[c.color]}` }, c.tag), h('strong', {}, c.name), c.reports > 0 && chip(`${n(c.reports)} bildirim`, 'bad'))],
        ['Başkan', 0, (c) => (c.leadId ? userLink(c.leadId, c.lead) : '')], ['Üye', 1, (c) => n(c.members)], ['Kuruluş', 'when', (c) => when(c.created)],
        ['', 0, (c) => h('div', { className: 'acts' }, can('nick') && btn('Adını değiştir', () => rename(c)), can('clubs') && btn('Kapat', () => askAct({ title: `${c.name} kapatılsın mı?`, text: 'Kulüp ve haftalık turları silinir, üyeler kulüpsüz kalır. Geri alınamaz.', reason: true, ok: 'Kulübü kapat', bad: true }, 'clubClose', null, { id: c.id }), 'danger'))]],
      'Kulüp bulunamadı.'),
    ];
  },
};
