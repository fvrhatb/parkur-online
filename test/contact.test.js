// Tutma, kuyruk, uçan taç ve ifadelerin sunucu kuralları.
const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { load } = require('./helper');

async function setup(n, { single = null, grab = 'soft', crew = null } = {}) {
  const S = await load(), clock = { t: 1e6 }, sent = [], races = [];
  let seed = 11;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const m = new RoomManager({ S, now: () => clock.t, random, crew, onRace: (r, race) => races.push(race), makeOut: () => ({ room: (ev, d) => sent.push({ ev, d }), player: (id, ev, d) => sent.push({ id, ev, d }), kick() {} }) });
  const room = m.create({ open: true }), ps = Array.from({ length: n }, (_, i) => room.add({ ...m.profile({ name: 'P' + i, color: 1 }), key: 'k' + i }));
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; for (const p of room.racers) p.lastAt = clock.t; m.tick(); } };
  const until = (s) => { for (let i = 0; room.state !== s; i++) { assert.ok(i < 6000, `${s} / ${room.state}`); wait(50); } };
  const host = ps[0], opt = (key, value) => assert.equal(room.setOption(host.id, { key, value }), null);
  opt('grab', grab);
  if (single) { opt('mode', 'single'); opt('pick', { slot: 'single', map: single }); }
  const race = () => { assert.equal(room.start(host.id), null); until('RACING'); };
  // q'yu p'nin önüne koyar
  const face = (p, q, d = 1.2) => { Object.assign(p, { x: 0, y: 0, z: 6.5, ry: 0, a: 0 }); Object.assign(q, { x: 0, y: 0, z: 6.5 + d, a: 0 }); };
  const fx = (k) => sent.filter((s) => s.ev === 'fx' && s.d.k === k);
  return { S, m, room, ps, clock, sent, races, wait, race, face, fx, opt, until, c: room.contact };
}

for (const [mode, max, again, cuts] of [['soft', 1500, 3000, 5], ['hard', 3000, 1000, 15]]) test(`tutma (${mode}): süre, kurtulma, yeniden tutma`, async () => {
  const g = await setup(3, { grab: mode, single: 'seker' }), [a, b, x] = g.ps, { c } = g;
  g.race(); g.face(a, b); x.x = 7;
  c.grab(a.id, true); assert.equal(b.heldBy, a.id); assert.equal(g.fx('grab').length, 1);
  c.grab(x.id, true); assert.equal(x.grip, null);
  g.face(x, b); g.wait(50); assert.equal(b.heldBy, a.id, 'bir kişiyi bir kişi tutar');
  c.grab(x.id, false); x.x = 7;
  g.wait(max - 150); assert.equal(b.heldBy, a.id);
  g.wait(150); assert.equal(b.heldBy, 0, 'süre doldu');
  c.grab(a.id, true); g.wait(again - 200); assert.equal(b.heldBy, 0, 'hemen yeniden tutulamaz');
  g.wait(300); assert.equal(b.heldBy, a.id, 'düğme basılıyken sırası gelince yakalar');
  // Zıplayarak kurtulma; art arda çok hızlı basış sayılmaz
  let n = 0;
  c.struggle(b.id); c.struggle(b.id); n++;
  while (b.heldBy) { g.clock.t += 95; c.struggle(b.id); n++; }
  assert.ok(n <= cuts && n >= 3, `${n} basış`);
  c.struggle(b.id); c.struggle(999); c.grab(999, true);
});

