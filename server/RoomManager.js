'use strict';
const { Room, LOBBY } = require('./Room');
const { checkName } = require('./names');

/** Karakterleri ayıklar, boyunu kısaltır. */
function tidyName(raw, max) {
  const s = String(raw ?? '')
    .normalize('NFC')
    .replace(/[\p{C}<>&"'`]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...s].slice(0, max).join('').trim() || 'Oyuncu';
}
/** Misafir adı: küfürlü ya da yetkiliyi andıran ad 'Oyuncu' olur. */
function cleanName(raw, max) { const n = tidyName(raw, max); return checkName(n) ? 'Oyuncu' : n; }

class RoomManager {
  /** makeOut(code) odaya ait yayın kanalını döndürür. */
  constructor({ S, makeOut, now = Date.now, random = Math.random, onRace = null, onQuit = null, onShow = null, onDuo = null, crew = null, partyOf = null }) {
    Object.assign(this, { S, makeOut, now, random, onRace, onQuit, onShow, onDuo, crew, partyOf });
    this.rooms = new Map();
    this.entries = new Map();      // yetkili kimliği -> son gösterişli giriş anı
  }

  newCode() {
    const { CODE_ALPHABET: A, CODE_LEN } = this.S;
    let code;
    do {
      code = Array.from({ length: CODE_LEN }, () => A[Math.floor(this.random() * A.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  /** quick: sahipsiz, süreyle başlayan sistem odası. open: oyuncunun kurduğu, herkesin girebildiği oda. */
  create({ quick = false, open = false, lesson = false, trial = null, comp = null, squad = 1, weekly = false, extra = null, bots = quick, auto = quick } = {}) {
    const code = this.newCode();
    const room = new Room({ code, quick, open, lesson, trial, comp, weekly, bots, auto, extra: extra && this.S.extraOn(extra, this.S.cfg) ? extra : null, squad: this.S.squadOn(squad, this.S.cfg) ? squad : 1, S: this.S, onShow: this.onShow, onDuo: this.onDuo || undefined, out: this.crew && !comp ? this.crew.wrap(code, this.makeOut(code)) : this.makeOut(code), crew: this.crew, now: this.now, random: this.random, onRace: this.onRace, onQuit: this.onQuit, partyOf: this.partyOf, entries: this.entries });
    this.rooms.set(code, room);
    return room;
  }

  find(code) {
    return this.rooms.get(String(code ?? '').trim().toUpperCase()) || null;
  }

  /**
   * Hızlı oyna: yer olan en uygun oda, yoksa yeni sistem odası.
   * key: oyuncunun kimliği (atıldığı oda atlanır), not: şu an bulunduğu oda.
   * squad: takım boyu (1, 2, 4); yalnızca aynı boydaki odalar uyar.
   * extra: ayrı mod (shared/extra.js), weekly: haftalık özel mod; yalnızca kendi odalarıyla eşleşir.
   * bots, auto: oyuncunun bot ve başlatma seçimi. Kendisi başlatmak isteyen hep yeni oda açar, o odaya yalnızca çağırdıkları girer.
   * need: grupça girilecekse gereken yer, keys: gruptakilerin kimlikleri.
   */
  findQuick({ key = null, not = null, need = 1, keys = [key], squad = 1, weekly = false, extra = null, bots = true, auto = true } = {}) {
    if (weekly || extra) squad = 1;
    if (!this.S.SQUAD_SIZES.includes(squad) || !this.S.squadOn(squad, this.S.cfg)) squad = 1;
    const rank = (r) => {
      if (r.comp || !(r.quick || r.open) || r === not || r.full || r.humans.length + r.held().length + need > r.opts.max || keys.some((k) => r.banned.has(k))) return -1;
      if ((r.running && !r.practice) || r.squadSize !== squad || !!r.weekly !== weekly || (r.extra ? r.opts.mode : null) !== extra || (!weekly && r.rule)) return -1;
      if (r.quick ? r.opts.bots !== bots || !r.auto : r.opts.bots && !bots) return -1;
      if (r.single) return 4;
      if (r.state === LOBBY) return r.open ? 0 : 1;
      return r.running ? 3 : 2;
    };
    if (!auto) return this.create({ quick: true, squad, weekly, extra, bots, auto });
    const best = [...this.rooms.values()].map((r) => ({ r, k: rank(r) })).filter((x) => x.k >= 0)
      .sort((a, b) => a.k - b.k || b.r.humans.length - a.r.humans.length)[0];
    return best ? best.r : this.create({ quick: true, squad, weekly, extra, bots, auto });
  }

  /** Yarışmalı oda: aynı sıradaki en kalabalık bekleyen oda, yoksa yenisi. comp: { key, kind, id, name, endsAt } */
  findComp(comp, key) {
    const best = [...this.rooms.values()].filter((r) => r.comp?.key === comp.key && r.state === LOBBY && !r.full && !r.banned.has(key)).sort((a, b) => b.humans.length - a.humans.length)[0];
    return best || this.create({ quick: true, comp });
  }
  /** Bekleyenler ayrı odalara dağıldıysa küçük oda büyüğüne taşınır. */
  mergeComp() {
    const now = this.now(), wait = [...this.rooms.values()].filter((r) => r.comp && r.state === LOBBY && r.humans.length).sort((a, b) => b.humans.length - a.humans.length);
    for (const small of wait.reverse()) {
      if (small.humans.length >= this.S.COMP_MIN || now < (small.movedAt || 0)) continue;
      const big = wait.find((r) => r !== small && r.comp.key === small.comp.key && !(now < (r.movedAt || 0)) && (r.humans.length > small.humans.length || (r.humans.length === small.humans.length && r.code < small.code))
        && r.humans.length + r.held().length + small.humans.length <= r.opts.max && !small.humans.some((p) => r.banned.has(p.key)));
      if (!big) continue;
      small.movedAt = now + 10000;
      big.hold(small.humans.map((p) => p.key), 8000);
      for (const p of small.humans) small.out.player(p.id, 'go', { code: big.code });
      return;
    }
  }

  /** Ana ekrandaki açık odalar listesi: bekleyenler ve kalabalıklar önde. */
  listOpen() {
    return [...this.rooms.values()].filter((r) => r.open && r.players.size)
      .sort((a, b) => a.running - b.running || b.players.size - a.players.size).slice(0, 50).map((r) => r.brief());
  }

  /** Misafirde istemcinin yazdığı ad, üyede veritabanındaki takma ad geçerlidir. */
  profile(d, member = null) {
    const n = this.S.COLORS.length, c = Number(d && d.color);
    return {
      name: member ? member.nick : cleanName(d && d.name, this.S.NAME_MAX),
      member: member ? { id: member.id, tag: member.tag, level: member.level, boss: member.boss || 0, league: member.league ?? null, club: member.club || null, role: member.role || null, look: member.look, emotes: member.emotes || [] } : null,
      color: Number.isInteger(c) && c >= 0 && c < n ? c : 0,
    };
  }

  leave(room, id) {
    room.remove(id);
    if (!room.humans.length) this.close(room.code);
  }
  close(code) { this.rooms.delete(code); this.crew?.close(code); }

  tick() {
    if (this.now() - (this.mergedAt || 0) > 2000) { this.mergedAt = this.now(); this.mergeComp(); }
    for (const room of this.rooms.values()) {
      try { room.tick(); } catch (e) { console.error(`[oda ${room.code}]`, e); }
    }
  }
}

module.exports = { RoomManager, cleanName, tidyName, LOBBY };
