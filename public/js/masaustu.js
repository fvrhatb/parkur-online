// Windows uygulamasının sayfaya açtığı kapı (masaustu/preload.js). Tarayıcıda app null'dur ve buradaki hiçbir şey çalışmaz.
import { mapAt } from '/shared/maps.js';
import { el, button } from './ui.js';
import { prefs, setPref } from './prefs.js';
import { cupSoon } from './haber.js';
import { Meter } from './olcer.js';
import { runTest, testDue, lastTest } from './sinama.js';

export const app = window.parkurApp || null;
if (app) document.body.dataset.app = '1';
/** Uygulamanın kendi ayarları: { mode, screen, screens, tray, fps, meter, motion, clips, discord } */
export let set = {};
const change = async (k, v) => { set = await app.set(k, v); fit(); };
let C = null, waiting = null;

/** -1, 0, 1 */
export function compare(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0) ? -1 : 1;
  return 0;
}

// ---- Giriş: Google, uygulama penceresinde girişe izin vermez; normal tarayıcıda yapılır ----
let loginErr = null;
export function appLogin(box, err) {
  loginErr = err;
  const code = el('input'), go = button('btn small', 'Kodu kullan', null), form = el('form', 'appcode');
  go.type = 'submit';
  Object.assign(code, { type: 'text', maxLength: 9, placeholder: 'Kod', autocomplete: 'off', spellcheck: false }); code.setAttribute('aria-label', 'Tarayıcıdaki giriş kodu');
  form.append(code, go); form.hidden = !waiting;
  form.addEventListener('submit', async (e) => { e.preventDefault(); if (code.value.trim()) finish({ code: code.value, secret: await app.secret() }); });
  const b = button('btn buy', 'Google ile giriş yap', async () => {
    const r = await app.login();
    waiting = r?.url ? r : { ok: true }; show();
  });
  // Tarayıcı açılmazsa: bağlantı görünür durur, tıklayınca kopyalanır
  const tip = el('p', 'sub'), row = el('div', 'applink'), link = el('input'), copy = button('btn small', 'Kopyala', () => copyLink());
  link.type = 'text'; link.readOnly = true; link.setAttribute('aria-label', 'Giriş bağlantısı'); link.addEventListener('click', () => copyLink());
  const copyLink = async () => {
    link.select();
    let ok = false; try { await navigator.clipboard.writeText(link.value); ok = true; } catch { ok = document.execCommand('copy'); }
    copy.textContent = ok ? 'Kopyalandı' : 'Ctrl+C\'ye bas'; setTimeout(() => { copy.textContent = 'Kopyala'; }, 2500);
  };
  const code2 = el('p', 'sub', 'Girişten sonra uygulama öne gelmezse sayfadaki kodu buraya yaz.');
  row.append(link, copy);
  const show = () => {
    for (const x of [tip, code2, form]) x.hidden = !waiting;
    row.hidden = !waiting?.url; link.value = waiting?.url || '';
    if (waiting) { b.textContent = 'Tarayıcıyı yeniden aç'; tip.textContent = waiting.ok ? 'Tarayıcında giriş sayfası açılmalı. Açılmadıysa bu bağlantıyı kopyalayıp tarayıcına yapıştır:' : 'Tarayıcın açılamadı. Bu bağlantıyı kopyalayıp tarayıcına yapıştır:'; }
  };
  show();
  box.classList.add('app'); box.replaceChildren(b, tip, row, code2, form);
}
async function finish({ code, secret }) {
  try {
    await C.account.act('/auth/app', { code, secret }, true);
    waiting = null;
    // Aynı kişi istatistikte ikinci kez yeni oyuncu sayılmasın
    const { first, last } = C.account.me?.days || {};
    try { for (const [k, v] of [['parkur.ilk', first], ['parkur.son', last]]) if (v && !localStorage.getItem(k)) localStorage.setItem(k, v); } catch { /* gizli mod */ }
    C.ui.toast('Giriş yapıldı');
  } catch (e) { if (loginErr) loginErr.textContent = e.message; C.ui.toast(e.message); }
}

