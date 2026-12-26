const test = require('node:test');
const assert = require('node:assert');
const { RoomManager, cleanName } = require('../server/RoomManager');

/** map: bu haritaya kilitler. seed: rastgelelik tohumu. */
async function setup({ quick = false, open = false, map = null, n = 0, seed = 1 } = {}) {
  const S = {
    ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
    ...(await import('../shared/obstacles.js')), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')),
  };
  const clock = { t: 1e6 }, sent = [], races = [];
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const m = new RoomManager({
    S, now: () => clock.t, random, onRace: (r, race) => races.push(race),
    makeOut: () => ({ room: (ev, d) => sent.push({ ev, d }), player: (id, ev, d) => sent.push({ id, ev, d }), kick: (id, msg) => { sent.push({ id, ev: 'kick', msg }); m.leave(room, id); } }),
  });
  const room = m.create({ quick, open }), idx = (id) => S.MAPS.findIndex((x) => x.id === id);
  if (map) { room.forced = idx(map); room.enterLobby(); }
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } };
  const until = (state, max = 200000) => { for (let i = 0; room.state !== state; i += 50) { assert.ok(i < max, `${state} beklenirken ${room.state}`); wait(50); } };
  const join = (name = 'A', member = null) => room.add(m.profile({ name, color: 1 }, member));
  const ps = Array.from({ length: n }, (_, i) => join('P' + i));
  const start = () => { if (quick) for (const p of room.players.values()) room.setReady(p.id, true); else assert.equal(room.start(room.hostId), null); until('RACING'); };
  const yAt = (z) => { const c = room.map.checkpoints.find((k) => z + 1 >= k.z0 && z <= k.z1); return c ? c.y : 1 + Math.max(0, ...room.map.checkpoints.filter((k) => k.z0 < z).map((k) => k.y)); };
  /** Hız sınırına uyarak z'ye kadar yürütür. */
  const walk = (p, z) => { while (p.z < z) { clock.t += 50; room.move(p.id, [0, yAt(p.z), p.z + 0.5, 0, 9]); } };
  /** Mesafeyi yürümeden bitirtir. */
  const finish = (p) => { p.cp = room.map.checkpoints.length; p.active = true; p.finish = clock.t - room.startAt; clock.t += 7; };
  const fall = (p) => { clock.t += 5; if (room.map.bomb) room.eliminate(p, 'bomb'); else room.move(p.id, [p.x, -30, p.z, 0, 10]); };
  /** Hayatta kalanlar sahada tutulsun diye konum yeniler. */
  const alive = () => { for (const p of room.racers) room.move(p.id, [p.x, p.y, p.z, 0, 9]); };
  return { S, m, room, clock, sent, races, wait, until, join, start, walk, finish, fall, alive, ps, idx };
}

test('şov planı: tur ve geçen sayısı', async () => {
  const { S } = await setup(), q = (n) => S.planShow(n).map((r) => r.quota);
  assert.deepEqual([1, 2, 3, 4, 8, 20].map(q), [[0], [2, 1], [2, 1], [2, 1], [4, 2, 1], [13, 8, 5, 1]]);
  for (let n = 2; n <= 20; n++) {
    const p = S.planShow(n);
    assert.equal(p[p.length - 1].kind, 'final'); assert.equal(p[0].kind, 'race');
    for (let i = 1; i < p.length; i++) assert.ok(p[i].quota < p[i - 1].quota && p[i - 1].quota <= n, `n=${n}`);
    if (n > 2) assert.ok(p[0].quota < n);
  }
});

