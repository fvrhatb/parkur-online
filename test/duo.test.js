// Ortak kutlamalar: davet, katılma, süre, uzaklaşma, engel, eşzamanlı katılma ve taş kağıt makas.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');

async function setup(n, seed = 5) {
  const S = await load(), clock = { t: 1e6 }, sent = [], duos = []; let x = seed;
  const out = { room: (ev, d) => { for (const p of room.players.values()) sent.push({ id: p.id, ev, d }); }, player: (id, ev, d) => sent.push({ id, ev, d }), kick() {} };
  const room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, random: () => (x = (x * 16807) % 2147483647) / 2147483647, onDuo: (r, p, q) => duos.push([p.id, q.id]) });
  const ps = Array.from({ length: n }, (_, i) => { const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: { id: 10 + i, level: 1, emotes: [] } }); Object.assign(p, { x: i, y: 0, z: 0 }); return p; });
  return { S, clock, room, ps, sent, duos, c: room.contact, fx: (id, k) => sent.filter((m) => m.id === id && m.ev === 'fx' && m.d.k === k).map((m) => m.d), wait: (ms) => { for (let i = 0; i < ms; i += 50) { clock.t += 50; room.tick(); } } };
}

test('davet ve katılma: uzaktaki katılamaz, iki kişiden ilki eşleşir, üyelere sayılır', async () => {
  const g = await setup(4), [a, b, c, d] = g.ps; d.x = 9;
  g.c.ask(a.id, 'duo_five'); assert.equal(g.fx(b.id, 'duo').length, 1);
  g.c.join(d.id, a.id); g.c.join(a.id, a.id); assert.equal(g.fx(a.id, 'duoGo').length, 0);
  g.c.join(b.id, a.id); g.c.join(c.id, a.id); assert.deepEqual(g.fx(a.id, 'duoGo'), [{ k: 'duoGo', id: a.id, by: b.id, e: 'duo_five' }]); assert.deepEqual(g.duos, [[b.id, a.id]]);
  // Yan yana aynı kutlamayı başlatan ikinci kişi doğrudan katılır
  g.c.ask(b.id, 'duo_hug'); g.c.ask(c.id, 'duo_hug'); assert.equal(g.fx(a.id, 'duoGo').at(-1).by, c.id);
});

test('süre dolunca yalnız biter, uzaklaşınca sessizce kalkar, yarışta çalışmaz', async () => {
  const g = await setup(4), [a, b] = g.ps;
  g.c.ask(a.id, 'duo_dance'); g.wait(5900); assert.equal(g.fx(b.id, 'duoEnd').length, 0); g.wait(200); assert.deepEqual(g.fx(b.id, 'duoEnd'), [{ k: 'duoEnd', id: a.id }]);
  g.c.join(b.id, a.id); assert.equal(g.fx(a.id, 'duoGo').length, 0);
  g.c.ask(a.id, 'duo_dance'); a.x += 1; g.wait(100); assert.equal(g.fx(b.id, 'duoEnd').at(-1).quiet, true); a.x -= 1;
  for (const p of g.ps) p.ready = true;
  g.wait(6000); g.room.start(g.room.hostId); g.wait(g.S.COUNTDOWN_MS + 200); assert.equal(g.room.state, 'RACING'); const n = g.fx(b.id, 'duo').length;
  g.c.ask(a.id, 'duo_five'); assert.equal(g.fx(b.id, 'duo').length, n);
});

test('engellenen daveti görmez ve katılamaz; parası verilmeyen kutlama başlatılamaz', async () => {
  const g = await setup(3), [a, b, c] = g.ps;
  g.c.ask(a.id, 'duo_five', [b.member.id]); assert.equal(g.fx(b.id, 'duo').length, 0); assert.equal(g.fx(c.id, 'duo').length, 1);
  g.c.join(b.id, a.id); assert.equal(g.fx(c.id, 'duoGo').length, 0); g.wait(6100);
  for (const e of ['duo_lift', 'yok', '__proto__', null]) g.c.ask(a.id, e); assert.equal(g.fx(c.id, 'duo').length, 1);
  g.wait(6000); a.member.emotes = ['duo_lift']; g.c.ask(a.id, 'duo_lift'); assert.equal(g.fx(c.id, 'duo').length, 2);
  g.c.say(a.id, 'duo_five'); assert.equal(g.fx(c.id, 'emote').length, 0, 'tek kişilik ifade olarak gönderilemez');
});

test('taş kağıt makas: sonuç sunucudan, kurala uygun ve üç sonuç da çıkıyor', async () => {
  const g = await setup(2), [a, b] = g.ps, seen = new Set(); a.member.emotes = ['duo_rps'];
  for (let i = 0; i < 40; i++) {
    g.wait(6000); g.c.ask(a.id, 'duo_rps'); g.c.join(b.id, a.id);
    const { h, w } = g.fx(a.id, 'duoGo').at(-1), beats = (x, y) => (x === 1 && y === 0) || (x === 2 && y === 1) || (x === 0 && y === 2);
    assert.equal(w, h[0] === h[1] ? 0 : beats(h[0], h[1]) ? a.id : b.id); seen.add(w);
  }
  assert.equal(seen.size, 3);
});

test('bot, yanındaki davete katılır', async () => {
  const g = await setup(1), [a] = g.ps, { room, S, clock } = g; let brain = null;
  brain = await rig(() => clock.t, ({ id, act, args }) => (room[act] ? room[act](id, ...args) : room.contact[act]?.(id, ...args)));
  const out = room.out, r0 = out.room, p0 = out.player; out.room = (ev, d) => { r0(ev, d); brain.receive({ code: 'A', ev, d }); }; out.player = (id, ev, d) => { p0(id, ev, d); brain.receive({ code: 'A', id, ev, d }); };
  const b = room.add({ key: 'b', name: 'Bot', color: 1, member: null, bot: true }); brain.receive({ code: 'A', join: b.id, skill: 1 }); room.sync();
  let joined = 0;
  for (let k = 0; k < 12; k++) { for (let i = 0; i < 130; i++) { clock.t += 50; brain.step(); room.tick(); if (i < 5) Object.assign(a, { x: b.x + 1, y: b.y, z: b.z }); if (i === 5) { a.said = []; g.c.ask(a.id, 'duo_five'); } } joined = g.fx(a.id, 'duoGo').length; }
  assert.ok(joined >= 4, `12 davetten ${joined}`); assert.ok(S.DUOS.length === 6);
});
