'use strict';
// Botların beyni. Ana iş parçacığını yormamak için ayrı çalışır; gerçek oyuncunun
// tarayıcısı ne yapıyorsa onu yapar: fiziği ilerletir, konumunu bildirir.
const { parentPort } = require('worker_threads');
const { HideBot } = require('./hideBot');
const { BossBot } = require('./bossBot');
const { NightBot } = require('./nightBot');
const BRAINS = { hide: HideBot, boss: BossBot, mini: NightBot };   // ayrı modların sürücüleri, harita türüne göre

let clock = Date.now, post = (m) => parentPort.postMessage(m);   // denemelerde sahte saat ve kapı takılır

const SKILLS = [
  { interval: 0.48, noise: 3, speed: 0.93, pause: 0.12, wit: 0.5 },
  { interval: 0.36, noise: 1.5, speed: 0.97, pause: 0.04, wit: 0.8 },
  { interval: 0.27, noise: 0.6, speed: 1, pause: 0, wit: 1 },
];
const DUO_FREE = ['duo_five', 'duo_dance', 'duo_hug'];
const EMOTES = ['emo_wave', 'emo_clap', 'emo_laugh', 'emo_dance'];
const f2 = (v) => Math.round(v * 100) / 100;
// Bir adımda düşünmeye ayrılan süre (ms); dolunca kalan botlar son kararını sürdürür, sıra dönüşümlüdür
let budget = 25, used = 0, turn = 0;
const rnd = (a, b) => a + Math.random() * (b - a);
let S;
const rooms = new Map();   // kod -> { view, at: Map(kimlik -> konum), bots: Map }

class Bot {
  constructor(room, id, skill) {
    this.room = room; this.id = id; this.k = SKILLS[skill];
    this.body = S.createBody(); this.ev = []; this.sentAt = 0; this.key = ''; this.holder = 0;
    this.grabUntil = 0; this.nextTrick = 0; this.nextSay = clock() + rnd(1500, 9000); this.pauseUntil = 0;
  }
  send(act, ...args) { post({ code: this.room.code, id: this.id, act, args }); }

  /** Oda durumu değişti: gerekiyorsa yeni haritaya geçer. */
  sync(v) {
    this.me = v.players.find((p) => p.id === this.id);
    if (!this.me) return;
    const key = `${v.state === 'LOBBY' || v.state === 'COUNTDOWN' ? v.state : 'x'}|${v.round}|${v.ground ?? v.seed}|${v.rule}`;
    if (!this.w || (key !== this.key && key[0] !== 'x')) {
      this.key = key;
      this.w = new S.World(v.ground !== null ? S.YARD : S.mapFor(v.map, v.seed, v.twist, v.rule));
      this.mode = null; const Brain = BRAINS[this.w.map.kind]; if (Brain) { this.mode = new Brain(S, this, SKILLS.indexOf(this.k)); this.mode.reset(this.w); }
      this.ai = this.w.map.yard || this.mode ? null : new S.Autopilot(this.w, { interval: this.k.interval * rnd(0.9, 1.1), noise: this.k.noise });
      this.cp = 0; this.simT = null; this.free();
      S.placeBody(this.body, S.spawnPoint(this.w.map, 0, this.me.slot));
    }
    if (v.state === 'FINISHED' && this.state !== 'FINISHED') this.nextSay = clock() + rnd(300, 4000);
    this.state = v.state;
    this.w.live = v.state === 'RACING' || v.state === 'ROUND_END' || v.state === 'FINISHED';
    for (const [i, t] of v.broken) this.w.broken.set(i, t);
    for (const d of v.doors) this.w.openDoors.add(d);
  }
  free() { this.holder = 0; this.holding = 0; this.grabUntil = 0; }

