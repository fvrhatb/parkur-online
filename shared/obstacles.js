// Engellerin zamana bağlı konumları. Hepsi yalnızca t'ye (tur başlangıcından
// beri geçen sunucu saniyesi) ve harita kurulurken verilen tohuma bağlıdır; bu
// yüzden her oyuncuda aynıdır. Tek istisna: kırılan petekler (w.broken).

const TAU = 2 * Math.PI;

/** Aynı girdilere her yerde aynı sonucu veren 0..1 sayısı. */
export function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 2654435761) ^ Math.imul(b + 0x7f4a7c15, 1597334677) ^ Math.imul(c + 0x3c6ef372, 3812015801);
  h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function moverOffset(el, t) {
  return el.amp * Math.sin((TAU * t) / el.period + el.phase);
}
/** Süpürücü isteğe bağlı olarak `wait` sn bekler, sonra `until` sn boyunca hızlanır. */
export function angleAt(el, t) {
  if (el.wait) t = Math.max(0, t - el.wait);
  let a = el.phase + el.speed * t;
  if (el.accel && t > 0) { const k = Math.min(t, el.until); a += el.accel * k * (t - k / 2); }
  return a;
}
export function spinAt(el, t) {
  if (el.wait) { t -= el.wait; if (t < 0) return 0; }
  return el.speed + (el.accel && t > 0 ? el.accel * Math.min(t, el.until) : 0);
}

/** İnip kalkan kapının açıklığı: 0 kapalı, 1 tam yukarıda. */
export function slabOpen(el, t) {
  const u = ((((t + el.phase) / el.period) % 1) + 1) % 1 * el.period, m = 0.45;
  if (u < el.open) return Math.min(1, u / m);
  return Math.max(0, 1 - (u - el.open) / m);
}

/** Rüzgârın o andaki gücü: 0 dinmiş, 1 tam. */
export function windAt(el, t) {
  const u = ((((t + el.phase) / el.period) % 1) + 1) % 1 * el.period, m = 0.5;
  return u < el.open ? Math.min(1, u / m, (el.open - u) / m) : 0;
}

/** Tünelden tünele giden trenin bir vagonu: yolun ne kadarını aldığı (m); 0'dan küçük ya da span'den büyükse görünmez. */
export const TRAIN_SPAN = 29;
export const trainRun = (el, t) => ((((t + el.phase) / el.period) % 1) + 1) % 1 * el.period * el.v - el.off;

/** Bandın o anki hızı (z). Planlı bantta hız süreye göre değişir ve giderek artar. */
export function beltSpeed(el, t) {
  const { z = 0, plan } = el.belt;
  if (!plan) return z;
  let v = 0;
  for (const s of plan) { if (s.t > t) break; v = s.v; }
  return v;
}
/** Planlı bandın bir sonraki değişimi; yoksa null. */
export const beltNext = (el, t) => el.belt.plan?.find((s) => s.t > t) || null;

/** Meteorun görünme süresi (sn): önce gölge, sonra kendisi. */
export const METEOR_WARN = 1.9;
/** t0 < an <= t1 aralığında düşen meteorlar. */
export function impacts(map, t0, t1, out = []) {
  out.length = 0;
  for (const m of map.meteors) { if (m.t > t1) break; if (m.t > t0) out.push(m); }
  return out;
}

/** Boya haritasında noktanın karesi; boyanmayan yerde -1. */
export function paintCell({ paint: P }, x, z) {
  const i = Math.floor(x / P.size + P.nx / 2), k = Math.floor(z / P.size + P.nz / 2), c = k * P.nx + i;
  return i < 0 || k < 0 || i >= P.nx || k >= P.nz || P.skip.includes(c) ? -1 : c;
}
export const paintAt = ({ paint: P }, c) => ({ x: ((c % P.nx) + 0.5 - P.nx / 2) * P.size, z: (Math.floor(c / P.nx) + 0.5 - P.nz / 2) * P.size });
/** Ayağı (x, z)'de, fırçası r olan oyuncunun değdiği kareler. */
export function paintUnder(map, x, z, r, out = []) {
  out.length = 0;
  const P = map.paint, h = P.size / 2;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const c = paintCell(map, x + dx * P.size, z + dz * P.size);
    if (c < 0) continue;
    const o = paintAt(map, c);
    if (Math.hypot(Math.max(0, Math.abs(x - o.x) - h), Math.max(0, Math.abs(z - o.z) - h)) <= r) out.push(c);
  }
  return out;
}

