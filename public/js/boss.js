// Patron savaşının ekrandaki yüzü: patronlar, yerdeki uyarılar, bombalar ve göstergeler.
import * as THREE from 'three';
import { BOSS, BOSSES, shove, bossAt, bossEl, tileSpot, TILE_W } from '/shared/boss.js';
import { play, playAt } from './audio.js';
import { Touch } from './touch.js';
import { hint } from './hint.js';
import { flat, lit, paint, mesh, box, ball, tube, disc, ring, slab, fan, drop, shade } from './kit3.js';

const { sin, cos, abs, max, min, PI, hypot, atan2 } = Math;
const RED = '#f0002f', HOT = '#ff8a1f', R = BOSS.ARENA;
const clamp = (v) => max(0, min(1, v)), G = () => new THREE.Group();

// ---- Patronların modelleri: hepsi +z yönüne bakar ----
function eyes(g, y, z, dx, r, brow) {
  for (const s of [-1, 1]) {
    mesh(ball(r), '#ffffff', s * dx, y, z, g).scale.z = 0.5; mesh(ball(r * 0.5), '#1d1430', s * dx * 0.9, y - r * 0.1, z + r * 0.38, g).scale.z = 0.5;
    const b = mesh(box(r * 2.3, r * 0.5, r * 0.6), brow, s * dx, y + r * 0.95, z + r * 0.25, g); b.rotation.z = s * 0.42;
  }
}
const MODELS = {
  hamur() {
    const g = G(), body = G(), arms = [], D = '#f3d6a4', K = '#d39a55';
    g.add(body);
    mesh(ball(2.15, 28, 20), D, 0, 1.95, 0, body).scale.set(1.08, 0.92, 1.02);
    for (const [y, r, t] of [[0.95, 2.02, 0.3], [2.9, 1.62, 0.24]]) mesh(new THREE.TorusGeometry(r, t, 10, 30).rotateX(PI / 2), '#ecc88f', 0, y, 0, body);
    for (const [x, y, z, r] of [[-1.3, 1.5, 1.5, 0.3], [1.5, 2.3, 1.1, 0.24], [0.5, 0.9, 1.95, 0.2]]) mesh(ball(r, 12, 8), '#fff3d9', x, y, z, body);
    eyes(body, 2.75, 1.66, 0.62, 0.36, K);
    mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 18, PI), '#7a3b22', 0, 1.62, 2.0, body);   // asık ağız
    const crown = G(); crown.position.y = 3.72; body.add(crown);
    mesh(tube(0.95, 0.82, 0.5, 24), K, 0, 0, 0, crown);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; mesh(ball(0.27, 12, 8), i % 2 ? '#c4823c' : '#e2b06a', sin(a) * 0.86, 0.38, cos(a) * 0.86, crown).scale.y = 1.5; }
    for (const s of [-1, 1]) { const a = G(); a.position.set(s * 2.05, 2.3, 0.2); mesh(ball(0.62, 16, 12), D, s * 0.35, -0.35, 0.2, a).scale.y = 1.35; mesh(ball(0.5, 14, 10), '#ecc88f', s * 0.55, -1.15, 0.45, a); body.add(a); arms.push(a); }
    return { g, body, arms, head: crown, heart: [0, 2.15, 2.05], top: 4.6 };
  },
  usta() {
    const g = G(), body = G(), arms = [], I = '#7d8aa3', J = '#58647c', Y = '#ffb02e';
    g.add(body);
    for (const s of [-1, 1]) { mesh(tube(0.45, 0.55, 1.1), J, s * 0.95, 0.55, 0, body); mesh(box(1.1, 0.3, 1.5), '#3f485c', s * 0.95, 0.15, 0.15, body); }
    mesh(box(3.3, 2.1, 2.3), I, 0, 2.1, 0, body); mesh(box(3.45, 0.32, 2.45), Y, 0, 1.2, 0, body); mesh(box(3.45, 0.2, 2.45), J, 0, 3.05, 0, body);
    for (const s of [-1, 1]) for (const y of [1.6, 2.7]) mesh(ball(0.12, 8, 6), '#c9d2e3', s * 1.45, y, 1.17, body);
    const head = G(); head.position.y = 3.75; body.add(head);
    mesh(box(1.7, 1.15, 1.5), J, 0, 0, 0, head); mesh(box(1.45, 0.42, 0.12), '#1d1430', 0, 0.08, 0.76, head);
    for (const s of [-1, 1]) { const e = mesh(box(0.42, 0.2, 0.1), lit('#ff5a3c'), s * 0.36, 0.1, 0.82, head); e.rotation.z = s * 0.3; mesh(tube(0.2, 0.2, 0.3), Y, s * 0.95, 0, 0, head).rotation.z = PI / 2; }
    mesh(box(1.0, 0.13, 0.1), '#c9d2e3', 0, -0.36, 0.76, head);
    const mag = G(); mag.position.y = 0.72; head.add(mag); mesh(new THREE.TorusGeometry(0.5, 0.17, 10, 20, PI), '#e8364f', 0, 0.55, 0, mag).rotation.z = PI;
    for (const s of [-1, 1]) mesh(tube(0.17, 0.17, 0.32), '#eef2f8', s * 0.5, 0.7, 0, mag);
    for (const s of [-1, 1]) { const a = G(); a.position.set(s * 1.95, 2.75, 0); mesh(ball(0.5, 14, 10), Y, 0, 0, 0, a); mesh(tube(0.24, 0.28, 1.5), J, s * 0.2, -0.85, 0.15, a); mesh(box(0.85, 0.85, 1.2), '#3f485c', s * 0.25, -1.75, 0.25, a); body.add(a); arms.push(a); }
    return { g, body, arms, head, mag, heart: [0, 2.15, 1.25], top: 5.4 };
  },
  ejder() {
    const g = G(), body = G(), arms = [], P = '#5b4bd6', Q = '#3c2fa3', C = '#ffe08a';
    g.add(body);
    mesh(ball(2.5, 26, 18), P, 0, 2.2, 0, body).scale.set(1, 0.92, 1.1); mesh(ball(2.1, 22, 16), C, 0, 1.95, 0.75, body).scale.set(0.82, 0.86, 1);
    for (const s of [-1, 1]) { mesh(ball(0.85, 14, 10), Q, s * 1.9, 0.6, 1.2, body).scale.set(1, 0.8, 1.3); for (let i = -1; i < 2; i++) mesh(new THREE.ConeGeometry(0.14, 0.5, 8).rotateX(PI / 2), '#fff7ea', s * 1.9 + i * 0.35, 0.25, 2.35, body); }
    for (let i = 0; i < 4; i++) mesh(ball(1.05 - i * 0.13, 16, 12), P, 0, 3.5 + i * 0.55, 0.6 + i * 0.34, body);
    const head = G(); head.position.set(0, 5.4, 1.9); body.add(head);
    mesh(ball(1.0, 20, 14), P, 0, 0, 0, head).scale.set(1, 0.85, 1.1); mesh(box(1.1, 0.55, 1.2), P, 0, -0.25, 0.95, head); mesh(box(0.95, 0.2, 1.05), '#ff7a59', 0, -0.62, 0.85, head);
    for (const s of [-1, 1]) { mesh(ball(0.1, 8, 6), '#1d1430', s * 0.3, 0.02, 1.55, head); const h = mesh(new THREE.ConeGeometry(0.22, 1.1, 10), C, s * 0.55, 0.95, -0.35, head); h.rotation.set(-0.5, 0, -s * 0.35); }
    eyes(head, 0.42, 0.78, 0.45, 0.28, Q);
    for (let i = 0; i < 6; i++) mesh(new THREE.ConeGeometry(0.26, 0.7, 4), HOT, 0, 4.9 - i * 0.62, -0.45 - i * 0.42, body).rotation.x = -0.7;
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(1.2, 2.2); shape.lineTo(5.2, 2.6); shape.quadraticCurveTo(4.3, 1.4, 4.4, 0.3); shape.quadraticCurveTo(3.2, 0.7, 2.8, -0.6); shape.quadraticCurveTo(1.8, 0, 0.4, -1);
    for (const s of [-1, 1]) { const a = G(); a.position.set(s * 1.5, 3.3, -0.7); const w = mesh(new THREE.ShapeGeometry(shape), new THREE.MeshLambertMaterial({ color: '#8f7bff', side: THREE.DoubleSide }), 0, 0, 0, a); w.scale.x = s; mesh(tube(0.1, 0.16, 2.5), Q, s * 0.6, 1.1, 0, a).rotation.z = -s * 0.5; mesh(tube(0.07, 0.1, 4), Q, s * 3.2, 2.4, 0, a).rotation.z = PI / 2 - s * 0.1; body.add(a); arms.push(a); }
    for (let i = 0; i < 5; i++) mesh(ball(0.9 - i * 0.16, 12, 8), i % 2 ? Q : P, sin(i * 0.5) * 1.2, 0.8, -2.4 - i * 0.75, body);
    return { g, body, arms, head, heart: [0, 2.2, 2.75], top: 7.4 };
  },
};