  on(ev, d) {
    const b = this.body;
    if (!this.w) return;
    if (this.mode) { this.mode.on(ev, d, clock(), (clock() - this.room.view.epoch) / 1000); if (ev === 'hd' || ev === 's' || ev === 'gm' || (ev === 'fx' && this.w.map.kind === 'hide')) return; }
    if (ev === 'correct') { S.placeBody(b, d); this.simT = null; }
    else if (ev === 'hit') S.knock(b, d.x, d.z, d.y, d.s);
    else if (ev === 'fake') { this.ai.fake.add(d.row + ':' + d.idx); S.knock(b, 0, -5, 3, 0.22); }
    else if (ev === 'door') this.w.openDoors.add(d.row + ':' + d.idx);
    else if (ev === 'tile') this.w.broken.set(d.i, d.t);
    else if (ev === 'fx') {
      if (d.k === 'sink' && d.id === this.id) b.ghost = 1.2;
      this.cheer(d);
      if (d.k === 'grab') { if (d.to === this.id) { this.holder = d.id; this.cutAt = clock() + rnd(250, 700); } if (d.id === this.id) this.holding = d.to; }
      if (d.k === 'free') { if (d.to === this.id) this.holder = 0; if (d.id === this.id) { this.holding = 0; this.grabUntil = 0; } }
    }
  }