test('harita seçimi: tür, tekrar yok, kapalılar gelmez', async () => {
  const { S } = await setup();
  for (let i = 0; i < 300; i++) {
    const a = S.MAPS[S.pickMap(S.MAPS, { kind: 'race' })], b = S.MAPS[S.pickMap(S.MAPS, { kind: 'race', round: 2, used: [a.id] })];
    assert.ok(a.kind === 'race' && b.kind === 'race' && a !== b);
    assert.equal(S.MAPS[S.pickMap(S.MAPS, { kind: 'final', off: ['petek', 'ucantac', 'lav', 'tacikoru', 'yildiz'] })].id, 'zirve');
    assert.equal(S.MAPS[S.pickMap(S.MAPS, { kind: 'survival', off: ['cubuk', 'duvar', 'esles', 'kuyruk', 'meteor', 'bant', 'varil', 'bomba'] })].kind, 'race');
  }
  const first = Array.from({ length: 1000 }, () => S.MAPS[S.pickMap(S.MAPS, { kind: 'race' })].level);
  assert.ok(first.filter((l) => l === 1).length > 700, 'ilk tur çoğunlukla kolay');
  assert.equal(S.MAPS.length, 31);
  assert.deepEqual(['race', 'survival', 'team', 'final'].map((k) => S.MAPS.filter((x) => x.kind === k).length), [13, 8, 4, 6]);
});

for (const n of [2, 4, 8, 20]) test(`${n} kişilik şov baştan sona`, async () => {
  const g = await setup({ n, seed: n * 31 }), { room } = g, plan = g.S.planShow(n), seen = [];
  g.S.TEAM_CHANCE = 0;   // takım turu team.test.js'de denenir
  g.start();
  for (let i = 0; i < plan.length; i++) {
    g.until('RACING');
    const before = room.racers.length;
    seen.push(room.map.id);
    assert.equal(room.map.kind, plan[i].kind); assert.equal(room.stage, i);
    if (room.map.arena) { while (room.state === 'RACING') { g.fall(room.racers[room.racers.length - 1]); g.alive(); g.wait(50); } }
    else { for (const p of room.racers.slice(0, plan[i].quota)) g.finish(p); g.wait(50); }
    if (i < plan.length - 1) {
      assert.equal(room.state, 'ROUND_END'); assert.equal(room.alive.length, plan[i].quota);
      assert.ok(before >= room.alive.length);
    }
  }
  assert.equal(room.state, 'FINISHED');
  assert.equal(new Set(seen).size, seen.length, 'harita tekrar etmez');
  assert.equal(room.results.length, n, 'herkes sıralamada bir kez');
  assert.equal(new Set(room.results.map((r) => r.id)).size, n);
  assert.equal(room.results[0].id, room.winner);
  assert.equal(g.races.length, plan.length);
  assert.equal(g.races.flatMap((r) => r.rows).filter((r) => r.won).length, 1, 'tek taç');
  assert.ok(g.races.every((r) => r.entrants === n && r.showId === g.races[0].showId));
  assert.equal(new Set(g.races.map((r) => r.raceId)).size, plan.length);
  g.until('LOBBY');
  assert.ok([...room.players.values()].every((p) => p.racer && !p.alive && !p.out));
});

test('tek kişi: deneme yarışı, taç yok; biri katılınca lobi açılır', async () => {
  const g = await setup({ quick: true, n: 1 });
  g.wait(g.S.QUICK_LOBBY_MS - 200); assert.equal(g.room.state, 'LOBBY');
  g.until('RACING'); assert.equal(g.room.practice, true);
  g.finish(g.ps[0]); g.wait(50);
  assert.equal(g.room.state, 'FINISHED'); assert.equal(g.ps[0].wins, 0);
  assert.ok(g.races[0].rows.every((r) => !r.won));
  g.until('RACING');
  assert.equal(g.m.findQuick(), g.room);
  g.join('B');
  assert.equal(g.room.state, 'LOBBY'); assert.equal(g.room.endsAt - g.clock.t, g.S.JOIN_LOBBY_MS);
  g.until('RACING'); assert.equal(g.room.practice, false);
  assert.notEqual(g.m.findQuick(), g.room, 'şovu süren odaya sokulmaz');
});

