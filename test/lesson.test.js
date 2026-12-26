const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./driver');
const { RoomManager } = require('../server/RoomManager');

/** Elle yazılmış basit sürücü: her adımda öğretilen hareketi yapar. */
function run(S, { dive = true, hang = true } = {}) {
  const map = S.LESSON, w = new S.World(map), b = S.createBody(S.spawnPoint(map, 0, 0)), ev = [], seen = new Set();
  w.live = w.gateOpen = true;
  let cp = 0, falls = 0, air = 0;
  const edges = map.els.filter((e) => e.type === 'box' && !['glass', 'hub', 'frame'].includes(e.mat)).map((e) => ({ a: e.z - e.d / 2, b: e.z + e.d / 2, y: e.y + e.h / 2 }));
  const under = (z) => edges.some((e) => z >= e.a && z <= e.b);
  for (let t = 0; t < 60; t += S.STEP) {
    const wall = edges.some((e) => e.y > b.y + 0.6 && e.a > b.z && e.a - b.z < 1.6), far = !under(b.z + 1.5);
    air = b.grounded ? 0 : air + S.STEP;
    const inp = { x: Math.max(-1, Math.min(1, 3.6 - b.x)), z: 1, jump: b.grounded && (!under(b.z + 0.45) || wall), dive: dive && far && air > 0.42 && air < 0.5, grab: hang };
    const l = Math.hypot(inp.x, inp.z); if (l > 1) { inp.x /= l; inp.z /= l; }
    S.stepBody(w, b, inp, t + S.STEP, S.STEP, ev);
    for (const e of ev) seen.add(e.type);
    ev.length = 0;
    cp = S.nextCheckpoint(map, cp, b);
    if (S.hasFinished(map, cp, b)) return { done: true, t, falls, seen, cp };
    if (b.y < S.fallY(map, cp)) { falls++; S.placeBody(b, S.spawnPoint(map, cp, 0, t)); }
  }
  return { done: false, cp, z: b.z, y: b.y, falls, seen };
}

test('alıştırma parkuru öğretilen hareketlerle biter, hareketler gerçekten gerekir', async (tc) => {
  const S = await load(), r = run(S), a = run(S, { dive: false }), h = run(S, { hang: false });
  for (const x of [r, a, h]) tc.diagnostic(JSON.stringify({ ...x, seen: [...x.seen] }));
  assert.ok(r.done && r.falls <= 4);
  assert.ok(r.seen.has('dive') && r.seen.has('hang'));
  assert.ok(r.t > S.LESSON.finishZ / 8.5);
  assert.equal(a.cp, 1, 'dalmadan geniş boşluk geçilmez');
  assert.equal(h.cp, 2, 'tutunmadan yüksek kenar aşılmaz');
  assert.equal(S.MAPS.length, 31); assert.ok(!S.MAPS.some((m) => m.id === 'ders')); assert.equal(S.mapAt(S.LESSON.index).id, 'ders');
});

test('alıştırma odası: tek kişilik, hemen başlar, çırak itilir ve tutulur, bitince kapanır', async () => {
  const S = { ...(await load()), ...(await import('../shared/show.js')) }, clock = { t: 1e6 }, sent = [], races = [];
  let room;
  const m = new RoomManager({ S, now: () => clock.t, onRace: (r, x) => races.push(x), makeOut: () => ({ room: (ev, d) => sent.push([ev, d]), player: () => {}, kick: (id) => { sent.push(['kick']); m.leave(room, id); } }) });
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } };
  room = m.create({ lesson: true });
  const p = room.add(m.profile({ name: 'A' }));
  assert.equal(room.state, 'COUNTDOWN'); assert.equal(room.players.size, 2); assert.ok(room.view().lesson);
  assert.equal(room.add(m.profile({ name: 'B' })), null, 'başkası giremez');
  assert.notEqual(m.findQuick({}), room); assert.ok(!m.listOpen().includes(room));
  wait(3300); assert.equal(room.state, 'RACING');
  wait(40000); assert.equal(room.state, 'RACING', 'öğrenirken beklemek serbest'); assert.ok(p.racer);
  const d = [...room.players.values()].find((q) => q.bot), home = room.map.dummy;
  Object.assign(p, { x: 0, y: home.y, z: home.z - 1.5, ry: 0 });
  room.push(p.id); wait(400); assert.ok(d.z > home.z + 1, 'itilince savrulur'); assert.equal(d.a, 3);
  wait(4000); assert.ok(Math.abs(d.z - home.z) < 0.2, 'yerine döner');
  room.contact.grab(p.id, true); assert.equal(d.heldBy, p.id);
  p.z -= 0.8; wait(300); assert.ok(d.z < home.z - 0.5, 'tutulunca peşinden gelir');
  p.cp = room.map.checkpoints.length; p.finish = clock.t - room.startAt; p.active = true; wait(100);
  assert.equal(room.state, 'FINISHED'); assert.equal(races.length, 1); assert.ok(races[0].lesson && races[0].rows.length === 1);
  wait(S.LESSON_END_MS + 100); assert.ok(sent.some(([e]) => e === 'kick')); assert.ok(!m.rooms.has(room.code));
});
