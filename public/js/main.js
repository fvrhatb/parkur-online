import { withClub } from '/shared/clubs.js';
import './errors.js';
import { Game } from './game.js';
import { Net } from './net.js';
import { UI, fmt, el, button } from './ui.js';
import { Share, overlay } from './share.js';
import { compText } from './league.js';
import { play, unlockAudio, isMuted, setMuted } from './audio.js';
import { Account } from './account.js';
import { Panels } from './panels.js';
import { Warning } from './warning.js';
import { prefs, setPref, onPref, syncPrefs } from './prefs.js';
import { app, startApp, appRoom, appAccount, toggleFull } from './masaustu.js';
import { drawHints } from './hint.js';
import { freeMouse } from './input.js';
import { Lesson } from './lesson.js';
import { Trial } from './trial.js';
import { Photo } from './foto.js';
import { Music, songFor } from './music.js';
import { Pad } from './pad.js';
import { liveSeason } from '/shared/seasons.js';
import { ITEM } from '/shared/cosmetics.js';
import { usable, wheelList, duoList } from './wheel.js';
import { AppCard } from './appcard.js';
import { Voice } from './voice.js';
import { VoiceUi } from './voiceui.js';
import { STAFF_EMOTES, canWear } from '/shared/cosmetics.js';

// Canvas'a yazılan isim ve tabelalar için yazı tipi önce yüklenmeli
await Promise.race([
  Promise.all([document.fonts.load('700 20px "Baloo 2"', 'Aa'), document.fonts.load('700 20px "Baloo 2"', 'ğşİ')]),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});
const step = (p) => window.bootStep?.(p);
step(76);

const net = new Net(), BUILD = document.querySelector('meta[name="surum"]').content;
let room = null, myId = 0, lesson = null, trial = null, game = null, account = null, panels = null, warning = null, voice = null, talkUi = null;

/** İlk kez mi oynuyor: alıştırma bir kez önerilir. */
let seen = false;
try { seen = localStorage.getItem('parkur.ders') === '1'; } catch { /* gizli mod: her açılışta sorulur */ }
function known() { seen = true; try { localStorage.setItem('parkur.ders', '1'); } catch { /* gizli mod */ } }