test('süre dolunca: bitirenler geçer, bitiren yoksa en öndekiler', async () => {
  const g = await setup({ n: 6, map: 'seker' }); g.start();
  g.finish(g.ps[2]); g.finish(g.ps[4]);
  while (g.room.state === 'RACING') { for (const p of g.ps) if (p.finish === null) g.room.act(p); g.wait(1000); }
  assert.deepEqual(g.room.alive.map((p) => p.name).sort(), ['P2', 'P4']);
  const h = await setup({ n: 6, map: 'seker' }); h.start();
  h.ps.forEach((p, i) => { p.z = 10 + i; });
  while (h.room.state === 'RACING') { h.ps.forEach((p) => h.room.act(p)); h.wait(1000); }
  assert.deepEqual(h.room.results.map((r) => r.name), ['P5', 'P4', 'P3', 'P2', 'P1', 'P0']);
  assert.equal(h.room.alive.length, h.S.planShow(6)[0].quota);
});

test('final süresi dolarsa en öndeki kazanır', async () => {
  const g = await setup({ n: 2, map: 'zirve' }); g.start();
  g.finish(g.ps[0]); g.finish(g.ps[1]); g.wait(50); g.until('RACING');
  g.ps[1].z = 60;
  while (g.room.state === 'RACING') { g.ps.forEach((p) => g.room.act(p)); g.wait(1000); }
  assert.equal(g.room.winner, g.ps[1].id); assert.equal(g.ps[1].wins, 1);
});

test('hayatta kalma: aynı anda düşenlerde önce ulaşan elenir, kontenjan korunur', async () => {
  const g = await setup({ n: 8, map: 'cubuk' }); g.start();
  for (const p of g.ps) g.fall(p);
  assert.equal(g.room.racers.length, 4);
  g.wait(50);
  assert.equal(g.room.state, 'ROUND_END');
  assert.deepEqual(g.room.alive.map((p) => p.name), ['P4', 'P5', 'P6', 'P7']);
  assert.deepEqual(g.room.results.slice(4).map((r) => r.name), ['P3', 'P2', 'P1', 'P0']);
});

test('ayrılanlar: son kalan kazanır; ilk turda herkes çıkarsa taç yok', async () => {
  const g = await setup({ n: 4, map: 'petek' }); g.start();
  g.m.leave(g.room, g.ps[0].id); g.m.leave(g.room, g.ps[1].id); g.m.leave(g.room, g.ps[2].id); g.wait(50);
  assert.equal(g.room.state, 'LOBBY'); assert.equal(g.races.length, 0);
  const h = await setup({ n: 4, map: 'seker' }); h.start();
  h.finish(h.ps[0]); h.finish(h.ps[1]); h.wait(50);
  assert.equal(h.room.state, 'ROUND_END');
  h.m.leave(h.room, h.ps[0].id); h.wait(50);
  assert.equal(h.room.state, 'FINISHED'); assert.equal(h.room.winner, h.ps[1].id);
  assert.equal(h.races.flatMap((r) => r.rows).filter((r) => r.won).length, 1);
  const k = await setup({ n: 5, map: 'seker' }); k.start();
  k.finish(k.ps[0]); k.m.leave(k.room, k.ps[0].id);
  k.finish(k.ps[1]); k.finish(k.ps[2]); k.finish(k.ps[3]); k.wait(50);
  assert.equal(k.races[0].rows[0].pid, k.ps[0].id, 'bitirip çıkan derecesini korur');
});

test('petek: basılan kırılır, desteksiz ve sessiz kalan elenir', async () => {
  const g = await setup({ n: 3, map: 'petek' });
  g.wait(3000); assert.equal(g.room.broken.size, 0, 'lobide kırılmaz');
  g.start(); g.alive(); g.wait(50);
  assert.ok(g.room.broken.size >= 3);
  assert.ok(g.sent.some((m) => m.ev === 'tile'));
  for (let i = 0; i < 80 && g.room.state === 'RACING'; i++) { g.alive(); g.wait(50); }
  assert.equal(g.room.state, 'ROUND_END', 'kırık zeminde duran elenir');
  const h = await setup({ n: 3, map: 'cubuk' }); h.start();
  h.wait(h.S.SILENT_MS + 200);
  assert.equal(h.room.state, 'ROUND_END');
});

test('balçık değeni eler', async () => {
  const g = await setup({ n: 4, map: 'balcik' }); g.start();
  for (let i = 0; i < 60; i++) { g.clock.t += 1000; g.ps.forEach((p) => { g.room.act(p); p.lastAt = g.clock.t; }); }
  const p = g.ps[0];
  g.room.move(p.id, [p.x, 0, p.z, 0, 9]);
  assert.equal(p.out.why, 'slime'); assert.equal(p.racer, false);
});

