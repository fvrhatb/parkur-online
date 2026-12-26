'use strict';
// Bot ekibi: odalara bot verir, oda yayınlarını iş parçacığına taşır, botların
// hareketlerini odaya geri uygular. Botlar gerçek oyuncularla aynı denetimden geçer.
const path = require('path');
const { Worker } = require('worker_threads');

const NAMES = ['Zıpzıp', 'Fıstık', 'Tosun', 'Çilek', 'Bıdık', 'Pamuk', 'Köfte', 'Şimşek', 'Limon', 'Yumak', 'Pofuduk', 'Tarçın', 'Boncuk', 'Zeytin', 'Karamel',
  'Gofret', 'Simit', 'Mırmır', 'Tombik', 'Ponçik', 'Lokum', 'Badem', 'Cırcır', 'Kestane', 'Patates', 'Turşu', 'Fındık', 'Minnoş', 'Paytak', 'Vızvız'];
const ACTS = new Set(['move', 'push', 'bump', 'door', 'grab', 'struggle', 'say', 'swap', 'taunt', 'ask', 'join', 'tap']);
const BUSY = 0.75;   // iş parçacığı bu orandan yoğunsa yeni bot verilmez

class Crew {
  constructor({ S, max = S.BOT_MAX, random = Math.random }) {
    Object.assign(this, { S, max, random });
    this.rooms = new Map();   // kod -> Set(bot kimliği)
    this.manager = null;
    this.worker = null;
    this.busy = 0;
  }
  get count() { let n = 0; for (const s of this.rooms.values()) n += s.size; return n; }

  start() {
    const w = this.worker = new Worker(path.join(__dirname, 'botWorker.js'));
    let last = w.performance.eventLoopUtilization();
    const watch = setInterval(() => {
      const now = w.performance.eventLoopUtilization();
      this.busy = w.performance.eventLoopUtilization(now, last).utilization;
      last = now;
    }, 2000);
    watch.unref();
    w.on('message', ({ code, id, act, args }) => {
      const room = this.manager.rooms.get(code);
      if (ACTS.has(act) && room?.players.get(id)?.bot) {
        try { room[act] ? room[act](id, ...args) : room.game?.[act] ? room.game[act](id, ...args) : room.contact[act]?.(id, ...args); } catch (e) { console.error('[bot]', e); }
      }
    });
    w.on('error', (e) => console.error('[bot iş parçacığı]', e));
    // İş parçacığı ölürse botlar odalardan çekilir; sonraki ihtiyaçta yenisi açılır
    w.on('exit', () => {
      clearInterval(watch);
      if (this.worker !== w) return;
      this.worker = null; this.busy = 0;
      for (const code of [...this.rooms.keys()]) {
        const room = this.manager.rooms.get(code);
        for (const id of [...(this.rooms.get(code) || [])]) room?.remove(id);
      }
      this.rooms.clear();
    });
    w.unref();
  }
  stop() { const w = this.worker; this.worker = null; this.rooms.clear(); return w?.terminate(); }

  /** Odaya katılacak botun kimliği; yer ya da güç yoksa null. */
  hire(room) {
    if (this.count >= Math.min(this.max, this.S.cfg?.rules?.bots ?? Infinity) || this.busy > BUSY) return null;
    if (!this.worker) this.start();
    const { S } = this, any = (l) => l[Math.floor(this.random() * l.length)];
    const taken = new Set([...room.players.values()].map((p) => p.name)), free = NAMES.filter((n) => !taken.has(n));
    const look = Object.fromEntries(Object.keys(S.SLOTS).map((k) => [k, null]));
    for (const slot of ['hat', 'pattern', 'face']) if (this.random() < 0.6) look[slot] = any(S.ITEMS.filter((i) => i.slot === slot && i.price)).id;
    return { name: any(free.length ? free : NAMES), color: Math.floor(this.random() * S.COLORS.length), look, skill: any([0, 1, 1, 2]) };
  }
  join(room, p) {
    if (!this.rooms.has(room.code)) this.rooms.set(room.code, new Set());
    this.rooms.get(room.code).add(p.id);
    this.post({ code: room.code, join: p.id, skill: p.bot.skill });
  }
  leave(room, id) {
    const s = this.rooms.get(room.code);
    if (!s?.delete(id)) return;
    if (!s.size) this.rooms.delete(room.code);
    this.post({ code: room.code, leave: id });
  }
  close(code) { if (this.rooms.delete(code)) this.post({ code, close: true }); }
  post(m) { this.worker?.postMessage(m); }

  /** Oda yayınını botlara da ulaştıran kanal. */
  wrap(code, out) {
    return {
      room: (ev, d) => { out.room(ev, d); if (this.rooms.has(code)) this.post({ code, ev, d }); },
      player: (id, ev, d) => { if (this.rooms.get(code)?.has(id)) this.post({ code, id, ev, d }); else out.player(id, ev, d); },
      kick: (id, msg) => out.kick(id, msg),
    };
  }
}

module.exports = { Crew };
