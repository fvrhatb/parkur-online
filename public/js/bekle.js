// Uygulama saat yanında beklerken açık kalan hafif sayfa: 3D yok, yalnızca davet ve mektup dinler.
import { options } from './baglanti.js';
import { io } from '/socket.io/socket.io.esm.min.js';
import { cupSoon } from './haber.js';

const app = window.parkurApp, build = document.querySelector('meta[name="surum"]').content;
if (app) {
  const socket = io({ ...options, reconnectionDelayMax: 60000, query: { bekle: 1 } });
  let cup = null, skew = 0;
  const load = () => fetch('/api/config').then((r) => r.json()).then((c) => { cup = c.cup; if (cup?.now) skew = cup.now - Date.now(); }).catch(() => {});
  socket.on('connect', load); socket.on('config', load);
  socket.on('build', (b) => { if (b !== build) setTimeout(() => { try { if (sessionStorage.getItem('parkur.surum') === b) return; sessionStorage.setItem('parkur.surum', b); } catch { return; } location.reload(); }, 2000 + Math.random() * 20000); });
  socket.on('invited', (i) => app.notify({ tag: 'invite', title: `${i.from} seni odasına çağırıyor`, body: 'Katılmak için tıkla.', go: { do: 'oda', kod: i.code } }));
  socket.on('partyInvite', (i) => app.notify({ tag: 'party', title: `${i.nick} seni grubuna çağırıyor`, body: 'Oyunu açmak için tıkla.', go: { do: 'ac' } }));
  socket.on('mail', ({ quiet }) => { if (!quiet) app.notify({ tag: 'mail', title: 'Yeni mektubun var', body: 'Okumak için tıkla.', go: { do: 'posta' } }); });
  socket.on('friendOn', ({ nick }) => app.friend?.({ title: `${nick} oyuna girdi`, body: 'Birlikte oynamak ister misin?', go: { do: 'ac' } }));
  setInterval(() => cupSoon(cup, Date.now() + skew, app), 30000);
  app.ready();
}
