import { freeMouse } from './input.js';
import { withClub } from '/shared/clubs.js';
import { COLORS, NAME_MAX, CODE_LEN, MAX_PLAYERS, PHRASES, BOT_FILL, SQUAD_FILL } from '/shared/constants.js';
import { HIDE } from '/shared/hide.js';
import { EXTRA, EXTRA_IDS, extraOn } from '/shared/extra.js';
import { BOSSES } from '/shared/boss.js';
import { GAMES, NIGHT, gameOf } from '/shared/party.js';
import { MAPS, KIND_NAMES, mapAt, twistList, RULES, weeklyRule, ruleEnds } from '/shared/maps.js';
import { TEAMS } from '/shared/maps/team.js';
import { slotNeed, SQUADS, SQUAD_SIZES, SQUAD_NAMES, squadOn } from '/shared/show.js';
import { FRUITS } from '/shared/maps/survival.js';
import { drawFruit } from './fruits.js';
import { TIER_NAMES } from '/shared/growth.js';
import { STEP_POINTS } from '/shared/seasons.js';
import { cupState, cupText, leagueMark, rankedNodes } from './league.js';
import { hint } from './hint.js';
import { optionNodes } from './options.js';
import { prefs, setPref, onPref } from './prefs.js';
import { wheelList, duoList } from './wheel.js';
import { ITEM, RANK_NAMES, STAFF_EMOTES, canWear } from '/shared/cosmetics.js';

export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
/** Yetki rozeti; rol yoksa null. */
export const badge = (role) => (role === 'bot' ? el('span', 'badge bot', 'Bot') : RANK_NAMES[role] ? el('span', 'badge ' + role, RANK_NAMES[role]) : null);
export const fmt = (ms) => {
  const t = Math.max(0, Math.floor(ms / 100)), m = Math.floor(t / 600);
  return `${m}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`;
};
const clockText = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const load = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* gizli mod */ } };

export const button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', fn); return b; };
const SLOT_NAMES = { race: '1. tur', survival: 'Hayatta kalma', race2: '2. yarış', final: 'Final', single: 'Harita' };
const teamMark = (t) => { const m = el('b', 'tm t' + t, TEAMS[t].mark); m.title = TEAMS[t].name; return m; };
/** Tanıtım kartındaki takım satırı. */
const teamText = (room, id) => { const t = TEAMS[room.players.find((p) => p.id === id)?.team], [a, b] = room.teams?.size || [0, 0]; return `${t ? `${t.mark} ${t.name} takımdasın, ` : ''}${a} - ${b}${a === b ? '' : `, eksik takım ${mapAt(room.map).team === 'paint' ? 'daha geniş boyar' : 'bir önde başlar'}`}`; };
const LEVELS = { 1: 'Kolay', 2: 'Orta', 3: 'Zor' };
const mapById = (id) => MAPS.find((m) => m.id === id);
/** Haritanın oyun içi görüntüsü; id yoksa soru işareti. Yeni harita eklenince public/maps/<id>.webp de eklenir. */
const mapPic = (id, cls = 'pic') => {
  if (!id) return el('span', cls + ' ask', '?');
  const i = el('img', cls);
  i.alt = ''; i.width = 480; i.height = 270; i.decoding = 'async'; i.src = `maps/${id}.webp`;
  i.addEventListener('error', () => i.replaceWith(mapPic(null, cls)), { once: true });
  return i;
};

/** Takım şovunda aynı takımda olanlar. */
const matesOf = (room, id) => { const s = room.players.find((p) => p.id === id)?.squad; return s == null ? [] : room.players.filter((p) => p.squad === s); };
/** Turun özel kuralı ve sürprizleri; "Çifte sürpriz" kendini sürprizleriyle gösterir. */
const extras = (room) => [room.rule && room.rule !== 'cifte' && RULES[room.rule], ...twistList(room.twist)].filter(Boolean);
const squadMark = (s) => { const m = el('b', 'sq', SQUADS[s].name); m.style.setProperty('--sq', SQUADS[s].color); return m; };

