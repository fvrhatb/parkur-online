// Süre yarışı: tek kişilik koşunun kuralları, madalya süreleri ve hayalet kaydının biçimi.
// Herkes aynı düzende koşsun diye tohum sabittir; değişirse kayıtlı süreler anlamını yitirir.
import { MAPS } from './maps.js';

export const TRIAL_SEED = 77;
export const TRIAL_COUNT_MS = 3200, TRIAL_AGAIN_MS = 2200;   // ilk başlangıç ve "Tekrar dene" geri sayımı
export const TRIAL_IDLE_MS = 5 * 60000;                       // sonuç ekranında beklenen en uzun süre
export const TRIAL_MEDALS = ['Bronz', 'Gümüş', 'Altın'];
export const TRIAL_COINS = [50, 100, 200];
export const TRIAL_ITEM = 'plate_trial';                      // bütün altınları toplayana
export const TRIAL_MAPS = MAPS.filter((m) => m.kind === 'race');
/** Bronz, gümüş, altın (sn). Hatasız bot koşusunun yaklaşık 1,9 / 1,4 / 1,15 katı. */
export const TRIAL_TIMES = {
  seker: [50, 37, 30], kapi: [62, 46, 37], tepe: [52, 38, 30], sarkac: [58, 42, 33], meyve: [62, 46, 36],
  gece: [72, 54, 43], balcik: [72, 50, 37], pist: [62, 46, 36], ruzgar: [48, 35, 27], yayli: [60, 44, 35],
  tren: [52, 38, 31], langirt: [50, 36, 28], kaydirak: [56, 43, 36],
};
/** 0: madalya yok, 1 bronz, 2 gümüş, 3 altın. */
export const trialMedal = (id, ms) => (ms > 0 && TRIAL_TIMES[id] ? TRIAL_TIMES[id].filter((s) => ms <= s * 1000).length : 0);

// ---- Hayalet ----
export const GHOST_MS = 95;            // iki örnek arası en az
const SIZE = 10, MAX = 1400;           // bayt / örnek, en çok örnek
/** Örnek: [t ms, x, y, z, ry, duruş]. */
export function packGhost(list) {
  const n = Math.min(list.length, MAX), out = new Uint8Array(n * SIZE), v = new DataView(out.buffer), cm = (x) => Math.max(-32768, Math.min(32767, Math.round(x * 100)));
  for (let i = 0; i < n; i++) {
    const [t, x, y, z, ry, a] = list[i], o = i * SIZE;
    v.setUint16(o, Math.min(65535, Math.round(t / 2)));
    v.setInt16(o + 2, cm(x)); v.setInt16(o + 4, cm(y)); v.setInt16(o + 6, cm(z));
    v.setInt8(o + 8, Math.round(Math.atan2(Math.sin(ry), Math.cos(ry)) * 40)); v.setUint8(o + 9, a);
  }
  return out;
}
export function unpackGhost(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  for (let o = 0; o + SIZE <= bytes.byteLength; o += SIZE) out.push([v.getUint16(o) * 2, v.getInt16(o + 2) / 100, v.getInt16(o + 4) / 100, v.getInt16(o + 6) / 100, v.getInt8(o + 8) / 40, v.getUint8(o + 9)]);
  return out;
}
/** Hayaletin t anındaki yeri: { x, y, z, ry, a, run }. at: aramanın başladığı sıra (ileri doğru). */
export function ghostAt(list, t, at = 0) {
  let i = Math.min(at, Math.max(0, list.length - 2));
  if (list[i][0] > t) i = 0;
  while (i < list.length - 2 && list[i + 1][0] <= t) i++;
  const a = list[i], b = list[i + 1] || a, span = b[0] - a[0], far = Math.hypot(b[1] - a[1], b[2] - a[2], b[3] - a[3]) > 5;   // doğma yerine dönüş: arası çizilmez
  const k = !span ? 1 : far ? (t >= b[0] ? 1 : 0) : Math.max(0, Math.min(1, (t - a[0]) / span)), mix = (n) => a[n] + (b[n] - a[n]) * k;
  let d = b[4] - a[4];
  if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
  return { i, x: mix(1), y: mix(2), z: mix(3), ry: a[4] + d * k, a: (k < 0.5 ? a : b)[5], run: !far && span > 0 && t < b[0] && Math.hypot(b[1] - a[1], b[3] - a[3]) / span > 0.001 };
}
/** Kontrol noktalarına varış süreleri (ms); son eleman bitiş. */
export function ghostSplits(map, list, next) {
  const out = [];
  let cp = 0;
  for (const [t, x, y, z] of list) { const n = next(map, cp, { x, y, z }); if (n !== cp) { cp = n; out.push(t); } }
  out.push(list.at(-1)[0]);
  return out;
}
