const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { Watch } = require('../server/watch');

test('izleme: yalnızca izinliye, izin düşünce hemen biter, kimse yokken durur', async (t) => {
  const S = { ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')), ...(await import('../shared/obstacles.js')), ...(await import('../shared/ball.js')), ...(await import('../shared/show.js')) };
  const clock = { t: 1e6 }, now = () => clock.t, m = new RoomManager({ S, now, makeOut: () => ({ room() {}, player() {}, kick() {} }) }), room = m.create({}), allowed = new Map([['a', 7], ['b', 8]]);
  const w = new Watch({ rooms: m.rooms, now, may: async (s) => allowed.get(s.name) ?? null }); t.after(() => { for (const s of [...w.views.keys()]) w.close(s); });
  const sock = (name) => ({ name, data: {}, got: [], emit(ev, d) { this.got.push([ev, d]); } }), of = (s, ev) => s.got.filter((x) => x[0] === ev).map((x) => x[1]);
  for (const n of ['Ali', 'Veli']) room.add(m.profile({ name: n, color: 1 }));
  const a = sock('a'), b = sock('b'), x = sock('x');
  assert.match(await w.open(x, room.code), /yetkin yok/); assert.equal(w.timer, null); assert.match(await w.open(a, 'YOKYO'), /açık değil/); assert.equal(await w.open(a, { a: 1 }), null); assert.equal(w.timer, null);
  assert.equal(await w.open(a, room.code), null); assert.ok(w.timer); assert.equal(of(a, 'info').length, 1); assert.equal(of(a, 'info')[0].players.length, 2); assert.equal(of(a, 'f')[0].p.length, 2);
  assert.ok(!JSON.stringify(a.got).includes('real'), 'gerçek kapılar sızmaz');
  w.tick(); assert.equal(of(a, 'info').length, 1, 'değişmeyen bilgi yeniden gitmez'); room.setReady(1, true); w.tick(); assert.equal(of(a, 'info').length, 2);
  room.broken.set(5, 1.2); w.tick(); w.tick(); assert.deepEqual(of(a, 'f').filter((f) => f.b).map((f) => f.b), [[[5, 1.2]]], 'kırılan petek bir kez gider');
  await w.open(b, room.code); assert.deepEqual(of(b, 'f')[0].b, [[5, 1.2]], 'sonradan bakan hepsini alır');
  allowed.delete('b'); await w.check(8); assert.equal(of(b, 'end').length, 1); assert.equal(w.views.size, 1);
  allowed.delete('a'); await w.check(); assert.equal(w.views.size, 1, 'aralık dolmadan sorulmaz'); clock.t += 16000; await w.check(); assert.equal(w.views.size, 0); assert.equal(w.timer, null);
  allowed.set('a', 7); const p = w.open(a, room.code); w.close(a); await p; assert.equal(w.views.size, 0, 'kopan bağlantı izleyici kalmaz');
  const many = [1, 2, 3, 4].map(() => sock('a')); for (const s of many.slice(0, 3)) assert.equal(await w.open(s, room.code), null); assert.match(await w.open(many[3], room.code), /en çok 3/);
  m.close(room.code); w.tick(); assert.equal(w.views.size, 0); assert.equal(of(many[0], 'end')[0].msg, 'Oda kapandı.');
});
