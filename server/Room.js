'use strict';
const crypto = require('crypto');
const { Hide } = require('./hide');
const { Boss } = require('./boss');
const { Night } = require('./night');
const MODES = { hide: Hide, boss: Boss, night: Night };
const { Contact } = require('./contact');
const { Teams } = require('./teams');
const { Squads, halve } = require('./squads');
const { Yard } = require('./yard');
const { seatDummy, tickDummy, hitDummy } = require('./lesson');

const LOBBY = 'LOBBY', COUNTDOWN = 'COUNTDOWN', RACING = 'RACING', ROUND_END = 'ROUND_END', FINISHED = 'FINISHED';
const DIVE = 4;   // istemcinin dalış hareket kodu
const ACTED = 8;   // istemci son mesajdan beri tuşa bastı
const r2 = (v) => Math.round(v * 100) / 100;
const num = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e4;

/**
 * Tek bir oda: oyuncular, şov akışı ve denetim. Zamanlayıcı içermez;
 * RoomManager her ağ adımında tick() çağırır.
 * S: shared modülleri, out: { room(ev, veri), player(id, ev, veri), kick(id, mesaj) }
 *
 * quick: hızlı oyun odası; ilk giren sahibi olur, yalnızca bot ve başlatma ayarını değiştirebilir.
 * opts.bots: boş yerlere bot gelsin mi. opts.auto: yeterli kişi olunca geri sayımla kendiliğinden başlasın mı; kapalıysa sahibi başlatır.
 * p.alive: şovda hâlâ var. p.racer: bu turda sahada (lobide herkes).
 * p.bot: bu bir bot. Sahip olamaz, ödül sayımına girmez, gerçek oyuncuya yer açar.
 * p.out: bu şovda elendiyse { at, why }.
 */
/** Tur başında sıfırlanan görev sayaçları. */
const ZERO = { pushes: 0, doors: 0, grabs: 0, escapes: 0, tails: 0, dives: 0, falls: 0, fixed: 0, crown: false, goals: 0, eggs: 0, pts: 0 };

class Room {
  constructor({ code, quick = false, open = false, S, out, now = Date.now, random = Math.random, onRace = null, onQuit = null, entries = new Map(), crew = null, lesson = false, trial = null, partyOf = null, comp = null, squad = 1, weekly = false, extra = null, onDuo = () => {}, onShow = null, bots = quick, auto = quick }) {
    // comp: yarışmalı oda (dereceli ya da turnuva). Üye şart, bot ve takım turu yok, davetle girilmez.
    Object.assign(this, { comp, weekly, onShow, known: new Set(), quits: [], field: null, void: false, late: false });
    Object.assign(this, { code, quick, open, S, out, now, random, onRace, onQuit, entries, crew, lesson, trial, partyOf });   // crew: bot ekibi (server/bots.js) ya da null
    this.contact = new Contact(this);
    this.squads = null;            // takım şovunda takımlar (server/squads.js)
    this.teams = null;             // takım oyununda skor, top ve yumurtalar (server/teams.js)
    this.queue = [];               // sonraki adımda yayınlanacak efektler
    this.showAt = -Infinity;       // odadaki son yetkili gösterisi
    this.departed = [];
    this.players = new Map();
    this.nextId = 1;
    this.round = 0;                // odadaki toplam tur
    this.recent = [];              // son şovlarda oynanan haritalar
    this.forced = null;            // yalnızca geliştirme: hep bu harita
    this.hostId = 0;
    this.hostAt = 0;               // sahibin son hareketi (yalnızca başkaları beklerken işler)
    this.hostWarned = false;
    this.banned = new Set();       // sahibin attığı oyuncuların anahtarları
    // picks: null = rastgele, 'vote' = oylansın (yalnızca race ve single), yoksa harita kimliği
    this.opts = { mode: 'show', max: S.MAX_PLAYERS, squad, rule: weekly ? S.weeklyRule(S.cfg, now()) : null, grab: 'soft', bots, auto, twist: 'some', picks: { race: null, survival: null, race2: null, final: null, single: null }, boss: null, night: { n: 6, off: [] } };
    if (extra) Object.assign(this.opts, { mode: extra, max: S.EXTRA[extra].MAX });
    this.onDuo = onDuo;            // iki üye ortak kutlama yaptı
    this.game = null;              // süren ayrı mod (hide.js, boss.js, night.js)
    if (lesson) { this.opts.mode = 'single'; this.opts.max = 1; this.forced = S.LESSON.index; }   // tek kişilik alıştırma odası
    if (trial) { this.opts.mode = 'single'; this.opts.max = 1; this.forced = S.MAPS.findIndex((m) => m.id === trial); }   // süre yarışı: tek kişi, hep aynı düzen
    this.queued = null;            // yetkilinin sıraya koyduğu harita; uygun ilk turda oynanır
    this.botCap = null;            // yetkili bot çıkardıysa bu şovda bot sayısı bunu aşmaz
    this.run = [];                 // süre yarışındaki koşunun konumları (hayalet)
    this.votes = new Map();
    this.candidates = null;
    this.enterLobby();
  }

  /** Şov yerine oynanan ayrı modun tanımı (shared/extra.js) ya da null. */
  get extra() { return this.S.EXTRA[this.opts.mode] || null; }
  get hiding() { return this.opts.mode === 'hide'; }
  get hide() { return this.hiding ? this.game : null; }
  get single() { return this.opts.mode === 'single'; }
  /** Geçerli takım boyu; tek haritada ve yarışmalı odada hep 1. */
  get squadSize() { return this.single || this.comp || this.rule || this.extra ? 1 : this.opts.squad; }
  /** Bütün turlara uygulanan özel kural (shared/modes.js) ya da null. */
  get rule() { return this.comp || this.lesson || this.trial || this.extra ? null : this.opts.rule; }
  /** Botların tamamladığı kişi sayısı; dörtlüde takımlar tam dolsun. */
  get botFill() { return this.extra ? this.extra.FILL : this.squadSize === 4 ? this.S.SQUAD_FILL : this.S.BOT_FILL; }
  /** Listede kaç rakip var: takım şovunda takım, yoksa kişi. */
  sides(list) { return this.squads ? this.squads.of(list).length : list.length; }
  get humans() { return [...this.players.values()].filter((p) => !p.bot); }
  get bots() { return [...this.players.values()].filter((p) => p.bot); }
  /** Botlar gelene yer açar, bu yüzden doluluğa sayılmaz. */
  get full() { return this.humans.length + this.held().length >= this.opts.max; }
  /** Gruptan henüz girmemişler için ayrılan yerler. */
  held() {
    if (!this.seats) return [];
    const now = this.now(), here = new Set(this.humans.map((p) => p.key));
    return [...this.seats].filter(([k, until]) => until > now && !here.has(k)).map(([k]) => k);
  }
  hold(keys, ms) { this.seats ||= new Map(); for (const k of keys) this.seats.set(k, this.now() + ms); }
  get wantBots() { return !!this.crew && !this.comp && this.opts.bots; }
  /** Kendiliğinden başlayan oda mı? Yarışmalı odanın kendi saati vardır (compLobby). */
  get auto() { return this.opts.auto && !this.comp && !this.lesson && !this.trial; }
  /** Oyunun başlaması için gereken ve gelecek botlarla birlikte hazır olan kişi sayısı. */
  get need() { return this.extra ? this.extra.MIN : this.squadSize > 1 ? this.squadSize + 1 : 2; }
  get coming() { return this.wantBots ? Math.max(this.players.size, Math.min(this.botFill, this.opts.max)) : this.players.size; }
  /** Botlu hızlı oyun kimseyi beklemez, diğerlerinde yeterli kişi aranır. */
  get enough() { return (this.quick && this.opts.bots) || this.coming >= this.need; }
  /** Lobideki geri sayım: yeterli kişi varken işler, yoksa durur. */
  clock(now) {
    const on = this.auto && this.enough;
    if (on === !!this.endsAt) return;
    this.endsAt = on ? now + this.S.QUICK_LOBBY_MS : 0;
    this.sync();
  }
  get off() { return this.S.cfg ? this.S.cfg.mapsOff : []; }
  get firstSlot() { return this.single ? 'single' : 'race'; }
  /** Saklambaçta oynanacak harita: önce son oyunlarda çıkmamış olan. */
  extraMap() {
    const { S, opts } = this;
    if (opts.mode === 'night') return S.MINI_MAPS.find((m) => m.mini === (this.plan?.[this.stage]?.game || S.GAME_IDS.find((g) => !opts.night.off.includes(g)))).index;
    if (opts.mode === 'boss') return S.BOSS_MAPS[opts.boss === null && this.quick ? Math.floor(this.random() * (this.bossTop + 1)) : Math.min(opts.boss ?? 9, this.bossTop)].index;
    const all = S.HIDE_MAPS, seen = [...this.used, ...this.recent], free = all.filter((m) => !seen.includes(m.id)), left = free.length ? free : all.filter((m) => !this.used.includes(m.id)), list = left.length ? left : all;
    return list[Math.floor(this.random() * list.length)].index;
  }
  /** Odadakilerin açtığı en zor patron. */
  get bossTop() { return Math.min(this.S.BOSSES.length - 1, Math.max(0, ...this.humans.map((p) => Math.max(p.member?.boss || 0, p.beat || 0)))); }
  get voting() { return !this.extra && this.opts.picks[this.firstSlot] === 'vote' && !this.queueFits(this.firstSlot); }
  queueFits(slot) { if (this.extra) return false; const m = this.queued && this.S.MAPS.find((x) => x.id === this.queued); return !!m && this.S.fitsSlot(m, slot) && !(m.team && !this.enoughForTeams); }

