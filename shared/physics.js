// Three.js'ten bağımsız karakter fiziği. Hem tarayıcıda hem testlerde çalışır.
import {
  GRAVITY, RUN_SPEED, JUMP_SPEED, MAX_FALL, RADIUS, HEIGHT, COYOTE, JUMP_BUFFER,
  DIVE_SPEED, DIVE_UP, DIVE_AIR_UP, DIVE_REST, LEDGE, HANG_S,
} from './constants.js';
import { poseAt, carry, spinAt, velocityAt, windAt, impacts } from './obstacles.js';

let rad0 = RADIUS;   // adımı atılan gövdenin yarıçapı; Minikler modunda küçülür
const GROUND_NY = 0.55;

export class World {
  constructor(map) {
    this.map = map;
    this.openDoors = new Set();   // "row:idx"
    this.gateOpen = false;
    this.live = false;            // tur sürüyor: zemin düşebilir, balçık yükselir
    this.broken = new Map();      // petek sırası -> kırılma anı (sn)
    this.g = map.gravity || GRAVITY;
    this.grip = map.grip || 1;    // buzda zemin ivmesi azalır
    this.items = map.els.filter((el) => el.type !== 'wind' && el.type !== 'grav').map((el) => makeItem(el));
    this.winds = map.els.filter((el) => el.type === 'wind');
    this.gravs = map.els.filter((el) => el.type === 'grav');
    this.near = [];
    // Kapsülü örnekleyen küreler
    const k = map.size || 1, h = HEIGHT * k;
    this.rad = RADIUS * k; this.spheres = [this.rad, h / 2, h - this.rad]; this.jumps = map.jumps || 1;
    this.leap = k < 1 ? 1.12 : 1;   // kısa ayaklar kenara daha az taşar, zıplayış bunu kapatır
  }
  /** Noktadaki yer çekimi; yer çekimi bölgesinin içindeyse onunki. */
  gAt(p) {
    for (const el of this.gravs) if (Math.abs(p.z - el.z) < el.d / 2 && Math.abs(p.x - el.x) < el.w / 2 && Math.abs(p.y - el.y) < el.h / 2) return el.g;
    return this.g;
  }
  /** Saklambaçtaki eşyalar: her birinin yeri kimliğiyle değişir ya da kalkar (el null). */
  put(id, el) {
    const at = (this.extra ||= new Map()).get(id), it = el && makeItem(el);
    if (at) { if (it) this.items[this.items.indexOf(at)] = it; else this.items.splice(this.items.indexOf(at), 1); } else if (it) this.items.push(it);
    if (it) this.extra.set(id, it); else this.extra.delete(id);
  }
  solid(it) {
    const el = it.el;
    if (el.type === 'gate') return !this.gateOpen;
    if (el.type === 'door') return !this.openDoors.has(el.row + ':' + el.idx);
    return true;
  }
}

function makeItem(el) {
  const it = { el, pose: { x: el.x, y: el.y, z: el.z, angle: 0 } };
  const rx = el.rx || 0, rz = el.rz || 0;
  const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  // Yerel eksenler (rx ve rz aynı parçada birlikte kullanılmaz)
  it.ax = [cz, sz, 0];
  it.ay = rx ? [0, cx, sx] : [-sz, cz, 0];
  it.az = [0, -sx, cx];
  let half;
  if (el.type === 'disc') half = el.r;
  else if (el.type === 'sweeper') half = el.len + el.rad;
  else if (el.type === 'pendulum') half = el.rad;
  else if (el.r) half = el.r;
  else half = el.d / 2 + Math.abs(rx) * el.h;
  if (el.type === 'knob') half = el.R + el.rad;
  if (el.type === 'mover' && el.axis === 'z') half += el.amp;
  it.z0 = el.z - half - 1;
  it.z1 = el.z + half + 1;
  // x ve y yönünde de uzak parçalar hiç hesaplanmaz
  let hx = el.type === 'drum' ? el.len / 2 : el.type === 'knob' ? el.rad : el.type === 'train' ? 20 : el.r || (el.type === 'sweeper' ? el.len + el.rad : el.type === 'pendulum' ? el.rad + el.len : el.w / 2 + Math.abs(rz) * el.h);
  if (el.type === 'mover' && el.axis === 'x') hx += el.amp;
  it.x0 = el.x - hx - 1; it.x1 = el.x + hx + 1;
  const flat = !rx && !rz && (el.type === 'box' || el.type === 'tile' || el.type === 'disc' || el.type === 'wall');
  it.y0 = flat ? el.y - el.h / 2 - HEIGHT - 1 : -Infinity; it.y1 = flat ? el.y + el.h / 2 + 1 : Infinity;
  if (el.type === 'wall') it.z0 = el.zEnd - half - 1;
  if (el.type === 'ball') {
    it.x0 = Math.min(...el.lanes) - el.rad - 1; it.x1 = Math.max(...el.lanes) + el.rad + 1;
    it.z0 = Math.min(...el.path.map((p) => p.z)) - el.rad - 1;
    it.z1 = Math.max(...el.path.map((p) => p.z)) + el.rad + 1;
  }
  return it;
}

