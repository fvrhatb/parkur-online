// Oda sahibi, oda türleri, harita seçimi, oylama ve tek harita modu.
const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { Rewards } = require('../server/rewards');

async function setup({ n = 0, open = true, off = [], seed = 7 } = {}) {
  const S = {
    ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
    ...(await import('../shared/obstacles.js')), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')), ...(await import('../shared/progression.js')), ...(await import('../shared/cosmetics.js')),
  };
  S.cfg = { ...S.defaultConfig(), mapsOff: off };
  const clock = { t: 1e6 }, sent = [], races = [], rooms = new Map();
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const m = new RoomManager({
    S, now: () => clock.t, random, onRace: (r, race) => races.push(race),
    makeOut: (code) => ({ room: (ev, d) => sent.push({ ev, d }), player: (id, ev, d) => sent.push({ id, ev, d }), kick: (id, msg) => { sent.push({ id, ev: 'kick', msg }); m.leave(m.rooms.get(code), id); } }),
  });
  const make = (o) => m.create(o);
  const join = (room, name, key = name) => room.add({ ...m.profile({ name, color: 1 }), key });
  const room = make({ open }), ps = Array.from({ length: n }, (_, i) => join(room, 'P' + i));
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } };
  const until = (state, r = room, max = 400000) => { for (let i = 0; r.state !== state; i += 50) { assert.ok(i < max, `${state} beklenirken ${r.state}`); wait(50); } };
  const opt = (p, key, value, r = room) => r.setOption(p.id, { key, value });
  const pick = (p, slot, map) => opt(p, 'pick', { slot, map });
  const finish = (p, r = room) => { p.cp = r.map.checkpoints.length; Object.assign(p, { x: 0, y: 5, z: r.map.finishZ - 0.2, budget: 25 }); const y = 1 + Math.max(0, ...r.map.checkpoints.map((c) => c.y)); r.move(p.id, [0, y, r.map.finishZ + 0.2, 0, 9]); assert.ok(p.finish !== null, r.map.id); };
  const fall = (p, r = room) => r.move(p.id, [p.x, r.map.outY - 1, p.z, 0, 9]);
  return { S, m, room, ps, sent, races, clock, make, join, wait, until, opt, pick, finish, fall };
}

test('yetki: yalnızca sahip, yalnızca lobide; bozuk veri yok sayılır', async () => {
  const g = await setup({ n: 3 }), { room } = g, [a, b, c] = g.ps;
  assert.equal(room.hostId, a.id);
  const all = (id) => [room.setOption(id, { key: 'open', value: false }), room.setOption(id, { key: 'pick', value: { slot: 'race', map: 'seker' } }), room.kick(id, c.id), room.giveHost(id, c.id), room.start(id)];
  for (const id of [b.id, 999, undefined, 0]) assert.ok(all(id).every((e) => typeof e === 'string'));
  assert.equal(room.open, true); assert.equal(room.hostId, a.id); assert.equal(room.players.size, 3); assert.equal(room.state, 'LOBBY');
  const before = JSON.stringify(room.view());
  for (const o of [null, 'x', 5, {}, { key: 'max', value: 1 }, { key: 'max', value: 21 }, { key: 'max', value: '5' }, { key: 'open', value: 1 }, { key: 'mode', value: 'x' }, { key: 'pick' }, { key: 'pick', value: { slot: '__proto__', map: 'seker' } }, { key: 'pick', value: { slot: 'race', map: {} } }, { key: 'pick', value: { slot: 'race', map: 'petek' } }, { key: 'pick', value: { slot: 'final', map: 'vote' } }]) assert.equal(typeof room.setOption(a.id, o), 'string', JSON.stringify(o));
  assert.equal(typeof g.opt(a, 'max', 2), 'string', 'odadakinden az olamaz');
  assert.equal(typeof room.kick(a.id, a.id), 'string'); assert.equal(typeof room.kick(a.id, '__proto__'), 'string'); assert.equal(typeof room.giveHost(a.id, 99), 'string');
  room.vote(b.id, 'seker'); room.vote(b.id, null);
  assert.equal(JSON.stringify(room.view()), before);
  for (const p of g.ps) room.setReady(p.id, true);
  g.wait(3000); assert.equal(room.state, 'LOBBY', 'herkes hazır olsa da sahip başlatır');
  assert.equal(room.start(a.id), null); assert.equal(room.state, 'COUNTDOWN');
  assert.ok(all(a.id).every((e) => typeof e === 'string'));
  g.until('RACING'); assert.ok(all(a.id).every((e) => typeof e === 'string')); assert.equal(room.players.size, 3);
});

