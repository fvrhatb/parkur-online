const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { load } = require('./driver');

async function setup(cfg = null, opts = {}) {
  const S = { ...(await load()), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')), cfg }, clock = { t: 1e6 }, sent = [], races = [];
  const m = new RoomManager({ S, now: () => clock.t, onRace: (r, race) => races.push(race), makeOut: () => ({ room: (ev, d) => sent.push({ ev, d }), player: (id, ev, d) => sent.push({ id, ev, d }), kick() {} }) });
  const room = m.create(opts), ps = [0, 1, 2].map((i) => room.add(m.profile({ name: 'P' + i, color: i })));
  const step = (ms, each) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; each?.(); m.tick(); } };
  /** Hız sınırına uyarak yürütür. */
  const walk = (p, x, z, a = 9) => { for (let k = 0; k < 400; k++) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 0.05) return; const s = Math.min(0.35, d) / d; step(50, () => room.move(p.id, [p.x + dx * s, 0, p.z + dz * s, 0, a])); } };
  return { S, m, room, ps, clock, sent, races, step, walk };
}

test('lobi alanı: listede ve oylamada yok, oyuncular orada doğar, hile düzeltilir', async () => {
  const { S, room, ps: [a, b], sent, step } = await setup();
  assert.ok(!S.MAPS.some((m) => m.id === 'lobi' || m.yard)); assert.notEqual(S.LESSON.index, S.YARD.index);
  const spots = room.players.size && [...room.players.values()].map((p) => `${p.x.toFixed(1)}:${p.z.toFixed(1)}`);
  assert.equal(new Set(spots).size, 3, 'kimse üst üste doğmaz');
  assert.equal(room.view().ground, S.YARD.index); assert.notEqual(room.view().map, S.YARD.index);
  step(2000);
  room.move(a.id, [a.x, 40, a.z, 0, 9]); assert.ok(a.y < 1, 'tavanın üstüne çıkılmaz');
  step(1000);
  a.budget = 0; room.move(a.id, [20, 7, 2, 0, 9]);
  assert.notEqual(a.x, 20, 'ışınlanma reddedilir');
  assert.ok(sent.some((m) => m.ev === 'correct' && m.id === a.id));
  // Sahip haritayı değiştirince kimse yerinden oynamaz
  const was = [b.x, b.z], old = room.map.id, pick = S.MAPS.find((m) => m.id !== old && S.fitsSlot(m, 'race'));
  step(1000);
  assert.equal(room.setOption(room.hostId, { key: 'pick', value: { slot: 'race', map: pick.id } }), null);
  assert.equal(room.map.id, pick.id); assert.deepEqual([b.x, b.z], was);
  // Tur başlayınca herkes haritanın başında
  assert.equal(room.start(room.hostId), null);
  assert.equal(room.view().ground, null);
  for (const p of room.players.values()) { const s = S.spawnPoint(room.map, 0, p.spot ?? p.slot); assert.deepEqual([p.x, p.z], [s.x, s.z]); }
});

test('lobi alanı: top itilir, gol duyurulur, hiçbir şey sayılmaz; boş odada hesaplanmaz', async () => {
  const { room, ps: [a], sent, races, walk, step, m } = await setup();
  step(2000);
  walk(a, 0, -8); for (let i = 0; i < 12 && !sent.some((x) => x.d?.k === 'yardGoal'); i++) { walk(a, room.yard.ball.x, Math.max(-10, room.yard.ball.z - 3)); walk(a, room.yard.ball.x, Math.min(11, room.yard.ball.z + 1), 12); }
  const goal = sent.find((x) => x.d?.k === 'yardGoal');
  assert.ok(goal, 'gol olmalı'); assert.equal(goal.d.id, a.id); assert.equal(Math.abs(goal.d.s), 1);
  assert.ok(sent.some((x) => x.ev === 's' && x.d.b?.length === 6), 'top yayında');
  assert.equal(a.goals, 0); assert.equal(a.pushes, 0); assert.equal(races.length, 0); assert.equal(room.teams, null);
  for (const p of [...room.players.values()]) room.remove(p.id);
  const y = room.yard, t = y.at; step(500); assert.equal(y.at, t); void m;
});

test('lobi alanı: panelden kapatılınca eski lobi; alıştırma ve süre yarışında yok', async () => {
  const P = await import('../shared/progression.js');
  const { S, room, ps: [a] } = await setup({ ...P.defaultConfig(), yard: { on: false } });
  assert.equal(room.yard, null); assert.equal(room.view().ground, null);
  assert.equal(a.z, S.spawnPoint(room.map, 0, a.spot ?? a.slot).z);
  assert.equal((await setup(null, { lesson: true })).room.yard, null);
});

test('lobi alanı: kuleye basamaklarla ve trambolinle çıkılır, kaydıraktan inilir, kimse sıkışmaz', async () => {
  const S = await load(), map = S.YARD, w = new S.World(map); w.live = false;
  const go = (from, points, secs = 20) => {
    const b = S.createBody({ x: from[0], y: from[1], z: from[2] }), ev = []; let i = 0, top = 0;
    for (let t = 1; t < 1 + secs; t += S.STEP) {
      const [x, z] = points[Math.min(i, points.length - 1)], dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
      if (d < 0.7 && b.grounded) { i++; if (i >= points.length) return { ok: true, y: b.y, top }; }
      const wall = map.els.some((e) => e.type === 'box' && e.y + e.h / 2 > b.y + 0.4 && Math.abs(b.x + dx / d * 1.2 - e.x) < e.w / 2 && Math.abs(b.z + dz / d * 1.2 - e.z) < e.d / 2);
      S.stepBody(w, b, { x: d > 0.2 ? dx / d : 0, z: d > 0.2 ? dz / d : 0, jump: b.grounded && wall, dive: false, grab: true }, t, S.STEP, ev); ev.length = 0;
      top = Math.max(top, b.y);
      if (b.y < S.fallY(map, 0)) return { ok: false, fell: true };
    }
    return { ok: false, i, x: b.x, y: b.y, z: b.z, top };
  };
  const stairs = go([11, 0.05, 2], [[11.5, 3.6], [11.5, 7.5], [14.8, 9.6], [18.4, 9.6], [21.6, 7], [20.4, 2]]);
  assert.ok(stairs.ok && stairs.y > 6.5, JSON.stringify(stairs));
  const hop = go([16, 3, 3.5], [[20.4, 2]]); assert.ok(hop.ok && hop.y > 6.5, JSON.stringify(hop));
  const slide = go([20.4, 7.05, 1], [[20.4, -11]], 8); assert.ok(slide.ok && slide.y < 0.5, JSON.stringify(slide));
  const west = go([-14, 0.05, 10.5], [[-21.5, 11], [-21.5, 8.5], [-21.5, 4.5]]); assert.ok(west.ok && west.y > 2, JSON.stringify(west));
});