export function createBody(p = { x: 0, y: 0, z: 0 }) {
  return {
    x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0,
    ry: p.ry || 0, grounded: false, ground: null,
    coyote: 0, buffer: 0, stun: 0, fly: 0, hitCd: 0, ghost: 0,
    dive: 0,                       // 0 yok, 1 atılıyor, 2 yerde toparlanıyor
    rest: 0, tumble: 0,            // toparlanma ve takla için kalan süre
    hang: null, climb: 0, cx: 0, cz: 0,   // tutunulan kenar ve tırmanma yönü
    air: 0,                        // havada yapılan ek zıplama
    slow: 1, pullX: 0, pullZ: 0,   // tutarken ya da tutulurken
  };
}

export function placeBody(b, p) {
  Object.assign(b, createBody(p));
}

export function knock(b, vx, vz, vy, stun) {
  b.vx = vx; b.vz = vz; b.vy = vy;
  b.stun = Math.max(b.stun, stun);
  b.fly = 0; b.grounded = false; b.ground = null; b.coyote = 0;
  b.dive = 0; b.rest = 0; b.hang = null; b.climb = 0;
}

/** Yana dik, dönmeyen ve üstü açık zeminlere tutunulur. */
const canHang = (el) => (el.type === 'box' || el.type === 'tile' || el.type === 'mover') && !el.r && !el.rx && !el.rz
  && el.mat !== 'glass' && el.mat !== 'frame' && el.mat !== 'hub';

const c = { nx: 0, ny: 0, nz: 0, depth: 0 };

