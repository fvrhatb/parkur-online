import * as THREE from 'three';
import { COLORS } from '/shared/constants.js';
import { billMap } from './bosscosmetics.js';

// Hareketi azalt ayarı açıkken efektler sürer ama seyrekleşir
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const any = (list) => list[(Math.random() * list.length) | 0];
const spread = (v) => (Math.random() - 0.5) * 2 * v;

function starGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.24 : 0.55; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ShapeGeometry(s);
}

/** Sabit boyutlu parçacık havuzu: tek çizim çağrısı, dolunca en eskisi silinir. */
class Pool {
  constructor(scene, geometry, material, max) {
    this.max = max;
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.frustumCulled = false;
    this.items = Array.from({ length: max }, () => ({ life: 0 }));
    this.next = 0; this.dummy = new THREE.Object3D(); this.color = new THREE.Color();
    this.dummy.scale.setScalar(0); this.dummy.updateMatrix();
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, this.dummy.matrix); this.mesh.setColorAt(i, this.color); }
    scene.add(this.mesh);
  }
  emit(o, color) {
    const i = this.next; this.next = (i + 1) % this.max;
    Object.assign(this.items[i], { rx: Math.random() * 6, ry: Math.random() * 6, spin: 4 + Math.random() * 8, max: o.life, flat: false, up: false, drag: 0, tall: 1, ...o });
    this.mesh.setColorAt(i, this.color.set(color));
    this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const d = this.dummy;
    let live = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.items[i];
      if (p.life <= 0) continue;
      live = true;
      p.life -= dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      p.vy -= p.g * dt;
      if (p.flat) p.vy = Math.max(p.vy, -3);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
      const s = p.life <= 0 ? 0 : p.size * Math.min(1, (p.life / p.max) * 2);
      d.position.set(p.x, p.y, p.z); d.rotation.set(p.tall > 1 || p.up ? 0 : p.rx, p.ry, 0);
      d.scale.set(s, p.flat ? s * 0.12 : s * p.tall, s);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    if (live) this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const TRAILS = {
  trail_stars: { pool: 'star', colors: ['#ffd23d', '#fff0a8', '#ffb21a'], every: 0.035, o: () => ({ vy: 0.5 + Math.random() * 0.9, g: 0.6, size: 0.24 + Math.random() * 0.24, life: 0.85, spin: 5 }) },
  trail_fire: { pool: 'spark', colors: ['#ffef7a', '#ff9d1f', '#ff5a14', '#e3260c'], every: 0.018, o: () => ({ vy: 1.2 + Math.random() * 1.4, g: -1, size: 0.2 + Math.random() * 0.22, life: 0.6, spin: 3 }) },
  trail_spark: { pool: 'spark', colors: ['#5ff2ff', '#ffffff', '#b45cff'], every: 0.035, o: () => ({ vy: spread(1.6) + 1, vx: spread(2.2), vz: spread(2.2), g: 2, size: 0.07 + Math.random() * 0.07, tall: 4, life: 0.4, spin: 20 }) },
  trail_green: { pool: 'spark', colors: ['#48ffb0', '#c9ff8a', '#17c97f'], every: 0.045, o: () => ({ vy: 0.5 + Math.random(), g: 0.8, size: 0.13 + Math.random() * 0.1, life: 0.7, spin: 7 }) },
};
TRAILS.trail_dust = { pool: 'star', colors: ['#c9b6ff', '#ffffff', '#8fe6ff', '#ffd9f0'], every: 0.05, o: () => ({ vy: 0.3 + Math.random() * 0.5, g: 0.2, size: 0.14 + Math.random() * 0.16, life: 1, spin: 3 }) };
TRAILS.trail_comet = { pool: 'spark', colors: ['#ffffff', '#9be8ff', '#4aa9ff', '#7a5cff'], every: 0.02, o: () => ({ vy: 0.4 + Math.random() * 0.5, g: -0.2, size: 0.12 + Math.random() * 0.18, tall: 1.8, life: 0.7, spin: 2 }) };
// Mağaza izleri: şekil havuzları ilk kullanımda kurulur
TRAILS.trail_bubble = { pool: 'ball', colors: ['#bfefff', '#ffffff', '#ffd0ec', '#a8d8ff'], every: 0.07, o: () => ({ vy: 0.5 + Math.random() * 0.7, g: -0.7, size: 0.12 + Math.random() * 0.2, life: 1.1, spin: 0 }) };
TRAILS.trail_leaf = { pool: 'leaf', colors: ['#6cc644', '#ff9f2e', '#e2572f', '#f2cf3a'], every: 0.06, o: () => ({ vy: 1.1 + Math.random() * 0.8, g: 2.2, drag: 1.4, size: 0.2 + Math.random() * 0.14, life: 1, spin: 4 }) };
TRAILS.trail_heart = { pool: 'heart', colors: ['#ff4d7d', '#ff8fb8', '#ff2f5b', '#ffd0e0'], every: 0.055, o: () => ({ vy: 0.7 + Math.random() * 0.7, g: -0.1, size: 0.2 + Math.random() * 0.18, life: 0.95, spin: 1.6, up: true }) };
TRAILS.trail_rainbow = { pool: 'ball', band: true, colors: ['#ff4d4d', '#ff9a2e', '#ffe14a', '#4fd86a', '#3fa9ff', '#9a5cff'], every: 0.032, o: () => ({ vx: 0, vy: 0, vz: 0, g: 0, size: 0.15, life: 0.75, spin: 0 }) };
TRAILS.trail_snow = { pool: 'flake', colors: ['#ffffff', '#e3f5ff', '#bfe6ff'], every: 0.05, o: () => ({ vy: 0.9 + Math.random() * 0.8, g: 1.5, drag: 1.2, size: 0.18 + Math.random() * 0.2, life: 1.1, spin: 2.5 }) };
TRAILS.trail_ice = { pool: 'shard', colors: ['#bff2ff', '#ffffff', '#6fd3f7', '#3fa9e8'], every: 0.035, o: () => ({ vy: 1.4 + Math.random() * 1.6, vx: spread(1.3), vz: spread(1.3), g: 6, size: 0.16 + Math.random() * 0.2, life: 0.75, spin: 9 }) };
TRAILS.trail_cash = { pool: 'bill', colors: ['#a8f0b8', '#d9ffd9', '#7fe09a', '#ffe58a'], every: 0.055, o: () => ({ vy: 1.7 + Math.random() * 1.3, vx: spread(1), vz: spread(1), g: 3, drag: 1.2, size: 0.26 + Math.random() * 0.1, life: 1.15, spin: 6 }) };
TRAILS.trail_fairy = { pool: 'star', colors: ['#ffe98a', '#ffb8e0', '#ffffff', '#c9a0ff'], every: 0.035, o: () => ({ vx: spread(0.9), vz: spread(0.9), vy: 0.2 + Math.random() * 1.2, g: 0.9, drag: 1.4, size: 0.08 + Math.random() * 0.16, life: 1.15, spin: 4 }) };
TRAILS.trail_ember = { pool: 'spark', colors: ['#eaffc0', '#7dffb0', '#1fd98a', '#0f9a78'], every: 0.02, o: () => ({ vy: 1 + Math.random() * 1.5, g: -1.2, size: 0.16 + Math.random() * 0.22, tall: 1.5, life: 0.6, spin: 3 }) };
const shape = (draw) => { const s = new THREE.Shape(); draw(s); return new THREE.ShapeGeometry(s, 8); };
const SHAPES = {
  bill: () => new THREE.PlaneGeometry(1.5, 0.75),
  ball: () => new THREE.IcosahedronGeometry(0.5, 2),
  heart: () => shape((s) => { s.moveTo(0, -0.5); s.bezierCurveTo(-0.85, 0.1, -0.45, 0.65, 0, 0.25); s.bezierCurveTo(0.45, 0.65, 0.85, 0.1, 0, -0.5); }),
  shard: () => new THREE.TetrahedronGeometry(0.55),
  flake: () => {
    const p = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a), bar = (x0, y0, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0), nx = (-(y1 - y0) / l) * w, ny = ((x1 - x0) / l) * w; for (const [x, y] of [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x0 + nx, y0 + ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny]]) p.push(x * c - y * s, x * s + y * c, 0); };
      bar(0, 0, 0, 0.6, 0.05); bar(0, 0.32, 0.16, 0.48, 0.04); bar(0, 0.32, -0.16, 0.48, 0.04);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  },
  leaf: () => shape((s) => { s.moveTo(0, -0.6); s.quadraticCurveTo(-0.45, 0, 0, 0.6); s.quadraticCurveTo(0.45, 0, 0, -0.6); }),
};
const CASH = ['#a8f0b8', '#d9ffd9', '#7fe09a', '#ffe58a'];
const PARTIES = {
  party_boss: { pillar: '#ffc928', sets: [['#ffd23d', '#fff3b8'], ['#7fe09a', '#d9ffd9'], ['#ffffff', '#ffd23d']], shape: 'star', cash: true, confetti: ['#ffd23d', '#fff3b8', '#ffb21a'] },
  party_royal: { pillar: '#ffc928', sets: [['#ffd23d', '#fff3b8'], ['#ff2f5b', '#ffb3c4'], ['#ffffff', '#ffd23d'], ['#a66bff', '#ffe27a']], shape: 'star' },
  party_storm: { pillar: '#9b5cff', sets: [['#5ff2ff', '#ffffff'], ['#b45cff', '#e6c8ff'], ['#4d6bff', '#5ff2ff']], shape: 'spark', bolt: true },
  party_emerald: { pillar: '#2fe0a0', sets: [['#48ffb0', '#eafff6'], ['#c9ff8a', '#17c97f'], ['#ffffff', '#48ffb0']], shape: 'star', confetti: ['#17c97f', '#48ffb0', '#c9ff8a', '#ffffff'] },
};