const ui = new UI({
  color: (i) => {
    game?.bean.setColor(i);
    if (account?.me?.nick) account.api('POST', '/me/look', { color: i, look: account.me.look }).then((me) => account.take(me), (e) => ui.toast(e.message));
  },
  befriend: async (pid) => {
    const r = await net.request('befriend', pid);
    ui.toast(r.error || (r.status === 'friend' ? 'Artık arkadaşsınız' : 'Arkadaşlık isteği gönderildi'));
  },
  report: async (pid, reason) => {
    const r = await net.request('report', { pid, reason });
    ui.toast(r.error || 'Teşekkürler, bildirimin iletildi');
    return !r.error;
  },
  callList: async () => {
    try {
      const [f, c] = await Promise.all([account.api('GET', '/friends'), account.me?.club ? account.api('GET', '/club').catch(() => null) : null]);
      const list = [...f.friends, ...(c?.club?.members || []).filter((m) => !m.me && !f.friends.some((x) => x.id === m.id))];
      ui.showCallList(list, async (id) => { const r = await net.request('invite', id); ui.toast(r.error || 'Davet gönderildi'); });
    }
    catch (e) { ui.toast(e.message); }
  },
  enter: (how, code, extra) => enter(how, code, extra),
  rooms: () => net.request('rooms', {}),
  host: async (ev, data) => { play('click'); const r = await net.request(ev, data); if (r.error) ui.toast(r.error); return !r.error; },
  team: (t) => { play('click'); net.send('team', t); },
  vote: (id) => { play('click'); net.send('vote', id); },
  again: () => enter('quick', undefined, room?.comp ? { queue: room.comp.kind } : room?.extra ? { extra: room.mode } : room?.weekly ? { weekly: true } : undefined),
  me: () => account?.me,
  board: (id) => { ui.closeSheet(); panels.boardId = id; panels.show('board'); },
  cup: () => { ui.closeSheet(); panels.show('cup'); },
  cupNow: () => cupNow(),
  show: showOff,
  watch: (d) => game.watchNext(d),
  quiet: (v) => setQuiet(v),
  duoWheel: () => { game.input.closeWheel(false); game.input.wheel = { x: 0, y: 0, duo: true }; game.input.onWheel(true); },
  trial: {
    pick: () => { panels.close(); trial.pick(); }, again: () => retry(), reward: (r) => trial.reward(r),
    card: (ms, p) => trial.card(ms, p), target: (ms) => trial.target(ms),
  },
  learn: () => { known(); return enter('create', undefined, { lesson: true }); },
  known,
  sheet: () => { if (room && panels.open) panels.close(); },
  isNew: () => !seen && !(account?.me?.stats.races > 0),
  ready: toggleReady,
  leave: () => { net.send('leave'); toMenu(); },
  escape: pause, resume,
  voice: {
    bar: () => talkUi.bar(), options: (h) => talkUi.options(h), has: (pid) => voice.list.some((p) => p.pid === pid),
    person: (pid) => { const p = voice.list.find((x) => x.pid === pid); if (p) talkUi.person(p.vid); },
  },
  photo: () => photo.open(), canPhoto: () => photo.can,
  // Pencereyi kapatır; "saat yanında beklesin" açıksa uygulama orada kalır
  quit: app ? () => window.close() : null,
  info: () => {
    const gl = game.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), gpu = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1').split(',').slice(0, 2).join(',');
    const ua = navigator.userAgent, where = app ? `Uygulama ${app.version}, ${app.os}` : `${/Edg\/|OPR\/|Firefox\/|Chrome\/|Safari\//.exec(ua)?.[0].slice(0, -1).replace('Edg', 'Edge').replace('OPR', 'Opera') || 'Tarayıcı'} ${/(?:Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua)?.[1] || ''}, ${/Windows|Android|iPhone|iPad|Mac OS|Linux/.exec(ua)?.[0] || ''}`;
    return [where, `ekran ${innerWidth}×${innerHeight}`, gpu, `görüntü ${{ auto: 'otomatik', low: 'düşük', mid: 'orta', high: 'yüksek', ultra: 'ultra' }[prefs.quality]}`, `gecikme ${net.rtt} ms`, `site ${BUILD}`, room ? `harita ${game.map.name}` : ''].filter(Boolean).join(', ').slice(0, 400);
  },
  problem: (text, info) => account.api('POST', '/feedback', { text, info }),
  mute: () => { unlockAudio(); setMuted(!isMuted()); ui.setMuted(isMuted()); },
});

