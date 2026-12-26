'use strict';
// Yönetim işlemleri. Her değişiklik, işlem kaydıyla aynı veritabanı işleminde yazılır.
const { UserError } = require('./db');
const { SLOT_KEYS, pickLook } = require('./members');
const { standing } = require('./ranked');
const { checkName } = require('./names');

const RANK = { mod: 1, admin: 2, owner: 3 };
const FOREVER = new Date('9999-12-31T00:00:00Z');
const MAX_COINS = 10_000_000, MAX_CROWNS = 100_000;
const RESULTS = { right: 'haklı', wrong: 'haksız', weak: 'yetersiz' };
/** users.perms sütunu: rolün üstüne eklenen ve çıkarılan izinler. */
function readPerms(raw) { try { return raw ? JSON.parse(raw) : null; } catch { return null; } }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const ROOM_CODE = /^[A-Z0-9]{5}$/;

// perm: gereken izin (shared/staff.js); null ise yalnızca kurucu. target: üye ister; reason: sebep zorunlu; notSelf: kendine yapılamaz
const ACTIONS = {
  coins: { perm: 'eco', target: true, reason: true },
  level: { perm: 'eco', target: true, reason: true },
  item: { perm: 'item', target: true, reason: true },
  quests: { perm: 'reset', target: true },
  best: { perm: 'reset', target: true, reason: true },
  rename: { perm: 'rename', target: true },
  nick: { perm: 'nick', target: true },
  ban: { perm: 'ban', target: true, reason: true, notSelf: true },
  unban: { perm: 'ban', target: true, notSelf: true },
  warn: { perm: 'warn', target: true, reason: true, notSelf: true },
  voice: { perm: 'warn', target: true, notSelf: true },
  note: { perm: 'warn', target: true },
  noteDelete: { perm: 'warn', target: true },
  kick: { perm: 'room', target: true },
  delete: { perm: null, target: true, reason: true, notSelf: true },
  role: { perm: null, target: true, notSelf: true },
  perms: { perm: null, target: true, notSelf: true },
  setting: { perm: (p, S) => (typeof p.name === 'string' && Object.hasOwn(S.SETTING_PERM, p.name) ? S.SETTING_PERM[p.name] : '') },
  cupCreate: { perm: 'comp' },
  cupCancel: { perm: 'comp' },
  clubRename: { perm: 'nick' },
  clubClose: { perm: 'clubs', reason: true },
  announce: { perm: 'say' },
  mail: { perm: (p) => (p.to === 'all' ? 'gift' : 'mail') },
  mailRevoke: { perm: 'mail' },
  codeCreate: { perm: 'gift' },
  codeClose: { perm: 'gift' },
  closeRoom: { perm: 'room' },
  report: { perm: 'report' },
  feedbackDone: { perm: 'report' },
  kickPlayer: { perm: 'room' },
  room: { perm: 'room' },
  planSave: { perm: 'plan' },
  planCancel: { perm: 'plan' },
  errorDone: { perm: 'system' },
};
const text = (v, max) => String(v ?? '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const nameOf = (u) => (u.nick ? `${u.nick}#${u.tag}` : null);
const whole = (v, max, what) => {
  if (!Number.isInteger(v) || v < 0 || v > max) throw new UserError(`${what} 0 ile ${max.toLocaleString('tr')} arasında tam sayı olmalı.`);
  return v;
};

class Admin {
  /** live: { changed(id,msg), drop(id,msg), announce(text), room(code), closeRoom(code), kickPlayer(code,pid), configChanged(), stats(), rooms() } */
  constructor({ db, S, members, settings, cups = null, clubs = null, mail = null, plan = null, live, now = Date.now }) {
    Object.assign(this, { db, S, members, settings, cups, clubs, mail, plan, live, now });
    if (plan) plan.admin = this;
  }

  async act(actorId, { action, target, params, reason, key } = {}) {
    const A = typeof action === 'string' && Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
    if (!A) throw new UserError('Bilinmeyen işlem.');
    if (typeof key !== 'string' || !UUID.test(key)) throw new UserError('Geçersiz istek.');
    const p = params && typeof params === 'object' ? params : {};
    const why = text(reason, 200) || null;
    if (A.reason && (!why || why.length < 3)) throw new UserError('Kısa bir sebep yaz.');

    // Odadaki oyuncu üyeyse rütbe denetimi ona göre yapılır
    let tid = A.target ? target : null;
    if (action === 'kickPlayer' || action === 'closeRoom' || action === 'room') {
      const room = typeof p.code === 'string' && ROOM_CODE.test(p.code) ? this.live.room(p.code) : null;
      if (!room) throw new UserError('Bu oda artık açık değil.', 404);
      if (action === 'kickPlayer') {
        const pl = room.players.get(p.pid);
        if (!pl) throw new UserError('Oyuncu odadan çıkmış.', 404);
        tid = pl.member ? pl.member.id : null;
        p.name = pl.name;
      }
    }
    if (A.target && (!Number.isInteger(tid) || tid <= 0)) throw new UserError('Geçersiz oyuncu.');

    const out = await this.db.tx(async (q) => {
      const rows = await q('SELECT * FROM users WHERE id IN (?) ORDER BY id FOR UPDATE', [tid ? [actorId, tid] : [actorId]]);
      const me = rows.find((r) => r.id === actorId), u = tid ? rows.find((r) => r.id === tid) : null;
      const rank = me && !isBanned(me, this.now()) ? RANK[me.role] || 0 : 0;
      const perms = this.S.permsOf(rank ? me.role : null, readPerms(me?.perms)), need = typeof A.perm === 'function' ? A.perm(p, this.S) : A.perm;
      if (!rank || (need === null ? rank < 3 : need && !perms.includes(need))) throw new UserError('Bu işlem için yetkin yok.', 403);
      const [seen] = await q('SELECT 1 FROM admin_log WHERE actor_id = ? AND req_key = ?', [actorId, key]);
      if (seen) return { repeat: true };
      if (tid) {
        if (!u) throw new UserError('Üye bulunamadı.', 404);
        const self = tid === actorId;
        if (self && (A.notSelf || rank < 3)) throw new UserError('Bu işlemi kendine yapamazsın.', 403);
        if (!self && (RANK[u.role] || 0) >= rank) throw new UserError('Bu kişi seninle aynı ya da daha yüksek yetkide.', 403);
      }
      const ctx = { q, me, u, rank, can: (x) => perms.includes(x), p, why, key, at: new Date(this.now()) };
      const r = await this['do_' + action](ctx);
      if (r.coins > 0 && rank < 3) {
        const [{ given }] = await q('SELECT COALESCE(SUM(coins), 0) AS given FROM admin_log WHERE actor_id = ? AND coins > 0 AND created_at >= ?', [actorId, new Date(this.S.dayStart(this.now()))]);
        const max = me.coin_limit ?? this.S.DAILY_GRANT;
        if (given + r.coins > max) throw new UserError(`Günlük coin verme sınırın ${max.toLocaleString('tr')}. Bugün ${Math.max(0, max - given).toLocaleString('tr')} coin daha verebilirsin.`);
      }
      const str = (v) => (v === undefined || v === null ? null : (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 4000));
      await q('INSERT INTO admin_log (actor_id, actor_name, target_id, target_name, action, old_value, new_value, reason, coins, req_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [actorId, nameOf(me), tid, u && action !== 'delete' ? nameOf(u) : null, action, str(r.before), str(r.after), why, r.coins || 0, key, ctx.at]);
      return r;
    });
    if (!out.repeat) {
      this.members.cache.clear();
      if (out.live) await out.live();
    }
    return { ok: true, repeat: !!out.repeat, ...out.out };
  }

  // ---- Üye işlemleri ----
  async do_coins({ q, u, p, key, at }) {
    const n = whole(p.amount, MAX_COINS, 'Miktar');
    const next = p.mode === 'add' ? u.coins + n : p.mode === 'sub' ? u.coins - n : p.mode === 'set' ? n : NaN;
    if (Number.isNaN(next)) throw new UserError('Geçersiz işlem.');
    if (next < 0) throw new UserError(`Oyuncunun yalnızca ${u.coins.toLocaleString('tr')} coini var.`);
    if (next > MAX_COINS) throw new UserError('Bakiye üst sınırı aşıyor.');
    const delta = next - u.coins;
    if (!delta) throw new UserError('Bakiye zaten bu değerde.');
    await q("INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, 'admin', ?, ?)", [u.id, delta, key, at]);
    await q('UPDATE users SET coins = ? WHERE id = ?', [next, u.id]);
    return { before: u.coins, after: next, coins: delta, live: () => this.live.changed(u.id, delta > 0 ? `Hesabına ${delta.toLocaleString('tr')} coin eklendi` : 'Coin bakiyen güncellendi') };
  }

  async do_level({ q, u, p, key, at }) {
    const { S } = this;
    const crowns = p.crowns !== undefined ? whole(p.crowns, MAX_CROWNS, 'Taç') : null;
    const level = crowns === null ? whole(p.level, S.MAX_LEVEL, 'Seviye') : S.levelOf(crowns);
    const next = crowns === null ? (level ? S.crownsFor(level) : 0) : crowns;
    if (next === u.crowns) throw new UserError('Oyuncu zaten bu değerde.');
    const from = S.levelOf(u.crowns);
    let coins = 0;
    if (p.rewards !== false) {
      for (let n = from + 1; n <= level; n++) {
        const r = S.levelReward(n);
        if (r.item) { await q("INSERT IGNORE INTO inventory VALUES (?, ?, 'level', ?)", [u.id, r.item, at]); continue; }
        const ins = await q("INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, 'level', ?, ?)", [u.id, r.coins, String(n), at]);
        if (ins.affectedRows) coins += r.coins;
      }
    }
    // Seviye düşünce o seviyelere özel parçalar geri alınır (elle verilenler kalır)
    const lost = S.ITEMS.filter((i) => i.level > level).map((i) => i.id);
    if (level < from && lost.length) {
      await q("DELETE FROM inventory WHERE user_id = ? AND source = 'level' AND item_id IN (?)", [u.id, lost]);
      await this.undress(q, u);
    }
    if (u.coins + coins > MAX_COINS) throw new UserError('Bakiye üst sınırı aşıyor.');
    await q('UPDATE users SET crowns = ?, coins = coins + ? WHERE id = ?', [next, coins, u.id]);
    return {
      before: `Seviye ${from}, ${u.crowns} taç`, after: `Seviye ${level}, ${next} taç${coins ? `, +${coins} coin` : ''}`, coins,
      live: () => this.live.changed(u.id, `Yeni seviyen: ${level}`),
    };
  }

  /** Artık sahip olunmayan ya da yetkisi yetmeyen parçaları üstünden çıkarır. */
  async undress(q, u) {
    const own = new Set((await q('SELECT item_id FROM inventory WHERE user_id = ?', [u.id])).map((r) => r.item_id));
    const keep = (it) => it && (it.rank ? this.S.canWear(it, u.role) : own.has(it.id));
    for (const s of SLOT_KEYS) if (u[s] && !keep(this.S.ITEM[u[s]])) await q(`UPDATE users SET ${s} = NULL WHERE id = ?`, [u.id]);
  }

  async do_item({ q, u, p, at }) {
    const it = typeof p.item === 'string' && Object.hasOwn(this.S.ITEM, p.item) ? this.S.ITEM[p.item] : null;
    if (!it) throw new UserError('Bilinmeyen parça.');
    if (it.rank) throw new UserError('Bu parça yetkiye bağlı, elle verilemez.');
    if (p.give) {
      const r = await q("INSERT IGNORE INTO inventory VALUES (?, ?, 'admin', ?)", [u.id, it.id, at]);
      if (!r.affectedRows) throw new UserError('Bu parça zaten oyuncuda var.');
    } else {
      const r = await q('DELETE FROM inventory WHERE user_id = ? AND item_id = ?', [u.id, it.id]);
      if (!r.affectedRows) throw new UserError('Bu parça oyuncuda yok.');
      await this.undress(q, u);
    }
    return { before: p.give ? null : it.name, after: p.give ? it.name : null, live: () => this.live.changed(u.id, p.give ? `Yeni parçan var: ${it.name}` : 'Parçaların güncellendi') };
  }

  async do_quests({ q, u, key }) {
    const day = this.S.dayKey(this.now());
    await q('DELETE FROM quest_progress WHERE user_id = ? AND day = ?', [u.id, day]);
    // Görevler yeniden ödenebilsin diye eski ödeme kayıtlarının anahtarı serbest bırakılır
    await q("UPDATE wallet_tx SET ref = CONCAT(ref, ':', ?) WHERE user_id = ? AND source = 'quest' AND ref LIKE ? AND ref NOT LIKE '%:%:%'", [key.slice(0, 8), u.id, day + ':%']);
    return { after: day, live: () => this.live.changed(u.id, 'Günlük görevlerin sıfırlandı') };
  }

  async do_best({ q, u, p }) {
    const map = this.S.MAPS.find((m) => m.id === p.map), table = p.trial === true ? 'trial_bests' : 'map_bests';
    if (!map) throw new UserError('Bilinmeyen harita.');
    const [b] = await q('SELECT time_ms FROM ' + table + ' WHERE map_id = ? AND user_id = ?', [map.id, u.id]);
    if (!b) throw new UserError('Bu haritada süresi yok.');
    await q('DELETE FROM ' + table + ' WHERE map_id = ? AND user_id = ?', [map.id, u.id]);
    return { before: `${map.name}${p.trial === true ? ' (süre yarışı)' : ''}: ${(b.time_ms / 1000).toFixed(2)} sn`, live: () => this.live.changed(u.id) };
  }

  async do_nick({ q, u }) {
    if (!u.nick) throw new UserError('Oyuncu henüz takma ad seçmemiş.');
    await this.members.assignNick(q, u.id, 'Oyuncu', null);
    return { before: nameOf(u), after: 'Oyuncu', live: () => this.live.changed(u.id, "Takma adın sıfırlandı. Profil'den yenisini seç.") };
  }

  async do_rename({ q, u, p, at }) {
    if (!u.nick) throw new UserError('Oyuncu henüz takma ad seçmemiş.');
    const nick = p.nick === u.nick ? u.nick : this.members.validNick(p.nick, true), tag = p.tag;
    if (typeof tag !== 'string' || !/^\d{4}$/.test(tag)) throw new UserError('Etiket 4 rakam olmalı.');
    if (tag === '0000' && u.role !== 'owner') throw new UserError('0000 etiketi ana yöneticiye özel.');
    if (nick === u.nick && tag === u.tag) throw new UserError('Ad ve etiket zaten böyle.');
    // Ad değiştiyse oyuncunun 7 günlük bekleme süresi yeniden başlar
    try {
      await q('UPDATE users SET nick = ?, tag = ?, nick_changed_at = ? WHERE id = ?', [nick, tag, nick === u.nick ? u.nick_changed_at : at, u.id]);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw new UserError(`${nick}#${tag} başka bir oyuncuda. Farklı bir etiket dene.`);
      throw e;
    }
    return { before: nameOf(u), after: `${nick}#${tag}`, live: () => this.live.changed(u.id, `Yeni adın: ${nick}#${tag}`) };
  }

  async do_ban({ q, me, u, can, p, why }) {
    if (![0, 1, 24, 168, 720].includes(p.hours)) throw new UserError('Geçersiz süre.');
    if (!can('banLong') && (p.hours === 0 || p.hours > 168)) throw new UserError('En fazla 7 gün yasaklayabilirsin.', 403);
    if (!can('banLong') && isBanned(u, this.now()) && u.banned_by !== me.id) throw new UserError('Bu yasağı başka bir yetkili koymuş.', 403);
    const until = p.hours ? new Date(this.now() + p.hours * 3600e3) : FOREVER;
    await q('UPDATE users SET banned_until = ?, ban_reason = ?, banned_by = ? WHERE id = ?', [until, why, me.id, u.id]);
    return { after: p.hours ? until.toISOString() : 'kalıcı', live: () => this.live.drop(u.id, 'Hesabın yasaklandı.') };
  }

  async do_unban({ q, me, u, can }) {
    if (!isBanned(u, this.now())) throw new UserError('Oyuncu yasaklı değil.');
    if (!can('banLong') && u.banned_by !== me.id) throw new UserError('Yalnızca kendi verdiğin yasağı kaldırabilirsin.', 403);
    await q('UPDATE users SET banned_until = NULL, ban_reason = NULL, banned_by = NULL WHERE id = ?', [u.id]);
    return { before: u.banned_until >= FOREVER ? 'kalıcı' : u.banned_until.toISOString() };
  }

  // ---- Uyarı ve yetkili notu ----
  /** Uyarı metni sebeptir; oyuncu "Okudum" diyene kadar ekranında kalır. */
  async do_warn({ q, u, why, at }) {
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM warnings WHERE user_id = ? AND read_at IS NULL', [u.id]);
    if (n >= 5) throw new UserError('Oyuncunun okumadığı 5 uyarısı var. Önce onları okuması gerek.');
    await q('INSERT INTO warnings (user_id, text, created_at) VALUES (?, ?, ?)', [u.id, why, at]);
    return { live: () => this.live.changed(u.id) };
  }
  /** Sesli sohbeti süreyle durdurur; hours 0 ise yeniden açar. */
  async do_voice({ q, u, p, why, at }) {
    if (![0, 1, 24, 168, 720].includes(p.hours)) throw new UserError('Geçersiz süre.');
    const was = u.voice_until && u.voice_until > at ? u.voice_until : null;
    if (!p.hours && !was) throw new UserError('Oyuncunun sesi zaten açık.');
    if (p.hours && (!why || why.length < 3)) throw new UserError('Kısa bir sebep yaz.');
    const until = p.hours ? new Date(this.now() + p.hours * 3600e3) : null;
    await q('UPDATE users SET voice_until = ? WHERE id = ?', [until, u.id]);
    return { before: was?.toISOString() || null, after: until?.toISOString() || 'açıldı', live: () => this.live.changed(u.id, until ? `Sesli sohbetin durduruldu: ${why}` : 'Sesli sohbetin yeniden açıldı') };
  }
  async do_note({ q, me, u, p, at }) {
    const t = text(p.text, 400);
    if (t.length < 3) throw new UserError('Notu yaz.');
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM staff_notes WHERE user_id = ?', [u.id]);
    if (n >= 50) throw new UserError('Bir oyuncuda en çok 50 not olabilir.');
    await q('INSERT INTO staff_notes (user_id, by_id, text, created_at) VALUES (?, ?, ?, ?)', [u.id, me.id, t, at]);
    return {};
  }
  async do_noteDelete({ q, me, u, rank, p }) {
    const r = await q(`DELETE FROM staff_notes WHERE id = ? AND user_id = ?${rank < 3 ? ' AND by_id = ?' : ''}`, [Number.isInteger(p.id) ? p.id : 0, u.id, me.id]);
    if (!r.affectedRows) throw new UserError('Yalnızca kendi notunu silebilirsin.', 404);
    return {};
  }

  async do_kick({ u }) { return { live: () => this.live.kick(u.id) }; }

  async do_delete({ q, u }) {
    await this.members.erase(q, u.id);
    return { live: () => this.live.drop(u.id, 'Hesabın silindi.') };
  }

  async do_role({ q, u, p }) {
    const role = p.role || null;
    if (role !== null && role !== 'mod' && role !== 'admin') throw new UserError('Geçersiz rol.');
    if (!u.nick) throw new UserError('Bu kişi önce oyuna girip takma ad seçmeli.');
    if (role === u.role) throw new UserError('Kişi zaten bu rolde.');
    // Yeni rol hazır izinleriyle başlar
    await q(`UPDATE users SET role = ?, perms = NULL, coin_limit = NULL${role ? '' : ', incognito = 0'} WHERE id = ?`, [role, u.id]);
    await this.undress(q, { ...u, role });
    return { before: u.role, after: role, live: () => this.live.changed(u.id, role ? 'Yönetim yetkisi aldın' : 'Yönetim yetkin kaldırıldı') };
  }

  /** Kişiye özel izinler. list: kişide açık olması istenen izinlerin tamamı; limit: günlük coin sınırı. */
  async do_perms({ q, u, p }) {
    const { S } = this;
    if (!RANK[u.role]) throw new UserError('Bu kişi yetkili değil.');
    if (!Array.isArray(p.list) || p.list.some((x) => typeof x !== 'string' || !Object.hasOwn(S.PERM, x))) throw new UserError('Geçersiz izin.');
    const base = S.permsOf(u.role), had = S.permsOf(u.role, readPerms(u.perms)), limit = whole(p.limit, MAX_COINS, 'Günlük sınır');
    const extra = { on: S.PERMS.map((x) => x.id).filter((x) => p.list.includes(x) && !base.includes(x)), off: base.filter((x) => !p.list.includes(x)) };
    const own = limit === S.DAILY_GRANT ? null : limit, now = S.permsOf(u.role, extra), was = u.coin_limit ?? S.DAILY_GRANT;
    await q('UPDATE users SET perms = ?, coin_limit = ? WHERE id = ?', [extra.on.length || extra.off.length ? JSON.stringify(extra) : null, own, u.id]);
    const names = (a) => a.map((x) => S.PERM[x].name).join(', '), more = now.filter((x) => !had.includes(x)), less = had.filter((x) => !now.includes(x));
    if (!more.length && !less.length && was === limit) throw new UserError('Bir şey değiştirmedin.');
    return { after: [more.length && `açıldı: ${names(more)}`, less.length && `kapandı: ${names(less)}`, was !== limit && `günlük coin ${was} → ${limit}`].filter(Boolean).join('; '), live: () => this.live.permsChanged(u.id) };
  }

  // ---- Oyun işlemleri ----
  async do_setting({ q, me, p }) {
    // Aynı anda iki ayar yazımı sıraya girsin
    await q('SELECT name FROM settings WHERE name = ? FOR UPDATE', [String(p.name)]);
    const r = await this.settings.write(q, p.name, p.value, me.id);
    return { before: { [p.name]: r.before }, after: { [p.name]: r.after }, live: () => { this.settings.apply(p.name, r.after); this.live.configChanged(); } };
  }
  async do_cupCreate({ q, p }) {
    const c = await this.cups.create(q, p);
    return { after: `${c.name}, ${Math.round((c.endsAt - c.startsAt) / 60000)} dk`, live: () => this.live.cupsChanged() };
  }
  async do_cupCancel({ q, p }) {
    if (!Number.isInteger(p.id)) throw new UserError('Geçersiz turnuva.');
    return { before: await this.cups.cancel(q, p.id), live: () => this.live.cupsChanged(p.id) };
  }
  async do_clubRename({ q, p }) {
    const { users, ...r } = await this.clubs.rename(q, p);
    return { ...r, live: async () => { for (const id of users) await this.live.changed(id, 'Kulübünün adı bir yetkili tarafından değiştirildi'); } };
  }
  async do_clubClose({ q, p }) {
    const { users, ...r } = await this.clubs.close(q, p.id);
    return { ...r, live: async () => { for (const id of users) await this.live.changed(id, 'Kulübün bir yetkili tarafından kapatıldı'); } };
  }
  async do_announce({ p }) {
    const t = text(p.text, 160);
    if (t.length < 3) throw new UserError('Duyuru metnini yaz.');
    return { after: t, live: () => this.live.announce(t) };
  }
  // ---- Posta ve kodlar ----
  /** Hediyenin coini günlük verme sınırına sayılır (kişi sayısıyla çarpılır). */
  async do_mail({ q, me, rank, can, p }) {
    if (p.coins > 0 && !can('eco') && !can('gift')) throw new UserError('Coin hediye etme iznin yok.', 403);
    if (p.item && !can('item') && !can('gift')) throw new UserError('Parça hediye etme iznin yok.', 403);
    const r = await this.mail.send(q, me.id, p), gift = r.coins > 0 || r.item;
    if (gift && rank < 3 && r.users) {
      const [high] = await q('SELECT nick FROM users WHERE id IN (?) AND (id = ? OR role IN (?)) LIMIT 1', [r.users, me.id, rank === 2 ? ['admin', 'owner'] : ['mod', 'admin', 'owner']]);
      if (high) throw new UserError(`${high.nick} seninle aynı ya da daha yüksek yetkide, ona hediye gönderemezsin.`, 403);
    }
    return {
      after: `"${r.title}", ${r.users ? `${r.people} kişi` : `bütün üyeler (${r.people})`}${r.coins ? `, kişi başı ${r.coins} coin` : ''}${r.item ? `, ${this.S.ITEM[r.item].name}` : ''}`,
      coins: Math.min(2e9, r.coins * r.people), live: () => this.live.mailed(r.users),
    };
  }
  async do_mailRevoke({ q, me, rank, p }) {
    const m = await this.mail.revoke(q, p.id, rank < 3 ? me.id : null);
    return { before: `"${m.title}", ${m.people} kişi`, live: () => this.live.mailed(null, true) };
  }
  async do_codeCreate({ q, me, p }) {
    const c = await this.mail.createCode(q, me.id, p);
    return { after: `${c.code}, ${c.max} kullanım${c.coins ? `, ${c.coins} coin` : ''}${c.item ? `, ${this.S.ITEM[c.item].name}` : ''}`, coins: Math.min(2e9, c.coins * c.max), out: { code: c.code } };
  }
  async do_codeClose({ q, p }) { const c = await this.mail.closeCode(q, p.id); return { before: `${c.code}, ${c.used}/${c.max_uses} kullanıldı` }; }

  // ---- Takvim ----
  async do_planSave({ q, me, can, p }) { return { ...await this.plan.save(q, me.id, can, p), live: () => { this.plan.next = 0; } }; }
  async do_planCancel({ q, can, p }) { return { before: await this.plan.cancel(q, p.id, can) }; }

  /** id yoksa bütün açık hatalar çözüldü sayılır. */
  async do_errorDone({ q, p, at }) {
    if (p.id !== undefined && !/^[0-9a-f]{40}$/.test(String(p.id))) throw new UserError('Geçersiz hata.');
    const [e] = p.id ? await q('SELECT msg FROM errors WHERE id = ?', [p.id]) : [{ msg: 'Bütün hatalar' }];
    if (!e) throw new UserError('Bu hata artık kayıtlı değil.', 404);
    await q(`UPDATE errors SET done_at = ? WHERE done_at IS NULL${p.id ? ' AND id = ?' : ''}`, p.id ? [at, p.id] : [at]);
    return { after: e.msg.slice(0, 150) };
  }

  async do_closeRoom({ p }) { return { before: p.code, live: () => this.live.closeRoom(p.code) }; }
  /** Canlı odaya müdahale; neyin ne zaman yapılabileceğini Room.staffRefuse denetler. */
  async do_room({ p }) {
    const room = this.live.room(p.code), v = p.op === 'say' ? text(p.value, 160) : p.value ?? null;
    if (!room) throw new UserError('Bu oda artık açık değil.', 404);
    const no = room.staffRefuse(p.op, v);
    if (no) throw new UserError(no);
    const who = room.players.get(v)?.name;
    const after = { say: `Mesaj: ${v}`, map: v ? `Sıradaki harita: ${this.S.MAPS.find((m) => m.id === v)?.name}` : 'Sıradaki harita: rastgele', start: 'Oyunu başlattı', end: `Turu bitirdi (${room.map.name})`, botAdd: 'Bot ekledi', botDrop: `Botu çıkardı: ${who}`, host: `Yeni sahip: ${who}` }[p.op];
    return { before: p.code, after, live: () => { const e = this.live.room(p.code) ? room.staff(p.op, v) : 'Bu oda az önce kapandı.'; if (e) throw new UserError(e); } };
  }
  async do_kickPlayer({ p }) { return { before: `${p.name} (${p.code})`, live: () => this.live.kickPlayer(p.code, p.pid) }; }

  // ---- Şikâyetler ----
  /** Bir şikâyeti ve aynı üye hakkındaki diğer açık şikâyetleri kapatır. */
  async do_report({ q, me, rank, p, at }) {
    if (!Number.isInteger(p.id)) throw new UserError('Geçersiz şikâyet.');
    if (!Object.hasOwn(RESULTS, p.result)) throw new UserError('Bir sonuç seç.');
    const [r] = await q("SELECT r.target_id, r.target_name, r.club_id, u.role FROM reports r LEFT JOIN users u ON u.id = r.target_id WHERE r.id = ? AND r.status = 'open'", [p.id]);
    if (!r) throw new UserError('Bu şikâyet zaten kapanmış.', 404);
    if (rank < 3 && (RANK[r.role] || 0) >= rank) throw new UserError('Bu şikâyeti daha yetkili biri incelemeli.', 403);
    const done = await q(`UPDATE reports SET status = 'done', result = ?, handled_by = ?, handled_at = ? WHERE status = 'open' AND ${r.target_id ? 'target_id = ?' : r.club_id ? 'club_id = ?' : 'id = ?'}`, [p.result, me.id, at, r.target_id || r.club_id || p.id]);
    return { before: r.target_name, after: `${done.affectedRows} şikâyet, sonuç: ${RESULTS[p.result]}` };
  }
  async do_feedbackDone({ q, me, p, at }) {
    const [f] = Number.isInteger(p.id) ? await q('SELECT text FROM feedback WHERE id = ? AND done_at IS NULL', [p.id]) : [];
    if (!f) throw new UserError('Bu bildirim zaten kapanmış.', 404);
    await q('UPDATE feedback SET done_at = ?, done_by = ? WHERE id = ?', [at, nameOf(me), p.id]);
    return { before: [...f.text.replace(/\n/g, ' ')].slice(0, 80).join('') };
  }
  /** Açık şikâyetler, hakkında en çok bildirim olan önde. Yetkili, kendi düzeyindekiler hakkındakini göremez. */
  async reports(actor) {
    const rank = RANK[actor.role];
    const rows = await this.db.q(`SELECT r.id, r.reporter_id, r.reporter_name, r.target_id, r.target_name, r.reason, r.club_id, r.room_code, r.map_id, r.info, r.created_at,
        u.nick, u.tag, u.role, u.banned_until, IF(r.target_id IS NULL, 1, c.n) AS total
      FROM reports r LEFT JOIN users u ON u.id = r.target_id
      LEFT JOIN (SELECT target_id, COUNT(*) AS n FROM reports WHERE status = 'open' AND target_id IS NOT NULL GROUP BY target_id) c ON c.target_id = r.target_id
      WHERE r.status = 'open' ORDER BY total DESC, r.target_id, r.id DESC LIMIT 200`);
    return rows.filter((r) => rank === 3 || (RANK[r.role] || 0) < rank).map(({ banned_until, ...r }) => ({ ...r, banned: isBanned({ banned_until }, this.now()), live: !!this.live.room(r.room_code) }));
  }

  /** Son kapanan şikâyetler. */
  async closedReports(actor) {
    const rank = RANK[actor.role];
    const rows = await this.db.q(`SELECT r.id, r.reporter_name, r.target_id, r.target_name, r.reason, r.map_id, r.result, r.handled_at, u.role, h.nick AS by_nick, h.tag AS by_tag
      FROM reports r LEFT JOIN users u ON u.id = r.target_id LEFT JOIN users h ON h.id = r.handled_by WHERE r.status = 'done' ORDER BY r.handled_at DESC, r.id DESC LIMIT 100`);
    return rows.filter((r) => rank === 3 || (RANK[r.role] || 0) < rank);
  }
  /**
   * Bakılmaya değer olanlar; ceza vermez, yalnızca işaretler.
   * Süre: haritanın ortalamasının %60'ından kısa (en az 8 kayıt). Coin: bir günde tur ve görevlerden olağanın üstü.
   * Düzeltme: son 7 günde tur başına ortalama 3 ve üstü konum düzeltmesi (en az 5 tur).
   */
  async suspects() {
    const now = this.now(), week = new Date(now - 7 * 86400e3), { race, quests } = this.S.cfg;
    const top = (o, k) => Object.values(o).sort((a, b) => b - a).slice(0, k).reduce((a, b) => a + b, 0);
    const usual = 2 * race.cap + top(quests, 5) + 500, out = new Map();
    const add = (id, kind, info) => { if (!out.has(id)) out.set(id, []); out.get(id).push({ kind, info }); };
    const quick = (table, trial) => this.db.q(`SELECT b.user_id, b.map_id, b.time_ms, a.av FROM ${table} b JOIN (SELECT map_id, AVG(time_ms) AS av, COUNT(*) AS n FROM ${table} GROUP BY map_id) a ON a.map_id = b.map_id
      WHERE a.n >= 8 AND b.time_ms < a.av * 0.6 ORDER BY b.time_ms / a.av LIMIT 60`).then((rows) => rows.forEach((r) => add(r.user_id, 'time', { map: r.map_id, time: r.time_ms, avg: Math.round(r.av), trial })));
    await Promise.all([
      quick('map_bests', false), quick('trial_bests', true),
      this.db.q(`SELECT user_id, DATE(DATE_ADD(created_at, INTERVAL 3 HOUR)) AS d, SUM(delta) AS s FROM wallet_tx WHERE delta > 0 AND source IN ('race', 'quest', 'streak') AND created_at >= ? GROUP BY user_id, d HAVING s > ? ORDER BY s DESC LIMIT 60`, [week, usual])
        .then((rows) => rows.forEach((r) => add(r.user_id, 'coins', { day: r.d, sum: Number(r.s), usual }))),
      this.db.q('SELECT user_id, COUNT(*) AS n, SUM(fixes) AS f FROM race_results WHERE created_at >= ? GROUP BY user_id HAVING COUNT(*) >= 5 AND SUM(fixes) >= COUNT(*) * 3 ORDER BY SUM(fixes) / COUNT(*) DESC LIMIT 60', [week])
        .then((rows) => rows.forEach((r) => add(r.user_id, 'fixes', { rounds: r.n, fixes: Number(r.f) }))),
    ]);
    if (!out.size) return [];
    const us = await this.db.q('SELECT id, nick, tag, color, coins, crowns, role, banned_until, seen_at, (SELECT COUNT(*) FROM staff_notes n WHERE n.user_id = users.id) AS notes FROM users WHERE id IN (?)', [[...out.keys()]]);
    return us.map((u) => ({ ...this.row(u), notes: u.notes, why: out.get(u.id) })).sort((a, b) => b.why.length - a.why.length);
  }
  word(name) { return { result: checkName(text(name, 40)) }; }

  // ---- Okuma ----
  perms(session) { return this.S.permsOf(session.role, session.extra); }
  async who(session) {
    const [u] = await this.db.q('SELECT id, nick, tag, color, role FROM users WHERE id = ?', [session.userId]);
    return { ...u, perms: this.perms(session) };
  }
  async overview() {
    const today = new Date(this.S.dayStart(this.now()));
    const [r] = await this.db.q(`SELECT
      (SELECT COUNT(*) FROM users) AS users,
      (SELECT COUNT(*) FROM users WHERE created_at >= ?) AS newUsers,
      (SELECT COUNT(DISTINCT race_id) FROM race_results WHERE created_at >= ?) AS races,
      (SELECT COALESCE(SUM(delta), 0) FROM wallet_tx WHERE delta > 0 AND created_at >= ?) AS given,
      (SELECT COALESCE(-SUM(delta), 0) FROM wallet_tx WHERE source = 'shop' AND created_at >= ?) AS spent,
      (SELECT COUNT(*) FROM reports WHERE status = 'open') AS reports,
      (SELECT COUNT(*) FROM feedback WHERE done_at IS NULL AND at >= ?) AS feedback,
      (SELECT COUNT(*) FROM users WHERE banned_until > ?) AS banned`, [today, today, today, today, new Date(this.now() - 60 * 86400e3), new Date(this.now())]);
    return { ...r, ...this.live.stats(), cup: this.cups?.view() || null, cfg: this.S.cfg };
  }

  async users({ q: term, sort, page, only }) {
    const order = { seen: 'seen_at DESC', created: 'created_at DESC', coins: 'coins DESC', crowns: 'crowns DESC' }[sort] || 'seen_at DESC';
    const off = Math.min(1000, Math.max(0, parseInt(page, 10) || 0)) * 30;
    const t = text(term, 40), m = /^(.*?)\s*#\s*(\d{4})$/.exec(t);
    let where = '1', args = [];
    if (m && m[1]) { where = 'nick = ? AND tag = ?'; args = [m[1], m[2]]; }
    else if (m) { where = 'tag = ?'; args = [m[2]]; }
    else if (t) { where = 'nick LIKE ?'; args = ['%' + t.replace(/[\\%_]/g, '\\$&') + '%']; }
    const now = this.now();
    if (only === 'online') { where += ' AND id IN (?)'; args.push([0, ...this.live.onlineIds()]); }
    else if (only === 'new') { where += ' AND created_at >= ?'; args.push(new Date(now - 7 * 86400e3)); }
    else if (only === 'banned') { where += ' AND banned_until > ?'; args.push(new Date(now)); }
    else if (only === 'staff') where += ' AND role IS NOT NULL';
    const rows = await this.db.q(`SELECT id, nick, tag, color, coins, crowns, role, banned_until, seen_at FROM users WHERE ${where} ORDER BY ${order}, id LIMIT 31 OFFSET ?`, [...args, off]);
    return { more: rows.length > 30, rows: rows.slice(0, 30).map((u) => this.row(u)) };
  }
  row(u) {
    return {
      id: u.id, nick: u.nick, tag: u.tag, color: u.color, coins: u.coins, crowns: u.crowns, level: this.S.levelOf(u.crowns), role: u.role,
      banned: isBanned(u, this.now()), seen: u.seen_at, status: this.live.status(u.id),
    };
  }

  /** actor: bakan yetkili; not, ceza ve şikâyet geçmişi iznine göre gelir. */
  async user(id, actor = null) {
    if (!Number.isInteger(id)) throw new UserError('Geçersiz oyuncu.');
    const [u] = await this.db.q('SELECT * FROM users WHERE id = ?', [id]);
    if (!u) throw new UserError('Üye bulunamadı.', 404);
    const [items, bests, trials, wallet, races, ach, seasons, clubs, league, [{ friends }]] = await Promise.all([
      this.db.q('SELECT item_id FROM inventory WHERE user_id = ?', [id]),
      this.db.q('SELECT map_id, time_ms FROM map_bests WHERE user_id = ?', [id]),
      this.db.q('SELECT map_id, time_ms FROM trial_bests WHERE user_id = ?', [id]),
      this.db.q('SELECT delta, source, ref, created_at FROM wallet_tx WHERE user_id = ? ORDER BY id DESC LIMIT 30', [id]),
      this.db.q('SELECT map_id, place, racers, time_ms, crowns, coins, qualified, created_at FROM race_results WHERE user_id = ? ORDER BY id DESC LIMIT 20', [id]),
      this.db.q('SELECT ach_id, progress FROM achievements WHERE user_id = ?', [id]),
      this.db.q('SELECT season, points FROM season_progress WHERE user_id = ? ORDER BY points DESC', [id]),
      this.db.q('SELECT c.id, c.name, c.tag, m.role FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ?', [id]),
      standing((s, p) => this.db.q(s, p), this.S, id, this.now()),
      this.db.q("SELECT COUNT(*) AS friends FROM friendships WHERE user_id = ? AND status = 'friend'", [id]),
    ]);
    const mine = actor ? this.perms(actor) : [], see = (perm, sql, args = [id]) => (mine.includes(perm) ? this.db.q(sql, args) : null);
    const [record, warnings, notes, reports] = await Promise.all([
      this.db.q("SELECT id, actor_name, action, old_value, new_value, reason, created_at FROM admin_log WHERE target_id = ? AND action IN ('ban', 'unban', 'warn', 'nick', 'voice') ORDER BY id DESC LIMIT 40", [id]),
      this.db.q('SELECT id, text, created_at, read_at FROM warnings WHERE user_id = ? ORDER BY id DESC LIMIT 20', [id]),
      see('warn', 'SELECT n.id, n.text, n.by_id, n.created_at, b.nick, b.tag FROM staff_notes n LEFT JOIN users b ON b.id = n.by_id WHERE n.user_id = ? ORDER BY n.id DESC'),
      see('report', 'SELECT id, reporter_name, reason, map_id, info, status, result, created_at FROM reports WHERE target_id = ? ORDER BY id DESC LIMIT 20'),
    ]);
    return {
      record, warnings, notes, reports,
      ...this.row(u), created: u.created_at, stats: { races: u.races, finishes: u.finishes, wins: u.wins, podiums: u.podiums },
      ban: isBanned(u, this.now()) ? banView(u) : null, voice: u.voice_until && u.voice_until.getTime() > this.now() ? u.voice_until.getTime() : 0, look: this.S.cleanLook(pickLook(u), u.role),
      items: items.map((i) => i.item_id), bests: Object.fromEntries(bests.map((b) => [b.map_id, b.time_ms])), trials: Object.fromEntries(trials.map((b) => [b.map_id, b.time_ms])),
      wallet, races, achievements: Object.fromEntries(ach.map((a) => [a.ach_id, a.progress])), seasons, club: clubs[0] || null, league, friends,
      // Bir günden uzun ara verince seri bozulmuş sayılır
      streak: u.streak_day && this.S.daysBetween(u.streak_day, this.S.dayKey(this.now())) <= 1 ? u.streak : 0,
    };
  }

  async staff() {
    const rows = await this.db.q("SELECT id, nick, tag, color, coins, crowns, role, perms, coin_limit, banned_until, seen_at FROM users WHERE role IS NOT NULL ORDER BY role DESC, nick");
    const done = await this.db.q('SELECT actor_id, COUNT(*) AS n, SUM(GREATEST(coins, 0)) AS coins, MAX(created_at) AS last FROM admin_log WHERE created_at >= ? GROUP BY actor_id', [new Date(this.now() - 30 * 86400e3)]);
    return rows.map((u) => {
      const d = done.find((x) => x.actor_id === u.id);
      return { ...this.row(u), perms: this.S.permsOf(u.role, readPerms(u.perms)), base: this.S.permsOf(u.role), limit: u.role === 'owner' ? null : u.coin_limit ?? this.S.DAILY_GRANT, acts: d?.n || 0, given: Number(d?.coins || 0), last: d?.last || null };
    });
  }

  async log(actor, { before, target, by }) {
    const where = ['1'], args = [];
    if (!this.perms(actor).includes('log')) { where.push('actor_id = ?'); args.push(actor.userId); }
    if (Number(by) > 0) { where.push('actor_id = ?'); args.push(Number(by)); }
    if (Number(before) > 0) { where.push('id < ?'); args.push(Number(before)); }
    if (Number(target) > 0) { where.push('target_id = ?'); args.push(Number(target)); }
    return this.db.q(`SELECT id, actor_name, target_id, target_name, action, old_value, new_value, reason, created_at FROM admin_log WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 40`, args);
  }
}
const isBanned = (u, now) => !!u.banned_until && u.banned_until.getTime() > now;
const banView = (u) => ({ until: u.banned_until >= FOREVER ? null : u.banned_until.getTime(), reason: u.ban_reason });

module.exports = { Admin, ACTIONS, RANK, readPerms, isBanned, banView };
