const test = require('node:test');
const assert = require('node:assert');
const { load, drive } = require('./driver');

for (const id of ['cubuk', 'duvar']) test(`${id}: hareketsiz düşer, kaçan belirgin uzun dayanır`, async (tc) => {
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

