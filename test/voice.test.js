// Sesli sohbet: kanallar, geçişler, engel, sınırlar, IP gizleme, susturma ve aktarma bilgisi.
const test = require('node:test');
const assert = require('node:assert');
const { Voice, Ice, cleanSignal } = require('../server/voice');
const { Parties } = require('../server/party');

const settle = () => new Promise((r) => setTimeout(r, 5));
function rig({ relay = false, blocked = [], pals = [], slow = 0 } = {}) {
  const parties = new Parties({ presence: { status: () => 'online', emit() {} }, brief: () => null }), sw = { on: true }, clock = { t: 1e6 };
  const v = new Voice({
    parties, on: () => sw.on, now: () => clock.t, ice: { relay, servers: async () => ['x'] },
    blocks: async (id, others) => { if (slow) await new Promise((r) => setTimeout(r, slow)); return others.filter((o) => blocked.some(([a, b]) => (a === id && b === o) || (a === o && b === id))); },
    friends: async (a, b) => pals.some(([x, y]) => (x === a && y === b) || (x === b && y === a)),
  });
  let n = 0;
  const conn = (userId, room = null) => {
    const c = { key: userId ? 'u' + userId : 's' + ++n, userId, r: room, p: 0, ban: false, got: [], emit: (ev, d) => c.got.push([ev, d]), room: () => c.r, pid: () => c.p, banned: () => c.ban, info: () => ({ uid: userId, name: 'P' + (userId || n), color: 0, look: null }) };
    c.view = () => c.got.filter(([e]) => e === 'vc').at(-1)[1]; c.ev = (e) => c.got.filter(([x]) => x === e).map(([, d]) => d);
    v.add(c); return c;
  };
  const party = (...ids) => { for (const x of ids.slice(1)) { parties.invites.set(ids[0] + '>' + x, Infinity); parties.accept(x, ids[0]); } };
  const room = (o = {}) => ({ code: 'ABCDE', quick: false, open: false, comp: null, running: false, players: new Map(), hostId: 1, ...o });
  const enter = (c, r, p, o = {}) => { c.r = r; c.p = p; r.players.set(p, { id: p, squad: null, team: null, ...o }); };
  return { v, sw, clock, conn, party, room, enter, parties };
}
const ICE = (type) => ({ ice: { candidate: `candidate:1 1 udp 1 1.2.3.4 5 typ ${type} raddr 9.9.9.9 rport 7`, sdpMid: '0', sdpMLineIndex: 0 } });

test('grup kanalı: yalnızca grup üyeleri görür, dışarıdakine mesaj gitmez, hızlı odaya geçince sürer', async () => {
  const g = rig(), [a, b, x] = [g.conn(1), g.conn(2), g.conn(3)];
  assert.match((await g.v.join(a)).error, /gruba/);
  g.party(1, 2); assert.deepEqual((await g.v.join(a)).ice, ['x']); await g.v.join(b);
  assert.equal(a.view().at, 'party'); assert.deepEqual(a.view().peers.map((p) => p.uid), [2]);
  g.v.signal(a, b.vid, ICE('host')); assert.equal(b.ev('vs').length, 1); assert.equal(b.ev('vs')[0].from, a.vid);
  g.v.signal(x, b.vid, ICE('host')); g.v.signal(a, 999, ICE('host')); assert.equal(b.ev('vs').length, 1);
  const vid = a.vid, q = g.room({ quick: true }); g.enter(a, q, 1); g.v.tick(); await settle(); assert.equal(a.vid, vid); assert.equal(a.view().at, 'party');
  g.v.tick(); assert.deepEqual(x.view().opts, []);
  g.parties.leave(2); g.v.tick(); await settle(); assert.equal(b.view().at, null); assert.equal(a.view().at, null, 'tek kişi kalan grup dağılır');
});

