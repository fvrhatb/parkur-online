// Otomatik sürücüyle harita denemesi; parkur ve arena testleri ortak kullanır.
const assert = require('node:assert');

const load = async () => ({
  ...(await import('../shared/constants.js')), ...(await import('../shared/maps.js')),
  ...(await import('../shared/physics.js')), ...(await import('../shared/obstacles.js')),
  ...(await import('../shared/autopilot.js')), ...(await import('../shared/ball.js')),
});

function drive(S, map, { idle = false, slot = 2 } = {}) {
  const w = new S.World(map);
  w.gateOpen = w.live = true;
  const real = map.doors.map((d) => new Set(d.xs.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, d.real)));
  const b = S.createBody(S.spawnPoint(map, 0, slot)), still = { x: 0, z: 0, jump: false };
  const ai = new S.Autopilot(w, { interval: 0.2 }), ev = [];
  let cp = 0, falls = 0;
  const seen = new Set(), end = map.limitMs / 1000;
  for (let t = 0; t < end; t += S.STEP) {
    S.stepBody(w, b, idle ? still : ai.input(b, t), t + S.STEP, S.STEP, ev);
    for (const e of ev) {
      seen.add(e.type);
      if (e.type === 'door') (real[e.row].has(e.idx) ? w.openDoors : ai.fake).add(e.row + ':' + e.idx);
    }
    ev.length = 0;
    if (map.breaks) for (const el of S.tilesUnder(map, b, t, w)) if (!w.broken.has(el.i)) w.broken.set(el.i, t + S.TILE_BREAK_S);
    cp = S.nextCheckpoint(map, cp, b);
    if (S.hasFinished(map, cp, b)) return { done: true, time: t, falls, seen };
    if (!map.arena && b.y < S.slimeY(map, t)) return { done: false, slime: true, time: t, cp };
    if (b.y < S.fallY(map, cp, t)) {
      if (map.arena && !map.respawn) return { done: false, time: t };
      falls++; S.placeBody(b, S.spawnPoint(map, cp, slot, t));
    }
  }
  return { done: false, time: end, z: b.z, x: b.x, cp, falls, seen };
}


/** Haritayı üç tohumla baştan sona koşar. */
async function finishes(id, tc) {
  const S = await load(), i = S.MAPS.findIndex((m) => m.id === id);
  for (const seed of [1, 4242, 99991]) {
    const r = drive(S, S.mapFor(i, seed), { slot: seed % 20 });
    tc.diagnostic(`${id} ${seed}: ${JSON.stringify({ ...r, seen: undefined })}`);
    assert.ok(r.done, `${id} bitmedi: ${JSON.stringify(r)}`);
    assert.ok(r.time > S.mapFor(i, seed).finishZ / 8.5, 'en kısa kabul süresi gerçek süreyi elemez');
  }
}
module.exports = { load, drive, finishes };
