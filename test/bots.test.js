// Botlar: yer açma, sahiplik, ödül sayımı ve gerçek iş parçacığıyla uçtan uca tur.
const test = require('node:test');
const assert = require('node:assert');
const { RoomManager } = require('../server/RoomManager');
const { Rewards } = require('../server/rewards');
const { Crew } = require('../server/bots');
const { load } = require('./helper');

/** İş parçacığı açmayan sahte ekip. */
class Still extends Crew { start() { this.worker = { postMessage() {} }; } }
async function setup({ fake = true, max, quick = true } = {}) {
  const S = await load(), clock = { t: 1e6 }, races = [], crew = new (fake ? Still : Crew)({ S, max });
  const now = fake ? () => clock.t : Date.now;
  const m = crew.manager = new RoomManager({ S, now, crew, onRace: (r, race) => races.push(race), makeOut: () => ({ room() {}, player() {}, kick() {} }) });
  const join = (r, i) => r.add({ ...m.profile({ name: 'İnsan' + i, color: 1 }), key: 'k' + i });
  const wait = (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; m.tick(); } };
  return { S, m, crew, races, clock, join, wait, room: m.create(quick ? { quick: true } : { open: true }) };
}

test('hızlı oyun: son 8 saniyede 10 kişiye tamamlanır, insan gelince bot çıkar', async () => {
  const g = await setup(), { room } = g, a = g.join(room, 1);
  g.wait(11000); assert.equal(room.bots.length, 0);
  g.wait(7000); assert.equal(room.players.size, 10); assert.equal(room.hostId, a.id, 'ilk giren sahibi');
  assert.equal(g.m.findQuick({}), room, 'botlu lobiye insan girebilir');
  const b = g.join(room, 2); assert.equal(room.players.size, 10); assert.equal(room.bots.length, 8);
  assert.equal(new Set([...room.players.values()].map((p) => p.slot)).size, 10);
  assert.ok(room.view().players.filter((p) => p.bot).every((p) => p.level === null && !p.role && !Object.values(p.look).some((id) => id && g.S.ITEM[id].rank)));
  room.setReady(a.id, true); room.setReady(b.id, true); g.wait(100);
  assert.equal(room.state, 'COUNTDOWN'); assert.equal(room.plan.length, 4); assert.equal(room.practice, false);
  g.m.leave(room, a.id); g.m.leave(room, b.id);
  assert.equal(g.m.rooms.size, 0, 'son insan çıkınca oda kapanır'); assert.equal(g.crew.count, 0);
});

test('hazır diyen tek kişi de botlarla başlar; sunucu sınırı aşılmaz', async () => {
  const g = await setup({ max: 12 }), { room } = g;
  room.setReady(g.join(room, 1).id, true); g.wait(100);
  assert.equal(room.state, 'COUNTDOWN'); assert.equal(room.players.size, 10);
  const other = g.m.create({ quick: true }); other.setReady(g.join(other, 2).id, true); g.wait(100);
  assert.equal(other.players.size, 4); assert.equal(g.crew.count, 12);
});

test('kurulan oda: ayar, sahiplik insanda kalır, bot atılamaz, şov kısa kesilir', async () => {
  const g = await setup({ quick: false }), { room } = g, a = g.join(room, 1), b = g.join(room, 2);
  g.wait(9000); assert.equal(room.bots.length, 0, 'başta kapalı');
  assert.equal(room.setOption(a.id, { key: 'bots', value: true }), null); g.wait(6000);
  assert.equal(room.players.size, 10);
  const bot = room.bots[0].id;
  assert.equal(typeof room.kick(a.id, bot), 'string'); assert.equal(typeof room.giveHost(a.id, bot), 'string');
  assert.equal(room.setOption(a.id, { key: 'max', value: 5 }), null); assert.equal(room.players.size, 5);
  room.remove(a.id); assert.equal(room.hostId, b.id);
  g.wait(1000); assert.equal(room.start(b.id), null); g.wait(6200); assert.equal(room.state, 'RACING');
  assert.equal(typeof room.skip(b.id), 'string', 'insan yarışırken kesilmez');
  b.lastAt = g.clock.t; b.finish = null; room.eliminate(b, 'idle'); assert.ok(room.view().botsOnly);
  assert.equal(room.skip(b.id), null); assert.equal(room.state, 'LOBBY');
  g.wait(6000); assert.ok(room.bots.length); room.setOption(b.id, { key: 'bots', value: false }); assert.equal(room.bots.length, 0);
});

