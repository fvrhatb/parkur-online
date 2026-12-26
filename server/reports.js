'use strict';
// Oyuncu şikâyetleri.
const { UserError } = require('./db');

const REASONS = ['name', 'cheat', 'abuse', 'voice'];
const OPEN_MAX = 2000;     // kuyruk taşmasın

class Reports {
  constructor({ db, now = Date.now }) { Object.assign(this, { db, now }); }

  /** from, to: { id|null, name }. Aynı üyenin aynı kişi hakkındaki açık şikâyeti tekrarlanmaz. */
  async add({ from, to, reason, code, map, info, club = null }) {
    if (club ? reason !== 'club' : !REASONS.includes(reason)) throw new UserError('Bir sebep seç.');
    const { db } = this;
    if (from.id && to.id) {
      const [old] = await db.q("SELECT 1 FROM reports WHERE reporter_id = ? AND target_id = ? AND status = 'open' LIMIT 1", [from.id, to.id]);
      if (old) throw new UserError('Bu oyuncuyu zaten bildirdin, inceleniyor.');
    }
    if (club) {
      const [old] = await db.q("SELECT 1 FROM reports WHERE reporter_id = ? AND club_id = ? AND status = 'open' LIMIT 1", [from.id, club]);
      if (old) throw new UserError('Bu kulübü zaten bildirdin, inceleniyor.');
    }
    const [{ n }] = await db.q("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'");
    if (n >= OPEN_MAX) throw new UserError('Şu an çok fazla şikâyet var. Daha sonra tekrar dene.');
    await db.q('INSERT INTO reports (reporter_id, reporter_name, target_id, target_name, reason, room_code, map_id, info, created_at, club_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [from.id || null, from.name, to.id || null, to.name, reason, code, map, info || null, new Date(this.now()), club]);
  }
}

/** Oyuncuların yazdığı sorunlar; 60 gün saklanır. */
class Feedback {
  constructor({ db, now = Date.now }) { Object.assign(this, { db, now }); }
  async add({ userId, text, info }) {
    const tidy = (v, max) => [...String(v ?? '').replace(/[^\S\n]+/g, ' ').replace(/(?!\n)\p{C}/gu, '').trim()].slice(0, max).join('');
    const t = typeof text === 'string' ? tidy(text, 600) : '';
    if (t.length < 5) throw new UserError('Sorunu birkaç kelimeyle anlat.');
    const { db } = this, old = new Date(this.now() - 60 * 86400e3);
    await db.q('DELETE FROM feedback WHERE at < ?', [old]);
    const [{ n }] = await db.q('SELECT COUNT(*) AS n FROM feedback WHERE done_at IS NULL');
    if (n >= OPEN_MAX) throw new UserError('Şu an çok fazla bildirim var. Daha sonra tekrar dene.');
    await db.q('INSERT INTO feedback (user_id, text, info, at) VALUES (?, ?, ?, ?)', [userId, t, typeof info === 'string' ? tidy(info, 400) : '', new Date(this.now())]);
  }
  list() {
    return this.db.q('SELECT f.id, f.user_id, f.text, f.info, f.at, f.done_at, f.done_by, u.nick, u.tag FROM feedback f LEFT JOIN users u ON u.id = f.user_id WHERE f.at >= ? ORDER BY f.done_at IS NOT NULL, f.id DESC LIMIT 200', [new Date(this.now() - 60 * 86400e3)]);
  }
}
module.exports = { Reports, Feedback, REASONS };
