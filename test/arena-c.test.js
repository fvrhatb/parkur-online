// Yeni haritalar: lav, taç koruma, meteor, bant ve boya; kurallar ve yalnızca botlarla tam maç.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');
const { drive } = require('./driver');

async function setup(id, n, { bots = false, seed } = {}) {
  const S = { ...(await load()), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')) }, clock = { t: 1e6 }, log = [], races = [];
  let brain = null;
  const out = { room: (ev, d) => { if (ev !== 's' && ev !== 'room') log.push({ ev, d }); brain?.receive({ code: 'A', ev, d }); }, player: (pid, ev, d) => brain?.receive({ code: 'A', id: pid, ev, d }), kick() {} };
  let x = seed || 7;
  const room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, random: () => (x = (x * 16807) % 2147483647) / 2147483647, onRace: (r, y) => races.push(y) });
  if (bots) brain = await rig(() => clock.t, ({ id: pid, act, args }) => { if (room.players.has(pid)) (room[act] ? room[act](pid, ...args) : room.contact[act](pid, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => {
    const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: null });
    if (bots) brain.receive({ code: 'A', join: p.id, skill: process.env.SKILL ? +process.env.SKILL : i % 3 });
    return p;
  });
  room.setOption(ps[0].id, { key: 'mode', value: 'single' });
  assert.equal(room.setOption(ps[0].id, { key: 'pick', value: { slot: 'single', map: id } }), null);
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; for (const p of room.racers) p.lastAt = clock.t; room.tick(); } };
  const put = (p, x, z, y = 0) => { Object.assign(p, { x, y, z, seen: null }); };
  return { S, clock, log, races, room, ps, wait, put, brain, go() { room.start(ps[0].id); wait(S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING'); } };
}

for (const id of ['lav', 'meteor', 'bant']) test(`${id}: hareketsiz düşer, kaçan dayanır, aynı tohum aynı harita`, async (tc) => {
  const S = { ...(await load()), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')) }, i = S.MAPS.findIndex((m) => m.id === id);
  let still = 0, moving = 0;
  for (let n = 0; n < 3; n++) {
    still += drive(S, S.mapFor(i, n * 7919 + 1), { idle: true, slot: n * 5 }).time / 3; moving += drive(S, S.mapFor(i, n * 7919 + 1), { slot: n * 5 }).time / 3;
  }
  tc.diagnostic(`${id}: hareketsiz ${still.toFixed(0)} sn, oynayan ${moving.toFixed(0)} sn`);
  assert.ok(moving > still * (id === 'meteor' ? 1.05 : 1.6) && moving > 35, `${still} / ${moving}`);
  assert.deepEqual(S.mapFor(i, 9), S.mapFor(i, 9)); assert.notDeepEqual(S.mapFor(i, 9).els, S.mapFor(i, 10).els);
});

test('lav: yükselen sınırın altında kalan elenir, son kalan kazanır', async () => {
  const g = await setup('lav', 3), { room, ps, S } = g; g.go();
  const [a, b, c] = ps, at = (y) => S.fallY(room.map, 0, y);
  assert.ok(at(60) > at(20)); assert.equal(S.fallY(room.map, 0), room.map.slime.from - 0.1);
  g.put(a, 0, 8, 0); g.put(b, 2, 8, 0); g.put(c, 0, 0, 12); g.wait(16000);
  assert.ok(S.slimeY(room.map, room.t) > 0.1);
  room.move(a.id, [0, 0, 8, 0, 1]); assert.equal(a.out?.why, 'lava');
  room.move(c.id, [0, 12, 0, 0, 1]); assert.ok(c.racer);
  room.move(b.id, [2, 0, 8, 0, 1]); g.wait(100);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.winner, c.id);
});

test('tacı koru: ortadan alınır, tutarak kapılır, düşenin tacı ortaya döner, süre toplanır', async () => {
  const g = await setup('tacikoru', 3), { room, ps, S, clock } = g, c = room.contact; g.go();
  const [a, b, d] = ps;
  assert.equal(c.tails.size, 0, 'taç kimseyle başlamaz');
  g.put(a, 0.5, 0.5, 0.7); g.wait(50); assert.deepEqual([...c.tails], [a.id]);
  g.wait(5000); g.put(b, 0.5, -0.6, 0.7); b.ry = 0; c.grab(b.id, true);
  assert.deepEqual([...c.tails], [b.id]); assert.ok(Math.abs(c.held(a) - 5000) < 150); assert.equal(b.tails, 0, 'kuyruk sayılmaz');
  g.wait(3000); const held = c.held(b); assert.ok(held > 2900);
  b.y = -6; room.move(b.id, [0.5, -6, -0.6, 0, 1]); assert.equal(c.tails.size, 0);
  g.put(b, 11, 0); g.put(a, 0, 11); g.wait(1500); assert.equal(c.tails.size, 0); assert.ok(Math.abs(c.held(b) - held) < 100, 'taç yokken süre işlemez');
  g.put(a, 0, 0.5, 0.7); g.wait(20200);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.winner, a.id); assert.deepEqual(room.results.map((r) => r.id), [a.id, b.id, d.id]);
  assert.ok(clock.t);
  const h = await setup('tacikoru', 3); h.go(); h.put(h.ps[2], 0, 0.5, 0.7); h.wait(2000); h.room.remove(h.ps[2].id); assert.equal(h.room.contact.tails.size, 0, 'giden tacı bırakır');
  h.put(h.ps[1], 0, 0.5, 0.7); h.wait(3000); h.room.move(h.ps[1].id, [0, -6, 0.5, 0, 1]); h.put(h.ps[0], 11, 0); h.put(h.ps[1], -11, 0);
  h.wait(110000); assert.equal(h.room.state === 'FINISHED' && h.room.winner, h.ps[1].id, 'süre dolunca en çok taşıyan');
});

test('meteor: yakındakini savurur, uzaktakine dokunmaz, düştüğü kare kopar', async () => {
  const S = await import('../shared/physics.js'), M = await import('../shared/maps.js'), O = await import('../shared/obstacles.js');
  const map = M.mapFor(M.MAPS.findIndex((m) => m.id === 'meteor'), 3), m = map.meteors[0], w = new S.World(map); w.live = true;
  const run = (dx) => { const b = S.createBody({ x: m.x + dx, y: 0.05, z: m.z }), ev = []; for (let t = m.t - 0.2; t < m.t + 0.1; t += 1 / 60) S.stepBody(w, b, { x: 0, z: 0, jump: false }, t, 1 / 60, ev); return ev.filter((e) => e.type === 'hit').length; };
  assert.equal(run(Math.sign(-m.x) * 1), 1); assert.equal(run(Math.sign(-m.x) * 5), 0);
  assert.ok(O.tileOffset(map.els.find((e) => e.x === m.x && e.z === m.z), m.t + 1, w) < -5);
});

test('boya: basan boyar, dalan geniş boyar, engelin altı sayılmaz, eksik takım geniş fırça alır', async () => {
  const g = await setup('boya', 3), { room, ps, S, log } = g; g.go();
  const T = room.teams, map = room.map, few = T.size[0] < T.size[1] ? 0 : 1, A = ps.find((p) => p.team === few), B = ps.find((p) => p.team !== few);
  assert.ok(T.brush[few] > T.brush[1 - few]);
  for (const p of ps) p.y = 5;
  T.cells.fill(-1); g.put(B, 0.5, 5); g.wait(50); const n = T.cells.filter((c) => c === B.team).length; assert.ok(n >= 1);
  B.a = 4; g.put(B, 0.5, 5); g.wait(50); assert.ok(T.cells.filter((c) => c === B.team).length > n);
  B.y = 5; g.put(A, 0.5, 5); g.wait(50); assert.equal(T.cells[S.paintCell(map, 0.5, 5)], A.team, 'üstüne boyanır');
  assert.equal(S.paintCell(map, 0, 0), -1); assert.equal(S.paintCell(map, 50, 0), -1);
  const last = log.filter((l) => l.ev === 'paint').at(-1).d; assert.deepEqual(last.score, T.score); assert.equal(room.view().teams.cells.length, map.paint.nx * map.paint.nz);
  for (let i = 0; i < 40; i++) T.cells[i] = A.team; for (const p of ps) p.y = 5; g.wait(61000);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.results[0].team, A.team);
});