  /** Ortak kutlama: yanındaki davete çoğu zaman katılır, sürerken yerinde durur. */
  cheer(d) {
    const now = clock();
    if (d.k === 'duo' && d.id !== this.id && !this.duo) {
      const p = this.room.at.get(d.id), near = p && Math.hypot(p[1] - this.body.x, p[3] - this.body.z) < 2.4, bot = this.room.view.players.find((q) => q.id === d.id)?.bot;
      if (near && Math.random() < (bot ? 0.4 : 0.85)) this.duo = { id: d.id, at: now + rnd(700, 2600) };
    } else if (d.k === 'duoEnd' && this.duo?.id === d.id) this.duo = null;
    else if (d.k === 'duoGo') { if (d.id === this.id || d.by === this.id) { this.stay = now + 5000; this.duo = null; } else if (this.duo?.id === d.id) this.duo = null; }
    if (d.k === 'duo' && d.id === this.id) this.stay = now + 6500;
  }
  /** Yakındaki oyuncular: [{ id, x, z, d, front }]. */
  around() {
    const b = this.body, fx = Math.sin(b.ry), fz = Math.cos(b.ry), out = [];
    for (const [id, p] of this.room.at) {
      if (id === this.id || Math.abs(p[2] - b.y) > 1.5) continue;
      const dx = p[1] - b.x, dz = p[3] - b.z, d = Math.hypot(dx, dz);
      if (this.friend(id)) continue;
      out.push({ id, x: p[1], z: p[3], d, front: d < 0.3 || (dx * fx + dz * fz) / d > 0.4 });
    }
    return out;
  }
  friend(id) { const { me } = this, p = this.room.view.players.find((q) => q.id === id); return !!p && ((me.team !== null && p.team === me.team) || (me.squad != null && p.squad === me.squad)); }
  /** Tacı taşıyanlar, yükseklik farkı gözetmeden. */
  holders(ids) { return ids.map((id) => this.room.at.get(id)).filter(Boolean).map((p) => ({ x: p[1], z: p[3] })); }
  team(id) { return this.room.view.players.find((p) => p.id === id)?.team; }
  get eggs() { return this.room.view.teams?.eggs; }
  /** Takım oyununda sürücünün bakacağı şeyler. */
  scout() {
    if (this.w.map.team === 'paint') return this.patch();
    const b = this.body, { team } = this.me, s = { team, ball: this.room.ball, keeper: this.id % 4 === 0 };
    if (this.eggs) {
      s.carry = this.eggs.some((e) => e[3] === this.id);
      let best = Infinity;
      for (const [i, e] of this.eggs.entries()) {
        if (e[4] === team || (e[3] && this.team(e[3]) === team)) continue;
        // Aynı yumurtaya hepsi koşmasın; rakip yuvası ve taşıyan biraz daha uzak sayılır
        const d = Math.hypot(e[0] - b.x, e[2] - b.z) + (e[4] >= 0 ? 3 : 0) + (e[3] ? 5 : 0) + ((i * 7 + this.id * 5) % 6);
        if (d < best) { best = d; s.egg = { x: e[0], z: e[2] }; }
      }
    }
    return s;
  }
  /** Boya: yakındaki boyasız ya da rakip kare; herkes aynı kareye koşmasın diye kimliğe göre dağılır. */
  patch() {
    const b = this.body, { team } = this.me, { map } = this.w, cells = this.room.view.teams?.cells, now = clock();
    if (!cells) return { team };
    if (this.aim && now < this.aim.until && cells[this.aim.c] !== String(team)) return this.aim;
    let best = Infinity, c = -1;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] === String(team) || map.paint.skip.includes(i)) continue;
      const o = S.paintAt(map, i), d = Math.hypot(o.x - b.x, o.z - b.z) + (Math.abs(o.x) > 8.6 || Math.abs(o.z) > 11.9 ? 2.5 : 0) + ((i * 7 + this.id * 13) % 11) * 0.35 - (cells[i] === '.' ? 0 : 0.8);
      if (d < best) { best = d; c = i; }
    }
    return (this.aim = c < 0 ? { team } : { team, c, spot: S.paintAt(map, c), until: now + 1500 });
  }
  tricks(now, t) {
    const v = this.room.view, { map } = this.w, tails = v.tails;
    if (map.flying && S.crownInReach(map, t, this.body, 0.2)) {
      if (!this.grabUntil && Math.random() < 0.1 * this.k.wit) this.startGrab(now, 400);
    } else if (map.team === 'egg' && !this.grabUntil && now >= this.nextTrick && !this.ai.social.carry && this.eggs.some((e) => !e[3] && e[4] !== this.me.team && Math.hypot(e[0] - this.body.x, e[2] - this.body.z) < 1.5)) {
      this.nextTrick = now + 500 / this.k.wit; this.startGrab(now, 200);
    } else if (map.team === 'egg' && now >= this.nextTrick && this.around().some((o) => o.d < 1.8 && o.front && this.eggs.some((e) => e[3] === o.id))) {
      this.nextTrick = now + 1200 / this.k.wit; this.send('push');
    } else if (map.tails && !tails.includes(this.id)) {
      if (!this.grabUntil && now >= this.nextTrick && this.around().some((o) => o.d < S.GRAB_RANGE && o.front && tails.includes(o.id))) { this.nextTrick = now + 700 / this.k.wit; this.startGrab(now, 250); }
    } else if (now >= this.nextTrick) {
      // Ara sıra önündekine bulaşır; hep aynı kişiyi bezdirmesin diye seyrek
      this.nextTrick = now + rnd(2500, 9000);
      if (this.around().some((o) => o.d < 1.8 && o.front)) { if (S.GRABS[v.grab] && Math.random() < 0.5) this.startGrab(now, rnd(500, 1300)); else this.send('push'); }
    }
    if (this.grabUntil && now >= this.grabUntil) { this.grabUntil = 0; this.send('grab', false); }
  }
  think(t) {
    const { ai } = this;
    if (used > budget) { ai.inp.jump = false; if (this.w.map.arena && t >= ai.stopAt) ai.inp.x = ai.inp.z = 0; return ai.inp; }
    const a = performance.now(), inp = ai.input(this.body, t);
    used += performance.now() - a;
    return inp;
  }
  /** Lobi alanında gezinme: kimi topun peşinde, kimi sahada dolaşır, arada durur. */
  roam(now) {
    const b = this.body, o = this.room.ball, inp = { x: 0, z: 0, jump: false, dive: false };
    if (!this.goal || now >= this.goal.until) this.goal = { x: rnd(-6.5, 6.5), z: rnd(-10, 10), ball: Math.random() < 0.55, rest: Math.random() < 0.2, until: now + rnd(1500, 4500) };
    const g = this.goal, x = g.ball && o ? o.x : g.x, z = g.ball && o ? o.z : g.z, dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
    if (g.rest || d < 0.8) return inp;
    inp.x = dx / d; inp.z = dz / d; inp.jump = Math.random() < 0.006;
    return inp;
  }
  startGrab(now, ms) { this.grabUntil = now + ms; this.send('grab', true); }

  tick(now) {
    const v = this.room.view;
    if (!this.me?.racer || !this.w) return;
    const t = (now - v.epoch) / 1000, b = this.body, { map } = this.w;
    if (this.simT === null || t - this.simT > 0.5) this.simT = t;
    const running = v.state === 'RACING' && this.me.finish === null;
    this.w.gateOpen = v.state === 'RACING' || v.state === 'FINISHED';

    const rule = S.GRABS[v.grab], h = this.holder && this.room.at.get(this.holder);
    b.slow = this.k.speed * (this.holder && rule ? rule.held : this.holding && rule ? rule.hold : 1) * (map.team === 'egg' && this.ai.social?.carry ? S.EGG_SLOW : 1) * (map.keep && v.tails.includes(this.id) ? S.KEEP_SLOW : 1) * (map.bomb && v.tails.includes(this.id) ? S.BOMB_FAST : 1);
    if (this.mode?.role === 'seek' && now < (this.mode.slowUntil || 0)) b.slow *= S.HIDE.MISS_SLOW;
    b.pullX = b.pullZ = 0;
    if (running) this.mode?.pull?.(t, b);
    if (h && rule) {
      const dx = h[1] - b.x, dz = h[3] - b.z, d = Math.hypot(dx, dz);
      if (d > 1.1) { b.pullX = (dx / d) * rule.pull; b.pullZ = (dz / d) * rule.pull; }
      if (now >= this.cutAt) { this.cutAt = now + rnd(200, 420) / this.k.wit; this.send('struggle'); }
    }
    if (running && !this.mode) {
      if (map.team) this.ai.social = this.scout();
      if (map.bomb) {
        const all = this.around(), mine = v.tails.includes(this.id);
        this.ai.social = { mine, tails: all.filter((o) => v.tails.includes(o.id)), others: all.filter((o) => !v.tails.includes(o.id)) };
      }
      if (map.tails) {
        const all = this.around();
        this.ai.social = { mine: v.tails.includes(this.id), tails: map.keep && !v.tails.length ? [map.crownAt] : map.keep ? this.holders(v.tails) : all.filter((o) => v.tails.includes(o.id)), others: all.filter((o) => o.d < 6 && !v.tails.includes(o.id)) };
      }
      this.tricks(now, t);
      if (this.k.pause && Math.random() < this.k.pause / 60 && !map.arena) this.pauseUntil = now + rnd(250, 900);
    }
    const go = running && now >= this.pauseUntil, yard = map.yard && v.state === 'LOBBY';
    let acted = false;
    while (this.simT + S.STEP <= t) {
      const inp = yard ? (this.duo || now < (this.stay || 0) ? { x: 0, z: 0, jump: false } : this.roam(now)) : this.mode ? (running ? this.mode.input(now, this.simT) : { x: 0, z: 0, jump: false }) : go ? this.think(this.simT) : { x: 0, z: 0, jump: false };
      if (this.holder) inp.jump = false;
      inp.dive = false;
      if (map.field && this.room.ball) {
        const o = this.room.ball, dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz);
        if (S.pushOut(o, b) && b.stun <= 0) S.knock(b, o.vx * 0.35, o.vz * 0.35, 3, 0.3);
        // Kaleye dönükken topa dalıp sert vurur
        if (go && d < 3 && o.y < 2.4 && (dx * Math.sin(b.ry) + dz * Math.cos(b.ry)) / d > 0.9 && Math.cos(b.ry) * (this.me.team ? -1 : 1) > 0.3 && Math.random() < 0.05 * this.k.wit) inp.dive = true;
      }
      // Kanguru: boşluğa düşerken ikinci zıplama
      if (b.grounded) this.floor = b.y; else if (go && map.jumps && !b.air && b.vy < -4 && b.y < this.floor - 0.4) inp.jump = true;
      this.simT += S.STEP;
      S.stepBody(this.w, b, inp, this.simT, S.STEP, this.ev);
      for (const e of this.ev) if (e.type === 'door' && now - (this.doorAt || 0) > 350) { this.doorAt = now; this.move(true); this.send('door', e.row, e.idx); }
      this.ev.length = 0;
      this.cp = S.nextCheckpoint(map, this.cp, b);
      const out = running && (map.arena ? !map.respawn && b.y < S.fallY(map, 0, this.simT) : b.y < S.slimeY(map, this.simT) - 0.1 || (map.oneLife && b.y < S.fallY(map, this.cp)));
      if (out) b.y = Math.max(b.y, map.killY);
      else if (b.y < S.fallY(map, this.cp)) S.placeBody(b, S.spawnPoint(map, this.cp, this.me.slot, this.w.live ? this.simT : -1));
      if (inp.x || inp.z || inp.jump) acted = true;
    }
    this.acted ||= acted;
    if (now - this.sentAt >= 48) this.move(this.acted);
    if (this.duo && now >= this.duo.at) { this.send('join', this.duo.id); this.duo = null; }
    if (now >= this.nextSay) {
      const party = v.state === 'FINISHED' || v.state === 'LOBBY';
      this.nextSay = now + (party ? rnd(3000, 9000) : rnd(12000, 40000));
      if (party && now < (this.stay || 0)) this.nextSay = this.stay + rnd(500, 3000);
      else if (party && Math.random() < 0.1 && this.around().some((p) => p.d < 2.3)) this.send('ask', DUO_FREE[Math.floor(rnd(0, 3))]);
      else if (party) this.send('say', Math.random() < 0.8 ? EMOTES[Math.floor(rnd(0, 4))] : v.state === 'FINISHED' ? 4 + Math.floor(rnd(0, 2)) : 2);
      else if (this.me.finish !== null) this.send('say', 'emo_dance');
    }
  }
  move(acted) {
    const b = this.body, a = b.tumble > 0 ? 6 : b.stun > 0 ? 3 : b.hang ? 5 : b.dive ? 4 : !b.grounded ? 2 : Math.hypot(b.vx, b.vz) > 1 ? 1 : 0;
    this.sentAt = clock(); this.acted = false;
    this.send('move', [f2(b.x), f2(b.y), f2(b.z), f2(b.ry), a + (acted ? 8 : 0), ...(this.mode && this.simT !== null ? [Math.round(this.simT * 1000) / 1000] : [])]);
  }
}

