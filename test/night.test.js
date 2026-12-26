// Mini oyun gecesi: puan, eşitlik, gizlilik, çıkan oyuncu, ayarlar ve botlarla bütün oyunlar.
const test = require('node:test');
const assert = require('node:assert');
const { modeRig } = require('./modeRig');

/** Yalnızca verilen oyunlarla gece kurar. */
async function night(n, only, opt) {
  const g = await modeRig('night', n, opt); g.room.opts.night = { n: 4, off: only ? g.S.GAME_IDS.filter((x) => !only.includes(x)) : [] };
  g.gm = (k) => g.pub.filter((e) => e.ev === 'gm' && e.d.k === k);
  g.put = (p, x, z, y = 0) => Object.assign(p, { x, y, z, active: true });
  return g;
}

test('puan: eşitler aynı puanı alır, son oyun iki katıdır; kapatılan oyun çıkmaz', async () => {
  const { S } = await night(2);
  const r = S.scoreGame([{ id: 'a', v: 5 }, { id: 'b', v: 9 }, { id: 'c', v: 5 }, { id: 'd', v: 1 }]);
  assert.deepEqual(['b', 'a', 'c', 'd'].map((k) => r.get(k).pts), [10, 7, 7, 4]); assert.deepEqual(['a', 'c', 'd'].map((k) => r.get(k).rank), [2, 2, 4]);
  assert.equal(S.scoreGame([{ id: 'a', v: 1 }], true).get('a').pts, 20);
  for (let i = 0; i < 30; i++) { const l = S.pickGames(6, ['buz', 'isik'], Math.random); assert.equal(new Set(l).size, 6); assert.ok(!l.includes('buz') && !l.includes('isik')); }
  assert.equal(S.pickGames(8, ['buz'], Math.random).length, 7);
});

test('en az iki kişi ister; ayarlar denetlenir', async () => {
  const g = await night(1); assert.match(g.room.start(g.room.hostId), /en az 2/);
  const { room } = g; for (const v of [{ n: 5, off: [] }, { n: 4, off: 'x' }, null, { n: 4, off: g.S.GAME_IDS }]) { room.setOption(room.hostId, { key: 'games', value: v }); assert.ok([4, 6, 8].includes(room.opts.night.n) && Array.isArray(room.opts.night.off) && room.opts.night.off.length < 8, JSON.stringify(v)); }
});

test('Sandalye Kapmaca: yer önceden söylenmez, bir minder bir kişiliktir', async () => {
  const g = await night(4, ['sandalye']); g.go(); g.step(1000);
  assert.equal(g.gm('music').length, 1); assert.deepEqual(Object.keys(g.gm('music')[0].d).sort(), ['k', 'round'], 'susacağı an sızmaz'); assert.equal(g.gm('seats').length, 0);
  g.step(8500); const pads = g.gm('seats')[0].d.pads; assert.equal(pads.length, g.S.seatsFor(4));
  g.ps.forEach((p) => g.put(p, 10.5, 10.5)); g.put(g.ps[0], pads[0][0], pads[0][1]); g.put(g.ps[1], pads[0][0] + 0.4, pads[0][1]); g.step(100);
  assert.deepEqual(g.gm('sit').map((e) => e.d.id), [g.ps[0].id]); assert.ok((g.room.game.got.get(g.ps[0].id)) > 9); assert.equal(g.room.game.got.get(g.ps[1].id), 0);
});

test('Renk Hafızası: sıra yalnızca yanarken gönderilir, yanlış basan o turda durur', async () => {
  const g = await night(2, ['renk']); g.go(); g.step(600); const [a, b] = g.ps; g.put(a, 0, 0); g.put(b, 0, 0);
  assert.equal(g.gm('flash').length, 0); g.step(5000); const seq = g.gm('flash').map((e) => e.d.c); assert.equal(seq.length, 3); assert.equal(g.gm('press').length, 1); assert.ok(!JSON.stringify(g.gm('press')).includes('seq'));
  const N = g.S.NIGHT, on = (p, c) => { g.put(p, ...N.PADS[c]); g.step(50); g.put(p, 0, 0); g.step(50); };
  on(a, seq[0]); on(a, seq[1]); on(b, (seq[0] + 1) % 4); on(b, seq[0]);
  const got = g.room.game.got; assert.ok(got.get(a.id) >= 2); assert.equal(got.get(b.id), 0);
});

test('Bomba Pası: değince geçer, hemen geri dönmez, patlayacağı an sızmaz', async () => {
  const g = await night(3, ['bombapasi']); g.go(); g.ps.forEach((p, i) => g.put(p, i * 6 - 6, 0)); g.step(1700);
  const G = g.room.game, first = g.gm('hold')[0].d; assert.deepEqual(Object.keys(first).sort(), ['ids', 'k']); const h = first.ids[0], o = g.ps.find((p) => p.id !== h), p = g.ps.find((q) => q.id === h);
  g.step(800); g.put(o, p.x + 0.6, p.z); g.step(100); assert.deepEqual(G.bombs, [o.id]); g.step(500); assert.deepEqual(G.bombs, [o.id], 'geri dönmez');
  // Bombayı taşıyan çıkınca oyun takılmaz
  g.room.remove(o.id); g.step(20000); assert.ok(g.gm('hold').length > 2 || g.room.state !== 'RACING');
});