/** ctx: { ui, net, account, game, panels, enter, room(), share } */
export async function startApp(ctx) {
  C = ctx;
  if (!app) return;
  set = await app.state(); fit();
  app.on('state', (s) => { set = s; fit(); if (C.ui.sheetId === 'settings') C.ui.settingsSheet(); });
  app.on('login', finish);
  app.on('go', go);
  app.on('shot', ({ url, name }) => shot(url, name));
  app.on('update', (u) => { if (u.ready) news('Yeni sürüm hazır', 'Oyunu kapatınca kendisi kurulur.', 'Şimdi kur', () => app.update()); });
  addEventListener('visibilitychange', () => { if (document.hidden && C.room()?.state === 'RACING' && C.game.me?.racer && !C.game.finished) app.notify({ tag: 'race', title: 'Yarışın sürüyor', body: 'Geri dönmezsen elenirsin.' }); });
  const N = C.net;
  N.on('invited', (i) => app.notify({ tag: 'invite', title: `${i.from} seni odasına çağırıyor`, body: 'Katılmak için tıkla.', go: { do: 'oda', kod: i.code } }));
  N.on('partyInvite', (i) => app.notify({ tag: 'party', title: `${i.nick} seni grubuna çağırıyor`, body: 'Oyuna dönüp yanıtla.' }));
  N.on('mail', ({ quiet }) => { if (!quiet) app.notify({ tag: 'mail', title: 'Yeni mektubun var', body: 'Okumak için tıkla.', go: { do: 'posta' } }); });
  setInterval(() => cupSoon(C.account.config.cup, N.now(), app), 5000);
  N.on('friendOn', ({ nick }) => app.friend?.({ title: `${nick} oyuna girdi`, body: 'Birlikte oynamak ister misin?', go: { do: 'ac' } }));
  setInterval(meter, 500); setInterval(pal, 4000);
  C.game.replay.onTape = (blob, kind) => { blob.arrayBuffer().then((b) => app.saveClip(b, blob.type.includes('mp4') ? 'mp4' : 'webm', kind)).then((name) => name && news('Tekrar kaydedildi', name, 'Klasörü aç', () => app.folder('clips'))); };
  await firstTest();
  app.ready();
}
/** İlk açılışta ve ekran kartı değişince sistem testi. Davetle açıldıysa istek test bitince iletilir. */
async function firstTest() {
  while (document.body.dataset.ready !== '1') await new Promise((r) => setTimeout(r, 100));
  if (app.system && !C.room() && !document.hidden && testDue(C.game)) await test();
}
export const test = () => runTest({ app, game: C.game, onDone: (s) => { set = s; fit(); } }).catch((e) => { delete document.body.dataset.test; document.getElementById('sinama')?.remove(); console.error('[test]', e); });

/** Bağlantıdan, bildirimden ya da görev çubuğundan gelen istek. */
async function go(a) {
  const room = C.room(), free = !room || ['LOBBY', 'FINISHED'].includes(room.state) || room.lesson || room.trial;
  if (a.do === 'oda' && /^[A-Z0-9]{5}$/.test(a.kod)) {
    if (room?.code === a.kod) return;
    if (free) C.enter('join', a.kod); else C.ui.ask('Bu turu bırakıp odaya geçmek ister misin?', () => C.enter('join', a.kod));
  } else if (!room && a.do === 'hizli') C.enter('quick');
  else if (!room && a.do === 'kur') C.ui.createSheet();
  else if (!room && a.do === 'posta' && C.account.me) C.panels.show('mail');
  else if (!room && a.do === 'kupa') C.panels.show('cup');
}

