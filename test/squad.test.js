const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { group } = require('../server/squads');

/** n kişilik takım şovu. party: [[sıra, ...], ...] aynı gruptaki oyuncular. */
async function setup({ n = 0, squad = 2, seed = 1, party = [], quick = false, cfg = null } = {}) {
  const S = {
    ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
    ...(await import('../shared/obstacles.js')), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')),
  };
  if (cfg) S.cfg = cfg;
  const clock = { t: 1e6 }, races = [];
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const of = new Map(); party.forEach((g) => { const o = {}; for (const i of g) of.set(i + 1, o); });
  const m = new RoomManager({ S, now: () => clock.t, random, onRace: (r, race) => races.push(race), partyOf: (uid) => of.get(uid) || null, makeOut: () => ({ room() {}, player() {}, kick() {} }) });
  const room = m.create({ quick, squad });
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } };
  const until = (...st) => { for (let i = 0; !st.includes(room.state); i += 50) { assert.ok(i < 300000, `${st} beklenirken ${room.state}`); wait(50); } };
  const ps = Array.from({ length: n }, (_, i) => room.add(m.profile({ color: 1 }, { id: i + 1, nick: 'P' + i, tag: '0001', level: 1, look: null })));
  const finish = (p) => { p.cp = room.map.checkpoints.length; p.active = true; p.finish = clock.t - room.startAt; clock.t += 7; };
  const fall = (p) => { p.active = true; clock.t += 5; room.eliminate(p, 'fall'); };
  return { S, m, room, clock, races, wait, until, ps, finish, fall, random };
}
/** Turu, verilen sıranın önce bitirmesiyle ya da sondakilerin düşmesiyle oynar. */
function play(x, order) {
  const { room, finish, fall, wait } = x, k = room.round;
  const on = () => room.state === 'RACING' && room.round === k;
  if (room.map.team) { room.endsAt = 0; if (room.teams) { room.teams.golden = true; room.teams.score = [1, 0]; } wait(50); }
  else if (room.map.keep || room.map.flying) { finish(order[0]); wait(50); }
  else if (room.map.tails) { for (const p of order) p.active = true; room.endsAt = 0; wait(50); }
  else if (room.map.arena) for (const p of [...order].reverse()) { if (!on()) break; fall(p); wait(50); }
  else for (const p of order) { if (!on()) break; finish(p); wait(50); }
  assert.ok(!on(), room.map.id + ' bitmedi');
}

test('takımlar: boy, denge, grup bölünmesi, botlar en sona', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const size of [2, 4]) for (let n = size + 1; n <= 20; n++) for (let bots = 0; bots <= n; bots += 3) for (const g of [0, 2, 3, 5, 6]) {
    const list = Array.from({ length: n }, (_, i) => ({ i, bot: i >= n - bots })), hum = n - bots, grp = Math.min(g, hum);
    const out = group(list, size, (p) => (p.i < grp ? 'g' : null), rnd), count = {};
    assert.equal(out.size, n);
    for (const v of out.values()) count[v] = (count[v] || 0) + 1;
    assert.equal(Object.keys(count).length, Math.ceil(n / size), `n=${n} boy=${size} grup=${grp}`);
    assert.ok(Object.values(count).every((c) => c <= size));
    const mine = new Set(list.slice(0, grp).map((p) => out.get(p)));
    if (grp && grp <= size) assert.equal(mine.size, 1, `grup tek takım n=${n} boy=${size} grup=${grp} bot=${bots}`);
    if (grp > size && n % size === 0) assert.equal(mine.size, Math.ceil(grp / size), `büyük grup n=${n} boy=${size} grup=${grp}`);
  }
  const two = Array.from({ length: 10 }, (_, i) => ({ bot: i > 1 })), o = group(two, 2);
  assert.equal(o.get(two[0]), o.get(two[1]), 'yalnız gelen iki insan eşleşir');
});

test('şov planı ve lobideki yuva sayıları tutar', async () => {
  const { S } = await setup();
  for (const size of [2, 4]) for (let n = size + 1; n <= 20; n++) {
    const units = Math.ceil(n / size), p = S.planShow(n, null, units);
    assert.equal(p.at(-1).kind, 'final'); assert.equal(p.at(-1).quota, 1);
    let alive = units; const played = [];
    for (let i = 0; i < p.length; i++) if (i === 0 || i === p.length - 1 || p[i].quota < alive) { played.push(i); alive = Math.min(alive, p[i].quota); }
    const need = (k) => n >= S.slotNeed(k, size);
    assert.equal(played.some((i) => p[i].kind === 'survival'), need('survival'), `hayatta kalma n=${n} boy=${size}`);
    assert.equal(p.filter((r, i) => r.kind === 'race' && played.includes(i)).length > 1, need('race2'), `ikinci yarış n=${n} boy=${size}`);
  }
});