/** Kameranın çevresinde yağan hafif kar; tek çizim çağrısı. */
export class Snow {
  constructor(scene) {
    const n = 420, p = new Float32Array(n * 3);
    this.seed = Array.from({ length: n }, () => [Math.random(), Math.random(), Math.random(), 0.7 + Math.random() * 0.6]);
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), q = g.createRadialGradient(16, 16, 2, 16, 16, 15); q.addColorStop(0, '#fff'); q.addColorStop(0.55, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32);
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), color: '#ffffff', size: 0.16, transparent: true, depthWrite: false, fog: false }));
    this.points.frustumCulled = false; this.points.visible = false; this.t = 0; scene.add(this.points);
  }
  /** Taneler dünyada sabit bir kafeste düşer; kamera yürüyünce arkada kalanlar öne geçer. */
  update(dt, cam, on) {
    this.points.visible = on;
    if (!on) return;
    this.t += dt;
    const p = this.points.geometry.attributes.position, W = 34, H = 20, wrap = (v, c, s) => c - s / 2 + ((((v - c + s / 2) % s) + s) % s);
    this.seed.forEach(([a, b, c, v], i) => p.setXYZ(i, wrap(a * W + Math.sin(this.t * v + b * 9) * 0.7, cam.x, W), wrap(b * H - this.t * 1.5 * v, cam.y, H), wrap(c * W + Math.cos(this.t * v * 0.8 + a * 9) * 0.5, cam.z, W)));
    p.needsUpdate = true;
  }
}