// ---- Yerdeki uyarılar ve saldırılar. Her biri { g, at(t) } döndürür ----
const pulse = (t) => 0.75 + 0.25 * sin(t * 16);
const DRAW = {
  circle(a, P) {
    const g = G(), in_ = mesh(disc(1), paint(RED, 0.6), 0, 0, 0, g), out = mesh(ring(a.r - 0.22, a.r), paint('#ffffff', 0.9), 0, 0.01, 0, g), back = mesh(disc(a.r), paint(RED, 0.32), 0, 0, 0, g);
    g.position.set(a.x, 0.05, a.z);
    const rock = a.src === 'meteor' ? mesh(new THREE.IcosahedronGeometry(1, 0), '#6b4a3a', a.x, 30, a.z) : null;
    let hit = false;
    return { g, add: rock, at(t) {
      const u = clamp((t - a.w) / (a.t - a.w)); in_.scale.setScalar(max(0.01, u * a.r)); out.material.opacity = 0.9 * pulse(t);
      if (rock) { const f = (a.t - t) / 0.7; rock.visible = f > 0 && f < 1; rock.position.y = max(0, f) * 24 + 0.6; rock.rotation.set(t * 5, t * 3, 0); }
      if (!hit && t >= a.t) { hit = true; P.slam(a, rock ? 0.8 : 1.6); }
      const gone = t >= a.t; back.visible = in_.visible = !gone; out.visible = !gone;
    } };
  },
  ring(a) {
    const g = G(), H = [0, 1].map((i) => mesh(tube(1, 1, 0.55, 56, true), paint(i ? '#fff1d0' : HOT, i ? 0.85 : 0.6), 0, 0.27, 0, g)), f = mesh(ring(0.93, 1), paint(HOT, 0.55), 0, 0.05, 0, g);
    g.position.set(a.x, 0, a.z);
    return { g, at(t) { const r = (a.r0 || 0) + max(0, t - a.t) * a.v; g.visible = t >= a.t && t < a.e; H[0].scale.set(r + 0.4, 1, r + 0.4); H[1].scale.set(r, 1.15, r); f.scale.set(r + 0.4, 1, r + 0.4); } };
  },
  ball(a) {
    const g = G(), len = 2 * R, lane = mesh(slab(a.rad * 2, len), paint(RED, 0.3), 0, 0.05, 0, g), arr = [];
    const mid = { x: a.dx ? 0 : a.x, z: a.dz ? 0 : a.z }; g.position.set(mid.x, 0, mid.z); g.rotation.y = atan2(a.dx, a.dz);
    for (let i = 0; i < 5; i++) { const c = mesh(new THREE.CircleGeometry(0.75, 3).rotateX(-PI / 2).rotateY(-PI / 2), paint('#ffffff', 0.7), 0, 0.06, -12 + i * 6, g); arr.push(c); }
    const b = G(); mesh(ball(a.rad, 22, 16), '#f3d6a4', 0, 0, 0, b); for (let i = 0; i < 6; i++) { const q = i * 1.05; mesh(ball(0.26, 10, 8), '#d39a55', sin(q) * a.rad * 0.92, cos(q * 1.7) * a.rad * 0.5, cos(q) * a.rad * 0.92, b); }
    g.add(b); shade(b);
    return { g, at(t) {
      const on = t >= a.w; lane.visible = on; lane.material.opacity = t < a.t ? 0.3 + 0.25 * pulse(t) : 0.3;
      arr.forEach((c, i) => { c.visible = on && t < a.t; c.position.z = -12 + ((i * 6 + (t - a.w) * 14) % 28); });
      const s = (t - a.t) * a.v; b.visible = t >= a.t && t < a.e; b.position.set(0, a.rad, -(R + 1) + s); b.rotation.x = s / a.rad;
    } };
  },
  arms(a) {
    const g = G(), rods = []; g.position.set(a.x, 0, a.z);
    for (let i = 0; i < a.n; i++) {
      const h = G(), f = mesh(slab(1.2, 1), paint(RED, 0.4), 0, 0.06, 0.5, h), s = G(); mesh(box(0.75, 0.62, 1), '#58647c', 0, 0.36, 0.5, s); mesh(box(0.8, 0.14, 1), lit('#ffb02e'), 0, 0.7, 0.5, s); h.add(s); g.add(h); rods.push([h, f, s]);
    }
    return { g, at(t) {
      const on = t >= a.t, cur = a.a + a.s * max(0, t - a.t) - (on ? 0 : a.s * 0.06 * sin(t * 12));
      rods.forEach(([h, f, s], i) => { const th = cur + (i * 2 * PI) / a.n, len = min(a.len, R / max(abs(sin(th)), abs(cos(th)))); h.rotation.y = th; h.scale.z = len; f.material.opacity = on ? 0.18 : 0.25 + 0.3 * pulse(t); s.visible = on; s.scale.y = clamp((t - a.t) * 6); });
      g.visible = t < a.e;
    } };
  },
  tiles(a) {
    const g = G(), n = a.list.length, m = new THREE.InstancedMesh(slab(TILE_W - 0.2, TILE_W - 0.2), paint(RED, 0.4), n), fire = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 1.5, 7), new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.9 }), n * 5), M = new THREE.Matrix4();
    m.frustumCulled = fire.frustumCulled = false; g.add(m, fire);
    a.list.forEach((c, i) => { const p = tileSpot(c); m.setMatrixAt(i, M.makeTranslation(p.x, 0.05, p.z)); });
    return { g, at(t) {
      const on = t >= a.t; m.material.color.set(on ? HOT : RED); m.material.opacity = on ? 0.75 : 0.3 + 0.4 * clamp((t - a.w) / (a.t - a.w)) * pulse(t); fire.visible = on;
      if (on) { a.list.forEach((c, i) => { const p = tileSpot(c); for (let k = 0; k < 5; k++) { const h = 0.5 + 0.5 * abs(sin(t * 9 + k * 2 + i)); M.makeScale(1, h, 1).setPosition(p.x + ((k % 3) - 1) * 1.35, 0.72 * h, p.z + (k % 2 ? 1.2 : -1.2) * (k === 4 ? 0 : 1)); fire.setMatrixAt(i * 5 + k, M); } }); fire.instanceMatrix.needsUpdate = true; }
    } };
  },
  cone(a, P) {
    const half = abs(a.a1 - a.a0) / 2 + a.hw, g = G(), f = mesh(fan(a.len, half), paint(RED, 0.32), 0, 0.05, 0, g), edge = mesh(fan(a.len, 0.03, 2), paint('#ffffff', 0.8), 0, 0.06, 0, g), jet = G();
    g.position.set(a.x, 0, a.z); f.rotation.y = (a.a0 + a.a1) / 2; g.add(jet);
    const J = [[a.hw * 0.95, HOT, 0.75, 0.3], [a.hw * 0.6, '#ffd84a', 0.85, 0.6], [a.hw * 0.3, '#fff7d6', 0.9, 0.9]].map(([h, c, o, y]) => mesh(fan(a.len, h, 8), paint(c, o), 0, y, 0, jet));
    const puffs = Array.from({ length: 12 }, (_, i) => mesh(ball(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? HOT : '#ffd84a', transparent: true, opacity: 0.8 }), 0, 0.8, 2 + i * 2.1, jet));
    return { g, at(t) {
      const on = t >= a.t, u = clamp((t - a.t) / (a.e - a.t)); f.material.opacity = on ? 0.14 : 0.25 + 0.3 * pulse(t);
      edge.rotation.y = on ? a.a0 + (a.a1 - a.a0) * u : a.a0 + (a.a1 - a.a0) * (((t - a.w) * 1.6) % 1); edge.visible = !on;
      jet.visible = on && t < a.e; jet.rotation.y = a.a0 + (a.a1 - a.a0) * u; J.forEach((m, i) => { m.scale.x = 1 + 0.15 * sin(t * 30 + i); });
      puffs.forEach((p, i) => { p.position.y = 0.7 + 0.45 * sin(t * 22 + i * 2); p.scale.setScalar((0.5 + i * 0.13) * (1 + 0.25 * sin(t * 17 + i))); });
      if (jet.visible) P.breath = { on: t, a: jet.rotation.y };
    } };
  },
  strip(a) {
    const g = G(), d = a.z + R, n = 26, f = mesh(slab(2 * R, d), paint(RED, 0.4), 0, 0.05, -R + d / 2, g), s = new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 1.3, 8), flat('#c9d2e3'), n * 2), M = new THREE.Matrix4();
    s.frustumCulled = false; g.add(s);
    return { g, at(t) { const k = clamp((t - a.t + 0.25) * 4); f.material.opacity = 0.3 + 0.25 * pulse(t); for (let i = 0; i < n * 2; i++) s.setMatrixAt(i, M.makeTranslation(-R + 0.6 + (i % n) * ((2 * R - 1.2) / (n - 1)), -0.7 + 1.3 * k, -R + 0.9 + (i < n ? 0 : 1.6))); s.instanceMatrix.needsUpdate = true; } };
  },
  pull(a) {
    const g = G(), H = Array.from({ length: 5 }, () => mesh(ring(0.95, 1), paint('#c58bff', 0.6), 0, 0.07, 0, g)); g.position.set(a.x, 0, a.z);
    return { g, at(t) { H.forEach((m, i) => { const u = 1 - ((t * 0.7 + i / 5) % 1); m.scale.setScalar(2 + u * 14); m.material.opacity = (t < a.t ? 0.25 : 0.7) * (1 - u * 0.7); }); } };
  },
  gust(a) {
    const g = G(), n = 40, m = new THREE.InstancedMesh(box(0.07, 0.07, 3.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }), n), M = new THREE.Matrix4(); m.frustumCulled = false; g.add(m);
    return { g, at(t) { const k = t < a.t ? 0.35 : 1; m.material.opacity = 0.6 * k; for (let i = 0; i < n; i++) m.setMatrixAt(i, M.makeTranslation(-R + ((i * 7.31) % (2 * R)), 0.4 + ((i * 3.7) % 3.2), R - ((i * 5.3 + t * 26 * k) % (2 * R)))); m.instanceMatrix.needsUpdate = true; } };
  },
};

