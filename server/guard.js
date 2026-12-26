'use strict';
// Kötüye kullanıma karşı sınırlar: gerçek IP'yi bulma, pencere başına sayaç, bağlantı sayısı.
const net = require('net');

const PRIVATE = new net.BlockList();
for (const [a, n] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]]) PRIVATE.addSubnet(a, n, 'ipv4');
PRIVATE.addAddress('::1', 'ipv6'); PRIVATE.addSubnet('fc00::', 7, 'ipv6'); PRIVATE.addSubnet('fe80::', 10, 'ipv6');
const plain = (a) => String(a || '').replace(/^::ffff:(?=\d+\.)/i, '');
const isPrivate = (a) => { const p = plain(a), v = net.isIP(p); return !!v && PRIVATE.check(p, v === 4 ? 'ipv4' : 'ipv6'); };

/** Araya giren sunucuya güven: yerel ağ ya da (Passenger) adresi olmayan yerel soket. */
const trustProxy = (addr) => !addr || isPrivate(addr);

/**
 * Ziyaretçinin IP'si; bilinemiyorsa ya da yerelse ''. Boş IP'ye toplu sınır uygulanmaz,
 * yoksa IP'yi iletmeyen bir barındırmada herkes tek kişi sayılırdı.
 */
function clientIp(req) {
  const hops = [...String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean), req.socket?.remoteAddress];
  while (hops.length) { const a = hops.pop(); if (!trustProxy(a)) { const p = plain(a); return net.isIP(p) ? p : ''; } }
  return '';
}

/** Anahtar başına sabit pencereli sayaç. */
class Limits {
  constructor(now = Date.now) { this.now = now; this.map = new Map(); this.sweepAt = 0; }
  /** Hak varsa kullanır ve true döner. */
  take(key, max, windowMs) {
    const now = this.now();
    if (now >= this.sweepAt) { this.sweepAt = now + 60000; for (const [k, v] of this.map) if (now >= v.end) this.map.delete(k); }
    let e = this.map.get(key);
    if (!e || now >= e.end) this.map.set(key, e = { n: 0, end: now + windowMs });
    if (e.n >= max) return false;
    e.n++;
    return true;
  }
  /** Harcamadan sorar. */
  spent(key, max) { const e = this.map.get(key); return !!e && this.now() < e.end && e.n >= max; }
}

// [oyuncu başına, IP başına, pencere]. Mobil şebekede yüzlerce kişi aynı IP'yi paylaşabilir.
const RULES = {
  create: [6, 60, 60000], quick: [15, 200, 60000], join: [25, 300, 60000], wrong: [10, 80, 60000],
  rooms: [40, 1200, 60000], time: [120, 6000, 60000], report: [5, 30, 600000], code: [8, 60, 600000], feedback: [4, 40, 600000], bye: [2, 20, 3600000],
  voice: [30, 600, 60000],
};
const MAX_PER_IP = 80;   // aynı anda açık bağlantı

class Guard {
  constructor({ now = Date.now, rules = RULES, maxPerIp = MAX_PER_IP } = {}) {
    Object.assign(this, { rules, maxPerIp, limits: new Limits(now), open: new Map() });
  }
  allow(rule, key, ip) {
    const [one, all, ms] = this.rules[rule];
    if (ip && this.limits.spent(rule + '@' + ip, all)) return false;
    if (!this.limits.take(rule + ':' + key, one, ms)) return false;
    return !ip || this.limits.take(rule + '@' + ip, all, ms);
  }
  blocked(rule, key, ip) {
    const [one, all] = this.rules[rule];
    return this.limits.spent(rule + ':' + key, one) || (!!ip && this.limits.spent(rule + '@' + ip, all));
  }
  /** Yeni bağlantı; yer yoksa false. */
  connect(ip) {
    if (!ip) return true;
    const n = this.open.get(ip) || 0;
    if (n >= this.maxPerIp) return false;
    this.open.set(ip, n + 1);
    return true;
  }
  disconnect(ip) { const n = this.open.get(ip); if (n > 1) this.open.set(ip, n - 1); else this.open.delete(ip); }
}

/** Soketin saniyede gönderdiği olay sayısı: fazlası yok sayılır, taşkında bağlantı kesilir. */
function flood(socket, max = 150, cut = 900) {
  let n = 0, end = 0;
  socket.use((packet, next) => {
    const now = Date.now();
    if (now >= end) { n = 0; end = now + 1000; }
    if (++n > cut) return socket.disconnect(true);
    if (n <= max) next();
  });
}
module.exports = { Guard, Limits, RULES, clientIp, trustProxy, flood };