for (const squad of [2, 4]) test(`${squad} kişilik takımlar: 3-20 oyuncuyla baştan sona`, async () => {
  for (let n = squad + 1; n <= 20; n++) for (const seed of [3, 11, 77]) {
    const x = await setup({ n, squad, seed: seed * n }), { room } = x;
    assert.equal(room.start(room.hostId), null);
    let left = room.squads.count, guard = 0;
    while (room.state !== 'FINISHED') {
      assert.ok(guard++ < 6);
      x.until('RACING');
      const before = new Set(room.alive.map((p) => p.squad)), alive = room.alive;
      play(x, [...room.racers].sort(() => x.random() - 0.5));
      if (room.state === 'FINISHED') break;
      assert.equal(room.state, 'ROUND_END');
      const now = new Set(room.alive.map((p) => p.squad));
      assert.ok(now.size < before.size || before.size <= 2, `${room.map.id}: takım elenir`);
      for (const p of alive) assert.equal(p.alive, now.has(p.squad), 'takım birlikte geçer ya da elenir');
      left = now.size; x.until('RACING', 'FINISHED');
    }
    const w = room.players.get(room.winner), last = x.races.at(-1), won = last.rows.filter((r) => r.won);
    assert.ok(w && last.final);
    assert.deepEqual(new Set(won.map((r) => r.pid)), new Set(x.ps.filter((p) => p.squad === w.squad).map((p) => p.id)), 'kazanan takımın herkesi');
    assert.ok(won.every((r) => r.place === 1) && last.rows.every((r) => r.won || r.place > 1));
    assert.equal(x.races.flatMap((r) => r.rows).filter((r) => r.won).length, won.length, 'kişi başı bir taç');
    assert.equal(new Set(x.races.map((r) => r.raceId)).size, x.races.length);
    assert.deepEqual(new Set(room.results.map((r) => r.id)), new Set(x.ps.map((p) => p.id)), 'podyumda herkes var');
    assert.equal(room.results[0].squad, w.squad);
    assert.equal(left > 0, true);
    x.until('LOBBY'); assert.ok(x.ps.every((p) => p.squad === null) && room.squads === null);
  }
});

test('grup aynı takımda, büyük grup ikiye bölünür; takım haritasında aynı tarafta', async () => {
  const x = await setup({ n: 16, squad: 4, party: [[0, 5, 9], [1, 2, 3, 4, 6, 7]] }), { room, ps } = x;
  room.start(room.hostId);
  assert.equal(new Set([0, 5, 9].map((i) => ps[i].squad)).size, 1);
  assert.equal(new Set([1, 2, 3, 4, 6, 7].map((i) => ps[i].squad)).size, 2);
  const { Teams } = require('../server/teams');
  for (let i = 0; i < 20; i++) {
    for (const p of ps) p.want = null;
    new Teams(room).form(ps);
    assert.equal(ps.filter((p) => p.team).length, 8);
    for (const s of new Set(ps.map((p) => p.squad))) assert.equal(new Set(ps.filter((p) => p.squad === s).map((p) => p.team)).size, 1);
  }
  assert.ok(room.enoughForTeams); for (const p of ps) if (p.squad === 0) p.alive = false;
  assert.ok(!room.enoughForTeams, 'üç dörtlü iki eşit tarafa bölünemez');
});

test('elenen arkadaş sonraki tura döner, geçen turdaki sıra kişiseldir', async () => {
  const x = await setup({ n: 8, squad: 2, seed: 5 }), { room } = x;
  room.start(room.hostId); x.until('RACING');
  assert.equal(room.quota, 3);
  const [a] = room.racers, mate = room.racers.find((p) => p !== a && p.squad === a.squad);
  x.fall(mate);
  assert.equal(mate.racer, false);
  x.finish(a); x.wait(50); assert.equal(room.state, 'RACING', 'bir takım yetmez');
  for (const s of new Set(room.racers.map((p) => p.squad))) if (room.state === 'RACING' && s !== a.squad) { x.finish(room.racers.find((p) => p.squad === s)); x.wait(50); }
  assert.equal(room.state, 'ROUND_END');
  assert.ok(mate.alive && mate.out === null);
  const row = x.races[0].rows.find((r) => r.pid === mate.id);
  assert.ok(row.qualified && !row.won && row.place > 1);
  assert.equal(x.races[0].rows.find((r) => r.pid === a.id).place, 1);
  x.until('RACING'); assert.ok(mate.racer);
});

