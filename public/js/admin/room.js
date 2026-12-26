// Tek oda: kuşbakışı canlı görüntü ve oda işlemleri.
import { options } from '../baglanti.js';
import { io } from '/socket.io/socket.io.esm.min.js';
import { MAPS, KIND_NAMES, mapAt } from '/shared/maps.js';
import { h, act, askAct, btn, chip, bean, userLink, note, empty, go, field, head, STATE } from './core.js';
import { BirdView } from './birdview.js';
import { roomKind, roomAsk } from './rooms.js';

let socket = null, view = null, timer = 0;
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
function leave() { socket?.disconnect(); view?.stop(); clearInterval(timer); socket = view = null; timer = 0; }

export default {
  parent: 'odalar', title: 'Oda', own: true, text: true, leave,
  async draw(code) {
    leave();
    const op = (o, value, o2) => act('room', null, { code, op: o, value }, null, { redraw: false, ...o2 });
    const canvas = h('canvas', { className: 'bird', role: 'img', 'aria-label': 'Odanın kuşbakışı canlı görüntüsü' }), stage = h('div', { className: 'stagebox' }, canvas), state = h('div', { className: 'chips' }), left = h('strong', { className: 'left', role: 'timer' });
    const title = h('h1', {}, code), tools = h('div', { className: 'stack' }), folk = h('ul', { className: 'folk tall' }), foot = h('p', { className: 'sub' });
    const say = h('input', { type: 'text', minLength: 3, maxLength: 160, required: true, placeholder: 'Odadakilerin ekranında çıkar' });
    const sayForm = h('form', { className: 'inline', onsubmit: async (e) => { e.preventDefault(); if (await op('say', say.value, { done: 'Mesaj gönderildi' })) say.value = ''; } }, field('Odaya mesaj', say), h('button', { className: 'btn small buy' }, 'Gönder'));
    const box = h('div', { className: 'stack' }, stage), grid = h('div', { className: 'roomgrid' }, h('section', { className: 'glass card' }, box), h('div', { className: 'stack' }, h('section', { className: 'glass card' }, head('Oda işlemleri'), tools), h('section', { className: 'glass card' }, head('Oyuncular'), folk)));
    let info = null, drawn = '', off = 0;
    const s = socket = io('/izle', { ...options, forceNew: true, reconnectionDelayMax: 4000 }), v = view = new BirdView(canvas);
    const stop = (msg, bad = '') => { if (s !== socket) return; leave(); grid.replaceChildren(note(msg, bad, btn('Odalara dön', () => go('odalar')))); };
    const watch = () => s.timeout(8000).emit('watch', code, (err, r) => { if (err) return s === socket && s.connected && watch(); if (r.error) stop(r.error); });
    s.on('connect', watch);
    s.on('connect_error', (e) => { if (!s.active) stop(e.message === 'yetkin yok' ? 'Bu bölüm için iznin yok.' : 'Canlı bağlantı kurulamadı.', 'bad'); });
    s.on('end', ({ msg }) => stop(msg));
    s.on('f', (f) => { off = f.t - Date.now(); v.setFrame(f); if (f.s) score.textContent = `Turuncu ${f.s[0]}, mavi ${f.s[1]}`; });
    const score = h('span', { className: 'chip' });

    const paint = () => {
      const i = info, m = mapAt(i.map), humans = i.players.filter((p) => !p.bot).length, run = i.state !== 'LOBBY' && i.state !== 'FINISHED';
      state.replaceChildren(...[chip(STATE[i.state], i.state === 'LOBBY' ? '' : 'ok'), chip(roomKind(i)), chip(m ? m.name : 'Alıştırma'), run && i.stages > 1 && chip(`Tur ${i.stage}/${i.stages}`), run && i.quota > 0 && chip(`${i.quota} kişi geçer`), i.state === 'RACING' && m?.team && score, chip(`${humans} oyuncu${i.players.length > humans ? `, ${i.players.length - humans} bot` : ''}`)].filter(Boolean));
      const locked = i.comp || i.solo;
      // Açılan seçim kutusu, gelen her bilgide kapanmasın
      const key = JSON.stringify([i.state, i.next, i.queued, i.canBots, locked, i.players.length >= i.max]);
      if (key !== drawn) {
        drawn = key;
        const kinds = Object.entries(KIND_NAMES).map(([k, t]) => [t, i.next.map((id) => MAPS.find((x) => x.id === id)).filter((x) => x.kind === k)]).filter(([, l]) => l.length);
        const pick = h('select', { onchange: async () => { if (!await op('map', pick.value || null, { done: pick.value ? 'Harita sıraya kondu' : 'Sıradaki harita rastgele' })) pick.value = i.queued || ''; } }, h('option', { value: '' }, 'Rastgele'), kinds.map(([t, l]) => h('optgroup', { label: t }, l.map((x) => h('option', { value: x.id, selected: x.id === i.queued }, x.name)))));
        tools.replaceChildren(...(locked ? [h('p', { className: 'sub' }, i.comp ? 'Dereceli ve turnuva odasında yalnızca mesaj, atma ve kapatma yapılabilir.' : 'Tek kişilik odada yalnızca mesaj, atma ve kapatma yapılabilir.')] : [
          field('Sıradaki harita', pick, 'Uyduğu ilk turda oynanır.'),
          h('div', { className: 'acts' },
            i.state === 'LOBBY' && btn('Oyunu başlat', () => op('start', null, { done: 'Oyun başladı' }), 'buy'),
            i.state === 'RACING' && btn('Turu bitir', () => askAct({ title: 'Tur şimdi bitirilsin mi?', text: 'O anki sıralama geçerli olur. Bu turdan kimse coin, taç ya da görev kazanmaz.', ok: 'Turu bitir', bad: true }, 'room', null, { code, op: 'end' }, { redraw: false, done: 'Tur bitti' })),
            i.state === 'LOBBY' && i.canBots && btn('Bot ekle', () => op('botAdd', null, { done: 'Bot eklendi' }))),
        ]), sayForm);
      }
      folk.replaceChildren(...[...i.players].sort((a, b) => a.bot - b.bot || b.in - a.in).map((p) => {
        const mark = p.id === i.winner ? 'kazandı' : i.state === 'LOBBY' ? (p.ready ? 'hazır' : '') : p.done ? 'geçti' : p.out ? 'elendi' : !p.in ? 'izliyor' : '';
        return h('li', { className: p.out && i.state !== 'LOBBY' ? 'faded' : '' },
          h('button', { type: 'button', className: 'spot', 'aria-label': `${p.name}, haritada göster`, 'aria-pressed': String(v.focus === p.id), onclick: () => { v.focus = v.focus === p.id ? 0 : p.id; paint(); } }, bean(p.color, p.bot ? 'bot' : '')),
          p.userId ? userLink(p.userId, p.name) : h('span', {}, p.name), h('small', {}, [p.id === i.host && 'sahibi', p.bot ? 'bot' : p.userId ? `seviye ${p.level}` : 'misafir', mark].filter(Boolean).join(', ')),
          !p.bot && !locked && !i.quick && p.id !== i.host && btn('Sahip yap', () => op('host', p.id, { done: `${p.name} artık sahibi` })),
          p.bot ? !locked && btn('Çıkar', () => op('botDrop', p.id, { done: 'Bot çıkarıldı' })) : btn('At', () => askAct(roomAsk.kick(p.name), 'kickPlayer', null, { code, pid: p.id }, { redraw: false, done: 'Odadan atıldı' })));
      }));
      if (!i.players.length) folk.replaceChildren(empty('Odada kimse yok.'));
    };
    s.on('info', (i) => { info = i; v.setInfo(i); paint(); });
    timer = setInterval(() => { left.textContent = info?.endsAt ? clock((info.state === 'COUNTDOWN' ? info.startAt : info.endsAt) - Date.now() - off) : ''; }, 250);
    box.prepend(h('div', { className: 'line bare' }, state, left)); box.append(foot);
    foot.textContent = 'Üstten görünüm. Yanlarındaki karaktere dokunursan oyuncu sarı halkayla işaretlenir.';
    return [h('div', { className: 'titleline' }, h('div', { className: 'acts' }, btn('Odalar', () => go('odalar')), btn('Odayı kapat', () => askAct(roomAsk.close(code), 'closeRoom', null, { code }, { redraw: false, done: 'Oda kapandı' }), 'danger')), title),
      grid];
  },
};
