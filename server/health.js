'use strict';
// Sunucunun durumu: bellek, işlemci, gecikme ve veritabanı. Panelin Sistem bölümü okur.
const { monitorEventLoopDelay } = require('perf_hooks');
const { version } = require('../package.json');

class Health {
  constructor() {
    this.delay = monitorEventLoopDelay({ resolution: 20 }); this.delay.enable();
    this.last = { at: process.hrtime.bigint(), cpu: process.cpuUsage() }; this.cpu = 0; this.lag = 0;
    setInterval(() => this.sample(), 10000).unref();
  }
  sample() {
    const at = process.hrtime.bigint(), cpu = process.cpuUsage(), ms = Number(at - this.last.at) / 1e6;
    this.cpu = (cpu.user + cpu.system - this.last.cpu.user - this.last.cpu.system) / 1000 / ms * 100;
    // Ölçüm aralığı 20 ms olduğundan boşta da 20 ms görünür; üstü gerçek gecikmedir
    this.lag = Math.max(0, this.delay.percentile(99) / 1e6 - 20);
    this.delay.reset(); this.last = { at, cpu };
  }
  async view(db, crew) {
    const m = process.memoryUsage(), t = Date.now(), mb = (v) => Math.round(v / 1048576);
    let base = { ok: false, ms: null, version: '' };
    try { const [r] = await db.q('SELECT VERSION() AS v'); base = { ok: true, ms: Date.now() - t, version: r.v }; } catch { /* kapalı görünür */ }
    return { version, node: process.version, uptime: Math.round(process.uptime()), rss: mb(m.rss), heap: mb(m.heapUsed), cpu: Math.round(this.cpu), lag: Math.round(this.lag), db: base, bots: crew ? { n: crew.count, max: crew.max, busy: Math.round(crew.busy * 100) } : null };
  }
}
module.exports = { Health };
