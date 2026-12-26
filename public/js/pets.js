// Yol arkadaşları: karakterin arkasından gelen küçük hayvanlar. Yalnızca görüntüdür; çarpmaz, yolu kapatmaz.
// Her biri köşe renkli bir gövde ile birkaç oynar parçadan oluşur, geometriler oyuncular arasında ortaktır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PI = Math.PI, INK = '#2b1b4d', WHITE = '#fffaf2';
const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h), cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), cap = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const dummy = new THREE.Object3D(), tone = new THREE.Color();
let mat = null;

/** [geometri, renk, konum, ölçek, dönüş] listesini tek geometriye indirir. */
function join(list) {
  return mergeGeometries(list.map(([g, color, p = [0, 0, 0], s = 1, r = [0, 0, 0]]) => {
    const o = g.index ? g.toNonIndexed() : g.clone(), n = o.attributes.position.count, c = new Float32Array(n * 3);
    dummy.position.set(...p); dummy.rotation.set(...r); if (Array.isArray(s)) dummy.scale.set(...s); else dummy.scale.setScalar(s);
    dummy.updateMatrix(); o.applyMatrix4(dummy.matrix); o.deleteAttribute('uv'); tone.set(color);
    for (let i = 0; i < n; i++) tone.toArray(c, i * 3);
    o.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return o;
  }));
}
/** Parıltılı iki göz. */
const eyes = (x, y, z, r = 0.05) => [-1, 1].flatMap((s) => [[sph(r, 10, 8), INK, [s * x, y, z], [1, 1.25, 0.6]], [sph(r * 0.36, 6, 5), WHITE, [s * x + r * 0.3, y + r * 0.45, z + r * 0.5]]]);
const both = (f) => [-1, 1].flatMap(f);

/**
 * body: gövde parçaları. moves: [tür, konum, parçalar]; tür: 'a' ve 'b' sırayla adım atar, 'wag' sallanır,
 * 'left' ve 'right' kanat gibi çırpar, 'spin' döner, 'ripple' kabarıp iner. air: yerden yüksekliği.
 */
