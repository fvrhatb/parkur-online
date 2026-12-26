// Ana ekran: şu an ne oluyor, neye bakmak gerekiyor.
import { MAPS } from '/shared/maps.js';
import { seasonOf } from '/shared/seasons.js';
import { h, get, act, card, head, btn, note, facts, field, go, can, n, when, STATE, mapPic, empty, bean } from './core.js';
import { view as reports } from './reports.js';

export function announce() {
  const t = h('input', { type: 'text', maxLength: 160, minLength: 3, required: true, placeholder: 'Bağlı herkesin ekranında belirir' });
  return h('form', { className: 'inline', onsubmit: (e) => { e.preventDefault(); act('announce', null, { text: t.value }, null, { done: 'Duyuru gönderildi' }); } }, field('Duyuru', t), h('button', { className: 'btn small buy' }, 'Duyur'));
}
const span = (s) => (s >= 86400 ? `${Math.floor(s / 86400)} gün ${Math.floor(s / 3600) % 24} sa` : `${Math.floor(s / 3600)} sa ${Math.floor(s / 60) % 60} dk`);
/** Odanın küçük kartı; tıklayınca Odalar açılır. */
export const roomTile = (r, fn) => h('button', { type: 'button', className: 'rtile', onclick: fn }, mapPic(r.mapId, 'pic'),
  h('span', { className: 'cap' }, h('strong', {}, r.map), h('small', {}, `${r.code}, ${STATE[r.state]}`)),
  h('span', { className: 'crowd' }, r.players.slice(0, 10).map((p) => bean(p.color, p.bot ? 'bot' : '')), r.players.length > 10 && h('small', {}, `+${r.players.length - 10}`)));

export default {
  title: 'Ana ekran', every: 10000,
  async draw() {
    const [o, rooms] = await Promise.all([get('/overview'), can('room') ? get('/rooms') : null]), c = o.cfg, now = Date.now(), S = c.season.until > now && seasonOf(c.season.id);
    const live = [
      c.event.until > now && ['2x coin etkinliği', `${when(c.event.until)} tarihine kadar`, 'oduller', 'rewards'],
      S && [`${S.name} sezonu`, `${when(c.season.until)} tarihinde bitiyor`, 'sezon', 'season'],
      o.cup?.endsAt > now && [o.cup.name, o.cup.startsAt > now ? `${when(o.cup.startsAt)} başlıyor` : `${when(o.cup.endsAt)} bitiyor`, 'yarisma', 'comp'],
      c.ranked.on && ['Dereceli mod', 'Açık', 'yarisma', 'comp'],
    ].filter(Boolean);
    return [
      c.maintenance.on && note('Bakım modu açık: oyuncular yeni odaya giremiyor.', 'bad', can('system') && btn('Bakıma git', () => go('sistem'))),
      o.feedback > 0 && can('report') && note(`${n(o.feedback)} sorun bildirimi okunmadı.`, 'warn', btn('Bak', () => { reports.tab = 'bug'; go('denetim'); })),
      o.reports > 0 && can('report') && note(`${n(o.reports)} şikâyet bekliyor.`, 'warn', btn('İncele', () => go('denetim'), 'buy')),
      h('div', { className: 'cols home' },
        h('section', { className: 'glass card now' }, h('h2', {}, 'Şu an'), h('p', { className: 'huge' }, n(o.online)), h('p', {}, `oyuncu bağlı, ${n(o.onlineMembers)} üye`),
          facts([['Açık oda', n(o.rooms)], ['Oynayan bot', n(o.bots)], ['Sunucu açık', span(o.uptime)]])),
        card('Bugün', h('div', { className: 'quad' }, [[o.newUsers, 'yeni üye'], [o.races, 'üyeli tur'], [o.given, 'coin dağıtıldı'], [o.spent, 'coin harcandı']].map(([v, t]) => h('p', {}, h('strong', {}, n(v)), t))),
          facts([['Toplam üye', n(o.users)], ['Yasaklı', n(o.banned)]])),
        card('Süren etkinlikler', live.length ? live.map(([t, x, to, perm]) => h('div', { className: 'line' }, h('div', {}, h('strong', {}, t), h('small', {}, x)), can(perm) && btn('Yönet', () => go(to)))) : empty('Şu an özel bir etkinlik yok.'),
          can('rewards') && c.event.until <= now && btn('2x coin başlat', () => go('oduller'), 'buy')),
      ),
      rooms && card(head(rooms.length ? `Açık odalar (${rooms.length})` : 'Açık odalar', rooms.length > 0 && btn('Tümü', () => go('odalar'))),
        rooms.length ? h('div', { className: 'rtiles' }, rooms.slice(0, 8).map((r) => roomTile(r, () => go('odalar')))) : empty('Şu an açık oda yok. Biri oda kurunca burada görünür.')),
      can('say') && card(null, announce()),
      h('p', { className: 'foot' }, `Oyunda ${MAPS.length - c.mapsOff.length} harita açık.`),
    ];
  },
};