/** Toz, konfeti, izler ve yetkili kutlamaları. */
export class Particles {
  constructor(scene) {
    const glow = () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
    this.scene = scene;
    this.box = new Pool(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), 360);
    this.star = new Pool(scene, starGeometry(), glow(), 420);
    this.spark = new Pool(scene, new THREE.OctahedronGeometry(0.6), glow(), 700);
    this.later = []; this.pillars = []; this.more = {}; this.glow = glow;
  }
  emit(o, color) { this.box.emit(o, color); }
  pool(name) { return this[name] || (this.more[name] ||= new Pool(this.scene, SHAPES[name](), Object.assign(this.glow(), name === 'bill' ? { map: billMap() } : {}), 420)); }

  /** Koşu izi. state her karaktere ait sayaçtır, dir { x, z } varsa iz o yöne savrulur. */
  trail(id, state, p, dt, dir = null) {
    const T = TRAILS[id];
    if (!T) return;
    state.t = Math.min(0.2, (state.t || 0) + dt);
    const every = T.every * (calm ? 1.4 : 1);
    while (state.t >= every) {
      state.t -= every;
      if (T.band) {
        T.colors.forEach((c, i) => this.pool(T.pool).emit({ x: p.x, y: p.y + 0.95 - i * 0.13, z: p.z, ...T.o(), vx: dir ? dir.x : 0, vz: dir ? dir.z : 0 }, c));
        continue;
      }
      const o = T.o();
      this.pool(T.pool).emit({ x: p.x + spread(0.22), y: p.y + 0.12 + Math.random() * 0.25, z: p.z + spread(0.22), ...o, vx: (o.vx ?? spread(0.4)) + (dir ? dir.x : 0), vz: (o.vz ?? spread(0.4)) + (dir ? dir.z : 0) }, any(T.colors));
    }
  }
  burst(x, y, z, colors, n = 46, shape = 'spark', speed = 8, size = 0.22) {
    if (calm) n = Math.ceil(n * 0.7);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), s = speed * (0.75 + Math.random() * 0.35), st = shape === 'star' && i % 3 === 0;
      (st ? this.star : this.spark).emit({ x, y, z, vx: Math.cos(a) * r * s, vy: u * s, vz: Math.sin(a) * r * s, g: 3, drag: 1.7, size: st ? size * 2 : size, life: 0.9 + Math.random() * 0.6 }, colors[i % colors.length]);
    }
  }
  bolt(x, y0, y1, z, color) {
    let bx = x, bz = z;
    for (let y = y1; y > y0; y -= 0.22) {
      bx += spread(0.2); bz += spread(0.2);
      this.spark.emit({ x: bx, y, z: bz, vx: 0, vy: 0, vz: 0, g: 0, size: 0.12, tall: 3, spin: 0, life: 0.28 }, color);
    }
  }
  /** Giriş ışığı. */
  pillar(x, y, z, color) {
    this.pillarGeo ||= new THREE.CylinderGeometry(0.8, 0.95, 9, 24, 1, true).translate(0, 4.5, 0);
    this.pillarMap ||= (() => {
      const cv = document.createElement('canvas'); cv.width = 1; cv.height = 128;
      const g = cv.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 128);
      q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = q; g.fillRect(0, 0, 1, 128);
      return new THREE.CanvasTexture(cv);
    })();
    const m = new THREE.Mesh(this.pillarGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide, map: this.pillarMap, depthWrite: false, fog: false }));
    m.position.set(x, y, z); this.scene.add(m);
    this.pillars.push({ m, t: 0 });
  }
  /** size 'enter' giriş, 'finish' bitiş, 'show' gösteri. boom: her patlamada çağrılır. */
  party(id, { x, y, z }, size, boom = () => {}) {
    const P = PARTIES[id];
    if (!P) return false;
    const at = (s, fn) => this.later.push({ t: s, fn });
    if (size === 'enter') this.pillar(x, y, z, P.pillar);
    const n = size === 'show' ? 9 : size === 'finish' ? 4 : 3, wide = size === 'show' ? 6 : 2.4;
    for (let i = 0; i < n; i++) {
      const bx = x + spread(wide), by = y + (size === 'show' ? 4 + Math.random() * 3.5 : 2.6 + Math.random() * 1.6), bz = z + (size === 'show' ? 3 + Math.random() * 6 : spread(1.5)), set = P.sets[i % P.sets.length];
      at(i * (size === 'show' ? 0.32 : 0.2), () => {
        if (size === 'show' && !calm) for (let k = 0; k < 7; k++) this.spark.emit({ x: bx, y: by - 1 - k * 0.4, z: bz, vx: 0, vy: 3, vz: 0, g: 2, size: 0.1, tall: 2, spin: 0, life: 0.3 }, set[0]);
        if (P.bolt) this.bolt(bx, y, by + 1.5, bz, set[1]);
        this.burst(bx, by, bz, set, size === 'show' ? 60 : 36, P.shape, size === 'show' ? 10 : 6, size === 'show' ? 0.4 : 0.22);
        boom(i);
      });
    }
    // Gökten süzülen banknotlar ve havaya savrulan desteler
    if (P.cash) {
      for (let i = 0, c = (size === 'show' ? 110 : 55) * (calm ? 0.5 : 1); i < c; i++) at(i * 0.022, () => this.pool('bill').emit({ x: x + spread(wide), y: y + (size === 'show' ? 7 : 4.6), z: z + (size === 'show' ? Math.random() * 7 : spread(1.8)), vx: spread(0.6), vy: -0.8, vz: spread(0.6), g: 0.7, size: size === 'show' ? 0.42 : 0.3, life: 2.6, spin: 5 }, any(CASH)));
      for (let i = 0; i < (calm ? 10 : 22); i++) this.pool('bill').emit({ x, y: y + 1, z, vx: spread(3), vy: 6 + Math.random() * 4, vz: spread(3), g: 7, drag: 0.5, size: 0.32, life: 2 }, any(CASH));
    }
    if (P.confetti || size === 'finish') this.confetti(x, y + 1.2, z, calm ? 50 : 80, P.confetti || P.sets.flat());
    return true;
  }
  /** Odadan çıkınca bekleyen patlamalar düşer. */
  clear() { this.later.length = 0; for (const { m } of this.pillars) { m.removeFromParent(); m.material.dispose(); } this.pillars.length = 0; }
  dust(x, y, z, n = 7, color = '#ffffff') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = 1 + Math.random() * 1.8;
      this.emit({ x, y: y + 0.1, z, vx: Math.cos(a) * s, vy: 0.8 + Math.random() * 1.2, vz: Math.sin(a) * s, g: 1.5, size: 0.14 + Math.random() * 0.12, life: 0.35 + Math.random() * 0.25 }, color);
    }
  }
  confetti(x, y, z, n = 90, colors = COLORS) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = Math.random() * 5;
      this.emit({ x, y, z, vx: Math.cos(a) * s, vy: 6 + Math.random() * 7, vz: Math.sin(a) * s, g: 9, size: 0.2, flat: true, life: 1.6 + Math.random() * 1.2 }, any(colors));
    }
  }
  update(dt) {
    if (this.later.length) {
      for (const l of this.later) l.t -= dt;
      const due = this.later.filter((l) => l.t <= 0);
      if (due.length) { this.later = this.later.filter((l) => l.t > 0); for (const l of due) l.fn(); }
    }
    for (const p of this.pillars) {
      p.t += dt;
      const k = p.t / 1.8;
      p.m.material.opacity = 0.8 * Math.min(1, p.t * 6) * Math.max(0, 1 - k); p.m.scale.set(1 - k * 0.45, 1, 1 - k * 0.45);
      if (k >= 1) { p.m.removeFromParent(); p.m.material.dispose(); }
    }
    this.pillars = this.pillars.filter((p) => p.t < 1.8);
    for (const p of [this.box, this.star, this.spark, ...Object.values(this.more)]) p.update(dt);
  }
}