try {
  game = new Game(document.getElementById('scene'), net, {
    onCheckpoint: (n, total) => room?.trial ? trial.split(n, total, game.clock()) : ui.toast(`Kontrol noktası ${n}/${total}`),
    onFinish: (ms) => room?.trial ? null : ui.toast(game.map.flying ? 'Tacı kaptın!' : game.map.keep ? 'Taç senin!' : `Bitirdin: ${fmt(ms)}`),
    onHud: (list, egg, tail) => { const d = room?.trial && trial.dot(); if (d) list.push(d); ui.hud(list, tail, egg); ui.hide(game.hide); ui.modeHud(game.modeHud); },
    onReplay: (r) => ui.replay(r),
    onTeam: (m) => ui.flash(m),
    onHeld: (on) => ui.held(on),
    onDid: (what) => lesson?.did(what),
    onMode: () => { drawHints(); talkUi?.draw(); }, talk: (on) => talkUi?.touch(on),
    onGl: (ok) => ui.glLost(!ok),
    onSlow: () => ui.toast('Oyun yavaş çalışıyor. Ayarlar\'dan görüntüyü Düşük yapabilirsin'),
    onBomb: (mine) => ui.toast(mine ? 'Bomba sende, birine değ!' : 'Bombadan kaç!'),
    onHide: (...a) => ui.hideEvent(...a),
    onBoss: (...a) => ui.bossEvent(...a),
    onTail: (mine) => ui.toast(game.map.bomb ? (mine ? 'Bomba sana geçti!' : 'Bombayı verdin, kaç!') : game.map.keep ? (mine ? 'Taç sende, kaç!' : 'Tacı kaptırdın') : mine ? 'Kuyruk sende!' : 'Kuyruğunu kaptırdın'),
    onCall: (c) => ui.fruit(c),
    onWatch: (name) => ui.watching(name),
    onOut: (why) => {
      play('out');
      freeMouse();
      ui.toast({ bomb: 'Bomba elinde patladı', slime: 'Balçık seni yakaladı', lava: 'Lav seni yakaladı', idle: 'Boş beklediğin için elendin', silent: 'Bağlantın yavaşladığı için elendin' }[why] || (room?.extra ? 'Düştün, sıradaki oyunda yine varsın' : 'Elendin'));
    },
  });
} catch (e) {
  console.error(e);
  booted(); ui.busy(true);
  ui.error('Tarayıcında 3D (WebGL) açılamadı. Donanım hızlandırmayı açıp sayfayı yenile.');
  throw e;
}
step(88);
game.bean.setColor(ui.color);
const share = new Share({ ui, game, el, button, toast: (t) => ui.toast(t), count: () => net.send('stat', 'share') });
document.getElementById('shareBtn').addEventListener('click', () => { play('click'); share.open(ui.resultCard()); });
const photo = new Photo({ game, el, button, share, toast: (t) => ui.toast(t), emotes: () => [...usable(account?.me?.items || []), ...duoList(account?.me?.items || []), ...STAFF_EMOTES.filter((e) => canWear(e, game.me?.role))] });
for (const b of document.querySelectorAll('.foto')) b.addEventListener('click', () => photo.open());
document.getElementById('replaySkip').addEventListener('click', () => game.replay.stop());