test('sahiplik: ayrılınca en eskiye, devredince seçilene geçer; atılan dönemez', async () => {
  const g = await setup({ n: 4 }), { room } = g, [a, b, c, d] = g.ps;
  assert.equal(room.giveHost(a.id, c.id), null); assert.equal(room.hostId, c.id);
  g.m.leave(room, c.id); assert.equal(room.hostId, a.id);
  assert.equal(room.kick(a.id, d.id), null);
  assert.ok(!room.players.has(d.id)); assert.ok(g.sent.some((x) => x.ev === 'kick' && x.id === d.id));
  assert.equal(g.join(room, 'P3'), null);
  assert.notEqual(g.m.findQuick({ key: 'P3' }), room); assert.equal(g.m.findQuick({ key: 'yeni' }), room);
  room.start(a.id); g.until('RACING'); g.m.leave(room, a.id);
  assert.equal(room.hostId, b.id, 'oyun sürerken de geçer');
});

test('dalan sahip: 45 saniyede uyarı, 60 saniyede devir; hareket eden ve yalnız olan etkilenmez', async () => {
  const g = await setup({ n: 1 }), { room } = g, a = g.ps[0];
  g.wait(120000); assert.equal(room.hostId, a.id);
  const b = g.join(room, 'B'), c = g.join(room, 'C');
  const warns = (p) => g.sent.filter((x) => x.ev === 'idle' && x.id === p.id);
  g.wait(44000); assert.equal(warns(a).length, 0);
  g.wait(2000); assert.equal(warns(a).length, 1); assert.equal(warns(a)[0].d.host, true);
  room.move(a.id, [a.x, 0, a.z, 0, 9]); assert.equal(warns(a)[1].d.left, 0);
  g.wait(59000); assert.equal(room.hostId, a.id);
  g.wait(2000); assert.equal(room.hostId, b.id);
  g.wait(61000); assert.equal(room.hostId, c.id, 'sırayla döner');
  g.wait(30000); room.touch(c.id); g.wait(50000); assert.equal(room.hostId, c.id);
});

test('hızlı oyna sırası ve açık odalar listesi', async () => {
  const g = await setup({ n: 1 }), { m, room } = g, a = g.ps[0];
  const sys = g.make({ quick: true }); g.join(sys, 'S1'); g.join(sys, 'S2');
  const priv = g.make(); g.join(priv, 'G');
  assert.equal(m.findQuick(), room, 'herkese açık oda sistem odasından önce gelir');
  assert.equal(m.findQuick({ not: room }), sys);
  assert.deepEqual(m.listOpen().map((r) => r.code), [room.code]);
  assert.equal(m.listOpen()[0].host, 'P0');
  g.opt(a, 'mode', 'single'); assert.equal(m.findQuick(), sys);
  g.opt(a, 'mode', 'show'); g.opt(a, 'open', false);
  assert.equal(m.findQuick(), sys); assert.equal(m.listOpen().length, 0);
  g.opt(a, 'open', true); g.opt(a, 'max', 2); g.join(room, 'B');
  assert.equal(g.join(room, 'fazla'), null); assert.equal(m.findQuick(), sys, 'dolu oda atlanır');
  g.opt(a, 'max', 5); room.start(a.id); assert.equal(m.findQuick(), sys, 'süren oda atlanır');
  assert.equal(m.listOpen()[0].running, true);
  const late = g.join(room, 'geç'); assert.equal(late.alive, false, 'süren odaya izleyici girer');
  for (const p of [...sys.players.values()]) m.leave(sys, p.id);
  const fresh = m.findQuick(); assert.ok(fresh.quick && fresh !== sys && fresh !== priv); assert.equal(fresh.hostId, 0, 'boş odanın sahibi yok');
});