const N = Number(process.env.MAC) || 1;
for (const id of (process.env.HARITA || 'lav tacikoru meteor bant boya').split(' ')) test(`${id}: yalnızca botlarla maç biter`, async (tc) => {
  const notes = [];
  for (let k = 0; k < N; k++) {
    const g = await setup(id, [5, 10, 3, 8, 12][k % 5], { bots: true, seed: 11 + k * 977 }), { room, clock } = g;
    room.start(g.ps[0].id);
    for (let i = 0; i < 9000 && room.state !== 'FINISHED'; i++) { clock.t += 17; g.brain.step(); if (i % 3 === 0) room.tick(); }
    assert.equal(room.state, 'FINISHED'); assert.ok(room.winner, 'kazanan yok');
    const { rows, startedAt, endedAt } = g.races[0], sec = Math.round((endedAt - startedAt) / 1000), outs = g.ps.filter((p) => p.out).length;
    notes.push(`${g.ps.length}k ${sec}sn e${outs} d${rows.reduce((a, r) => a + r.falls, 0)} f${g.ps.reduce((a, p) => a + p.fixes, 0)}${room.teams ? ` ${room.teams.size.join('/')}: ${room.teams.score.join('-')}` : ' ' + g.ps.filter((p) => p.out && p.out.why !== 'time').map((p) => Math.round(p.out.at / 1000)).sort((a, b) => a - b).join(' ')}`);
    g.brain.receive({ code: 'A', close: true });
  }
  tc.diagnostic(`${id}: ${notes.join(', ')}`);
});