/** Küre-engel teması; varsa `c` doldurulur. */
function contact(it, px, py, pz) {
  const el = it.el, o = it.pose;
  let dx = px - o.x, dy = py - o.y, dz = pz - o.z;

  if (el.type === 'sweeper') {
    const ca = Math.cos(o.angle), sa = -Math.sin(o.angle);
    const k = Math.max(-el.len, Math.min(el.len, dx * ca + dz * sa));
    dx -= ca * k; dz -= sa * k;
    const R = rad0 + el.rad, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= R || d < 1e-6) return false;
    c.nx = dx / d; c.ny = dy / d; c.nz = dz / d; c.depth = R - d;
    return true;
  }

  if (el.type === 'drum') {   // x ekseninde yatan silindir
    const hl = el.len / 2, ex = dx - Math.max(-hl, Math.min(hl, dx)), rr = Math.hypot(dy, dz) || 1e-6, er = Math.max(0, rr - el.r), d = Math.hypot(ex, er);
    if (d >= rad0) return false;
    if (d < 1e-6 || !ex) { c.nx = 0; c.ny = dy / rr; c.nz = dz / rr; c.depth = rad0 + el.r - rr; return true; }
    c.nx = ex / d; c.ny = (dy / rr) * (er / d); c.nz = (dz / rr) * (er / d); c.depth = rad0 - d;
    return true;
  }

  if (el.type === 'ball' || el.type === 'pendulum' || el.type === 'knob') {
    const R = rad0 + el.rad, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d >= R || d < 1e-6) return false;
    c.nx = dx / d; c.ny = dy / d; c.nz = dz / d; c.depth = R - d;
    return true;
  }

  if (el.r) {   // disk ve petek
    const r = Math.hypot(dx, dz), hh = el.h / 2;
    const cr = Math.min(r, el.r), cy = Math.max(-hh, Math.min(hh, dy));
    const er = r - cr, ey = dy - cy;
    const d = Math.hypot(er, ey);
    if (d >= rad0) return false;
    if (d < 1e-6) { c.nx = 0; c.ny = 1; c.nz = 0; c.depth = hh - dy + rad0; return true; }
    const s = r > 1e-6 ? er / d / r : 0;
    c.nx = dx * s; c.nz = dz * s; c.ny = ey / d; c.depth = rad0 - d;
    return true;
  }

  const { ax, ay, az } = it;
  const hx = el.w / 2, hy = el.h / 2, hz = el.d / 2;
  const lx = dx * ax[0] + dy * ax[1] + dz * ax[2];
  const ly = dx * ay[0] + dy * ay[1] + dz * ay[2];
  const lz = dx * az[0] + dy * az[1] + dz * az[2];
  let nx = lx - Math.max(-hx, Math.min(hx, lx));
  let ny = ly - Math.max(-hy, Math.min(hy, ly));
  let nz = lz - Math.max(-hz, Math.min(hz, lz));
  const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (d >= rad0) return false;
  if (d < 1e-6) {
    // Merkez kutunun içinde: en yakın yüzden çıkar
    const ox = hx - Math.abs(lx), oy = hy - Math.abs(ly), oz = hz - Math.abs(lz);
    nx = ny = nz = 0;
    if (oy <= ox && oy <= oz) { ny = ly < 0 ? -1 : 1; c.depth = oy + rad0; }
    else if (ox <= oz) { nx = lx < 0 ? -1 : 1; c.depth = ox + rad0; }
    else { nz = lz < 0 ? -1 : 1; c.depth = oz + rad0; }
  } else {
    nx /= d; ny /= d; nz /= d; c.depth = rad0 - d;
  }
  c.nx = nx * ax[0] + ny * ay[0] + nz * az[0];
  c.ny = nx * ax[1] + ny * ay[1] + nz * az[1];
  c.nz = nx * ax[2] + ny * ay[2] + nz * az[2];
  return true;
}

const moved = { x: 0, y: 0, z: 0 }, boom = [];
const HITS = { sweeper: 1, ball: 1, pendulum: 1 };

/**
 * Karakteri bir adım ilerletir. t: adımın SONUNDAKİ tur zamanı.
 * inp: { x, z } dünya yönü (uzunluk <= 1), jump ve dive: bu adımda basıldı mı, grab: basılı mı.
 * Olaylar `ev` dizisine eklenir: jump, dive, hang, land, hit, pad, door.
 */