// ---- Masaüstü arkadaşı: karakterin kareleri burada çizilir, uygulama masaüstünde oynatır ----
let palBusy = false, palBad = '', asking = false;
const wearing = () => { const b = C.game.bean; return !C.room() && !C.game.draft && b.look ? [b.colorIndex, b.look] : null; };
async function pal() {
  if (!app.savePal || palBusy || document.body.dataset.test || document.body.dataset.ready !== '1' || C.room()) return;
  if (!set.dost) return offerPal();
  const w = wearing(); if (!w) return;
  palBusy = true;
  try {
    const { sheetKey, drawSheet } = await import('./masaustu-kare.js'), key = sheetKey(...w);
    if (key === set.dostKey || key === palBad) return;
    const { data, meta } = await drawSheet(...w);
    if (await app.savePal(data, meta, key)) set.dostKey = key; else palBad = key;
  } catch (e) { palBad = '*'; console.error('[arkadaş]', e); } finally { palBusy = false; }
}
/** Bir kez sorulur; sonra Ayarlar'dan açılır. */
function offerPal() {
  const KEY = 'parkur.dost', done = () => { try { localStorage.setItem(KEY, '1'); } catch { /* gizli mod */ } };
  try { if (asking || localStorage.getItem(KEY)) return; } catch { return; }
  if (C.ui.sheetId || C.panels.open || document.querySelector('#appNews:not([hidden])')) return;
  const w = wearing(); if (!w) return;
  asking = true;
  Promise.all([import('./portrait.js'), import('/shared/cosmetics.js')]).then(([{ Pics }]) => {
    const d = el('div'), t = el('div'), row = el('div', 'go'), img = el('img'), bye = () => { done(); d.remove(); };
    d.id = 'palCard'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Masaüstü arkadaşı');
    img.src = new Pics({ color: () => w[0], name: () => '' }).outfit({ color: w[0], look: w[1] }); img.alt = '';
    row.append(button('btn small buy', 'Olur, gel', async () => { bye(); await change('dost', true); pal(); C.ui.toast('Oyunu küçültünce ya da kapatınca masaüstünde görünür'); }), button('btn small', 'İstemem', bye));
    t.append(el('h2', '', 'Masaüstünde sana eşlik edeyim mi?'), el('p', '', 'Görev çubuğunun üstünde gezer, arkadaşın oyuna girince haber veririm. Tutup fırlatabilirsin de.'), row);
    d.append(img, t); document.body.append(d);
  }).catch((e) => { asking = false; console.error(e); });
}

// ---- Oda değişince: Discord durumu ve görev çubuğu ----
let lastState = '', since = Date.now(), seen = '';
export function appRoom(room) {
  if (!app) return;
  const st = room?.state || 'MENU';
  if (st !== lastState) {
    if (st === 'COUNTDOWN') app.flash();
    if ((st === 'MENU') !== (lastState === 'MENU')) since = Date.now();
    lastState = st;
  }
  const map = room && mapAt(room.map).name, n = room?.players.length || 0;
  const act = !room ? { details: 'Ana ekranda' } : room.lesson ? { details: 'Alıştırma yapıyor' } : room.trial ? { details: 'Süre yarışında', state: map }
    : st === 'LOBBY' ? { details: 'Lobide bekliyor', state: `${n} oyuncu` } : st === 'FINISHED' ? { details: room.mode === 'boss' ? (room.game?.won ? 'Patronu yendiler' : 'Patrona yenildiler') : room.mode === 'night' ? 'Mini oyunlar bitti' : 'Şov bitti', state: `${n} oyuncu` } : room.mode === 'boss' ? { details: `Patron savaşı: ${map}`, state: `${n} kişi birlikte savaşıyor` } : room.mode === 'night' ? { details: `Mini oyunlar: ${map}`, state: `Oyun ${room.stage}/${room.stages}, ${n} oyuncu` }
      : { details: map, state: `${n} oyuncuyla yarışıyor` };
  const key = JSON.stringify(act) + since;
  if (key !== seen) { seen = key; app.activity({ ...act, start: since }); }
}

