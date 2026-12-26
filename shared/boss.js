// Patron savaşı: patronlar, saldırıların biçimi ve zamanı. Sunucu, tarayıcı ve botlar aynı hesabı kullanır; Three.js'ten bağımsızdır.
const { hypot, atan2, sin, cos, abs, max, min, PI } = Math;

export const BOSS = {
  DOWN_S: 4, SAFE_S: 2.5,           // vurulan bu kadar yerde kalır, kalkınca bu kadar korunur
  TAKE: 1.9, THROW: 11, FLY_S: 0.55, CARRY_SLOW: 0.88,
  HIT_OPEN: 4, HIT_SHUT: 1,         // zayıf nokta açıkken ve kapalıyken bombanın hasarı
  LIMIT_S: 330, ARENA: 15, START_S: 2.5,
};
/** hp: kişi başına ve sabit can. attacks: evrelere göre açılan saldırılar. */
export const BOSSES = [
  { id: 'hamur', name: 'Hamur Kral', level: 'Kolay', r: 2.3, h: 4.2, at: [0, 0], hp: [22, 16], lives: [8, 3], attacks: [['slam', 'balls'], ['slam', 'balls'], ['slam', 'balls', 'slam2']], gap: [1.5, 1.1, 0.8], count: [3, 3, 4], open: [8, 7.5, 7], warn: [1.7, 1.5, 1.3], prize: 'hat_dough' },
  { id: 'usta', name: 'Demir Usta', level: 'Orta', r: 2.1, h: 4.6, at: [0, 0], hp: [21, 18], lives: [6, 4], attacks: [['arms', 'tiles'], ['arms', 'tiles', 'magnet'], ['arms', 'tiles', 'magnet']], gap: [1.3, 1, 0.7], count: [3, 3, 4], open: [7.5, 7, 6.5], warn: [1.6, 1.4, 1.2], prize: 'back_gauntlet' },
  { id: 'ejder', name: 'Fırtına Ejderi', level: 'Zor', r: 2.9, h: 5, at: [0, 11.4], hp: [30, 24], lives: [3, 3], attacks: [['flame', 'meteors'], ['flame', 'meteors', 'gust'], ['flame', 'meteors', 'gust']], gap: [1.1, 0.8, 0.5], count: [3, 4, 4], open: [7, 6.5, 6], warn: [1.5, 1.25, 1.05], prize: 'back_dragonwing' },
];
/** Kalabalıkta alan daralır, bu yüzden dörtten sonraki her kişi patronun canını daha az artırır. */
export const bossHp = (b, n) => Math.round(b.hp[1] + b.hp[0] * (n <= 4 ? n : 4 + (n - 4) * 0.65));
export const bossLives = (b, n) => b.lives[0] + b.lives[1] * n;
/** Kalan cana göre evre: 0, 1, 2. */
export const phaseOf = (hp, full) => (hp > full * 0.66 ? 0 : hp > full * 0.33 ? 1 : 2);
/** Yerde en çok kaç bomba durur ve kaç saniyede bir yenisi düşer. */
export const bombsFor = (n) => [min(6, 1 + Math.ceil(n * 0.8)), max(1.5, 5.2 - n * 0.55)];

export const TILE_N = 6, TILE_W = (BOSS.ARENA * 2) / TILE_N;
export const tileAt = (x, z) => { const c = Math.floor((x + BOSS.ARENA) / TILE_W), r = Math.floor((z + BOSS.ARENA) / TILE_W); return c < 0 || r < 0 || c >= TILE_N || r >= TILE_N ? -1 : r * TILE_N + c; };
export const tileSpot = (i) => ({ x: ((i % TILE_N) + 0.5) * TILE_W - BOSS.ARENA, z: (Math.floor(i / TILE_N) + 0.5) * TILE_W - BOSS.ARENA });
export const wrap = (a) => atan2(sin(a), cos(a));

/*
 * Saldırı parçası: { k, w: uyarının başı, t: başlangıç, e: bitiş (sn, tur zamanı), ... }
 *  circle: x z r            bir anda vurur
 *  ring:   x z v            ayak hizasında genişleyen dalga, üstünden zıplanır
 *  ball:   x z dx dz v rad  düz yuvarlanan top
 *  arms:   x z a s n len    ayak hizasında dönen kollar, üstünden zıplanır
 *  tiles:  list             yanan zemin kareleri
 *  cone:   x z a0 a1 hw len süpüren alev
 *  strip:  z                bu çizginin gerisindeki dikenler
 *  pull / gust              iter ya da çeker, vurmaz
 */
