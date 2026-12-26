// Dev Top'un fiziği. Sunucu gerçek topu, tarayıcı da gecikme hissedilmesin diye
// kendi tahminini aynı fonksiyonla ilerletir.
import { GRAVITY, RADIUS, HEIGHT } from './constants.js';

export const BALL_R = 1.5;
const ROLL = 0.55, BOUNCE = 0.62, MAX_V = 24;

export const newBall = (y = 4) => ({ x: 0, y, z: 0, vx: 0, vy: 0, vz: 0 });

/**
 * Topu dt kadar ilerletir. field: { hw, hl, gw, gh } (yarı en, yarı boy, kale yarı eni, kale boyu).
 * who: [{ id, x, y, z, vx, vz, dive }]. Dokunanlar `hits` dizisine eklenir.
 * Top çizgiyi geçtiyse gol yiyen kalenin yönünü (-1 ya da 1) döndürür, yoksa 0.
 */
export function stepBall(b, field, dt, who = [], hits = null) {
  b.vy -= GRAVITY * 0.8 * dt;
  const f = Math.exp(-ROLL * dt);
  b.vx *= f; b.vz *= f;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;

  for (const p of who) {
    const cy = Math.max(p.y + RADIUS, Math.min(p.y + HEIGHT - RADIUS, b.y));   // kapsülün topa en yakın noktası
    let nx = b.x - p.x, ny = b.y - cy, nz = b.z - p.z;
    const R = BALL_R + RADIUS + (p.dive ? 0.2 : 0), d = Math.hypot(nx, ny, nz);
    if (d >= R) continue;
    if (d < 1e-4) { nx = 0; ny = 1; nz = 0; } else { nx /= d; ny /= d; nz /= d; }
    const pen = R - d;
    b.x += nx * pen; b.y += Math.max(0, ny) * pen; b.z += nz * pen;
    const v = (p.vx - b.vx) * nx - b.vy * ny + (p.vz - b.vz) * nz;
    if (v > 0) {
      // Koşarak dokunmak iter, dalarak vurmak havalandırır
      const k = v * (p.dive ? 1.7 : 1.15);
      b.vx += nx * k; b.vz += nz * k; b.vy += Math.max(0, ny) * k * 0.6 + (p.dive ? 3.5 : 0.8);
    }
    hits?.push(p.id);
  }

  const { hw, hl, gw, gh } = field;
  if (b.y < BALL_R) { b.y = BALL_R; b.vy = b.vy < -2 ? -b.vy * BOUNCE : 0; }
  if (Math.abs(b.x) > hw - BALL_R) { b.x = Math.sign(b.x) * (hw - BALL_R); b.vx *= -0.8; }
  const s = Math.sign(b.z), open = Math.abs(b.x) < gw && b.y < gh;
  if (Math.abs(b.z) > hl - BALL_R) {
    if (!open) { b.z = s * (hl - BALL_R); if (b.vz * s > 0) b.vz *= -0.8; }
    else {
      // Kale ağzında direkler arasında kalır
      const lim = Math.max(0, gw - BALL_R);
      if (Math.abs(b.x) > lim) { b.x = Math.sign(b.x) * lim; b.vx *= -0.5; }
      if (Math.abs(b.z) > hl + BALL_R * 0.4) return s;
    }
  }
  const sp = Math.hypot(b.vx, b.vz);
  if (sp > MAX_V) { b.vx *= MAX_V / sp; b.vz *= MAX_V / sp; }
  return 0;
}

/** Topun içine giren karakteri dışarı iter; top hızlı geliyorsa çarpma hızını döndürür, yoksa 0. */
export function pushOut(b, p) {
  const cy = Math.max(p.y + RADIUS, Math.min(p.y + HEIGHT - RADIUS, b.y));
  const nx = p.x - b.x, ny = cy - b.y, nz = p.z - b.z, d = Math.hypot(nx, ny, nz), R = BALL_R + RADIUS;
  if (d >= R || d < 1e-4) return 0;
  const l = Math.hypot(nx, nz) || 1, k = (R - d) * 0.6;
  p.x += (nx / l) * k; p.z += (nz / l) * k;
  const v = ((b.vx - p.vx) * nx + (b.vz - p.vz) * nz) / d;
  return v > 13 ? v : 0;
}
