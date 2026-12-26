'use strict';
// Alıştırma odasındaki çalışma botu: yerinde durur, itilince geri savrulur, tutulunca
// tutanın peşinden gelir, bırakılınca yerine döner. Karar vermez, iş parçacığı istemez.

const LOOK = { hat: 'hat_cap', pattern: 'pat_stripes', face: 'face_happy' };

function seatDummy(room) {
  const { S, map } = room;
  const p = room.seat({
    name: 'Çırak', color: 5, member: null, key: null,
    bot: { dummy: true, look: { ...Object.fromEntries(Object.keys(S.SLOTS || {}).map((k) => [k, null])), ...LOOK } },
  });
  Object.assign(p, map.dummy, { ry: Math.PI, racer: true, hitAt: 0, hx: 0, hz: 0 });
  return p;
}

function tickDummy(room, now) {
  const p = [...room.players.values()].find((q) => q.bot?.dummy);
  if (!p) return;
  const dt = room.S.NET_TICK_MS / 1000, home = room.map.dummy, by = p.heldBy && room.players.get(p.heldBy);
  p.idleAt = p.lastAt = now;
  if (by) {
    const dx = by.x - p.x, dz = by.z - p.z, d = Math.hypot(dx, dz);
    if (d > 1.1) { const k = Math.min(d - 1.1, 6 * dt) / d; p.x += dx * k; p.z += dz * k; }
    p.ry = Math.atan2(dx, dz); p.a = 0;
  } else if (now < p.hitAt + 900) {
    const k = Math.max(0, 1 - (now - p.hitAt) / 500) * dt;
    p.x += p.hx * k; p.z += p.hz * k; p.a = 3;
  } else {
    const dx = home.x - p.x, dz = home.z - p.z, d = Math.hypot(dx, dz);
    if (d > 0.1) { const k = Math.min(d, 3 * dt) / d; p.x += dx * k; p.z += dz * k; p.ry = Math.atan2(dx, dz); p.a = 1; } else { p.ry = Math.PI; p.a = 0; }
  }
  // Platformundan taşmasın
  p.x = Math.max(-5, Math.min(5, p.x)); p.z = Math.max(home.z - 6, Math.min(home.z + 8, p.z)); p.y = home.y;
}
/** İtildi: x, z savrulma hızı. */
function hitDummy(p, x, z, now) { p.hitAt = now; p.hx = x; p.hz = z; }

module.exports = { seatDummy, tickDummy, hitDummy };