/** Parkurun altındaki bulut denizi (tek çizim çağrısı). */
export function makeClouds(color, length, floorY) {
  const n = 130, d = new THREE.Object3D();
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color }), n);
  for (let i = 0; i < n; i++) {
    const side = Math.random() < 0.5 ? -1 : 1, deep = i % 3 === 0;
    d.position.set(deep ? (Math.random() - 0.5) * 60 : side * (22 + Math.random() * 60), floorY - (deep ? 9 : 5) - Math.random() * 7, -30 + Math.random() * (length + 90));
    const s = 4 + Math.random() * 7;
    d.scale.set(s * 1.7, s * 0.55, s * 1.2);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  }
  m.frustumCulled = false;
  return m;
}

/** space: yıldızlı ve gezegenli gökyüzü. */
export function makeSky([top, mid, low], space = false) {
  const cv = document.createElement('canvas');
  const W = cv.width = space ? 2048 : 4, H = cv.height = space ? 1024 : 256;
  const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0.1, top); gr.addColorStop(0.42, mid); gr.addColorStop(0.56, low);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  if (space) skyStars(g, W, H);
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 24), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1;
  return m;
}

function skyStars(g, W, H) {
  let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (const [x, y, R, c] of [[0.2, 0.3, 230, '90,60,220'], [0.62, 0.36, 260, '210,60,160'], [0.88, 0.2, 200, '40,120,220']]) {
    const q = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, R); q.addColorStop(0, `rgba(${c},.4)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x * W - R, y * H - R, R * 2, R * 2);
  }
  for (let i = 0; i < 620; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`; g.beginPath(); g.arc(r() * W, r() * H * 0.52, 0.7 + r() * 1.5, 0, 7); g.fill(); }
  // Kameranın baktığı yön dokunun ortasının biraz solunda kalır
  for (const [x, y, R, a, b, ring] of [[0.2, 0.36, 26, '#ffc46b', '#e06a3a', 1], [0.315, 0.33, 13, '#9be8ff', '#3b78d8', 0], [0.1, 0.4, 12, '#ff9dc4', '#b23a86', 0], [0.72, 0.36, 24, '#b6f08a', '#3a9a6a', 1]]) {
    const X = x * W, Y = y * H, q = g.createRadialGradient(X - R * 0.4, Y - R * 0.4, R * 0.1, X, Y, R);
    q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
    if (ring) { g.strokeStyle = 'rgba(255,236,190,.9)'; g.lineWidth = R * 0.16; g.beginPath(); g.ellipse(X, Y, R * 1.75, R * 0.42, -0.3, -0.25, Math.PI + 0.25); g.stroke(); }
  }
}

