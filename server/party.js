'use strict';
// Gruplar: birlikte hızlı oynayan arkadaşlar. Yalnızca bellekte durur.
const { UserError } = require('./db');

const PARTY_MAX = 6, INVITE_MS = 60000, GONE_MS = 45000;

class Parties {
  /** brief(id): { nick, tag, level } ya da null. */
  constructor({ presence, brief, now = Date.now }) {
    Object.assign(this, { presence, brief, now });
    this.of = new Map();        // üye -> grup
    this.invites = new Map();   // 'davet eden>edilen' -> bitiş anı
    this.gone = new Map();      // bağlantısı kopan üye -> an
  }
  get(id) { return this.of.get(id) || null; }
  view(p) {
    return { leader: p.leader, max: PARTY_MAX, members: [...p.members].map((id) => ({ id, ...this.brief(id), online: this.presence.status(id) !== 'offline' })) };
  }
  sync(p) { const v = this.view(p); for (const id of p.members) this.presence.emit(id, 'party', { ...v, me: id }); }
  /** Yeni bağlanan pencereye grubu gönderir. */
  hello(id) { this.gone.delete(id); const p = this.get(id); if (p) this.sync(p); }

  invite(from, to) {
    const p = this.get(from);
    if (p && p.members.has(to)) throw new UserError('Zaten aynı gruptasınız.');
    if (p && p.members.size >= PARTY_MAX) throw new UserError(`Grup en fazla ${PARTY_MAX} kişi olabilir.`);
    if (this.presence.status(to) === 'offline') throw new UserError('Bu oyuncu çevrimdışı.');
    this.invites.set(from + '>' + to, this.now() + INVITE_MS);
    this.presence.emit(to, 'partyInvite', { from, nick: this.brief(from)?.nick || 'Arkadaşın' });
  }
  /** Daveti kabul eder; kişi önceki grubundan çıkar. */
  accept(id, from) {
    const key = from + '>' + id, until = this.invites.get(key);
    this.invites.delete(key);
    if (!until || until < this.now() || this.presence.status(from) === 'offline') throw new UserError('Bu davetin süresi doldu.');
    let p = this.get(from);
    if (p && p.members.has(id)) return;
    if (p && p.members.size >= PARTY_MAX) throw new UserError('Grup dolmuş.');
    this.leave(id);
    if (!p) { p = { leader: from, members: new Set([from]) }; this.of.set(from, p); }
    p.members.add(id); this.of.set(id, p);
    this.sync(p);
  }
  leave(id) {
    const p = this.get(id);
    if (!p) return;
    p.members.delete(id); this.of.delete(id); this.gone.delete(id);
    this.presence.emit(id, 'party', null);
    if (p.members.size < 2) { for (const x of p.members) { this.of.delete(x); this.presence.emit(x, 'party', null); } return; }
    if (p.leader === id) p.leader = [...p.members][0];
    this.sync(p);
  }
  kick(by, id) {
    const p = this.get(by);
    if (!p || p.leader !== by || by === id || !p.members.has(id)) throw new UserError('Bunu yalnızca grubun lideri yapabilir.');
    this.leave(id);
  }
  /** Sayfa yenilemede grup bozulmasın diye kopan üye bir süre beklenir. */
  offline(id) { if (this.get(id) && this.presence.status(id) === 'offline') { this.gone.set(id, this.now()); this.sync(this.get(id)); } }
  tick() {
    const now = this.now();
    for (const [id, at] of this.gone) if (now - at > GONE_MS) this.leave(id);
    for (const [k, until] of this.invites) if (until < now) this.invites.delete(k);
  }
}
module.exports = { Parties, PARTY_MAX };