function receive(m) {
  let r = rooms.get(m.code);
  if (m.join) {
    if (!r) rooms.set(m.code, r = { code: m.code, view: null, at: new Map(), bots: new Map() });
    const b = new Bot(r, m.join, m.skill);
    r.bots.set(m.join, b);
    return;
  }
  if (!r) return;
  if (m.close) rooms.delete(m.code);
  else if (m.leave) { r.bots.delete(m.leave); if (!r.bots.size) rooms.delete(m.code); }
  else if (m.ev === 'room') { r.view = m.d; for (const b of r.bots.values()) b.sync(m.d); }
  else if (m.ev === 's') { if (m.id) r.bots.get(m.id)?.on('s', m.d); r.at.clear(); for (const p of m.d.p) r.at.set(p[0], p); r.ball = m.d.b ? Object.fromEntries(['x', 'y', 'z', 'vx', 'vy', 'vz'].map((k, i) => [k, m.d.b[i]])) : null; }
  else if (m.id) r.bots.get(m.id)?.on(m.ev, m.d);
  else {
    if (m.ev === 'tm' && r.view) r.view.teams = m.d;
    if (m.ev === 'paint' && r.view?.teams?.cells) { const a = [...r.view.teams.cells]; for (const x of m.d.c) a[x >> 1] = String(x & 1); r.view.teams.cells = a.join(''); }
    if (m.ev === 'fx' && (m.d.k === 'tail' || m.d.k === 'bombs' || m.d.k === 'boom') && r.view) r.view.tails = m.d.tails;
    for (const b of r.bots.values()) b.on(m.ev, m.d);
  }
}

