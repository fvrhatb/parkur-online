// Ana ekrandaki hesap kartı ve pencereler: Mağaza, Görevler, Sıralama, Arkadaşlar, Profil.
import { mailNodes } from './mailbox.js';
import { COLORS, NAME_MAX } from '/shared/constants.js';
import { MAPS } from '/shared/maps.js';
import { ITEMS, ITEM, SLOTS, RANK_NAMES, EMOTES, STAFF_SETS, SHOP_SETS, setItems, canWear } from '/shared/cosmetics.js';
import { NICK_MIN, crownsFor, dayKey, showcase, setOffer, basePrice } from '/shared/progression.js';
import { ACHIEVEMENTS, STREAK_COINS, TIER_COINS, TIER_NAMES } from '/shared/growth.js';
import { STEP_POINTS, DAY_POINTS, DAY_BOT_POINTS, liveSeason, stepOf } from '/shared/seasons.js';
import { TINTS } from './shopcosmetics.js';
import { hint } from './hint.js';
import { Pics } from './portrait.js';
import { DUOS } from '/shared/duo.js';
import { wheelList, toggleWheel, WHEEL_MAX } from './wheel.js';
import { fmt, el, badge, $ } from './ui.js';
import { app, appLogin } from './masaustu.js';
import { ClubPage } from './clubs.js';
import { cupNodes, leagueMark } from './league.js';
import { rankName, rankOf } from '/shared/league.js';

/** Satılmayan parça nasıl kazanılır; sezonu ya da modu kapalıysa mağazada yalnızca sahibi görür. */
const way = (i) => (i.season ? 'Sezon yolu' : i.league ? 'Lig ödülü' : i.cup ? 'Turnuva' : i.trial ? 'Süre yarışı' : i.app ? 'Uygulama hediyesi' : i.boss ? 'Patron ödülü' : `Seviye ${i.level}`);
const wayText = (i) => (i.boss ? `${i.name}, ${i.boss} ilk kez yenilince verilir.` : i.app ? `${i.name}, Windows uygulamasıyla ilk girişinde hediye gelir.` : i.season ? `${i.name}, sezon yolunda oynayarak açılır.` : i.league ? `${i.name}, dereceli dönemi ${i.league} liginde bitirene verilir.` : i.trial ? `${i.name}, süre yarışında bütün altın madalyaları toplayana verilir.` : `${i.name}, turnuva birincisinde 30 gün kalır.`);