/** Zeminin düşeceği an; düşmeyecekse Infinity. */
export function dropTime(el, w) {
  const b = w && w.broken.get(el.i);
  return Math.min(el.dropAt ?? Infinity, b ?? Infinity);
}
/** Düşen zeminin dikey kayması (<= 0). */
export function tileOffset(el, t, w) {
  if (w && !w.live) return 0;
  const T = dropTime(el, w);
  if (t >= T) return -12 * (t - T) ** 2;
  if (el.calls) for (const c of el.calls) {
    if (c.ok || t < c.drop) continue;
    if (t < c.back) return Math.max(-14, -12 * (t - c.drop) ** 2);
    if (t < c.back + 0.35) return -14 * (1 - (t - c.back) / 0.35);
  }
  return 0;
}

function ballPose(el, t, out) {
  if (el.from && t < el.from) { out.gone = true; return; }
  const cyc = t / el.period + el.phase, k = Math.floor(cyc), s = (cyc - k) * el.period * el.speed;
  if (s > el.total) { out.gone = true; return; }
  let i = 0;
  while (i < el.path.length - 2 && s > el.path[i + 1].s) i++;
  const a = el.path[i], b = el.path[i + 1], u = (s - a.s) / (b.s - a.s);
  out.x = el.lanes[Math.floor(hash(el.seed, k, el.i) * el.lanes.length)];
  out.y = a.y + (b.y - a.y) * u + el.rad;
  out.z = a.z + (b.z - a.z) * u;
  if (el.hop) out.y += Math.abs(Math.sin((s / el.hopLen) * Math.PI)) * el.hop;
  out.angle = s / el.rad;
}

/** Engelin t anındaki merkezini ve dönüşünü `out` içine yazar. out.gone: şu an yok. */
export function poseAt(el, t, out, w) {
  out.x = el.x; out.y = el.y; out.z = el.z; out.angle = 0; out.gone = false;
  switch (el.type) {
    case 'mover': out[el.axis] += moverOffset(el, t); break;
    case 'disc': case 'sweeper': out.angle = angleAt(el, t); break;
    case 'ball': ballPose(el, t, out); break;
    case 'pendulum': {
      const a = el.amp * Math.sin((TAU * t) / el.period + el.phase);
      out.angle = a; out.x += Math.sin(a) * el.len; out.y -= Math.cos(a) * el.len;
      break;
    }
    case 'train': { const s = trainRun(el, t); out.x += el.dir * (s - TRAIN_SPAN / 2); out.gone = s < 0 || s > TRAIN_SPAN; break; }
    case 'drum': out.angle = angleAt(el, t); break;
    case 'knob': { const a = angleAt(el, t); out.angle = a; out.y += Math.cos(a) * el.R; out.z += Math.sin(a) * el.R; break; }
    case 'slab': out.y += slabOpen(el, t) * (el.h + 0.2); break;
    case 'wall': {
      const z = el.z - el.v * (t - el.t0);
      out.z = z; out.gone = t < el.t0 || z < el.zEnd || !!(w && !w.live);
      break;
    }
    case 'tile': { const o = tileOffset(el, t, w); out.y += o; out.gone = o < -0.3 || t < el.showAt; break; }
    default:
  }
  return out;
}