export function stepBody(w, b, inp, t, dt, ev) {
  rad0 = w.rad;
  b.buffer = inp.jump ? JUMP_BUFFER : Math.max(0, b.buffer - dt);
  b.stun = Math.max(0, b.stun - dt);
  b.fly = Math.max(0, b.fly - dt);
  b.hitCd = Math.max(0, b.hitCd - dt);
  b.ghost = Math.max(0, b.ghost - dt);
  b.tumble = Math.max(0, b.tumble - dt);
  b.climb = Math.max(0, b.climb - dt);
  if (b.dive === 2 && (b.rest -= dt) <= 0) b.dive = 0;
  b.coyote = b.grounded ? COYOTE : Math.max(0, b.coyote - dt);
  if (b.hang && hangOn(w, b, t, dt)) return;

  let gvx = 0, gvz = 0;
  if (b.ground) {
    carry(b.ground.el, t - dt, t, b, moved);
    b.x += moved.x; b.y += moved.y; b.z += moved.z;
    gvx = moved.x / dt; gvz = moved.z / dt;
  }

  // Yatay hız hedefe doğru
  let tx = inp.x * RUN_SPEED * b.slow + b.pullX, tz = inp.z * RUN_SPEED * b.slow + b.pullZ;
  if (w.winds.length) for (const el of w.winds) {
    if (Math.abs(b.z - el.z) < el.d / 2 && Math.abs(b.x - el.x) < el.w / 2 && Math.abs(b.y - el.y) < el.h / 2) tx += el.v * windAt(el, t);
  }
  if (b.dive) { tx = tz = 0; }
  else if (b.climb > 0) { tx = b.cx * 5; tz = b.cz * 5; }
  if (b.ground && b.ground.el.slide) {
    tx += b.ground.ay[0] * b.ground.el.slide;
    tz += b.ground.ay[2] * b.ground.el.slide;
  }
  // Varilin yanına kayan aşağı doğru çekilir
  if (b.ground?.el.type === 'drum') tz += ((b.z - b.ground.el.z) / b.ground.el.r) * 9;
  const accel = b.stun > 0 ? 5 : b.dive === 1 ? 0 : b.dive ? 26 : b.grounded ? 70 * Math.min(w.grip, b.ground?.el.grip || 1) : b.fly > 0 ? 4 : 28;
  const ddx = tx - b.vx, ddz = tz - b.vz, dl = Math.hypot(ddx, ddz), am = accel * dt;
  if (dl <= am) { b.vx = tx; b.vz = tz; } else { b.vx += (ddx / dl) * am; b.vz += (ddz / dl) * am; }
  if (b.stun <= 0 && !b.dive && (inp.x || inp.z)) b.ry = Math.atan2(inp.x, inp.z);

  let jumped = false;
  if (b.buffer > 0 && b.coyote > 0 && b.stun <= 0 && !b.dive) {
    b.vy = JUMP_SPEED * w.leap; b.vx += gvx; b.vz += gvz;
    b.buffer = 0; b.coyote = 0; b.grounded = false; b.ground = null;
    jumped = true;
    ev.push({ type: 'jump' });
  } else if (b.buffer > 0 && b.air < w.jumps - 1 && !b.grounded && b.stun <= 0 && !b.dive && b.climb <= 0) {
    // Havada ikinci zıplama
    b.vy = JUMP_SPEED * 0.92; b.buffer = 0; b.air++; b.fly = 0;
    jumped = true;
    ev.push({ type: 'jump', air: true });
  } else if (inp.dive && !b.dive && b.stun <= 0) {
    // Yalnızca yavaşsa hızlandırır; pedden ya da platformdan gelen hız korunur
    const dx = Math.sin(b.ry), dz = Math.cos(b.ry), ground = b.coyote > 0, sp = DIVE_SPEED * b.slow;
    const along = b.vx * dx + b.vz * dz, v = Math.max(sp, along);
    b.vx = dx * v; b.vz = dz * v;
    if (ground) { b.vx += gvx; b.vz += gvz; }
    b.vy = Math.max(b.vy, ground ? DIVE_UP : DIVE_AIR_UP);
    b.dive = 1; b.climb = 0; b.buffer = 0; b.coyote = 0; b.grounded = false; b.ground = null;
    jumped = true;
    ev.push({ type: 'dive' });
  }

  b.vy = Math.max(-MAX_FALL, b.vy - w.gAt(b) * dt);
  const fallV = b.vy;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;

  // Yakındaki engeller
  const near = w.near; near.length = 0;
  if (b.ghost <= 0) for (const it of w.items) {
    if (b.z < it.z0 || b.z > it.z1 || b.x < it.x0 || b.x > it.x1 || b.y < it.y0 || b.y > it.y1 || !w.solid(it)) continue;
    poseAt(it.el, t, it.pose, w);
    if (it.pose.gone) continue;
    near.push(it);
  }

  // Yakına düşen meteor savurur
  if (w.map.meteors && w.live && b.ghost <= 0) for (const m of impacts(w.map, t - dt, t, boom)) {
    const dx = b.x - m.x, dz = b.z - m.z, d = Math.hypot(dx, dz), R = m.r + 1.7;
    if (d > R || b.y > 3) continue;
    const k = d > 0.2 ? 1 / d : 0, v = 10 - 4 * (d / R);
    knock(b, k ? dx * k * v : v, dz * k * v, 6, 0.6);
    ev.push({ type: 'hit', power: v, hard: v > 9 });
    return;
  }

  const wasGround = b.grounded;
  b.grounded = false; b.ground = null;
  for (let pass = 0; pass < 2; pass++) {
    for (const it of near) {
      for (const sy of w.spheres) {
        if (!contact(it, b.x, b.y + sy, b.z)) continue;
        // Küçülen karakter, normal boydakinin yuvarlanıp geçtiği alçak basamağa takılmaz
        if (w.rad < RADIUS && wasGround && Math.abs(c.ny) < 0.5 && (it.el.type === 'box' || it.el.type === 'pad') && it.pose.y + it.el.h / 2 - b.y < 0.32) {
          b.x -= c.nx * 0.05; b.z -= c.nz * 0.05; b.y = it.pose.y + it.el.h / 2 - 0.01;
          if (!contact(it, b.x, b.y + sy, b.z)) continue;
        }
        const side = inp.grab && !b.dive && b.stun <= 0 && b.vy < 4 && Math.abs(c.ny) < 0.3 && canHang(it.el), nx = c.nx, nz = c.nz;
        if (resolve(b, it, t, ev)) return;   // savrulma/fırlatma bu adımı bitirir
        const top = it.pose.y + it.el.h / 2 - b.y;
        if (side && !wasGround && !b.grounded && top > 0.15 && top <= LEDGE) {
          const l = Math.hypot(nx, nz) || 1;
          b.hang = it; b.rest = HANG_S; b.cx = -nx / l; b.cz = -nz / l;
          b.vx = b.vy = b.vz = 0; b.ry = Math.atan2(b.cx, b.cz);
          ev.push({ type: 'hang' });
          return;
        }
      }
    }
  }

  // Yokuş aşağı ve platform üstünde zemine yapışık kal
  if (wasGround && !b.grounded && !jumped && b.vy <= 0) {
    const y = b.y;
    b.y -= 0.2;
    for (const it of near) {
      if (HITS[it.el.type] || it.el.type === 'pad') continue;
      if (contact(it, b.x, b.y + rad0, b.z) && c.ny > GROUND_NY) {
        b.y += c.depth / c.ny; b.vy = 0; b.grounded = true; b.ground = it;
        break;
      }
    }
    if (!b.grounded) b.y = y;
  }
  if (b.grounded) b.air = 0;
  if (b.dive === 1 && b.grounded) { b.dive = 2; b.rest = DIVE_REST; }
  if (b.grounded && !wasGround && fallV < -4) ev.push({ type: 'land', speed: -fallV });
}