test('boş bekleme: uyarı, düşüş, ikinci düşüşte eleme, iki turda çıkarma', async () => {
  const g = await setup({ n: 4, map: 'seker' }), [a, b, c, d] = g.ps; g.start();
  const keep = (ms, list) => { for (let i = 0; i < ms; i += 500) { list.forEach((p) => g.room.act(p)); g.wait(500); } };
  const of = (p, ev) => g.sent.filter((m) => m.ev === ev && (m.id === p.id || m.d?.id === p.id));
  g.finish(d);
  keep(10000, [b, c]);
  assert.equal(of(a, 'idle').length, 1); assert.equal(of(b, 'idle').length, 0); assert.equal(of(d, 'idle').length, 0, 'bitiren etkilenmez');
  keep(3500, [b, c]);
  assert.equal(of(a, 'fx').length, 1); assert.equal(a.racer, true);
  keep(13500, [b, c]);
  assert.equal(a.out.why, 'idle'); assert.equal(a.racer, false);
  g.finish(b); g.wait(50);
  assert.equal(g.races[0].rows.find((r) => r.pid === a.id).active, false);
  assert.equal(of(a, 'kick').length, 0); assert.ok(g.room.players.has(a.id), 'izleyici kalabilir');
  g.until('RACING'); g.finish(b); g.wait(50); g.until('LOBBY');
  assert.equal(a.afk, 1, 'izlediği tur sayılmaz');
  g.start(); keep(28000, [b, c, d]); g.finish(b); g.finish(c); g.wait(50);
  assert.equal(of(a, 'kick').length, 1); assert.ok(!g.room.players.has(a.id));
});

test('uyarıdan sonra kıpırdayan düşmez', async () => {
  const g = await setup({ n: 2, map: 'seker' }), [a, b] = g.ps; g.start();
  g.wait(10100); g.room.move(a.id, [a.x, 0, a.z, 0, 8]); g.room.act(b); g.wait(5000);
  assert.equal(a.idleFalls, 0); assert.equal(a.active, true);
  assert.ok(g.sent.some((m) => m.id === a.id && m.ev === 'idle' && m.d.left === 0));
});

test('ışınlanma ve erken çıkış reddedilir, checkpoint atlanamaz', async () => {
  const g = await setup({ n: 2, map: 'seker' }), a = g.ps[0];
  assert.equal(g.room.start(g.room.hostId), null); g.wait(2000);
  assert.equal(g.room.state, 'COUNTDOWN');
  g.room.move(a.id, [0, 0, g.room.map.gateZ + 5, 0, 1]);
  assert.ok(a.z < g.room.map.gateZ, 'bariyer kapalıyken geçilemez');
  g.until('RACING'); g.wait(2000);
  g.room.move(a.id, [0, 1, g.room.map.finishZ + 1, 0, 1]);
  assert.ok(a.z < 10); assert.equal(a.finish, null);
  assert.ok(g.sent.some((m) => m.id === a.id && m.ev === 'correct'));
  assert.equal(g.S.nextCheckpoint(g.room.map, 0, { x: 0, y: 1, z: g.room.map.checkpoints[1].z0 + 1 }), 0);
  assert.equal(g.S.hasFinished(g.room.map, 1, { x: 0, y: 5, z: g.room.map.finishZ + 1 }), false);
});

test('yürüyerek bitirilir; düşünce son checkpoint noktasına dönüş kabul edilir', async () => {
  const g = await setup({ n: 2, map: 'seker' }), [a, b] = g.ps; g.start();
  g.walk(a, g.room.map.checkpoints[0].z0 + 30);
  assert.equal(a.cp, 1);
  const s = g.S.spawnPoint(g.room.map, 1, a.slot);
  a.budget = 0;
  g.room.move(a.id, [s.x, s.y, s.z, 0, 0]);
  assert.equal(a.z, s.z);
  g.walk(b, g.room.map.finishZ + 1); assert.ok(b.finish > 0);
  g.wait(6000); g.ps[0].cp = 0;
  const l = g.S.spawnPoint(g.room.map, 0, a.slot, 30); a.budget = 0;
  g.room.move(a.id, [l.x, l.y, l.z, 0, 0]); assert.equal(a.z, l.z, 'başlangıç zemini düşünce öndeki şeride dönülür');
});

