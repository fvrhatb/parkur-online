'use strict';
// Kulüpler: kurma, katılma, roller, haftalık ortak hedef ve sıralama. Sohbet yoktur.
// Kilit sırası her yerde aynıdır: önce üye satırları (küçük id önce), sonra kulüp satırı.
const { UserError } = require('./db');
const { checkName } = require('./names');

const DAY = 86400e3;
const isId = (v) => Number.isInteger(v) && v > 0;
const clean = (v) => String(v ?? '').normalize('NFC').replace(/[\p{C}<>&"'`#[\]]/gu, '').replace(/\s+/g, ' ').trim();

/** Üyeyi kulübünden çıkarır; başkansa devreder, son kişiyse kulübü siler. Kalan üyelerin yeni başkanını döndürür. */
async function leaveClub(q, userId) {
  const [m] = await q('SELECT club_id, role FROM club_members WHERE user_id = ?', [userId]);
  if (!m) return null;
  await q('SELECT id FROM clubs WHERE id = ? FOR UPDATE', [m.club_id]);
  const r = await q('DELETE FROM club_members WHERE user_id = ? AND club_id = ?', [userId, m.club_id]);
  if (!r.affectedRows) return null;
  const rest = await q('SELECT user_id, role FROM club_members WHERE club_id = ? ORDER BY role DESC, joined_at, user_id FOR UPDATE', [m.club_id]);
  if (!rest.length) { await q('DELETE FROM clubs WHERE id = ?', [m.club_id]); return { club: m.club_id, closed: true, lead: null }; }
  if (rest[0].role === 'lead') return { club: m.club_id, lead: null };
  await q("UPDATE club_members SET role = 'lead' WHERE user_id = ?", [rest[0].user_id]);
  return { club: m.club_id, lead: rest[0].user_id };
}

class Clubs {
  /** onChange(id, msg): kulübü değişen üyenin açık pencerelerini günceller. */
  constructor({ db, S, presence, now = Date.now, onChange = () => {} }) {
    Object.assign(this, { db, S, presence, now, onChange, top: null, seen: new Map() });
  }
  get on() { return (this.S.cfg || this.S.defaultConfig()).clubs.on; }
  open() { if (!this.on) throw new UserError('Kulüpler şu an kapalı.'); }

  // ---- Denetimler ----
  validName(raw) {
    const { CLUB } = this.S, name = clean(raw), n = [...name].length;
    if (n < CLUB.NAME_MIN || n > CLUB.NAME_MAX || !/\p{L}/u.test(name)) throw new UserError(`Kulüp adı ${CLUB.NAME_MIN}-${CLUB.NAME_MAX} karakter olmalı.`);
    if (checkName(name)) throw new UserError('Bu kulüp adı uygun değil, başka bir tane dene.');
    return name;
  }
  validTag(raw) {
    const { CLUB } = this.S, tag = clean(raw).toLocaleUpperCase('tr');
    if (!/^[A-ZÇĞİÖŞÜ0-9]+$/.test(tag) || [...tag].length < CLUB.TAG_MIN || [...tag].length > CLUB.TAG_MAX) throw new UserError(`Kısaltma ${CLUB.TAG_MIN}-${CLUB.TAG_MAX} harf ya da rakam olmalı.`);
    if (checkName(tag)) throw new UserError('Bu kısaltma uygun değil, başka bir tane dene.');
    return tag;
  }
  look({ icon, color, mode }) {
    const { S } = this;
    if (!S.CLUB_ICONS.includes(icon) || !Number.isInteger(color) || color < 0 || color >= S.COLORS.length || typeof mode !== 'string' || !Object.hasOwn(S.CLUB_MODES, mode)) throw new UserError('Geçersiz istek.');
    return { icon, color, mode };
  }
  static taken(e) {
    if (e.code !== 'ER_DUP_ENTRY') return e;
    return new UserError(/uq_tag/.test(e.message) ? 'Bu kısaltma başka bir kulüpte.' : 'Bu adda bir kulüp var.');
  }

  /** Üye satırlarını kilitler, çağıranın üyeliğini okur ve işi yapar. need: gereken roller. */
  act(id, others, need, fn) {
    this.open();
    if (others.some((x) => !isId(x))) throw new UserError('Geçersiz oyuncu.');
    this.top = null;
    return this.db.tx(async (q) => {
      const users = await q('SELECT id, nick, crowns, coins FROM users WHERE id IN (?) ORDER BY id FOR UPDATE', [[id, ...others]]), get = (x) => users.find((u) => u.id === x);
      if (!get(id)?.nick) throw new UserError('Önce takma ad seç.');
      if (others.some((x) => !get(x)?.nick)) throw new UserError('Böyle bir oyuncu bulunamadı.', 404);
      let me = null;
      if (need) {
        [me] = await q('SELECT m.role, c.* FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ? FOR UPDATE', [id]);
        if (!me) throw new UserError('Bir kulüpte değilsin.');
        if (!need.includes(me.role)) throw new UserError('Bunu yapmaya yetkin yok.', 403);
      }
      return fn(q, { me, get });
    });
  }
  /** Kilitli kulübe üye ekler. */
  async enter(q, club, userId, role = 'member') {
    const { S } = this, at = new Date(this.now()), week = S.weekKey(this.now());
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM club_members WHERE club_id = ?', [club]);
    if (n >= S.CLUB.MAX) throw new UserError('Bu kulüp dolu.');
    const [has] = await q('SELECT 1 FROM club_members WHERE user_id = ?', [userId]);
    if (has) throw new UserError('Oyuncu zaten bir kulüpte.');
    await q('INSERT INTO club_members VALUES (?, ?, ?, ?)', [userId, club, role, at]);
    await q('DELETE FROM club_invites WHERE user_id = ?', [userId]);
    await q('INSERT INTO club_goals VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE peak = GREATEST(peak, VALUES(peak))', [week, club, n + 1]);
  }
  /** İşlem bittikten sonra etkilenenlere haber verir. */
  async tell(list) { for (const [id, msg] of list) await this.onChange(id, msg); }

  // ---- İşlemler ----
  async create(id, body) {
    const { S } = this, name = this.validName(body.name), tag = this.validTag(body.tag), L = this.look(body);
    try {
      await this.act(id, [], null, async (q, { get }) => {
        const u = get(id), at = new Date(this.now());
        const [has] = await q('SELECT 1 FROM club_members WHERE user_id = ?', [id]);
        if (has) throw new UserError('Zaten bir kulüptesin.');
        if (S.levelOf(u.crowns) < S.CLUB.LEVEL) throw new UserError(`Kulüp kurmak için ${S.CLUB.LEVEL}. seviye gerekir.`);
        if (u.coins < S.CLUB.COST) throw new UserError(`${S.CLUB.COST - u.coins} coin daha gerekiyor.`);
        const r = await q('INSERT INTO clubs (name, tag, icon, color, mode, created_at) VALUES (?, ?, ?, ?, ?, ?)', [name, tag, L.icon, L.color, L.mode, at]);
        await this.enter(q, r.insertId, id, 'lead');
        await q("INSERT INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, 'club', ?, ?)", [id, -S.CLUB.COST, 'new:' + r.insertId, at]);
        await q('UPDATE users SET coins = coins - ? WHERE id = ?', [S.CLUB.COST, id]);
      });
    } catch (e) { throw Clubs.taken(e); }
    await this.tell([[id]]);
  }

  /** Açık kulübe girer, istekle alınana istek bırakır, daveti varsa kabul eder. */
  async join(id, club) {
    if (!isId(club)) throw new UserError('Geçersiz kulüp.');
    const out = await this.act(id, [], null, async (q) => {
      const [c] = await q('SELECT * FROM clubs WHERE id = ? FOR UPDATE', [club]);
      if (!c) throw new UserError('Bu kulüp artık yok.', 404);
      const [has] = await q('SELECT 1 FROM club_members WHERE user_id = ?', [id]);
      if (has) throw new UserError('Önce şu anki kulübünden ayrıl.');
      const [inv] = await q('SELECT kind FROM club_invites WHERE club_id = ? AND user_id = ?', [club, id]);
      if (inv?.kind === 'invite' || c.mode === 'open') { await this.enter(q, club, id); return { joined: true }; }
      if (c.mode === 'invite') throw new UserError('Bu kulübe yalnızca davetle girilir.');
      if (inv) throw new UserError('İsteğin zaten iletildi.');
      const [{ n }] = await q("SELECT COUNT(*) AS n FROM club_invites WHERE user_id = ? AND kind = 'ask'", [id]);
      if (n >= this.S.CLUB.ASKS) throw new UserError(`En çok ${this.S.CLUB.ASKS} kulübe istek gönderebilirsin.`);
      const [{ wait }] = await q("SELECT COUNT(*) AS wait FROM club_invites WHERE club_id = ? AND kind = 'ask'", [club]);
      if (wait >= 50) throw new UserError('Bu kulübün bekleyen isteği çok, daha sonra dene.');
      await q("INSERT INTO club_invites VALUES (?, ?, 'ask', ?)", [club, id, new Date(this.now())]);
      const staff = await q("SELECT user_id FROM club_members WHERE club_id = ? AND role <> 'member'", [club]);
      return { joined: false, staff: staff.map((s) => s.user_id) };
    });
    await this.tell([[id], ...(out.staff || []).map((x) => [x, 'Kulübüne katılmak isteyen var'])]);
    return out.joined;
  }

  async leave(id) {
    const r = await this.act(id, [], ['lead', 'vice', 'member'], (q) => leaveClub(q, id));
    await this.tell([[id], ...(r?.lead ? [[r.lead, 'Kulübün yeni başkanı sensin']] : [])]);
  }

  /** İsteği kabul ya da reddeder. */
  async answer(id, { user, ok }) {
    await this.act(id, [user], ['lead', 'vice'], async (q, { me }) => {
      const r = await q("DELETE FROM club_invites WHERE club_id = ? AND user_id = ? AND kind = 'ask'", [me.id, user]);
      if (!r.affectedRows) throw new UserError('Bu istek artık yok.', 404);
      if (ok === true) await this.enter(q, me.id, user);
    });
    if (ok === true) await this.tell([[user, 'Kulübe kabul edildin']]);
  }

  async invite(id, user) {
    if (user === id) throw new UserError('Zaten bu kulüptesin.');
    const out = await this.act(id, [user], ['lead', 'vice'], async (q, { me }) => {
      const [m] = await q('SELECT club_id FROM club_members WHERE user_id = ?', [user]);
      if (m) throw new UserError(m.club_id === me.id ? 'Bu oyuncu zaten kulübünde.' : 'Bu oyuncu başka bir kulüpte.');
      // Engelleyen kişi bunu belli etmez
      const [no] = await q("SELECT 1 FROM friendships WHERE user_id = ? AND other_id = ? AND status = 'blocked'", [user, id]);
      if (no) return null;
      const [old] = await q('SELECT kind FROM club_invites WHERE club_id = ? AND user_id = ?', [me.id, user]);
      if (old?.kind === 'ask') { await this.enter(q, me.id, user); return 'Kulübe kabul edildin'; }
      if (old) throw new UserError('Davet zaten gönderildi.');
      const [{ n }] = await q("SELECT COUNT(*) AS n FROM club_invites WHERE club_id = ? AND kind = 'invite'", [me.id]);
      if (n >= this.S.CLUB.INVITES) throw new UserError('Bekleyen davet sayısı dolu. Önce birkaçını geri al.');
      await q("INSERT INTO club_invites VALUES (?, ?, 'invite', ?)", [me.id, user, new Date(this.now())]);
      return `${me.name} kulübü seni davet etti`;
    });
    if (out) await this.tell([[user, out]]);
  }
  /** Gönderilmiş daveti geri alır. */
  async uninvite(id, user) {
    await this.act(id, [user], ['lead', 'vice'], (q, { me }) => q("DELETE FROM club_invites WHERE club_id = ? AND user_id = ? AND kind = 'invite'", [me.id, user]));
    await this.tell([[user]]);
  }
  /** Üye kendi isteğini geri alır ya da daveti reddeder. */
  async decline(id, club) {
    if (!isId(club)) throw new UserError('Geçersiz kulüp.');
    await this.act(id, [], null, (q) => q('DELETE FROM club_invites WHERE club_id = ? AND user_id = ?', [club, id]));
  }

  async kick(id, user) {
    if (user === id) throw new UserError('Ayrılmak için Kulüpten ayrıl düğmesini kullan.');
    await this.act(id, [user], ['lead', 'vice'], async (q, { me }) => {
      const [m] = await q('SELECT role FROM club_members WHERE user_id = ? AND club_id = ?', [user, me.id]);
      if (!m) throw new UserError('Bu oyuncu kulüpte değil.', 404);
      if (m.role === 'lead' || (me.role === 'vice' && m.role !== 'member')) throw new UserError('Bunu yapmaya yetkin yok.', 403);
      await leaveClub(q, user);
    });
    await this.tell([[user, 'Kulüpten çıkarıldın']]);
  }
  /** Başkan yardımcı atar, geri alır ya da başkanlığı devreder. */
  async role(id, { user, role }) {
    if (!['lead', 'vice', 'member'].includes(role) || user === id) throw new UserError('Geçersiz istek.');
    await this.act(id, [user], ['lead'], async (q, { me }) => {
      const r = await q('UPDATE club_members SET role = ? WHERE user_id = ? AND club_id = ?', [role, user, me.id]);
      if (!r.affectedRows) throw new UserError('Bu oyuncu kulüpte değil.', 404);
      if (role === 'lead') await q("UPDATE club_members SET role = 'vice' WHERE user_id = ?", [id]);
    });
    await this.tell([[user, { lead: 'Kulübün yeni başkanı sensin', vice: 'Kulüpte yardımcı oldun', member: null }[role]]]);
  }
  async edit(id, body) {
    const L = this.look(body);
    await this.act(id, [], ['lead'], (q, { me }) => q('UPDATE clubs SET icon = ?, color = ?, mode = ? WHERE id = ?', [L.icon, L.color, L.mode, me.id]));
  }
  async sameClub(a, b) {
    return this.on && (await this.db.q('SELECT 1 FROM club_members a JOIN club_members b ON a.club_id = b.club_id WHERE a.user_id = ? AND b.user_id = ?', [a, b])).length > 0;
  }
  async report(id, club, reports) {
    this.open();
    const [c] = isId(club) ? await this.db.q('SELECT id, name, tag FROM clubs WHERE id = ?', [club]) : [];
    if (!c) throw new UserError('Bu kulüp artık yok.', 404);
    const [u] = await this.db.q('SELECT nick, tag FROM users WHERE id = ?', [id]);
    await reports.add({ from: { id, name: `${u.nick}#${u.tag}` }, to: { id: null, name: `[${c.tag}] ${c.name}` }, club: c.id, reason: 'club', code: 'KULUP', map: '', info: null });
  }

  // ---- Okuma ----
  /** Verilen haftada kulüplerin toplam turu ve hedefi. ids boşsa hepsi. */
  async totals(week, ids = null) {
    const only = ids ? 'AND w.club_id IN (?)' : '';
    const rows = await this.db.q(`SELECT w.club_id AS id, CAST(SUM(LEAST(w.rounds, ?)) AS SIGNED) AS total FROM club_weeks w JOIN club_members m ON m.user_id = w.user_id AND m.club_id = w.club_id WHERE w.week = ? ${only} GROUP BY w.club_id`,
      ids ? [this.S.CLUB.ROUND_CAP, week, ids] : [this.S.CLUB.ROUND_CAP, week]);
    return new Map(rows.map((r) => [r.id, Number(r.total)]));
  }
  async peak(q, week, club) {
    const [g] = await q('SELECT peak FROM club_goals WHERE week = ? AND club_id = ?', [week, club]);
    if (g) return g.peak;
    const [{ n }] = await q('SELECT COUNT(*) AS n FROM club_members WHERE club_id = ?', [club]);
    await q('INSERT IGNORE INTO club_goals VALUES (?, ?, ?)', [week, club, n]);
    return n;
  }

  async view(id) {
    this.open();
    const { S } = this, q = (s, p) => this.db.q(s, p), now = this.now(), week = S.weekKey(now);
    const [c] = await q('SELECT c.*, m.role FROM club_members m JOIN clubs c ON c.id = m.club_id WHERE m.user_id = ?', [id]);
    if (!c) {
      const rows = await q('SELECT c.*, i.kind, (SELECT COUNT(*) FROM club_members x WHERE x.club_id = c.id) AS members FROM club_invites i JOIN clubs c ON c.id = i.club_id WHERE i.user_id = ? ORDER BY i.created_at DESC', [id]);
      return { club: null, invites: rows.filter((r) => r.kind === 'invite').map(card), asks: rows.filter((r) => r.kind === 'ask').map(card) };
    }
    const staff = c.role !== 'member', wait = staff ? await q('SELECT u.id, u.nick, u.tag, u.crowns, i.kind FROM club_invites i JOIN users u ON u.id = i.user_id WHERE i.club_id = ? ORDER BY i.created_at', [c.id]) : [];
    const members = await this.members(c.id, week), total = (await this.totals(week, [c.id])).get(c.id) || 0, mine = members.find((m) => m.id === id);
    const row = (u) => ({ id: u.id, nick: u.nick, tag: u.tag, level: S.levelOf(u.crowns) });
    return {
      club: { ...card(c), role: c.role, members: members.map((m) => ({ ...m, status: this.presence.status(m.id), me: m.id === id })) },
      week: { total, mine: mine?.rounds || 0, goals: S.clubGoals(await this.peak(q, week, c.id)), resetsAt: S.weekStart(now) + 7 * DAY },
      asks: wait.filter((w) => w.kind === 'ask').map(row), invited: wait.filter((w) => w.kind === 'invite').map(row),
    };
  }
  async members(club, week) {
    const rows = await this.db.q('SELECT u.id, u.nick, u.tag, u.crowns, m.role, COALESCE(w.rounds, 0) AS rounds FROM club_members m JOIN users u ON u.id = m.user_id LEFT JOIN club_weeks w ON w.week = ? AND w.club_id = m.club_id AND w.user_id = m.user_id WHERE m.club_id = ? ORDER BY m.role DESC, rounds DESC, m.joined_at', [week, club]);
    return rows.map((r) => ({ id: r.id, nick: r.nick, tag: r.tag, level: this.S.levelOf(r.crowns), role: r.role, rounds: r.rounds }));
  }
  /** Başka bir kulübün herkese açık sayfası. */
  async info(club) {
    this.open();
    const [c] = isId(club) ? await this.db.q('SELECT * FROM clubs WHERE id = ?', [club]) : [];
    if (!c) throw new UserError('Bu kulüp artık yok.', 404);
    const week = this.S.weekKey(this.now()), members = await this.members(c.id, week);
    return { ...card(c), total: (await this.totals(week, [c.id])).get(c.id) || 0, members: members.map(({ nick, tag, level, role, rounds }) => ({ nick, tag, level, role, rounds })) };
  }
  /** Ad ya da kısaltmayla arar; boşsa yer olan, bu hafta en hareketli kulüpleri önerir. */
  async search(text) {
    this.open();
    const { S } = this, t = clean(text).slice(0, S.CLUB.NAME_MAX), week = S.weekKey(this.now());
    const like = '%' + t.replace(/[\\%_]/g, '\\$&') + '%';
    const rows = await this.db.q(`SELECT c.*, COUNT(m.user_id) AS members, COALESCE(SUM(LEAST(w.rounds, ?)), 0) AS total FROM clubs c JOIN club_members m ON m.club_id = c.id
      LEFT JOIN club_weeks w ON w.week = ? AND w.club_id = c.id AND w.user_id = m.user_id
      WHERE ${t ? '(c.name LIKE ? OR c.tag = ?)' : "c.mode <> 'invite'"} GROUP BY c.id ${t ? '' : 'HAVING members < ?'} ORDER BY total DESC, c.id DESC LIMIT 20`,
    [S.CLUB.ROUND_CAP, week, ...(t ? [like, t.toLocaleUpperCase('tr')] : [S.CLUB.MAX])]);
    return { rows: rows.map((r) => ({ ...card(r), total: Number(r.total) })) };
  }
  async board(id) {
    this.open();
    const now = this.now(), week = this.S.weekKey(now);
    if (!this.top || this.top.week !== week || now - this.top.at > 30000) {
      const all = [...await this.totals(week)].sort((a, b) => b[1] - a[1] || a[0] - b[0]), ids = all.slice(0, 50).map((x) => x[0]);
      const rows = ids.length ? await this.db.q('SELECT c.*, COUNT(m.user_id) AS members FROM clubs c JOIN club_members m ON m.club_id = c.id WHERE c.id IN (?) GROUP BY c.id', [ids]) : [];
      this.top = { week, at: now, all, rows: all.slice(0, 50).map(([k, total]) => ({ c: rows.find((r) => r.id === k), total })).filter((r) => r.c).map((r) => ({ ...card(r.c), total: r.total })) };
    }
    const [m] = await this.db.q('SELECT club_id FROM club_members WHERE user_id = ?', [id]), at = m ? this.top.all.findIndex((x) => x[0] === m.club_id) : -1;
    return { rows: this.top.rows, mine: m ? m.club_id : null, place: at < 0 ? null : at + 1, total: at < 0 ? 0 : this.top.all[at][1], resetsAt: this.S.weekStart(now) + 7 * DAY };
  }

  // ---- Haftalık hedef ----
  /** Geçilen turu üyenin kulübüne yazar; tur ödülünün işlemi içinde çağrılır. */
  async count(q, id, at) {
    if (!this.on) return null;
    const [m] = await q('SELECT club_id FROM club_members WHERE user_id = ?', [id]);
    if (!m) return null;
    const week = this.S.weekKey(at), { CLUB } = this.S;
    const goals = this.S.clubGoals(await this.peak(q, week, m.club_id));
    await q('INSERT INTO club_weeks VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE rounds = rounds + 1', [week, m.club_id, id]);
    const rows = await q('SELECT w.user_id, w.rounds FROM club_weeks w JOIN club_members x ON x.user_id = w.user_id AND x.club_id = w.club_id WHERE w.week = ? AND w.club_id = ?', [week, m.club_id]);
    const total = rows.reduce((a, r) => a + Math.min(CLUB.ROUND_CAP, r.rounds), 0), next = goals.find((g) => g.goal > total) || goals.at(-1);
    return { total, goal: next.goal, coins: next.coins, mine: rows.find((r) => r.user_id === id)?.rounds || 1 };
  }
  /** Ulaşılan basamakların ödenmemiş ödüllerini dağıtır; bu hafta ve geçen hafta. Üyeye hafta ve basamak başına bir kez ödenir. */
  async payDue() {
    if (!this.on) return [];
    const { S, db } = this, now = this.now(), paid = [];
    const weeks = [S.weekKey(now - 7 * DAY), S.weekKey(now)];
    for (const k of this.seen.keys()) if (!weeks.includes(k.split(':')[0])) this.seen.delete(k);
    for (const week of weeks) {
      for (const [club, total] of await this.totals(week)) {
        // Toplamı değişmeyen kulübe yeniden bakılmaz
        if (total < S.CLUB_STEPS[0].per * 3 || this.seen.get(week + ':' + club) === total) continue;
        const goals = S.clubGoals(await this.peak((s, p) => db.q(s, p), week, club)), steps = goals.map((g, i) => ({ ...g, ref: `${week}:${i + 1}`, step: i + 1 })).filter((g) => total >= g.goal);
        if (!steps.length) continue;
        const who = (await db.q('SELECT w.user_id AS id FROM club_weeks w JOIN club_members m ON m.user_id = w.user_id AND m.club_id = w.club_id WHERE w.week = ? AND w.club_id = ? AND w.rounds >= ?', [week, club, S.CLUB.MIN_ROUNDS])).map((r) => r.id);
        if (!who.length) continue;
        const had = new Set((await db.q("SELECT user_id, ref FROM wallet_tx WHERE source = 'club' AND user_id IN (?) AND ref IN (?)", [who, steps.map((s) => s.ref)])).map((r) => r.user_id + r.ref));
        for (const id of who) for (const s of steps) {
          if (had.has(id + s.ref)) continue;
          const ok = await db.tx(async (q) => {
            const [u] = await q('SELECT id FROM users WHERE id = ? FOR UPDATE', [id]);
            const r = u ? await q("INSERT IGNORE INTO wallet_tx (user_id, delta, source, ref, created_at) VALUES (?, ?, 'club', ?, ?)", [id, s.coins, s.ref, new Date(now)]) : { affectedRows: 0 };
            if (r.affectedRows) await q('UPDATE users SET coins = coins + ? WHERE id = ?', [s.coins, id]);
            return r.affectedRows > 0;
          });
          if (ok) paid.push({ userId: id, coins: s.coins, step: s.step });
        }
        this.seen.set(week + ':' + club, total);
      }
    }
    return paid;
  }

  // ---- Yönetim ----
  async list(text) {
    const t = clean(text).slice(0, 40), like = '%' + t.replace(/[\\%_]/g, '\\$&') + '%';
    const rows = await this.db.q(`SELECT c.*, COUNT(m.user_id) AS members, MAX(IF(m.role = 'lead', CONCAT(u.nick, '#', u.tag), NULL)) AS lead_name, MAX(IF(m.role = 'lead', u.id, NULL)) AS lead_id,
      (SELECT COUNT(*) FROM reports r WHERE r.club_id = c.id AND r.status = 'open') AS reports
      FROM clubs c JOIN club_members m ON m.club_id = c.id JOIN users u ON u.id = m.user_id WHERE ${t ? '(c.name LIKE ? OR c.tag LIKE ?)' : '1'} GROUP BY c.id ORDER BY reports DESC, c.id DESC LIMIT 100`, t ? [like, like] : []);
    return rows.map((r) => ({ ...card(r), lead: r.lead_name, leadId: r.lead_id, reports: r.reports, created: r.created_at }));
  }
  async rename(q, { id, name, tag }) {
    const [c] = isId(id) ? await q('SELECT * FROM clubs WHERE id = ? FOR UPDATE', [id]) : [];
    if (!c) throw new UserError('Bu kulüp artık yok.', 404);
    const next = { name: name === c.name ? name : this.validName(name), tag: tag === c.tag ? tag : this.validTag(tag) };
    if (next.name === c.name && next.tag === c.tag) throw new UserError('Ad ve kısaltma zaten böyle.');
    try { await q('UPDATE clubs SET name = ?, tag = ? WHERE id = ?', [next.name, next.tag, id]); } catch (e) { throw Clubs.taken(e); }
    this.top = null;
    return { before: `[${c.tag}] ${c.name}`, after: `[${next.tag}] ${next.name}`, users: await this.ids(q, id) };
  }
  async close(q, id) {
    const [c] = isId(id) ? await q('SELECT * FROM clubs WHERE id = ? FOR UPDATE', [id]) : [];
    if (!c) throw new UserError('Bu kulüp artık yok.', 404);
    const users = await this.ids(q, id);
    await q('DELETE FROM clubs WHERE id = ?', [id]);
    this.top = null;
    return { before: `[${c.tag}] ${c.name}`, users };
  }
  async ids(q, club) { return (await q('SELECT user_id FROM club_members WHERE club_id = ?', [club])).map((r) => r.user_id); }
}
const card = (c) => ({ id: c.id, name: c.name, tag: c.tag, icon: c.icon, color: c.color, mode: c.mode, ...(c.members === undefined ? {} : { members: Number(c.members) }) });

module.exports = { Clubs, leaveClub };
