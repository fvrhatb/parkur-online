'use strict';
// Kullanım: node scripts/bots.js [adet] [--code=ABCDE] [--url=http://localhost:3000] [--seconds=60] [--polling] [--lazy=1] [--host] [--open] [--single=petek]
// Gerçek fizikle koşan sahte oyuncular bağlar; mesaj hızı ve kopmaları raporlar.
const { io } = require('socket.io-client');

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const count = Math.min(200, Number(process.argv.slice(2).find((a) => !a.startsWith('--'))) || 5);
const url = arg('url', 'http://localhost:3000'), code = arg('code', ''), seconds = Number(arg('seconds', 0));
const lazy = Number(arg('lazy', 0));   // hiç oynamayan bot sayısı
const hostOpt = process.argv.includes('--host'), openOpt = process.argv.includes('--open'), single = arg('single', '');   // ilk bot odayı kurar ve başlatır
const transports = process.argv.includes('--polling') ? ['polling'] : ['websocket'];
const NAMES = ['Zıpzıp', 'Fıstık', 'Tosun', 'Çilek', 'Bıdık', 'Pamuk', 'Köfte', 'Şimşek', 'Limon', 'Yumak'];

async function main() {
  const S = {
    ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
    ...(await import('../shared/physics.js')), ...(await import('../shared/obstacles.js')), ...(await import('../shared/autopilot.js')),
  };
  const stats = { snaps: 0, bytes: 0, correct: 0, drops: 0, falls: 0, joined: 0, finishes: 0, rounds: 0 };
  let lastRound = '', made = code;

  class Bot {
    constructor(i) {
      this.i = i; this.host = hostOpt && i === 0; this.lazy = i < lazy; this.offset = 0; this.room = null; this.simT = null; this.sent = 0; this.cp = 0;
      this.body = S.createBody(); this.ev = [];
      const s = this.s = io(url, { transports, forceNew: true });
      s.on('connect', () => {
        const a = Date.now();
        s.emit('time', (t) => { this.offset = t + (Date.now() - a) / 2 - Date.now(); });
        const me = { name: NAMES[i % 10] + (i > 9 ? i : ''), color: i % S.COLORS.length, code: made, open: openOpt };
        s.emit(this.host ? 'create' : made ? 'join' : 'quick', me, (r) => {
          if (r.error) { console.error('Bot', i, r.error); return; }
          stats.joined++; this.id = r.id; this.setRoom(r.room);
          if (this.host) { made = r.room.code; console.log('Oda', made); hosted(); this.setUp(); }
        });
      });
      s.on('disconnect', () => { stats.drops++; });
      s.on('room', (r) => this.id && this.setRoom(r));
      s.on('s', (d) => { stats.snaps++; stats.bytes += JSON.stringify(d).length; });
      s.on('correct', (p) => { stats.correct++; S.placeBody(this.body, p); });
      s.on('hit', (h) => S.knock(this.body, h.x, h.z, h.y, h.s));
      s.on('tile', (d) => this.w.broken.set(d.i, d.t));
      s.on('fx', (f) => { if (f.k === 'sink' && f.id === this.id) this.body.ghost = 1.2; });
      s.on('door', (d) => this.w.openDoors.add(d.row + ':' + d.idx));
      s.on('fake', (d) => { this.ai.fake.add(d.row + ':' + d.idx); S.knock(this.body, 0, -5, 3, 0.22); });
    }
    /** Oda sahibi bot: istenirse tek harita moduna geçer. */
    setUp() {
      if (!single) return;
      this.s.emit('opt', { key: 'mode', value: 'single' }, () => setTimeout(() => this.s.emit('opt', { key: 'pick', value: { slot: 'single', map: single } }, (r) => r.error && console.error(r.error)), 300));
    }
    setRoom(r) {
      const o = this.room; this.room = r;
      this.me = r.players.find((p) => p.id === this.id);
      if (!o || ((o.state !== r.state || o.round !== r.round) && (r.state === 'LOBBY' || r.state === 'COUNTDOWN')) || (r.state === 'LOBBY' && o.seed !== r.seed)) {
        this.w = new S.World(S.mapFor(r.map, r.seed));
        this.ai = new S.Autopilot(this.w, { interval: 0.28, noise: 1.2 });
        this.cp = 0; this.simT = null;
        S.placeBody(this.body, S.spawnPoint(this.w.map, 0, this.me.slot));
        if (r.state === 'LOBBY' && !this.host) setTimeout(() => this.s.emit('ready', true), 1000 + Math.random() * 2000);
        if (r.state === 'LOBBY' && this.host) { clearTimeout(this.goT); this.goT = setTimeout(() => this.s.emit('start', null, (x) => x.error && console.error(x.error)), 5000); }
      }
      this.w.live = r.state === 'RACING' || r.state === 'ROUND_END' || r.state === 'FINISHED';
      for (const [i, t] of r.broken) this.w.broken.set(i, t);
      if ((r.state === 'ROUND_END' || r.state === 'FINISHED') && lastRound !== r.code + r.round) {
        lastRound = r.code + r.round; stats.rounds++;
        stats.finishes += r.results.filter((x) => x.time !== null).length;
        console.log(`Tur ${r.stage}/${r.stages} ${S.MAPS[r.map].name} ${((Date.now() + this.offset - r.startAt) / 1000).toFixed(0)} sn:`, r.results.map((x) => `${x.passed ? '+' : ''}${x.name} ${x.time ? (x.time / 1000).toFixed(1) : '-'}`).join(', '));
      }
      for (const k of r.doors) this.w.openDoors.add(k);
    }
    tick() {
      const r = this.room;
      if (!r || !this.me.racer) return;
      const t = (Date.now() + this.offset - r.epoch) / 1000;
      if (this.simT === null || t - this.simT > 0.5) this.simT = t;
      const racing = r.state === 'RACING';
      this.w.gateOpen = racing || r.state === 'FINISHED';
      const idle = { x: 0, z: 0, jump: false };
      while (this.simT + S.STEP <= t) {
        const inp = racing && this.me.finish === null && !this.lazy ? this.ai.input(this.body, this.simT) : idle;
        this.simT += S.STEP;
        S.stepBody(this.w, this.body, inp, this.simT, S.STEP, this.ev);
        for (const e of this.ev) if (e.type === 'door' && Date.now() - (this.doorAt || 0) > 350) { this.doorAt = Date.now(); this.send(); this.s.emit('door', e.row, e.idx); }
        this.ev.length = 0;
        this.cp = S.nextCheckpoint(this.w.map, this.cp, this.body);
        const run = racing && this.me.finish === null;
        if (run && (this.w.map.arena && !this.w.map.respawn ? this.body.y < this.w.map.outY : this.body.y < S.slimeY(this.w.map, this.simT) - 0.1)) { this.body.y = Math.max(this.body.y, this.w.map.killY); } else if (this.body.y < S.fallY(this.w.map, this.cp)) { stats.falls++; S.placeBody(this.body, S.spawnPoint(this.w.map, this.cp, this.me.slot, this.w.live ? this.simT : -1)); }
        if (inp.x || inp.z || inp.jump) this.acted = true;
      }
      if (Date.now() - this.sent >= 48) this.send();
    }
    send() {
      const b = this.body, f = (v) => Math.round(v * 100) / 100;
      this.sent = Date.now();
      this.s.emit('m', [f(b.x), f(b.y), f(b.z), f(b.ry), (b.stun > 0 ? 3 : !b.grounded ? 2 : Math.hypot(b.vx, b.vz) > 1 ? 1 : 0) + (this.acted ? 8 : 0)]);
      this.acted = false;
    }
  }

  const bots = [], fill = () => { while (bots.length < count) bots.push(new Bot(bots.length)); };
  const hosted = fill;
  if (hostOpt) bots.push(new Bot(0)); else fill();
  setInterval(() => bots.forEach((b) => b.tick()), 16);
  let prev = { ...stats };
  setInterval(() => {
    const d = (k) => (stats[k] - prev[k]) / 5;
    console.log(`bot ${stats.joined}/${count} | bot başına ${(d('snaps') / count).toFixed(1)} paket/sn, ${(d('bytes') / count / 1024).toFixed(1)} KB/sn | düşme ${stats.falls} | düzeltme ${stats.correct} | kopma ${stats.drops}`);
    prev = { ...stats };
  }, 5000);
  if (seconds) setTimeout(() => { console.log('SONUÇ', JSON.stringify(stats)); process.exit(0); }, seconds * 1000);
}
main();
