'use strict';
// Sesli sohbet: kimin hangi kanalda olduğu ve tanıştırma. Ses bu sunucudan geçmez, tarayıcılar arasında akar.
const CHANNEL_MAX = 12;      // herkes herkese bağlandığı için kalabalık kanal zayıf interneti boğar
const FX_MS = 5000, FX_N = 8;
const SIGNALS = [400, 10000]; // pencere başına tanıştırma mesajı sınırı: [adet, ms]
const ICE_MS = 4 * 3600e3;

const str = (v, max) => typeof v === 'string' && v.length <= max;
const relayOnly = (line) => (/ typ relay/.test(line) ? line.replace(/ raddr \S+ rport \d+/, ' raddr 0.0.0.0 rport 0') : null);
/** Tarayıcıdan gelen tanıştırma mesajını sıfırdan kurar. relay: karşı tarafın IP'si görünmesin. */
function cleanSignal(d, relay) {
  if (!d || typeof d !== 'object') return null;
  if (d.sdp) {
    const { type, sdp } = d.sdp;
    if (!['offer', 'answer'].includes(type) || !str(sdp, 7000) || /^m=(?!audio )/m.test(sdp)) return null;
    return { sdp: { type, sdp: relay ? sdp.split('\r\n').filter((l) => !l.startsWith('a=candidate:') || relayOnly(l)).map((l) => (l.startsWith('a=candidate:') ? relayOnly(l) : l)).join('\r\n') : sdp } };
  }
  if (d.ice) {
    const { candidate, sdpMid, sdpMLineIndex } = d.ice;
    if (!str(candidate, 500)) return null;
    const c = relay && candidate ? relayOnly(candidate) : candidate;
    return c === null ? null : { ice: { candidate: c, sdpMid: str(sdpMid, 8) ? sdpMid : null, sdpMLineIndex: Number.isInteger(sdpMLineIndex) ? sdpMLineIndex : 0 } };
  }
  return d.again === 1 ? { again: 1 } : null;
}