  /** Yuvaya göre harita sırası; oylamada kazanan yalnızca şov başlarken belli olur. */
  choose(kind, round) {
    const { S, off, random } = this, { picks } = this.opts, slot = this.single ? 'single' : S.slotOf(round, kind), pick = picks[slot];
    const at = (id) => S.MAPS.findIndex((m) => m.id === id);
    if (this.queueFits(slot)) return at(this.queued);
    if (pick === 'vote' && this.candidates) return at(this.starting ? S.countVotes(this.candidates, [...this.votes.values()], random) : this.candidates[0]);
    if (pick && pick !== 'vote' && !(S.MAPS[at(pick)].team && !this.enoughForTeams)) return at(pick);
    if (kind === 'survival' && !this.comp && !this.single && this.plan?.length === 4 && this.enoughForTeams && S.MAPS.some((m) => m.team && !off.includes(m.id)) && random() < S.TEAM_CHANCE) kind = 'team';
    // Rastgele gelen, sahibin sonraki tura koyduğu haritayı kapmasın
    const later = this.single ? [] : Object.values(picks).filter((id) => id && id !== 'vote');
    return S.pickMap(S.MAPS, { kind: this.single ? 'any' : kind, round, used: [...this.used, ...later], recent: this.recent, off, rate: S.cfg?.mapRate, random });
  }

  /** Şovda takım kurmaya yetecek kişi kaldı mı; tek haritada iki kişi yeter. */
  /** Takım oyunu oynanabilir mi? Takım şovunda, takımlar bozulmadan iki eşit tarafa bölünebilmeli. */
  get enoughForTeams() { return this.single || (this.alive.length >= this.S.TEAM_MIN && (!this.squads || halve(this.alive).gap <= 1)); }

  /** Turun sürprizi. Yarışmalı odada ve alıştırmada yok. */
  twistOf(i, stage) {
    if (this.extra) return null;
    if (this.forcedTwist !== undefined) return this.forcedTwist;   // yalnızca geliştirme
    if (this.rule === 'cifte') return this.S.pickTwo(this.S.MAPS[i], { off: this.S.cfg?.twists.off, random: this.random });
    if (this.comp || this.lesson || this.trial || this.S.cfg?.twists.on === false) return null;
    return this.S.pickTwist(this.S.MAPS[i], { mode: this.opts.twist, stage, single: this.single, off: this.S.cfg?.twists.off, random: this.random });
  }

  setMap(kind, round) {
    this.seed = this.trial ? this.S.TRIAL_SEED : Math.floor(this.random() * 1e9);
    this.mapIndex = this.forced ?? (this.extra ? this.extraMap() : this.choose(kind, round));
    this.map = this.S.mapFor(this.mapIndex, this.seed, this.twistOf(this.mapIndex, round), this.rule);
    this.used.push(this.map.id);
    this.broken = new Map();
    this.world = { live: false, broken: this.broken };
    this.resetDoors();
    this.contact.reset();
    this.teams = null;
    for (const p of this.players.values()) { p.team = null; p.spot = null; }
  }

  get racers() { return [...this.players.values()].filter((p) => p.racer); }
  get alive() { return [...this.players.values()].filter((p) => p.alive); }
  /** Ayağın bastığı harita: lobide oyun alanı (kapalıysa ya da turda sıradaki harita). */
  get ground() { return this.yard && this.state === LOBBY ? this.S.YARD : this.map; }
  get running() { return this.state !== LOBBY && this.state !== FINISHED; }
  /** Tur zamanı (sn). */
  get t() { return (this.now() - this.epoch) / 1000; }