// ---- Hesap değişince: okunmamış sayısı, en düşük sürüm, uygulama hediyesi ----
let badge = -1, asked = 0;
export function appAccount(account) {
  if (!app) return;
  const n = Math.min(99, account.me?.mail || 0);
  if (n !== badge) { badge = n; app.badge(n, n ? dot(n) : null); }
  const min = account.config.shop?.app?.min;
  if (min && compare(app.version, min) < 0) tooOld();
  const me = account.me;
  if (me?.nick && !me.items.includes('hat_dj') && asked !== me.tag) {
    asked = me.tag;
    account.act('/me/app', {}).then(() => { if (account.me?.items.includes('hat_dj')) news('Uygulama hediyen: DJ kulaklığı', 'Mağazada Şapka bölümünde seni bekliyor.', 'Bak', () => { if (!C.room()) C.panels.show('shop'); }); }, () => {});
  }
}
function dot(n) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), s = n > 9 ? '9+' : String(n);
  c.width = c.height = 32;
  g.fillStyle = '#e0245e'; g.beginPath(); g.arc(16, 16, 16, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.font = `800 ${s.length > 1 ? 18 : 23}px "Baloo 2", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 16, 17.5);
  return c.toDataURL('image/png');
}
function tooOld() {
  if (document.getElementById('tooOld')) return;
  const d = el('div'), box = el('div', 'glass'); d.id = 'tooOld'; d.setAttribute('role', 'alertdialog');
  box.append(el('h2', '', 'Uygulamanı güncelle'), el('p', '', 'Bu sürüm artık oyuna bağlanamıyor. Yenisi birkaç dakikada kurulur, hesabın ve ayarların kalır.'), button('btn buy', 'Güncelle', () => app.update(true)));
  d.append(box); document.body.append(d);
}

// ---- Köşedeki kısa bildirim: ekran görüntüsü, tekrar, güncelleme ----
let newsT = 0;
function news(title, text, act, fn, pic = null) {
  let b = document.getElementById('appNews');
  if (!b) { b = el('div', 'glass'); b.id = 'appNews'; b.setAttribute('role', 'status'); document.body.append(b); }
  const t = el('div'); t.append(el('strong', '', title), el('small', '', text));
  b.replaceChildren(...(pic ? [Object.assign(el('img'), { src: pic, alt: '' })] : []), t, ...(act ? [button('btn small', act, () => { b.hidden = true; fn(); })] : []));
  b.hidden = false; clearTimeout(newsT); newsT = setTimeout(() => { b.hidden = true; }, 6500);
}
const shot = (url, name) => news('Ekran görüntüsü kaydedildi', name, 'Klasörü aç', () => app.folder('shots'), url);

// ---- Görüntü ----
function fit() { if (!C) return; C.game.cap = Math.max(0, Number(set.fps) || 0); C.game.quality.cap = C.game.cap; C.game.replay.tape = !!set.clips; document.getElementById('full').textContent = set.mode === 'full' ? 'Pencereye geç' : 'Tam ekran'; }
export const toggleFull = () => change('mode', set.mode === 'full' ? 'window' : 'full');
let box = null;
const ms = (v) => v.toFixed(1).replace('.', ',');
function meter() {
  const g = C.game;
  if (!set.meter) { g.meter = null; if (box) box.hidden = true; return; }
  if (!g.meter) { g.meter = new Meter(g.renderer.getContext()); return; }
  const m = g.meter.read(); if (!m) return;
  if (!box) { box = el('div'); box.id = 'meter'; box.append(el('b'), el('span')); document.body.append(box); }
  box.hidden = false;
  // Neden bu sayıda durduğu da yazar: ekran, seçilen sınır ya da bilgisayarın kendisi
  const why = set.fps > 0 && m.fps >= set.fps * 0.95 ? 'seçtiğin sınır' : set.fpsNow !== -1 && set.hz && m.fps >= set.hz * 0.95 ? `ekran sınırı ${set.hz} Hz` : '';
  box.firstChild.textContent = `${m.fps} kare/sn`;
  box.lastChild.textContent = `${why ? why + ', ' : ''}çizim ${ms(m.work)} ms, en uzun ara ${ms(m.worst)} ms, ağ ${C.net.rtt} ms`;
}

/** Ayarlar penceresinin uygulama bölümü. */
export function appNodes({ row, redraw }) {
  if (!app) return [];
  const seg = (name, k, list) => { const s = el('div', 'seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', name); for (const [v, t] of list) { const b = el('button', set[k] === v ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', set[k] === v); b.addEventListener('click', async () => { await change(k, v); redraw(); }); s.append(b); } const r = row(name, s, 'wide'); return r; };
  const check = (k, text, small, fn) => { const i = el('input'), d = el('label', 'incog'), t = el('span'); i.type = 'checkbox'; i.checked = !!set[k]; t.append(el('strong', '', text), el('small', '', small)); i.addEventListener('change', async () => { fn?.(i.checked); await change(k, i.checked); redraw(); }); d.append(i, t); return d; };
  const motion = set.motion !== set.motionNow, free = (set.fps === -1) !== (set.fpsNow === -1);
  return [
    el('h3', '', 'Uygulama'),
    seg('Pencere', 'mode', [['window', 'Pencere'], ['full', 'Tam ekran']]),
    ...(set.screens.length > 1 ? [seg('Ekran', 'screen', set.screens.map((s) => [s.id, s.name]))] : []),
    seg('Kare hızı', 'fps', [[30, '30'], [60, '60'], ...(set.hz > 130 ? [[120, '120']] : []), [0, set.hz ? `Ekran (${set.hz})` : 'Ekran'], [-1, 'Sınırsız']]),
    el('p', 'sub', 'F11 ile tam ekrana geçilir, F12 ekran görüntüsü alır. Düşük kare hızı dizüstünde pili ve ısıyı azaltır.'),
    ...(set.fps === -1 ? [el('p', 'sub', `Sınırsız, ekranının gösteremeyeceği kareleri de çizer. Tepki biraz hızlanır ama görüntü yırtılabilir, bilgisayar ısınır.`)] : []),
    ...(app.system ? [button('btn small', 'Sistem testini çalıştır', () => { if (C.room()) C.ui.toast('Önce odadan çık'); else { C.ui.closeSheet(); test(); } }), ...(lastTest() ? [el('p', 'sub', `Son test: ${lastTest().score.toLocaleString('tr-TR')} puan, ${lastTest().gpu}`)] : [])] : []),
    seg('Animasyon', 'motion', [['auto', 'Windows\'a uy'], ['on', 'Açık'], ['off', 'Az']]),
    ...(motion || free ? [button('btn small buy', 'Uygulamayı yeniden aç', () => app.relaunch()), el('p', 'sub', `${motion ? 'Animasyon' : 'Kare hızı'} ayarı yeniden açınca geçerli olur.`)] : []),
    check('meter', 'Kare hızını göster', 'Köşede kare hızı ve gecikme yazar.'),
    check('clips', 'Tekrarları kaydet', 'Şov bitince en iyi anın Videolar klasörüne kaydedilir. Son 20 video kalır.', (on) => { if (on && !prefs.replay) setPref('replay', true); }),
    check('tray', 'Kapatınca saat yanında bekle', 'Pencere kapanınca davet ve mektup bildirimleri gelmeye devam eder.'),
    ...(app.savePal ? [check('dost', 'Masaüstü arkadaşı', 'Karakterin görev çubuğunun üstünde gezer, davetleri ve arkadaşlarını haber verir. Oyun öndeyken görünmez. Açınca uygulama saat yanında bekler.'),
      ...(set.dost ? [seg('Arkadaşın boyu', 'dostBoy', [['s', 'Küçük'], ['m', 'Orta'], ['l', 'Büyük']])] : [])] : []),
    check('discord', 'Discord\'da göster', 'Profilinde Parkur Online oynadığın görünür. Oda kodun paylaşılmaz.'),
    el('p', 'sub', `Uygulama sürümü ${app.version}`),
  ];
}