const appCard = new AppCard({ sound: play, free: () => !room && !entering && !document.body.dataset.test && !panels?.open && !panels?.group && !shownSheet() && document.body.dataset.ready === '1' });
account = new Account((relog) => {
  const me = account.me;
  document.body.dataset.member = me ? '1' : '';
  ui.membersOpen = account.config.members;
  ui.notice(account.config.shop, account.config.app);
  appAccount(account); whatsNew(); appCard.offer(account.config.app, me?.items?.includes('hat_dj'));
  ui.compRow(account.config);
  game.setSeason(liveSeason(account.config.shop, Date.now()));
  if (me) ui.setColor(me.color);
  const send = (p) => fetch('/api/me/prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefs: p }), keepalive: true }).catch(() => {});
  if (syncPrefs(me ? send : null, me?.prefs)) drawHints();
  if (!room) dress(panels.draft);
  panels.sync(); warning?.sync();
  if (relog) { net.reconnect(); panels.refreshPending(); }
});
// Ana ekranda karakter sürüklenerek döner
{
  const c = document.getElementById('scene'); let x = null;
  c.addEventListener('pointerdown', (e) => { if (!room || game.fitting) { x = e.clientX; c.setPointerCapture(e.pointerId); } });
  c.addEventListener('pointermove', (e) => { if (x === null || (room && !game.fitting)) return; game.turnMenu((e.clientX - x) * 0.012); x = e.clientX; });
  for (const ev of ['pointerup', 'pointercancel']) c.addEventListener(ev, () => { x = null; });
}
panels = new Panels(account, {
  grouped: (n) => ui.setSquads(undefined, n),
  turn: (v) => game.turnMenu(v), paint: (i) => { ui.setColor(i); if (!room) dress(); },
  preview: (look, trail) => { dress(look); game.runTrail(trail); },
  opened: (id) => { if (id) ui.closeSheet(); game.setPanel(id); },
  inRoom: () => !!room,
  emote: (id) => { if (trying()) { game.tryTrail = null; game.bean.emote(id); } },
  party: (id) => { if (trying()) { game.particles.clear(); game.particles.party(id, { x: game.bean.root.position.x, y: game.bean.root.position.y, z: game.bean.root.position.z + 1.5 }, 'enter', game.boom(id)); play('enter'); } },
 toast: (t) => ui.toast(t), sound: play, joinCup: () => enter('quick', undefined, { queue: 'cup' }), cupNow, shareCard: (c) => share.card(c), colorOf: () => ui.color, net,
});
voice = new Voice({ net, toast: (t) => ui.toast(t), sound: play, color: () => ui.color, onChange: () => talkUi?.draw(), onTalk: (vid, on) => talkUi?.talk(vid, on) });
talkUi = new VoiceUi({
  voice, ui, sound: play, pics: () => panels.pics, bean: (pid) => (room ? game.beanOf(pid) : null),
  hides: (pid) => { const p = room?.players.find((x) => x.id === pid); return !p || p.side === 'hide'; },
  me: () => ({ member: !!account.me, color: ui.color, look: account.me?.look || null }),
  block: async (id) => { try { await account.act('/friends/block', { id }); ui.toast('Engellendi'); panels.refreshPending(); return true; } catch (e) { ui.toast(e.message); return false; } },
});
panels.voiceBar = () => talkUi.bar();
// Dik telefonda ana ekran kartı, uzayan hesap kartının altında kalmasın
new ResizeObserver(([e]) => document.body.style.setProperty('--acc', `${Math.ceil(e.target.offsetHeight)}px`)).observe(document.getElementById('account'));
warning = new Warning(account, { busy: () => !!room && ['COUNTDOWN', 'RACING'].includes(room.state), sound: play, toast: (t) => ui.toast(t) });
/** Turnuva sayacı sunucu saatiyle işler; cihaz saati yanlış olabilir. */
function cupNow() { return net.now(); }
/** Kostüm denenebilen yerler: ana ekran ve lobi. */
function trying() { return !room || room.state === 'LOBBY'; }
/** Açılış perdesini kaldırır. */
function booted() {
  const boot = document.getElementById('boot');
  document.body.dataset.ready = '1'; window.bootStep?.(100);
  boot?.classList.add('bye'); setTimeout(() => boot?.remove(), 380);
}
/** Ana ekrandaki karakter: denenen ya da kayıtlı görünüm. */
function dress(look) {
  game.draft = look || null;
  if (room) { game.bean.setLook((room.state === 'LOBBY' && look) || game.me.look); return; }
  const me = account.me, hide = me?.incognito && !look;
  let L = look || me?.look || {};
  // Gizli gezen yetkili, ana ekranda da başkalarının gördüğü halini görür
  if (hide) L = Object.fromEntries(Object.entries(L).map(([k, id]) => [k, ITEM[id]?.rank ? null : id]));
  game.bean.setLook(L);
  game.bean.setColor(ui.color);
  game.bean.setRole(hide ? null : me?.role);
  game.bean.setLeague(account.config.shop?.ranked?.on ? me?.league?.rank ?? null : null);
  game.bean.setName(me?.nick ? withClub(me.nick, account.config.shop?.clubs?.on ? me.club?.tag : null) : '');
}
game.replay.onDraw = (clip) => overlay(clip, ui.shareName);
startApp({ ui, net, account, game, panels, enter, room: () => room }).catch((e) => console.error('[uygulama]', e));
appRoom(null);
// Karakter kıyafetini giymeden ve ilk kare çizilmeden oyun gösterilmez
const dressed = account.init().then(() => { panels.refreshPending(); });
Promise.race([dressed, new Promise((r) => setTimeout(r, 8000))]).finally(() => requestAnimationFrame(() => requestAnimationFrame(booted)));

game.input.onReady = toggleReady;
game.input.onShow = showOff;
game.input.onEsc = () => { relock = true; pause(); };
// Menünün dışına tıklamak da oyuna döndürür
document.getElementById('scene').addEventListener('pointerdown', () => { if (ui.sheetId === 'pause') ui.closeSheet(); });
addEventListener('keydown', (e) => {
  const d = { ArrowUp: 'up', ArrowDown: 'down' }[e.key];
  if (d && ui.sheetId === 'pause') { e.preventDefault(); pad.step(d); }
});
// ---- İfade tekerleği: T basılıyken açılır, fareyle seçilir, bırakınca gönderilir ----
const say = (what) => { if (room) net.send('say', what); };
game.input.onWheel = (open, send) => {
  if (open) {
    const at = game.input.wheel, role = room?.players.find((p) => p.id === game.me?.id)?.role;
    if (at.staff && !role) {
      game.input.wheel = null;
      if (room && account?.me?.role) ui.toast('Gizli gezerken özel ifadeler kapalı');
      return;
    }
    if (at.duo && !game.duo.can) { game.input.wheel = null; if (room) ui.toast('Ortak kutlama lobide ve tur bitince yapılır'); return; }
    // Dokunarak açılan tekerlek, seçim yapılınca kapanır
    if (room) ui.wheel(at, account?.me?.items || [], (w) => { say(w); if (!at.code) game.input.closeWheel(false); }, role);
    else game.input.wheel = null;
    return;
  }
  const id = ui.wheel(null);
  if (send && id) say(id);
};
game.input.onNumber = (n) => { if (n >= 1 && n <= 4) { const e = wheelList(account?.me?.items || [])[n - 1]; if (e) say(e.id); } else say((n + 5) % 10); };
function setQuiet(q) { game.quiet = q; setPref('quiet', q); }
game.quiet = prefs.quiet;
onPref((k, v) => { if (k === 'quiet') game.quiet = v; });
drawHints();
lesson = new Lesson(game);
trial = game.trial = new Trial({
  ui, game, api: (path) => account.api('GET', path), me: () => account.me, off: () => account.config.shop?.mapsOff || [],
  enter: (id) => enter('create', undefined, { trial: id }),
});
let retryAt = 0;
/** Süre yarışında koşuyu baştan alır. */
async function retry() {
  if (!room?.trial || performance.now() - retryAt < 600) return;
  retryAt = performance.now(); play('click'); ui.closeSheet();
  const r = await net.request('again', {});
  if (r.error) ui.toast(r.error);
}

const music = new Music(() => net.now());
const shownSheet = () => (!document.getElementById('sheet').hidden && document.getElementById('sheet')) || null;
const pad = new Pad(game.input, {
  changed: () => {},
  // Lobide ve yarışta karakter yürür; pencere açıkken ya da ana ekrandayken odak gezer
  busy: () => !room || !!panels.open || !!shownSheet() || lobbyMenu || room.state === 'FINISHED',
  scope: () => shownSheet() || (panels.open && document.getElementById('panel')) || (room?.state === 'LOBBY' && lobbyMenu ? document.getElementById('lobby') : room?.state === 'FINISHED' ? document.getElementById('podium') : null),
  // Menü düğmesi: lobide paneli gezmeyi açar, yarışta ayarları
  start: () => {
    if (!room) return;
    if (room.state === 'LOBBY') { lobbyMenu = !lobbyMenu; if (lobbyMenu) pad.step('down'); else document.activeElement?.blur?.(); } else if (shownSheet()) ui.closeSheet(); else pause();
  },
  back: () => { if (lobbyMenu) { lobbyMenu = false; document.activeElement?.blur?.(); } },
});
let lobbyMenu = false;
ui.setMuted(isMuted());
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__parkur = { game, net, ui, voice, talkUi, get account() { return account; }, get panels() { return panels; }, get lesson() { return lesson; }, get trial() { return trial; }, get music() { return music; } };

// Harita seçen ya da ekranla uğraşan sahip, dalmış sayılmasın
let actAt = 0;
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => {
  if (room?.state !== 'LOBBY' || room.host !== myId || performance.now() - actAt < 3000) return;
  actAt = performance.now(); net.send('act');
}, { passive: true });
// iPhone sesi ancak parmak kalkarken açtırır
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, unlockAudio, { passive: true });
// iPhone iki parmakla sayfayı büyütmesin
addEventListener('gesturestart', (e) => e.preventDefault());