/** O noktadaki oyuncu t anında vurulur mu. */
export function danger(a, t, x, y, z) {
  if (t < a.t || t > a.e) return false;
  const dx = x - (a.x || 0), dz = z - (a.z || 0);
  switch (a.k) {
    case 'circle': return y < 2.4 && hypot(dx, dz) < a.r;
    case 'ring': return y < 0.55 && abs(hypot(dx, dz) - (a.r0 || 0) - (t - a.t) * a.v) < 0.42;
    case 'ball': { const s = (t - a.t) * a.v; return y < a.rad * 1.5 && hypot(dx - a.dx * s, dz - a.dz * s) < a.rad + 0.3; }
    case 'arms': {
      if (y > 0.75) return false;
      const d = hypot(dx, dz); if (d > a.len || d < 1) return false;
      const th = atan2(dx, dz), cur = a.a + a.s * (t - a.t);
      for (let i = 0; i < a.n; i++) if (cos(th - cur - (i * 2 * PI) / a.n) > 0 && abs(sin(th - cur - (i * 2 * PI) / a.n)) * d < 0.62) return true;
      return false;
    }
    case 'tiles': return y < 0.8 && a.list.includes(tileAt(x, z));
    case 'cone': return y < 3 && hypot(dx, dz) < a.len && abs(wrap(atan2(dx, dz) - a.a0 - (a.a1 - a.a0) * ((t - a.t) / (a.e - a.t)))) < a.hw;
    case 'strip': return y < 1.2 && z < a.z;
    default: return false;
  }
}
/** Patronun rüzgârı ve mıknatısı: oyuncunun hızına eklenen [x, z]. */
export function shove(list, t, x, z) {
  let vx = 0, vz = 0;
  for (const a of list) {
    if (t < a.t || t > a.e) continue;
    if (a.k === 'gust') { vx += a.dx * a.v; vz += a.dz * a.v; }
    else if (a.k === 'pull') { const dx = a.x - x, dz = a.z - z, d = hypot(dx, dz); if (d > 0.8) { vx += (dx / d) * a.v; vz += (dz / d) * a.v; } }
  }
  return [vx, vz];
}
/** Patron o anda nerede: sıçrarken yoldadır. jump: { x0, z0, x, z, t0, t1 } ya da null. */
export function bossAt(home, jump, t) {
  if (!jump || t >= jump.t1) return { x: jump ? jump.x : home[0], y: 0, z: jump ? jump.z : home[1], air: false };
  const u = max(0, min(1, (t - jump.t0) / (jump.t1 - jump.t0)));
  return { x: jump.x0 + (jump.x - jump.x0) * u, y: 9 * 4 * u * (1 - u), z: jump.z0 + (jump.z - jump.z0) * u, air: u > 0 };
}

/**
 * Bir saldırının parçaları. c: { b: patron, at: { x, z }, t: şimdiki tur zamanı, warn, phase, targets: [{ x, z }], random }
 * Döndürdüğü: { list, jump, end }
 */
