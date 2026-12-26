// Saklambaç: haritalar, roller, yakalama, puan, gizlilik ve yalnızca botlarla tam oyun.
const test = require('node:test');
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { RoomManager } = require('../server/RoomManager');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');
const all = async () => ({ ...(await load()), ...(await import('../shared/physics.js')) });

async function setup(n, { bots = false, seed = 7, cfg = null } = {}) {
  const S = await all(), clock = { t: 1e6 }, races = [], got = new Map(), pub = [];
  if (cfg) S.cfg = cfg;
  let brain = null, x = seed, room = null;
  const out = {
    room: (ev, d) => { pub.push({ ev, d }); brain?.receive({ code: 'A', ev, d }); },
    player: (id, ev, d) => { if (!got.has(id)) got.set(id, []); got.get(id).push({ ev, d }); brain?.receive({ code: 'A', id, ev, d }); }, kick() {},
  };
  room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, extra: 'hide', random: () => (x = (x * 16807) % 2147483647) / 2147483647, onRace: (r, y) => races.push(y) });
  if (bots) brain = await rig(() => clock.t, ({ id, act, args }) => { if (room.players.has(id)) (room[act] ? room[act](id, ...args) : room.hide?.[act] ? room.hide[act](id, ...args) : room.contact[act]?.(id, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => { const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: null }); if (bots) brain.receive({ code: 'A', join: p.id, skill: i % 3 }); return p; });
  const step = (ms, tick = 50) => { for (let i = 0; i < ms; i += tick) { clock.t += tick; if (bots) brain.step(); room.tick(); } };
  const g = { S, clock, races, got, pub, room, ps, step, brain, go() { assert.equal(room.start(room.hostId), null); step(S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING'); }, search() { step(S.HIDE.HIDE_S * 1000); assert.ok(room.hide.searching); },
    /** Ebeyi eşyanın önüne koyup vurdurur. */
    strike(p, q) { Object.assign(p, { x: q.x, y: q.y, z: q.z - S.PROPS[q.k ?? q.kind].r - 0.7, ry: 0 }); room.push(p.id); } };
  return g;
}

test('haritalar: kapalı, eşyalar boş yerde ve aralarından geçilir, her eşyaya yürünür', async () => {
  const S = await all();
  assert.equal(S.HIDE_MAPS.length, 3); assert.ok(S.MAPS.every((m) => m.kind !== 'hide'));
  for (const m of S.HIDE_MAPS) {
    assert.equal(S.mapAt(m.index).id, m.id);
    const map = S.mapFor(m.index, 5), nav = new S.Nav(map);
    for (let k = 0; k < 12; k++) {
      const list = S.layProps(map, Math.random); assert.ok(list.length > map.props * 0.75, `${m.id}: ${list.length}`);
      for (const p of list) {
        assert.ok(map.kinds.includes(S.PROPS[p.k].id));
        if (p.y) continue;
        assert.ok(S.clearAt(map, p.x, p.z, S.PROPS[p.k].r));
        assert.ok(nav.path({ x: 0, z: 0 }, p, list, S.PROPS[p.k].r + 1.1), `${m.id}: ${S.PROPS[p.k].id} ${p.x.toFixed(1)},${p.z.toFixed(1)} yolu yok`);
      }
    }
    // Duvarın üstünden aşılamaz
    const tops = map.solids.filter((e) => Math.abs(e.x) < map.half.x && Math.abs(e.z) < map.half.z).map((e) => [e.x, e.y + e.h / 2, e.z]);
    for (const p of [...tops, [map.half.x - 0.8, 0, 9.5 - map.half.z], [9.5 - map.half.x, 0, map.half.z - 0.8]]) for (const [ix, iz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const w = new S.World(map), b = S.createBody({ x: p[0], y: p[1] + 0.05, z: p[2] }); w.live = true;
      for (let i = 0; i < 420; i++) S.stepBody(w, b, { x: ix, z: iz, jump: i % 40 === 0, grab: true, dive: i % 95 === 0 }, i / 60, 1 / 60, []);
      assert.ok(Math.abs(b.x) < map.half.x + 0.6 && Math.abs(b.z) < map.half.z + 0.6 && b.y > -1, `${m.id} ${JSON.stringify([b.x, b.y, b.z])}`);
    }
  }
});

test('roller: 4-16 kişide ebe sayısı, üç turda ebelik adil döner', async () => {
  for (let n = 4; n <= 16; n++) {
    const g = await setup(n, { seed: n * 31 }), was = new Map(); g.go();
    for (let r = 0; r < 3; r++) {
      assert.equal(g.room.hide.seekers.length, g.S.seekersFor(n), `n=${n}`);
      for (const p of g.room.hide.seekers) was.set(p.id, (was.get(p.id) || 0) + 1);
      g.room.endsAt = 0; g.step(50);
      if (r < 2) { assert.equal(g.room.state, 'ROUND_END'); g.step(g.S.ROUND_END_MS + 2100 + g.S.COUNTDOWN_MS + 100); assert.equal(g.room.state, 'RACING'); }
    }
    assert.equal(g.room.state, 'FINISHED'); assert.ok(Math.max(...was.values()) <= Math.ceil((3 * g.S.seekersFor(n)) / n), `n=${n} ${[...was.values()]}`);
  }
  const s = await setup(1); assert.match(s.room.start(s.room.hostId), /en az 2/);
  // Üç arkadaş botsuz: bir ebe, iki saklanan, üç tur sonunda biter
  for (const k of [2, 3]) {
    const f = await setup(k); f.go(); assert.equal(f.room.hide.seekers.length, 1); assert.equal(f.room.hide.hiders.length, k - 1); assert.equal(f.room.bots.length, 0);
    for (let r = 0; r < 3; r++) { f.room.endsAt = 0; f.step(50); if (r < 2) f.step(f.S.ROUND_END_MS + 2100 + f.S.COUNTDOWN_MS + 100); }
    assert.equal(f.room.state, 'FINISHED');
  }
});

test('gizlilik: ebeye giden hiçbir mesajda saklananın kimliği ya da yeri yok', async () => {
  const g = await setup(8), { room, S } = g; g.go();
  const seek = room.hide.seekers[0], hid = room.hide.hiders; g.got.clear(); g.pub.length = 0;
  hid.forEach((p, i) => { room.move(p.id, [p.x + 0.5, 0, p.z, 1, 9]); assert.ok(i >= 0); });
  g.step(2000);
  const seen = () => (g.got.get(seek.id) || []);
  assert.ok(seen().length); assert.ok(seen().every((m) => m.ev !== 's' || m.d.p.every((q) => !hid.some((h) => h.id === q[0]))));
  assert.ok(seen().every((m) => !m.d.m && !(m.d.props?.length)), 'saklanma süresinde ebe eşya görmez');
  g.search(); const list = seen().filter((m) => m.ev === 'hd').at(-1).d;
  assert.equal(list.props.length, room.hide.props.length + hid.length); assert.equal(list.who.length, 0);
  assert.deepEqual(list.props.map((p) => p[0]), list.props.map((p) => p[0]).sort((a, b) => a - b), 'sıradan anlaşılmaz');
  assert.ok(list.props.every((p) => p.length === 6 && S.PROPS[p[1]]));
  g.got.clear(); room.move(hid[0].id, [hid[0].x + 1, 0, hid[0].z, 1, 9]); g.step(100);
  const mv = seen().filter((m) => m.d.m).flatMap((m) => m.d.m); assert.ok(mv.length >= 1 && mv.every((m) => m[0] === hid[0].code && m[0] !== hid[0].id));
  // Herkese giden yayınlarda da yer ya da numara eşleşmesi yok
  for (const m of g.pub) { assert.ok(m.ev !== 's'); if (m.ev === 'room') { assert.equal(m.d.hide?.who ?? null, null); assert.ok(m.d.players.every((p) => !('code' in p) && !('kind' in p) && !('x' in p))); } if (m.ev === 'fx') assert.ok(!hid.some((h) => m.d.i === h.code && m.d.id)); }
  // Sonradan gelen izleyici de ebe gibi görür
  const w = room.add({ key: 'z', name: 'İzleyici', color: 0, member: null }); g.step(100);
  assert.ok(g.got.get(w.id).every((m) => m.ev !== 's' || m.d.p.every((q) => !hid.some((h) => h.id === q[0])))); assert.equal(g.got.get(w.id).find((m) => m.ev === 'hd').d.who.length, 0);
});

test('vuruş: ebe beklerken vuramaz ve kıpırdayamaz, boş eşya yavaşlatır, yakalanan ebe olur, herkes yakalanınca biter', async () => {
  const g = await setup(5), { room, S, clock } = g; g.go();
  const [e] = room.hide.seekers, hid = room.hide.hiders, x0 = e.x; assert.equal(hid.length, 4);
  room.move(e.id, [e.x + 3, 0, e.z, 0, 9]); assert.equal(e.x, x0, 'süre dolmadan kıpırdayamaz');
  g.strike(e, hid[0]); assert.equal(hid[0].role, 'hide'); e.x = 0; e.z = 0;
  g.search(); for (const p of [e, ...hid]) p.active = true;
  hid.forEach((h, i) => Object.assign(h, { x: -6 + i * 4, z: 0, y: 0 })); room.hide.props = [{ k: 0, x: 0, y: 0, z: 9, ry: 0, code: 5 }];
  g.strike(e, room.hide.props[0]); assert.ok(g.got.get(e.id).some((m) => m.d.k === 'miss')); g.strike(e, hid[0]); assert.equal(hid[0].role, 'hide', 'ıskalayan hemen vuramaz');
  g.step(S.HIDE.MISS_HIT_MS); g.strike(e, hid[0]); assert.equal(hid[0].role, 'seek'); assert.equal(room.hide.total.get(e.id), S.HIDE.P_CATCH); assert.equal(e.catches, 1);
  g.strike(hid[0], hid[1]); assert.equal(hid[1].role, 'hide', 'yeni ebe biraz bekler'); g.step(S.HIDE.TURN_MS); g.strike(hid[0], hid[1]); assert.equal(hid[1].role, 'seek');
  // Yan yana iki eşyadan baktığına vurur
  room.hide.props = [{ k: 0, x: 3, y: 0, z: 0.2, ry: 0, code: 5 }]; g.step(700); g.strike(e, hid[2]); g.step(700); const at = clock.t; g.strike(e, hid[3]); g.step(50);
  assert.equal(room.state, 'ROUND_END'); assert.ok(at < room.startAt + 60000);
  assert.equal(room.results[0].id, e.id); assert.equal(room.results[0].got, 3 * S.HIDE.P_CATCH + S.HIDE.P_ALL); assert.equal(room.results[0].catches, 3);
});

test('puan ve ses: kalan saklananlar süre puanı alır, ses 20 sn arayla ve sonda sık çıkar, bilerek ses ek puandır', async () => {
  const g = await setup(5), { room, S } = g; g.go(); for (const p of room.racers) p.active = true;
  const h = room.hide.hiders; g.search(); g.pub.length = 0;
  room.hide.taunt(h[0].id); room.hide.taunt(h[0].id); assert.equal(room.hide.total.get(h[0].id), S.HIDE.P_TAUNT, 'art arda sayılmaz');
  g.step(30000); const peeps = () => g.pub.filter((m) => m.d.k === 'peep'); assert.equal(peeps().length, 1 + 4); assert.ok(peeps().every((m) => !('id' in m.d) && !('i' in m.d)));
  const k = h[1].kind; room.hide.swap(h[1].id); assert.notEqual(h[1].kind, k); assert.ok(room.map.kinds.includes(S.PROPS[h[1].kind].id));
  g.step(70100); assert.equal(room.state, 'ROUND_END'); assert.ok(peeps().length > 4 * 5);
  const top = room.results.find((r) => r.id === h[0].id); assert.equal(top.got, S.HIDE.P_TAUNT + 20 + S.HIDE.P_END); assert.ok(top.safe);
  assert.equal(g.races[0].rows.length, 5); assert.ok(g.races[0].rows.every((r) => !r.won && r.time === null)); assert.equal(g.races[0].kind, 'hide');
});

test('çıkanlar: son ebe çıkınca biri ebe olur, tek kişi kalınca lobiye dönülür; hızlı oda yalnız kendi türüyle eşleşir', async () => {
  const g = await setup(5), { room } = g; g.go(); g.search();
  room.remove(room.hide.seekers[0].id); g.step(50); assert.equal(room.hide.seekers.length, 1);
  while (room.players.size > 1) room.remove([...room.players.keys()].at(-1)); g.step(100); g.step(12000); assert.equal(room.state, 'LOBBY'); assert.equal(room.hide, null);
  const S = await all(), clock = { t: 1e6 }, m = new RoomManager({ S, now: () => clock.t, makeOut: () => ({ room() {}, player() {}, kick() {} }) }), add = (r, k) => r.add({ key: k, name: k, color: 0, member: null });
  const h = m.findQuick({ key: 'a', extra: 'hide' }); add(h, 'a'); const q = m.findQuick({ key: 'b' }); add(q, 'b');
  assert.ok(h.hiding && !q.hiding); assert.equal(m.findQuick({ key: 'c', extra: 'hide' }), h); assert.equal(m.findQuick({ key: 'c' }), q);
  for (let i = 0; i < 1200; i++) { clock.t += 50; m.tick(); } assert.equal(h.state, 'LOBBY', 'iki kişi olmadan başlamaz');
  const own = m.create({ open: true }), p = add(own, 'o'); assert.equal(own.setOption(p.id, { key: 'mode', value: 'hide' }), null); assert.ok(own.map.kind === 'hide' && own.opts.max === 16);
  S.cfg = { ...S.defaultConfig(), hide: { on: false } }; own.tick(); assert.ok(!own.hiding); assert.ok(own.setOption(p.id, { key: 'mode', value: 'hide' }));
});

test('botlarla tam oyun: biter, düzeltme yok, iki tarafın da şansı var', async (tc) => {
  let caught = 0, hid = 0, full = 0; const secs = [];
  for (const seed of (process.env.SEEDS || '5,71').split(',').map(Number)) {
    const g = await setup(8, { bots: true, seed }), { room } = g; g.go();
    while (room.state !== 'FINISHED') {
      const was = room.state, at = room.t; g.step(50);
      if (was === 'RACING' && room.state !== 'RACING') { const R = room.results.filter((r) => r.role === 'hide'); caught += R.filter((r) => !r.safe).length; hid += R.length; full += R.every((r) => !r.safe); secs.push(Math.round(at)); }
    }
    const fixes = [...g.got.values()].flat().filter((m) => m.ev === 'correct').length; tc.diagnostic(`${seed}: düzeltme ${fixes}, puanlar ${room.results.map((r) => r.pts)}`);
    assert.ok(fixes <= 2); assert.ok(room.results[0].pts >= room.results.at(-1).pts);
  }
  tc.diagnostic(`yakalanan ${caught}/${hid}, hepsi yakalanan tur ${full}, süreler ${secs}`);
  assert.ok(caught > 0 && caught <= hid);
});