/** Telefonda tam ekran; destekleyen cihazda ekran yan kilitlenir. */
const full = document.getElementById('full');
full.hidden = !app && !document.fullscreenEnabled;
full.addEventListener('click', async () => {
  if (app) { toggleFull(); return; }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await navigator.keyboard?.lock?.(['Escape']).catch(() => {}); await screen.orientation?.lock?.('landscape').catch(() => {}); }
  } catch { ui.toast('Bu tarayıcı tam ekrana izin vermiyor'); }
});
document.addEventListener('fullscreenchange', () => { full.textContent = document.fullscreenElement ? 'Tam ekrandan çık' : 'Tam ekran'; });
let turned = false;
function hintTurn() {
  if (turned || !document.body.dataset.touch || innerWidth > innerHeight) return;
  turned = true; ui.toast('Telefonu yan çevirirsen daha geniş görürsün');
}

let relock = false;
/** Esc menüsü: açık başka bir pencere yoksa gelir. */
function pause() {
  if ((!room && !app) || entering || panels?.open || shownSheet() || warning?.box.open || document.body.dataset.test || document.body.dataset.ready !== '1') return;
  if (document.pointerLockElement) relock = true;
  game.input.closeWheel(false); game.input.release();
  ui.pauseSheet();
}
function resume() {
  play('click'); ui.closeSheet(); document.activeElement?.blur?.();
  if (!relock || !room) return;
  relock = false;
  // Tarayıcı, Esc'ten sonra fareyi yaklaşık bir saniye yeniden kilitletmez
  const c = document.getElementById('scene'), lock = () => c.requestPointerLock?.();
  lock()?.catch?.(() => setTimeout(() => { if (room && game.input.enabled && !shownSheet() && !panels.open) lock()?.catch?.(() => {}); }, 1300));
}