test('itme: menzil, yön ve bekleme süresi', async () => {
  const g = await setup({ n: 2 }), [a, b] = g.ps;
  const hits = () => g.sent.filter((m) => m.ev === 'hit' && m.id === b.id).length;
  g.clock.t += 5000;
  Object.assign(a, { x: 0, y: 0, z: 0, ry: 0 });
  Object.assign(b, { x: 0, y: 0, z: 6 });
  g.room.push(a.id); assert.equal(hits(), 0, 'uzak');
  g.clock.t += 1000; b.z = -1.5;
  g.room.push(a.id); assert.equal(hits(), 0, 'arkada');
  g.clock.t += 1000; b.z = 1.5;
  g.room.push(a.id); assert.equal(hits(), 1);
  g.room.push(a.id); assert.equal(hits(), 1, 'bekleme süresi');
});

test('kapılar: gerçek açılır, sahte yalnızca vurana söylenir, uzaktan açılmaz', async () => {
  const g = await setup({ n: 2, map: 'seker' }), a = g.ps[0]; g.start();
  const d = g.room.map.doors[0], real = [...g.room.realDoors[0]][0];
  const fake = d.xs.findIndex((_, i) => !g.room.realDoors[0].has(i));
  assert.equal(g.room.realDoors[0].size, d.real);
  g.room.door(a.id, 0, real); assert.equal(g.room.openDoors.size, 0);
  Object.assign(a, { x: d.xs[fake], z: d.z - 1 }); g.clock.t += 200;
  g.room.door(a.id, 0, fake);
  assert.ok(g.sent.some((m) => m.ev === 'fake' && m.id === a.id));
  Object.assign(a, { x: d.xs[real], z: d.z - 1 }); g.clock.t += 200;
  g.room.door(a.id, 0, real);
  assert.ok(g.room.openDoors.has('0:' + real));
  assert.ok(!JSON.stringify(g.room.view()).includes('real'), 'gerçek kapılar sızmamalı');
});

test('bozuk veri yok sayılır', async () => {
  const g = await setup({ n: 2, map: 'seker' }), a = g.ps[0]; g.start();
  const before = [a.x, a.y, a.z];
  for (const m of [null, 'x', [], [NaN, 0, 0, 0, 0], [0, 0, Infinity, 0, 0], [{}, 0, 0, 0, 0]]) g.room.move(a.id, m);
  g.room.door(a.id, 99, 0); g.room.door(a.id, 0, 'length'); g.room.bump(a.id, 'x');
  assert.deepEqual([a.x, a.y, a.z], before);
});

test('oda sınırı, geç katılan izleyici, boş oda silinir, isim temizliği', async () => {
  const g = await setup({ n: 20 }), { ps } = g;
  assert.equal(new Set(ps.map((p) => p.slot)).size, 20);
  assert.equal(g.join('fazla'), null);
  g.m.leave(g.room, ps[3].id);
  g.start();
  const late = g.join('geç');
  assert.equal(late.racer, false); assert.equal(late.alive, false);
  assert.equal(g.room.entrants, 19);
  for (const p of [...g.room.players.values()]) g.m.leave(g.room, p.id);
  assert.equal(g.m.rooms.size, 0);
  assert.equal(cleanName('<b>Çağrı\u202e\n Şş</b>', 14), 'bÇağrı Şş/b');
  assert.equal(cleanName('   ', 14), 'Oyuncu');
  assert.equal([...cleanName('x'.repeat(50), 14)].length, 14);
});