test('tek başına deneme: herkese açık odaya biri gelince lobiye dönülür, özel odada sürer', async () => {
  const g = await setup({ n: 1 }); g.room.start(g.ps[0].id); g.until('RACING');
  assert.equal(g.room.practice, true); assert.equal(g.m.findQuick(), g.room);
  g.join(g.room, 'B'); assert.equal(g.room.state, 'LOBBY'); g.wait(20000); assert.equal(g.room.state, 'LOBBY', 'kendiliğinden başlamaz');
  const h = await setup({ n: 1, open: false }); h.room.start(h.ps[0].id); h.until('RACING');
  assert.equal(h.join(h.room, 'B').racer, false); assert.equal(h.room.state, 'RACING');
});

for (const n of [2, 5, 10]) test(`${n} kişilik şovda seçilen haritalar gelir`, async () => {
  const g = await setup({ n, seed: n }), { room } = g, a = g.ps[0], want = { race: 'balcik', survival: 'esles', race2: 'seker', final: 'zirve' };
  for (const [s, id] of Object.entries(want)) assert.equal(g.pick(a, s, id), null);
  assert.equal(room.map.id, 'balcik', 'lobide de seçilen harita görünür');
  assert.equal(typeof g.pick(a, 'race', 'seker'), 'string', 'aynı yarış iki yere konamaz');
  room.start(a.id);
  const seen = [], plan = g.S.planShow(n);
  for (const stage of plan) {
    g.until('RACING'); seen.push(room.map.id);
    if (room.map.arena) while (room.state === 'RACING') { g.fall(room.racers[0]); g.wait(50); }
    else { for (const p of room.racers.slice(0, stage.quota)) g.finish(p); g.wait(50); }
  }
  assert.deepEqual(seen, plan.map((r, i) => want[g.S.slotOf(i, r.kind)]));
  assert.ok(g.races.every((r) => !r.single)); assert.equal(g.races.flatMap((r) => r.rows).filter((r) => r.won).length, 1);
  for (const p of room.players.values()) p.ready = true;
  g.until('LOBBY');
  assert.equal(room.opts.picks.final, 'zirve', 'ayarlar korunur'); assert.ok([...room.players.values()].every((p) => !p.ready));
});

test('rastgele ilk tur, ikinci yarışa seçilen haritayı kapmaz', async () => {
  const g = await setup({ n: 2 });
  for (let i = 0; i < 60; i++) {
    g.pick(g.ps[0], 'race2', null); g.pick(g.ps[0], 'race2', g.room.map.id);
    assert.notEqual(g.room.map.id, g.room.opts.picks.race2);
    g.pick(g.ps[0], 'race', 'gece'); if (g.room.opts.picks.race === 'gece') g.pick(g.ps[0], 'race', null);
  }
});

