const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./driver');

const box = (o) => ({ type: 'box', x: 0, y: -0.5, z: 0, w: 40, h: 1, d: 400, mat: 'floor', ...o });
const go = { x: 0, z: 1, jump: false, dive: false, grab: false };
function sim(S, els, at, steps, input) {
  const w = new S.World({ els, checkpoints: [], doors: [] }), b = S.createBody(at), seen = [];
  w.gateOpen = w.live = true;
  for (let i = 1; i <= steps; i++) { const ev = []; S.stepBody(w, b, { ...go, ...input(b, i) }, i * S.STEP, S.STEP, ev); for (const e of ev) seen.push(e.type); }
  return { b, seen };
}

test('dalış düz yolda koşmaktan hızlı değil ama boşlukta daha uzağa gider', async (tc) => {
  const S = await load(), at = { x: 0, y: 0.01, z: -190 }, N = 1200;
  const dist = (f) => sim(S, [box()], at, N, f).b.z - at.z;
  const run = dist(() => ({})), dive = dist(() => ({ dive: true })), hop = dist(() => ({ jump: true }));
  const combo = Math.max(...[8, 14, 20, 26, 32].map((k) => { let n = 0; return dist((b) => { n = b.grounded ? 0 : n + 1; return { jump: b.grounded, dive: n === k }; }); }));
  tc.diagnostic(JSON.stringify({ run, dive, hop, combo }));
  assert.ok(dive <= run && combo <= run * 1.01, 'dalış hızlandırmaz');
  const leap = (d) => { let far = 0; sim(S, [box({ d: 10 })], { x: 0, y: 0.01, z: 0 }, 200, (b, i) => { if (b.y > 0) far = b.z; return { jump: b.z > 4.8, dive: d && b.vy < 0 && b.y > 0.5 }; }); return far; };
  tc.diagnostic(`boşluk: ${leap(false).toFixed(1)} / ${leap(true).toFixed(1)}`);
  assert.ok(leap(true) > leap(false) + 0.8);
});

test('kenara tutunma: göğüs hizası aşılır, 3 m aşılmaz, tutmadan çıkılmaz', async () => {
  const S = await load();
  const climb = (h, grab) => sim(S, [box({ d: 20 }), box({ y: h / 2, h, z: 8, d: 6 })], { x: 0, y: 0.01, z: 0 }, 300, (b) => ({ jump: true, grab, x: 0, z: b.z > 7 ? 0 : 1 })).b;
  assert.ok(climb(2.5, true).y > 2.4, 'tutunarak 2,5 m');
  assert.ok(climb(2.5, false).y < 2.4, 'tutunmadan çıkılmaz');
  assert.ok(climb(3, true).y < 2.9, '3 m aşılmaz');
});

test('tutulan yavaşlar, sersemken dalınmaz', async () => {
  const S = await load();
  const w = new S.World({ els: [box()], checkpoints: [], doors: [] }), b = S.createBody({ x: 0, y: 0.01, z: 0 });
  b.slow = 0.45;
  for (let i = 1; i <= 60; i++) S.stepBody(w, b, go, i / 60, 1 / 60, []);
  assert.ok(b.z < 3.5 && b.z > 3);
  S.knock(b, 0, 0, 0, 1);
  const ev = []; S.stepBody(w, b, { ...go, dive: true }, 2, 1 / 60, ev);
  assert.ok(!ev.some((e) => e.type === 'dive'));
});