const modules = async () => ({
  ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')), ...(await import('../shared/ball.js')),
  ...(await import('../shared/physics.js')), ...(await import('../shared/obstacles.js')), ...(await import('../shared/autopilot.js')),
});
function step() {
  const now = clock(), all = [];
  for (const r of rooms.values()) if (r.view) all.push(...r.bots.values());
  used = 0; turn++;
  for (let i = 0; i < all.length; i++) all[(i + turn) % all.length].tick(now);
}
/** İlk turda takılmasın diye karar kodunu oyuncular lobideyken çalıştırıp ısıtır. */
function warm() {
  for (const id of ['petek', 'seker']) {
    const map = S.mapFor(S.MAPS.findIndex((m) => m.id === id), 1), w = new S.World(map), b = S.createBody(S.spawnPoint(map, 0, 2)), ai = new S.Autopilot(w);
    w.live = w.gateOpen = true; b.grounded = true;
    for (let i = 0, end = performance.now() + 150; i < 40 && performance.now() < end; i++) { ai.next = -Infinity; ai.input(b, 1 + i * 0.1); }
  }
}
/** Denemeler: iş parçacığı ve gerçek saat olmadan aynı beyin. */
async function rig(now, send) { S = await modules(); clock = now; post = send; budget = Infinity; return { receive, step }; }

if (parentPort) (async () => {
  const early = [], hold = (m) => early.push(m);
  parentPort.on('message', hold);
  S = await modules();
  warm();
  parentPort.off('message', hold);
  parentPort.on('message', receive);
  early.forEach(receive);
  setInterval(step, 16);
})();
module.exports = { rig };