test('oylama: çoğunluk kazanır, oy değişir, çıkanın oyu düşer, eşitlik ve sıfır oy adaylardan gelir', async () => {
  const g = await setup({ n: 4 }), { room } = g, [a, b, c, d] = g.ps;
  g.pick(a, 'race', 'vote');
  const [x, y, z] = room.candidates, start = () => { room.start(a.id); return room.map.id; };
  assert.equal(new Set([x, y, z]).size, 3); assert.ok(room.candidates.every((id) => g.S.MAPS.find((m) => m.id === id).kind === 'race'));
  assert.equal(typeof g.pick(a, 'race2', y), 'string', 'aday ikinci yarışa konamaz');
  const old = room.candidates; g.opt(a, 'open', false); g.pick(a, 'final', 'petek'); g.join(room, 'E'); assert.equal(room.candidates, old, 'adaylar değişmez');
  room.vote(a.id, x); room.vote(a.id, y); room.vote(b.id, y); room.vote(c.id, z); room.vote(d.id, 'petek');
  assert.equal(room.view().players.filter((p) => p.vote === y).length, 2); assert.equal(room.votes.size, 3);
  g.m.leave(room, b.id); room.vote(d.id, z);
  assert.equal(start(), z); assert.equal(room.used.length, 1);
  const seen = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const h = await setup({ n: 2, seed: seed * 977 }); h.pick(h.ps[0], 'race', 'vote');
    const q = h.room.candidates; if (seed % 2) { h.room.vote(h.ps[0].id, q[0]); h.room.vote(h.ps[1].id, q[1]); }
    h.room.start(h.ps[0].id); const i = q.indexOf(h.room.map.id);
    assert.ok(seed % 2 ? i === 0 || i === 1 : i >= 0); seen.add(i);
  }
  assert.equal(seen.size, 3);
});

test('kapatılan harita seçilemez, seçiliyken kapanırsa rastgeleye döner', async () => {
  const g = await setup({ n: 2, off: ['gece'] }), { room, S } = g, a = g.ps[0];
  assert.equal(typeof g.pick(a, 'race', 'gece'), 'string');
  g.pick(a, 'race', 'kapi'); g.pick(a, 'final', 'petek');
  S.cfg = { ...S.cfg, mapsOff: ['kapi', 'petek'] }; g.wait(50);
  assert.equal(room.opts.picks.race, null); assert.equal(room.opts.picks.final, null); assert.notEqual(room.map.id, 'kapi');
  g.pick(a, 'race', 'vote'); S.cfg = { ...S.cfg, mapsOff: [room.candidates[0]] }; g.wait(50);
  assert.ok(!room.candidates.includes(S.cfg.mapsOff[0])); assert.equal(room.candidates.length, 3);
  S.cfg = { ...S.cfg, mapsOff: S.MAPS.filter((m) => m.kind === 'race' && m.id !== 'seker').map((m) => m.id) }; g.wait(50);
  g.pick(a, 'race', null); g.pick(a, 'race2', 'seker'); g.pick(a, 'race', 'vote');
  assert.deepEqual(room.candidates, ['seker']); room.start(a.id); assert.equal(room.map.id, 'seker');
});

test('tek harita: 20 harita da 1 ve 4 kişiyle başlayıp biter', async () => {
  const { S } = await setup();
  for (const map of S.MAPS) for (const n of [1, 4]) {
    const g = await setup({ n, seed: 11 }), { room } = g, a = g.ps[0], say = `${map.id} ${n}`;
    g.opt(a, 'mode', 'single'); assert.equal(g.pick(a, 'single', map.id), null, say); assert.equal(room.map.id, map.id);
    room.start(a.id); g.until('RACING');
    if (map.timed) for (const [i, p] of room.racers.entries()) { assert.equal(room.state, 'RACING', say + ' herkes bitirene kadar sürer'); g.finish(p); g.wait(50); assert.equal(room.state, i === n - 1 ? 'FINISHED' : 'RACING', say); }
    else if (map.respawn) { while (room.state === 'RACING') { g.fall(room.racers[0]); for (const p of room.racers) p.lastAt = g.clock.t; g.wait(50); } }
    else while (room.state === 'RACING') { g.fall(room.racers[0]); g.wait(50); }
    assert.equal(room.state, 'FINISHED', say);
    assert.equal(g.races.length, 1); assert.equal(g.races[0].single, true);
    assert.equal(room.winner, n === 1 ? 0 : map.respawn ? room.results[0].id : g.ps[map.timed ? 0 : 3].id, say);
    g.until('LOBBY'); assert.equal(room.single, true); assert.equal(room.map.id, map.id);
  }
});