const svg = (cls, d) => { const s = el('span', 'ico ' + cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = `<svg viewBox="0 0 24 24">${d}</svg>`; return s; };
export const crownIcon = () => svg('crown', '<path d="M3 8l4.6 3.6L12 4l4.4 7.6L21 8l-1.8 11H4.8z"/>');
export const coinIcon = () => svg('coin', '<circle cx="12" cy="12" r="9.5"/><circle class="in" cx="12" cy="12" r="5.5"/>');
const price = (n) => { const s = el('span', 'price'); s.append(coinIcon(), String(n)); return s; };
const btn = (text, cls, fn) => { const b = el('button', 'btn small ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };
const NORMAL_SLOTS = Object.entries(SLOTS).filter(([k]) => ITEMS.some((i) => i.slot === k && !i.rank));
const ONLY = { owner: 'Yalnızca oyun sahibine özel', admin: 'Yalnızca yöneticilere özel', mod: 'Yalnızca yetkililere özel' };
const TITLES = { shop: 'Mağaza', quests: 'Görevler', season: 'Sezon yolu', board: 'Sıralama', cup: 'Turnuva', friends: 'Arkadaşlar', mail: 'Posta kutusu', club: 'Kulüp', profile: 'Profil', nick: 'Takma adını seç' };

export class Panels {
  /** preview(look): ana ekrandaki karaktere giydirir. party(id): kutlamayı bir kez gösterir. */
  constructor(account, { turn, paint, preview, party, emote, toast, sound, shareCard, joinCup, cupNow, colorOf, net, opened, inRoom, grouped }) {
    Object.assign(this, { account, turn, paint, preview, party, emote, toast, sound, shareCard, joinCup, cupNow, colorOf, net, opened, inRoom, grouped });
    this.clubs = new ClubPage(this);
    this.group = null; this.questTab = 'day';
    this.open = null; this.slot = 'show'; this.filter = 'all'; this.boardId = 'week'; this.pending = 0; this.draft = null;
    $('panelClose').addEventListener('click', () => this.close());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) this.close(); });
  }

  // ---- Hesap kartı ----
  card() {
    const box = $('account'), { me, config } = this.account;
    box.hidden = !config.members;
    $('lobbyNav').replaceChildren();
    if (!config.members) return;
    const nav = el('nav');
    const link = (id, text) => { const b = btn(text, '', () => this.show(id)); const calls = id === 'friends' ? this.pending + (this.clubsOn ? this.account.me?.clubCalls || 0 : 0) : id === 'mail' ? this.account.me?.mail || 0 : 0; if (calls) b.append(el('b', 'dot', String(calls))); return b; };
    const ban = this.account.ban;
    if (ban) {
      const out = btn('Çıkış yap', '', () => this.run(() => this.account.logout()));
      box.replaceChildren(el('strong', '', 'Hesabın yasaklı'), el('p', '', `Sebep: ${ban.reason}`),
        el('p', 'sub', ban.until ? `Bitiş: ${new Date(ban.until).toLocaleString('tr', { dateStyle: 'long', timeStyle: 'short' })}` : 'Yasak kalıcı.'), out);
      return;
    }
    if (!me) {
      const ids = [['shop', 'Mağaza'], ['board', 'Sıralama'], ...(this.live ? [['season', 'Sezon yolu']] : [])];
      $('lobbyNav').append(...ids.map(([id, t]) => link(id, t)));
      const g = el('div', 'gsi'), err = el('p', 'err');
      err.setAttribute('role', 'alert');
      box.replaceChildren(el('strong', '', 'Kazandıkların sende kalsın'), el('p', 'sub', 'Giriş yap; taç, coin ve kostüm topla.'), g, err, nav);
      if (app) appLogin(g, err); else this.account.googleButton(g, (m) => { err.textContent = m; }).then((ok) => { if (!ok) g.textContent = 'Google girişi henüz ayarlanmadı.'; });
      nav.append(link('shop', 'Mağaza'), link('board', 'Sıralama'));
      if (this.live) nav.append(link('season', 'Sezon yolu'));
      return;
    }
    const top = el('button', 'who'); top.type = 'button';
    top.addEventListener('click', () => this.show('profile'));
    top.append(el('strong', '', me.nick || 'Yeni oyuncu'), el('small', '', me.tag ? '#' + me.tag : ''));
    const wallet = el('p', 'wallet');
    const c = el('span'), k = el('span'); c.append(crownIcon(), String(me.crowns)); k.append(coinIcon(), me.coins.toLocaleString('tr'));
    c.title = 'Taç'; k.title = 'Coin';
    wallet.append(c, k);
    const lv = el('div', 'level'), bar = el('div', 'bar'), fill = el('i');
    fill.style.width = me.levelTo ? `${((me.crowns - me.levelFrom) / (me.levelTo - me.levelFrom)) * 100}%` : '100%';
    bar.append(fill);
    lv.append(el('span', '', `Seviye ${me.level}`), bar, el('span', '', me.levelTo ? `${me.levelTo - me.crowns} taç kaldı` : 'En üst'));
    const ids = [['shop', 'Mağaza'], ['quests', 'Görevler'], ['board', 'Sıralama'], ['friends', this.clubsOn ? 'Arkadaş, kulüp' : 'Arkadaşlar'], ['mail', 'Posta']];
    nav.append(...ids.map(([id, t]) => link(id, t)));
    $('lobbyNav').append(...ids.map(([id, t]) => link(id, id === 'friends' ? 'Arkadaşlar' : t)), ...(this.live ? [link('season', 'Sezon')] : []));
    box.replaceChildren(top, wallet, lv, ...this.seasonCard(), nav, ...this.groupCard(), ...(this.group && this.voiceBar ? [this.voiceBar()] : []));
  }

  // ---- Sezon ----
  get live() { return liveSeason(this.account.config.shop, Date.now()); }
  get points() { const s = this.account.me?.season; return s && s.id === this.live?.id ? s : { points: 0, day: 0, dayBot: 0 }; }
  seasonCard() {
    const s = this.live;
    if (!s) return [];
    const { points } = this.points, n = stepOf(s, points), b = el('button', 'season ' + (s.look || '')), bar = el('span', 'bar'), i = el('i');
    b.type = 'button'; b.addEventListener('click', () => this.show('season'));
    i.style.width = n >= s.steps.length ? '100%' : `${points % STEP_POINTS}%`; bar.append(i);
    b.append(el('strong', '', `${s.name} sezonu`), el('span', '', `${n}/${s.steps.length}`), bar);
    return [b];
  }
  season() {
    const s = this.live;
    if (!s) return [el('p', 'empty', 'Şu an açık sezon yok.')];
    const me = this.account.me, { points, day, dayBot } = this.points, n = stepOf(s, points), P = this.account.config.shop.points;
    const days = Math.max(0, Math.ceil((this.account.config.shop.season.until - Date.now()) / 86400e3)), head = el('div', 'season-head ' + (s.look || '')), bar = el('div', 'bar'), i = el('i');
    i.style.width = `${n >= s.steps.length ? 100 : points % STEP_POINTS}%`; bar.append(i);
    head.append(el('strong', '', `${s.name} sezonu`), el('span', '', `${days} gün kaldı`), bar,
      el('span', '', n >= s.steps.length ? 'Bütün ödülleri aldın' : `Sıradaki ödüle ${STEP_POINTS - (points % STEP_POINTS)} puan`));
    const ol = el('ol', 'path');
    s.steps.forEach((r, k) => {
      const li = el('li', k < n ? 'done' : k === n ? 'next' : ''), it = r.item && ITEM[r.item];
      li.append(el('b', '', String(k + 1)));
      if (it) {
        const b = el('button', 'item'), img = el('img', it.slot === 'plate' ? 'wide' : ''); b.type = 'button'; img.alt = ''; this.pic(img, it.id);
        b.append(img, el('span', 'nm', it.name), el('small', '', it.slot === 'emote' ? 'İfade' : SLOTS[it.slot]));
        b.addEventListener('click', () => { this.sound('click'); if (it.slot === 'emote') this.emote(it.id); else this.wear({ ...(me?.look || {}), [it.slot]: it.id }, it); });
        li.append(b);
      } else li.append(price(r.coins));
      li.append(el('span', 'state', k < n ? 'Alındı' : k === n ? 'Sıradaki' : ''));
      ol.append(li);
    });
    const how = el('ul', 'how');
    for (const [t, v] of [['Tur oyna', P.round], ['Turu geç', P.pass], ['Şov kazan', P.win], ['Günlük görev', P.daily], ['Haftalık görev', P.weekly]]) { const li = el('li'); li.append(el('span', '', t), el('strong', '', `+${v}`)); how.append(li); }
    return [
      head, el('p', 'sub', me ? s.text : 'Giriş yapınca oynadığın turlar puan kazandırır.'), ol, how,
      el('p', 'sub', `Turlardan günde en çok ${DAY_POINTS} puan gelir, bugün ${day} aldın. Botlu turda puan yarımdır, günde en çok ${DAY_BOT_POINTS} (bugün ${dayBot}). Görev puanının sınırı yok. Açtığın parçalar sezon bitince de sende kalır.`),
    ];
  }

  // ---- Grup ----
  setGroup(g) {
    this.group = g;
    const lead = g && g.leader === g.me, on = g ? g.members.filter((p) => p.online).length : 0;
    $('quick').textContent = lead && on > 1 ? `Grupla oyna (${on})` : 'Hızlı oyna';
    this.grouped?.(on);
    this.card(); if (['friends', 'club'].includes(this.open)) this.render();
  }
  groupCard() {
    const g = this.group;
    if (!g) return [];
    const box = el('div', 'group'), who = g.members.map((p) => p.nick + (p.id === g.leader ? ' (lider)' : p.online ? '' : ' (bağlantısı koptu)')).join(', ');
    box.append(el('strong', '', `Grup ${g.members.length}/${g.max}`), el('span', '', who), btn('Ayrıl', '', () => this.net.send('partyLeave')));
    return [box];
  }

  mail() { return mailNodes(this); }
  async run(fn, msg) {
    try { await fn(); if (msg) this.toast(msg); return true; } catch (e) { this.toast(e.message); return false; }
  }

  async refreshPending() {
    if (!this.account.me?.nick) { this.pending = 0; return; }
    try { this.pending = (await this.account.api('GET', '/friends')).incoming.length; this.card(); } catch { /* kart eski haliyle kalır */ }
  }

  // ---- Pencere ----
  show(id) {
    if (this.account.me && !this.account.me.nick) {
      if (this.inRoom()) return this.toast('Önce ana ekranda takma adını seç');
      id = 'nick';
    }
    this.sound('click');
    this.open = id; this.pick = this.pickEmote = null;
    this.wear(null); this.turn(id === 'shop' && this.slot === 'back' ? 'back' : 'front');   // önceki pencerede denenen parça üstünde kalmasın
    if (id === 'club') this.clubs.home();
    this.mark(id);
    $('panelTitle').textContent = TITLES[id];
    $('panelClose').hidden = id === 'nick';
    this.render();
    $('panel').focus();
  }
  close() {
    if (this.open === 'nick') return;
    this.open = null; this.mark(null);
    this.wear(null); this.turn('front');
  }
  mark(id) { if (id) document.body.dataset.panel = id; else delete document.body.dataset.panel; this.opened(id === 'nick' ? null : id); }
  async render() {
    const id = this.open, box = $('panelBody');
    if (!id) return;
    const pass = (this.pass = (this.pass || 0) + 1);
    try {
      const nodes = await this[id]();
      if (pass !== this.pass || this.open !== id) return;
      box.replaceChildren(...nodes);
      $('panelTitle').textContent = TITLES[id];
      if (id === 'shop' && this.account.me) { const c = price(this.account.me.coins.toLocaleString('tr')); c.classList.add('mine'); $('panelTitle').append(c); }
      const on = box.querySelector('.tab.on'), row = on?.parentElement;   // tek satıra sığmayan sekmelerde seçili olan ortada
      if (row && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    } catch (e) {
      if (pass === this.pass) box.replaceChildren(el('p', 'empty', e.message), btn('Tekrar dene', '', () => this.render()));
    }
  }
  /** Üye bilgisi değişince çağrılır. */
  sync() {
    this.card();
    const me = this.account.me;
    if (me && !me.nick && this.open !== 'nick') { this.show('nick'); return; }
    if (!me && this.open && !['shop', 'board', 'season', 'cup'].includes(this.open)) { this.open = null; this.mark(null); }
    if (this.open) this.render();
  }

  // ---- Takma ad ----
  nickForm(value, text, done) {
    const f = el('form', 'row'), i = el('input'), b = el('button', 'btn', text);
    i.type = 'text'; i.maxLength = NAME_MAX; i.minLength = NICK_MIN; i.required = true; i.value = value; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Takma ad');
    f.append(i, b);
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); b.disabled = true;
      if (await this.run(() => this.account.act('/me/nick', { nick: i.value }, true))) done();
      b.disabled = false;
    });
    return f;
  }
  nick() {
    if (this.account.me?.nick) { queueMicrotask(() => this.close()); return []; }
    return [
      el('p', 'sub', `Diğer oyuncular seni bu adla görecek. Google hesabındaki adın gösterilmez ve saklanmaz. ${NICK_MIN}-${NAME_MAX} karakter.`),
      this.nickForm($('name').value.trim(), 'Kaydet', () => { this.open = null; this.mark(null); }),
      btn('Vazgeç ve çıkış yap', '', () => this.run(() => this.account.logout())),
    ];
  }

  // ---- Mağaza ----
  get look() { return this.draft || this.account.me?.look || {}; }
  /** it: yeni denenen parça; koşu iziyse karakter kısa süre koşup gösterir. */
  wear(look, it = null) { this.draft = look; this.preview(look, look && it?.slot === 'trail' ? it.id : null); }

  get pics() { return (this.picBox ||= new Pics({ color: this.colorOf, name: () => this.account.me?.nick || 'Oyuncu' })); }
  pic(img, id) { this.pics.pic(img, id); }

  onSale(i) { const c = this.account.config; return i.boss ? c.shop?.boss?.on !== false : i.app ? !!c.app : i.season ? i.season === this.live?.id : i.league ? !!c.shop?.ranked?.on : i.cup ? !!c.cup : !c.shop?.hidden.includes(i.id); }
  /** Üye bu parçayı giyebilir mi: özel parçada yetki, diğerlerinde sahiplik. */
  can(id) { const me = this.account.me, it = ITEM[id]; return !!me && (it.rank ? canWear(it, me.role) : me.items.includes(id)); }
  shopTabs() {
    const tabs = el('div', 'tabs');
    const has = (k) => k === 'show' || ITEMS.some((i) => i.slot === k && !i.rank && (!i.season || i.season === this.live?.id || this.account.me?.items.includes(i.id)));
    for (const [k, t] of [['show', 'Vitrin'], ['sets', 'Karakterler'], ...NORMAL_SLOTS.filter(([k]) => has(k)), ['emote', 'İfadeler'], ['staff', 'Yetkili']]) {
      const b = this.tab(t, this.slot === k, () => { this.slot = k; this.pick = null; this.pickEmote = null; this.turn(k === 'back' ? 'back' : 'front'); this.render(); });
      if (k === 'staff') b.classList.add('vip');
      tabs.append(b);
    }
    return tabs;
  }
  saveLook() {
    return btn('Bu görünümü kullan', 'buy', async () => {
      if (await this.run(() => this.account.act('/me/look', { color: this.colorOf(), look: this.draft }), this.account.me?.incognito ? 'Kaydedildi. Gizli gezdiğin için başkaları özel parçaları görmez.' : 'Görünümün kaydedildi')) { this.wear(null); this.render(); }
    });
  }

  /** Tek dokunuşla giyilen paket; çıkarınca önceki görünüm geri gelir. */
  setCard(s) {
    const me = this.account.me, on = Object.entries(s.look).every(([k, id]) => this.look[k] === id), mine = canWear(s, me?.role);
    const box = el('div', 'setCard'), img = el('img'), t = el('div'), act = el('div', 'acts'); img.alt = ''; this.pic(img, s.id);
    t.append(el('strong', '', `${s.name} paketi`), el('small', '', `${s.slogan} ${Object.keys(s.look).length + s.more.length} parça.`), act);
    const show = () => { this.pick = null; this.pickEmote = null; this.turn('front'); };
    const save = async (look, msg) => {
      show();
      if (!(await this.run(() => this.account.act('/me/look', { color: this.colorOf(), look }), msg))) return;
      this.wear(null); this.render();
      if (look.party === s.look.party) this.party(s.look.party);
    };
    if (mine && on) act.append(btn('Çıkar', '', () => { const own = Object.values(s.look), old = this.beforeSet || Object.fromEntries(Object.entries(this.look).filter(([, id]) => !own.includes(id))); this.beforeSet = null; save(old, 'Önceki görünümüne döndün'); }));
    else if (mine) act.append(btn('Paketi giy', 'buy', () => { this.sound('click'); this.beforeSet = { ...(me.look || {}) }; save({ ...s.look }, me.incognito ? 'Paketi giydin. Gizli gezdiğin için başkaları göremez.' : s.id === 'set_boss' ? 'Patron geldi!' : `${s.name} oldun`); }));
    else act.append(btn('Dene', '', () => { this.sound('click'); show(); this.wear({ ...s.look }); this.party(s.look.party); this.render(); }));
    box.append(img, t);
    return box;
  }

  /** Yetkililere özel parçalar: herkes görür ve dener, yalnızca yetkisi olan kullanır. */
  staffShop() {
    const me = this.account.me, out = [this.shopTabs()];
    if (me?.role) {
      const l = el('label', 'incog'), i = el('input'), t = el('span');
      i.type = 'checkbox'; i.checked = me.incognito;
      t.append(el('strong', '', 'Gizli gez'), el('small', '', 'Rozetin, özel parçaların ve efektlerin başkalarına görünmez.'));
      i.addEventListener('change', async () => {
        i.disabled = true;
        if (!(await this.run(() => this.account.act('/me/incognito', { on: i.checked }), i.checked ? 'Artık normal oyuncu gibi görünüyorsun' : 'Rozetin ve özel parçaların görünüyor'))) this.render();
      });
      l.append(i, t); out.push(l);
    } else out.push(el('p', 'sub', 'Bu parçalar satılmaz, yalnızca oyunun yetkilileri kullanır. Tıklayıp karakterinde deneyebilirsin.'));
    for (const rank of Object.keys(RANK_NAMES)) {
      const h = el('h3', 'rank-head'), grid = el('div', 'grid staff ' + rank);
      h.append(badge(rank)); out.push(h);
      const sets = STAFF_SETS.filter((s) => s.rank === rank), inSet = new Map(sets.flatMap((s) => setItems(s).map((id) => [id, s.id]))), rows = new Map([[undefined, grid]]);
      for (const s of sets) { const g = el('div', 'grid staff ' + rank); rows.set(s.id, g); out.push(this.setCard(s), g); }
      if (sets.length) out.push(el('h4', 'setRest', 'Diğer parçalar'));
      out.push(grid);
      for (const it of ITEMS.filter((i) => i.rank === rank)) {
        const emo = it.slot === 'emote', on = emo ? this.pickEmote === it.id : this.look[it.slot] === it.id, b = el('button', 'item' + (on ? ' on' : '')); b.type = 'button';
        b.setAttribute('aria-pressed', on);
        const img = el('img', it.slot === 'plate' ? 'wide' : ''); img.alt = ''; this.pic(img, it.id);
        b.append(img, el('span', 'nm', it.name), el('small', '', emo ? 'İfade' : SLOTS[it.slot]));
        if (!this.can(it.id)) b.append(el('span', 'lock', 'Kilitli'));
        b.addEventListener('click', () => {
          this.sound('click');
          if (emo) { this.pickEmote = it.id; this.pick = it; this.emote(it.id); this.render(); return; }
          this.pickEmote = null; this.pick = on ? null : it;
          this.wear({ ...this.look, [it.slot]: on ? null : it.id }, on ? null : it);
          if (!on && it.slot === 'party') this.party(it.id);
          this.render();
        });
        rows.get(inSet.get(it.id)).append(b);
      }
    }
    const foot = el('div', 'foot'), wrong = Object.values(this.look).filter((id) => id && !this.can(id));
    const emo = this.pick?.slot === 'emote' && this.pickEmote === this.pick.id, it = emo || (this.pick && this.look[this.pick.slot] === this.pick.id) ? this.pick : ITEM[wrong[0]];
    if (emo && this.can(it.id)) foot.append(el('p', 'sub', document.body.dataset.touch ? 'Oyunda Özel düğmesine dokun ve seç.' : 'Oyunda X tuşuna basılı tut, fareyle seç ve bırak.'));
    else if (it && !this.can(it.id)) foot.append(el('p', 'sub', it.rank ? `${it.name}: ${ONLY[it.rank]}, satılmaz.` : 'Denediğin bazı parçalar sende yok.'));
    else if (wrong.length) foot.append(el('p', 'sub', 'Denediğin bazı parçalar sende yok.'));
    else if (me && this.draft) foot.append(this.saveLook());
    else foot.append(el('p', 'sub', 'Parçalara tıklayıp karakterinde dene.'));
    out.push(foot);
    return out;
  }

  /** Günün vitrini ve fiyatlar; sunucuyla aynı hesap. */
  get today() { return showcase(dayKey(this.cupNow()), this.account.config.shop, this.cupNow()); }
  cost(i) { const S = this.account.config.shop; return this.today.find((x) => x.id === i.id)?.price ?? (S.prices[i.id] ? basePrice(i.id, S, this.cupNow()) : i.price); }
  owns(i) { return i.slot === 'emote' && !i.price && !i.season ? true : this.can(i.id); }
  tag(i) {
    if (this.owns(i)) return el('span', 'has', i.slot === 'emote' && !i.price && !i.season ? 'Bedava' : 'Sende');
    if (!i.price) return el('span', 'lock', way(i));
    const now = this.cost(i), full = this.account.config.shop.prices[i.id] ?? i.price, p = price(now.toLocaleString('tr'));
    if (now < full) p.prepend(el('s', '', full.toLocaleString('tr')));
    return p;
  }
  /** Parça düğmesi. Renk seçeneği takılıysa asıl parça seçili görünür. */
  itemCard(i, on, fn) {
    const it = i.slot ? i : { ...i, slot: 'emote' }, b = el('button', `item${on ? ' on' : ''}${this.owns(it) ? ' own' : ''}`), img = el('img', it.slot === 'plate' ? 'wide' : '');
    b.type = 'button'; b.setAttribute('aria-pressed', on); img.alt = ''; this.pic(img, it.id);
    b.append(img, el('span', 'nm', it.name), this.tag(it));
    if (it.price && !this.owns(it) && this.cost(it) < (this.account.config.shop.prices[it.id] ?? it.price)) b.append(el('span', 'cut', `%${Math.round((1 - this.cost(it) / (this.account.config.shop.prices[it.id] ?? it.price)) * 100)} indirim`));
    b.addEventListener('click', () => { this.sound('click'); fn(it); });
    return b;
  }
  /** Parçayı karakterde dener; ifadeyi oynatır. */
  tryOn(it) {
    this.pick = it;
    if (it.slot === 'emote') { this.pickEmote = it.id; this.emote(it.id); } else { this.pickEmote = null; this.wear({ ...this.look, [it.slot]: it.id }, it); }
    if (this.slot === 'show' || this.slot === 'sets') this.turn(it.slot === 'back' ? 'back' : 'front');
    this.render();
  }
  tools() {
    const box = el('div', 'shop-tools'), me = this.account.me;
    box.append(btn('Çevir', '', () => { this.sound('click'); this.turn(Math.PI); }));
    if (me) box.append(btn('Karıştır', '', () => this.shuffle()));
    if (Object.values(this.look).some(Boolean)) box.append(btn('Sıfırla', '', () => { this.sound('click'); this.pick = null; this.wear({}); this.render(); }));
    if (me && this.slot !== 'show' && this.slot !== 'sets') {
      const s = el('select'); s.setAttribute('aria-label', 'Süzgeç');
      for (const [v, t] of [['all', 'Hepsi'], ['new', 'Bende olmayan'], ['can', 'Param yeten']]) { const o = el('option', '', t); o.value = v; o.selected = this.filter === v; s.append(o); }
      s.addEventListener('change', () => { this.filter = s.value; this.render(); });
      box.append(s);
    }
    return box;
  }
  /** Sahip olunan parçalardan rastgele bir kostüm dener; kaydetmek oyuncuya kalır. */
  shuffle() {
    const mine = this.account.me.items.map((id) => ITEM[id]).filter(Boolean), look = {};
    for (const [k] of NORMAL_SLOTS) { const l = mine.filter((i) => i.slot === k); if (l.length && Math.random() < 0.8) look[k] = l[Math.floor(Math.random() * l.length)].id; }
    if (!mine.some((i) => i.slot !== 'emote')) return this.toast('Karıştırmak için önce birkaç parça al');
    this.sound('click'); this.pick = null; this.wear(look); this.render();
  }
  async buy(it) {
    const cst = this.cost(it), draft = this.look;
    if (!(await this.run(() => this.account.act('/shop/buy', { item: it.id, price: cst })))) { await this.account.loadConfig(); return this.render(); }
    this.sound('checkpoint');
    if (it.slot === 'emote') { const own = this.account.me.items; if (!it.duo && !wheelList(own).some((e) => e.id === it.id)) toggleWheel(it.id, own); this.toast(`${it.name} artık senin`); }
    else {
      const look = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v && this.can(v) ? v : this.account.me.look[k]]));
      if (await this.run(() => this.account.act('/me/look', { color: this.colorOf(), look }), `${it.name} artık senin`)) this.wear(null);
    }
    this.render();
  }
  /** Alttaki eylem, seçili parçaya göre. */
  shopFoot(it) {
    const foot = el('div', 'foot'), me = this.account.me, say = (t) => foot.append(el('p', 'sub', t)), missing = Object.values(this.look).some((id) => id && !this.can(id));
    const base = it && ITEM[it.tintOf || it.id], row = base && TINTS[base.id];
    if (row) {
      const box = el('div', 'dots', 'Renk');
      for (const [id, c, name] of [[base.id, Object.keys(row[0].map)[0], base.name], ...row.map((r, i) => [`${base.id}_${i + 1}`, r.dot, ITEM[`${base.id}_${i + 1}`].name])]) {
        if (id !== base.id && !this.can(id) && this.account.config.shop.hidden.includes(id)) continue;
        const b = el('button', id === it.id ? 'on' : ''); b.type = 'button'; b.style.setProperty('--c', c); b.title = name; b.setAttribute('aria-label', name); b.setAttribute('aria-pressed', id === it.id);
        b.addEventListener('click', () => { this.sound('click'); this.tryOn(ITEM[id]); });
        box.append(b);
      }
      foot.append(box);
    }
    if (it && !this.owns(it)) {
      if (it.season || it.league || it.cup || it.trial || it.app || it.boss) say(wayText(it));
      else if (it.level) say(`${it.name}, ${it.level}. seviyede açılır (${crownsFor(it.level)} taç).`);
      else if (!me) say('Almak için giriş yap.');
      else if (it.tintOf && !this.can(it.tintOf)) say(`Bu renk için önce ${ITEM[it.tintOf].name} gerekir.`);
      else {
        const cst = this.cost(it), need = cst - me.coins, b = btn(need > 0 ? `${need.toLocaleString('tr')} coin eksik` : `${it.duo ? `İki kişilik kutlamayı al` : `${it.name} al`}: ${cst.toLocaleString('tr')} coin`, 'buy', () => { b.disabled = true; this.buy(it); });
        b.disabled = need > 0; foot.append(b);
      }
    } else if (it?.duo) say(document.body.dataset.touch ? 'Lobide ya da tur bitince İfade, sonra Birlikte düğmesine dokun. Yanındaki katılır.' : 'Lobide ya da tur bitince B tuşuna basılı tut ve seç. Yanındaki katılır.');
    else if (it?.slot === 'emote') {
      const own = me?.items || [], on = wheelList(own).some((e) => e.id === it.id);
      if (me) foot.append(btn(on ? 'Tekerlekten çıkar' : 'Tekerleğe koy', on ? '' : 'buy', () => {
        if (toggleWheel(it.id, own)) this.sound('click'); else this.toast(on ? 'Tekerlek boş kalamaz' : `Tekerlekte ${WHEEL_MAX} yer var, önce birini çıkar`);
        this.render();
      }));
      say(document.body.dataset.touch ? 'Oyunda İfade düğmesine dokun ve seç.' : `Oyunda ${hint('wheel')} tuşuna basılı tut, fareyle seç ve bırak.`);
    } else if (me && this.draft && !missing) foot.append(this.saveLook());
    else say(me && missing ? 'Denediğin bazı parçalar sende yok.' : 'Parçalara tıklayıp karakterinde dene.');
    return foot;
  }

  shop() {
    if (this.slot === 'staff') return this.staffShop();
    if (this.slot === 'show') return this.showWindow();
    if (this.slot === 'sets') return this.characters();
    const emo = this.slot === 'emote', me = this.account.me, grid = el('div', 'grid'), worn = this.look[this.slot] || null, wornBase = worn && (ITEM[worn].tintOf || worn);
    const pass = (i) => this.filter === 'all' || !me || (!this.owns(i) && (this.filter === 'new' || (i.price && this.cost(i) <= me.coins)));
    if (!emo && this.filter === 'all') {
      const none = el('button', 'item' + (worn ? '' : ' on')); none.type = 'button';
      none.append(el('span', 'none', '∅'), el('span', 'nm', 'Sade'));
      none.addEventListener('click', () => { this.sound('click'); this.pick = null; this.wear({ ...this.look, [this.slot]: null }); this.render(); });
      grid.append(none);
    }
    const list = emo ? [...EMOTES, ...DUOS].map((e) => ({ slot: 'emote', ...e })) : ITEMS.filter((i) => i.slot === this.slot && !i.rank && !i.tintOf);
    const shown = list.filter((i) => (this.owns(i) || this.onSale(i)) && pass(i)), card = (it) => this.itemCard(it, emo ? this.pickEmote === it.id : wornBase === it.id, (x) => this.tryOn(x)), rows = [];
    if (emo) for (const [duo, title, text] of [[true, 'İki kişilik kutlamalar', 'Yanındaki oyuncu da katılır, birlikte yaparsınız.'], [false, 'Tek kişilik kutlamalar', 'Kendi başına yaparsın.']]) {
      const part = shown.filter((i) => !!i.duo === duo), h = el('div', 'emo-head' + (duo ? ' duo' : '')), g = el('div', 'grid');
      if (!part.length) continue;
      h.append(el('h3', '', title), el('p', 'sub', text)); g.append(...part.map(card)); rows.push(h, g);
    } else grid.append(...shown.map(card));
    if (!rows.length) rows.push(grid);
    if (rows[0] === grid && !grid.children.length) grid.append(el('p', 'empty', this.filter === 'can' ? 'Şu an paranın yettiği yeni parça yok.' : 'Buradaki her parça sende.'));
    const it = emo ? list.find((e) => e.id === this.pickEmote) : worn && !ITEM[worn].rank && ITEM[worn];
    return [this.shopTabs(), this.tools(), ...rows, this.shopFoot(it)];
  }
  /** Karakter paketleri: üstte kartlar, altta seçilen karakterin parçaları. */
  characters() {
    const me = this.account.me, own = me?.items || [], cfg = this.account.config.shop, offer = (s) => setOffer(s.id, own, cfg, this.cupNow()), worn = (s) => Object.entries(s.look).every(([k, id]) => this.look[k] === id);
    const list = SHOP_SETS.filter((s) => offer(s)), cards = el('div', 'chars'), out = [this.shopTabs(), this.tools()];
    if (!list.length) return [...out, el('p', 'empty', 'Şu an satışta karakter yok.')];
    this.char = list.find((s) => s.id === this.char)?.id || list.find(worn)?.id || null;
    for (const s of list) {
      const o = offer(s), b = el('button', 'char' + (this.char === s.id ? ' on' : '')), img = el('img'), left = o.items.length; b.type = 'button'; b.setAttribute('aria-pressed', this.char === s.id); img.alt = ''; this.pic(img, s.id);
      const cost = left ? price(o.price.toLocaleString('tr')) : el('span', 'has', 'Sende'); if (left) cost.prepend(el('s', '', o.full.toLocaleString('tr')));
      b.append(img, el('strong', '', s.name), cost);
      b.addEventListener('click', () => { this.sound('click'); this.char = s.id; this.pick = null; this.pickEmote = null; this.turn('front'); this.wear({ ...this.look, aura: null, ...s.look }); this.render(); });
      cards.append(b);
    }
    out.push(cards);
    const s = list.find((x) => x.id === this.char);
    if (!s) return [...out, el('p', 'sub', 'Bir karaktere dokun, hemen üstünde gör. Paket, parçaları tek tek almaktan %25 ucuzdur.')];
    const grid = el('div', 'grid'), o = offer(s), foot = el('div', 'foot'), save = (look, msg) => this.run(() => this.account.act('/me/look', { color: this.colorOf(), look }), msg);
    for (const id of setItems(s)) { const it = ITEM[id]; grid.append(this.itemCard(it, it.slot === 'emote' ? this.pickEmote === id : this.look[it.slot] === id, (x) => this.tryOn(x))); }
    out.push(el('p', 'sub', `${s.slogan}${o.items.length && o.items.length < setItems(s).length ? ' Sende olan parçalar fiyattan düşüldü.' : ''}`), grid);
    if (this.pick && setItems(s).includes(this.pick.id) && !this.owns(this.pick)) foot.append(...this.shopFoot(this.pick).children);
    if (!me) { if (!foot.children.length) foot.append(el('p', 'sub', 'Almak için giriş yap.')); }
    else if (o.items.length) {
      const need = o.price - me.coins, b = btn(need > 0 ? `${need.toLocaleString('tr')} coin eksik` : `${s.name} paketini al: ${o.price.toLocaleString('tr')} coin`, 'buy', async () => {
        b.disabled = true;
        if (!(await this.run(() => this.account.act('/shop/set', { set: s.id, price: o.price })))) { await this.account.loadConfig(); return this.render(); }
        this.sound('checkpoint'); for (const id of s.more) { const mine = this.account.me.items; if (!wheelList(mine).some((e) => e.id === id)) toggleWheel(id, mine); }
        this.beforeSet = { ...(me.look || {}) };
        if (await save({ ...me.look, ...s.look }, `${s.name} artık senin`)) this.wear(null);
        this.pick = null; this.render();
      });
      b.disabled = need > 0; foot.append(b);
    } else if (Object.entries(s.look).every(([k, id]) => me.look[k] === id)) foot.append(btn('Çıkar', '', async () => {
      const ids = Object.values(s.look), old = this.beforeSet || Object.fromEntries(Object.entries(me.look).filter(([, id]) => id && !ids.includes(id))); this.beforeSet = null;
      if (await save(old, 'Önceki görünümüne döndün')) this.wear(null); this.render();
    }));
    else foot.append(btn(`${s.name} ol`, 'buy', async () => { this.sound('click'); this.beforeSet = { ...(me.look || {}) }; if (await save({ ...me.look, ...s.look }, `${s.name} oldun`)) this.wear(null); this.render(); }));
    out.push(foot);
    return out;
  }
  /** Günün vitrini ve kayıtlı kostümler. */
  showWindow() {
    const me = this.account.me, grid = el('div', 'grid'), left = 86400e3 - ((this.cupNow() + 3 * 3600e3) % 86400e3), h = Math.floor(left / 3600e3), m = Math.floor(left / 60000) % 60;
    const on = (it) => (it.slot === 'emote' ? this.pickEmote === it.id : [this.look[it.slot], ITEM[this.look[it.slot]]?.tintOf].includes(it.id));
    for (const { id } of this.today) grid.append(this.itemCard(ITEM[id], on(ITEM[id]), (x) => this.tryOn(x)));
    const out = [this.shopTabs(), this.tools(), el('p', 'sub', `${h > 0 ? h + ' saat ' : ''}${m} dakika sonra yenilenir. Her parça kendi sekmesinde hep satışta.`), grid];
    if (me) {
      const box = el('div', 'outfits');
      me.outfits.forEach((o, n) => {
        const d = el('div');
        if (o) { const i = el('img'); i.src = this.outfitThumb(o); i.alt = ''; d.append(i); } else d.append(el('span', 'none', 'Boş'));
        const save = btn(o ? 'Üstüne yaz' : 'Kaydet', '', async () => {
          const look = Object.fromEntries(Object.entries(this.look).filter(([, v]) => v && this.can(v)));
          if (await this.run(() => this.account.act('/me/outfit', { n, color: this.colorOf(), look }), `Kostüm ${n + 1} kaydedildi`)) this.render();
        });
        save.setAttribute('aria-label', `Kostüm ${n + 1}: ${save.textContent}`);
        if (o) {
          const w = btn('Giy', 'buy', async () => {
            const look = Object.fromEntries(Object.entries(o.look).filter(([, v]) => this.can(v)));
            if (await this.run(() => this.account.act('/me/look', { color: o.color, look }), 'Kostümün değişti')) { this.pick = null; this.draft = null; this.paint(o.color); this.render(); }
          });
          w.setAttribute('aria-label', `Kostüm ${n + 1}: Giy`); d.append(w);
        }
        d.append(save); box.append(d);
      });
      out.push(el('h3', '', 'Kayıtlı kostümlerin'), box);
    }
    const it = this.pick && on(this.pick.tintOf ? ITEM[this.pick.tintOf] : this.pick) ? this.pick : null;
    out.push(this.shopFoot(it));
    return out;
  }
  outfitThumb(o) { return this.pics.outfit(o); }
  tab(text, on, fn) { const b = el('button', 'tab' + (on ? ' on' : ''), text); b.type = 'button'; b.setAttribute('aria-pressed', on); b.addEventListener('click', fn); return b; }

  // ---- Görevler ----
  async quests() {
    const q = await this.account.api('GET', '/quests');
    const tabs = el('div', 'tabs');
    for (const [k, t] of [['day', 'Günlük'], ['week', 'Haftalık'], ['ach', 'Başarımlar']]) tabs.append(this.tab(t, this.questTab === k, () => { this.questTab = k; this.render(); }));
    if (this.questTab === 'ach') return [tabs, ...this.achievements(q)];
    const week = this.questTab === 'week', left = (week ? q.weekResetsAt : q.resetsAt) - Date.now(), d = Math.floor(left / 86400e3);
    const h = Math.floor(left / 3600e3) % 24, m = Math.max(0, Math.floor(left / 60000) % 60);
    const draw = (rows) => {
      const list = el('ul', 'quests');
      for (const x of rows) {
        const li = el('li', x.progress >= x.goal ? 'done' : ''), bar = el('div', 'bar'), i = el('i');
        i.style.width = `${(x.progress / x.goal) * 100}%`; bar.append(i);
        li.append(el('strong', '', x.text), x.progress >= x.goal ? el('span', 'has', 'Tamam') : price(x.coins), bar, el('small', '', `${x.progress}/${x.goal}`));
        list.append(li);
      }
      return list;
    };
    const extra = week && q.season?.list.length ? [el('h3', '', `${q.season.name} görevleri`), draw(q.season.list)] : [];
    return [
      tabs, ...(week ? [] : [this.streak(q.streak)]), draw(week ? q.weekly : q.list), ...extra, el('p', 'sub', `Yeni görevler ${d > 0 ? `${d} gün ${h} saat` : `${h > 0 ? `${h} saat ` : ''}${m} dakika`} sonra.`),
      el('p', 'sub', `Bugün turlardan ${q.earned}/${q.cap} coin kazandın. Taç ve görev için şovda en az 3 gerçek oyuncu ve 2 üye gerekir.`),
      el('p', 'sub', 'Görevler botlarla ilerlemez. Yeterli oyuncu yoksa botlu oyunda yarım coin alırsın.'),
    ];
  }

  /** Giriş serisi: yedi basamak, bugünkü vurgulu. */
  streak(s) {
    const box = el('div', 'streak'), row = el('div', 'days');
    STREAK_COINS.forEach((c, i) => { const n = i + 1, x = el('span', n < s.step || (n === s.step && s.done) ? 'done' : n === s.step ? 'on' : ''); x.append(el('small', '', `${n}. gün`), price(c)); row.append(x); });
    box.append(el('strong', '', 'Oyun serisi'), row, el('p', 'sub', s.done ? 'Bugünkü ödülünü aldın. Yarın yine gel.' : 'Bugün bir tur oyna, ödülünü al. Bir gün kaçırırsan yalnızca bir basamak düşersin.'));
    return box;
  }
  achievements(q) {
    const got = Object.fromEntries(q.achievements.map((a) => [a.id, a])), grid = el('div', 'achs');
    const score = q.achievements.reduce((n, a) => n + a.tier, 0);
    for (const a of ACHIEVEMENTS) {
      const { progress, tier } = got[a.id], goal = a.goals[Math.min(2, tier)], c = el('div', `ach t${tier}`), bar = el('div', 'bar'), i = el('i');
      i.style.width = `${Math.min(1, progress / goal) * 100}%`; bar.append(i);
      const medal = el('span', 'medal', tier ? String(tier) : ''); medal.title = tier ? TIER_NAMES[tier - 1] : 'Henüz yok';
      const t = el('div'); t.append(el('strong', '', a.name), el('p', '', a.text.replace('#', goal)), bar);
      const foot = el('p', 'ft'); foot.append(el('span', '', `${Math.min(progress, goal)}/${goal}`), tier < 3 ? price(TIER_COINS[tier]) : el('span', 'has', 'Tamam'));
      t.append(foot); c.append(medal, t); grid.append(c);
    }
    return [el('p', 'sub', `${score}/${ACHIEVEMENTS.length * 3} madalya. Başarımlar da görevler gibi en az 3 gerçek oyuncu ve 2 üyeyle ilerler.`), grid];
  }

  // ---- Turnuva ----
  async cup() {
    clearTimeout(this.cupT);
    const data = await this.account.api('GET', '/cup');
    // Açık kaldıkça sıralama tazelenir
    this.cupT = setTimeout(() => { if (this.open === 'cup') this.render(); }, 15000);
    return cupNodes({ data, now: this.cupNow(), me: this.account.me, join: this.joinCup });
  }

  // ---- Sıralama ----
  async board() {
    const d = await this.account.api('GET', '/leaderboard?board=' + encodeURIComponent(this.boardId));
    const tabs = el('div', 'tabs'), timed = d.board.startsWith('map:');
    const lig = d.board === 'league';
    for (const [k, t] of [['week', 'Bu hafta'], ['all', 'Tüm zamanlar'], ...(this.account.config.shop?.ranked?.on || lig ? [['league', 'Lig']] : []), ...MAPS.filter((m) => m.timed).map((m) => ['map:' + m.id, m.name])]) {
      tabs.append(this.tab(t, this.boardId === k, () => { this.boardId = k; this.render(); }));
    }
    const show = (v) => { const s = el('span', 'v'); if (timed) s.textContent = fmt(v); else if (lig) s.textContent = String(v); else s.append(crownIcon(), String(v)); return s; };
    const ol = el('ol', 'rank');
    d.rows.forEach((r, i) => {
      const li = el('li', r.me ? 'me' : ''), n = el('span', 'n');
      n.append(el('strong', '', r.nick), el('small', '', '#' + r.tag));
      li.append(el('b', '', String(i + 1)), ...(lig ? [leagueMark(rankOf(r.value))] : []), n, el('small', 'lv', lig ? rankName(rankOf(r.value)) : `Sv ${r.level}`), show(r.value));
      ol.append(li);
    });
    const out = [tabs, d.rows.length ? ol : el('p', 'empty', timed ? 'Bu haritada henüz süre yok.' : lig ? 'Bu ay henüz dereceli oynanmadı.' : 'Henüz taç kazanan yok. İlk sen ol.')];
    if (d.mine && !d.rows.some((r) => r.me)) { const p = el('p', 'sub', 'Senin: '); p.append(show(d.mine)); out.push(p); }
    if (d.resetsAt) out.push(el('p', 'sub', lig ? 'Dönem ay sonunda biter, ödüller lige göre dağıtılır.' : 'Haftalık tablo pazartesi 00.00\'da sıfırlanır.'));
    return out;
  }
  // ---- Arkadaşlar ve kulüp ----
  get clubsOn() { return !!this.account.config.shop?.clubs?.on; }
  /** İki pencere yan yana iki sekme gibi durur. */
  socialTabs(at) {
    if (!this.clubsOn) return [];
    const tabs = el('div', 'tabs');
    for (const [id, text, n] of [['friends', 'Arkadaşlar', this.pending], ['club', 'Kulüp', this.account.me.clubCalls || 0]]) { const b = this.tab(n ? `${text} (${n})` : text, at === id, () => this.show(id)); tabs.append(b); }
    return [tabs];
  }
  async club() {
    if (!this.clubsOn) return [el('p', 'empty', 'Kulüpler şu an kapalı.')];
    return [...this.socialTabs('club'), ...await this.clubs.draw()];
  }
  async friends() {
    const data = await this.account.api('GET', '/friends'), out = [];
    this.pending = data.incoming.length; this.card();
    const act = (path, body, msg) => () => this.run(() => this.account.api('POST', '/friends/' + path, body), msg).then(() => this.render());
    const me = this.account.me, f = el('form', 'row'), i = el('input'), b = el('button', 'btn', 'Ekle');
    i.type = 'text'; i.placeholder = 'Takma ad#1234'; i.required = true; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Arkadaşının takma adı ve numarası');
    f.append(i, b);
    f.addEventListener('submit', (e) => { e.preventDefault(); act('add', { tag: i.value }, 'İstek gönderildi')(); });
    out.push(...this.socialTabs('friends'), f, el('p', 'sub', `Senin kodun: ${me.nick}#${me.tag}`));
    if (this.group) {
      const g = this.group, ul = el('ul', 'people');
      for (const p of g.members) { const li = el('li', p.online ? 'online' : 'offline'), n = el('span', 'n'); n.append(el('strong', '', p.nick), el('small', '', '#' + p.tag)); li.append(n, el('small', 'st', p.id === g.leader ? 'Lider' : ''), ...(g.leader === g.me && p.id !== g.me ? [btn('Gruptan çıkar', '', () => this.net.request('partyKick', p.id).then((r) => r.error && this.toast(r.error)))] : p.id === g.me ? [btn('Ayrıl', '', () => this.net.send('partyLeave'))] : [])); ul.append(li); }
      out.push(el('h3', '', `Grubun ${g.members.length}/${g.max}`), ul, el('p', 'sub', 'Lider Hızlı oyna\'ya basınca hepiniz aynı odaya girersiniz.'));
    }
    const row = (p, right, sub, cls) => {
      const li = el('li', cls), n = el('span', 'n');
      n.append(el('strong', '', p.nick), el('small', '', '#' + p.tag));
      li.append(n, el('small', 'st', sub), ...right);
      return li;
    };
    const sect = (title, items, make) => { if (!items.length) return; const ul = el('ul', 'people'); ul.append(...items.map(make)); out.push(el('h3', '', title), ul); };
    sect('Gelen istekler', data.incoming, (p) => row(p, [btn('Kabul et', 'buy', act('accept', { id: p.id }, 'Artık arkadaşsınız')), btn('Sil', '', act('remove', { id: p.id })), btn('Engelle', '', act('block', { id: p.id }))], ''));
    const S = { online: 'Çevrimiçi', playing: 'Oyunda', offline: 'Çevrimdışı' };
    sect('Arkadaşların', data.friends, (p) => {
      const more = btn('Çıkar', '', () => { if (more.dataset.sure) act('remove', { id: p.id })(); else { more.dataset.sure = '1'; more.textContent = 'Emin misin?'; } });
      const inGroup = this.group?.members.some((x) => x.id === p.id);
      const add = btn(inGroup ? 'Grupta' : 'Gruba al', '', async () => { add.disabled = true; const r = await this.net.request('partyAdd', p.id); this.toast(r.error || 'Grup daveti gönderildi'); });
      add.disabled = !!inGroup || p.status === 'offline';
      return row(p, [add, more, btn('Engelle', '', act('block', { id: p.id }, 'Engellendi'))], S[p.status], p.status);
    });
    sect('Gönderilen istekler', data.outgoing, (p) => row(p, [btn('Geri al', '', act('remove', { id: p.id }))], 'Bekliyor'));
    sect('Engellenenler', data.blocked, (p) => row(p, [btn('Engeli kaldır', '', act('remove', { id: p.id }))], ''));
    if (!data.friends.length && !data.incoming.length) out.push(el('p', 'empty', 'Henüz arkadaşın yok. Kodunu paylaş ya da lobide bir üyenin yanındaki + düğmesine bas.'));
    else out.push(el('p', 'sub', 'Davet için oda kur, lobideki "Arkadaş çağır" düğmesini kullan.'));
    return out;
  }

  // ---- Profil ----
  leagueRow() {
    const L = this.account.me.league;
    if (!L || !this.account.config.shop?.ranked?.on) return [];
    const p = el('p', 'lig-row'); p.append(leagueMark(L.rank), `${rankName(L.rank)}, ${L.points} puan`);
    return [p];
  }
  profile() {
    const me = this.account.me, s = me.stats, dl = el('dl', 'stats');
    const add = (k, v) => dl.append(el('dt', '', k), el('dd', '', String(v)));
    add('Oynanan tur', s.races); add('Geçilen tur', s.finishes); add('Kazanılan şov', s.wins); add('Finalde ilk üç', s.podiums);
    for (const m of MAPS) if (m.timed) add(m.name, me.bests[m.id] ? fmt(me.bests[m.id]) : 'Süre yok');
    const out = [el('p', 'big-nick', `${me.nick}#${me.tag}`), ...this.groupCard(), ...this.leagueRow(), dl];
    const inRoom = this.inRoom();   // ad değişimi ve çıkış bağlantıyı yeniler, odadayken yapılmaz
    if (!inRoom) out.push(el('h3', '', 'Takma ad'));
    if (inRoom) out.push(el('p', 'sub', 'Takma ad ve hesap işlemleri ana ekranda.'));
    else if (me.renameAt) out.push(el('p', 'sub', `${new Date(me.renameAt).toLocaleDateString('tr', { day: 'numeric', month: 'long' })} tarihinden sonra değiştirebilirsin.`));
    else out.push(this.nickForm(me.nick, 'Değiştir', () => this.toast('Takma adın değişti')));
    const del = btn('Hesabımı sil', 'danger', () => {
      if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = 'Kalıcı olarak sil, geri alınamaz'; return; }
      this.run(() => this.account.remove(), 'Hesabın silindi');
    });
    out.splice(1, 0, btn('Kartımı paylaş', '', () => this.shareCard({ look: me.look, color: me.color, name: `${me.nick}`, title: me.crowns ? `${me.crowns} taç!` : 'Ben de oynuyorum!', sub: `${s.wins} şov kazandı, ${s.races} tur oynadı` })));
    if (me.role) { const adm = el('a', 'btn', 'Yönetim paneli'); adm.href = '/yonetim'; out.splice(1, 0, adm); }
    const foot = el('div', 'foot'), a = el('a', '', 'Gizlilik'); a.href = '/gizlilik'; a.target = '_blank';
    if (!inRoom) foot.append(btn('Çıkış yap', '', () => this.run(() => this.account.logout())), del);
    foot.append(a);
    out.push(foot);
    return out;
  }
}
