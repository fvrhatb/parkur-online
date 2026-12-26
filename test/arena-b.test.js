const test = require('node:test');
const assert = require('node:assert');
const { load, drive } = require('./driver');

for (const id of ['esles', 'petek']) test(`${id}: hareketsiz düşer, kaçan belirgin uzun dayanır`, async (tc) => {
  const S = await load(), i = S.MAPS.findIndex((m) => m.id === id);
  let still = 0, moving = 0;
  const N = 3;
  for (let n = 0; n < N; n++) {
    const map = S.mapFor(i, n * 7919 + 1), a = drive(S, map, { idle: true, slot: n * 5 }), b = drive(S, map, { slot: n * 5 });
    assert.ok(a.time < 45, `${id} hareketsiz ${a.time}`);
    still += a.time / N; moving += b.time / N;
  }
  tc.diagnostic(`${id}: hareketsiz ${still.toFixed(0)} sn, oynayan ${moving.toFixed(0)} sn`);
  assert.ok(moving > still * 1.8, `${still} / ${moving}`);
});


test('uçan taç: ilk alçalışta alınamaz, sonra alınır; her iniş bir öncekinden alçak', async () => {
  const S = await load(), map = S.mapFor(S.MAPS.findIndex((m) => m.id === 'ucantac'), 3), f = map.flying;
  // Orta zeminden ve tümsekten en yüksek zıplama
  const floor = { x: 0.8, z: 0, y: 1.2 + 1.9 }, perch = { x: 0, z: 0, y: 2 + 1.9 }, low = (k) => f.wait + (k + 0.5) * f.period;
  assert.ok(!S.crownInReach(map, low(0), perch)); assert.ok(S.crownInReach(map, low(1), perch)); assert.ok(S.crownInReach(map, low(3), floor));
  for (let k = 0; k < 6; k++) assert.ok(S.crownY(map, low(k + 1)) <= S.crownY(map, low(k)));
  assert.ok(S.crownInReach(map, 100, { x: 0.8, z: 0, y: 1.2 }), 'süre sonunda yerden tutulur');
  assert.ok(map.els.filter((e) => e.type === 'disc').every((e) => !e.dropAt), 'orta zemin düşmez');
});

test('kuyruk: otomatik sürücü arenanın öbür ucundaki kuyruğa ulaşır', async () => {
  const S = await load(), { Autopilot } = await import('../shared/autopilot.js');
  const map = S.mapFor(S.MAPS.findIndex((m) => m.id === 'kuyruk'), 3), w = new S.World(map); w.live = true;
  for (const [x, z] of [[7.4, -5.4], [-9, 2]]) {
    const b = S.createBody({ x, y: 0.5, z }), ai = new Autopilot(w, { interval: 0.25 }), o = { x: 0.9, z: 9.3 };
    ai.social = { mine: false, tails: [o], others: [] };
    let t = 1;
    for (; t < 13 && Math.hypot(b.x - o.x, b.z - o.z) > S.GRAB_RANGE; t += S.STEP) S.stepBody(w, b, ai.input(b, t), t, S.STEP, []);
    assert.ok(t < 13, `${x},${z} noktasından ulaşamadı`);
  }
});