test('özel oda: misafir de konuşur, odaya girince geçilir, açık oda ve turnuvada kanal yok', async () => {
  const g = rig(), [a, b, m] = [g.conn(1), g.conn(2), g.conn(null)]; g.party(1, 2); await g.v.join(a); await g.v.join(b);
  const r = g.room(); g.enter(a, r, 1); g.enter(m, r, 2); assert.ok((await g.v.join(m)).ok); g.v.tick(); await settle();
  assert.equal(a.view().at, 'room'); assert.equal(a.view().peers.length, 1); assert.equal(b.view().peers.length, 0);
  g.v.state(a, { want: 'party' }); g.v.tick(); await settle(); assert.equal(a.view().at, 'party');
  r.open = true; g.v.tick(); await settle(); assert.equal(m.view().at, null);
  r.open = false; r.comp = { kind: 'cup' }; assert.deepEqual(g.v.options(m), []); assert.deepEqual(g.v.options(a).map((o) => o.k), ['party']);
});

test('takım kanalı: aktarma yoksa kapalı, varsa seçilince girilir ve yabancıyla yalnızca aktarma', async () => {
  const off = rig(), z = off.conn(1); off.enter(z, off.room({ quick: true, running: true, squads: {} }), 1, { squad: 0 }); assert.deepEqual(off.v.options(z), []);
  const g = rig({ relay: true, pals: [[1, 2]] }), r = g.room({ quick: true, running: true, squads: {} }), [a, b, c, d] = [1, 2, 3, 4].map((i) => g.conn(i));
  [a, b, c, d].forEach((x, i) => g.enter(x, r, i + 1, { squad: i === 3 ? 1 : 0 }));
  assert.match((await g.v.join(a)).error, /gruba/, 'kendiliğinden girilmez');
  for (const x of [a, b, c, d]) assert.ok((await g.v.join(x, { want: 'team' })).ok);
  assert.deepEqual(a.view().peers.map((p) => [p.uid, p.relay]), [[2, false], [3, true]]);
  g.v.signal(a, c.vid, ICE('host')); g.v.signal(a, c.vid, ICE('srflx')); assert.equal(c.ev('vs').length, 0, 'IP içeren yol iletilmez');
  g.v.signal(a, c.vid, ICE('relay')); assert.doesNotMatch(c.ev('vs')[0].d.ice.candidate, /9\.9\.9\.9/);
  g.v.signal(a, b.vid, ICE('host')); assert.equal(b.ev('vs').length, 1);
});

test('engel: birbirini görmezler, sonradan konunca hemen ayrılırlar, aynı anda girişte de geçerli', async () => {
  for (const slow of [0, 3]) {
    const g = rig({ blocked: [[2, 1]], slow }), [a, b, c] = [1, 2, 3].map((i) => g.conn(i)); g.party(1, 2, 3);
    await Promise.all([a, b, c].map((x) => g.v.join(x)));
    assert.deepEqual([a, b, c].map((x) => x.view().peers.map((p) => p.uid).sort()), [[3], [3], [1, 2]]);
    g.v.signal(a, b.vid, ICE('host')); assert.equal(b.ev('vs').length, 0);
    g.v.block(3, 1); assert.deepEqual(a.view().peers, []); assert.deepEqual(c.view().peers.map((p) => p.uid), [2]);
  }
});

test('ses yasağı, panelden kapatma, ikinci pencere ve kalabalık', async () => {
  const g = rig(), a = g.conn(1), a2 = g.conn(1), b = g.conn(2); g.party(1, 2); await g.v.join(a); await g.v.join(b);
  await g.v.join(a2); assert.equal(a.on, false); assert.match(a.ev('vcOut')[0].msg, /başka bir pencerede/); assert.equal(b.view().peers.length, 1);
  b.ban = true; g.v.tick(); assert.equal(b.on, false); assert.match(b.ev('vcOut')[0].msg, /yetkili/); assert.match((await g.v.join(b)).error, /yetkili/); assert.equal(b.view().no, 'ban');
  g.sw.on = false; g.v.tick(); assert.equal(a2.on, false); assert.match((await g.v.join(a2)).error, /kapalı/); assert.equal(g.v.channels.size, 0);
  const h = rig(), r = h.room(); let last;
  for (let i = 1; i <= 13; i++) { const c = h.conn(null); h.enter(c, r, i); last = await h.v.join(c); assert.equal(!!last.error, i === 13); }
  const k = rig({ slow: 2 }), q = k.room(), cs = Array.from({ length: 15 }, (_, i) => { const c = k.conn(i + 1); k.enter(c, q, i + 1); return c; });
  const res = await Promise.all(cs.map((c) => k.v.join(c))); assert.equal(res.filter((x) => x.ok).length, 12, 'aynı anda girince de sınır aşılmaz');
});