function toggleReady() {
  if (room?.trial) { retry(); return; }
  if (room?.state !== 'LOBBY' || (room.host === myId && !(room.quick && room.auto))) return;
  play('click');
  net.send('ready', !room.players.find((p) => p.id === myId).ready);
}

/** Yetkilinin gösteri düğmesi; izni ve bekleme süresini sunucu denetler. */
async function showOff() {
  if (!room?.players.find((p) => p.id === myId)?.role || (room.state !== 'LOBBY' && room.state !== 'FINISHED')) return;
  const r = await net.request('show', {});
  if (r.error) ui.toast(r.error);
}

function toMenu(msg) {
  panels.close();
  room = null; myId = 0;
  history.replaceState(null, '', location.pathname + keepTransport());
  game.setRoom(null);
  lesson.stop(); trial.room(null); photo.check(); music.set('lobby');
  dress(); talkUi.draw();
  ui.showMenu(msg); appRoom(null);
  account.refresh().catch(() => {});
  panels.refreshPending();
}
function keepTransport(code) {
  const q = new URLSearchParams(location.search);
  q.delete('oda'); q.delete('k');
  if (code) q.set('oda', code);
  return q.size ? `?${q}` : '';
}

/** Kimliksiz günlük sayım: tarayıcı yalnızca ilk ve son oynadığı günü hatırlar. */
const fromShare = new URLSearchParams(location.search).get('k') === 'p';
async function countDay() {
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const first = read('parkur.ilk'), last = read('parkur.son');
  const day = await net.request('today', { first, last, phone: matchMedia('(pointer: coarse)').matches, shared: fromShare });
  if (typeof day !== 'string') return;
  try { if (!first) localStorage.setItem('parkur.ilk', day); localStorage.setItem('parkur.son', day); } catch { /* gizli mod */ }
}
let showDone = false;
/** İlk şovunu sonuna kadar oynayan yeni oyuncu bir kez bildirilir. */
function countShow() {
  if (showDone) return;
  showDone = true;
  try { if (localStorage.getItem('parkur.sov')) return; localStorage.setItem('parkur.sov', '1'); } catch { return; }
  net.send('stat', 'firstShow');
}