  // ---- Oyuncular ----
  /** member: { id, level, role, look } ya da misafirde null. key: atılanı tanımak için üye ya da bağlantı kimliği. */
  add({ name, color, member = null, key = null }) {
    if (key && this.seats?.delete(key) ? this.humans.length >= this.opts.max : this.full) return null;
    if (key && this.banned.has(key)) return null;
    if (this.players.size >= this.opts.max || (this.state === LOBBY && this.players.size >= this.botFill)) this.dropBot();
    const now = this.now();
    // Tek kişilik deneme, biri katılınca lobiye döner
    if ((this.quick || this.open) && this.practice && this.running) { this.enterLobby(); if (this.auto) this.endsAt = now + this.S.JOIN_LOBBY_MS; }
    const p = this.seat({ name, color, member, key, bot: null }), humans = this.humans.length;
    if (!this.comp && !this.hostId) this.makeHost(p.id);
    if (this.lesson) {
      this.startShow();
      this.startAt = this.epoch = now + this.S.LESSON_COUNT_MS; this.endsAt = this.startAt + this.map.limitMs;
      seatDummy(this);
    }
    if (this.trial) this.runTrial(this.S.TRIAL_COUNT_MS);
    if (humans === 2) this.touch(this.hostId);
    if (key) this.known.add(key);
    if (this.comp) { if (this.state === LOBBY) this.compLobby(now, true); } else if (this.auto && this.state === LOBBY) {
      if (!this.endsAt) this.endsAt = this.enough ? now + this.S.QUICK_LOBBY_MS : 0;
      else if (humans === 2 || !this.opts.bots) this.endsAt = Math.max(this.endsAt, now + this.S.JOIN_LOBBY_MS);
    }
    this.sync();
    this.game?.tell(p);
    this.greet(p, now);
    return p;
  }
  /** Boş ilk yere oturtur. */
  seat(o) {
    const used = new Set([...this.players.values()].map((p) => p.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    const p = {
      id: this.nextId++, slot, wins: 0, ready: false, alive: false, fixes: 0,
      racer: this.state === LOBBY, out: null, squad: null, afk: 0, pushAt: 0, bumpAt: 0, doorAt: 0, ...o,
    };
    this.contact.fresh(p);
    this.players.set(p.id, p);
    this.place(p);
    return p;
  }

  // ---- Botlar ----
  /** Lobide bir bot ekler; sunucu sınırı dolduysa ya da yer yoksa false. */
  addBot(byStaff = false) {
    if (!byStaff && this.botCap !== null && this.bots.length >= this.botCap) return false;
    if (this.state !== LOBBY || this.players.size >= Math.min(this.opts.max, this.botFill)) return false;
    const who = this.crew.hire(this);
    if (!who) return false;
    const p = this.seat({ name: who.name, color: who.color, member: null, key: null, bot: who });
    p.ready = true;
    this.crew.join(this, p);
    this.sync();
    return true;
  }
  /** Gelene yer açar: önce elenmiş botlar gider. */
  dropBot() {
    const b = this.bots.sort((x, y) => x.racer - y.racer || y.id - x.id)[0];
    if (b) this.remove(b.id);
  }
  clearBots() { for (const b of this.bots) { this.players.delete(b.id); this.crew?.leave(this, b.id); } }
  /** Lobide botları birer birer getirir. */
  fillBots(now) {
    if (!this.wantBots || now < (this.botAt || 0) || (this.quick && this.auto && (!this.endsAt || this.endsAt - now > this.S.BOT_LEAD_MS))) return;
    this.botAt = now + 350;
    this.addBot();
  }

  /** Kutlama takan yetkilinin lobiye gösterişli girişi. */
  greet(p, now) {
    const m = p.member;
    if (this.state !== LOBBY || !m?.role || !m.look?.party || now - (this.entries.get(m.id) ?? -Infinity) < this.S.ENTRY_MS) return;
    this.entries.set(m.id, now);
    // Giren kişi odaya yerleşme yanıtını aldıktan sonra görsün
    this.queue.push({ k: 'enter', id: p.id, party: m.look.party });
  }
  /** Yetkilinin gösteri düğmesi. Hata yazısı ya da null döndürür. */
  show(id) {
    const p = this.players.get(id), role = p?.member?.role, now = this.now();
    if (!role) return 'Gösteri yalnızca yetkililere özel.';
    if (this.state !== LOBBY && this.state !== FINISHED) return 'Gösteri yalnızca lobide ve podyumda yapılır.';
    const left = this.showAt + this.S.SHOW_MS - now;
    if (left > 0) return `Gösteri ${Math.ceil(left / 1000)} saniye sonra hazır.`;
    this.showAt = now;
    this.touch(id);
    this.out.room('fx', { k: 'show', id, party: p.member.look?.party || this.S.partyOf(role) });
    return null;
  }

  remove(id) {
    const p = this.players.get(id);
    if (!p) return;
    this.contact.drop(p);
    this.players.delete(id);
    this.votes.delete(id);
    this.contact.loseTail(p);
    this.game?.left(p);
    if (this.teams) { this.teams.drop(p); if (this.state === RACING) this.teams.tell(); }
    if (p.bot) this.crew?.leave(this, id);
    // Sahip çıkınca oda en eski oyuncuya kalır
    if (id === this.hostId) this.makeHost(this.humans[0]?.id || 0);
    // Bitirip ya da elenip çıkan oyuncu derecesini ve ödülünü kaybetmesin
    if (this.state === RACING && p.inRound && (p.finish !== null || p.out)) this.departed.push(p);
    else if (this.state === RACING && p.racer && !p.bot) this.onQuit?.(this);
    if (this.comp && this.running) {
      this.quits.push(id);
      if (!this.humans.length) this.rank(this.state === RACING ? this.order() : []);
    }
    this.sync();
  }

  updateMember(id, { name, color, member }) {
    const p = this.players.get(id);
    if (!p) return;
    Object.assign(p, { name, color, member });
    this.sync();
  }

  setReady(id, ready) {
    const p = this.players.get(id);
    if (!p || this.state !== LOBBY) return;
    p.ready = !!ready;
    this.touch(id);
    this.sync();
  }

  // ---- Oda sahibi ----
  makeHost(id) { this.hostId = id; this.hostAt = this.now(); this.hostWarned = false; }
  /** Sahibin orada olduğunu gösteren her hareket. */
  touch(id) {
    if (id !== this.hostId || !id) return;
    this.hostAt = this.now();
    if (this.hostWarned) { this.hostWarned = false; this.out.player(id, 'idle', { left: 0 }); }
  }
  /** Sahip işlemi yapılabilir mi? Olmazsa sebebini döndürür. */
  refuse(id) {
    if (!this.players.has(id) || id !== this.hostId) return 'Bunu yalnızca oda sahibi yapabilir.';
    if (this.state !== LOBBY) return 'Bu yalnızca lobide yapılabilir.';
    this.touch(id);
    return null;
  }

  /** Lobi ayarı. Hata yazısı ya da null döndürür. */
  setOption(id, o) {
    const no = this.refuse(id);
    if (no) return no;
    const { S, opts } = this, { key, value } = o && typeof o === 'object' ? o : {};
    if (this.quick && key !== 'bots' && key !== 'auto') return 'Hızlı oyunda yalnızca bot ve başlatma ayarı değişir.';
    if (key === 'open' && typeof value === 'boolean') this.open = value;
    else if (key === 'grab' && typeof value === 'string' && Object.hasOwn(S.GRABS, value)) opts.grab = value;
    else if (key === 'twist' && S.TWIST_MODES.includes(value)) {
      if (S.cfg?.twists.on === false) return 'Sürprizler şu an kapalı.';
      if (value === opts.twist) return null;
      opts.twist = value;
      this.reloadLobby();
    } else if (key === 'bots' && typeof value === 'boolean') {
      if (value && !this.crew) return 'Botlar şu an kapalı.';
      opts.bots = value;
      if (!value) this.clearBots();
      if (this.auto) this.endsAt = this.enough ? this.now() + S.QUICK_LOBBY_MS : 0;
    } else if (key === 'auto' && typeof value === 'boolean') {
      opts.auto = value;
      this.endsAt = this.auto && this.enough ? this.now() + S.QUICK_LOBBY_MS : 0;
    } else if (key === 'squad' && S.SQUAD_SIZES.includes(value)) {
      if (!S.squadOn(value, S.cfg)) return 'Bu takım şovu şu an kapalı.';
      opts.squad = value;
      while (this.bots.length && this.players.size > this.botFill) this.dropBot();
    } else if (key === 'rule' && (value === null || (typeof value === 'string' && Object.hasOwn(S.RULES, value)))) {
      if (value === opts.rule) return null;
      opts.rule = value;
      while (this.bots.length && this.players.size > this.botFill) this.dropBot();
      this.reloadLobby();
    } else if (key === 'max' && Number.isInteger(value) && value >= 2 && value <= (this.extra ? this.extra.MAX : S.MAX_PLAYERS)) {
      const n = this.humans.length;
      if (value < n) return `Odada ${n} kişi var, sınır bunun altına inemez.`;
      opts.max = value;
      while (this.players.size > value) this.dropBot();
    } else if (key === 'mode' && (value === 'show' || value === 'single' || (typeof value === 'string' && Object.hasOwn(S.EXTRA, value)))) {
      if (value === opts.mode) return null;
      const X = S.EXTRA[value];
      if (X) {
        if (!S.extraOn(value, S.cfg)) return `${X.name} şu an kapalı.`;
        if (this.humans.length > X.MAX) return `${X.name} en fazla ${X.MAX} kişiyle oynanır.`;
        opts.max = Math.min(opts.max, X.MAX);
      }
      opts.mode = value;
      while (this.bots.length && this.players.size > this.botFill) this.dropBot();
      this.newVote();
      this.reloadLobby();
    } else if (key === 'boss' && (value === null || (Number.isInteger(value) && value >= 0 && value < S.BOSSES.length))) {
      if (value > this.bossTop) return 'Bu patron için önce bir öncekini yenmelisiniz.';
      opts.boss = value; this.reloadLobby();
    } else if (key === 'games' && value && S.NIGHT.COUNTS.includes(value.n) && Array.isArray(value.off) && value.off.every((x) => S.GAME_IDS.includes(x))) {
      const off = [...new Set(value.off)];
      if (S.GAME_IDS.length - off.length < 2) return 'En az iki oyun açık kalmalı.';
      opts.night = { n: value.n, off }; this.reloadLobby();
    } else if (key === 'pick' && value && typeof value === 'object' && typeof value.slot === 'string' && Object.hasOwn(opts.picks, value.slot)) {
      const { slot, map = null } = value, first = slot === 'race' || slot === 'single';
      if (map === 'vote') { if (!first) return 'Yalnızca ilk tur oylanabilir.'; }
      else if (map !== null) {
        const m = S.MAPS.find((x) => x.id === map);
        if (!m || !S.fitsSlot(m, slot)) return 'Bu harita bu tura uygun değil.';
        if (this.off.includes(map)) return 'Bu harita şu an kapalı.';
        const other = slot === 'race' ? 'race2' : slot === 'race2' ? 'race' : null;
        if (other && opts.picks[other] === map) return 'Bu harita diğer yarış turunda seçili.';
        if (slot === 'race2' && this.candidates && opts.picks.race === 'vote' && this.candidates.includes(map)) return 'Bu harita ilk tur oylamasında aday.';
      }
      if (opts.picks[slot] === map) return null;
      opts.picks[slot] = map;
      if (slot === this.firstSlot) { this.newVote(); this.reloadLobby(); }
      // Lobide duran rastgele harita az önce ikinci yarışa konduysa değişsin
      else if (slot === 'race2' && !this.single && !opts.picks.race && this.map.id === map) this.reloadLobby();
    } else return 'Geçersiz ayar.';
    this.sync();
    return null;
  }

  /** Kurulan odada tek takım haritası seçiliyken takım tercihi; null karışık. */
  pickTeam(id, t) {
    const p = this.players.get(id);
    if (!p || this.state !== LOBBY || ![0, 1, null].includes(t)) return;
    p.want = t;
    this.touch(id);
    this.sync();
  }

  newVote() {
    this.votes.clear();
    const { S, off, recent, random } = this, { race2 } = this.opts.picks;
    this.candidates = !this.voting ? null : S.voteCandidates(S.MAPS, {
      kind: this.single ? 'any' : 'race', off, recent, rate: S.cfg?.mapRate, random, skip: this.single || !race2 ? [] : [race2],
    });
    // İkinci yarışa konan tek açık haritaysa aday kalmaz; o zaman yine o aday olur
    if (this.candidates && !this.candidates.length) this.candidates = [race2];
  }
  vote(id, mapId) {
    if (this.state !== LOBBY || !this.players.has(id) || !this.voting || !this.candidates.includes(mapId)) return;
    this.votes.set(id, mapId);
    this.touch(id);
    this.sync();
  }
  /** Lobi haritası değişti: herkes yeni başlangıç yerine alınır. */
  reloadLobby() {
    this.used = [];
    this.setMap('race', 0);
    if (!this.yard) for (const p of this.players.values()) this.place(p);
  }
  /** Panelden kapatılan haritaları seçimlerden düşürür. */
  checkMaps() {
    const { picks } = this.opts, { off } = this;
    this.cfgSeen = this.S.cfg;
    if (this.weekly) this.freshRule(true);
    if (this.extra && !this.quick && !this.S.extraOn(this.opts.mode, this.S.cfg)) { this.opts.mode = 'show'; this.reloadLobby(); }
    if (!this.S.squadOn(this.opts.squad, this.S.cfg)) this.opts.squad = 1;
    for (const k of Object.keys(picks)) if (off.includes(picks[k])) picks[k] = null;
    if (off.includes(this.queued)) this.queued = null;
    const stale = this.candidates?.some((id) => off.includes(id));
    if (stale) this.newVote();
    if (stale || (this.forced === null && off.includes(this.map.id)) || (this.map.twist && (this.S.cfg?.twists.on === false || this.S.cfg?.twists.off?.includes(this.map.twist)))) this.reloadLobby();
  }

  /** Hafta ya da panel ayarı değiştiyse bekleyen haftalık oda yeni kurala geçer. */
  freshRule(reload = false) {
    const rule = this.S.weeklyRule(this.S.cfg, this.now());
    if (rule === this.opts.rule) return;
    this.opts.rule = rule;
    if (reload) this.reloadLobby();
  }

  start(id) {
    const no = this.refuse(id);
    if (no) return no;
    const n = this.coming;
    if (this.squadSize > 1 && n > 1 && n <= this.squadSize) return 'Takım şovu için en az iki takım gerekir. Botları aç ya da Tek seç.';
    if (this.extra && n < this.extra.MIN) return `${this.extra.name} için en az ${this.extra.MIN} kişi gerekir. Botları aç ya da arkadaş çağır.`;
    this.startShow();
    return null;
  }
  kick(id, pid) {
    const no = this.refuse(id), p = this.players.get(pid);
    if (no) return no;
    if (!p || pid === id) return 'Bu oyuncu artık odada değil.';
    if (this.quick) return 'Hızlı oyunda kimse odadan atılamaz.';
    if (p.bot) return 'Botları kaldırmak için bot ayarını kapat.';
    if (p.key) this.banned.add(p.key);
    this.out.kick(pid, 'Oda sahibi seni odadan çıkardı.');
    return null;
  }
  giveHost(id, pid) {
    const no = this.refuse(id);
    if (no) return no;
    if (!this.players.has(pid) || this.players.get(pid).bot) return 'Bu oyuncu artık odada değil.';
    this.makeHost(pid);
    this.sync();
    return null;
  }
  /** Sahada yalnızca botlar kaldıysa sahip şovu bitirip lobiye döner. */
  skip(id) {
    if (id !== this.hostId || !this.botsOnly) return 'Bunu yalnızca oda sahibi, oyunda botlar kalınca yapabilir.';
    this.enterLobby();
    this.sync();
    return null;
  }
  // ---- Yetkili işlemleri (yönetim paneli) ----
  /** Sıraya konabilecek haritalar: kalan turlardan birine uyanlar. */
  nextMaps() {
    if (this.comp || this.lesson || this.trial) return [];
    const { S, off } = this, live = this.running, slots = this.single ? ['single'] : live && !this.practice && this.stage < this.plan.length - 1
      ? this.plan.slice(this.stage + 1).map((p, i) => S.slotOf(this.stage + 1 + i, p.kind)) : ['race', 'survival', 'race2', 'final'];
    return S.MAPS.filter((m) => !off.includes(m.id) && slots.some((s) => S.fitsSlot(m, s))).map((m) => m.id);
  }
  /** İşlem yapılamıyorsa sebebi, yapılabiliyorsa null. */
  staffRefuse(op, v) {
    if (op === 'say') return typeof v === 'string' && v.trim().length >= 3 ? null : 'Mesaj en az 3 harf olmalı.';
    if (this.comp) return 'Dereceli ve turnuva odalarında bu yapılamaz.';
    if (this.lesson || this.trial) return 'Tek kişilik odada bu yapılamaz.';
    const p = this.players.get(v);
    if (op === 'map') return v === null || this.nextMaps().includes(v) ? null : 'Bu harita kalan turlara uymuyor ya da kapalı.';
    if (op === 'start') return this.state !== LOBBY ? 'Oyun zaten başladı.' : this.players.size ? null : 'Oda boş.';
    if (op === 'end') return this.state === RACING ? null : 'Şu an süren bir tur yok.';
    if (op === 'botAdd') return !this.crew ? 'Botlar şu an kapalı.' : this.state !== LOBBY ? 'Bot yalnızca lobide eklenir.' : this.players.size >= Math.min(this.opts.max, this.botFill) ? 'Bot için yer kalmadı.' : null;
    if (op === 'botDrop') return p?.bot ? null : 'Bu bot artık odada değil.';
    if (op === 'host') return this.quick ? 'Hızlı oyun odasının sahibi olmaz.' : !p || p.bot ? 'Bu oyuncu artık odada değil.' : v === this.hostId ? 'Bu oyuncu zaten sahibi.' : null;
    return 'Bilinmeyen işlem.';
  }
  staff(op, v) {
    const no = this.staffRefuse(op, v);
    if (no) return no;
    if (op === 'say') { this.out.room('announce', { text: v }); return null; }
    if (op === 'map') { this.queued = v; if (this.state === LOBBY) { this.newVote(); this.reloadLobby(); } }
    if (op === 'start') { this.startShow(); return null; }
    if (op === 'end') { this.out.room('announce', { text: 'Bu tur bir yetkili tarafından bitirildi, ödül verilmedi.' }); this.endRound(true); return null; }
    if (op === 'botAdd') { if (this.botCap !== null) this.botCap++; if (!this.addBot(true)) { if (this.botCap !== null) this.botCap--; return 'Bot sınırı dolu, yenisi eklenemedi.'; } }
    if (op === 'botDrop') { this.botCap = this.bots.length - 1; this.remove(v); return null; }
    if (op === 'host') this.makeHost(v);
    this.sync();
    return null;
  }
  get botsOnly() { return this.running && !this.practice && this.alive.length > 0 && this.alive.every((p) => p.bot); }
  /** Başkaları beklerken dalıp giden sahibin yerine sıradaki geçer. */
  watchHost(now) {
    const { S } = this, idle = now - this.hostAt;
    if (this.humans.length < 2) { if (this.hostWarned || idle > 1000) this.touch(this.hostId); return; }
    if (idle >= S.HOST_IDLE_MS) {
      const ids = this.humans.map((p) => p.id);
      this.out.player(this.hostId, 'idle', { left: 0 });
      this.makeHost(ids[(ids.indexOf(this.hostId) + 1) % ids.length]);
      this.sync();
    } else if (idle >= S.HOST_WARN_MS && !this.hostWarned) {
      this.hostWarned = true;
      this.out.player(this.hostId, 'idle', { left: S.HOST_IDLE_MS - idle, host: true });
    }
  }

  place(p) {
    const s = this.S.spawnPoint(this.ground, 0, p.spot ?? p.slot), now = this.now();
    Object.assign(p, {
      x: s.x, y: s.y, z: s.z, ry: s.ry || 0, a: 0, cp: 0, finish: null, ...ZERO, seen: null,
      active: !!p.bot, idleAt: 0, warned: false, idleFalls: 0, airAt: 0, inRound: false,
      budget: this.S.MOVE_CAP, lastAt: now, graceUntil: now + 1500,
    });
  }

  // ---- Şov döngüsü ----
  enterLobby() {
    this.state = LOBBY;
    this.yard = this.S.cfg?.yard?.on !== false && !this.lesson && !this.trial ? new Yard(this) : null;
    this.clearBots();
    this.botCap = null;
    this.botAt = this.now() + 1000;
    this.results = null;
    this.practice = false;
    this.used = [];
    this.stage = 0;                // şovdaki tur sırası (0'dan)
    this.plan = this.S.planShow(2);
    this.fallen = [];              // önceki turlarda elenenler, sondan başa
    this.squads = null; this.game = null;
    this.startAt = 0;
    this.epoch = this.now();
    this.late = false;
    this.endsAt = this.auto && this.players.size && this.enough ? this.now() + this.S.QUICK_LOBBY_MS : 0;
    this.hostAt = this.now(); this.hostWarned = false;
    if (this.weekly) this.freshRule();
    this.newVote();
    this.setMap('race', 0);
    for (const p of this.players.values()) { p.ready = false; p.racer = true; p.alive = false; p.out = null; p.squad = null; this.place(p); }
  }

  // ---- Süre yarışı ----
  /** Koşuyu baştan kurar; her koşu aynı yerden ve aynı düzende başlar. */
  runTrial(wait) {
    this.used = []; this.run = [];
    this.setMap('race', 0);
    for (const p of this.players.values()) p.spot = 2;
    this.startShow();
    this.startAt = this.epoch = this.now() + wait; this.endsAt = this.startAt + this.map.limitMs;
  }
  again(id) {
    if (!this.trial || !this.players.has(id)) return 'Burada yeniden başlatılamaz.';
    this.runTrial(this.S.TRIAL_AGAIN_MS); this.sync();
    return null;
  }

  resetDoors() {
    this.openDoors = new Set();
    // Süre yarışında doğru kapılar da herkese aynıdır
    let n = this.S.TRIAL_SEED;
    const random = this.trial ? () => { n = (n * 48271) % 2147483647; return n / 2147483647; } : this.random;
    this.realDoors = this.map.doors.map((d) => {
      const ids = d.xs.map((_, i) => i);
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      return new Set(ids.slice(0, d.real));
    });
  }

  startShow() {
    if (this.wantBots) while (this.addBot());
    if (this.extra && this.players.size < this.extra.MIN) { this.endsAt = 0; for (const p of this.humans) p.ready = false; this.sync(); return; }   // yeterli kişi yok, beklenir
    this.checkMaps();
    if (this.voting) { this.starting = true; this.used = []; this.setMap('race', 0); this.starting = false; }
    if (this.hostWarned) this.touch(this.hostId);
    this.showId = crypto.randomUUID();
    this.showCfg = this.S.cfg;
    this.showAt0 = this.now();
    this.stage = 0;
    this.fallen = [];
    for (const p of this.players.values()) { p.alive = true; p.out = null; p.squad = null; }
    this.entrants = this.players.size;
    this.practice = this.entrants === 1 && !this.extra;
    this.quits = [];
    this.field = this.comp ? this.alive.filter((p) => p.member).map((p) => ({ pid: p.id, userId: p.member.id })) : null;
    this.humanCount = this.humans.length;
    this.memberCount = new Set(this.alive.filter((p) => p.member).map((p) => p.member.id)).size;
    this.squads = this.squadSize > 1 && this.entrants > this.squadSize ? new Squads(this, this.alive, this.squadSize) : null;
    this.plan = this.S.planShow(this.entrants, this.single ? this.map : null, this.squads?.count);
    if (this.extra) {
      const { S, opts } = this, off = opts.night.off;
      this.plan = opts.mode === 'hide' ? Array.from({ length: S.HIDE.ROUNDS }, () => ({ kind: 'hide', quota: 0 }))
        : opts.mode === 'boss' ? [{ kind: 'boss', quota: 0 }] : S.pickGames(opts.night.n, off, this.random).map((game) => ({ kind: 'mini', quota: 0, game }));
      this.game = new MODES[opts.mode](this);
      if (opts.mode !== 'hide') { this.used = []; this.setMap(this.plan[0].kind, 0); }
    }
    this.startCountdown();
  }

  /** Eleme yapmayacak turu atlayıp sıradaki turu kurar. */
  nextStage() {
    const last = this.plan.length - 1;
    do this.stage++; while (this.stage < last && this.plan[this.stage].quota >= this.sides(this.alive));
    this.setMap(this.plan[this.stage].kind, this.stage);
    this.startCountdown();
  }

  startCountdown() {
    this.state = COUNTDOWN;
    if (this.map.id === this.queued) this.queued = null;
    this.round++;
    this.raceId = crypto.randomUUID();
    this.departed = [];
    this.results = null;
    this.startAt = this.epoch = this.now() + this.S.COUNTDOWN_MS;
    // Panelden değişen süre yalnızca parkurlarda geçer; meydanların süresi engellerine bağlıdır
    this.endsAt = this.startAt + (this.map.arena || this.comp ? this.map.limitMs : (this.S.cfg?.rules?.raceSec ?? this.map.limitMs / 1000) * 1000);
    if (this.map.team) { this.teams = new Teams(this); this.teams.form(this.alive); }
    for (const p of this.players.values()) { p.racer = p.alive; this.place(p); p.inRound = p.alive; }
    if (this.game) { this.endsAt = this.startAt + this.map.limitMs; this.game.begin(); }
    this.sync();
  }

  get final() { return !this.practice && this.stage === this.plan.length - 1; }
  /** Bu turdan geçecek kişi (takım şovunda takım) sayısı. */
  get quota() { return this.teams && !this.practice ? Math.max(...this.teams.size) : this.plan[this.stage].quota; }

  eliminate(p, why) {
    if (this.state !== RACING || !p.racer || p.finish !== null) return;
    if (this.game) { this.game.fell?.(p); return; }
    // Hayatta kalmada kontenjan dolduysa tur zaten bitti; geç düşen elenmez
    if ((this.map.arena || this.map.oneLife) && !this.map.team && this.sides(this.racers) <= this.quota) return;
    p.out = { at: this.now() - this.startAt, why };
    p.racer = false; p.alive = false;
    this.contact.drop(p);
    this.contact.loseTail(p);
    if (this.teams) { this.teams.drop(p); this.teams.tell(); }
    this.sync();
  }

  /** Tur sıralaması: bitirenler, sahada kalanlar, son elenenden ilk elenene. */
  order() {
    const { map, contact: c } = this;
    const tail = (p) => (c.tails.has(p.id) ? 1e9 : 0) + c.held(p);
    return [...[...this.players.values()].filter((p) => p.inRound), ...this.departed].sort((a, b) => {
      if (a.finish !== null || b.finish !== null) return (a.finish ?? Infinity) - (b.finish ?? Infinity);
      if (a.out || b.out) return (b.out ? b.out.at : Infinity) - (a.out ? a.out.at : Infinity) || 0;
      if (map.team) return b.pts - a.pts || tail(b) - tail(a);
      if (map.keep) return c.held(b) - c.held(a);
      if (map.tails) return tail(b) - tail(a);
      if (map.flying) return Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z);
      return b.cp - a.cp || b.z - a.z;
    });
  }

  /** manual: yetkili bitirdi; kimse ödül almaz, boş bekleme sayılmaz. */
  endRound(manual = false) {
    if (this.game) { this.game.end(manual); return; }
    const now = this.now(), order = this.order(), here = (p) => this.players.has(p.id);
    // Daha ilk turda herkes çıkıp gittiyse yarış olmamıştır
    if (!this.practice && !this.single && this.stage === 0 && this.sides(order) === 1) { this.rank(order); this.enterLobby(); this.sync(); return; }
    const { map } = this, caught = (map.flying || map.keep) && order.some((p) => p.finish !== null), won = this.teams ? this.teams.winner() : null;
    let through = order.filter((p) => (map.team ? !this.practice && p.team === won && !p.out : map.keep && !caught ? p === order[0] && this.contact.held(p) > 0 : map.tails && !map.keep ? this.contact.tails.has(p.id) : (map.arena && !caught) || (map.oneLife && !this.practice) ? !p.out : p.finish !== null));
    // Yetkili erken bitirdiyse kontenjan o anki sıralamaya göre dolar
    if (manual && !this.final && !this.practice && !map.team) through = order.filter((p) => !p.out);
    // Kimse başaramadıysa en iyiler geçer; hiç oynamayan son çaredir
    if (!this.practice && !through.some(here)) {
      const left = order.filter(here);
      through = left.some((p) => p.active) ? left.filter((p) => p.active) : left;
    }
    const { squads } = this, cut = !map.team && (this.final || !map.arena) ? Math.max(1, this.quota) : Infinity;
    if (squads) {
      if (!manual) squads.score(order);
      // Geçen üye takımını da taşır; elenip odadan çıkan arkadaş sayılmaz
      const on = squads.of(through).slice(0, cut), own = new Set(through);
      through = on.flatMap((s) => [...through.filter((p) => p.squad === s), ...order.filter((p) => p.squad === s && !own.has(p) && here(p))]);
    } else through = through.slice(0, cut);
    const passed = new Set(through), stay = through.filter(here);
    order.sort((a, b) => passed.has(b) - passed.has(a));
    const last = !this.practice && (this.final || this.sides(stay) <= 1);
    const winner = !last ? null : this.final ? through[0] || null : stay[0] || null;

    for (const p of order) {
      p.alive = passed.has(p) && here(p);
      if (!passed.has(p) && !p.out) p.out = { at: now - this.startAt, why: 'time' };
      if (!manual) p.afk = p.active ? 0 : p.afk + 1;
    }
    if (!manual) this.settle(order, passed, winner, last);
    if (squads) {
      const rank = squads.rank(order, passed, winner);
      order.sort((a, b) => rank.indexOf(a.squad) - rank.indexOf(b.squad));
      for (const p of order) if (p.alive) p.out = null;
    }
    const rows = order.map((p) => ({ id: p.id, name: p.name, color: p.color, time: map.arena ? null : p.finish, passed: passed.has(p), done: p.finish !== null, team: p.team, squad: p.squad }));
    this.contact.reset();
    if (last || this.practice) this.finishShow(rows, winner);
    else {
      this.fallen = [...rows.filter((r) => !r.passed), ...this.fallen];
      this.state = ROUND_END;
      this.results = rows;
      this.endsAt = now + this.S.ROUND_END_MS;
      this.sync();
    }
    if (this.out.kick) for (const p of order) {
      if (!p.bot && p.afk >= this.S.AFK_ROUNDS && here(p)) this.out.kick(p.id, 'Üst üste iki turda hiç oynamadığın için odadan çıkarıldın.');
    }
  }

  finishShow(rows, winner) {
    this.state = FINISHED;
    this.endsAt = this.now() + (this.trial ? this.S.TRIAL_IDLE_MS : this.lesson ? this.S.LESSON_END_MS : this.S.PODIUM_MS);
    this.winner = winner ? winner.id : 0;
    for (const p of this.winners(winner)) p.wins++;
    this.results = [...rows, ...this.fallen];
    // Takım podyumu: kazanandan sonra ortak puana göre
    if (this.squads) { const v = (r) => (r.squad === winner?.squad ? 1e9 : this.squads.pts[r.squad]); this.results.sort((a, b) => v(b) - v(a) || a.squad - b.squad); }
    this.recent = [...this.used, ...this.recent].slice(0, 6);
    this.rank(rows, this.winner);
    this.sync();
  }

  /** Kazananla birlikte kazananlar: takım şovunda takımın odada kalan bütün üyeleri. */
  winners(winner) { return !winner ? [] : this.squads ? [winner, ...[...this.players.values()].filter((p) => p !== winner && p.squad === winner.squad)] : [winner]; }

  /** Turlar arasında tek kişi (ya da takım) kaldı: tacı alır. Hiç tur oynanmadıysa lobiye dönülür. */
  walkover() {
    const p = this.alive[0];
    if (!p || (this.stage === 0 && this.state === COUNTDOWN)) { if (p) this.rank([p]); this.enterLobby(); this.sync(); return; }
    this.raceId = crypto.randomUUID();
    const all = this.winners(p);
    for (const q of all) Object.assign(q, { active: true, finish: null, ...ZERO });
    this.settle(all, new Set(all), p, true);
    this.finishShow(all.map((q) => ({ id: q.id, name: q.name, color: q.color, time: null, passed: true, squad: q.squad })), p);
  }

  /**
   * Yarışmalı şovun son sıralaması, şov başına bir kez bildirilir: kazanan, son turdakiler,
   * önceki turlarda elenenler, en sonda oyunu bırakanlar (ilk bırakan en altta).
   */
  rank(rows, winner = 0) {
    const { field } = this;
    if (!field || this.void) return;
    this.field = null;
    const user = new Map(field.map((f) => [f.pid, f.userId])), seen = [...new Set([winner, ...rows.map((r) => r.id), ...this.fallen.map((r) => r.id)])].filter((id) => user.has(id));
    const left = field.map((f) => f.pid).filter((id) => !seen.includes(id)).sort((a, b) => this.quits.indexOf(b) - this.quits.indexOf(a));
    this.onShow?.(this, {
      showId: this.showId, startedAt: this.showAt0, endedAt: this.now(),
      players: [...seen, ...left].map((pid, i) => ({ pid, userId: user.get(pid), place: i + 1, quit: i >= seen.length })),
    });
  }

  /** extra: ayrı modların sonucu (rewards.js, extraCoins). */
  settle(order, passed, winner, final, extra = null) {
    if (!this.onRace || !order.length) return;
    // Takım şovunun finalinde derece takımındır: birinci takımın herkesi birincidir
    const win = new Set(this.winners(winner)), rank = this.squads && final ? this.squads.rank(order, passed, winner) : null;
    this.onRace(this, {
      extra, raceId: this.raceId, showId: this.showId, round: this.stage + 1, mapId: this.map.id, twist: this.map.twist || null, rule: this.rule, weekly: this.weekly, kind: this.map.kind,
      timed: this.map.timed, final, practice: this.practice, single: this.single, lesson: this.lesson, trial: this.trial ? this.run : null,
      startedAt: this.startAt, endedAt: this.now(), cfg: this.showCfg, entrants: this.humanCount, bots: this.entrants - this.humanCount, memberCount: this.memberCount,
      rows: order.map((p, i) => ({
        pid: p.id, userId: p.member ? p.member.id : null, bot: !!p.bot, place: rank ? rank.indexOf(p.squad) + 1 : i + 1, time: this.map.arena ? null : p.finish,
        qualified: passed.has(p), won: win.has(p), active: p.active,
        pushes: p.pushes, doors: p.doors, grabs: p.grabs, escapes: p.escapes, tails: p.tails, catches: p.catches || 0, duos: p.duos || 0, dives: p.dives, falls: p.falls, fixes: p.fixed || 0, crown: p.crown, goals: p.goals, eggs: p.eggs,
        close: !final && !this.map.team && !this.squads && passed.has(p) && i + 1 === passed.size && passed.size < order.length,
      })),
    });
    if (!this.practice && !this.lesson && !this.trial && this.entrants === this.humanCount) for (const p of order) p.duos = 0;   // arkadaşla kutlama, sıradaki turun görevlerine sayıldı
  }

  tick() {
    const now = this.now();
    for (const f of this.queue.splice(0)) this.out.room('fx', f);
    this.contact.tick(now);
    if (this.lesson) tickDummy(this, now);
    if (this.state === LOBBY && this.players.size) { this.fillBots(now); this.yard?.tick(now); }
    if (this.state === LOBBY && this.players.size) {
      if (this.cfgSeen !== this.S.cfg) { this.checkMaps(); this.sync(); }
      if (this.comp) this.compLobby(now);
      else if (!this.auto) this.watchHost(now);
      else {
        this.clock(now);
        // Botsuz odada tek başına hazır diyen deneme oynar
        const all = this.quick && (this.enough || (this.players.size === 1 && !this.extra)) && this.humans.every((p) => p.ready);
        if ((this.endsAt && now >= this.endsAt) || all) this.startShow();
      }
    } else if (this.running && this.state !== RACING && !this.practice && this.sides(this.alive) < (this.extra?.MIN ?? 2)) {
      if (this.game) { this.enterLobby(); this.sync(); } else this.walkover();
    } else if (this.state === COUNTDOWN && now >= this.startAt) {
      this.state = RACING;
      this.world.live = true;
      for (const p of this.racers) { p.idleAt = now; p.lastAt = now; }
      if (this.map.team === 'tail') this.teams.dealTails(); else if (this.map.tails && !this.map.keep) this.contact.deal();
      this.teams?.tell();
      this.sync();
    } else if (this.state === RACING) {
      this.referee(now);
      this.teams?.tick(now);
      const racers = this.racers, there = racers.filter((p) => p.finish !== null), done = there.length, n = this.sides(racers);
      // Süreli tek haritada son kalan da parkuru bitirebilsin
      const alone = n <= (this.single && this.map.timed ? 0 : 1);
      const over = this.game ? this.game.over || this.alive.length < this.extra.MIN : this.teams ? this.teams.over(now) : (!this.practice && alone) || (this.map.oneLife && !this.practice && n <= this.quota) || (this.map.arena && !done ? n <= this.quota
        : this.sides(there) >= Math.max(1, this.quota) || done >= racers.length);
      if (over || (!this.teams && now >= this.endsAt)) this.endRound();
    } else if (this.state === ROUND_END && now >= this.endsAt) {
      this.nextStage();
    } else if (this.state === FINISHED && now >= this.endsAt && (this.lesson || this.trial)) {
      for (const p of this.humans) this.out.kick(p.id, '');
    } else if (this.state === FINISHED && now >= this.endsAt) {
      this.enterLobby();
      this.sync();
    }
    if (this.game) { this.game.tick(now); if (this.game.cast) { this.game.cast(now); return; } }
    const racers = this.racers, ball = this.teams?.ball || (this.state === LOBBY && this.yard?.ball);
    if (racers.length) {
      this.out.room('s', { t: now, p: racers.map((p) => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.ry), p.a]), ...(ball && { b: Object.values(ball).map(r2) }) });
    }
  }

  /** Yarışmalı lobi: yeterli üye gelince kısa süre daha beklenir, gelmezse late işaretlenir. */
  compLobby(now, joined = false) {
    const { S } = this, n = this.humans.length, enough = n >= S.COMP_MIN;
    if (enough !== !!this.gather) { this.gather = enough; this.late = false; this.endsAt = 0; }
    if (!this.endsAt && !this.late) this.endsAt = now + (enough ? S.COMP_GATHER_MS : S.COMP_WAIT_MS);
    if (joined) return;
    if (enough) {
      if (this.full) this.endsAt = Math.min(this.endsAt, now + S.COMP_FULL_MS);
      if (now >= this.endsAt || this.humans.every((p) => p.ready)) this.startShow();
    } else if (!this.late && now >= this.endsAt) { this.late = true; this.endsAt = 0; this.sync(); }
  }

  /** Tur sürerken boş bekleme, petek kırılması ve havada asılı kalma denetimi. */
  referee(now) {
    if (this.game) return;
    const { S, map, t } = this, tiles = this.tiles ||= [];
    for (const p of this.racers) {
      if (p.finish !== null || this.lesson || this.trial) continue;
      if (map.arena) {
        if (!p.bot && now - p.lastAt > S.SILENT_MS) { this.eliminate(p, 'silent'); continue; }
        if (!map.tiles) continue;
        S.tilesUnder(map, p, t, this.world, tiles);
        if (map.breaks) for (const el of tiles) {
          if (this.broken.has(el.i)) continue;
          this.broken.set(el.i, t + S.TILE_BREAK_S);
          this.out.room('tile', { i: el.i, t: t + S.TILE_BREAK_S });
        }
        if (tiles.length) p.airAt = 0;
        else if (!p.airAt) p.airAt = now;
        else if (now - p.airAt > 2500) this.eliminate(p, 'fall');
        continue;
      }
      const idle = now - p.idleAt;
      if (idle >= S.IDLE_DROP_MS) {
        p.idleAt = now; p.warned = false; p.idleFalls++;
        this.out.room('fx', { k: 'sink', id: p.id });
        if (p.idleFalls >= S.IDLE_FALLS) this.eliminate(p, 'idle');
      } else if (idle >= S.IDLE_WARN_MS && !p.warned) {
        p.warned = true;
        this.out.player(p.id, 'idle', { left: S.IDLE_DROP_MS - idle, last: p.idleFalls + 1 >= S.IDLE_FALLS });
      }
    }
  }

  act(p) {
    p.active = true; p.idleAt = this.now();
    if (p.warned) { p.warned = false; this.out.player(p.id, 'idle', { left: 0 }); }
  }

  // ---- İstemci olayları ----
  move(id, m) {
    const p = this.players.get(id);
    if (!p || !p.racer || !Array.isArray(m) || m.length < 5 || !m.every(num)) return;
    const [x, y, z, ry, a] = m;
    if (this.game && m.length > 5) p.mt = m[5];   // bu konumun tur zamanı; atlama kararı gecikmeden etkilenmez
    const now = this.now(), S = this.S, held = this.contact.limit(p);
    if (held !== null) p.budget = Math.min(p.budget, 2.5);
    p.budget = Math.min(S.MOVE_CAP, p.budget + ((now - p.lastAt) / 1000) * (held ?? S.MOVE_RATE));
    p.lastAt = now;

    const d = Math.hypot(x - p.x, z - p.z);
    if (this.game?.frozen?.(p)) { p.ry = ry; p.a = 0; if (d > 1.2 && now >= p.graceUntil) { p.graceUntil = now + 500; this.out.player(id, 'correct', { x: p.x, y: p.y, z: p.z }); } return; }
    const live = this.state === RACING || this.state === ROUND_END || this.state === FINISHED;
    const sp = S.spawnPoint(this.ground, p.cp, p.spot ?? p.slot, live ? this.t : -1);
    const respawn = Math.hypot(x - sp.x, z - sp.z) < 5 && Math.abs(y - sp.y) < 3;
    const closed = this.state === LOBBY || this.state === COUNTDOWN;
    // Tutulan, tutuşu yok sayıp koşarsa olduğu yerde tutulur
    if (held !== null && d > p.budget && !respawn) {
      if (now >= p.graceUntil) { p.graceUntil = now + 150; this.out.player(id, 'correct', { x: p.x, y: p.y, z: p.z }); }
      return;
    }
    const badGate = closed && z > this.ground.gateZ + 3;
    if ((d > p.budget && !respawn) || badGate || y > this.ground.maxY + (this.map.jumps ? 4 : 0)) {
      if (now < p.graceUntil) return;
      p.graceUntil = now + 800;
      p.fixes++; p.fixed++;
      p.x = sp.x; p.y = sp.y; p.z = sp.z;
      this.out.player(id, 'correct', sp);
      return;
    }
    if (!respawn || d <= p.budget) p.budget -= d;
    const back = d > 3 && respawn && p.y < sp.y - 3;   // düşüp geri gelmiş
    if (d > 3 && respawn) { if (this.state === RACING && p.finish === null) p.falls++; this.contact.drop(p); if (this.map.tails) this.contact.loseTail(p); this.teams?.drop(p); p.shield = now + S.SPAWN_SHIELD_MS; }
    if ((a & 7) === DIVE && p.a !== DIVE && this.state === RACING && p.finish === null) p.dives++;
    p.x = x; p.y = y; p.z = z; p.ry = ry; p.a = a & 7;
    if (a & ACTED) this.touch(id);

    if (this.state !== RACING || p.finish !== null) return;
    if (this.trial && now - this.startAt >= (this.run.length ? this.run.at(-1)[0] + S.GHOST_MS : 0)) this.run.push([now - this.startAt, x, y, z, ry, p.a]);
    if (a & ACTED) this.act(p);
    if (this.map.respawn) { if (y < S.fallY(this.map, 0)) { this.contact.drop(p); this.contact.loseTail(p); this.teams?.drop(p); } return; }
    if (this.map.arena) { if (y < S.fallY(this.map, 0, this.t)) this.eliminate(p, this.map.lava ? 'lava' : 'fall'); return; }
    if (this.map.oneLife && !this.practice && (back || y < S.fallY(this.map, p.cp))) { this.eliminate(p, 'fall'); return; }
    if (y < S.slimeY(this.map, this.t) - 0.1) { this.eliminate(p, 'slime'); return; }
    p.cp = S.nextCheckpoint(this.map, p.cp, p);
    if (S.hasFinished(this.map, p.cp, p)) {
      p.finish = now - this.startAt;
      if (this.trial) this.run.push([p.finish, x, y, z, ry, p.a]);
      this.contact.drop(p);
      this.sync();
    }
  }

  /** Süren takım oyununda ya da takım şovunda aynı takımdalar mı? */
  mates(p, q) { return (!!this.teams && p.team === q.team) || (!!this.squads && p.squad !== null && p.squad === q.squad); }

  push(id) {
    if (this.game && this.state === RACING && this.game.hit(id) !== false) return;
    const p = this.players.get(id), now = this.now(), S = this.S;
    if (!p || !p.racer || now - p.pushAt < S.PUSH_COOLDOWN_MS / (this.map.push ? 2 : 1)) return;
    p.pushAt = now;
    if (this.state === RACING && p.finish === null) this.act(p);
    const fx = Math.sin(p.ry), fz = Math.cos(p.ry);
    let best = null, bestD = S.PUSH_RANGE;
    for (const q of this.racers) {
      if (q === p || q.finish !== null || Math.abs(q.y - p.y) > 1.5 || this.mates(p, q)) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < bestD && (d < 0.3 || (dx * fx + dz * fz) / d > 0.35)) { best = q; bestD = d; }
    }
    const v = 9 * (this.map.push || 1);
    this.out.room('fx', { k: 'push', id, to: best ? best.id : 0 });
    if (best && this.state === RACING && p.finish === null) p.pushes++;
    if (best && this.teams) this.teams.spill(best);
    if (best?.bot?.dummy) hitDummy(best, fx * v, fz * v, now);
    else if (best) this.out.player(best.id, 'hit', { x: r2(fx * v), z: r2(fz * v), y: this.map.push ? 5.5 : 4, s: 0.45 });
  }

  bump(id, targetId) {
    const p = this.players.get(id), q = this.players.get(targetId), now = this.now();
    if (this.game?.quiet || !p || !q || p === q || !p.racer || !q.racer || q.finish !== null) return;
    if (now - p.bumpAt < this.S.BUMP_COOLDOWN_MS) return;
    if (this.mates(p, q)) return;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (d > 2.2 || Math.abs(q.y - p.y) > 1.5) return;
    p.bumpAt = now;
    this.out.player(q.id, 'hit', { x: r2((dx / d) * 4.5), z: r2((dz / d) * 4.5), y: 2, s: 0.2 });
  }

  door(id, row, idx) {
    const p = this.players.get(id), d = this.map.doors[row], now = this.now();
    if (!p || !p.racer || this.state !== RACING || !d || !Number.isInteger(idx) || !(idx in d.xs)) return;
    if (now - p.doorAt < 100) return;
    p.doorAt = now;
    if (Math.abs(p.z - d.z) > 4 || Math.abs(p.x - d.xs[idx]) > 4) return;
    const key = row + ':' + idx;
    if (this.openDoors.has(key)) return;
    if (this.realDoors[row].has(idx)) {
      this.openDoors.add(key);
      p.doors++;
      this.out.room('door', { row, idx });
    } else {
      this.out.player(id, 'fake', { row, idx });
    }
  }

  // ---- Durum yayını ----
  /** Açık odalar listesindeki satır. */
  brief() {
    const pick = this.opts.picks[this.firstSlot];
    return {
      code: this.code, host: this.players.get(this.hostId)?.name || '', n: this.humans.length, max: this.opts.max,
      mode: this.opts.mode, squad: this.squadSize, rule: this.rule, running: this.running, map: this.running ? this.map.name : pick === 'vote' ? null : this.map.name,
    };
  }
  view() {
    return {
      comp: this.comp && { kind: this.comp.kind, name: this.comp.name || '', endsAt: this.comp.endsAt || 0, need: this.S.COMP_MIN, late: this.late },
      code: this.code, quick: this.quick, open: this.open, lesson: this.lesson, trial: !!this.trial, host: this.hostId, single: this.single,
      max: this.opts.max, squad: this.opts.squad, mode: this.opts.mode, extra: !!this.extra, hiding: this.hiding, hide: this.hide?.view() ?? null, game: this.hiding ? null : this.game?.view() ?? null, bossPick: this.opts.boss, bossTop: this.opts.mode === 'boss' ? this.bossTop : 0, night: this.opts.night, rule: this.rule, weekly: this.weekly, squads: this.squads && this.squads.pts, grab: this.opts.grab, bots: this.opts.bots, auto: this.auto, need: this.need, canBots: !!this.crew, botsOnly: this.botsOnly, tails: [...this.contact.tails], keep: this.map.keep ? this.contact.times() : null, picks: this.opts.picks, cands: this.candidates, off: this.off, state: this.state, map: this.mapIndex, twist: this.map.twist || null, twists: this.comp || this.S.cfg?.twists.on === false ? null : this.opts.twist, round: this.round,
      ground: this.ground === this.map ? null : this.ground.index, seed: this.seed, stage: this.stage + 1, stages: this.practice ? 1 : this.plan.length, quota: this.quota, final: this.final,
      practice: this.practice, winner: this.state === FINISHED ? this.winner : 0, broken: [...this.broken],
      epoch: this.epoch, startAt: this.startAt, endsAt: this.endsAt, results: this.results,
      doors: [...this.openDoors], teams: this.teams ? this.teams.view() : null,
      players: [...this.players.values()].map((p) => ({
        id: p.id, slot: p.spot ?? p.slot, team: p.team ?? null, squad: p.squad, want: p.want ?? null, name: p.name, color: p.color,
        vote: this.votes.get(p.id) || null, ready: p.ready, side: this.hide ? p.role : undefined, racer: p.racer, alive: p.alive, out: p.out ? p.out.why : null, wins: p.wins, finish: p.finish,
        level: p.member ? p.member.level : null, league: p.member?.league ?? null, club: p.member?.club || null, role: p.member?.role || null, look: p.member ? p.member.look : p.bot ? p.bot.look : null, bot: !!p.bot,
      })),
    };
  }
  sync() { this.out.room('room', this.view()); }
}

module.exports = { Room, LOBBY, COUNTDOWN, RACING, ROUND_END, FINISHED };
