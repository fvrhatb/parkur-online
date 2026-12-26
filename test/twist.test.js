const test = require('node:test');
const assert = require('node:assert');
const { load, drive } = require('./driver');

test('her harita, izin verilen her sürprizle bitirilebilir', async (tc) => {
  const S = await load();
  for (const m of S.MAPS.filter((x) => !x.arena)) for (const tw of S.twistsFor(m).filter((x) => x !== 'gece')) {
    // Sürücünün şansına takılan tohuma bir hak daha
    const map = S.mapFor(m.index, 4242, tw), ok = drive(S, map, { slot: 2 }).done || drive(S, S.mapFor(m.index, 77, tw), { slot: 5 }).done;
    assert.ok(ok, `${m.id} ${tw}`);
  }
  for (const id of ['cubuk', 'duvar', 'esles', 'kuyruk']) for (const tw of S.twistsFor(S.MAPS.find((m) => m.id === id))) {
    const r = drive(S, S.mapFor(S.MAPS.findIndex((m) => m.id === id), 4242, tw));
    assert.ok(r.time > 25, `${id} ${tw} ${r.time}`);
  }
});

test('ayna yalnızca sağı solu değiştirir, sürpriz haritanın aslına dokunmaz', async () => {
  const S = await load();
  for (const m of S.MAPS) {
    const a = S.mapFor(m.index, 9), b = S.mapFor(m.index, 9, 'ayna'), p = {}, q = {};
    for (const t of [0, 3.7, 21]) a.els.forEach((el, i) => {
      S.poseAt(el, t, p); S.poseAt(b.els[i], t, q);
      assert.ok(Math.abs(p.x + q.x) < 1e-9 && Math.abs(p.z - q.z) < 1e-9 && Math.abs(p.y - q.y) < 1e-9 && p.gone === q.gone, `${m.id} ${el.type}`);
    });
    assert.deepEqual(S.mapFor(m.index, 9), a);
    assert.equal(b.finishZ, a.finishZ);
  }
});

test('buzda kayılır, ayda daha yükseğe zıplanır, rüzgâr iter', async () => {
  const S = await load(), box = { type: 'box', x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 60, mat: 'floor' };
  const run = (extra, input, n, els = [box]) => { const w = new S.World({ els, checkpoints: [], doors: [], ...extra }), b = S.createBody({ x: 0, y: 0.01, z: 0 }); let top = 0; for (let i = 1; i <= n; i++) { S.stepBody(w, b, { x: 0, z: 0, jump: false, ...input(i) }, i / 60, 1 / 60, []); top = Math.max(top, b.y); } return { b, top }; };
  const stop = (e) => run(e, (i) => ({ z: i < 60 ? 1 : 0 }), 90).b.z;
  assert.ok(stop({ grip: 0.2 }) > 7.5 && stop({ grip: 0.2 }) - stop({}) > 0.3, 'fren uzar');
  const jump = (e) => run(e, (i) => ({ jump: i === 10 }), 100).top;
  assert.ok(jump({}) > 1.7 && jump({}) < 2 && jump({ gravity: 17 }) > 2.7 && jump({ gravity: 17 }) < 3, '3 metrelik duvar ayda da aşılmaz');
  const wind = { type: 'wind', x: 0, y: 3, z: 0, w: 20, h: 9, d: 20, v: 5, period: 4, open: 2, phase: 0 };
  assert.ok(run({}, () => ({}), 110, [box, wind]).b.x > 4); assert.equal(S.windAt(wind, 3), 0);
});

test('sürpriz seçimi: ilk tur sade, ayar ve harita sınırları', async () => {
  const S = await load(), at = (id) => S.MAPS.find((m) => m.id === id), low = () => 0;
  assert.equal(S.pickTwist(at('seker'), { stage: 0, random: low }), null);
  assert.equal(S.pickTwist(at('seker'), { stage: 1, random: () => 0.9 }), null);
  assert.ok(S.pickTwist(at('seker'), { stage: 1, random: low })); assert.ok(S.pickTwist(at('seker'), { mode: 'all', random: low }));
  assert.equal(S.pickTwist(at('seker'), { mode: 'off', stage: 2, random: low }), null);
  assert.equal(S.pickTwist(at('devtop'), { mode: 'all', random: low }), null);
  assert.deepEqual(S.twistsFor(at('zirve')), ['ayna', 'gece']); assert.ok(!S.twistsFor(at('balcik')).includes('ay'));
});