/** Kenarda asılı durur, süre dolunca kendini yukarı çeker. */
function hangOn(w, b, t, dt) {
  const it = b.hang, el = it.el;
  poseAt(el, t, it.pose, w);
  const top = it.pose.y + el.h / 2 - b.y;
  if (it.pose.gone || top > LEDGE + 0.4) { b.hang = null; return false; }
  carry(el, t - dt, t, b, moved);
  b.x += moved.x; b.y += moved.y; b.z += moved.z;
  if ((b.rest -= dt) > 0) return true;
  b.hang = null; b.climb = 0.45;
  b.vx = moved.x / dt; b.vz = moved.z / dt; b.vy = Math.sqrt(2 * w.gAt(b) * (Math.max(0, top) + 0.3));
  return false;
}

function resolve(b, it, t, ev) {
  const el = it.el;
  const { nx, ny, nz, depth } = c;

  if (HITS[el.type]) {
    b.x += nx * depth; b.y += Math.max(0, ny) * depth; b.z += nz * depth;
    if (b.hitCd > 0) return false;
    // Çubuğun temas noktasındaki hızı yönünde savur
    if (el.type === 'sweeper') {
      const w = spinAt(el, t);
      moved.x = w * (b.z - el.z); moved.z = -w * (b.x - el.x);
    } else velocityAt(el, t, moved);
    const vx = moved.x, vz = moved.z, sp = Math.hypot(vx, vz) || 1;
    let dx = vx / sp + nx * 0.6, dz = vz / sp + nz * 0.6;
    const l = Math.hypot(dx, dz) || 1, k = Math.max(7, Math.min(13, sp * 1.25));
    // Sert darbe takla attırır
    const hard = k > 9.5;
    knock(b, (dx / l) * k, (dz / l) * k, 5.5, hard ? 0.8 : 0.55);
    if (hard) b.tumble = 0.8;
    b.hitCd = 0.6;
    ev.push({ type: 'hit', power: k, hard });
    return true;
  }

  // Trenin önünde duran savrulur; yanına değen yalnızca durur, üstüne çıkan binmiş olur
  if (el.type === 'train' && ny <= GROUND_NY && nx * el.dir > 0.6) {
    b.x += nx * depth;
    if (b.hitCd > 0) return false;
    knock(b, el.dir * 9, b.z < it.pose.z ? -6 : 6, 6.5, 0.8);
    b.tumble = 0.8; b.hitCd = 0.6;
    ev.push({ type: 'hit', power: 11, hard: true });
    return true;
  }

  // Tampon: değeni geldiği yöne fırlatır, üstüne düşeni zıplatır
  if (el.type === 'bumper') {
    b.x += nx * depth; b.y += Math.max(0, ny) * depth; b.z += nz * depth;
    if (b.hitCd > 0) return false;
    if (ny > GROUND_NY) { const dx = b.x - it.pose.x, dz = b.z - it.pose.z, l = Math.hypot(dx, dz) || 1; b.vx = (dx / l) * 5; b.vz = (dz / l) * 5; b.vy = 9; b.stun = Math.max(b.stun, 0.12); b.grounded = false; b.ground = null; b.coyote = 0; b.dive = 0; }
    else { const l = Math.hypot(nx, nz) || 1; knock(b, (nx / l) * el.power, (nz / l) * el.power, 4.5, 0.28); }
    b.hitCd = 0.2;
    ev.push({ type: 'bump', i: el.i });
    return true;
  }

  if (el.type === 'pad' && ny > GROUND_NY) {
    b.y += depth;
    b.vy = el.vy; b.vz = el.vz; b.vx *= 0.5;
    b.fly = 1; b.stun = 0; b.tumble = 0; b.dive = 0; b.coyote = 0; b.buffer = 0; b.grounded = false; b.ground = null;
    ev.push({ type: 'pad' });
    return true;
  }

  if (ny > GROUND_NY) {
    // Zeminde yalnızca yukarı düzelt; eğimde kendiliğinden kayma olmasın
    b.y += depth / ny;
    if (b.vy <= 0) { b.vy = 0; b.grounded = true; b.ground = it; }
    return false;
  }
  b.x += nx * depth; b.y += ny * depth; b.z += nz * depth;
  const vn = b.vx * nx + b.vy * ny + b.vz * nz;
  if (vn < 0) { b.vx -= vn * nx; b.vy -= vn * ny; b.vz -= vn * nz; }
  if (el.type === 'door' && Math.abs(nz) > 0.7) ev.push({ type: 'door', row: el.row, idx: el.idx, nz });
  return false;
}

