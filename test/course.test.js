const test = require('node:test');
const fs = require('node:fs');
const assert = require('node:assert');
const { load } = require('./driver');

test('harita listesi: kimlikler tekil, bilgiler tam, aynı tohum aynı harita', async () => {
  const S = await load();
  assert.equal(new Set(S.MAPS.map((m) => m.id)).size, 31);
  S.MAPS.forEach((m, i) => {
    assert.ok(m.name && m.goal && m.id.length <= 16 && S.KIND_NAMES[m.kind] && m.limitMs >= 60000, m.id);
    assert.deepEqual(S.mapFor(i, 77), S.mapFor(i, 77));
    assert.ok(m.els.every((e, k) => e.i === k), m.id);
  });
});

test('petek zemini süre dolmadan tamamen çöker', async () => {
  const S = await load(), map = S.MAPS.find((m) => m.id === 'petek');
  assert.ok(Math.max(...map.els.map((e) => e.dropAt)) * 1000 < map.limitMs - 4000);
});

test('başlangıç zemini tur başlayınca arkadan öne düşer, öndeki şerit kalır', async () => {
  const S = await load();
  for (const map of S.MAPS.filter((m) => !m.arena)) {
    const w = new S.World(map); w.gateOpen = true;
    const stand = (t, p) => { const b = S.createBody(p); for (let i = 0; i < 90; i++) S.stepBody(w, b, { x: 0, z: 0, jump: false }, t + i * S.STEP, S.STEP, []); return b.grounded; };
    assert.ok(stand(60, S.spawnPoint(map, 0, 0)), 'lobide düşmez');
    w.live = true;
    for (let s = 0; s < 20; s++) {
      assert.ok(stand(0, S.spawnPoint(map, 0, s)), map.id);
      assert.ok(!stand(14, S.spawnPoint(map, 0, s)), map.id);
      assert.ok(stand(14, S.spawnPoint(map, 0, s, 14)), `${map.id} şerit ${s}`);
    }
  }
});

test('doğma noktaları sağlam zeminde', async () => {
  const S = await load();
  for (const map of S.MAPS) for (let cp = 0; cp <= map.checkpoints.length; cp++) for (let s = 0; s < 20; s++) {
    const w = new S.World(map), b = S.createBody(S.spawnPoint(map, cp, s));
    for (let i = 0; i < 60; i++) S.stepBody(w, b, { x: 0, z: 0, jump: false }, i * S.STEP, S.STEP, []);
    assert.ok(b.grounded, `${map.id} cp${cp} slot${s} düştü`);
    if (cp === 0) assert.ok(b.z < map.gateZ - 1);
  }
});

test('bant taşır, top ve sarkaç savurur, kapı kapalıyken geçirmez, zemini açılan düşer', async () => {
  const S = await load(), by = (id) => S.MAPS.find((m) => m.id === id), still = { x: 0, z: 0, jump: false };
  const run = (map, p, t0, n, inp = still, set) => { const w = new S.World(map), b = S.createBody(p), ev = []; w.gateOpen = true; if (set) set(b, w); for (let i = 1; i <= n; i++) S.stepBody(w, b, inp, t0 + i * S.STEP, S.STEP, ev); return { b, ev }; };
  const belt = by('meyve').els.find((e) => e.belt);
  assert.ok(Math.abs(run(by('meyve'), { x: 6.3, y: 0, z: belt.z + 10 }, 0, 60).b.z - (belt.z + 10 + belt.belt.z)) < 0.2);
  const ball = by('tepe').els.find((e) => e.type === 'ball'), lane = ball.lanes[1];
  assert.ok(run(by('tepe'), { x: lane, y: by('tepe').checkpoints[0].y, z: by('tepe').checkpoints[0].z1 + 2.5 }, 0, 60 * 30).ev.some((e) => e.type === 'hit'));
  const bob = by('sarkac').els.find((e) => e.type === 'pendulum');
  assert.ok(run(by('sarkac'), { x: 0, y: 0, z: bob.z }, 0, 300).ev.some((e) => e.type === 'hit'));
  const slab = by('kapi').els.find((e) => e.type === 'slab'), closed = slab.period * 0.8 - slab.phase;
  assert.equal(S.slabOpen(slab, closed), 0);
  assert.ok(run(by('kapi'), { x: slab.x, y: 0, z: slab.z - 1.2 }, closed, 20, { x: 0, z: 1, jump: false }).b.z < slab.z);
  assert.ok(run(by('seker'), S.spawnPoint(by('seker'), 0, 0), 0, 60, still, (b) => { b.ghost = 1.2; }).b.y < -5);
});

test('hareketli platform ve disk oyuncuyu taşır', async () => {
  const S = await load();
  const map = S.MAPS[0], w = new S.World(map);
  const el = map.els.find((e) => e.type === 'mover' && e.axis === 'x');
  const b = S.createBody({ x: el.x + S.moverOffset(el, 0), y: el.y + el.h / 2, z: el.z });
  for (let i = 1; i <= 240; i++) S.stepBody(w, b, { x: 0, z: 0, jump: false }, i * S.STEP, S.STEP, []);
  assert.ok(b.grounded);
  assert.ok(Math.abs(b.x - (el.x + S.moverOffset(el, 240 * S.STEP))) < 0.1);

  const d = map.els.find((e) => e.type === 'disc');
  const p = S.createBody({ x: d.x + 3, y: d.y + d.h / 2, z: d.z });
  for (let i = 1; i <= 120; i++) S.stepBody(w, p, { x: 0, z: 0, jump: false }, i * S.STEP, S.STEP, []);
  assert.ok(Math.abs(Math.hypot(p.x - d.x, p.z - d.z) - 3) < 0.1, 'yarıçap korunmalı');
  assert.ok(Math.abs(p.x - (d.x + 3)) > 0.5, 'dönmeli');
});

test('kapalı bariyer geçirmez, eğim kaydırır, süpürücü savurur', async () => {
  const S = await load();
  const map = S.MAPS[0], w = new S.World(map);
  const b = S.createBody(S.spawnPoint(map, 0, 2));
  for (let i = 1; i <= 180; i++) S.stepBody(w, b, { x: 0, z: 1, jump: i % 40 === 0 }, i * S.STEP, S.STEP, []);
  assert.ok(b.z < map.gateZ);

  const tilt = map.els.find((e) => e.mat === 'tilt');
  const q = S.createBody({ x: 0, y: tilt.y + 0.55, z: tilt.z });
  for (let i = 1; i <= 60; i++) S.stepBody(w, q, { x: 0, z: 0, jump: false }, i * S.STEP, S.STEP, []);
  assert.ok(q.x < -1, 'aşağı tarafa kaymalı: ' + q.x);

  const sw = map.els.find((e) => e.type === 'sweeper');
  const r = S.createBody({ x: sw.x + 3, y: sw.y - 0.75, z: sw.z + 1 }), ev = [];
  for (let i = 1; i <= 400; i++) S.stepBody(w, r, { x: 0, z: 0, jump: false }, i * S.STEP, S.STEP, ev);
  assert.ok(ev.some((e) => e.type === 'hit'));
});

test('her haritanın kart görseli var', async () => {
  const { MAPS } = await import('../shared/maps.js');
  for (const m of MAPS) assert.ok(fs.statSync(require('node:path').join(__dirname, '../public/maps', m.id + '.webp')).size > 2000, m.id);
});
