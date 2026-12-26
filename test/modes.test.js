// Haftalık özel modlar: takvim, kurallar, eşleşme ve yalnızca botlarla tam şov.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { RoomManager } = require('../server/RoomManager');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');
const all = async () => ({ ...(await load()), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')) });
const DAY = 86400e3;

test('takvim: pazartesi 00.00 TR değişir, altı haftada herkes bir kez, panel seçimi ve kapatma', async () => {
  const S = await all(), mon = Date.parse('2026-12-28T00:00:00+03:00');
  assert.notEqual(S.weeklyRule(null, mon - 1), S.weeklyRule(null, mon));
  assert.equal(S.weeklyRule(null, mon), S.weeklyRule(null, mon + 7 * DAY - 1));
  assert.equal(S.ruleEnds(mon - 1), mon); assert.equal(S.ruleEnds(mon), mon + 7 * DAY);
  assert.notEqual(S.weekKey(mon - 1), S.weekKey(mon), 'ödül haftası da aynı anda değişir');
  assert.equal(new Set(S.RULE_IDS.map((_, i) => S.weeklyRule(null, mon + i * 7 * DAY))).size, 6);
  assert.equal(S.weeklyRule({ weekly: { on: true, pick: 'sis' } }, mon), 'sis');
  assert.equal(S.weeklyRule({ weekly: { on: false, pick: 'sis' } }, mon), null);
});

test('kurallar: boy, ikinci zıplama, sürpriz çifti; kuralsız harita aynı kalır', async () => {
  const S = await all(), i = S.MAPS.findIndex((m) => m.id === 'tepe');
  assert.deepEqual(S.mapFor(i, 5), S.mapFor(i, 5, null, null));
  const jump = (rule, twice) => {
    const w = new S.World(S.mapFor(i, 5, null, rule)), b = S.createBody(S.spawnPoint(w.map, 0, 2)), ev = []; w.live = w.gateOpen = true;
    let top = 0, y0 = 0, n = 0;
    for (let k = 0; k < 160; k++) {
      if (k === 29) y0 = b.y;
      S.stepBody(w, b, { x: 0, z: 0, jump: k === 30 || (twice && (k === 50 || k === 58)) }, k / 60, 1 / 60, ev);
      if (k > 30) top = Math.max(top, b.y - y0);
      n += ev.filter((e) => e.type === 'jump').length; ev.length = 0;
    }
    assert.ok(b.grounded); return { top, n };
  };
  const one = jump(null, true), two = jump('kanguru', true);
  assert.equal(one.n, 1); assert.equal(two.n, 2, 'üçüncü zıplama yok'); assert.ok(two.top > one.top * 1.4);
  assert.ok(Math.abs(jump('minik').top - one.top) < 0.6, 'küçük karakter de aynı engelleri aşar');
  const rnd = () => Math.random();
  for (let m = 0; m < S.MAPS.length; m++) for (let k = 0; k < 8; k++) {
    const id = S.pickTwo(S.MAPS[m], { off: ['gece'], random: rnd }), list = S.twistList(id), can = S.twistsFor(S.MAPS[m]).filter((t) => t !== 'gece');
    assert.equal(list.length, Math.min(2, can.length)); assert.equal(new Set(list.map((t) => t.id)).size, list.length); assert.ok(!id?.includes('gece'));
    assert.equal(S.mapFor(m, 3, id, 'cifte').twist || null, id);
  }
});

test('eşleşme: haftalık oda yalnız kendi türüyle, hafta değişince bekleyen oda da değişir', async () => {
  const S = await all(), clock = { t: Date.parse('2026-12-27T23:59:00+03:00') };
  const m = new RoomManager({ S, now: () => clock.t, makeOut: () => ({ room() {}, player() {}, kick() {} }) });
  const add = (r, k) => r.add({ key: k, name: k, color: 0, member: null });
  const w = m.findQuick({ key: 'a', weekly: true }); add(w, 'a');
  assert.ok(w.weekly && w.rule && w.squadSize === 1);
  const q = m.findQuick({ key: 'b' }); add(q, 'b'); assert.notEqual(q, w); assert.equal(q.rule, null);
  assert.equal(m.findQuick({ key: 'c', weekly: true, squad: 2 }), w); assert.equal(m.findQuick({ key: 'c' }), q);
  const old = w.rule; clock.t += 120000;
  add(w, 'd'); w.startShow(); assert.notEqual(w.rule, old); assert.equal(w.rule, S.weeklyRule(null, clock.t)); assert.equal(w.map.rule, w.rule);
  const own = m.create({ open: true, squad: 2 }), p = add(own, 'e');
  assert.equal(own.setOption(p.id, { key: 'rule', value: 'minik' }), null); assert.equal(own.squadSize, 1); assert.equal(own.brief().rule, 'minik');
  assert.ok(own.setOption(p.id, { key: 'rule', value: 'toString' })); assert.equal(m.findQuick({ key: 'z' }), q, 'özel kurallı oda hızlı oyuna karışmaz');
  assert.equal(own.setOption(p.id, { key: 'rule', value: null }), null); assert.equal(own.squadSize, 2);
});

async function show(rule, seed, n = 8) {
  const S = await all(), clock = { t: 1e6 }, races = [], fixes = []; let brain = null, x = seed, room = null;
  const out = { room: (ev, d) => brain?.receive({ code: 'A', ev, d }), player: (pid, ev, d) => { if (ev === 'correct') fixes.push([room.map.id, room.state]); brain?.receive({ code: 'A', id: pid, ev, d }); }, kick() {} };
  room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, random: () => (x = (x * 16807) % 2147483647) / 2147483647, onRace: (r) => races.push(r.id ? r : r) });
  brain = await rig(() => clock.t, ({ id: pid, act, args }) => { if (room.players.has(pid)) (room[act] ? room[act](pid, ...args) : room.contact[act](pid, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => { const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: null }); brain.receive({ code: 'A', join: p.id, skill: i % 3 }); return p; });
  if (rule) assert.equal(room.setOption(ps[0].id, { key: 'rule', value: rule }), null);
  room.start(ps[0].id);
  const log = [];
  for (let last = null; room.state !== 'FINISHED';) {
    clock.t += 50; brain.step(); room.tick();
    assert.ok(clock.t < 1e6 + 900e3, 'şov bitmedi');
    if (room.state !== last) { last = room.state; if (last === 'RACING') { log.push(room.map.id + (room.map.twist ? ':' + room.map.twist : '')); assert.equal(room.map.rule || null, rule); } }
  }
  assert.ok(room.winner);
  return { log, fixes, secs: Math.round((clock.t - 1e6) / 1000) };
}
for (const rule of ['minik', 'itis', 'kanguru', 'sis', 'tekcan', 'cifte']) test(`${rule}: botlarla baştan sona`, async (tc) => {
  for (const seed of (process.env.SEEDS || '11,502').split(',').map(Number)) {
    const r = await show(rule, seed); tc.diagnostic(`${seed}: ${r.log.join(', ')} ${r.secs} sn, düzeltme ${r.fixes.length} ${[...new Set(r.fixes.map(String))]}`);
    assert.ok(r.fixes.length <= 2, 'dürüst oyuncu geri çekilmez');
  }
});