const SAYS = { slam: 'Üstüne geliyor! Dalgadan zıpla', slam2: 'İki dalga geliyor, iki kez zıpla', balls: 'Toplar geliyor, şeritten çık', arms: 'Kollar dönüyor, zıpla', tiles: 'Kırmızı kareler yanacak', magnet: 'Mıknatıs çekiyor, uzaklaş', flame: 'Alev süpürecek, karşı yana geç', meteors: 'Göktaşları düşüyor', gust: 'Rüzgâr dikenlere itiyor, öne koş' };

export class BossPlay {
  constructor(game) { this.g = game; this.group = G(); game.scene.add(this.group); this.reset(); }
  get on() { return this.g.map?.kind === 'boss' && !!this.g.room; }
  get live() { return this.on && this.g.room.state === 'RACING'; }
  get t() { return this.g.clock(); }
  get info() { return BOSSES[this.g.map.boss]; }
  /** Yerde yatıyor muyum? */
  get down() { return this.live && this.t < (this.downs.get(this.g.me?.id) || 0); }
  get carrying() { return this.live && this.held.has(this.g.me?.id); }

  reset() {
    for (const a of this.atks || []) { drop(a.d.g); if (a.d.add) drop(a.d.add); }
    for (const b of this.bombs?.values() || []) drop(b.m);
    for (const s of this.shells?.values() || []) drop(s);
    if (this.model) { drop(this.model.g); this.model = null; }
    this.atks = []; this.bombs = new Map(); this.held = new Map(); this.downs = new Map(); this.safes = new Map(); this.shells = new Map(); this.flies = [];
    Object.assign(this, { jump: null, openTo: 0, hp: 0, max: 0, lives: 0, say: '', sayTo: 0, flash: 0, el: null, ry: 0, breath: null, key: '' });
  }
  room(room) {
    const key = room && this.on ? `${room.code}${room.round}${room.state === 'LOBBY'}` : '';
    if (key !== this.key || !this.on) { this.reset(); this.key = key; if (this.on && room.ground == null) this.build(); }
    if (!this.on) return;
    if (room.game) { this.hp = room.game.hp; this.max = room.game.max; this.lives = room.game.lives; this.life0 = room.game.life0; }
    if (room.state === 'FINISHED' && this.done !== this.key) {
      this.done = this.key; this.end = { won: room.game?.won, t: this.t };
      for (const a of this.atks) { drop(a.d.g); if (a.d.add) drop(a.d.add); } this.atks = [];
      if (room.game?.won) { play('boom'); play('finish'); this.g.shake = 0.8; } else play('roar');
    } else if (room.state === 'COUNTDOWN') { this.end = null; this.done = ''; }
  }
  build() {
    const M = this.model = MODELS[this.info.id](); shade(M.g); this.group.add(M.g);
    const h = this.heart = G(); h.position.set(...M.heart); M.body.add(h);
    this.core = mesh(ball(0.55, 18, 14), new THREE.MeshBasicMaterial({ color: '#ff5d8f' }), 0, 0, 0, h); this.halo = mesh(ring(0.7, 0.95).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, side: THREE.DoubleSide }), 0, 0, 0.35, h);
    this.stars = G(); this.stars.position.y = M.top; M.g.add(this.stars);
    for (let i = 0; i < 5; i++) mesh(new THREE.OctahedronGeometry(0.28), lit('#ffd93d'), sin((i / 5) * PI * 2) * 1.5, 0, cos((i / 5) * PI * 2) * 1.5, this.stars);
    this.shadow = mesh(disc(this.info.r), paint('#1d1430', 0.35), 0, 0.03, 0, this.group); M.extra = this.shadow;
    const home = this.info.at; M.g.position.set(home[0], 0, home[1]); this.ry = PI; this.stand(0);
  }
  /** Fizikteki gövde: patron havadayken yoktur. */
  stand(t) {
    if (!this.model) return;
    const p = this.pos = bossAt(this.info.at, this.jump, t), key = p.air || this.end?.won ? '-' : p.x.toFixed(2) + p.z.toFixed(2);
    if (key !== this.el) { this.el = key; this.g.world.put('boss', key === '-' ? null : bossEl(this.info, p.x, p.z)); }
  }

  bomb([i, x, z, by, at]) {
    let b = this.bombs.get(i);
    if (!b) {
      const m = G(); mesh(ball(0.5, 18, 14), '#2b2540', 0, 0.55, 0, m); mesh(tube(0.14, 0.18, 0.2), '#6b6390', 0, 1.08, 0, m); const s = mesh(ball(0.13, 8, 6), lit('#ffb02e'), 0.12, 1.3, 0, m); mesh(ball(0.12, 8, 6), '#ffffff', -0.2, 0.75, 0.38, m); shade(m); s.castShadow = false;
      const r = mesh(ring(0.75, 0.95), paint('#7dff9c', 0.9), 0, 0.05, 0, m); b = { m, r, s }; this.group.add(m); this.bombs.set(i, b);
    }
    Object.assign(b, { x, z, by, at });
    if (by) this.held.set(by, i); else for (const [p, j] of this.held) if (j === i) this.held.delete(p);
  }
  add(a) { const d = DRAW[a.k](a, this); this.group.add(d.g); if (d.add) { d.add.castShadow = true; this.group.add(d.add); } this.atks.push({ a, d }); }
  /** Yere vuruş: ses, toz ve sarsıntı. */
  slam(a, k) { const { g } = this; playAt(k > 1 ? 'slam' : 'boom', a, g.camera); g.particles.dust(a.x, 0.4, a.z, k > 1 ? 34 : 14, k > 1 ? '#fff1d0' : '#ffb02e'); g.shake = max(g.shake, k * 0.25); }

  on_(d) {
    const { g } = this, me = g.me?.id;
    if (!this.on) return;
    if (d.k === 'all') {
      for (const x of this.atks) { drop(x.d.g); if (x.d.add) drop(x.d.add); } this.atks = [];
      this.hp = d.hp; this.max = d.max; this.lives = d.lives; this.openTo = d.open; this.jump = d.jump; d.atks.forEach((a) => this.add(a)); d.bombs.forEach((b) => this.bomb(b)); for (const [id, to] of d.down) this.downs.set(id, to);
    } else if (d.k === 'atk') { d.list.forEach((a) => this.add(a)); if (d.jump) this.jump = d.jump; this.say = SAYS[d.kind]; this.sayTo = this.t + 2.6; this.act = { kind: d.kind, t: this.t }; play(d.kind === 'flame' || d.kind === 'gust' ? 'growl' : 'tick'); }
    else if (d.k === 'open') { this.openTo = d.to; if (d.to) { play('warp'); g.hooks.onTeam({ big: 'Şimdi!', sub: 'Zayıf noktası açık, bombaları fırlat', tone: 'good' }); } }
    else if (d.k === 'bomb') this.bomb(d.b);
    else if (d.k === 'take') { const b = this.bombs.get(d.i); if (b) b.by = d.id; this.held.set(d.id, d.i); if (d.id === me) { play('grab'); Touch.buzz(25); } }
    else if (d.k === 'throw') { const b = this.bombs.get(d.i); this.held.delete(d.id); if (b) { b.by = -1; b.fly = d; } this.bean(d.id)?.push(); if (d.id === me) { play('dive'); if (!d.good) g.hooks.onBoss('far'); } }
    else if (d.k === 'boom') {
      const b = this.bombs.get(d.i); if (b) { drop(b.m); this.bombs.delete(d.i); }
      this.hp = d.hp; this.flash = 1; const y = this.model ? this.model.heart[1] : 2; g.particles.dust(d.x, y, d.z, 22, '#ffb02e'); if (d.open) g.particles.confetti(d.x, y, d.z, 26); playAt('boom', d, g.camera); g.shake = max(g.shake, d.open ? 0.35 : 0.18);
      if (d.id === me) g.hooks.onBoss('hit', d.n, d.open);
      if (d.phase) { play('roar'); g.hooks.onTeam({ big: d.phase === 1 ? 'Kızdı!' : 'Çok kızdı!', sub: 'Saldırıları hızlandı', tone: 'bad' }); }
    } else if (d.k === 'down') {
      this.downs.set(d.id, d.to); this.lives = d.lives; const at = d.id === me ? g.body : g.remotes.get(d.id)?.pos; if (at) g.particles.dust(at.x, at.y + 0.6, at.z, 14, '#ff8aa5');
      if (d.id === me) { play('out'); Touch.buzz(80); g.shake = 0.4; g.hooks.onBoss('down', d.lives); } else playAt('fake', at || g.body, g.camera);
    } else if (d.k === 'up') { this.downs.delete(d.id); this.safes.set(d.id, d.safe); if (d.id === me) play('checkpoint'); }
  }
  bean(id) { return this.g.beanOf(id); }

  /** Her fizik adımından önce: rüzgâr, mıknatıs, bomba yükü ve yerde yatma. */
  step(b, t, inp) {
    if (!this.live) return;
    this.stand(t);
    const [x, z] = shove(this.atks.map((q) => q.a), t, b.x, b.z); b.pullX += x; b.pullZ += z;
    if (this.carrying) { b.slow *= BOSS.CARRY_SLOW; inp.dive = false; }
    if (this.down) { inp.x = inp.z = 0; inp.jump = inp.dive = inp.grab = false; b.pullX = b.pullZ = 0; }
  }
  /** İtme tuşu: bomba fırlatır. */
  push() {
    if (!this.live) return false;
    if (this.carrying) { this.g.acted = true; this.g.sendMove(); this.g.net.send('push'); this.g.bean.push(); }
    else if (!this.down) this.g.hooks.onBoss('empty');
    return true;
  }

  frame(dt) {
    if (!this.on || !this.model) return;
    const { g, model: M } = this, t = this.t, live = this.live, p = this.pos, open = live && t < this.openTo, end = this.end;
    this.stand(t);
    // Saldırılar
    this.breath = null;
    for (const x of [...this.atks]) { if (t > x.a.e + 0.15) { drop(x.d.g); if (x.d.add) drop(x.d.add); this.atks.splice(this.atks.indexOf(x), 1); } else { x.d.g.visible = t >= x.a.w; x.d.at(t); if (t < x.a.w) x.d.g.visible = false; } }
    // Patronun duruşu
    const near = g.me?.racer ? g.body : { x: 0, z: 0 };
    let want = this.info.id === 'ejder' ? PI : atan2(near.x - p.x, near.z - p.z); if (this.breath) want = this.breath.a;
    let dr = (want - this.ry) % (2 * PI); if (dr > PI) dr -= 2 * PI; else if (dr < -PI) dr += 2 * PI; this.ry += dr * (1 - Math.exp(-dt * (this.breath ? 14 : open ? 0.5 : 3)));
    M.g.position.set(p.x, p.y, p.z); M.g.rotation.y = this.ry; this.shadow.position.set(p.x, 0.03, p.z); this.shadow.scale.setScalar(max(0.5, 1 - p.y / 18));
    const act = this.act && t - this.act.t < 1.6 ? this.act.kind : '', angry = 1 + (this.hp < this.max * 0.33 ? 0.7 : this.hp < this.max * 0.66 ? 0.3 : 0);
    const squash = p.air ? 1.12 : act.startsWith('slam') && this.jump && t < this.jump.t0 ? 0.78 : this.jump && t > this.jump.t1 && t < this.jump.t1 + 0.3 ? 0.75 : 1 + 0.025 * sin(t * 3.2 * angry);
    const by = M.body.scale; by.y += (squash - by.y) * min(1, dt * 14); by.x = by.z = 1 / Math.sqrt(by.y); if (this.flash > 0) { this.flash -= dt * 5; const k = 1 + this.flash * 0.08; by.x *= k; by.z *= k; }
    M.body.rotation.z = open ? 0.12 * sin(t * 2.6) : 0; M.body.rotation.x = open ? 0.16 : 0;
    M.arms.forEach((a, i) => {
      const s = i ? 1 : -1;
      if (this.info.id === 'ejder') a.rotation.y = -s * (0.25 + (act === 'gust' || this.atks.some((x) => x.a.k === 'gust') ? 0.75 * abs(sin(t * 7)) : open ? -0.1 : 0.18 * sin(t * 2.2)));
      else { a.rotation.x = open ? 0.35 : act === 'arms' || act === 'magnet' ? -2.4 : act ? -1.2 * abs(sin(t * 5)) : 0.18 * sin(t * 2.4 * angry + i * PI); a.rotation.z = act === 'arms' ? s * 0.7 : s * 0.12; }
    });
    if (M.mag) M.mag.rotation.y = this.atks.some((x) => x.a.k === 'pull') ? t * 14 : 0;
    if (M.head && this.info.id !== 'hamur') M.head.rotation.y = open ? 0.5 * sin(t * 2) : 0.12 * sin(t * 1.3);
    // Zayıf nokta: açıkken büyür ve yanar, kapalıyken küçüktür
    const hs = open ? 1.25 + 0.2 * sin(t * 10) : 0.55; this.core.scale.setScalar(this.core.scale.x + (hs - this.core.scale.x) * min(1, dt * 10)); this.core.material.color.set(open ? '#ffe14d' : '#a83a5e'); this.halo.visible = open; this.halo.scale.setScalar(1.2 + 0.5 * ((t * 1.5) % 1)); this.halo.material.opacity = 1 - ((t * 1.5) % 1);
    this.stars.visible = open || end?.won === true; this.stars.rotation.y = t * 3;
    if (end?.won) { const u = clamp((t - end.t) / 2.2); M.body.rotation.x = -1.35 * u * u; M.g.position.y = -0.4 * u; if (u < 1 && Math.random() < 0.3) g.particles.confetti(p.x + (Math.random() - 0.5) * 5, 2 + Math.random() * 3, p.z + (Math.random() - 0.5) * 4, 8); }
    // Bombalar
    for (const b of this.bombs.values()) {
      const held = b.by > 0; b.m.visible = !held; if (held) continue;
      b.s.scale.setScalar(0.8 + 0.5 * abs(sin(t * 18)));
      if (b.by === -1 && b.fly) { const f = b.fly, u = clamp((t - f.t) / BOSS.FLY_S), y1 = f.good ? this.model.heart[1] - 0.5 : 0; b.m.position.set(f.x + (f.tx - f.x) * u, f.y + (y1 - f.y) * u + 6 * u * (1 - u), f.z + (f.tz - f.z) * u); b.r.visible = false; b.m.rotation.x = t * 9; continue; }
      const h = max(0, b.at - t) * 20; b.m.rotation.x = 0; b.m.position.set(b.x, h, b.z); b.r.visible = true; b.r.position.y = 0.05 - h; b.r.scale.setScalar(1 + 0.12 * sin(t * 6));
    }
    // Oyuncular: taşınan bomba, yerde yatma, koruma balonu
    for (const q of g.room.players) {
      const bean = this.bean(q.id); if (!bean) continue;
      const holds = live && this.held.has(q.id), down = live && t < (this.downs.get(q.id) || 0), safe = live && !down && t < (this.safes.get(q.id) || 0);
      bean.setBomb(holds); bean.bomb?.userData.tick(t, 9); bean.reach = holds;
      bean.fell = (bean.fell || 0) + ((down ? 1 : 0) - (bean.fell || 0)) * min(1, dt * 10); if (bean.fell < 0.01) bean.fell = 0;
      bean.root.rotation.x = -1.45 * bean.fell; if (bean.fell) bean.root.position.y += 0.35 * bean.fell;
      let s = this.shells.get(q.id);
      if (safe && !s) { s = mesh(ball(1.05, 18, 12), new THREE.MeshBasicMaterial({ color: '#8fe8ff', transparent: true, opacity: 0.3, depthWrite: false })); this.group.add(s); this.shells.set(q.id, s); }
      if (s) { s.visible = safe && bean.root.visible; s.position.copy(bean.root.position); s.position.y += 0.85; s.material.opacity = 0.22 + 0.12 * sin(t * 9); }
    }
  }
  /** Üst göstergeler. */
  hud() {
    if (!this.live) return null;
    const t = this.t, me = this.g.me, down = this.down, open = t < this.openTo, carry = this.carrying;
    const text = !me?.racer ? '' : down ? `Düştün! ${Math.ceil(this.downs.get(me.id) - t)} saniye sonra kalkıyorsun` : open ? (carry ? 'Zayıf noktası açık, fırlat!' : 'Zayıf noktası açık, bomba kap!') : t < this.sayTo ? this.say : carry ? 'Bomba sende. Patron yorulunca at, dört kat vurur' : 'Yerdeki bombalardan birini al';
    return { name: this.info.name, hp: this.hp, max: this.max, lives: this.lives, text, tone: down ? 'bad' : open ? 'good' : t < this.sayTo ? 'warn' : '', keys: carry ? [['push', 'bombayı fırlat']] : [['grab', 'bombayı tut']], push: carry ? 'At' : 'İt' };
  }
}
