// Yetkililer ve kişiye özel izinleri.
import { PERMS, permsOf, DAILY_GRANT } from '/shared/staff.js';
import { h, api, get, act, ask, askAct, card, btn, chip, select, table, person, badge, field, num, facts, toast, go, n, tagOf, ago, ROLE } from './core.js';

async function edit(u) {
  const boxes = Object.fromEntries(PERMS.map((p) => [p.id, h('input', { type: 'checkbox', checked: u.perms.includes(p.id) })])), limit = num(u.limit, 0, 10000000);
  const set = (list) => { for (const [k, b] of Object.entries(boxes)) b.checked = list.includes(k); };
  const node = h('div', { className: 'stack' },
    h('div', { className: 'perms' }, [...new Set(PERMS.map((p) => p.group))].map((g) => h('fieldset', {}, h('legend', {}, g), PERMS.filter((p) => p.group === g).map((p) => h('label', { className: 'check' }, boxes[p.id], h('span', {}, p.name, h('small', {}, p.text))))))),
    field('Günde en çok verebileceği coin', limit, `Hazır sınır ${n(DAILY_GRANT)}`),
    btn(`Hazır ${ROLE[u.role].toLocaleLowerCase('tr')} izinlerine dön`, () => { set(permsOf(u.role)); limit.value = DAILY_GRANT; }));
  if (await ask({ title: `${tagOf(u)} neler yapabilir?`, text: 'Hesap silme, yetki verme ve izin değiştirme yalnızca kurucuya aittir. Kimse kendisiyle aynı ya da daha yüksek yetkideki birine işlem yapamaz.', node, ok: 'Kaydet', wide: true }))
    act('perms', u.id, { list: Object.keys(boxes).filter((k) => boxes[k].checked), limit: Number(limit.value) });
}
/** Hazır izinlerden farkı kısaca anlatır. */
const diff = (u) => { const more = u.perms.filter((x) => !u.base.includes(x)).length, less = u.base.filter((x) => !u.perms.includes(x)).length; return more || less ? [more > 0 && chip(`+${more} izin`, 'ok'), less > 0 && chip(`−${less} izin`, 'bad')] : chip('Hazır izinler', 'dim'); };

export default {
  title: 'Yetkililer', owner: true,
  async draw() {
    const rows = await get('/staff'), who = h('input', { type: 'text', placeholder: 'Takma ad#1234', required: true }), role = select([['mod', ROLE.mod], ['admin', ROLE.admin]], 'mod');
    return [
      card('Yetkili ekle', h('p', { className: 'sub' }, 'Kişi önce oyuna Google ile girip takma ad seçmiş olmalı. Moderatör şikâyetlere bakar, uyarır, odadan atar ve en fazla 7 gün yasaklar. Yönetici ayrıca coin, parça ve oyun ayarlarını değiştirir. İzinleri sonra kişiye göre açıp kapatabilirsin.'),
        h('form', { className: 'inline', onsubmit: async (e) => {
          e.preventDefault();
          try {
            const { id } = await api('GET', '/admin/find?tag=' + encodeURIComponent(who.value));
            askAct({ title: `${who.value.trim()} ${ROLE[role.value].toLocaleLowerCase('tr')} olsun mu?`, ok: 'Yetki ver' }, 'role', id, { role: role.value });
          } catch (x) { toast(x.message, true); }
        } }, field('Kişi', who), field('Rol', role), h('button', { className: 'btn small buy' }, 'Ekle'))),
      rows.length ? h('div', { className: 'cols' }, rows.map((u) => card(
        h('header', { className: 'chead' }, person({ ...u, role: null }), badge(u.role)),
        h('div', { className: 'chips' }, u.role === 'owner' ? chip('Bütün izinler', 'ok') : diff(u)),
        facts([['Son 30 günde işlem', n(u.acts)], ['Verdiği coin', n(u.given)], ['Günlük coin sınırı', u.limit === null ? 'Yok' : n(u.limit)], ['Son işlem', u.last ? ago(u.last) : 'Yok'], ['Son giriş', ago(u.seen)]]),
        h('div', { className: 'acts' }, u.role !== 'owner' && [btn('İzinler', () => edit(u), 'buy'),
          btn(u.role === 'mod' ? 'Yönetici yap' : 'Moderatör yap', () => askAct({ title: `${tagOf(u)} ${u.role === 'mod' ? 'yönetici' : 'moderatör'} olsun mu?`, text: 'İzinleri yeni rolün hazır izinlerine döner.' }, 'role', u.id, { role: u.role === 'mod' ? 'admin' : 'mod' })),
          btn('Yetkiyi kaldır', () => askAct({ title: `${tagOf(u)} yetkisi kaldırılsın mı?`, ok: 'Kaldır', bad: true }, 'role', u.id, { role: null }), 'danger')],
          btn('İşlemleri', () => go('kayit', u.id))),
      ))) : table([], [], 'Henüz yetkili yok.'),
    ];
  },
};