/** Kamera için: from->to doğrusunun ilk katı çarpma oranı (0..1). */
export function raycast(w, from, to) {
  let best = 1;
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const zMin = Math.min(from.z, to.z), zMax = Math.max(from.z, to.z);
  for (const it of w.items) {
    const el = it.el;
    if (HITS[el.type] || el.r || el.type === 'pad' || el.type === 'wall' || el.type === 'train' || el.type === 'knob' || it.pose.gone || el.mat === 'glass' || el.mat === 'gate' || el.mat === 'hub') continue;
    if (zMax < it.z0 || zMin > it.z1 || !w.solid(it)) continue;
    const o = it.pose, half = [el.w / 2 + 0.2, el.h / 2 + 0.2, el.d / 2 + 0.2];
    const axes = [it.ax, it.ay, it.az];
    let t0 = 0, t1 = best, hit = true;
    for (let i = 0; i < 3 && hit; i++) {
      const a = axes[i];
      const s = (from.x - o.x) * a[0] + (from.y - o.y) * a[1] + (from.z - o.z) * a[2];
      const d = dx * a[0] + dy * a[1] + dz * a[2];
      if (Math.abs(d) < 1e-9) { if (Math.abs(s) > half[i]) hit = false; continue; }
      let u = (-half[i] - s) / d, v = (half[i] - s) / d;
      if (u > v) { const q = u; u = v; v = q; }
      t0 = Math.max(t0, u); t1 = Math.min(t1, v);
      if (t0 > t1) hit = false;
    }
    if (hit && t0 > 0) best = Math.min(best, t0);
  }
  return best;
}