test('tutma: kapalı oda, bitiren, yeni doğan, sersem, arkadaki ve uzaktaki tutulmaz', async () => {
  const g = await setup(2, { single: 'seker' }), [a, b] = g.ps, { c } = g;
  g.race();
  const tryIt = () => { c.grab(a.id, false); b.freeAt = 0; c.grab(a.id, true); const r = b.heldBy === a.id; c.drop(a); return r; };
  g.face(a, b); assert.ok(tryIt());
  b.shield = g.clock.t + 1000; assert.ok(!tryIt()); b.shield = 0;
  g.face(a, b, 2.4); assert.ok(!tryIt(), 'uzak'); g.face(a, b, -1); assert.ok(!tryIt(), 'arkada');
  g.face(a, b); a.a = 6; assert.ok(!tryIt(), 'takla atarken'); a.a = 0;
  b.y = 2; assert.ok(!tryIt(), 'yukarıda'); b.y = 0;
  b.finish = 5; assert.ok(!tryIt(), 'bitiren'); b.finish = null;
  g.room.opts.grab = 'off'; assert.ok(!tryIt(), 'kapalı'); g.room.opts.grab = 'soft';
  assert.ok(tryIt());
  c.grab(a.id, false); b.freeAt = 0; c.grab(a.id, true); g.room.remove(a.id); assert.equal(b.heldBy, 0, 'tutan çıkınca serbest');
});

test('tutuşu yok sayan istemci uzaklaşamaz, dürüst olan düzeltilmez', async () => {
  const g = await setup(2, { grab: 'hard', single: 'seker' }), [a, b] = g.ps, { c } = g;
  const run = (speed) => {
    c.drop(a); g.face(a, b); b.freeAt = 0; b.budget = 25; b.graceUntil = 0; g.sent.length = 0;
    c.grab(a.id, true); assert.equal(b.heldBy, a.id);
    let z = b.z; const z0 = z;
    for (let i = 0; i < 24; i++) { g.clock.t += 50; z = b.z + speed * 0.05; g.room.move(b.id, [0, 0, z, 0, 9]); }
    return { far: b.z - z0, fixed: g.sent.filter((s) => s.ev === 'correct').length };
  };
  g.race();
  const cheat = run(14), fair = run(7.5 * 0.2 + 4);
  assert.ok(cheat.fixed > 0 && cheat.far < 11, JSON.stringify(cheat)); assert.equal(fair.fixed, 0);
});

test('oda ayarları: tutma ve bot yalnızca geçerli değer alır', async () => {
  const g = await setup(2), { room } = g, id = g.ps[0].id;
  for (const value of ['x', '__proto__', null, 1]) assert.equal(typeof room.setOption(id, { key: 'grab', value }), 'string');
  assert.equal(typeof room.setOption(id, { key: 'bots', value: true }), 'string', 'bot ekibi yoksa açılamaz');
  assert.equal(typeof room.setOption(g.ps[1].id, { key: 'grab', value: 'hard' }), 'string');
  assert.equal(typeof room.skip(id), 'string');
});

for (const n of [2, 5, 10, 20]) test(`kuyruk kapmaca: ${n} kişi`, async () => {
  const g = await setup(n), { room, c } = g;
  if (n === 2) { room.setOption(g.ps[0].id, { key: 'mode', value: 'single' }); room.setOption(g.ps[0].id, { key: 'pick', value: { slot: 'single', map: 'kuyruk' } }); }
  else { room.forced = g.S.MAPS.findIndex((m) => m.id === 'kuyruk'); room.enterLobby(); }
  g.race();
  const count = () => Math.min(Math.max(1, room.quota), room.racers.length);
  assert.equal(c.tails.size, count());
  const [holder] = [...c.tails].map((id) => room.players.get(id)), thief = room.racers.find((p) => !c.tails.has(p.id));
  g.face(thief, holder); c.grab(thief.id, true);
  assert.ok(!c.tails.has(thief.id), 'baştaki koruma süresinde kapılamaz');
  g.wait(1100); g.face(thief, holder); g.wait(50);
  assert.ok(c.tails.has(thief.id) && !c.tails.has(holder.id)); assert.equal(c.tails.size, count());
  g.face(holder, thief); c.grab(holder.id, false); c.grab(holder.id, true); assert.ok(c.tails.has(thief.id), 'yeni kapılan korunur');
  c.grab(holder.id, false);
  // Düşen elenmez, kuyruğu yakındakine geçer
  thief.budget = 25; room.move(thief.id, [thief.x, -6, thief.z, 0, 8]);
  assert.ok(thief.racer && !c.tails.has(thief.id)); assert.equal(c.tails.size, count());
  if (n > 2) { const out = [...c.tails][0]; room.remove(out); assert.equal(c.tails.size, count()); assert.ok(!c.tails.has(out)); }
  const keep = [...c.tails], q = room.quota;
  g.until(n > 4 ? 'ROUND_END' : 'FINISHED');
  assert.deepEqual(room.results.filter((r) => r.passed).map((r) => r.id).sort(), keep.sort());
  assert.ok(room.results.filter((r) => r.passed).length <= q || q === 0);
  if (n > 4) { g.until('RACING'); assert.equal(room.racers.length, keep.length); }
});