test('Kırmızı Işık: kıpırdayan başa döner, duran dönmez, çizgiye varan biter', async () => {
  const g = await night(2, ['isik']); g.go(); const [a, b] = g.ps, G = g.room.game; g.put(a, 0, 5); g.put(b, 2, 5);
  for (let i = 0; i < 400 && !G.red; i++) g.step(50); g.step(700); assert.ok(G.red); a.z += 0.6; g.step(100);
  assert.deepEqual(g.gm('caught').map((e) => e.d.id), [a.id]); assert.ok(a.z < 0); assert.equal(b.z, 5);
  for (let i = 0; i < 200 && G.red; i++) g.step(50); b.z = g.S.NIGHT.TRACK + 0.2; g.step(100); assert.deepEqual(g.gm('in').map((e) => [e.d.id, e.d.n]), [[b.id, 1]]); assert.ok(G.got.get(b.id) > 900);
  for (const e of g.gm('light')) assert.deepEqual(Object.keys(e.d).sort(), ['k', 'red'], 'ne zaman değişeceği sızmaz');
});

test('Balon Avı ve Işıkta Kal: değen ve içinde duran kazanır', async () => {
  const g = await night(2, ['balon']); g.go(); g.step(800); const G = g.room.game, b = G.balls[0], [a, c] = g.ps, was = G.balls.length; g.put(c, 11.5, -11.5); g.put(a, b.x, b.z, b.y - 0.85); const base = G.got.get(a.id); g.step(50); assert.ok(G.got.get(a.id) > base); assert.equal(G.balls.length, was);
  const s = await night(2, ['spot']); s.go(); const [p, q] = s.ps; for (let i = 0; i < 100; i++) { const l = s.S.legAt(s.room.game.leg || { x0: 0, z0: 0, x: 0, z: 0, t0: 0, t1: 1 }, s.room.t); s.put(p, l.x, l.z); s.put(q, 10.8, 10.8); s.step(50); }
  assert.ok(s.room.game.got.get(p.id) > 4); assert.ok(s.room.game.got.get(q.id) < 0.5);
});

test('Buz Pisti: düşen geceden elenmez, sonraki oyunda döner; tek kalan oyunu bitirir', async () => {
  const g = await night(3, ['buz', 'spot']); g.room.random = g.room.random; g.go();
  if (g.room.map.mini !== 'buz') { g.room.endsAt = 0; g.step(50); g.step(g.S.NIGHT.END_MS + 2500 + g.S.COUNTDOWN_MS); }
  assert.equal(g.room.map.mini, 'buz'); const G = g.room.game; g.step(300); G.fell(g.ps[0]); assert.equal(g.ps[0].racer, false); assert.ok(g.room.alive.includes(g.ps[0]));
  G.fell(g.ps[1]); g.step(200); assert.notEqual(g.room.state, 'RACING'); assert.equal(g.room.results.find((r) => r.id === g.ps[2].id).rank, 1);
});

test('Tam Zamanında: gecikme hesaba katılır, uydurma an kabul edilmez', async () => {
  const g = await night(3, ['zaman']); g.go(); g.step(1200); const G = g.room.game, [a, b, c] = g.ps, goal = G.from + G.goal;
  g.step((goal - g.room.t) * 1000 + 300); G.tap(a.id, goal); G.tap(b.id, goal + 0.3); G.tap(c.id, NaN); assert.ok(a.off < 0.01); assert.ok(Math.abs(b.off - 0.3) < 0.06); assert.ok(!c.tapped);
  G.tap(a.id, goal + 5); assert.ok(a.off < 0.01, 'bir kez basılır'); g.step(2500); const t = g.gm('times')[0].d.list; assert.equal(t.find(([id]) => id === c.id)[1], null);
  // Çok önce basmış gibi göstermek işe yaramaz
  const h = await night(2, ['zaman']); h.go(); h.step(1200); const H = h.room.game, end = H.from + H.goal; h.step((end - h.room.t) * 1000 + 1500); H.tap(h.ps[0].id, end); assert.ok(h.ps[0].off > 0.8);
});

test('oyuncu çıkınca sürer, bire düşünce gece biter; bitirme ödülsüzdür', async () => {
  const g = await night(3); g.go(); g.step(1000); g.room.remove(g.ps[1].id); g.step(500); assert.equal(g.room.state, 'RACING');
  const n = g.races.length; g.room.game.end(true); assert.equal(g.races.length, n);
  const h = await night(2); h.go(); h.step(1000); h.room.remove(h.ps[1].id); for (let i = 0; i < 140 && h.room.state !== 'FINISHED' && h.room.state !== 'LOBBY'; i++) h.step(500); assert.ok(['FINISHED', 'LOBBY'].includes(h.room.state), h.room.state);
});

for (const n of [2, 8]) test(`botlar: ${n} kişiyle sekiz oyun sonuna kadar oynanır`, async () => {
  const g = await modeRig('night', n, { bots: true, seed: n * 13 }); g.room.opts.night = { n: 8, off: [] }; g.go(); const seen = new Set();
  for (let i = 0; i < 900 && g.room.state !== 'FINISHED'; i++) { seen.add(g.room.map.mini); g.step(1000); }
  assert.equal(g.room.state, 'FINISHED'); assert.equal(seen.size, 8); assert.equal(g.room.results.length, n);
  const pts = g.room.results.map((r) => r.pts); assert.deepEqual(pts, [...pts].sort((a, b) => b - a)); assert.ok(pts[0] > pts.at(-1));
  assert.equal(g.races.length, 1); assert.equal(g.races[0].extra.mode, 'night'); assert.equal([...g.got.values()].flat().filter((e) => e.ev === 'correct').length < 30 * n, true);
});