let entering = false;
async function enter(how, code, extra) {
  if (entering) return;
  entering = true;
  play('click'); ui.error(''); ui.busy(true);
  if (how === 'quick' && !extra?.queue && !extra?.weekly && !extra?.extra) extra = { squad: ui.squadNow, ...extra };
  // Botlar gelsin mi, oyun kendiliğinden başlasın mı: ana ekrandaki ya da Oda kur sayfasındaki seçim
  if (how === 'quick' && !extra?.queue) extra = { ...extra, bots: prefs.qBots, auto: prefs.qAuto };
  if (how === 'create' && !extra?.lesson && !extra?.trial) extra = { ...extra, bots: prefs.cBots, auto: prefs.cAuto };
  const res = await net.request(how, { ...ui.profile, ...extra, code });
  entering = false; ui.busy(false);
  if (res.error) { if (room) toMenu(res.error); else ui.error(res.error); return; }
  document.activeElement?.blur?.();
  panels.close(); ui.closeSheet();
  myId = res.id;
  applyRoom(res.room);
  hintTurn();
  countDay();
  if (res.renamed) ui.toast('Bu isim kullanılamıyor, adın Oyuncu oldu');
  history.replaceState(null, '', location.pathname + keepTransport(room.code));
}

function applyRoom(r) {
  if (!r.players.some((p) => p.id === myId)) return;
  room = r;
  game.setRoom(r, myId); trial.room(r); photo.check();
  ui.setRoom(r, myId); appRoom(r);
  setTimeout(() => warning.sync()); talkUi.heads();
  if (r.state !== 'LOBBY') { lobbyMenu = false; if (panels.open) panels.close(); }
  if (r.state === 'FINISHED' && !r.lesson && !r.practice) countShow();
  if (r.lesson && r.state !== 'FINISHED') { if (!lesson.on) lesson.start(); } else lesson.stop();
  hushed = game.night.hush; tune();
}

/** Müzik: Sandalye Kapmaca'da susar. */
let hushed = false;
function tune() { const r = room; if (r) music.set(hushed ? null : songFor(r, game.map), r.final && !r.single && !r.extra && r.state === 'RACING' ? r.endsAt - 20000 : 0); }