export class UI {
  constructor(actions) {
    this.actions = actions;
    this.squad = Number(load('parkur.squad', 1)) || 1; this.setSquads(null);
    $('call').addEventListener('click', () => { const b = $('callList'); b.hidden = !b.hidden; if (!b.hidden) actions.callList(); });
    this.color = Math.min(COLORS.length - 1, Math.max(0, Number(load('parkur.color', Math.floor(Math.random() * 7))) || 0));
    const name = $('name');
    name.maxLength = NAME_MAX; name.value = load('parkur.name', '');
    name.addEventListener('input', () => save('parkur.name', name.value));

    const names = ['Pembe', 'Turuncu', 'Sarı', 'Yeşil', 'Turkuaz', 'Mavi', 'Mor', 'Fuşya', 'Kırmızı', 'Krem'];
    COLORS.forEach((c, i) => {
      const label = el('label', 'swatch'), r = el('input');
      r.type = 'radio'; r.name = 'color'; r.checked = i === this.color; r.setAttribute('aria-label', names[i]);
      label.style.setProperty('--c', c);
      r.addEventListener('change', () => { this.color = i; save('parkur.color', i); actions.color(i); });
      label.append(r, el('span'));
      $('colors').append(label);
    });

    const code = $('code');
    code.maxLength = CODE_LEN;
    code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
    code.value = (new URLSearchParams(location.search).get('oda') || '').toUpperCase().slice(0, CODE_LEN);
    // Davet bağlantısı Windows'ta uygulamada da açılabilir
    const windows = /Windows NT/.test(navigator.userAgent) && !window.parkurApp;
    this.appLink = () => { const b = $('openApp'); b.hidden = !windows || !this.appLive || code.value.length !== CODE_LEN || !location.search.includes('oda='); };
    $('openApp').addEventListener('click', () => { location.href = `parkuronline://oda?kod=${code.value}`; this.toast('Uygulama açılmadıysa önce indirmen gerekir: ' + location.host + '/indir'); });
    $('weekly').addEventListener('click', () => { actions.known(); actions.enter('quick', undefined, { weekly: true }); });
    for (const id of EXTRA_IDS) $(id + 'Btn').addEventListener('click', () => { actions.known(); actions.enter('quick', undefined, { extra: id }); });
    $('quick').addEventListener('click', () => { if (actions.isNew()) this.firstSheet(); else actions.enter('quick'); });
    $('ranked').addEventListener('click', () => this.rankedSheet());
    $('cup').addEventListener('click', () => actions.cup());
    $('toQuick').addEventListener('click', () => actions.enter('quick'));
    $('create').addEventListener('click', () => this.createSheet());
    this.drawPlay(); onPref((k) => { if (k === 'qBots' || k === 'qAuto') this.drawPlay(); });
    $('browse').addEventListener('click', () => this.roomsSheet());
    $('sheetClose').addEventListener('click', () => this.closeSheet());
    addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.repeat) return;
      // Kilit açılınca açılan menüyü aynı basış geri kapatmasın
      if (this.sheetId === 'pause' && performance.now() - this.pauseAt < 300) return;
      if (this.sheetId) this.closeSheet(); else if (e.isTrusted) actions.escape();
    });
    $('start').addEventListener('click', async () => { $('start').disabled = true; await actions.host('start'); $('start').disabled = false; });
    $('joinForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (code.value.length !== CODE_LEN) { this.error(`Oda kodu ${CODE_LEN} karakter olmalı.`); code.focus(); return; }
      actions.enter('join', code.value);
    });
    $('ready').addEventListener('click', (e) => { if (this.run) e.currentTarget.blur(); actions.ready(); });
    $('yardBtn').addEventListener('click', (e) => { e.currentTarget.blur(); this.run = !this.run; this.yardMode(); });
    $('people').addEventListener('click', (e) => { e.currentTarget.blur(); if (this.sheetId === 'people') this.closeSheet(); else this.peopleSheet(); });
    $('leave').addEventListener('click', actions.leave);
    $('quitApp').hidden = !actions.quit; $('quitApp').addEventListener('click', () => actions.quit());
    $('show').addEventListener('click', (e) => { e.currentTarget.blur(); actions.show(); });
    $('mute').addEventListener('click', actions.mute);
    const more = (on) => { document.body.dataset.more = on ? '1' : ''; $('more').setAttribute('aria-expanded', on); };
    $('more').addEventListener('click', () => more(!document.body.dataset.more));
    $('corner').addEventListener('click', (e) => { if (e.target.closest('button')) more(false); });
    $('settings').addEventListener('click', (e) => { e.currentTarget.blur(); if (this.sheetId === 'settings') this.closeSheet(); else this.settingsSheet(); });
    $('learn').addEventListener('click', actions.learn);
    $('trial').addEventListener('click', () => actions.trial.pick());
    for (const id of ['retry', 'trialAgain']) $(id).addEventListener('click', (e) => { e.currentTarget.blur(); actions.trial.again(); });
    $('trialHome').addEventListener('click', actions.leave);
    $('trialMaps').addEventListener('click', () => { actions.leave(); actions.trial.pick(); });
    $('lessonSkip').addEventListener('click', actions.leave);
    $('lessonHome').addEventListener('click', actions.leave);
    $('lessonPlay').addEventListener('click', () => { actions.leave(); actions.enter('quick'); });
    $('skip').addEventListener('click', () => actions.host('skip'));
    for (const b of document.querySelectorAll('.again')) b.addEventListener('click', actions.again);
    $('specPrev').addEventListener('click', () => actions.watch(-1));
    $('specNext').addEventListener('click', () => actions.watch(1));
    $('copy').addEventListener('click', async () => {
      const url = `${location.origin}${location.pathname}?oda=${this.room.code}`;
      try { await navigator.clipboard.writeText(url); this.toast('Davet bağlantısı kopyalandı'); }
      catch { this.toast(`Oda kodu: ${this.room.code}`); }
    });
    actions.color(this.color);
  }

  get profile() { return { name: $('name').value, color: this.color }; }
  error(msg) { $('error').textContent = msg || ''; }
  /** Üyenin rengi hesabından gelir. */
  setColor(i) { this.color = i; const r = document.querySelectorAll('#colors input')[i]; if (r) r.checked = true; }
  busy(v) { for (const id of ['quick', 'weekly', ...EXTRA_IDS.map((x) => x + 'Btn'), 'ranked', 'create', 'browse', 'join']) $(id).disabled = v; }
  setMuted(m) { $('mute').setAttribute('aria-pressed', m); $('mute').textContent = m ? 'Ses kapalı' : 'Ses açık'; }

  /** Sorun bildirme: gönderilecek bilgiler önce gösterilir. */
  problemSheet() {
    const t = el('textarea', 'long'), info = this.actions.info(), err = el('p', 'err');
    Object.assign(t, { maxLength: 600, rows: 5, placeholder: 'Ne oldu, ne yaparken oldu?' }); t.setAttribute('aria-label', 'Sorunun'); err.setAttribute('role', 'alert');
    const b = button('btn', 'Gönder', async () => {
      b.disabled = true; err.textContent = '';
      try { await this.actions.problem(t.value, info); this.closeSheet(); this.toast('Teşekkürler, sorunu aldık'); } catch (e) { err.textContent = e.message; b.disabled = false; }
    });
    this.sheet('problem', 'Sorun bildir', [t, el('p', 'sub', 'Yazdığınla birlikte şunlar da gider:'), el('p', 'infoline', info), err, b]);
    t.focus();
  }
  /** Güncellemeden sonra bir kez açılan pencere. */
  newsSheet({ title, text }) { const u = el('ul', 'newlist'); u.append(...text.split('\n').map((l) => el('li', '', l))); this.sheet('news', title, [u, button('btn', 'Tamam', () => this.closeSheet())]); }
  settingsSheet() {
    const draw = () => this.sheet('settings', 'Ayarlar', optionNodes({ quiet: this.actions.quiet, problem: () => this.problemSheet(), voice: this.actions.voice?.options, redraw: () => { const y = $('sheetBody').scrollTop; draw(); $('sheetBody').scrollTop = y; } }));
    draw();
  }
  /** Esc menüsü. Oyun arkada sürer; ana ekranda yalnızca uygulamada açılır. */
  pauseSheet() {
    const r = this.room, a = this.actions, me = r?.players.find((p) => p.id === this.myId), solo = r && (r.lesson || r.trial);
    const run = r && r.state !== 'LOBBY' && r.state !== 'FINISHED', go = (text, cls, fn) => button('btn ' + cls, text, fn);
    if (this.sheetId !== 'pause') this.pauseAt = performance.now();
    this.sheet('pause', 'Menü', [
      run && el('p', 'sub', r.comp && me?.alive ? 'Oyun arkada devam ediyor. Şimdi çıkarsan son sıralarda sayılırsın.' : 'Oyun arkada devam ediyor.'),
      go(r ? 'Devam et' : 'Geri dön', 'big', () => a.resume()),
      a.voice?.bar(),
      r?.trial && go('Baştan başla', '', () => a.trial.again()),
      a.canPhoto?.() && go('Fotoğraf çek', '', () => { this.closeSheet(); a.photo(); }),
      go('Ayarlar', '', () => this.settingsSheet()),
      r && !solo && go('Oyuncular', '', () => this.peopleSheet()),
      r && go(solo ? 'Ana ekrana dön' : 'Odadan çık', 'exit', () => a.leave()),
      a.quit && go('Oyunu kapat', r ? '' : 'exit', () => a.quit()),
    ].filter(Boolean));
  }
  /** İlk kez oynayana alıştırma önerisi. */
  firstSheet() {
    this.sheet('first', 'İlk kez mi oynuyorsun?', [
      this.option('Alıştırma yap', 'Bir dakikada koşmayı, dalmayı, tutunmayı ve itmeyi öğren.', () => this.actions.learn(), 'main'),
      this.option('Doğrudan oyna', 'Alıştırmayı sonra ana ekrandan açabilirsin.', () => { this.actions.known(); this.closeSheet(); this.actions.enter('quick'); }),
    ]);
  }

  // ---- Dereceli ve turnuva ----
  /** Ana ekrandaki düğmeler: kapalı olan görünmez. */
  compRow({ shop, cup, members }) {
    this.cup = members ? cup : null;
    $('ranked').hidden = !(members && shop?.ranked?.on); this.setSquads(shop?.squads || null); this.weeklyCard(shop || null);
    $('cup').hidden = !this.cup;
    $('compRow').hidden = $('ranked').hidden && $('cup').hidden;
    document.body.dataset.comps = $('compRow').hidden ? '' : '1';
    this.cupTick();
  }
  /** Ana ekrandaki haftalık mod kartı. */
  weeklyCard(shop = this.shopCfg) {
    this.shopCfg = shop; for (const x of EXTRA_IDS) { $(x + 'Btn').hidden = !extraOn(x, shop); $(x + 'Btn').title = EXTRA[x].text; }
    const at = this.actions.cupNow(), now = at > 1e12 ? at : Date.now(), id = weeklyRule(shop, now), b = $('weekly');   // sunucu saati daha gelmediyse kendi saati
    b.hidden = !id; if (!id) return;
    const r = RULES[id], left = ruleEnds(now) - now, d = Math.floor(left / 86400e3);
    const text = `${r.text}. ${shop?.weekly?.pick ? '' : d ? `${d} gün kaldı` : `${Math.max(1, Math.ceil(left / 3600e3))} saat kaldı`}`;
    if (b.textContent !== `${r.icon}Bu hafta: ${r.name}${text}`) b.replaceChildren(el('i', '', r.icon), el('strong', '', `Bu hafta: ${r.name}`), el('small', '', text));
  }
  cupTick() {
    if (!this.cup) return;
    const now = this.actions.cupNow(), text = cupText(this.cup, now);
    $('cupName').textContent = this.cup.name; $('cupTime').textContent = text;
    $('cup').classList.toggle('live', cupState(this.cup, now) === 'live');
    for (const e of document.querySelectorAll('[data-cup]')) if (e.textContent !== text) e.textContent = text;
  }
  rankedSheet() {
    const { actions } = this;
    this.sheet('ranked', 'Dereceli', rankedNodes({ me: actions.me(), option: (...a) => this.option(...a), play: () => { actions.known(); actions.enter('quick', undefined, { queue: 'ranked' }); }, board: () => actions.board('league') }));
  }
  /** Şov sonundaki lig ya da turnuva puanı; podyum açık değilse false. */
  compResult(text, r) {
    const p = el('p', r.kind === 'cup' || r.delta >= 0 ? 'gain' : '', text);
    if (r.kind !== 'cup') p.prepend(leagueMark(r.to), ' ');
    $('compResult').replaceChildren(p);
    return true;
  }

  showMenu(msg) {
    this.room = null; $('big').textContent = ''; this.lastCount = ''; this.wheel(null); this.idle(null); this.fruit(null); this.closeSheet();
    document.body.dataset.screen = 'menu';
    this.error(msg);
  }

  setRoom(room, myId) {
    const old = this.room;
    this.room = room; this.myId = myId;
    const me = room.players.find((p) => p.id === myId);
    document.body.dataset.screen = room.state.toLowerCase();
    document.body.dataset.spectator = me.racer ? '' : '1';
    document.body.dataset.staff = me.role ? '1' : '';
    // Elenen ya da şovu izleyen, hızlı oyunda yeni odaya geçebilir
    document.body.dataset.comp = room.comp ? '1' : '';
    $('toQuick').hidden = !(room.comp?.late && room.state === 'LOBBY');
    document.body.dataset.again = ((room.quick && room.auto) || room.open) && !me.alive && room.state !== 'LOBBY' && !room.practice ? '1' : '';
    document.body.dataset.skip = room.botsOnly && room.host === myId ? '1' : '';
    const map = mapAt(room.map);
    document.body.dataset.lesson = room.lesson ? '1' : ''; document.body.dataset.trial = room.trial ? '1' : '';
    document.body.dataset.kind = map.timed ? 'race' : 'arena';
    document.body.dataset.racer = me.racer ? '1' : '';
    // Tutmanın önemli olduğu haritada dokunmatik düğmesi büyür, kapalıysa kaybolur
    document.body.dataset.grab = map.tails || map.flying || map.team === 'egg' ? 'big' : room.grab === 'off' ? 'off' : '';
    document.body.dataset.mode = room.extra ? room.mode : ''; if (room.mode === 'night') document.body.dataset.grab = 'off'; else if (room.mode === 'boss') document.body.dataset.grab = 'big';
    if (!room.extra || room.state !== 'RACING') this.modeHud(null);
    document.body.dataset.hiding = room.hiding ? '1' : ''; if (!room.hiding || room.state !== 'RACING') this.hide(null);
    this.score(room.teams); this.squadBox(room); document.body.dataset.squads = room.squads ? '1' : '';
    $('stageNo').textContent = room.lesson ? 'Alıştırma' : room.trial ? 'Süre yarışı' : room.practice ? 'Deneme' : room.single ? 'Tek harita' : room.mode === 'boss' ? BOSSES[map.boss].level : room.mode === 'night' ? `Oyun ${room.stage}/${room.stages}` : `Tur ${room.stage}/${room.stages}`;
    const tw = extras(room), rule = RULES[room.rule];
    $('twist').hidden = !tw.length; $('twist').replaceChildren(...tw.map((x) => x.icon), ...(tw.length === 1 ? [el('span', '', ' ' + tw[0].name)] : [])); $('twist').title = tw.map((x) => `${x.name}: ${x.text}`).join('. ');
    $('ruleNote').hidden = !rule; if (rule) $('ruleNote').replaceChildren(el('i', '', rule.icon), el('strong', '', rule.name), el('span', '', rule.text));
    $('specHint').textContent = me.out ? room.extra ? 'Sıradaki oyunda yine varsın' : (matesOf(room, myId).some((p) => p.racer) ? 'Elendin, takımın geçerse sen de geçersin' : 'Elendin, izliyorsun') : 'Sonraki şovda sen de varsın';
    if (room.state !== 'RACING' || !me.racer) this.fruit(null);
    if (this.idleHost ? room.state !== 'LOBBY' || room.host !== myId : room.state !== 'RACING' || !me.racer) this.idle(null);
    // Oyuncu listesi ve bildirme penceresi her durumda açık kalabilir, yeni tur başlayınca kapanır
    if (this.sheetId === 'pause') { if (old?.state !== room.state) this.pauseSheet(); } else if (room.state === 'COUNTDOWN' ? old?.state !== 'COUNTDOWN' : room.state !== 'LOBBY' && !this.sheetPid && this.sheetId !== 'people' && this.sheetId !== 'settings' && this.sheetId !== 'share') this.closeSheet();
    if (this.sheetPid && !room.players.some((p) => p.id === this.sheetPid)) this.closeSheet();
    if (room.state === 'COUNTDOWN' && !room.lesson && !room.trial) this.intro(room, map);
    if (room.state === 'ROUND_END' && old?.state !== 'ROUND_END') this.roundEnd(room, me);
    $('call').hidden = me.level === null;
    if (me.level === null || room.state !== 'LOBBY') $('callList').hidden = true;
    $('roomKind').textContent = room.comp ? (room.comp.kind === 'cup' ? 'Turnuva' : 'Dereceli') : room.weekly && room.rule ? 'Haftalık mod' : room.extra && room.quick ? EXTRA[room.mode].name : room.quick ? (room.squad > 1 ? `Hızlı oyun, ${SQUAD_NAMES[room.squad].toLocaleLowerCase('tr')}` : 'Hızlı oyun') : room.open ? 'Herkese açık oda' : 'Özel oda';
    $('roomCode').textContent = room.comp ? room.comp.name || 'Rakip aranıyor' : room.code;
    this.yardMode();
    $('mapName').textContent = room.quick ? room.mode === 'boss' ? `Patron: ${map.name}` : room.mode === 'night' ? `${room.night.n} oyun, rastgele` : `İlk harita: ${map.name}` : 'Oyuncular';
    $('count').textContent = `${room.players.length}/${room.max}`;
    this.teamPick = room.state === 'LOBBY' && room.single && !!map.team && room.picks.single === map.id;
    const list = $('players'), hosting = room.host === myId, readies = room.quick && room.auto;   // kendiliğinden başlayan hızlı oyunda sahibi de Hazırım der
    document.body.dataset.host = hosting && !readies ? '1' : '';
    list.replaceChildren(...room.players.map((p) => {
      const li = el('li', p.ready ? 'on' : '');
      const dot = el('i'); dot.style.background = COLORS[p.color];
      const n = el('span', 'n', withClub(p.name, p.club) + (p.id === myId ? ' (sen)' : ''));
      if (this.teamPick && p.want !== null && !p.bot) li.append(teamMark(p.want));
      if (p.role || p.bot) n.append(badge(p.bot ? 'bot' : p.role));
      li.append(dot, n);
      if (p.league !== null) li.append(leagueMark(p.league));
      if (p.level !== null) { const b = el('span', 'lv', `Sv ${p.level}`); b.title = 'Taç seviyesi'; li.append(b); }
      if (p.wins) { const w = el('span', 'w', `${p.wins}×1.`); w.title = `Bu odada ${p.wins} şov kazandı`; li.append(w); }
      if (!p.bot) li.append(el('span', 's', p.id === room.host && !(readies && p.ready) ? 'Oda sahibi' : p.ready ? 'Hazır' : 'Bekliyor'));
      if (p.id !== myId && !p.bot) li.append(this.moreButton(p));
      return li;
    }));
    this.setup(room, me, hosting);
    this.teamRow(room, me);
    $('ready').hidden = hosting && !readies; $('start').hidden = !hosting || readies;
    const others = room.players.filter((p) => p.id !== room.host && !p.bot);
    $('start').textContent = others.length ? `Başlat (${others.filter((p) => p.ready).length}/${others.length} hazır)` : room.bots ? 'Botlarla başlat' : 'Tek başına dene';
    $('ready').textContent = me.ready ? 'Hazır değilim' : 'Hazırım';
    $('ready').classList.toggle('alt', me.ready);
    $('shareBtn').hidden = room.lesson || room.practice;
    if (room.state === 'FINISHED' && old?.state !== 'FINISHED') this.podium(room);
    if (room.state === 'COUNTDOWN' && old?.state !== 'COUNTDOWN') this.lastCount = null;
  }

  // ---- Açılır sayfa: oda kurma, açık odalar, harita ve oyuncu seçenekleri ----
  sheet(id, title, nodes) {
    const fresh = this.sheetId !== id, s = $('sheet');
    if (fresh) this.actions.sheet();
    this.sheetId = id;
    $('sheetTitle').textContent = title;
    $('sheetBody').replaceChildren(...nodes);
    s.classList.toggle('wide', id === 'map'); s.classList.toggle('pause', id === 'pause');
    document.body.dataset.pause = id === 'pause' ? '1' : '';
    s.hidden = false; document.body.dataset.sheet = '1';
    if (fresh) { $('sheetBody').scrollTop = 0; freeMouse(); s.focus(); }
  }
  closeSheet() {
    clearInterval(this.roomsT);
    if (!this.sheetId) return;
    this.sheetId = null; this.sheetPid = 0;
    $('sheet').hidden = true; document.body.dataset.sheet = document.body.dataset.pause = '';
  }
  option(title, text, fn, cls = '') {
    const b = button('opt ' + cls, '', fn);
    b.append(el('strong', '', title), el('span', '', text));
    return b;
  }

  /** Ana ekrandaki Tek / İkili / Dörtlü seçimi. cfg: açık olanlar, group: çevrimiçi grup kişi sayısı. */
  setSquads(cfg = this.squadCfg, group = this.groupN || 0) {
    this.squadCfg = cfg; this.groupN = group;
    const on = SQUAD_SIZES.filter((n) => squadOn(n, { squads: cfg || undefined })), box = $('squadPick'), hint = $('squadHint');
    box.hidden = on.length < 2;
    const now = this.squadNow;
    box.replaceChildren(...on.map((n) => {
      const b = button(n === now ? 'on' : '', SQUAD_NAMES[n], () => { this.squad = n; save('parkur.squad', n); this.setSquads(); [...box.children].find((x) => x.classList.contains('on'))?.focus(); });
      b.setAttribute('aria-pressed', n === now); return b;
    }));
    hint.hidden = now === 1;
    hint.textContent = group > now ? `Grubun ${Math.ceil(group / now)} takıma bölünecek.` : 'Biriniz geçerse takım devam eder, tacı hepiniz alırsınız.';
  }
  /** Bot ve başlatma seçimi. k: 'q' ana ekrandan girilen oyunlar, 'c' kurulan oda. */
  playNodes(k, redraw) {
    const seg = (label, key, items) => {
      const d = el('div', 'named'), g = el('div', 'seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
      for (const [v, text] of items) {
        const b = button(prefs[key] === v ? 'on' : '', text, () => { setPref(key, v); redraw(label, v); });
        b.setAttribute('aria-pressed', prefs[key] === v); g.append(b);
      }
      d.append(el('span', '', label), g); return d;
    };
    const bots = prefs[k + 'Bots'], auto = prefs[k + 'Auto'];
    return [seg('Botlar', k + 'Bots', [[true, 'Gelsin'], [false, 'Gelmesin']]), seg('Başlama', k + 'Auto', [[true, 'Kendiliğinden'], [false, 'Ben başlatırım']]),
      (k === 'c' || !bots || !auto) && el('p', 'sub', `${bots ? 'Boş yerlere bot gelir.' : 'Yalnızca gerçek oyuncular olur.'} ${auto ? (bots ? 'Geri sayım bitince oyun başlar.' : 'Yeterli kişi gelince geri sayım başlar.') : k === 'q' ? 'Odana yalnızca çağırdıkların girer, oyunu sen başlatırsın.' : 'Oyunu sen başlatırsın.'}`)].filter(Boolean);
  }
  /** Ana ekrandaki seçim; hızlı oyun, haftalık mod ve Saklambaç için geçerlidir. */
  drawPlay() {
    const box = $('playPick');
    box.replaceChildren(...this.playNodes('q', (label) => { this.drawPlay(); box.querySelector(`[aria-label="${label}"] .on`)?.focus(); }));
  }
  get squadNow() { return SQUAD_SIZES.includes(this.squad) && squadOn(this.squad, { squads: this.squadCfg || undefined }) ? this.squad : 1; }

  /** Yarışırken köşedeki takım listesi. */
  squadBox(room) {
    const box = $('squad'), list = matesOf(room, this.myId);
    box.hidden = !list.length || !['COUNTDOWN', 'RACING', 'ROUND_END'].includes(room.state);
    if (box.hidden) return;
    const s = SQUADS[list[0].squad], me = room.players.find((p) => p.id === this.myId);
    box.style.setProperty('--sq', s.color);
    const head = el('li', 'head', s.name);
    box.replaceChildren(head, ...[me, ...list.filter((p) => p !== me)].map((p) => {
      const [k, text] = room.state === 'ROUND_END' ? (p.alive ? ['ok', 'geçti'] : ['out', 'elendi']) : p.finish !== null ? ['ok', 'geçti'] : p.racer ? ['', 'koşuyor'] : p.alive ? ['ok', 'geçti'] : ['out', 'elendi'];
      const li = el('li', k), dot = el('i'); dot.style.background = COLORS[p.color];
      li.append(dot, el('span', '', p === me ? 'Sen' : p.name), el('small', '', room.state === 'COUNTDOWN' ? 'hazır' : text));
      return li;
    }));
  }

  createSheet() {
    const go = (open) => this.actions.enter('create', undefined, { open, squad: this.squadNow });
    this.sheet('create', 'Oda kur', [
      this.option('Herkese açık', 'Hızlı oyna diyenler ve açık odalar listesini gören herkes girebilir.', () => go(true)),
      this.option('Özel', 'Yalnızca oda kodunu ya da davetini alanlar girer.', () => go(false)),
      ...this.playNodes('c', (label) => { this.createSheet(); $('sheetBody').querySelector(`[aria-label="${label}"] .on`)?.focus(); }),
      el('p', 'sub', 'Haritaları lobide seçersin. Bu ayarları orada da değiştirebilirsin.'),
    ]);
  }

  async roomsSheet() {
    this.sheet('rooms', 'Açık odalar', [el('p', 'empty', 'Odalar yükleniyor…')]);
    const draw = async () => {
      const res = await this.actions.rooms();
      if (this.sheetId !== 'rooms') return;
      if (res.error) { this.sheet('rooms', 'Açık odalar', [el('p', 'empty', res.error)]); return; }
      const key = JSON.stringify(res.rooms);
      if (key === this.roomsKey && $('sheetBody').querySelector('.room')) return;   // değişmediyse odak kaybolmasın
      this.roomsKey = key;
      this.sheet('rooms', 'Açık odalar', res.rooms.length ? res.rooms.map((r) => {
        const li = el('div', 'room'), t = el('div'), full = r.n >= r.max;
        t.append(el('strong', '', r.host), el('span', '', `${EXTRA[r.mode] ? EXTRA[r.mode].name : r.mode === 'single' ? 'Tek harita' : r.squad > 1 ? `${SQUAD_NAMES[r.squad]} şov` : 'Tam şov'}${r.rule ? `, ${RULES[r.rule].name}` : ''}, ${r.map || 'harita oylanıyor'}`),
          el('span', r.running ? '' : 'wait', `${r.n}/${r.max} kişi, ${r.running ? 'oyunda' : 'bekliyor'}`));
        const b = button('btn small buy', full ? 'Dolu' : r.running ? 'İzle' : 'Katıl', () => this.actions.enter('join', r.code));
        b.disabled = full;
        li.append(mapPic(MAPS.find((m) => m.name === r.map)?.id, 'thumb'), t, b);
        return li;
      }) : [el('p', 'empty', 'Şu an herkese açık oda yok.'), button('btn', 'Oda kur', () => this.createSheet())]);
    };
    clearInterval(this.roomsT);
    await draw();
    if (this.sheetId === 'rooms') this.roomsT = setInterval(draw, 3000);
  }

  moreButton(p) {
    const b = button('btn small add', '•••', () => this.playerSheet(p));
    b.title = 'Seçenekler'; b.setAttribute('aria-label', `${p.name} için seçenekler`);
    return b;
  }
  /** Bir oyuncuyla yapılabilecekler. */
  playerSheet(p) {
    const act = async (ev) => { if (await this.actions.host(ev, p.id)) this.closeSheet(); };
    const hosting = this.room.host === this.myId && this.room.state === 'LOBBY';
    this.sheet('player', p.name, [
      this.canBefriend(p) && this.option('Arkadaş ekle', 'Kabul ederse birbirinizi odaya çağırabilirsiniz.', () => { (this.asked ||= new Set()).add(this.room.code + p.id); this.actions.befriend(p.id); this.closeSheet(); }),
      hosting && this.option('Sahipliği ver', 'Ayarları ve başlatmayı bu oyuncu yapar.', () => act('host')),
      hosting && !this.room.quick && this.option('Odadan at', 'Oyuncu çıkarılır ve bu odaya geri alınmaz.', () => act('kick'), 'danger'),
      this.actions.voice?.has(p.id) && this.option('Ses ayarı', 'Sesini aç, kıs ya da yalnızca kendin için sustur.', () => this.actions.voice.person(p.id)),
      this.membersOpen && this.option('Bildir', 'Uygunsuz isim, hile ya da rahatsız etme.', () => this.reportSheet(p), 'danger'),
    ].filter(Boolean));
    this.sheetPid = p.id;
  }
  reportSheet(p) {
    const send = async (reason) => { if (await this.actions.report(p.id, reason)) this.closeSheet(); };
    this.sheet('report', `${p.name} neden bildiriliyor?`, [
      this.option('Uygunsuz isim', 'Küfür, hakaret ya da başkası gibi davranan ad.', () => send('name')),
      this.option('Hile', 'Uçma, ışınlanma, imkansız hız.', () => send('cheat')),
      this.option('Rahatsız etme', 'Oyunu bilerek bozma, sürekli kışkırtma.', () => send('abuse')),
      this.option('Seste rahatsızlık', 'Sesli sohbette küfür, hakaret ya da sürekli gürültü. Ses kaydedilmez.', () => send('voice')),
      el('p', 'sub', 'Bildirimi oyunun yetkilileri inceler. Karşı taraf kimin bildirdiğini görmez.'),
    ]);
    this.sheetPid = p.id;
  }
  /** Odadaki gerçek oyuncular; maç sırasında ve sonuçlarda da açılır. */
  peopleSheet() {
    if (!this.room) return;
    const list = this.room.players.filter((p) => p.id !== this.myId && !p.bot);
    this.sheet('people', 'Oyuncular', list.length ? list.map((p) => {
      const li = el('div', 'room'), dot = el('i', 'dot'), t = el('div');
      dot.style.background = COLORS[p.color];
      t.append(el('strong', '', withClub(p.name, p.club)), el('span', '', p.level === null ? 'Misafir' : `Seviye ${p.level}`));
      li.append(dot, t, this.moreButton(p));
      return li;
    }) : [el('p', 'empty', 'Odada başka gerçek oyuncu yok.')]);
  }

  mapSheet(slot) {
    const { picks, off } = this.room, now = picks[slot];
    const pick = async (map) => { if (await this.actions.host('opt', { key: 'pick', value: { slot, map } })) this.closeSheet(); };
    const card = (value, title, text, pic, tag) => {
      const b = this.option(title, text, () => pick(value), `mapc${now === value ? ' on' : ''}`);
      b.prepend(pic);
      if (now === value) b.setAttribute('aria-pressed', 'true');
      if (tag) b.append(el('small', tag === LEVELS[1] ? 'l1' : tag === LEVELS[2] ? 'l2' : tag === LEVELS[3] ? 'l3' : '', tag));
      return b;
    };
    const kinds = slot === 'single' ? ['race', 'survival', 'team', 'final'] : slot === 'survival' ? ['survival', 'team'] : [slot === 'race2' ? 'race' : slot];
    const pool = MAPS.filter((x) => kinds.includes(x.kind) && !off.includes(x.id)), trio = el('span', 'pic trio');
    trio.append(...pool.slice(-3).map((m) => mapPic(m.id, '')));
    const grid = (list) => { const g = el('div', 'mapgrid'); g.append(...list); return g; };
    const nodes = [grid([card(null, 'Rastgele', 'Harita kendiliğinden gelir.', mapPic(null)),
      (slot === 'race' || slot === 'single') && card('vote', 'Oylansın', 'Üç harita çıkar, odadakiler oy verir.', trio)].filter(Boolean))];
    const other = slot === 'race' ? 'race2' : slot === 'race2' ? 'race' : null;
    for (const k of kinds) {
      if (kinds.length > 1) nodes.push(el('h3', '', KIND_NAMES[k] + (k === 'team' && slot !== 'single' ? ' (en az 7 kişiyle gelir)' : '')));
      const cards = [];
      for (const m of pool.filter((x) => x.kind === k)) {
        const taken = other && (picks[other] === m.id || (slot === 'race2' && picks.race === 'vote' && this.room.cands?.includes(m.id)));
        const c = card(m.id, m.name, m.goal, mapPic(m.id), taken ? 'Diğer yarışta' : LEVELS[m.level]);
        c.disabled = !!taken;
        cards.push(c);
      }
      if (kinds.length > 1) nodes.push(grid(cards)); else nodes[0].append(...cards);
    }
    this.sheet('map', slot === 'single' ? 'Harita seç' : `${SLOT_NAMES[slot]} haritası`, nodes);
  }

  /** Takım haritası seçiliyken herkes istediği takımı seçer. */
  teamRow(room, me) {
    const box = $('teamRow');
    box.hidden = !this.teamPick;
    if (box.hidden) return;
    const g = el('div', 'seg');
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Takımın');
    for (const v of [null, 0, 1]) {
      const b = button(me.want === v ? 'on' : '', v === null ? 'Karışık' : `${TEAMS[v].mark} ${TEAMS[v].name}`, () => this.actions.team(v));
      b.setAttribute('aria-pressed', me.want === v); g.append(b);
    }
    box.replaceChildren(el('span', '', 'Takımın'), g);
  }
  /** Üstteki skor; takım turu değilse gizli. */
  score(v) {
    const box = $('score');
    box.hidden = !v;
    if (!v) return;
    if (!box.children.length) box.append(...[0, 1].flatMap((t) => { const s = el('span', 't' + t); s.append(el('b', '', TEAMS[t].mark), el('strong')); return t ? [el('i', '', ':'), s] : [s]; }));
    [...box.querySelectorAll('strong')].forEach((n, t) => { const s = String(v.score[t]); if (n.textContent !== s) { n.textContent = s; n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); } });
    box.dataset.mine = this.room?.players.find((p) => p.id === this.myId)?.team ?? '';
    box.dataset.golden = v.golden ? '1' : '';
    box.setAttribute('aria-label', TEAMS.map((x, t) => `${x.name} ${v.score[t]}`).join(', '));
  }
  /** Ortada kısa süre beliren takım haberi. */
  flash({ big, sub = '', team, tone = '' }) {
    const n = $('flash');
    n.replaceChildren(el('strong', '', big), ...(sub ? [el('span', '', sub)] : []));
    n.dataset.team = team ?? ''; n.dataset.tone = tone; n.hidden = false;
    n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
    clearTimeout(this.flashT); this.flashT = setTimeout(() => { n.hidden = true; }, 1700);
  }

  /** Lobideki oda ayarları. Herkes görür, yalnızca sahip değiştirir. */
  setup(room, me, hosting) {
    const box = $('setup');
    box.hidden = !!room.comp || room.state !== 'LOBBY';
    // Sahiplik gittiyse açık sayfa boşa düşmesin
    if (this.sheetId === 'map' && !hosting) this.closeSheet();
    if (box.hidden) return;
    const set = (key, value) => this.actions.host('opt', { key, value });
    const seg = (label, key, value, items) => {
      const g = el('div', 'seg');
      g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
      for (const [v, text] of items) {
        const b = button(v === value ? 'on' : '', text, () => v !== value && set(key, v));
        b.setAttribute('aria-pressed', v === value); b.disabled = !hosting;
        g.append(b);
      }
      return g;
    };
    // Odayı kuranın seçimi sonraki odalarında da geçerli olsun
    const mine = (label, key, items) => { const g = seg(label, key, room[key], items); g.addEventListener('click', (e) => { const i = [...g.children].indexOf(e.target.closest('button')); if (hosting && i >= 0) setPref((room.quick ? 'q' : 'c') + (key === 'bots' ? 'Bots' : 'Auto'), items[i][0]); }); return g; };
    const flow = [room.canBots && ['Botlar', 'bots', [[false, 'Yok'], [true, `${Math.min(room.max, room.extra ? EXTRA[room.mode].FILL : !room.single && room.squad === 4 ? SQUAD_FILL : BOT_FILL)} kişiye tamamla`]]], ['Başlama', 'auto', [[true, 'Kendiliğinden'], [false, 'Sahibi başlatır']]]].filter(Boolean)
      .map(([label, key, items]) => { const d = el('div', 'named'); d.append(el('span', '', label), mine(label, key, items)); return d; });
    const put = (nodes) => {
      // Yeniden çizim, klavyeyle gezenin odağını düşürmesin
      const at = [...box.querySelectorAll('button, select')].indexOf(document.activeElement);
      box.replaceChildren(...nodes);
      if (at >= 0) box.querySelectorAll('button, select')[at]?.focus({ preventScroll: true });
    };
    if (room.quick) { put(flow); return; }
    const slots = room.extra ? [] : room.single ? ['single'] : ['race', 'survival', 'race2', 'final'], n = room.players.length;
    const rows = slots.map((s) => {
      const p = room.picks[s], first = s === 'race' || s === 'single', need = room.single ? 0 : slotNeed(s, room.squad);
      const row = hosting ? button('slot', '', () => this.mapSheet(s)) : el('div', 'slot');
      const name = p === 'vote' ? 'Oylanıyor' : p ? mapById(p).name : first ? `Rastgele: ${mapAt(room.map).name}` : 'Rastgele';
      row.append(mapPic(p === 'vote' ? null : p || (first ? mapAt(room.map).id : null), 'thumb'), el('span', '', SLOT_NAMES[s]), el('strong', '', name));
      if (need > Math.max(n, 2)) { row.classList.add('dim'); row.append(el('small', '', `${need} kişiyle açılır`)); }
      else if (hosting) row.append(el('small', '', 'Değiştir'));
      return row;
    });
    const named = (text, node) => { const d = el('div', 'named'); d.append(el('span', '', text), node); return d; };
    const sizes = SQUAD_SIZES.filter((k) => k === room.squad || squadOn(k, { squads: this.squadCfg || undefined }));
    const pick = el('select'); pick.setAttribute('aria-label', 'Özel kural'); pick.disabled = !hosting;
    for (const [k, t] of [['', 'Yok'], ...Object.entries(RULES).map(([k, r]) => [k, `${r.icon} ${r.name}`])]) pick.append(new Option(t, k, false, k === (room.rule || '')));
    pick.addEventListener('change', async () => { const v = pick.value || null; pick.blur(); if (!(await set('rule', v))) pick.value = room.rule || ''; });
    const nodes = room.extra ? [] : [named('Özel kural', pick), !room.single && !room.rule && sizes.length > 1 && named('Takım', seg('Takım', 'squad', room.squad, sizes.map((k) => [k, SQUAD_NAMES[k]]))), named('Tutma', seg('Tutma', 'grab', room.grab, [['off', 'Kapalı'], ['soft', 'Dengeli'], ['hard', 'Sert']]))].filter(Boolean);
    if (room.twists && room.rule !== 'cifte' && !room.extra) nodes.push(named('Sürpriz', seg('Sürpriz', 'twist', room.twists, [['off', 'Kapalı'], ['some', 'Bazen'], ['all', 'Her tur']])));
    nodes.unshift(...flow);
    const modes = seg('Oyun modu', 'mode', room.mode, [['show', 'Tam şov'], ['single', 'Tek harita'], ...EXTRA_IDS.filter((x) => x === room.mode || extraOn(x, this.shopCfg)).map((x) => [x, EXTRA[x].name])]);
    modes.classList.add('modes'); nodes.push(modes, ...rows, ...this.extraRows(room, hosting, set, seg));
    if (room.cands) {
      const v = el('div', 'votes');
      v.append(el('p', 'sub', 'Hangi harita oynansın?'));
      for (const id of room.cands) {
        const k = room.players.filter((p) => p.vote === id).length;
        const b = button(me.vote === id ? 'on' : '', '', () => this.actions.vote(id));
        b.setAttribute('aria-pressed', me.vote === id);
        b.append(mapPic(id, 'thumb'), el('span', '', mapById(id).name), el('b', '', `${k} oy`));
        v.append(b);
      }
      nodes.splice(nodes.indexOf(rows[0]) + 1, 0, v);
    }
    if (room.hiding) nodes.push(el('p', 'sub', `${EXTRA.hide.MIN}-${EXTRA.hide.MAX} kişi, üç tur. Saklananlar eşya kılığına girer, ebeler onları arar. Yakalanan da ebe olur.`));
    if (!room.extra && !room.single && !room.rule && room.squad > 1) nodes.push(el('p', 'sub', this.groupN > room.squad ? `Grubun ${Math.ceil(this.groupN / room.squad)} takıma bölünecek.` : 'Aynı gruptakiler aynı takıma düşer. Biri geçerse takım devam eder.'));
    if (room.single) nodes.push(el('p', 'sub', 'Tek haritada taç, coin ve görev yok.'));
    const last = el('div', 'last'), sel = el('select');
    sel.setAttribute('aria-label', 'Kişi sınırı'); sel.disabled = !hosting;
    for (let i = Math.max(2, room.players.filter((p) => !p.bot).length); i <= (room.extra ? EXTRA[room.mode].MAX : MAX_PLAYERS); i++) sel.append(new Option(`${i} kişi`, i, false, i === room.max));
    sel.addEventListener('change', async () => { const v = Number(sel.value); sel.blur(); if (!(await set('max', v))) sel.value = room.max; });
    last.append(seg('Oda türü', 'open', room.open, [[true, 'Herkese açık'], [false, 'Özel']]), sel);
    nodes.push(last);
    put(nodes);
  }

  canBefriend(p) { return !!p && p.id !== this.myId && p.level !== null && this.room.players.find((q) => q.id === this.myId)?.level != null && !this.asked?.has(this.room.code + p.id); }
  /** Paylaşılan dosyalarda yazan ad. */
  get shareName() { return this.room?.players.find((p) => p.id === this.myId)?.name || this.profile.name || 'Oyuncu'; }
  /** Sonuç ekranındaki kazanan kartı. */
  resultCard() {
    const R = this.room?.results, i = R ? R.findIndex((r) => r.id === this.myId) : -1, me = this.room?.players.find((p) => p.id === this.myId);
    if (i < 0 || !me) return null;
    const won = this.room.winner === this.myId || (this.room.winner && R[i].squad != null && R[i].squad === R[0].squad), team = this.room.teams && R[i].passed;
    return { look: me.look, color: me.color, name: me.name, title: this.room.mode === 'boss' ? (this.room.game?.won ? 'Patronu yendik!' : 'Patrona karşı!') : won && this.room.mode === 'night' ? 'Gecenin yıldızı benim!' : won && this.room.hiding ? 'Saklambacı kazandım!' : won && !this.room.single ? 'Tacı kazandım!' : won || team ? 'Kazandım!' : `${i + 1}. oldum!`, sub: R[i].squad != null ? `${SQUADS[R[i].squad].name} takımı, ${R.length} oyuncu` : `${mapAt(this.room.map).name}, ${R.length} oyuncu` };
  }
  /** Tekrar başladı ya da bitti (null). */
  replay(r) {
    document.body.dataset.replay = r ? (r.film ? 'film' : '1') : '';
    if (r) $('replayTitle').textContent = r.title;
  }
  befriendButton(p, text) {
    const b = el('button', 'btn small add', text);
    b.type = 'button'; b.title = `${p.name} oyuncusunu arkadaş ekle`; b.setAttribute('aria-label', b.title);
    b.addEventListener('click', () => { (this.asked ||= new Set()).add(this.room.code + p.id); b.remove(); this.actions.befriend(p.id); });
    return b;
  }

  lateReward() { const e = this.early; if (e && this.room?.round === e.round && this.room.state !== 'RACING') this.reward(e.r); }
  /** Sunucunun yazdığı tur ödülü. */
  reward(r) {
    // Tur sonucu ekranı ödülden sonra açılırsa yeniden yazılsın
    this.early = this.room?.state === 'RACING' ? { r, round: this.room.round } : null;
    const box = $(this.room?.state === 'ROUND_END' ? 'reward2' : 'reward'), lines = [];
    const gain = [r.crowns ? `${r.crowns} taç` : '', r.coins ? `${r.coins} coin` : ''].filter(Boolean).join(' ve ');
    if (r.trial) lines.push(...this.actions.trial.reward(r));
    else if (r.lesson) { if (r.guest ? this.membersOpen : r.coins) lines.push(r.guest ? ['guest', `Giriş yapıp tekrar bitirirsen ${r.coins} coin alırsın.`] : ['gain', `+${r.coins} coin`]); }
    else if (r.guest) { if (gain && this.membersOpen) lines.push(['guest', `Giriş yapsaydın ${gain} kazanacaktın.`]); }
    else {
      if (gain) lines.push(['gain', '+' + gain + (r.double && r.coins ? ' (2x etkinlik)' : '')]);
      else if (r.single) lines.push(['', 'Tek harita modunda ödül yok.']);
      else if (r.practice) lines.push(['', 'Deneme turunda ödül yok.']);
      else if (!r.active) lines.push(['', 'Bu turda hiç oynamadığın için ödül yok.']);
      else if (!r.eligible && !r.mode) lines.push(['', 'Ödül için şovda en az 3 yarışçı ve 2 üye gerekir.']);
      if (!r.eligible && r.bots && r.coins) lines.push(['', r.mode ? 'Botlu oyunda coin yarımdır.' : 'Botlu oyunda coin yarımdır. Taç için en az 3 gerçek oyuncu ve 2 üye gerekir.']);
      if (r.mode && !r.eligible && !r.bots && r.coins) lines.push(['', 'Üç kişiden az oynanınca coin yarımdır.']);
      if (r.boss?.item) lines.push(['level', `İlk yenişin hediyesi: ${ITEM[r.boss.item].name}!`]);
      if (r.weekly) lines.push(['quest', `Haftanın modunu denedin: +${r.weekly} coin`]);
      if (r.capped) lines.push(['', 'Günlük yarış coini sınırına ulaştın.']);
      for (const l of r.levels) lines.push(['level', `Seviye ${l.level}! ${l.item ? ITEM[l.item].name + ' açıldı' : l.coins ? `+${l.coins} coin` : ''}`]);
      for (const q of r.quests) lines.push(['quest', `${q.week ? 'Haftalık görev' : 'Görev'} tamam: ${q.text}, +${q.coins} coin`]);
      if (r.streak?.coins) lines.push(['quest', `${r.streak.step}. gün serisi: +${r.streak.coins} coin`]);
      for (const a of r.achievements || []) lines.push(['level', `${a.name}, ${TIER_NAMES[a.tier - 1].toLocaleLowerCase('tr')} madalya! +${a.coins} coin`]);
      if (r.season) {
        for (const g of r.season.got) lines.push(['level', `Sezon ${g.step}. basamak: ${g.item ? ITEM[g.item].name + ' açıldı' : `+${g.coins} coin`}`]);
        if (r.season.gain) lines.push(['season', `+${r.season.gain} sezon puanı (${r.season.step}/${r.season.steps})`, r.season.step >= r.season.steps ? 100 : r.season.points % STEP_POINTS]);
        else if (r.season.capped) lines.push(['', 'Bugünkü tur puanı sınırına ulaştın.']);
      }
      if (r.club) lines.push(r.club.total >= r.club.goal ? ['season', `Kulüp hedefi tamam (${r.club.total} tur)`, 100] : ['season', `Kulüp hedefi ${r.club.total}/${r.club.goal} tur (${r.club.coins} coin)`, (100 * r.club.total) / r.club.goal]);
      if (r.best) lines.push(['', 'Bu haritada en iyi süren!']);
    }
    box.replaceChildren(...lines.map(([c, t, bar]) => { const p = el('p', c, t); if (bar !== undefined) { const b = el('span', 'bar'), i = el('i'); i.style.width = `${bar}%`; b.append(i); p.append(b); } return p; }));
  }

  /** Lobide çevrimiçi arkadaş listesi. */
  showCallList(friends, invite) {
    const on = friends.filter((f) => f.status !== 'offline');
    $('callList').replaceChildren(...(on.length ? on.map((f) => {
      const b = el('button', 'btn small', `${f.nick} (${f.status === 'online' ? 'çevrimiçi' : 'oyunda'})`);
      b.type = 'button';
      b.addEventListener('click', () => { b.disabled = true; invite(f.id); });
      return b;
    }) : [el('p', 'sub', 'Şu an çevrimiçi arkadaşın ya da kulüp üyen yok.')]));
  }
  invited({ from, code }, join) { this.ask(`${from} seni odasına çağırıyor`, () => join(code)); }
  /** Yanıt bekleyen kısa davet. */
  ask(text, yes) {
    const b = $('invite');
    $('inviteText').textContent = text;
    $('inviteYes').onclick = () => { b.hidden = true; yes(); };
    $('inviteNo').onclick = () => { b.hidden = true; };
    b.hidden = false;
    clearTimeout(this.inviteT);
    this.inviteT = setTimeout(() => { b.hidden = true; }, 20000);
  }

  podium(room) {
    $('reward').replaceChildren(); $('compResult').replaceChildren(); setTimeout(() => this.lateReward());
    const R = room.results;
    const winner = room.winner ? R[0] : null;
    if (winner && winner.squad != null) return this.squadPodium(room, R);
    if (room.mode === 'boss' && room.game) return this.bossEnd(room, R);
    $('podiumTitle').textContent = room.lesson ? (R[0]?.time ? 'Hazırsın!' : 'Süre doldu') : room.teams && winner ? `${TEAMS[winner.team].name} takım kazandı` : winner ? (room.mode === 'night' ? (winner.id === this.myId ? 'Gecenin yıldızı sensin!' : `Gecenin yıldızı ${winner.name}`) : room.hiding ? (winner.id === this.myId ? 'Saklambacı kazandın!' : `${winner.name} kazandı`) : winner.id === this.myId ? (room.single ? 'Kazandın!' : 'Tacı kazandın!') : `${winner.name} ${room.single ? 'kazandı' : 'tacı kazandı'}`)
      : room.practice ? (R[0]?.done ? (mapAt(room.map).flying || mapAt(room.map).keep ? 'Tacı kaptın!' : 'Deneme bitti') : 'Olmadı, tekrar dene') : 'Kazanan yok';
    $('steps').replaceChildren(...[1, 0, 2].filter((i) => R[i]).map((i) => {
      const s = el('div', `step p${i + 1}`), b = el('div', 'mini');
      b.style.setProperty('--c', COLORS[R[i].color]);
      s.append(b, el('strong', '', withClub(R[i].name, room.players.find((p) => p.id === R[i].id)?.club)), el('div', 'block', String(i + 1)), el('small', '', R[i].pts != null ? `${R[i].pts} puan` : R[i].time !== null ? fmt(R[i].time) : ''));
      const p = room.players.find((q) => q.id === R[i].id);
      if (p?.role || p?.bot) s.querySelector('strong').after(badge(p.bot ? 'bot' : p.role));
      if (this.canBefriend(p)) s.append(this.befriendButton(p, 'Arkadaş ekle'));
      return s;
    }));
    const mine = R.findIndex((r) => r.id === this.myId);
    if (room.lesson) $('steps').replaceChildren();
    if (room.trial) { const c = this.actions.trial.card(R[0]?.time || null, room.players.find((p) => p.id === this.myId)); $('podiumTitle').textContent = c.title; $('steps').replaceChildren(c.box); }
    $('myRank').textContent = room.teams ? '' : room.lesson ? 'Hareketleri öğrendin. Şimdi gerçek rakiplere karşı dene.' : mine > 2 ? `Sen ${mine + 1}. oldun${R[mine].time !== null ? ` (${fmt(R[mine].time)})` : R[mine].pts != null ? ` (${R[mine].pts} puan)` : ''}` : '';
  }

  /** Takım şovunun podyumu: ilk üç takım, üyeleriyle. */
  squadPodium(room, R) {
    const order = [...new Set(R.map((r) => r.squad))].filter((s) => s != null), mine = R.find((r) => r.id === this.myId)?.squad ?? null, at = order.indexOf(mine);
    $('podiumTitle').textContent = at === 0 ? 'Tacı takımın kazandı!' : `${SQUADS[order[0]].name} tacı kazandı`;
    $('steps').replaceChildren(...[1, 0, 2].filter((i) => order[i] !== undefined).map((i) => {
      const s = el('div', `step squad p${i + 1}`), minis = el('div', 'minis'), who = R.filter((r) => r.squad === order[i]);
      s.style.setProperty('--sq', SQUADS[order[i]].color);
      minis.append(...who.map((r) => { const b = el('div', 'mini'); b.style.setProperty('--c', COLORS[r.color]); return b; }));
      s.append(minis, el('strong', '', SQUADS[order[i]].name), el('small', 'names', who.map((r) => (r.id === this.myId ? 'Sen' : r.name)).join(', ')), el('div', 'block', String(i + 1)));
      if (room.squads) s.append(el('small', '', `${room.squads[order[i]]} puan`));
      return s;
    }));
    $('myRank').textContent = at > 2 ? `Takımın ${at + 1}. oldu` : '';
  }

  /** Patron savaşının sonu: herkes birlikte kazanır, vurulan hasar yazılır. */
  bossEnd(room, R) {
    const g = room.game, b = BOSSES[g.boss], next = BOSSES[g.boss + 1], mine = R.find((r) => r.id === this.myId);
    $('podiumTitle').textContent = g.won ? `${b.name} yenildi!` : `${b.name} kazandı`;
    $('steps').replaceChildren(...[1, 0, 2].filter((i) => R[i]).map((i) => {
      const s = el('div', `step p${i + 1}`), m = el('div', 'mini'); m.style.setProperty('--c', COLORS[R[i].color]);
      s.append(m, el('strong', '', withClub(R[i].name, room.players.find((p) => p.id === R[i].id)?.club)), el('div', 'block', String(R[i].dmg)), el('small', '', 'hasar'));
      return s;
    }));
    const left = Math.ceil((100 * g.hp) / g.max);
    $('myRank').textContent = [!g.won && `Canının %${left} kadarı kalmıştı.`, mine && `${mine.dmg} hasar verdin, ${mine.downs ? `${mine.downs} kez düştün` : 'hiç düşmedin'}.`, g.won && next && `Sıradaki patron: ${next.name}`].filter(Boolean).join(' ');
  }
  /** Patron ve mini oyunların lobi ayarları. */
  extraRows(room, hosting, set, seg) {
    if (room.mode === 'boss') {
      const s = seg('Patron', 'boss', room.bossPick, [[null, 'Sıradaki'], ...BOSSES.map((b, i) => [i, b.name])]); s.classList.add('duo');
      [...s.children].slice(1).forEach((b, i) => { if (i > room.bossTop) { b.disabled = true; b.title = `Önce ${BOSSES[i - 1].name} yenilmeli`; b.textContent = `🔒 ${BOSSES[i].name}`; } });
      const b = BOSSES[mapAt(room.map).boss ?? 0] || BOSSES[0];
      return [s, el('p', 'sub', `${b.name}, ${b.level.toLocaleLowerCase('tr')}. 1-${EXTRA.boss.MAX} kişi birlikte oynar. Bombaları tut, zayıf noktası açılınca fırlat. Takımın canı ortaktır.`)];
    }
    if (room.mode === 'night') {
      const { n, off } = room.night, l = el('div', 'games');
      for (const g of GAMES) {
        const on = !off.includes(g.id), b = el('button', on ? 'on' : '', `${g.icon} ${g.name}`);
        b.type = 'button'; b.disabled = !hosting; b.title = g.rule; b.setAttribute('aria-pressed', on);
        b.addEventListener('click', () => set('games', { n, off: on ? [...off, g.id] : off.filter((x) => x !== g.id) })); l.append(b);
      }
      const s = el('div', 'seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Oyun sayısı');
      for (const k of NIGHT.COUNTS) { const b = el('button', k === n ? 'on' : '', `${k} oyun`); b.type = 'button'; b.disabled = !hosting; b.setAttribute('aria-pressed', k === n); b.addEventListener('click', () => k !== n && set('games', { n: k, off })); s.append(b); }
      return [s, l, el('p', 'sub', `${EXTRA.night.MIN}-${EXTRA.night.MAX} kişi. Oyunlar arka arkaya gelir, kimse elenmez, son oyunda puan iki katıdır.`)];
    }
    return [];
  }
  bossEvent(k, a, b) {
    if (k === 'hit') this.toast(b ? `Tam isabet! ${a} hasar` : `${a} hasar. Zayıf noktası açıkken dört kat vurur`);
    else if (k === 'far') this.toast('Uzaktan attın. Patrona yaklaş ve ona dön');
    else if (k === 'empty') this.toast(`Önce yerden bomba al (${hint('grab')})`);
    else if (k === 'down') this.flash({ big: 'Vuruldun!', sub: `Takımın ${a} canı kaldı`, tone: 'bad' });
  }
  /** Patron ve mini oyun göstergeleri; h: game.modeHud ya da null. */
  modeHud(h) {
    const box = $('modeBar'), boss = $('bossBar'), keys = $('modeKeys');
    boss.hidden = !(h && h.hp !== undefined); box.hidden = !(h && h.text); keys.hidden = !(h && h.keys.length && this.room?.players.find((p) => p.id === this.myId)?.racer);
    if (!h) { this.modeKey = null; return; }
    if (!boss.hidden) { $('bossName').textContent = h.name; $('bossLives').textContent = `❤ ${h.lives}`; $('bossLives').dataset.low = h.lives <= 3 ? '1' : ''; $('bossHp').style.width = `${Math.max(0, (100 * h.hp) / (h.max || 1))}%`; }
    box.dataset.tone = h.tone || ''; $('modeText').textContent = h.text; $('modeScore').textContent = h.score || ''; $('modeScore').hidden = !h.score;
    const key = h.push + h.keys.map(([k]) => hint(k)).join();
    if (key !== this.modeKey) { this.modeKey = key; $('tPush').textContent = h.push; keys.replaceChildren(...h.keys.flatMap(([k, t]) => [el('kbd', '', hint(k)), ` ${t}`])); }
    const pts = this.room?.game?.pts?.find(([id]) => id === this.myId)?.[1];
    if (this.room?.mode === 'night') $('rank').textContent = pts == null ? 'İzliyorsun' : `${pts} puan`; else $('rank').textContent = `${this.room.players.length} kişi`;
  }
  /** Mini oyunun sonu: bu oyunun ve gecenin sıralaması. */
  nightEnd(room) {
    const R = room.results, me = R.find((r) => r.id === this.myId), g = gameOf(room.game?.game);
    $('reward2').replaceChildren(); $('roundEnd').dataset.hide = '1'; document.body.dataset.passed = '1';
    $('reTitle').textContent = !me ? g.name : me.rank === 1 ? 'Birinci oldun!' : `${me.rank}. oldun`;
    $('reSub').textContent = me ? `${g.name}: +${me.got} puan` : '';
    $('reList').replaceChildren(...R.map((r, k) => {
      const li = el('li', r.id === this.myId ? 'me' : ''), dot = el('i'); dot.style.background = COLORS[r.color];
      li.append(el('b', '', `${k + 1}.`), dot, el('span', '', r.name), el('small', '', `${r.pts} puan (+${r.got})`));
      return li;
    }));
  }

  /** Tur başındaki tanıtım kartı. */
  intro(room, map) {
    $('introStage').textContent = room.practice ? 'Deneme turu' : room.single ? `Tek harita, ${KIND_NAMES[map.kind]}` : room.mode === 'boss' ? `Patron savaşı, ${BOSSES[map.boss].level.toLocaleLowerCase('tr')}` : room.mode === 'night' ? `Oyun ${room.stage}/${room.stages}` : `Tur ${room.stage}/${room.stages}, ${KIND_NAMES[room.final ? 'final' : map.kind]}`;
    if (this.introId !== map.id) { this.introId = map.id; $('introPic').src = `maps/${map.id}.webp`; }
    $('introMap').textContent = map.name;
    const tw = extras(room), tn = $('introTwist'), key = tw.map((x) => x.name) + room.round;
    const side = room.hiding && room.players.find((p) => p.id === this.myId)?.side;
    $('introGoal').textContent = side === 'seek' ? 'Sen ebesin: eşya kılığındakileri bul' : side === 'hide' ? 'Eşya ol, saklan, yakalanma' : map.goal;
    tn.hidden = !tw.length;
    if (tw.length && tn.dataset.id !== key) { tn.dataset.id = key; tn.replaceChildren(...tw.map((x) => { const d = el('div'); d.append(el('i', '', x.icon), el('strong', '', x.name), el('span', '', x.text)); return d; })); }
    const n = room.players.filter((p) => p.racer).length;
    const sq = room.squads && matesOf(room, this.myId)[0]?.squad, sides = room.squads ? new Set(room.players.filter((p) => p.racer).map((p) => p.squad)).size : 0;
    $('introSquad').hidden = sq == null; if (sq != null) $('introSquad').replaceChildren('Takımın: ', squadMark(sq));
    $('introQuota').textContent = room.mode === 'boss' ? `Takımın ${room.game?.lives ?? ''} canı var, hepiniz birlikte kazanırsınız` : room.mode === 'night' ? (room.final ? 'Son oyun, puanlar iki kat!' : 'Sıraya göre puan, kimse elenmez') : room.hiding ? `${room.players.filter((p) => p.side === 'seek').length} ebe, ${room.players.filter((p) => p.side === 'hide').length} saklanan` : room.practice ? (room.quick || room.open ? 'Rakip gelince lobiye dönülür' : 'Tek başına deneme, ödül yok') : room.single ? (map.timed ? 'İlk bitiren kazanır' : map.team ? teamText(room, this.myId) : map.flying ? 'Tacı ilk tutan kazanır' : map.keep ? 'Düşersen taç ortaya döner' : map.tails ? 'Süre bitince kuyruk kimdeyse o kazanır' : 'Son kalan kazanır') : room.final ? 'Kazanan tacı alır'
      : map.team ? teamText(room, this.myId)
      : sides && room.final ? 'İlk geçen üye tacı takımına kazandırır'
      : sides ? (map.tails ? `${room.quota} kuyruk var, biri bile sizdeyse geçersiniz` : room.quota >= sides ? 'Bitiren takım geçer' : map.timed ? `${sides} takımdan ilk ${room.quota} geçer` : `${sides} takımdan ${room.quota} takım kalınca biter`)
      : map.tails ? `${n} kişiye ${room.quota} kuyruk var`
      : room.quota >= n ? 'Bitiren geçer' : map.timed ? `${n} kişiden ilk ${room.quota} geçer` : `${n} kişiden ${room.quota} kişi kalınca biter`;
  }
  roundEnd(room, me) {
    if (room.hiding) return this.hideEnd(room);
    if (room.mode === 'night') return this.nightEnd(room);
    delete $('roundEnd').dataset.hide;
    const R = room.results, passed = R.filter((r) => r.passed), i = R.findIndex((r) => r.id === this.myId);
    $('reward2').replaceChildren(); setTimeout(() => this.lateReward());
    $('reTitle').textContent = i < 0 ? 'Tur bitti' : R[i].passed ? 'Turu geçtin!' : 'Elendin';
    $('reSub').textContent = i < 0 ? '' : R[i].team != null && !R[i].passed ? 'Rakip takım kazandı' : R[i].time !== null ? `${i + 1}. oldun, süren ${fmt(R[i].time)}` : R[i].passed ? (mapAt(room.map).team ? 'Takımın kazandı' : mapAt(room.map).tails ? 'Kuyruğu kaptırmadın' : mapAt(room.map).timed ? 'Süre bitti, öndeydin' : 'Ayakta kaldın') : `${R.length} kişi içinde ${i + 1}. oldun`;
    if (room.squads && i >= 0) {
      const mine = R[i], carried = mine.passed && !mine.done && R.filter((r) => r.squad === mine.squad).some((r) => r.done);
      $('reTitle').textContent = mine.passed ? 'Takımın geçti!' : 'Takımın elendi';
      $('reSub').textContent = mine.time !== null && mine.done ? `Süren ${fmt(mine.time)}` : carried ? 'Takım arkadaşın sizi geçirdi' : '';
    }
    const groups = room.squads ? [...new Set(passed.map((r) => r.squad))] : null;
    if (groups) $('reList').replaceChildren(...groups.map((s) => {
      const li = el('li', 'squad' + (R[i]?.squad === s ? ' me' : '')); li.style.setProperty('--sq', SQUADS[s].color);
      li.append(el('i'), el('strong', '', SQUADS[s].name), el('small', '', `${room.squads[s]} puan`)); li.title = passed.filter((r) => r.squad === s).map((r) => r.name).join(', ');
      return li;
    }));
    else $('reList').replaceChildren(...passed.map((r) => {
      const li = el('li', r.id === this.myId ? 'me' : ''), dot = el('i');
      dot.style.background = COLORS[r.color];
      li.append(dot, el('span', '', r.name));
      const q = room.players.find((p) => p.id === r.id), role = q?.bot ? 'bot' : q?.role;
      if (role) li.append(badge(role));
      return li;
    }));
    document.body.dataset.passed = me.alive ? '1' : '';
  }
  // ---- Saklambaç ----
  /** Süren turun göstergeleri. h: game.hide, null hepsini kaldırır. */
  hide(h) {
    const live = !!h?.live, wait = live ? h.wait : 0, side = !live ? '' : h.hiding ? 'hide' : h.seeking ? 'seek' : 'watch', b = document.body.dataset;
    if (b.side !== side) {
      b.side = side;
      $('tPush').textContent = side === 'hide' ? 'Değiş' : side === 'seek' ? 'Vur' : 'İt'; $('tGrab').textContent = side === 'hide' ? 'Ses' : 'Tut';
      $('hideKeys').replaceChildren(...(side === 'hide' ? [el('kbd', '', hint('push')), ' kılık değiştir ', el('kbd', '', hint('grab')), ` ses çıkar, +${HIDE.P_TAUNT} puan`] : side === 'seek' ? [el('kbd', '', hint('push')), ' eşyaya vur'] : []));
    }
    const veil = side === 'seek' && wait > 0;
    $('veil').hidden = !veil; if (veil) $('veilLeft').textContent = String(Math.ceil(wait));
    const box = $('hideBar'); box.hidden = !live;
    if (!live) return;
    const hide = this.room.hide, mine = hide.pts.find(([id]) => id === this.myId)?.[1];
    const text = wait > 0 ? (side === 'hide' ? `Saklan! ${Math.ceil(wait)}` : `Saklanıyorlar ${Math.ceil(wait)}`) : side === 'hide' ? (h.still > 0.5 ? 'Kımıldama, saklısın' : 'Kıpırdıyorsun!') : side === 'seek' ? (performance.now() < h.slowUntil ? 'Boş çıktı, yavaşladın' : 'Eşyalara vur, sesleri dinle') : 'Ebeler arıyor';
    box.dataset.state = wait > 0 ? 'wait' : side === 'hide' && h.still <= 0.5 ? 'warn' : '';
    $('hideText').textContent = text; $('hideLeft').textContent = `${hide.left} saklanan`;
    $('rank').textContent = mine == null ? 'İzliyorsun' : `${mine} puan`;
  }
  hideEvent(k, a, b) {
    if (k === 'caught') this.flash({ big: 'Yakalandın!', sub: 'Artık sen de ebesin', tone: 'bad' });
    else if (k === 'catch') this.flash({ big: `${a} yakalandı`, sub: `+${HIDE.P_CATCH} puan`, tone: 'good' });
    else if (k === 'found') this.toast(`${b}, ${a} adlı oyuncuyu buldu`);
    else if (k === 'taunt') this.toast(`Ses çıkardın, +${a} puan`);
    else if (k === 'early') this.toast('Ses çıkarmak için ebelerin gelmesini bekle');
    else if (k === 'miss') this.toast('Boş eşya! Üç saniye yavaşladın');
  }
  hideEnd(room) {
    const R = room.results, i = R.findIndex((r) => r.id === this.myId), me = R[i], safe = R.filter((r) => r.safe).length;
    $('reward2').replaceChildren(); setTimeout(() => this.lateReward());
    $('roundEnd').dataset.hide = '1'; document.body.dataset.passed = '1';
    $('reTitle').textContent = !me ? 'Tur bitti' : me.role === 'seek' ? (safe ? `${safe} kişi kurtuldu` : 'Hepsini buldunuz!') : me.safe ? 'Bulunamadın!' : 'Yakalandın';
    $('reSub').textContent = me ? `Bu turda ${me.got} puan aldın` : '';
    $('reList').replaceChildren(...R.slice(0, 8).map((r, k) => {
      const li = el('li', r.id === this.myId ? 'me' : ''), dot = el('i'); dot.style.background = COLORS[r.color];
      li.append(el('b', '', `${k + 1}.`), dot, el('span', '', r.name), el('small', '', `${r.pts} puan`));
      return li;
    }));
  }
  watching(name) { $('specName').textContent = name; }
  /** Boş bekleme uyarısı: { left, last } ya da null. */
  idle(w) {
    clearInterval(this.idleT);
    this.idleHost = !!w?.host;
    const box = $('idle');
    box.hidden = !w;
    if (!w) return;
    const end = performance.now() + w.left;
    const draw = () => { const s = Math.max(0, Math.ceil((end - performance.now()) / 1000)); box.textContent = w.host ? `Orada mısın? ${s} saniye sonra oda sahipliği başkasına geçiyor` : `Hareket et! ${s} saniye sonra ${w.last ? 'eleniyorsun' : 'zemin çöküyor'}`; };
    draw(); this.idleT = setInterval(draw, 200);
  }
  /** Meyve Eşleştirme ipucu. */
  fruit(c) {
    const box = $('call-fruit'), key = c ? `${c.target ?? 'm' + c.memo}` : '';
    if (key !== this.fruitKey) {
      this.fruitKey = key;
      box.hidden = !c;
      if (c) {
        const g = $('fruitPic').getContext('2d');
        g.clearRect(0, 0, 112, 112);
        $('fruitPic').hidden = c.target === undefined;
        if (c.target !== undefined) drawFruit(g, c.target, 56, 56, 108);
      }
    }
    if (c) $('fruitText').textContent = c.target === undefined ? (c.memo ? 'Meyvelerin yerini ezberle' : 'Hazır ol') : `${FRUITS[c.target]}! ${Math.ceil(c.left) || ''}`;
  }

  /** Tutulurken çıkan uyarı. */
  held(on) { $('held').hidden = !on; }
  glLost(on) { $('glLost').hidden = !on; }
  /**
   * İfade tekerleği. at: { x, y } fare yönü, null kapatır. own: sahip olunan parçalar.
   * at.staff ise yetkinin (role) özel ifadeleri gösterilir.
   * Kapanırken seçili ifadeyi döndürür.
   */
  wheel(at, own = [], send = () => {}, role = null) {
    const box = $('wheel'), was = this.picked;
    if (!at) { box.hidden = true; this.picked = null; return was || null; }
    const list = at.staff ? STAFF_EMOTES.filter((e) => canWear(e, role)) : at.duo ? duoList(own) : wheelList(own);
    if (box.hidden) {
      box.classList.toggle('duo', !!at.duo);
      this.picked = null; box.hidden = false; box.classList.toggle('staff', !!at.staff);
      $('wheelRing').replaceChildren(...list.map((e, i) => {
        const a = (i / list.length) * 2 * Math.PI, b = button(e.rank || '', '', () => send(e.id));
        const r = at.staff ? 42 : 38;
        b.style.left = `${50 + Math.sin(a) * r}%`; b.style.top = `${50 - Math.cos(a) * r}%`;
        if (i < 4 && !at.staff && !at.duo) b.append(el('kbd', '', String(i + 1)));
        b.append(el('span', '', e.name));
        if (e.rank) b.append(el('small', '', RANK_NAMES[e.rank]));
        return b;
      }));
      if (at.staff) $('wheelRing').append(el('p', 'mid', 'Özel ifadeler'));
      else if (at.duo) $('wheelRing').append(el('p', 'mid', 'Birlikte'));
      else if (this.room && !['COUNTDOWN', 'RACING'].includes(this.room.state)) {
        const b = button('mid', '', () => this.actions.duoWheel()); b.append(el('kbd', '', 'B'), el('span', '', 'Birlikte')); $('wheelRing').append(b);
      }
      $('wheelSay').replaceChildren(...PHRASES.map((t, i) => { const b = button('', '', () => send(i)); b.append(el('kbd', '', String((i + 5) % 10)), el('span', '', t)); return b; }));
    }
    if (Math.hypot(at.x, at.y) > 40) {
      const i = Math.round(((Math.atan2(at.x, -at.y) / (2 * Math.PI)) + 1) * list.length) % list.length;
      this.picked = list[i].id;
      [...$('wheelRing').querySelectorAll('button')].forEach((b, k) => b.classList.toggle('on', k === i));
    }
    return null;
  }

  hud(list, tail = null, egg = false) {
    const i = list.findIndex((p) => p.mine), R = this.room, mine = R?.players.find((p) => p.id === this.myId), side = mine?.racer ? TEAMS[mine.team] : null;
    document.body.dataset.tail = tail === null ? '' : tail ? 'mine' : 'none';
    const bomb = R && mapAt(R.map).bomb; document.body.dataset.bomb = bomb ? '1' : '';
    const goal = R && mapAt(R.map).keep; document.body.dataset.keep = goal ? '1' : '';
    if (goal && list.length) {
      const s = (p) => Math.floor(p.progress * goal), top = list[0], me = list[i];
      $('rank').textContent = tail ? `Taç sende: ${s(me)}/${goal}` : me && (!top.progress || top === me) ? `Tacı kap: ${s(me)}/${goal}` : `${top.name}: ${s(top)}/${goal}`;
    } else if (bomb && tail !== null) { const s = Math.ceil((bomb.at.find((x) => x > this.roundT) ?? 0) - this.roundT); $('rank').textContent = `${document.body.dataset.touch ? (tail ? 'Bomba sende' : 'Kaç') : tail ? 'Bomba sende, değ!' : 'Bombadan kaç'}${s > 0 ? ` ${s}` : ''}`; }
    else if (tail !== null) $('rank').textContent = tail ? 'Kuyruk sende, kaç!' : document.body.dataset.touch ? 'Kuyruk kap!' : `Kuyruk kap! (${hint('grab')})`;
    else if (R?.trial) { const [k, text] = this.actions.trial.target(this.trialMs || 0); $('rank').textContent = text; $('rank').dataset.medal = k; }
    else if (egg) $('rank').textContent = 'Yuvana taşı!';
    else if (side) $('rank').textContent = `${side.mark} ${side.name}`;
    else if (R?.mode === 'boss') $('rank').textContent = `${R.players.length} kişi`;
    else if (R?.mode === 'night') $('rank').textContent = `${R.game?.pts?.find(([id]) => id === this.myId)?.[1] ?? 0} puan`;
    else if (R && !mapAt(R.map).timed) $('rank').textContent = R.squads ? `Kalan ${new Set(list.map((p) => p.squad)).size} takım` : `Kalan ${list.length}`;
    else if (R && !R.practice && !R.final) $('rank').textContent = `Geçen ${R.squads ? new Set(list.filter((p) => p.finish !== null).map((p) => p.squad)).size : list.filter((p) => p.finish !== null).length}/${R.quota}${R.squads ? ' takım' : ''}`;
    else $('rank').textContent = i < 0 ? 'İzliyorsun' : `${i + 1}/${list.length}`;
    const track = $('dots');
    this.dots ||= new Map();
    const seen = new Set();
    for (const p of list) {
      let d = this.dots.get(p.id);
      if (!d) { d = el('i'); this.dots.set(p.id, d); track.append(d); }
      d.className = p.mine ? 'me' : p.ghost ? 'ghost' : '';
      d.style.background = COLORS[p.color];
      d.style.left = `${(p.progress * 100).toFixed(1)}%`;
      seen.add(p.id);
    }
    for (const [id, d] of this.dots) if (!seen.has(id)) { d.remove(); this.dots.delete(id); }
  }

  /** Sunucu saatine bağlı yazılar. Geri sayımda değişen değeri döndürür. */
  tick(now) {
    const r = this.room;
    if (!r) return null;
    this.roundT = (now - r.epoch) / 1000;
    if (r.state === 'LOBBY') {
      const wait = Math.max(0, Math.ceil((r.endsAt - now) / 1000));
      $('lobbyHint').textContent = r.comp ? (r.comp.late ? 'Yeterli rakip gelmedi. Beklersen oyun kendiliğinden başlar, istersen hızlı oyuna geç.'
        : r.players.length >= r.comp.need ? `${wait} saniye içinde başlıyor` : `${r.comp.need - r.players.length} üye daha gerekiyor, ${wait} saniye aranacak`) : r.auto
        ? r.endsAt ? `${wait} saniye içinde başlıyor` : `${Math.max(1, r.need - r.players.length)} oyuncu daha gelince kendiliğinden başlar`
        : r.host === this.myId ? (r.players.length > 1 || r.bots ? 'İstediğin an başlatabilirsin' : r.open ? 'Oyuncular geldikçe burada görünür' : 'Arkadaşlarını davet et')
        : `${r.players.find((p) => p.id === r.host)?.name || 'Oda sahibi'} başlatınca oyun başlar`;
    }
    if (r.state === 'FINISHED') $('nextHint').textContent = r.lesson || r.trial ? '' : `Lobiye dönüş ${Math.max(0, Math.ceil((r.endsAt - now) / 1000))} saniye sonra`;
    if (r.state === 'ROUND_END') $('reNext').textContent = `${r.mode === 'night' ? 'Sıradaki oyun' : 'Sonraki tur'} ${Math.max(0, Math.ceil((r.endsAt - now) / 1000))} saniye sonra`;
    $('timer').textContent = clockText(r.state === 'RACING' ? r.endsAt - now : r.state === 'COUNTDOWN' ? r.endsAt - r.startAt : 0);
    if (r.trial) { this.trialMs = r.state === 'RACING' ? Math.max(0, now - r.startAt) : 0; const mine = r.players.find((p) => p.id === this.myId)?.finish; $('timer').textContent = fmt(mine ?? this.trialMs); }
    let c = '';
    if (r.state === 'COUNTDOWN' || r.state === 'RACING') {
      const left = r.startAt - now;
      document.body.dataset.intro = left > 3000 && !r.lesson && !r.trial ? '1' : '';
      if (left > 3000) c = '';
      else if (left > 0) c = String(Math.ceil(left / 1000));
      else if (left > -900) c = r.mode === 'boss' || r.mode === 'night' ? 'BAŞLA!' : !r.hiding ? 'KOŞ!' : r.players.find((p) => p.id === this.myId)?.side === 'hide' ? 'SAKLAN!' : '';
    }
    if (c === this.lastCount) return null;
    this.lastCount = c;
    const n = $('big');
    n.textContent = c;
    n.classList.remove('pop'); void n.offsetWidth; if (c) n.classList.add('pop');
    return c;
  }

  /** Lobi alanı: panel küçülünce yalnızca süre, kişi sayısı ve Hazır düğmesi kalır. */
  yardMode() {
    const on = !!this.room && this.room.state === 'LOBBY' && this.room.ground != null;
    document.body.dataset.run = on && this.run ? '1' : '';
    $('yardBtn').hidden = !on;
    $('yardBtn').textContent = this.run ? 'Paneli aç' : 'Alanda koş';
    $('yardBtn').setAttribute('aria-expanded', !this.run);
  }
  /** Yetkili duyurusu: kapatılana ya da süresi dolana kadar görünür. */
  announce(text) {
    $('announceText').textContent = text;
    $('announce').hidden = false;
    clearTimeout(this.annT);
    this.annT = setTimeout(() => { $('announce').hidden = true; }, 15000);
  }
  /** Ana ekrandaki etkinlik ve bakım yazısı. */
  notice(shop, live = null) {
    this.appLive = !!live; this.appLink?.();
    $('getApp').hidden = !live || !/Windows NT/.test(navigator.userAgent) || !!window.parkurApp;
    const n = $('notice'), ev = shop?.event.until > Date.now(), mt = shop?.maintenance, news = shop?.news;
    $('news').textContent = news?.until > Date.now() ? news.text : '';
    $('news').hidden = !$('news').textContent;
    const sale = shop?.sale, till = (t) => new Date(t).toLocaleString('tr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    n.textContent = mt?.on ? `${mt.text || 'Oyun bakımda, biraz sonra tekrar gel.'}${mt.until > Date.now() ? ` Tahmini bitiş: ${till(mt.until)}.` : ''}`
      : ev ? `2x coin etkinliği: ${till(shop.event.until)} saatine kadar`
        : sale?.until > Date.now() ? `Mağazada %${sale.pct} indirim: ${till(sale.until)} saatine kadar` : '';
    n.hidden = !n.textContent;
  }
  toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  network(transport, rtt, tunnel) {
    $('net').textContent = !transport ? 'Bağlanıyor…' : `${transport === 'websocket' ? (tunnel ? 'Akış bağlantısı' : 'WebSocket') : 'Yedek bağlantı (polling)'}, ${rtt} ms`;
    $('net').dataset.ok = transport === 'websocket' ? '1' : '';
  }
}