/** Aktarma sunucusu bilgisi. CF_TURN_* Cloudflare içindir, TURN_URL başka bir sunucu içindir. */
class Ice {
  constructor({ env = process.env, fetch: get = fetch, now = Date.now } = {}) {
    const e = (k) => (env[k] || '').trim();
    this.cf = e('CF_TURN_KEY_ID') && e('CF_TURN_KEY_TOKEN') ? { id: e('CF_TURN_KEY_ID'), token: e('CF_TURN_KEY_TOKEN') } : null;
    this.own = e('TURN_URL') ? [{ urls: e('TURN_URL').split(',').map((s) => s.trim()), username: e('TURN_USER'), credential: e('TURN_PASS') }] : null;
    this.get = get; this.now = now; this.cache = null;
  }
  get relay() { return !!(this.cf || this.own); }
  async servers() {
    const stun = [{ urls: 'stun:stun.cloudflare.com:3478' }];
    if (this.own) return [...stun, ...this.own];
    if (!this.cf) return stun;
    // Bilgi kısa ömürlüdür; yarısı geçince yenisi alınır
    if (this.cache && this.now() < this.cache.until) return this.cache.list;
    try {
      const r = await this.get(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(this.cf.id)}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: `Bearer ${this.cf.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: ICE_MS * 2 / 1000 }), signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) throw new Error('yanıt ' + r.status);
      const { iceServers } = await r.json();
      // Tarayıcılar 53 numaralı kapıyı engeller, denemek bağlantıyı geciktirir
      const list = [].concat(iceServers).map((x) => ({ ...x, urls: [].concat(x.urls).filter((u) => !/:53(\?|$)/.test(u)) })).filter((x) => x.urls.length);
      this.cache = { list, until: this.now() + ICE_MS };
      return list;
    } catch (e) { console.error('[ses] aktarma bilgisi alınamadı:', e.message); return this.cache?.list || stun; }
  }
}

class Voice {
  /** blocks(id, [id]): aralarında engel olanlar. friends(a, b): tanışıyorlar mı. on(): panelden açık mı. */
  constructor({ parties, ice, on = () => true, blocks = async () => [], friends = async () => false, now = Date.now }) {
    Object.assign(this, { parties, ice, on, blocks, friends, now });
    this.conns = new Set(); this.channels = new Map(); this.ids = 0; this.partyIds = new WeakMap(); this.partyN = 0;
  }
  /** conn: { key, userId, emit(ev, d), room(), pid(), info(), banned() } */
  add(conn) {
    Object.assign(conn, { on: false, want: 'auto', ch: null, vid: 0, muted: false, deaf: false, hideIp: false, moving: null, last: '', fxAt: 0, sigN: 0, sigAt: 0, apart: new Set(), relay: new Set() });
    this.conns.add(conn); this.tell(conn);
  }
  drop(conn) { this.out(conn); this.conns.delete(conn); }

  // ---- Girebileceği kanallar ----
  options(c) {
    const o = [], room = c.room(), p = c.userId && this.parties.get(c.userId);
    if (!this.on() || c.banned()) return o;
    if (room && !room.quick && !room.open && !room.comp && !room.lesson && !room.trial) o.push({ k: 'room', key: 'r' + room.code });
    if (p) { if (!this.partyIds.has(p)) this.partyIds.set(p, ++this.partyN); o.push({ k: 'party', key: 'p' + this.partyIds.get(p) }); }
    const me = room && !room.comp && room.running && room.players.get(c.pid());
    if (me && !room.hiding) {
      const side = room.squads && me.squad !== null && me.squad !== undefined ? 's' + me.squad : room.teams && me.team !== null && me.team !== undefined ? 'm' + me.team : null;
      // Tanımadıklarla ses yalnızca aktarmadan geçer; aktarma yoksa takım kanalı da yok
      if (side && this.ice.relay) o.push({ k: 'team', key: `t${room.code}:${side}` });
    }
    return o;
  }
  /** Takım kanalında yabancılar olabilir: kendiliğinden girilmez, seçilmesi gerekir. */
  pick(c, opts) { return (c.want === 'auto' ? null : opts.find((x) => x.k === c.want)) || opts.find((x) => x.k !== 'team') || null; }

  // ---- Katılma, ayrılma, geçiş ----
  async join(c, { want = 'auto', muted = false, deaf = false, hideIp = false, back = false } = {}) {
    if (!this.on()) return { error: 'Sesli sohbet şu an kapalı.' };
    if (c.banned()) return { error: 'Sesli sohbeti kullanman bir yetkili tarafından durduruldu.' };
    c.want = ['auto', 'party', 'room', 'team'].includes(want) ? want : 'auto';
    c.muted = !!muted; c.deaf = !!deaf; c.hideIp = !!hideIp && this.ice.relay;
    const at = this.pick(c, this.options(c));
    // Kopup dönen, odasına ve grubuna birazdan yerleşir; kanalı o zaman açılır
    if (!at && !back) return { error: 'Konuşmak için bir gruba ya da özel odaya gir.' };
    // Aynı üyenin sesi tek pencerede
    if (c.userId) for (const x of this.conns) if (x !== c && x.userId === c.userId && x.on) { this.out(x); x.emit('vcOut', { msg: 'Ses başka bir pencerede açıldı.' }); }
    const ice = await this.ice.servers();
    if (!this.conns.has(c)) return { error: 'Bağlantı koptu.' };
    c.on = true;
    const error = await this.move(c, at);
    if (error) { this.out(c); return { error }; }
    return { ok: true, ice };
  }
  async move(c, at) {
    const key = at?.key || null;
    if ((c.ch?.key || null) === key ? !c.moving : key && c.moving === key) return null;
    this.exit(c);
    if (!key) { this.tell(c); return null; }
    c.moving = key;
    const ch = this.channels.get(key), others = ch ? [...ch.set] : [];
    if (others.length >= CHANNEL_MAX) { c.moving = null; return `Ses kanalı dolu (en çok ${CHANNEL_MAX} kişi).`; }
    const apart = new Set(), relay = new Set();
    for (const [a, b] of await this.pairs(c, at.k, others)) { if (b === 'apart') apart.add(a); else if (b === 'relay') relay.add(a); }
    if (c.moving !== key || !c.on) return null;
    c.moving = null;
    let now = this.channels.get(key);
    if (!now) this.channels.set(key, now = { key, k: at.k, set: new Set(), hush: ch?.hush || new Set() });
    if (now.set.size >= CHANNEL_MAX) return `Ses kanalı dolu (en çok ${CHANNEL_MAX} kişi).`;
    // Beklerken giren olduysa ilişkileri de öğrenilir
    const late = [...now.set].filter((x) => !others.includes(x));
    c.vid = ++this.ids; c.ch = now; c.apart = apart; c.relay = relay; now.set.add(c);
    for (const x of late) c.apart.add(x);
    for (const x of now.set) if (x !== c) this.link(c, x);
    this.tellAll(now);
    if (late.length) { const r = await this.pairs(c, at.k, late); if (c.ch === now) { for (const [x, b] of r) { if (b !== 'apart') { c.apart.delete(x); x.apart.delete(c); } if (b === 'relay') { c.relay.add(x); x.relay.add(c); } } this.tellAll(now); } }
    return null;
  }
  /** İki tarafın kaydını eşitler. */
  link(c, x) {
    if (c.apart.has(x)) x.apart.add(c); else x.apart.delete(c);
    if (c.relay.has(x)) x.relay.add(c); else x.relay.delete(c);
  }
  /** Kanaldakilerle ilişki: 'apart' hiç bağlanmaz, 'relay' yalnızca aktarmadan bağlanır. */
  async pairs(c, kind, others) {
    const ids = others.map((x) => x.userId).filter(Boolean), out = [];
    let no = [];
    try { if (c.userId && ids.length) no = await this.blocks(c.userId, ids); } catch (e) { console.error('[ses]', e.code || e.message); no = ids; }
    for (const x of others) {
      if (x.userId && no.includes(x.userId)) { out.push([x, 'apart']); continue; }
      let far = c.hideIp || x.hideIp;
      if (!far && kind === 'team') { try { far = !(c.userId && x.userId && await this.friends(c.userId, x.userId)); } catch { far = true; } }
      out.push([x, far ? 'relay' : 'near']);
    }
    return out;
  }
  exit(c) {
    c.moving = null;
    const ch = c.ch; if (!ch) return;
    c.ch = null; ch.set.delete(c);
    for (const x of ch.set) { x.apart.delete(c); x.relay.delete(c); }
    c.apart = new Set(); c.relay = new Set();
    if (!ch.set.size) this.channels.delete(ch.key); else this.tellAll(ch);
  }
  out(c) { c.on = false; this.exit(c); this.tell(c); }
  state(c, d) {
    if (!d || typeof d !== 'object') return;
    c.muted = !!d.muted; c.deaf = !!d.deaf;
    if (['auto', 'party', 'room', 'team'].includes(d.want)) c.want = d.want;
    if (c.ch) this.tellAll(c.ch);
  }

  // ---- Tanıştırma ve kısa sesler ----
  peer(c, vid) { if (c.ch) for (const x of c.ch.set) if (x.vid === vid && x !== c && !c.apart.has(x)) return x; return null; }
  signal(c, to, d) {
    const now = this.now();
    if (now >= c.sigAt) { c.sigN = 0; c.sigAt = now + SIGNALS[1]; }
    if (++c.sigN > SIGNALS[0]) return;
    const x = this.peer(c, to), m = x && cleanSignal(d, c.relay.has(x));
    if (m) x.emit('vs', { from: c.vid, d: m });
  }
  fx(c, n) {
    const now = this.now();
    if (!c.ch || c.muted || c.ch.hush.has(c.key) || !Number.isInteger(n) || n < 0 || n >= FX_N || now - c.fxAt < FX_MS) return;
    c.fxAt = now;
    for (const x of c.ch.set) if (x === c || !c.apart.has(x)) x.emit('vfx', { from: c.vid, n });
  }

  // ---- Denetim ----
  /** Özel oda sahibi birini odanın kanalında susturur. */
  hush(c, vid, on) {
    const room = c.room(), ch = c.ch, x = this.peer(c, vid);
    if (!x || ch.k !== 'room' || !room || room.hostId !== c.pid()) return 'Bunu yalnızca oda sahibi yapabilir.';
    if (on) ch.hush.add(x.key); else ch.hush.delete(x.key);
    this.tellAll(ch);
    return null;
  }
  /** Engel konunca iki taraf hemen ayrılır. */
  block(a, b) {
    for (const c of this.conns) if (c.userId === a && c.ch) for (const x of c.ch.set) if (x.userId === b) { c.apart.add(x); x.apart.add(c); this.tellAll(c.ch); }
  }

  // ---- Ekrana giden bilgi ----
  view(c) {
    const opts = this.options(c).map((o) => { const ch = this.channels.get(o.key); return { k: o.k, who: ch ? [...ch.set].filter((x) => x.userId !== c.userId || !c.userId).map((x) => x.info().name).slice(0, CHANNEL_MAX) : [] }; });
    if (!c.ch) return { opts, at: null, relay: this.ice.relay, no: !this.on() ? 'off' : c.banned() ? 'ban' : undefined };
    const { ch } = c, room = c.room();
    return {
      opts, at: ch.k, me: c.vid, relay: this.ice.relay, hushed: ch.hush.has(c.key), boss: ch.k === 'room' && !!room && room.hostId === c.pid(),
      peers: [...ch.set].filter((x) => x !== c && !c.apart.has(x)).map((x) => ({ vid: x.vid, ...x.info(), pid: x.room() && x.room() === room ? x.pid() : 0, muted: x.muted, deaf: x.deaf, hush: ch.hush.has(x.key), relay: c.relay.has(x) })),
    };
  }
  tell(c) {
    const v = this.view(c), s = JSON.stringify(v);
    if (s === c.last) return;
    c.last = s; c.emit('vc', v);
  }
  tellAll(ch) { for (const x of ch.set) this.tell(x); }
  /** Yarım saniyede bir: gruptan çıkan, odadan atılan ya da odaya giren doğru kanala geçer. */
  tick() {
    for (const c of [...this.conns]) {
      if (c.on && (!this.on() || c.banned())) { this.out(c); c.emit('vcOut', { msg: c.banned() ? 'Sesli sohbeti kullanman bir yetkili tarafından durduruldu.' : 'Sesli sohbet kapatıldı.' }); continue; }
      if (c.on) {
        const at = this.pick(c, this.options(c));
        if ((at?.key || null) !== (c.ch?.key || null)) this.move(c, at).then((error) => { if (error) { this.out(c); c.emit('vcOut', { msg: error }); } }).catch((e) => console.error('[ses]', e));
      }
      this.tell(c);
    }
  }
}
module.exports = { Voice, Ice, cleanSignal, CHANNEL_MAX, FX_N };