net.on('room', (r) => { if (myId && !entering) applyRoom(r); });
net.on('tm', (d) => { game.onTeam(d); ui.score(d); });
net.on('paint', (d) => { game.team.onPaint(d); if (room?.teams) ui.score({ ...room.teams, score: d.score }); });
net.on('s', (s) => game.snapshot(s));
net.on('hd', (d) => game.hide.load(d));
net.on('gm', (d) => { game.onGm(d); if (game.night.hush !== hushed) { hushed = game.night.hush; tune(); } });
net.on('hit', (h) => game.onHit(h));
net.on('correct', (p) => game.onCorrect(p));
net.on('door', (d) => game.onDoor(d));
net.on('fake', (d) => game.onFake(d));
net.on('fx', (f) => {
  if (f.k === 'duo') return game.duo.ask(f);
  if (f.k === 'duoGo') return game.duo.go(f);
  if (f.k === 'duoEnd') return game.duo.end(f);
  if (game.hide.fx(f)) return;
  if (f.k === 'sink') game.onSink(f.id);
  else if (f.k === 'show' || f.k === 'enter') game.onParty(f);
  else if (f.k === 'grab') game.onGrab(f);
  else if (f.k === 'free') game.onFree(f);
  else if (f.k === 'tail') game.onTail(f);
  else if (f.k === 'bombs') game.onBombs(f);
  else if (f.k === 'boom') game.onBoom(f);
  else if (f.k === 'crown') game.onCrown(f);
  else if (f.k === 'emote' || f.k === 'say') game.onSay(f);
  else if (f.k === 'yardGoal') game.onYardGoal(f);
  else game.onPushFx(f);
});
net.on('tile', (d) => game.onTile(d));
net.on('idle', (w) => { if (w.left) play('fake'); ui.idle(w.left ? w : null); });
net.on('reward', (r) => { ui.reward(r); if (r.levels?.length || r.quests?.length || r.achievements?.length || r.season?.got.length) play('checkpoint'); });
net.on('comp', (r) => {
  const text = compText(r);
  if (!(room?.comp && room.state === 'FINISHED' && ui.compResult(text, r))) ui.toast(text);
  if (r.to > r.from) play('checkpoint');
  account.refresh().catch(() => {});
});
net.on('go', ({ code }) => { if (room?.comp && room.state === 'LOBBY') enter('join', code); });
net.on('kicked', ({ msg }) => toMenu(msg));
net.on('announce', ({ text }) => { play('checkpoint'); ui.announce(text); });
net.on('config', () => account.loadConfig());
/** Panelden yazılan yenilikler: daha önce oynamış olana bir kez gösterilir. */
function whatsNew() {
  const w = account?.config.shop?.whatsnew;
  if (!w || room || entering || document.body.dataset.test || panels?.open || shownSheet() || document.body.dataset.ready !== '1') return;
  let old = null, first = null;
  try { old = Number(localStorage.getItem('parkur.yeni')); first = localStorage.getItem('parkur.ilk'); localStorage.setItem('parkur.yeni', w.id); } catch { return; }
  if (old !== w.id && first) ui.newsSheet(w);
}
// ---- Site güncellendi: ana ekrandaki sayfa kendini yeniler, odadaki oyuncu odadan çıkınca yenilenir ----
let fresh = '', freshAt = 0;
net.on('build', (b) => { fresh = b === BUILD ? '' : b; freshAt = performance.now() + 1500 + Math.random() * 6000; });
function renew() {
  if (!fresh || room || entering || document.body.dataset.test || performance.now() < freshAt || panels.open || shownSheet() || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
  // Aynı sürüm için bir kez denenir; araya giren önbellek eskisini verirse döngüye girmesin
  try { if (sessionStorage.getItem('parkur.surum') === fresh) { fresh = ''; return; } sessionStorage.setItem('parkur.surum', fresh); } catch { return; }
  location.reload();
}
net.on('account', ({ msg, relog }) => {
  if (relog) { account.init(true); return; }
  if (msg) ui.toast(msg);
  account.refresh().catch(() => {});
});
net.on('mail', ({ quiet, all }) => {
  // Herkese giden mektupta istekler birkaç saniyeye yayılır
  setTimeout(() => account.refresh().then(() => { if (!quiet && account.me) { play('checkpoint'); ui.toast('Yeni mektubun var'); } }).catch(() => {}), all ? Math.random() * 6000 : 0);
});
net.on('evicted', () => toMenu('Hesabın başka bir pencerede odaya girdi.'));
net.on('invited', (i) => { play('checkpoint'); ui.invited(i, (code) => enter('join', code)); });
// Grup: davet, liste ve liderin odasına birlikte giriş
net.on('party', (g) => { const had = panels.group; panels.setGroup(g); if (g) appCard.hide(); if (g && !had) ui.toast('Artık aynı gruptasınız'); if (!g && had) ui.toast('Gruptan ayrıldın'); });
net.on('partyInvite', ({ from, nick }) => { play('checkpoint'); ui.ask(`${nick} seni grubuna çağırıyor`, async () => { const r = await net.request('partyJoin', from); if (r.error) ui.toast(r.error); }); });
net.on('partyGo', ({ code, from }) => {
  if (room?.code === code) return;
  if (!room || room.state === 'LOBBY' || room.state === 'FINISHED' || room.lesson || room.trial) { ui.toast(`${from} grubu oyuna götürüyor`); enter('join', code); } else { play('checkpoint'); ui.invited({ from, code }, (c) => enter('join', c)); }
});
net.on('social', ({ kind }) => {
  if (kind === 'request') ui.toast('Yeni arkadaşlık isteğin var');
  if (kind === 'accepted') ui.toast('Arkadaşlık isteğin kabul edildi');
  panels.refreshPending();
  if (panels.open === 'friends') panels.render();
});
net.on('disconnect', () => { panels.setGroup(null); if (room) ui.toast('Bağlantı koptu, yeniden bağlanılıyor'); });
net.on('connect', () => { if (room) enter('join', room.code); });

setInterval(() => {
  const c = ui.tick(net.now());
  if (c) play(c === 'KOŞ!' ? 'go' : 'tick');
  lesson.tick();
}, 50);
setInterval(() => { if (!room) { ui.cupTick(); ui.weeklyCard(); renew(); whatsNew(); } }, 1000);
setInterval(() => ui.network(net.transport, net.rtt, net.tunnel), 1000);