for (const n of [2, 5, 20]) test(`uçan taç: ${n} kişi, ilk tutan kazanır`, async () => {
  const g = await setup(n, { single: 'ucantac', grab: 'off' }), { room, c, S } = g, [a, b] = g.ps;
  g.race();
  const at = (p, y) => Object.assign(p, { x: 0, z: 0.5, y, a: 2, ry: 0 });
  at(a, 2.4); at(b, 2.4);
  c.grab(a.id, true); assert.equal(a.finish, null, 'taç yukarıdayken tutulmaz'); c.grab(a.id, false);
  while (!S.crownInReach(room.map, room.t, { x: 0, z: 0, y: 2.4 })) { at(a, 1.2); at(b, 1.2); g.wait(50); }
  at(a, 2.4); at(b, 2.4);
  c.grab(b.id, true); c.grab(a.id, true); g.wait(100);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.winner, b.id); assert.equal(room.results.filter((r) => r.passed).length, 1);
  assert.equal(room.results.length, n);
});

test('uçan taç: kimse alamazsa süre bitince ortaya en yakın olan kazanır', async () => {
  const g = await setup(3, { single: 'ucantac' }), { room, S } = g;
  g.race(); g.ps[1].x = 1; g.ps[1].z = 0;
  assert.ok(S.crownY(room.map, 110) <= 3.01, 'taç yere inmiş');
  g.until('FINISHED'); assert.equal(room.winner, g.ps[1].id);
});

test('ifade: sahip olunmayan ve sınırı aşan gösterilmez', async () => {
  const g = await setup(2), { c } = g, [a, b] = g.ps;
  for (const w of ['emo_flip', 'yok', '__proto__', null, {}, 6, -1, 1.5]) c.say(a.id, w);
  assert.equal(g.fx('emote').length + g.fx('say').length, 0);
  c.say(a.id, 'emo_wave'); c.say(a.id, 0); c.say(a.id, 'emo_dance'); c.say(a.id, 'emo_dance');
  assert.equal(g.fx('emote').length, 2); assert.equal(g.fx('say').length, 1);
  g.wait(5100); b.member = { id: 5, level: 0, emotes: ['emo_flip'] };
  c.say(b.id, 'emo_flip'); c.say(a.id, 5); assert.equal(g.fx('emote').length, 3); assert.equal(g.fx('say').length, 2);
});

test('özel ifade: yalnızca yetkisi yetene açık, gizli gezene ve misafire kapalı', async () => {
  const g = await setup(2), { c, S } = g, [a, b] = g.ps, n = () => g.fx('emote').length;
  for (const m of [null, { id: 1, role: null, emotes: [] }, { id: 1, role: 'yok', emotes: [] }]) { a.member = m; for (const e of S.STAFF_EMOTES) assert.equal(S.canEmote(e.id, m), false); c.say(a.id, 'emo_dome'); }
  assert.equal(n(), 0);
  const open = (role) => S.STAFF_EMOTES.filter((e) => S.canEmote(e.id, { role })).length;
  assert.deepEqual([open('mod'), open('admin'), open('owner')], [3, 6, 12]);
  b.member = { id: 2, role: 'mod', emotes: [] }; c.say(b.id, 'emo_throne'); assert.equal(n(), 0); c.say(b.id, 'emo_gavel'); assert.equal(n(), 1);
  a.member = { id: 1, role: 'owner', emotes: [] }; c.say(a.id, 'emo_throne'); c.say(a.id, 'emo_gavel'); assert.equal(n(), 3);
  assert.ok(S.EMOTES.every((e) => !e.rank), 'normal tekerlekte özel ifade yok');
});