export function makeAttack(kind, { b, at, t, warn, phase, targets, random }) {
  const R = BOSS.ARENA, T = t + warn, any = () => targets[Math.floor(random() * targets.length)] || { x: 0, z: 0 }, rnd = (p, q) => p + random() * (q - p), keep = (v, m) => max(-m, min(m, v));
  if (kind === 'slam' || kind === 'slam2') {
    // Birinin üstüne sıçrar; indiği yerden dalga yayılır
    const p = any(), x = keep(p.x, R - 4), z = keep(p.z, R - 4), jump = { x0: at.x, z0: at.z, x, z, t0: T - 0.85, t1: T }, v = 7 + phase, list = [{ k: 'circle', x, z, r: 4.1, w: t, t: T, e: T + 0.2 }];
    for (let i = 0; i < (kind === 'slam2' ? 2 : 1); i++) list.push({ k: 'ring', x, z, v, r0: 2.6, w: T + i * 1.1, t: T + i * 1.1, e: T + i * 1.1 + 30 / v });
    return { list, jump, end: T + 1.6 + (kind === 'slam2' ? 1.1 : 0) };
  }
  if (kind === 'balls') {
    const n = 2 + phase + Math.floor(targets.length / 4), side = random() < 0.5, list = [];
    for (let i = 0; i < n; i++) {
      // İlk top birinin üstüne, kalanı aralıklı şeritlere
      const p = any(), s = random() < 0.5 ? 1 : -1, lane = keep(i ? rnd(-R + 1.5, R - 1.5) : side ? p.z : p.x, R - 1.5), t0 = T + i * 0.45;
      list.push({ k: 'ball', x: side ? -s * (R + 1) : lane, z: side ? lane : -s * (R + 1), dx: side ? s : 0, dz: side ? 0 : s, v: 9 + phase * 1.5, rad: 1.15, w: t + i * 0.45, t: t0, e: t0 + (2 * R + 2) / (9 + phase * 1.5) });
    }
    return { list, jump: null, end: T + n * 0.45 + 1.4 };
  }
  if (kind === 'arms') { const s = (random() < 0.5 ? 1 : -1) * (1.05 + phase * 0.22), e = T + 4.4 + phase * 0.6; return { list: [{ k: 'arms', x: at.x, z: at.z, a: rnd(0, 2 * PI), s, n: phase > 1 ? 3 : 2, len: 20, w: t, t: T, e }], jump: null, end: e + 0.3 }; }
  if (kind === 'tiles') {
    const all = Array.from({ length: TILE_N * TILE_N }, (_, i) => i), share = [0.4, 0.48, 0.56][phase], list = [];
    for (const p of targets) { const c = tileAt(p.x, p.z); if (c >= 0 && !list.includes(c) && random() < 0.75) list.push(c); }
    while (list.length < all.length * share) { const c = all[Math.floor(random() * all.length)]; if (!list.includes(c)) list.push(c); }
    return { list: [{ k: 'tiles', list, w: t, t: T, e: T + 1.7 }], jump: null, end: T + 1.9 };
  }
  if (kind === 'magnet') { const e = t + 0.7 + 3; return { list: [{ k: 'pull', x: at.x, z: at.z, v: 4.3 + phase * 0.5, w: t, t: t + 0.7, e }, { k: 'circle', x: at.x, z: at.z, r: 6.2, w: t + 0.7, t: e + 0.25, e: e + 0.45 }], jump: null, end: e + 0.8 }; }
  if (kind === 'flame') {
    // Yarım yelpaze: uyarılan yandan karşıya geçen kurtulur
    const p = any(), mid = atan2(p.x - at.x, p.z - at.z), s = random() < 0.5 ? 1 : -1, half = 0.42 + phase * 0.05;
    return { list: [{ k: 'cone', x: at.x, z: at.z, a0: mid - s * half, a1: mid + s * half, hw: 0.15, len: 32, w: t, t: T, e: T + 1.9 }], jump: null, end: T + 2 };
  }
  if (kind === 'meteors') {
    const list = [], n = 5 + phase * 2 + targets.length;
    for (let i = 0; i < n; i++) { const p = i < targets.length ? targets[i] : null, t0 = T + i * 0.16; list.push({ k: 'circle', src: 'meteor', x: keep(p ? p.x : rnd(-R, R), R - 1), z: keep(p ? p.z : rnd(-R, 7), R - 1), r: 2.3, w: t0 - warn, t: t0, e: t0 + 0.2 }); }
    return { list, jump: null, end: T + n * 0.16 + 0.4 };
  }
  // gust: ejder kanat çırpar, geriye dikenlere iter
  const e = T + 3;
  return { list: [{ k: 'gust', dx: 0, dz: -1, v: 5.2 + phase * 0.5, w: t, t: T, e }, { k: 'strip', z: -11.5, w: t, t: T, e }], jump: null, end: e + 0.3 };
}
/** Patronun fizikteki gövdesi. */
export const bossEl = (b, x, z) => ({ type: 'disc', x, y: b.h / 2, z, r: b.r, h: b.h, speed: 0, phase: 0 });
