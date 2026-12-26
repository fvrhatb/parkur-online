// Bomba, varil, tren, tampon ve yer çekimi bölgesi: kurallar ve yalnızca botlarla tam maç.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');
const { drive } = require('./driver');

async function setup(id, n, { bots = false, seed } = {}) {
  const S = { ...(await load()), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')) }, clock = { t: 1e6 }, log = [], races = [];
  let brain = null, x = seed || 7;
  const out = { room: (ev, d) => { if (ev !== 's' && ev !== 'room') log.push({ ev, d }); brain?.receive({ code: 'A', ev, d }); }, player: (pid, ev, d) => brain?.receive({ code: 'A', id: pid, ev, d }), kick() {} };
  const room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, random: () => (x = (x * 16807) % 2147483647) / 2147483647, onRace: (r, y) => races.push(y) });
  if (bots) brain = await rig(() => clock.t, ({ id: pid, act, args }) => { if (room.players.has(pid)) (room[act] ? room[act](pid, ...args) : room.contact[act](pid, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => {
    const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: null });
    if (bots) brain.receive({ code: 'A', join: p.id, skill: i % 3 });
    return p;
  });
  room.setOption(ps[0].id, { key: 'mode', value: 'single' });
  assert.equal(room.setOption(ps[0].id, { key: 'pick', value: { slot: 'single', map: id } }), null);
  const wait = (ms) => { for (let i = 0; i < ms && room.state !== 'FINISHED'; i += 50) { clock.t += 50; for (const p of room.racers) p.lastAt = clock.t; room.tick(); } };
  const put = (p, px, pz, y = 0) => { Object.assign(p, { x: px, y, z: pz, seen: null }); };
  return { S, clock, log, races, room, ps, wait, put, brain, go() { room.start(ps[0].id); wait(S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING'); } };
}

test('bomba: değince geçer, hemen geri verilemez, süre bitince taşıyan elenir', async () => {
  const g = await setup('bomba', 6), { room, ps, S, log } = g, c = room.contact; g.go();
  ps.forEach((p, i) => g.put(p, -9 + i * 3.5, 9)); g.wait(100);
  assert.equal(c.tails.size, 1, '6 kişiden 5i elenecek, 5 patlama var');
  const a = ps.find((p) => c.tails.has(p.id)), b = ps.find((p) => p !== a);
  g.wait(500); g.put(b, a.x + 1, a.z); g.wait(50); assert.deepEqual([...c.tails], [b.id]);
  g.wait(900); assert.deepEqual([...c.tails], [b.id], 'geri veremez'); g.wait(700); assert.deepEqual([...c.tails], [a.id], 'biraz sonra verebilir');
  g.put(b, -9, -9); g.put(a, 9, -9); g.wait((room.map.bomb.at[0] - room.t) * 1000 + 100);
  assert.equal(a.out?.why, 'bomb'); assert.equal(room.racers.length, 5); assert.equal(c.tails.size, 0, 'patlayanın bombası başkasına geçmez');
  assert.ok(log.some((l) => l.ev === 'fx' && l.d.k === 'boom' && l.d.ids[0] === a.id));
  g.wait(room.map.bomb.wait * 1000 + 100); assert.equal(c.tails.size, 1);
  const d = room.players.get([...c.tails][0]); room.remove(d.id); assert.equal(c.tails.size, 1, 'giden bombayı bırakır'); assert.ok(!c.tails.has(d.id));
  ps.filter((p) => p.racer).forEach((p, i) => g.put(p, -9 + i * 4, 9)); g.wait(60000);
  assert.equal(room.state, 'FINISHED'); assert.ok(room.winner);
});

test('bomba: kontenjan son patlamada tam dolar', async () => {
  for (const [n, want] of [[20, 4], [12, 3], [2, 1]]) {
    const g = await setup('bomba', n), { room, ps } = g; g.go();
    ps.forEach((p, i) => g.put(p, (i % 5) * 4.5 - 9, Math.floor(i / 5) * 5 - 9)); g.wait(100);
    assert.equal(room.contact.tails.size, want, `${n} kişi`); g.wait(66000);
    assert.equal(room.state, 'FINISHED'); assert.equal(room.results.filter((r) => r.passed || r.id === room.winner).length >= 1, true);
    assert.equal(ps.filter((p) => !p.out).length, 1, `${n} kişi`);
  }
});

test('varil: duran düşer, ters koşan dayanır; sona doğru hızı koşu hızına yaklaşır', async (tc) => {
  const S = { ...(await load()), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')), ...(await import('../shared/obstacles.js')) }, i = S.MAPS.findIndex((m) => m.id === 'varil');
  for (let n = 0; n < 4; n++) {
    const map = S.mapFor(i, n * 7919 + 1), still = drive(S, map, { idle: true, slot: n * 5 }).time, run = drive(S, map, { slot: n * 5 }).time;
    tc.diagnostic(`hareketsiz ${still.toFixed(0)}, oynayan ${run.toFixed(0)}`); assert.ok(still < 25 && run > 40);
    for (const e of map.els.filter((x) => x.type === 'drum')) { const v = Math.abs(S.angleAt(e, 71) - S.angleAt(e, 70)) * e.r; assert.ok(v > 5.5 && v < S.RUN_SPEED * 1.15, String(v)); }
  }
});

test('tren: önünde duranı savurur, vagonun üstünde taşır, tünelde görünmez', async () => {
  const S = { ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')), ...(await import('../shared/physics.js')), ...(await import('../shared/obstacles.js')) };
  const map = S.MAPS.find((m) => m.id === 'tren'), T = map.els.find((e) => e.type === 'train' && e.mat === 'loco'), W = map.els.find((e) => e.mat === 'wagon'), P = {};
  const when = (el, s) => { for (let t = 0; t < 20; t += 1 / 60) if (Math.abs(S.trainRun(el, t) - s) < 0.1) return t; };
  const w = new S.World(map), t0 = when(T, 6), b = S.createBody({ x: T.x + T.dir * 2, y: map.els.find((e) => e.mat === 'rail').y + 0.51, z: T.z }), ev = [];
  for (let i = 1; i < 150; i++) S.stepBody(w, b, { x: 0, z: 0, jump: false }, t0 + i / 60, 1 / 60, ev);
  assert.ok(ev.some((e) => e.type === 'hit' && e.hard));
  const t1 = when(W, 8); S.poseAt(W, t1, P); const r = S.createBody({ x: P.x, y: P.y + W.h / 2 + 0.05, z: P.z }), x0 = r.x;
  for (let i = 1; i < 60; i++) S.stepBody(w, r, { x: 0, z: 0, jump: false }, t1 + i / 60, 1 / 60, []);
  assert.ok(Math.abs(r.x - x0 - W.dir * W.v * (59 / 60)) < 0.8, `taşınmalı: ${r.x - x0}`);
  assert.equal(S.poseAt(T, when(T, 4) - 4 / T.v - 0.2, P).gone, true);
});

test('tampon fırlatır, üstüne düşen sekip kenara gider; hafif bölgede zıplama uzar', async () => {
  const S = { ...(await import('../shared/constants.js')), ...(await import('../shared/physics.js')) }, box = { type: 'box', x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 60, mat: 'floor' }, bump = { type: 'bumper', x: 0, y: 0.75, z: 3, r: 1, h: 1.5, power: 11, mat: 'bumper' };
  const run = (els, p, inp, n) => { const w = new S.World({ els: els.map((e, i) => ({ ...e, i })), checkpoints: [], doors: [] }), b = S.createBody(p), ev = []; let top = 0; for (let i = 1; i <= n; i++) { S.stepBody(w, b, inp(i), i / 60, 1 / 60, ev); top = Math.max(top, b.y); } return { b, ev, top }; };
  const a = run([box, bump], { x: 0, y: 0.05, z: 0 }, () => ({ x: 0, z: 1, jump: false }), 26);
  assert.ok(a.ev.some((e) => e.type === 'bump') && a.b.vz < 0, 'geri fırlar');
  const c = run([box, bump], { x: 0.1, y: 4, z: 3 }, () => ({ x: 0, z: 0, jump: false }), 200); assert.ok(Math.hypot(c.b.x, c.b.z - 3) > 1.3 && c.b.grounded, 'üstünde takılı kalmaz');
  const zone = (g) => run([box, { type: 'grav', x: 0, y: 5, z: 0, w: 60, h: 20, d: 60, g }], { x: 0, y: 0.05, z: 0 }, (i) => ({ x: 0, z: 0, jump: i === 10 }), 200).top;
  assert.ok(zone(10) > 4.5 && zone(46) < 1.3, `${zone(10)} ${zone(46)}`);
});

const N = Number(process.env.MAC) || 1;
for (const id of (process.env.HARITA || 'varil bomba').split(' ')) test(`${id}: yalnızca botlarla maç biter`, async (tc) => {
  const notes = [];
  for (let k = 0; k < N; k++) {
    const g = await setup(id, [10, 5, 3, 16, 12][k % 5], { bots: true, seed: 11 + k * 977 }), { room, clock } = g;
    room.start(g.ps[0].id);
    for (let i = 0; i < 9000 && room.state !== 'FINISHED'; i++) { clock.t += 17; g.brain.step(); if (i % 3 === 0) room.tick(); }
    assert.equal(room.state, 'FINISHED'); assert.ok(room.winner, 'kazanan yok');
    const { startedAt, endedAt } = g.races[0], outs = g.ps.filter((p) => p.out);
    notes.push(`${g.ps.length}k ${Math.round((endedAt - startedAt) / 1000)}sn e${outs.length} [${outs.map((p) => Math.round(p.out.at / 1000)).sort((x, y) => x - y)}] f${g.ps.reduce((s, p) => s + p.fixes, 0)} geçiş${g.log.filter((l) => l.d.k === 'tail').length}`);
    g.brain.receive({ code: 'A', close: true });
  }
  tc.diagnostic(`${id}: ${notes.join(', ')}`);
});
