// Windows uygulamasının açtığı giriş sayfası: Google ile girilir, uygulamaya tek kullanımlık kod verilir.
import { Account } from './account.js';

const body = document.getElementById('body'), err = document.getElementById('err'), key = new URLSearchParams(location.search).get('k') || '';
const el = (t, c = '', s = '') => { const e = document.createElement(t); e.className = c; e.textContent = s; return e; };
const btn = (c, t, fn) => { const b = el('button', 'btn ' + c, t); b.type = 'button'; b.addEventListener('click', fn); return b; };
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
let done = false;

const account = new Account(draw);
if (!/^[0-9a-f]{64}$/.test(key)) body.replaceChildren(el('p', '', 'Bu sayfa Windows uygulamasından açılır. Uygulamada "Google ile giriş yap"a bas.'));
else account.init();

function draw() {
  if (done) return;
  err.textContent = '';
  const me = account.me;
  if (account.ban) { body.replaceChildren(el('p', '', 'Bu hesap yasaklı, uygulamada da kullanılamaz.')); return; }
  if (!account.config.members) { body.replaceChildren(el('p', '', 'Üyelik şu an kullanılamıyor. Biraz sonra tekrar dene.')); return; }
  if (!me) {
    const g = el('div', 'gsi');
    body.replaceChildren(el('p', 'sub', 'Google hesabını seç, sonra uygulamaya dönersin.'), g);
    account.googleButton(g, (m) => { err.textContent = m; }).then((ok) => { if (!ok) g.textContent = 'Google girişi henüz ayarlanmadı.'; });
    return;
  }
  const name = el('p', 'who'); name.append(el('strong', '', me.nick || 'Yeni oyuncu'), el('span', 'sub', me.tag ? ' #' + me.tag : ''));
  body.replaceChildren(name, btn('big', 'Uygulamaya gir', enter), btn('small', 'Başka hesap', () => account.logout().catch((e) => { err.textContent = e.message; })));
}
async function enter() {
  try {
    const { code } = await account.api('POST', '/me/appcode', { key, days: { first: read('parkur.ilk'), last: read('parkur.son') } });
    done = true;
    const link = `parkuronline://giris?kod=${code}`, big = el('p', 'code', `${code.slice(0, 4)}-${code.slice(4)}`);
    body.replaceChildren(el('p', '', 'Tarayıcı sorarsa Parkur Online\'ı açmasına izin ver. Sonra bu sekmeyi kapatabilirsin.'), el('p', 'sub', 'Uygulama öne gelmezse bu kodu uygulamaya yaz. Üç dakika geçerlidir, kimseyle paylaşma.'), big, btn('small', 'Yeniden dene', () => { location.href = link; }));
    location.href = link;
  } catch (e) { err.textContent = e.message; }
}