const PETS = {
  pet_chick: () => ({
    body: [[sph(0.27), '#ffd93d', [0, 0.3, 0], [1, 0.95, 1.05]], [sph(0.2), '#ffe169', [0, 0.6, 0.06]], [cone(0.065, 0.13), '#ff9a3d', [0, 0.58, 0.29], 1, [PI / 2, 0, 0]], ...eyes(0.1, 0.64, 0.23, 0.04),
      ...[-0.05, 0, 0.05].map((x) => [cone(0.025, 0.12, 6), '#ffb300', [x, 0.82, 0.03], 1, [0, 0, -x * 7]]), [cone(0.1, 0.18), '#ffc928', [0, 0.36, -0.28], 1, [-PI / 2.6, 0, 0]], ...both((s) => [[sph(0.035, 8, 6), '#ff9d9d', [s * 0.15, 0.57, 0.19]]])],
    moves: [['left', [0.25, 0.36, 0], [[sph(0.15, 10, 8), '#ffc928', [0.03, -0.07, 0], [0.4, 0.9, 1]]]], ['right', [-0.25, 0.36, 0], [[sph(0.15, 10, 8), '#ffc928', [-0.03, -0.07, 0], [0.4, 0.9, 1]]]],
      ['a', [0.1, 0.05, 0.03], [[box(0.09, 0.05, 0.15), '#ff9a3d']]], ['b', [-0.1, 0.05, 0.03], [[box(0.09, 0.05, 0.15), '#ff9a3d']]]],
  }),
  pet_cat: () => ({
    body: [[cap(0.17, 0.26), '#ff9d4d', [0, 0.3, -0.05], 1, [PI / 2, 0, 0]], [sph(0.21), '#ffae66', [0, 0.52, 0.25], [1.08, 0.95, 0.95]], [sph(0.12, 10, 8), WHITE, [0, 0.26, 0.17], [1, 1.1, 0.6]], [sph(0.09, 10, 8), WHITE, [0, 0.46, 0.42], [1.2, 0.75, 0.6]], [sph(0.03, 8, 6), '#ff7aa5', [0, 0.5, 0.48]],
      ...both((s) => [[cone(0.085, 0.17, 4), '#ff9d4d', [s * 0.14, 0.73, 0.22], 1, [0, PI / 4, -s * 0.2]], [cone(0.045, 0.1, 4), '#ffb8cc', [s * 0.14, 0.72, 0.26], 1, [0, PI / 4, -s * 0.2]]]), ...eyes(0.1, 0.56, 0.42, 0.042),
      ...[-0.18, -0.03, 0.1].map((z) => [box(0.24, 0.03, 0.06), '#d9702b', [0, 0.465, z]])],
    moves: [['wag', [0, 0.36, -0.3], [[cap(0.045, 0.3), '#ff9d4d', [0, 0.16, -0.06], 1, [-0.4, 0, 0]], [sph(0.055, 8, 6), WHITE, [0, 0.34, -0.13]]]],
      ['a', [0, 0, 0], [[cap(0.05, 0.08), '#ff9d4d', [0.1, 0.09, 0.14]], [cap(0.05, 0.08), '#ff9d4d', [-0.1, 0.09, -0.2]]]], ['b', [0, 0, 0], [[cap(0.05, 0.08), '#ff9d4d', [-0.1, 0.09, 0.14]], [cap(0.05, 0.08), '#ff9d4d', [0.1, 0.09, -0.2]]]]],
  }),
  pet_robot: () => ({
    body: [[box(0.36, 0.28, 0.28), '#5cc6e8', [0, 0.28, 0]], [box(0.14, 0.12, 0.02), '#ffd93d', [0, 0.29, 0.145]], [box(0.46, 0.32, 0.32), '#eef5fb', [0, 0.62, 0.02]], [box(0.36, 0.21, 0.02), INK, [0, 0.62, 0.185]], [cyl(0.06, 0.06, 0.06), '#8d99ae', [0, 0.45, 0]],
      ...both((s) => [[box(0.07, 0.09, 0.02), '#5ff0e0', [s * 0.085, 0.64, 0.2]], [cyl(0.05, 0.05, 0.06), '#ff7aa5', [s * 0.25, 0.62, 0.02], 1, [0, 0, PI / 2]]]), [box(0.09, 0.02, 0.02), '#5ff0e0', [0, 0.56, 0.2]], [cyl(0.015, 0.015, 0.14), '#8d99ae', [0, 0.84, 0.02]]],
    moves: [['ripple', [0, 0.93, 0.02], [[sph(0.05, 10, 8), '#ff5d8f']]], ['left', [0.21, 0.38, 0], [[cap(0.04, 0.1), '#8d99ae', [0.03, -0.08, 0]]]], ['right', [-0.21, 0.38, 0], [[cap(0.04, 0.1), '#8d99ae', [-0.03, -0.08, 0]]]],
      ['a', [0.1, 0.07, 0], [[box(0.12, 0.13, 0.2), '#8d99ae']]], ['b', [-0.1, 0.07, 0], [[box(0.12, 0.13, 0.2), '#8d99ae']]]],
  }),
  pet_ghost: () => ({
    air: 0.22,
    body: [[sph(0.27), '#f3f0ff', [0, 0.42, 0]], [cyl(0.27, 0.3, 0.26), '#f3f0ff', [0, 0.29, 0]], ...[0, 1, 2, 3, 4, 5].map((i) => [sph(0.105, 8, 6), '#dcd5ff', [Math.sin(i * PI / 3) * 0.2, 0.15, Math.cos(i * PI / 3) * 0.2]]), ...eyes(0.1, 0.46, 0.245, 0.055),
      [sph(0.045, 8, 6), INK, [0, 0.35, 0.265], [0.8, 1, 0.5]], ...both((s) => [[sph(0.04, 8, 6), '#ffb3d1', [s * 0.18, 0.38, 0.21]]])],
    moves: [['left', [0.25, 0.36, 0.05], [[sph(0.08, 8, 6), '#f3f0ff', [0.06, 0, 0], [1.4, 0.8, 0.8]]]], ['right', [-0.25, 0.36, 0.05], [[sph(0.08, 8, 6), '#f3f0ff', [-0.06, 0, 0], [1.4, 0.8, 0.8]]]]],
  }),
  pet_turtle: () => ({
    slow: true,
    body: [[new THREE.SphereGeometry(0.33, 16, 8, 0, PI * 2, 0, PI / 2), '#3f9d5a', [0, 0.17, -0.04], [1, 0.95, 1.1]], [cyl(0.35, 0.33, 0.08), '#f3d58a', [0, 0.16, -0.04], [1, 1, 1.1]], [sph(0.15), '#9bdb7a', [0, 0.36, 0.42], [1, 1.05, 1]], [cap(0.07, 0.1), '#9bdb7a', [0, 0.24, 0.32], 1, [0.7, 0, 0]], ...eyes(0.075, 0.4, 0.54, 0.036),
      [sph(0.09, 8, 6), '#6cc77f', [0, 0.46, -0.04], [1, 0.4, 1]], ...[0, 1, 2, 3, 4].map((i) => [sph(0.085, 8, 6), '#6cc77f', [Math.sin(i * PI * 0.4) * 0.22, 0.365, -0.04 + Math.cos(i * PI * 0.4) * 0.24], [1, 0.45, 1], [Math.cos(i * PI * 0.4) * 0.7, 0, -Math.sin(i * PI * 0.4) * 0.7]])],
    moves: [['wag', [0, 0.14, -0.4], [[cone(0.05, 0.14, 8), '#9bdb7a', [0, 0, -0.05], 1, [-PI / 2, 0, 0]]]],
      ['a', [0, 0, 0], [[sph(0.085, 8, 6), '#9bdb7a', [0.24, 0.08, 0.2]], [sph(0.085, 8, 6), '#9bdb7a', [-0.24, 0.08, -0.26]]]], ['b', [0, 0, 0], [[sph(0.085, 8, 6), '#9bdb7a', [-0.24, 0.08, 0.2]], [sph(0.085, 8, 6), '#9bdb7a', [0.24, 0.08, -0.26]]]]],
  }),
  pet_balloon: () => {
    const A = '#ff5d8f', B = '#ff86ad', shine = [sph(0.03, 6, 5), WHITE];
    return {
      air: 0.05, soft: true,
      body: [[cap(0.12, 0.24), A, [0, 0.36, -0.03], 1, [PI / 2, 0, 0]], [cap(0.09, 0.1), B, [0, 0.52, 0.2], 1, [0.5, 0, 0]], [cap(0.105, 0.14), A, [0, 0.66, 0.36], 1, [PI / 2, 0, 0]], [sph(0.03, 6, 5), INK, [0, 0.67, 0.54]], ...both((s) => [[cap(0.06, 0.13), B, [s * 0.1, 0.8, 0.22], 1, [-0.3, 0, -s * 0.35]]]), ...eyes(0.065, 0.73, 0.44, 0.032), [...shine, [0.05, 0.46, 0.05]], [...shine, [-0.06, 0.93, 0.21]]],
      moves: [['wag', [0, 0.42, -0.26], [[cap(0.045, 0.16), B, [0, 0.1, -0.05], 1, [-0.4, 0, 0]], [sph(0.05, 8, 6), A, [0, 0.24, -0.11]]]],
        ['a', [0, 0, 0], [[cap(0.07, 0.1), B, [0.1, 0.15, 0.12]], [cap(0.07, 0.1), B, [-0.1, 0.15, -0.18]]]], ['b', [0, 0, 0], [[cap(0.07, 0.1), B, [-0.1, 0.15, 0.12]], [cap(0.07, 0.1), B, [0.1, 0.15, -0.18]]]]],
    };
  },
  pet_octopus: () => {
    const legs = (k) => [0, 1, 2, 3].map((i) => { const a = (i * 2 + k) * PI / 4; return [cap(0.06, 0.16), k ? '#9a6bff' : '#a97dff', [Math.sin(a) * 0.23, 0.09, Math.cos(a) * 0.23], 1, [Math.cos(a) * 1.05, 0, -Math.sin(a) * 1.05]]; });
    return {
      soft: true,
      body: [[sph(0.3), '#a97dff', [0, 0.45, 0], [1, 1.08, 1]], [sph(0.2, 10, 8), '#9a6bff', [0, 0.2, 0], [1, 0.6, 1]], ...eyes(0.11, 0.45, 0.26, 0.06), [sph(0.035, 8, 6), INK, [0, 0.33, 0.28], [1.3, 0.6, 0.5]], ...both((s) => [[sph(0.045, 8, 6), '#ff9ec7', [s * 0.2, 0.37, 0.21]]]),
        ...[[0.1, 0.72, 0.1], [-0.13, 0.68, 0.06], [0.02, 0.76, -0.06], [0.2, 0.58, -0.1]].map((p) => [sph(0.035, 6, 5), '#d4bcff', p])],
      moves: [['ripple', [0, 0, 0], legs(0)], ['ripple2', [0, 0, 0], legs(1)]],
    };
  },
  pet_dragon: () => {
    const wing = (s) => { const g = new THREE.Shape(); g.moveTo(0, 0); g.lineTo(s * 0.18, 0.3); g.lineTo(s * 0.46, 0.24); g.quadraticCurveTo(s * 0.36, 0.12, s * 0.38, 0.02); g.quadraticCurveTo(s * 0.26, 0.05, s * 0.22, -0.08); g.quadraticCurveTo(s * 0.12, 0, 0, -0.06); return new THREE.ExtrudeGeometry(g, { depth: 0.025, bevelEnabled: false, curveSegments: 5 }); };
    return {
      air: 0.42,
      body: [[cap(0.17, 0.16), '#37c7a0', [0, 0.32, 0], 1, [0.35, 0, 0]], [sph(0.15, 10, 8), '#ffe9a8', [0, 0.3, 0.08], [0.85, 1.25, 0.8]], [sph(0.2), '#3fd6ad', [0, 0.62, 0.12], [1, 0.92, 1]], [sph(0.12, 10, 8), '#5fe3bf', [0, 0.57, 0.29], [1.1, 0.75, 0.9]], ...both((s) => [[sph(0.015, 6, 5), INK, [s * 0.045, 0.6, 0.39]], [cone(0.04, 0.16, 7), '#ffd93d', [s * 0.1, 0.83, 0.06], 1, [-0.35, 0, -s * 0.25]], [cap(0.05, 0.05), '#37c7a0', [s * 0.1, 0.1, 0.05]], [cap(0.035, 0.07), '#37c7a0', [s * 0.17, 0.34, 0.13], 1, [0.9, 0, 0]]]), ...eyes(0.1, 0.67, 0.28, 0.045),
        ...[[0.77, -0.02], [0.66, -0.09], [0.46, -0.16], [0.32, -0.2]].map(([y, z]) => [cone(0.04, 0.11, 4), '#ff8a3d', [0, y, z], 1, [-0.9, 0, 0]])],
      moves: [['left', [0.1, 0.42, -0.1], [[wing(1), '#ff8a3d']]], ['right', [-0.1, 0.42, -0.1], [[wing(-1), '#ff8a3d']]], ['wag', [0, 0.2, -0.14], [[cone(0.09, 0.42, 8), '#37c7a0', [0, -0.03, -0.18], 1, [-PI / 2 - 0.2, 0, 0]], [cone(0.07, 0.13, 4), '#ff8a3d', [0, -0.07, -0.41], 1, [-PI / 2, 0, 0]]]]],
    };
  },
};
const made = new Map();
function plan(id) {
  if (!made.has(id)) { const d = PETS[id](); made.set(id, { ...d, body: join(d.body), moves: d.moves.map(([k, p, l]) => [k, p, join(l)]) }); }
  return made.get(id);
}