const pa = {}, pb = {};
/** Zemine basan p noktasının t0 -> t1 arasında zeminle ne kadar taşındığı. */
export function carry(el, t0, t1, p, out) {
  out.x = 0; out.y = 0; out.z = 0;
  if (el.type === 'mover') {
    out[el.axis] = moverOffset(el, t1) - moverOffset(el, t0);
  } else if (el.type === 'train') {
    out.x = el.dir * el.v * (t1 - t0);
  } else if (el.type === 'drum') {
    // Silindirin üstündeki nokta eksenin (x) çevresinde döner
    const a = angleAt(el, t1) - angleAt(el, t0), c = Math.cos(a), s = Math.sin(a), dy = p.y - el.y, dz = p.z - el.z;
    out.y = dy * c - dz * s - dy; out.z = dy * s + dz * c - dz;
  } else if (el.type === 'knob') {
    poseAt(el, t0, pa); poseAt(el, t1, pb); out.y = pb.y - pa.y; out.z = pb.z - pa.z;
  } else if (el.type === 'wall') {
    out.z = -el.v * (t1 - t0);
  } else if (el.belt) {
    out.x = (el.belt.x || 0) * (t1 - t0); out.z = beltSpeed(el, t1) * (t1 - t0);
  } else if (el.type === 'disc') {
    const a = angleAt(el, t1) - angleAt(el, t0), c = Math.cos(a), s = Math.sin(a);
    const dx = p.x - el.x, dz = p.z - el.z;
    out.x = dx * c + dz * s - dx;
    out.z = -dx * s + dz * c - dz;
  }
  return out;
}
/** Top ve sarkacın t anındaki hızı. */
export function velocityAt(el, t, out) {
  const h = 1 / 120;
  poseAt(el, t - h, pa); poseAt(el, t + h, pb);
  out.x = (pb.x - pa.x) / (2 * h); out.z = (pb.z - pa.z) / (2 * h);
  if (Math.abs(out.x) > 40 || Math.abs(out.z) > 40) { out.x = 0; out.z = 0; }   // top şerit değiştirdi
  return out;
}

/** Uçan Taç'ın yüksekliği: bekler, her inişinde biraz daha alçalır, süre sonunda yere iner. */
export function crownY(map, t) {
  const c = map.flying;
  if (t < c.wait) return c.high;
  const k = Math.floor((t - c.wait) / c.period), u = (t - c.wait) / c.period - k, low = Math.max(c.low, c.first - k * c.step), y = low + (c.high - low) * (0.5 + 0.5 * Math.cos(TAU * u)) ** 0.7;
  return t < c.landAt ? y : Math.max(c.ground, Math.min(y, c.high - (t - c.landAt) * 2));
}
/** Ayakları p'de olan oyuncu, t anında taca uzanabilir mi? */
export const crownInReach = (map, t, p, slack = 0) => {
  const dy = crownY(map, t) - p.y;
  return Math.hypot(p.x, p.z) < 1.3 + slack && dy < 2.35 + slack && dy > -0.5;
};

/** Yükselen balçığın yüzeyi; balçık yoksa -Infinity. */
export function slimeY(map, t) {
  const s = map.slime;
  return s ? Math.min(s.max, s.from + s.speed * Math.max(0, t - s.delay)) : -Infinity;
}

/** Oyuncunun ayaklarının değdiği düşebilir zeminler; tam üstünde değilse tutunduğu en yakın kenar. */
export function tilesUnder(map, p, t, w, out = []) {
  out.length = 0;
  let edge = null, best = 0.5;
  for (const el of map.els) {
    if (el.type !== 'tile' || Math.abs(p.y - (el.y + el.h / 2)) > 0.45) continue;
    const d = el.r ? Math.hypot(p.x - el.x, p.z - el.z) - el.r
      : Math.max(Math.abs(p.x - el.x) - el.w / 2, Math.abs(p.z - el.z) - el.d / 2);
    if (d > best || t < el.showAt || tileOffset(el, t, w) <= -0.3) continue;
    if (d < 0.1) out.push(el); else { edge = el; best = d; }
  }
  if (!out.length && edge) out.push(edge);
  return out;
}