/** Mağaza küçük resimleri: izin ve kutlamanın renkleriyle çizilir. */
const drawStar = (g, x, y, r, rot = 0) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + rot - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
const drawDiamond = (g, x, y, r, tall = 1.3) => { g.beginPath(); g.moveTo(x, y - r * tall); g.lineTo(x + r, y); g.lineTo(x, y + r * tall); g.lineTo(x - r, y); g.fill(); };
const drawBill = (g) => { g.beginPath(); g.roundRect(-15, -8, 30, 16, 2); g.fill(); g.strokeStyle = g.fillStyle = '#3d8a52'; g.lineWidth = 1.6; g.strokeRect(-12, -5.5, 24, 11); g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fill(); };
function thumb(draw) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 150;
  const g = cv.getContext('2d');
  g.beginPath(); g.roundRect(4, 4, 142, 142, 24); g.fillStyle = '#251a4a'; g.fill(); g.clip();
  let s = 7; draw(g, () => { s = (s * 16807) % 2147483647; return s / 2147483647; });
  return cv.toDataURL();
}
export const trailThumb = (id) => thumb((g, r) => {
  const T = TRAILS[id];
  if (T.band) return T.colors.forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 122 - (5 - i) * 11); g.quadraticCurveTo(70, 130 - (5 - i) * 11, 150, 78 - (5 - i) * 11); g.stroke(); });
  for (let i = 0; i < 46; i++) {
    const k = i / 45, x = 12 + k * 118, w = 34 * (1 - k * 0.55), y = 98 - k * 44 + (r() - 0.5) * w;
    g.globalAlpha = 0.35 + k * 0.65; g.fillStyle = T.colors[i % T.colors.length];
    if (T.pool === 'star') drawStar(g, x, y, 4 + k * 9, r());
    else if (T.pool === 'ball') { g.beginPath(); g.arc(x, y, 3 + k * 9 * (0.5 + r() * 0.6), 0, 7); g.fill(); }
    else if (T.pool === 'heart') { const q = 4 + k * 8; g.beginPath(); g.moveTo(x, y + q); g.bezierCurveTo(x - q * 1.7, y - q * 0.3, x - q * 0.8, y - q * 1.3, x, y - q * 0.45); g.bezierCurveTo(x + q * 0.8, y - q * 1.3, x + q * 1.7, y - q * 0.3, x, y + q); g.fill(); }
    else if (T.pool === 'bill') { if (i % 3) continue; g.save(); g.translate(x, y); g.rotate(r() * 1.6 - 0.8); g.scale(0.5 + k * 1.1, 0.5 + k * 1.1); drawBill(g); g.restore(); }
    else if (T.pool === 'leaf') { g.beginPath(); g.ellipse(x, y, 3 + k * 4, 6 + k * 8, r() * 3, 0, 7); g.fill(); }
    else drawDiamond(g, x, y, 3 + k * (id === 'trail_fire' || id === 'trail_ember' ? 9 : 4), id === 'trail_spark' ? 3 : 1.4);
  }
});
export const partyThumb = (id) => thumb((g, r) => {
  const P = PARTIES[id];
  for (const [i, [cx, cy, R]] of [[52, 56, 40], [104, 46, 28], [94, 104, 34]].entries()) {
    const set = P.sets[i % P.sets.length];
    for (let k = 0; k < 30; k++) {
      const a = (k / 10) * 6.283, d = R * (0.35 + 0.32 * Math.floor(k / 10)), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      g.fillStyle = set[k % 2]; if (P.shape === 'star' && k >= 20) drawStar(g, x, y, 6, r()); else drawDiamond(g, x, y, 3);
    }
  }
  if (P.bolt) { g.fillStyle = '#5ff2ff'; g.beginPath(); for (const [x, y] of [[82, 18], [52, 80], [74, 80], [58, 134], [102, 66], [80, 66], [98, 18]]) g.lineTo(x, y); g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.closePath(); g.stroke(); }
  if (P.cash) for (let k = 0; k < 9; k++) { g.save(); g.translate(18 + (k % 3) * 56 + r() * 12, 26 + Math.floor(k / 3) * 46 + r() * 12); g.rotate(r() * 2 - 1); g.scale(1.25, 1.25); g.fillStyle = CASH[k % 4]; drawBill(g); g.restore(); }
  if (P.confetti) for (let k = 0; k < 24; k++) { g.save(); g.translate(r() * 150, r() * 150); g.rotate(r() * 3); g.fillStyle = P.confetti[k % 4]; g.fillRect(-5, -2, 10, 5); g.restore(); }
});