test('oda sahibi susturur; başkası yapamaz; ses paneli sınırlı', async () => {
  const g = rig(), r = g.room(), [a, b] = [g.conn(null), g.conn(null)]; g.enter(a, r, 1); g.enter(b, r, 2); await g.v.join(a); await g.v.join(b);
  assert.match(g.v.hush(b, a.vid, true), /sahibi/); assert.equal(g.v.hush(a, b.vid, true), null);
  assert.equal(b.view().hushed, true); assert.equal(a.view().peers[0].hush, true);
  g.v.fx(b, 1); assert.equal(a.ev('vfx').length, 0);
  g.v.fx(a, 1); g.v.fx(a, 2); for (const n of [-1, 99, '1', null]) { g.clock.t += 6000; g.v.fx(a, n); } assert.equal(b.ev('vfx').length, 1);
  g.v.drop(b); await g.v.join(b).catch(() => {}); const c = g.conn(null); c.key = b.key; g.enter(c, r, 3); await g.v.join(c); assert.equal(c.view().hushed, true, 'çıkıp girince susturma kalkmaz');
});

test('tanıştırma mesajı: bozuk veri geçmez, taşkın kesilir', async () => {
  for (const d of [null, 1, {}, { sdp: { type: 'x', sdp: '' } }, { sdp: { type: 'offer', sdp: 'a'.repeat(9000) } }, { sdp: { type: 'offer', sdp: 'v=0\r\nm=video 9 X' } }, { ice: { candidate: 5 } }]) assert.equal(cleanSignal(d, false), null);
  assert.deepEqual(cleanSignal({ sdp: { type: 'offer', sdp: 'v=0\r\na=candidate:1 1 udp 1 1.2.3.4 5 typ host\r\nm=audio 9 X' }, kötü: 1 }, true), { sdp: { type: 'offer', sdp: 'v=0\r\nm=audio 9 X' } });
  const g = rig(), [a, b] = [g.conn(1), g.conn(2)]; g.party(1, 2); await g.v.join(a); await g.v.join(b);
  for (let i = 0; i < 900; i++) g.v.signal(a, b.vid, { again: 1 }); assert.equal(b.ev('vs').length, 400);
});

test('kopup dönen, odasına girince kanalına geri alınır', async () => {
  const g = rig(), r = g.room(), a = g.conn(1); assert.ok((await g.v.join(a, { back: true })).ok); assert.equal(a.on, true); assert.equal(a.view().at, null);
  g.enter(a, r, 1); g.v.tick(); await settle(); assert.equal(a.view().at, 'room');
});

test('aktarma bilgisi: anahtar tarayıcıya gitmez, saklanır, hata olunca oyun sürer', async () => {
  let calls = 0, fail = false; const clock = { t: 1 };
  const get = async (url, o) => { calls++; if (fail) throw new Error('yok'); assert.match(url, /\/keys\/ID\//); assert.equal(o.headers.Authorization, 'Bearer GIZLI'); return { ok: true, json: async () => ({ iceServers: [{ urls: ['turn:x:53?transport=udp', 'turn:x:3478?transport=udp'], username: 'u', credential: 'c' }] }) }; };
  const ice = new Ice({ env: { CF_TURN_KEY_ID: 'ID', CF_TURN_KEY_TOKEN: 'GIZLI' }, fetch: get, now: () => clock.t });
  const l = await ice.servers(); await ice.servers(); assert.equal(calls, 1); assert.equal(ice.relay, true); assert.deepEqual(l[0].urls, ['turn:x:3478?transport=udp']); assert.doesNotMatch(JSON.stringify(l), /GIZLI/);
  clock.t += 5 * 3600e3; fail = true; assert.equal((await ice.servers()).length, 1);
  const none = new Ice({ env: {} }); assert.equal(none.relay, false); assert.match((await none.servers())[0].urls, /^stun:/);
});