test('botsuz hızlı oyun: bot gelmez, yeterli kişi olunca geri sayım başlar, azalınca durur', async () => {
  const g = await setup(), { m, S } = g;
  for (const o of [{}, { squad: 2 }, { squad: 4 }, { extra: 'hide' }, { weekly: true }]) {
    const room = m.findQuick({ ...o, bots: false }), need = o.squad ? o.squad + 1 : 2, ps = [];
    assert.ok(room.quick && !room.wantBots);
    for (let i = 0; i < need; i++) {
      g.wait(25000); assert.equal(room.state, 'LOBBY'); assert.equal(room.endsAt, 0, 'eksikken sayım yok'); assert.equal(room.view().need, need);
      ps.push(g.join(room, i));
    }
    assert.ok(room.endsAt); assert.notEqual(m.findQuick(o), room, 'bot isteyen botsuz odaya girmez'); assert.equal(m.findQuick({ ...o, bots: false }), room);
    m.leave(room, ps.pop().id); g.wait(100); assert.equal(room.endsAt, 0); ps.push(g.join(room, 9));
    g.wait(20100); assert.equal(room.state, 'COUNTDOWN'); assert.equal(room.bots.length, 0); assert.equal(room.players.size, need); assert.equal(room.practice, false);
    for (const p of [...room.players.values()]) m.leave(room, p.id);
  }
  // Tek kişi hazır derse denemeye girer; Saklambaç tek kişiyle başlamaz
  const one = m.findQuick({ bots: false }); one.setReady(g.join(one, 1).id, true); g.wait(100); assert.equal(one.practice, true);
  g.join(one, 2); assert.equal(one.state, 'LOBBY'); g.wait(10100); assert.equal(one.state, 'COUNTDOWN');
  const h = m.findQuick({ extra: 'hide', bots: false }); h.setReady(g.join(h, 1).id, true); g.wait(30000); assert.equal(h.state, 'LOBBY');
  assert.ok(S.EXTRA.hide.MIN === 2);
});

test('sahibi başlatan hızlı oyun: kimse karışmaz, kendiliğinden başlamaz; bot ayarı lobide değişir', async () => {
  const g = await setup(), { m } = g, room = m.findQuick({ auto: false }), a = g.join(room, 1), b = g.join(room, 2);
  assert.notEqual(m.findQuick({}), room); assert.notEqual(m.findQuick({ auto: false }), room);
  g.wait(6000); assert.equal(room.players.size, 10, 'botlar beklemeden gelir'); assert.equal(room.endsAt, 0);
  b.ready = a.ready = true; g.wait(30000); assert.equal(room.state, 'LOBBY');
  assert.equal(typeof room.start(b.id), 'string'); assert.equal(typeof room.setOption(b.id, { key: 'bots', value: false }), 'string', 'yalnızca sahibi değiştirir');
  for (const [key, value] of [['mode', 'single'], ['open', true], ['max', 4], ['rule', null]]) assert.equal(typeof room.setOption(a.id, { key, value }), 'string', key);
  assert.equal(typeof room.kick(a.id, b.id), 'string', 'hızlı oyunda atma yok'); assert.equal(typeof room.setOption(a.id, { key: 'auto', value: 1 }), 'string');
  assert.equal(room.setOption(a.id, { key: 'bots', value: false }), null); assert.equal(room.players.size, 2); g.wait(5000); assert.equal(room.bots.length, 0);
  assert.equal(room.setOption(a.id, { key: 'auto', value: true }), null); assert.ok(room.endsAt); assert.equal(room.setOption(a.id, { key: 'auto', value: false }), null); assert.equal(room.endsAt, 0);
  assert.equal(room.start(a.id), null); assert.equal(room.state, 'COUNTDOWN'); assert.equal(room.entrants, 2); assert.equal(room.practice, false);
});