/** Yeri sahibinin dünyadaki izinden bulunur, sonra köküne göre yazılır; sahnesi, görünürlüğü ve silinmesi sahibiyle birdir. */
const SIDE = 0.98, BACK = 0.5, FOLLOW = 6.5;
export class Pet {
  constructor(id) {
    this.id = id; this.def = plan(id); this.on = true; this.near = true;
    mat ||= new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.group = new THREE.Group(); this.inner = new THREE.Group(); this.group.add(this.inner);
    this.main = new THREE.Mesh(this.def.body, mat); this.main.castShadow = true; this.inner.add(this.main);
    this.parts = this.def.moves.map(([k, p, g]) => { const m = new THREE.Mesh(g, mat); m.position.set(...p); m.userData = { k, y: p[1] }; this.inner.add(m); return m; });
    this.time = Math.random() * 9; this.phase = 0; this.still = 0; this.sit = 0; this.go = 0; this.at = null; this.yaw = 0; this.spin = 0;
    this.rest(SIDE, 0);
  }
  /** Sahibinin yanında sabit durur (resim çekimi). */
  rest(x, z, ry = 0) { this.group.position.set(x, 0, z); this.group.rotation.set(0, ry, 0); }
  lite(on) { this.main.castShadow = !on; }

  /** root: sahibinin kökü. dance: sahibi ifade yapıyor. */
  update(dt, root, dance) {
    this.group.visible = this.on && this.near;
    const R = root.position, ry = root.rotation.y, s = Math.sin(ry), c = Math.cos(ry);
    const back = BACK * this.go, tx = R.x + c * SIDE - s * back, tz = R.z - s * SIDE - c * back;   // dururken yanında, koşarken arkasında
    const P = this.at ||= { x: tx, y: R.y, z: tz };
    if (Math.hypot(tx - P.x, R.y - P.y, tz - P.z) > 6) { P.x = tx; P.y = R.y; P.z = tz; }
    const k = 1 - Math.exp(-dt * FOLLOW), ox = P.x, oy = P.y, oz = P.z;
    P.x += (tx - P.x) * k; P.y += (R.y - P.y) * k; P.z += (tz - P.z) * k;
    if (!this.group.visible) return;
    const v = dt > 0 ? Math.hypot(P.x - ox, P.z - oz) / dt : 0, vy = dt > 0 ? (P.y - oy) / dt : 0, moving = v > 0.7, air = Math.abs(vy) > 1.4;
    // Koşarken gittiği yöne, dururken sahibiyle aynı yöne bakar
    let d = ((moving ? Math.atan2(P.x - ox, P.z - oz) : ry) - this.yaw) % (PI * 2);
    if (d > PI) d -= PI * 2; else if (d < -PI) d += PI * 2;
    this.yaw += d * (1 - Math.exp(-dt * 9));
    const dx = P.x - R.x, dz = P.z - R.z;
    this.group.position.set(dx * c - dz * s, P.y - R.y, dx * s + dz * c);
    this.group.rotation.y = this.yaw - ry;

    this.time += dt; this.still = moving || air || dance ? 0 : this.still + dt;
    const T = this.time, D = this.def, I = this.inner, e = Math.min(1, dt * 7);
    this.go += ((moving || dance ? 1 : 0) - this.go) * Math.min(1, dt * 9);
    this.sit += ((this.still > 1.6 && !D.air ? 1 : 0) - this.sit) * e;
    this.phase += dt * (moving ? 9 + Math.min(8, v) : dance ? 11 : 3) * (D.slow ? 0.85 : 1);
    this.spin = dance ? this.spin + dt * 4.5 : this.spin * Math.max(0, 1 - dt * 8);
    if (!dance && this.spin > PI) this.spin -= PI * 2;
    const step = Math.sin(this.phase), hop = Math.abs(step) * this.go;
    I.position.y = (D.air ? D.air + Math.sin(T * 2.4) * 0.05 : hop * (dance ? 0.2 : 0.09)) - this.sit * 0.05;
    I.rotation.set(-this.sit * 0.2 + (air ? -Math.max(-0.4, Math.min(0.4, vy * 0.05)) : D.air ? this.go * 0.18 : 0), dance ? this.spin : this.spin, step * 0.07 * this.go);
    const q = D.soft ? Math.sin(this.phase * 2) * 0.06 * (0.35 + this.go) : 0;
    I.scale.set(1 + q, 1 - q, 1 + q);
    for (const m of this.parts) {
      const { k: kind, y } = m.userData;
      if (kind === 'a' || kind === 'b') { const w = (kind === 'a' ? 1 : -1) * step * this.go; m.position.y = y + Math.max(0, w) * 0.07; m.position.z = (m.userData.z ??= m.position.z) + w * 0.06 + this.sit * 0.03; }
      else if (kind === 'wag') m.rotation.y = Math.sin(T * (2.6 + this.go * 7)) * (0.35 + this.go * 0.25);
      else if (kind === 'left' || kind === 'right') { const f = D.air > 0.4 ? Math.sin(T * 13) * 0.55 : air ? 0.9 + Math.sin(T * 34) * 0.4 : Math.sin(T * 2.4) * 0.08 + this.go * Math.abs(step) * 0.5; m.rotation.z = kind === 'left' ? f : -f; }
      else m.scale.setScalar(1 + Math.sin(T * (4 + this.go * 9) + (kind === 'ripple2' ? PI : 0)) * (0.06 + this.go * 0.08));
    }
  }
  dispose() { this.group.removeFromParent(); }
}
export const makePet = (id) => (PETS[id] ? new Pet(id) : null);