test('tek harita: süre dolunca biter, son kalan da parkuru bitirebilir', async () => {
  const g = await setup({ n: 3 }), { room } = g, [a, b, c] = g.ps;
  g.opt(a, 'mode', 'single'); g.pick(a, 'single', 'seker'); room.start(a.id); g.until('RACING');
  g.m.leave(room, b.id); g.m.leave(room, c.id); g.wait(500); assert.equal(room.state, 'RACING');
  g.finish(a); g.wait(50); assert.equal(room.state, 'FINISHED');
  const h = await setup({ n: 2 }); h.opt(h.ps[0], 'mode', 'single'); h.pick(h.ps[0], 'single', 'zirve'); h.room.start(h.ps[0].id); h.until('RACING');
  h.finish(h.ps[1]); while (h.room.state === 'RACING') { h.room.act(h.ps[0]); h.wait(1000); }
  assert.equal(h.room.winner, h.ps[1].id); assert.equal(h.room.results[1].time, null);
});

test('tek harita oylaması ve rastgelesi her türden gelir', async () => {
  const kinds = new Set(), voted = new Set();
  for (let seed = 1; seed < 60; seed++) {
    const g = await setup({ n: 2, seed: seed * 1009 }); g.opt(g.ps[0], 'mode', 'single'); kinds.add(g.room.map.kind);
    g.pick(g.ps[0], 'single', 'vote'); for (const id of g.room.candidates) voted.add(id);
  }
  assert.equal(kinds.size, 4); assert.equal(voted.size, 31);
});

test('tek haritada ödül uygunluğu yok', async () => {
  const { S } = await setup(), calls = [], r = new Rewards({ S });
  r.settleOne = async (race, row, map, eligible) => { calls.push(eligible); return { eligible }; };
  const rows = [1, 2, 3].map((u, i) => ({ pid: u, userId: u, place: i + 1, time: 90000 + i, qualified: true, won: !i, active: true, pushes: 0, doors: 0 }));
  const race = { raceId: 'x', mapId: 'seker', kind: 'race', timed: true, final: true, practice: false, startedAt: 1, endedAt: 2, cfg: S.cfg, entrants: 3, memberCount: 3, rows };
  await r.settle({ ...race, single: true }, () => {}); await r.settle({ ...race, single: false }, () => {});
  assert.deepEqual(calls, [false, false, false, true, true, true]);
});

test('sürpriz ayarı: kapalı, bazen, her tur; panelden kapanınca hiç gelmez', async () => {
  const g = await setup({ n: 2, seed: 5 }), { room, S } = g, a = g.ps[0];
  assert.equal(room.view().twists, 'some'); assert.equal(room.view().twist, null, 'ilk tur sade');
  assert.equal(room.setOption(a.id, { key: 'twist', value: 'hepsi' }), 'Geçersiz ayar.');
  assert.ok(room.setOption(g.ps[1].id, { key: 'twist', value: 'all' }));
  assert.equal(room.setOption(a.id, { key: 'twist', value: 'all' }), null);
  assert.ok(room.view().twist && room.map.twist === room.view().twist);
  room.setOption(a.id, { key: 'pick', value: { slot: 'final', map: 'petek' } });
  room.startShow(); assert.ok(room.map.twist);
  room.nextStage(); assert.equal(room.map.id, 'petek'); assert.equal(room.map.twist, 'gece');
  room.enterLobby(); room.setOption(a.id, { key: 'twist', value: 'off' }); assert.equal(room.map.twist || null, null);
  room.setOption(a.id, { key: 'twist', value: 'all' });
  const old = S.cfg; S.cfg = { ...S.defaultConfig(), twists: { on: false } }; room.S.cfg = S.cfg; room.checkMaps();
  assert.equal(room.view().twist, null); assert.equal(room.view().twists, null); assert.ok(room.setOption(a.id, { key: 'twist', value: 'some' }));
  S.cfg = old;
});
