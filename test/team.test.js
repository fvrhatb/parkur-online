// Takım oyunları: takım kurma, gol, yumurta, kuyruk, beraberlik ve yalnızca botlarla tam maç.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { split } = require('../server/teams');
const { load } = require('./helper');
const { rig } = require('../server/botWorker');

async function setup(id, n, { bots = false, partyOf } = {}) {
  const S = await load(), clock = { t: 1e6 }, log = [], races = [];
  let brain = null;
  const out = { room: (ev, d) => { log.push({ ev, d }); brain?.receive({ code: 'A', ev, d }); }, player: (pid, ev, d) => { log.push({ pid, ev, d }); brain?.receive({ code: 'A', id: pid, ev, d }); }, kick() {} };
  const room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, partyOf, onRace: (r, x) => races.push(x) });
  if (bots) brain = await rig(() => clock.t, ({ id: pid, act, args }) => { if (room.players.has(pid)) (room[act] ? room[act](pid, ...args) : room.contact[act](pid, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => {
    const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: partyOf ? { id: i + 1 } : null });
    if (bots) brain.receive({ code: 'A', join: p.id, skill: i % 3 });
    return p;
  });
  room.setOption(ps[0].id, { key: 'mode', value: 'single' });
  assert.equal(room.setOption(ps[0].id, { key: 'pick', value: { slot: 'single', map: id } }), null);
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; for (const p of room.racers) p.lastAt = clock.t; room.tick(); } };
  /** Yavaşça yürütür; sunucunun hız denetimine takılmaz. */
  const put = (p, x, z, y = 0) => { Object.assign(p, { x, y, z, seen: null }); };
  return { S, clock, log, races, room, ps, wait, put, brain, go() { room.start(ps[0].id); wait(S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING'); } };
}

test('takımlar: sayılar eşit, grup bir arada, istek korunur', () => {
  for (let n = 2; n <= 20; n++) for (let k = 0; k < 20; k++) {
    const list = Array.from({ length: n }, (_, i) => ({ i, bot: i > 12 })), s = split(list, (p) => (p.i < 3 ? 'g' : null));
    const a = [...s.values()].filter((t) => t === 0).length;
    assert.equal(s.size, n); assert.ok(Math.abs(n - 2 * a) <= 1, `${n}: ${a}`);
    if (n >= 5) assert.equal(new Set(list.slice(0, 3).map((p) => s.get(p))).size, 1, 'grup ayrılmaz');
  }
  const l = [{ want: 1 }, { want: 1 }, {}, {}, { want: 0 }], s = split(l);
  assert.deepEqual([s.get(l[0]), s.get(l[1]), s.get(l[4])], [1, 1, 0]);
});

test('Dev Top: itilen top gol olur, takım kazanır, arkadaş itilemez', async () => {
  const g = await setup('devtop', 5), { room, ps } = g;
  g.go();
  const T = room.teams, small = T.size[0] < T.size[1] ? 0 : 1;
  assert.equal(T.score[small], 1, 'eksik takım bir gol önde');
  const p = ps.find((x) => x.team === 0), mate = ps.find((x) => x !== p && x.team === 0), foe = ps.find((x) => x.team === 1);
  g.put(p, 0, -9); g.put(mate, 0, -8); p.ry = 0;
  room.push(p.id); assert.ok(!g.log.some((l) => l.pid === mate.id && l.ev === 'hit'), 'arkadaş itilmez');
  room.contact.grab(p.id, true); assert.equal(p.grip, null, 'arkadaş tutulmaz'); room.contact.grab(p.id, false);
  g.put(foe, 0, -8); g.put(mate, 9, -9); g.clock.t += 2000; room.push(p.id); assert.ok(g.log.some((l) => l.pid === foe.id && l.ev === 'hit'));
  for (const x of ps) if (x !== p) g.put(x, 9.5, -14);
  const before = T.score[0], beforeSum = T.score[0] + T.score[1];
  Object.assign(T.ball, { x: 0, y: 1.5, z: 0, vx: 0, vy: 0, vz: 0 }); g.put(p, 0, -3);
  for (let i = 0; i < 200 && T.score[0] + T.score[1] === beforeSum; i++) { p.z = Math.min(16, p.z + 0.37); g.wait(50); }
  assert.equal(T.score[0], before + 1); assert.equal(p.goals, 1);
  const goal = g.log.find((l) => l.ev === 'tm' && l.d.ev?.k === 'goal'); assert.equal(goal.d.ev.id, p.id);
  assert.equal(T.ball.x, 0); g.wait(1000); assert.ok(T.ball.y > 3.9, 'gol sonrası kısa ara');
  T.score = [5, 1]; g.wait(100);
  assert.equal(room.state, 'FINISHED');
  assert.ok(room.results.filter((r) => r.passed).every((r) => r.team === 0)); assert.equal(room.results.filter((r) => r.passed).length, T.size[0]);
  assert.equal(room.winner, p.id, 'en çok katkı veren birinci'); assert.equal(g.races[0].rows[0].goals, 1);
});

test('beraberlik: altın gol, yine eşitse son dokunan takım', async () => {
  const g = await setup('devtop', 4), { room, ps } = g;
  g.go(); ps.forEach((p, i) => g.put(p, i % 2 ? 9 : -9, i < 2 ? -13 : 13));
  g.wait(90000); assert.ok(room.teams.golden); assert.equal(room.state, 'RACING');
  room.teams.last = 1; g.wait(20100);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.results[0].team, 1);
});

test('Yumurta: al, taşı, çal, itilince düşür, düşünce ortaya döner', async () => {
  const g = await setup('yumurta', 4), { room, ps } = g;
  g.go();
  const T = room.teams, a = ps.find((p) => p.team === 0), b = ps.find((p) => p.team === 1), e = T.eggs[0], N = room.map.nest;
  assert.deepEqual(T.score, [0, 0]);
  g.put(a, e.x, e.z); room.contact.grab(a.id, true); const mine = T.eggOf(a); assert.ok(mine);
  g.put(a, 0, -N.z); g.wait(50); assert.equal(mine.nest, 0); assert.equal(T.score[0], 1); assert.equal(a.eggs, 1);
  room.contact.grab(a.id, false); room.contact.grab(a.id, true); assert.equal(T.eggOf(a), null, 'kendi yuvasından alınmaz'); room.contact.grab(a.id, false);
  g.put(b, mine.x, mine.z); room.contact.grab(b.id, true); assert.equal(T.eggOf(b), mine, 'çalındı'); assert.equal(T.score[0], 0);
  g.put(a, b.x, b.z - 1); a.ry = 0; g.clock.t += 1000; room.push(a.id); assert.equal(T.eggOf(b), null, 'itilince düşer'); assert.equal(mine.nest, -1);
  assert.equal(T.take(b), false, 'hemen geri alınamaz'); g.clock.t += 800; assert.ok(T.take(b)); assert.equal(T.eggOf(b), mine);
  g.put(b, 0, 0, -20); room.move(b.id, [0, -20, 0, 0, 2]); T.drop(b); assert.ok(Math.hypot(mine.x, mine.z) < 3, 'ortaya döner');
  g.put(a, mine.x, mine.z); g.clock.t += 800; assert.ok(T.take(a)); room.remove(a.id); assert.ok(T.eggs.every((x) => !x.by), 'çıkanın yumurtası bırakılır');
});

test('Takım Kuyruğu: eşit dağıtılır, arkadaştan alınmaz, düşenin kuyruğu rakibe geçer', async () => {
  const g = await setup('takimkuyruk', 9), { room, ps } = g;
  g.go();
  const T = room.teams, c = room.contact, small = T.size[0] < T.size[1] ? 0 : 1;
  assert.equal(T.score[small], T.score[1 - small] + 1);
  const has = ps.find((p) => p.team === 0 && c.tails.has(p.id)), mate = ps.find((p) => p.team === 0 && !c.tails.has(p.id)), foe = ps.find((p) => p.team === 1 && !c.tails.has(p.id));
  ps.forEach((p, i) => g.put(p, -9 + i * 2, 12)); g.clock.t += 5000;
  g.put(has, 0, 0); g.put(mate, 0, -1); mate.ry = 0; c.grab(mate.id, true); assert.ok(c.tails.has(has.id));
  c.grab(mate.id, false); g.put(mate, 5, -5); g.put(foe, 0, -1); foe.ry = 0; c.grab(foe.id, true); assert.ok(c.tails.has(foe.id) && !c.tails.has(has.id));
  assert.equal(T.score[small === 0 ? 0 : 1], T.score[0 === small ? 0 : 1]);
  c.loseTail(foe); assert.ok([...c.tails].some((id) => room.players.get(id).team === 0) && !c.tails.has(foe.id));
  const total = T.score[0] + T.score[1]; g.wait(60000); if (room.state === 'RACING') g.wait(20100);
  assert.equal(room.state, 'FINISHED'); assert.equal(total, 5);
});

test('şovda takım turu: kazanan takım geçer, az kişiyle gelmez, yeni tur takımsızdır', async () => {
  const g = await setup('devtop', 12), { room, ps, S } = g;
  room.setOption(ps[0].id, { key: 'mode', value: 'show' });
  assert.equal(room.setOption(ps[0].id, { key: 'pick', value: { slot: 'survival', map: 'devtop' } }), null);
  g.go(); const n = room.quota;
  ps.slice(0, n).forEach((p) => { p.finish = 100; }); g.wait(S.ROUND_END_MS + 200);
  assert.equal(room.map.id, 'devtop'); assert.equal(room.racers.length, n); assert.equal(room.quota, Math.ceil(n / 2));
  g.wait(S.COUNTDOWN_MS); room.teams.score = [0, 5]; g.wait(100);
  assert.equal(room.state, 'ROUND_END'); assert.ok(room.alive.every((p) => p.team === 1)); assert.equal(room.alive.length, room.teams.size[1]);
  g.wait(S.ROUND_END_MS + 200); assert.equal(room.teams, null); assert.ok(room.view().players.every((p) => p.team === null));
  const h = await setup('devtop', 5);
  h.room.setOption(h.ps[0].id, { key: 'mode', value: 'show' }); h.room.setOption(h.ps[0].id, { key: 'pick', value: { slot: 'survival', map: 'devtop' } });
  h.go(); h.ps.slice(0, h.room.quota).forEach((p) => { p.finish = 100; }); h.wait(S.ROUND_END_MS + 200);
  assert.equal(h.room.map.kind, 'survival', 'üç kişiyle takım kurulmaz');
});

const N = Number(process.env.MAC) || 1;
for (const id of (process.env.HARITA || 'devtop yumurta takimkuyruk').split(' ')) test(`${id}: yalnızca botlarla maç biter`, async (tc) => {
  const wins = [0, 0], notes = [];
  for (let k = 0; k < N; k++) {
    const g = await setup(id, 6 + (k % 5), { bots: true }), { room, clock } = g;
    room.start(g.ps[0].id);
    for (let i = 0; i < 9000 && room.state !== 'FINISHED'; i++) { clock.t += 17; g.brain.step(); if (i % 3 === 0) room.tick(); }
    assert.equal(room.state, 'FINISHED');
    const t = g.room.results[0].team, falls = g.races[0].rows.reduce((a, r) => a + r.falls, 0);
    wins[t]++; notes.push(`${room.teams.score.join('-')}${room.teams.golden ? '*' : ''} d${falls} f${g.ps.reduce((a, p) => a + p.fixes, 0)}`);
    g.brain.receive({ code: 'A', close: true });
  }
  tc.diagnostic(`${id}: kazanan ${wins.join('/')}, skorlar ${notes.join(', ')}`);
  if (N > 5) assert.ok(wins[0] && wins[1]);
});

test('kalabalık şovda seçim yokken takım turu kendiliğinden gelir', async () => {
  const g = await setup('devtop', 12), { room, ps, S } = g; S.TEAM_CHANCE = 1;
  room.setOption(ps[0].id, { key: 'mode', value: 'show' }); g.go();
  ps.slice(0, room.quota).forEach((p) => { p.finish = 100; }); g.wait(S.ROUND_END_MS + 200);
  assert.equal(room.map.kind, 'team'); assert.equal(room.plan[1].kind, 'survival');
});