test('kurulan oda kendiliğinden başlayabilir: her modda botlu ya da botsuz', async () => {
  const g = await setup({ quick: false }), { m } = g;
  for (const mode of ['show', 'single', 'hide']) for (const bots of [false, true]) {
    const room = m.create({ open: true, bots, auto: true }), a = g.join(room, 1); if (mode !== 'show') assert.equal(room.setOption(a.id, { key: 'mode', value: mode }), null);
    if (!bots) { g.wait(25000); assert.equal(room.state, 'LOBBY', mode); assert.equal(room.endsAt, 0); g.join(room, 2); }
    if (mode === 'show') assert.equal(m.findQuick({ bots: false }) === room, !bots, 'botsuz isteyen botlu açık odaya girmez');
    g.wait(20200); assert.equal(room.state, 'COUNTDOWN', `${mode} ${bots}`); assert.equal(room.bots.length > 0, bots);
    room.enterLobby(); g.wait(20200); assert.equal(room.state, 'COUNTDOWN', 'sonraki oyun da kendiliğinden başlar');
    for (const p of [...room.humans]) m.leave(room, p.id);
  }
  const plain = m.create({ open: true }); g.join(plain, 1); g.join(plain, 2); g.wait(50000); assert.equal(plain.state, 'LOBBY'); assert.equal(plain.bots.length, 0);
});

test('ödül: botla taç ve tam coin yok, yeterli insan varsa tam ödül', async () => {
  const S = await load(), out = [], db = { tx: async () => { throw new Error('misafir turunda veritabanı kullanılmaz'); } }, r = new Rewards({ db, S, delays: [] });
  const race = (over) => ({ raceId: 'x', mapId: 'petek', final: true, practice: false, single: false, endedAt: 1e12, entrants: 1, bots: 9, memberCount: 0, rows: [{ userId: null, place: 1, time: null, qualified: true, won: true, active: true }, { bot: true, userId: null, place: 2, time: null }], ...over });
  const cfg = S.defaultConfig().race;
  await r.settle(race(), (row, o) => out.push(o));
  assert.deepEqual(out, [{ guest: true, crowns: 0, coins: Math.floor(cfg.first / 2) }]);
  await r.settle(race({ entrants: 3, memberCount: 1 }), (row, o) => out.push(o));
  assert.deepEqual(out[1], { guest: true, crowns: 1, coins: cfg.first });
});

test('gerçek iş parçacığı: tek insan ve dokuz bot, bot koşar ve tur biter', { timeout: 100000 }, async (tc) => {
  const g = await setup({ fake: false, quick: false }), { room } = g, a = g.join(room, 1);
  tc.after(() => g.crew.stop());
  room.setOption(a.id, { key: 'bots', value: true }); room.setOption(a.id, { key: 'pick', value: { slot: 'race', map: 'tepe' } });
  assert.equal(room.start(a.id), null); assert.equal(room.players.size, 10);
  let corrected = 0;
  const w = room.out.player; room.out.player = (id, ev, d) => { if (ev === 'correct') corrected++; w(id, ev, d); };
  const t0 = Date.now();
  await new Promise((ok, no) => { const i = setInterval(() => { g.m.tick(); if (room.state === 'ROUND_END' || room.state === 'FINISHED') { clearInterval(i); ok(); } else if (Date.now() - t0 > 90000) { clearInterval(i); no(new Error('tur bitmedi')); } }, 50); });
  const done = room.results.filter((x) => x.passed).length;
  tc.diagnostic(`${((Date.now() - t0) / 1000).toFixed(0)} sn, geçen ${done}, düzeltme ${corrected}, yoğunluk ${g.crew.busy.toFixed(2)}`);
  assert.ok(done >= 5); assert.ok(corrected < 5);
});