test('çıkan üye taç almaz, takım eksik devam eder; son takım tacı alır', async () => {
  const x = await setup({ n: 4, squad: 2, seed: 9 }), { room, m, ps } = x;
  room.start(room.hostId); x.until('RACING');
  play(x, [...room.racers]); x.until('RACING');
  const s = ps[0].squad, mine = ps.filter((p) => p.squad === s), other = ps.filter((p) => p.squad !== s);
  m.leave(room, mine[1].id); x.wait(100);
  assert.equal(room.state, 'RACING', 'eksik takım sürer');
  for (const p of other) m.leave(room, p.id);
  x.until('FINISHED');
  const last = x.races.at(-1);
  assert.deepEqual(last.rows.filter((r) => r.won).map((r) => r.pid), [mine[0].id]);
  assert.equal(mine[0].wins, 1);
});

test('turlar arasında rakipler çıkarsa kalan takımın herkesi kazanır', async () => {
  const x = await setup({ n: 6, squad: 2, seed: 4 }), { room, m, ps } = x;
  room.start(room.hostId); x.until('RACING');
  play(x, [...room.racers]); assert.equal(room.state, 'ROUND_END');
  const s = room.alive[0].squad;
  for (const p of ps) if (p.squad !== s) m.leave(room, p.id);
  x.until('FINISHED');
  const won = x.races.at(-1).rows.filter((r) => r.won);
  assert.equal(won.length, 2); assert.ok(won.every((r) => r.place === 1));
});

test('takım arkadaşı itilmez, tutulmaz, çarpılmaz', async () => {
  const x = await setup({ n: 6, squad: 2 }), { room } = x;
  room.start(room.hostId); x.until('RACING');
  const [a] = room.racers, mate = room.racers.find((p) => p !== a && p.squad === a.squad), foe = room.racers.find((p) => p.squad !== a.squad);
  assert.ok(room.mates(a, mate) && !room.mates(a, foe));
  for (const p of room.racers) if (p !== a && p !== mate) p.x = 99;
  Object.assign(mate, { x: a.x, y: a.y, z: a.z + 1, shield: 0, freeAt: 0 }); a.ry = 0;
  room.contact.grab(a.id, true); assert.equal(a.grip, null);
  Object.assign(foe, { x: a.x, y: a.y, z: a.z + 1, shield: 0, freeAt: 0 });
  room.contact.grab(a.id, false); room.contact.grab(a.id, true); assert.equal(a.grip?.to, foe.id);
});

test('ayar, eşleşme ve sınırlar', async () => {
  const cfg = { squads: { duo: true, quad: false }, mapsOff: [], twists: { on: true, off: [] } };
  const x = await setup({ n: 2, squad: 2, cfg }), { room, m, S } = x;
  assert.match(room.start(room.hostId), /en az iki takım/);
  assert.match(room.setOption(room.hostId, { key: 'squad', value: 4 }), /kapalı/);
  assert.ok(room.setOption(room.hostId, { key: 'squad', value: 3 }));
  assert.equal(room.setOption(room.hostId, { key: 'squad', value: 1 }) ?? null, null);
  assert.equal(room.start(room.hostId), null); assert.equal(room.squads, null);
  const one = m.findQuick(), duo = m.findQuick({ squad: 2 });
  assert.notEqual(one, duo); assert.deepEqual([one.squadSize, duo.squadSize, m.findQuick({ squad: 4 }).squadSize, m.findQuick({ squad: 'x' }).squadSize], [1, 2, 1, 1]);
  duo.add(m.profile({ name: 'A' })); one.add(m.profile({ name: 'B' }));
  assert.equal(m.findQuick({ squad: 2 }), duo); assert.equal(m.findQuick(), one);
  S.cfg = { ...cfg, squads: { duo: false, quad: false } }; duo.checkMaps();
  assert.equal(duo.squadSize, 1, 'kapanınca lobi teke döner');
  assert.equal(m.create({ comp: { key: 'r', kind: 'ranked' }, quick: true, squad: 2 }).squadSize, 1);
});
