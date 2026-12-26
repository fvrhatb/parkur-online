// Canlı odalar: her oda bir kart, içine girince kuşbakışı görüntü (room.js).
import { h, get, askAct, card, btn, chip, bean, mapPic, empty, go, STATE } from './core.js';

export const roomKind = (r) => (r.comp ? r.comp : r.solo ? 'Tek kişilik' : r.quick ? 'Hızlı oyun' : r.open ? 'Herkese açık' : 'Özel oda');
export const roomAsk = {
  kick: (name) => ({ title: `${name} odadan atılsın mı?`, text: 'Bu odaya geri giremez.', ok: 'Odadan at', bad: true }),
  close: (code) => ({ title: `${code} kapatılsın mı?`, text: 'Süren yarış ödül verilmeden biter.', ok: 'Odayı kapat', bad: true }),
};
const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export default {
  title: 'Odalar', every: 3000,
  async draw() {
    const rooms = await get('/rooms');
    if (!rooms.length) return [card(null, empty('Şu an açık oda yok.'))];
    return [h('div', { className: 'cols rooms' }, rooms.map((r) => {
      const humans = r.players.filter((p) => !p.bot), bots = r.players.length - humans.length;
      return h('section', { className: 'glass card room' },
        h('button', { type: 'button', className: 'cover', 'aria-label': `${r.code} odasını izle`, onclick: () => go('oda', r.code) }, mapPic(r.mapId, 'pic'), h('strong', {}, r.map), chip(r.left !== null && r.state !== 'LOBBY' ? `${STATE[r.state]}, ${clock(r.left)}` : STATE[r.state], r.state === 'LOBBY' ? '' : 'ok')),
        h('header', { className: 'chead' }, h('h2', {}, r.code), h('div', { className: 'chips' }, chip(roomKind(r)), r.single && !r.solo && chip('Tek harita'), r.alive !== null && r.stages > 1 && chip(`Tur ${r.stage}/${r.stages}, ${r.alive} kişi kaldı`))),
        h('div', { className: 'heads' }, r.players.map((p) => bean(p.color, p.bot ? 'bot' : ''))),
        h('p', {}, humans.length <= 4 ? humans.map((p) => p.name).join(', ') : `${humans.slice(0, 3).map((p) => p.name).join(', ')} ve ${humans.length - 3} kişi`, bots > 0 && h('small', {}, ` ve ${bots} bot`)),
        h('div', { className: 'acts' }, btn('İzle ve yönet', () => go('oda', r.code), 'buy'), btn('Odayı kapat', () => askAct(roomAsk.close(r.code), 'closeRoom', null, { code: r.code }), 'danger')));
    }))];
  },
};