test('yetkili: sıradaki harita, başlatma, ödülsüz bitirme, sahip', async () => {
  const g = await setup({ n: 5 }), { room, ps, S } = g, ids = g.races.length;
  assert.equal(room.staff('map', 'kapi'), null); assert.equal(room.map.id, 'kapi'); assert.equal(room.queued, 'kapi');
  assert.equal(room.staff('map', 'ucantac'), null, 'final haritası da sıraya girer'); assert.equal(room.map.kind, 'race');
  assert.match(room.staff('map', 'yok'), /uymuyor/); assert.match(room.staff('end'), /süren bir tur yok/); assert.match(room.staff('host', ps[0].id), /zaten/);
  assert.equal(room.staff('host', ps[1].id), null); assert.equal(room.hostId, ps[1].id);
  assert.equal(room.staff('start'), null); assert.match(room.staff('start'), /zaten/); g.until('RACING');
  assert.ok(!room.nextMaps().includes('seker') && room.nextMaps().includes('ucantac'), 'kalan turlara uyanlar');
  const alive = room.alive.length; g.finish(ps[0]); assert.equal(room.staff('end'), null);
  assert.equal(g.races.length, ids, 'ödül ve istatistik yok'); assert.equal(room.state, 'ROUND_END'); assert.ok(room.alive.length < alive && ps[0].alive);
  assert.ok(ps.every((p) => p.afk === 0), 'boş bekleme sayılmaz');
  while (room.stage < room.plan.length - 1) { g.until('RACING'); if (room.stage < room.plan.length - 1) room.staff('end'); }
  assert.equal(room.map.id, 'ucantac'); assert.equal(room.queued, null, 'oynanınca sıradan çıkar');
  assert.equal(room.staff('end'), null); assert.equal(room.state, 'FINISHED'); assert.equal(g.races.length, ids);
  g.until('LOBBY'); assert.equal(room.staff('map', 'tepe'), null); assert.equal(room.staff('map', null), null); assert.equal(room.queued, null);
  assert.equal(room.setOption(room.hostId, { key: 'pick', value: { slot: 'race', map: 'vote' } }), null);
  room.staff('map', 'tepe'); assert.equal(room.candidates, null, 'yetkili seçince oylama durur'); room.staff('start'); assert.equal(room.map.id, 'tepe');
  g.until('RACING'); room.staff('end'); g.until('LOBBY', 900000); assert.ok(room.candidates.length, 'sonraki şovda oylama döner');
  assert.equal(room.staff('say', 'Merhaba'), null); assert.ok(g.sent.some((m) => m.ev === 'announce' && m.d.text === 'Merhaba'));
  g.S.cfg = undefined; assert.ok(S);
});

test('yetkili: dereceli, alıştırma ve hızlı odada kısıtlar, botlar', async () => {
  const g = await setup({ n: 1 }), solo = g.m.create({ lesson: true }), comp = g.m.create({ quick: true, comp: { key: 'ranked', kind: 'ranked', id: 0 } }), quick = g.m.create({ quick: true });
  for (const r of [solo, comp]) { for (const [op, v] of [['map', 'seker'], ['start'], ['end'], ['botAdd'], ['botDrop', 1], ['host', 1]]) assert.ok(r.staff(op, v), op); assert.equal(r.staff('say', 'Selam herkese'), null); assert.deepEqual(r.nextMaps(), []); }
  assert.match(quick.staff('host', 1), /sahibi olmaz/); assert.match(g.room.staff('botAdd'), /kapalı/); assert.ok(g.room.staff('constructor'));
  let left = 6; g.room.crew = { hire: () => (left-- > 0 ? { name: 'Bot', color: 1, look: null } : null), join() {}, leave() {} };
  assert.equal(g.room.staff('botAdd'), null); assert.equal(g.room.staff('botAdd'), null); assert.equal(g.room.bots.length, 2);
  g.room.opts.bots = true; assert.equal(g.room.staff('botDrop', g.room.bots[0].id), null); g.wait(3000); assert.equal(g.room.bots.length, 1, 'çıkarılan botun yeri dolmaz');
  assert.equal(g.room.staff('botAdd'), null); assert.equal(g.room.bots.length, 2); assert.ok(g.room.staff('botDrop', g.ps[0].id), 'oyuncu bot gibi çıkarılamaz');
  g.room.staff('start'); assert.equal(g.room.entrants, 3);
});
