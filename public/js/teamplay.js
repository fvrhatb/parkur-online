// Takım oyunlarının ekrandaki yüzü: ayak halkası, dev top, yumurtalar ve skor olayları.
import * as THREE from 'three';
import { STEP } from '/shared/constants.js';
import { BALL_R, newBall, stepBall, pushOut } from '/shared/ball.js';
import { paintAt } from '/shared/obstacles.js';
import { knock } from '/shared/physics.js';
import { TEAMS } from '/shared/maps/team.js';
import { play } from './audio.js';
import { Touch } from './touch.js';

const markTex = [], ringMat = [], markMat = [];
let ringGeo = null;
/** Takımın şekli: renk ayırt edemeyenler için üçgen ve daire. */
function markOf(t) {
  if (!markTex[t]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = TEAMS[t].color; g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineJoin = 'round';
    g.beginPath();
    if (t) g.arc(32, 32, 22, 0, 7); else { g.moveTo(32, 9); g.lineTo(56, 52); g.lineTo(8, 52); g.closePath(); }
    g.stroke(); g.fill();
    markTex[t] = new THREE.CanvasTexture(cv); markTex[t].colorSpace = THREE.SRGBColorSpace;
    markMat[t] = new THREE.SpriteMaterial({ map: markTex[t], depthWrite: false, fog: false });
    ringMat[t] = new THREE.MeshBasicMaterial({ color: TEAMS[t].color, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  ringGeo ||= new THREE.RingGeometry(0.62, 0.86, 28).rotateX(-Math.PI / 2);
  return { ring: ringMat[t], mark: markMat[t] };
}
/** Karaktere takım halkası ve işareti takar; t null ise çıkarır. */
export function dressTeam(bean, t) {
  if ((bean.team ?? null) === t) return;
  bean.team = t;
  for (const o of bean.teamKit || []) o.removeFromParent();
  bean.teamKit = null;
  if (t === null) return;
  const { ring, mark } = markOf(t), r = new THREE.Mesh(ringGeo, ring), s = new THREE.Sprite(mark);
  r.position.y = 0.06; r.renderOrder = 1; s.scale.setScalar(0.52);
  bean.teamKit = [r, s];
  bean.root.add(r, s);
}

const EGG_BITS = ['#ff7aa5', '#5cc6e8', '#ffd93d', '#8be04e'];
function eggTexture(c) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff6e6'; g.fillRect(0, 0, 64, 64); g.fillStyle = c;
  for (let i = 0; i < 8; i++) { g.beginPath(); g.arc((i * 23 + 9) % 64, 14 + ((i * 17) % 40), 5 + (i % 3), 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function ballTexture() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d'), C = ['#ff5d8f', '#fff7ea', '#ffd93d', '#fff7ea', '#5cc6e8', '#fff7ea', '#8be04e', '#fff7ea'];
  C.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64, 0, 64, 256); });
  g.fillStyle = '#2b1b4d'; g.fillRect(0, 0, 512, 16); g.fillRect(0, 240, 512, 16);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class TeamPlay {
  constructor(game) {
    this.g = game; this.own = []; this.eggs = []; this.view = null;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.past = [];                // kendi konumlarım; topu gecikmesiz göstermek için
  }
  get map() { return this.g.map; }
  keep(o) { this.own.push(o); return o; }

  /** Harita değişti: sahnedeki eşyalar yeniden kurulur. */
  load() {
    for (const o of this.own) o.dispose();
    this.own = []; this.eggs = []; this.ballMesh = null; this.paint = null; this.view = null; this.srv = null; this.pos = null; this.past.length = 0;
    this.group.clear();
    if (this.map.field) {
      const m = this.ballMesh = new THREE.Mesh(this.keep(new THREE.SphereGeometry(BALL_R, 32, 22)), this.keep(new THREE.MeshLambertMaterial({ map: this.keep(ballTexture()) })));
      m.castShadow = true; this.group.add(m);
      this.spot = new THREE.Mesh(this.keep(new THREE.CircleGeometry(BALL_R * 0.75, 24).rotateX(-Math.PI / 2)), this.keep(new THREE.MeshBasicMaterial({ color: '#2b1b4d', transparent: true, opacity: 0.28, depthWrite: false })));
      this.spot.position.y = 0.04; this.group.add(this.spot);
      this.pos = newBall();
    }
    if (this.map.team === 'paint') {
      const P = this.map.paint, n = P.nx * P.nz, geo = this.keep(new THREE.PlaneGeometry(P.size - 0.06, P.size - 0.06).rotateX(-Math.PI / 2));
      const mesh = this.keep(new THREE.InstancedMesh(geo, this.keep(new THREE.MeshLambertMaterial({ color: '#ffffff', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })), n));
      mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
      this.paint = { mesh, cells: new Array(n).fill('.'), pop: new Float32Array(n), colors: TEAMS.map((t) => new THREE.Color(t.color)), o: new THREE.Object3D() };
      for (let i = 0; i < n; i++) { this.cell(i, 0.0001); mesh.setColorAt(i, this.paint.colors[0]); }
    }
    if (this.map.team === 'egg') {
      const N = this.map.nest;
      for (const t of [0, 1]) {
        const m = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(N.hx * 2, N.hz * 2).rotateX(-Math.PI / 2)), this.keep(new THREE.MeshLambertMaterial({ color: '#f1c76a', polygonOffset: true, polygonOffsetFactor: -1 })));
        m.position.set(0, 0.03, (t ? 1 : -1) * N.z); m.receiveShadow = true; this.group.add(m);
      }
      this.eggGeo = this.keep(new THREE.SphereGeometry(0.42, 18, 14)).scale(1, 1.3, 1);
      this.eggMats = EGG_BITS.map((c) => this.keep(new THREE.MeshLambertMaterial({ map: this.keep(eggTexture(c)) })));
    }
  }

  cell(i, s) {
    const { o, mesh } = this.paint, at = paintAt(this.map, i);
    o.position.set(at.x, 0.02, at.z); o.scale.set(s, 1, s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.instanceMatrix.needsUpdate = true;
  }
  /** Boyanan kareler: her sayı kare * 2 + takım. */
  onPaint({ c, score }) {
    const P = this.paint;
    if (!P) return;
    if (this.view) this.view.score = score;
    for (const x of c) this.dye(x >> 1, String(x & 1));
  }
  dye(i, t) {
    const P = this.paint;
    if (P.cells[i] === t) return;
    P.cells[i] = t; P.pop[i] = t === '.' ? 0 : 0.22;
    if (t === '.') this.cell(i, 0.0001); else { P.mesh.setColorAt(i, P.colors[+t]); P.mesh.instanceColor.needsUpdate = true; }
  }
  /** Oda ya da skor yayını. ev: gol, yumurta, altın gol. */
  set(view, ev = null) {
    this.view = view;
    if (view?.cells && this.paint) [...view.cells].forEach((t, i) => this.dye(i, t));
    if (view?.eggs && this.eggGeo) {
      while (this.eggs.length < view.eggs.length) {
        const m = new THREE.Mesh(this.eggGeo, this.eggMats[this.eggs.length % 4]), e = view.eggs[this.eggs.length];
        m.castShadow = true; m.position.set(e[0], e[1] + 0.5, e[2]);
        this.eggs.push(m); this.group.add(m);
      }
    }
    if (ev) this.event(ev);
  }
  event(ev) {
    const { g } = this, me = g.me, mine = ev.id && ev.id === me?.id, p = g.room.players.find((q) => q.id === ev.id), at = mine ? g.body : g.remotes.get(ev.id)?.pos;
    if (ev.k === 'goal') {
      const z = (ev.team ? -1 : 1) * this.map.field.hl;
      g.particles.confetti(0, 2.5, z, 90); g.shake = 0.35; play('finish'); Touch.buzz(60);
      if (mine) g.replay.mark('goal');
      g.hooks.onTeam?.({ big: mine ? 'Golü attın!' : `${TEAMS[ev.team].name} gol!`, team: ev.team, sub: !mine && p ? p.name : '' });
    } else if (ev.k === 'golden') { play('go'); g.hooks.onTeam?.({ big: 'Beraberlik!', sub: 'Öne geçen kazanır' }); }
    else if (ev.k === 'lay' && at) {
      g.particles.confetti(at.x, at.y + 1.2, at.z, 24); play(mine ? 'checkpoint' : 'pad');
      if (mine) { g.replay.mark('egg'); g.hooks.onTeam?.({ big: 'Yumurta yuvada!', team: me.team }); }
    } else if (ev.k === 'steal') {
      play('fake');
      if (p && p.team !== me?.team && me?.racer) g.hooks.onTeam?.({ big: 'Yumurta çalınıyor!', team: p.team });
    } else if (ev.k === 'take' && mine) { play('grab'); Touch.buzz(25); }
    else if (ev.k === 'spill' && at) { g.particles.dust(at.x, at.y + 1, at.z, 10, '#fff6e6'); if (mine) play('fake'); }
  }
  /** Yumurta taşıyor muyum? */
  get carrying() { return !!this.view?.eggs?.some((e) => e[3] === this.g.me?.id); }

  // ---- Top ----
  snapshot(s) {
    if (!s.b || !this.ballMesh) return;
    const [x, y, z, vx, vy, vz] = s.b;
    this.srv = { t: s.t, x, y, z, vx, vy, vz, held: !vx && !vy && !vz && y === 4 };
    this.fresh = true;
  }
  /** Fizik adımında: konumumu kaydeder, beni topun dışında tutar. */
  step(b) {
    if (!this.pos) return;
    // Sunucu hızı gelen konumlardan, yaklaşık 80 ms'lik ortalamayla bulur; tahmin de öyle yapmalı
    const o = this.past[this.past.length - 5], w = 5 * STEP, vx = o ? (b.x - o.x) / w : 0, vz = o ? (b.z - o.z) / w : 0, jump = Math.hypot(vx, vz) > 40;
    this.past.push({ t: performance.now(), x: b.x, y: b.y, z: b.z, vx: jump ? 0 : vx, vz: jump ? 0 : vz, dive: b.dive > 0 });
    if (this.past.length > 120) this.past.shift();
    const v = pushOut(this.pos, b);
    if (v && b.stun <= 0 && !(this.hitAt > performance.now() - 700)) {
      this.hitAt = performance.now();
      knock(b, this.pos.vx * 0.35, this.pos.vz * 0.35, 3, 0.3); play('hit'); this.g.shake = 0.2;
    }
  }
  /**
   * Sunucunun son bildirdiği toptan başlayıp benim o zamandan beri yaptıklarımı ekler;
   * böylece dokunuş gecikmesiz görünür, sonuç yine sunucununkidir.
   */
  predict() {
    const S = this.srv, { net, me, room } = this.g;
    if (!S) return newBall();
    const b = { ...S }, lag = Math.min(350, net.rtt / 2 + 45), now = net.now();
    if (S.held || (room.state !== 'RACING' && !this.map.yard)) return b;
    const shift = performance.now() - now, who = [{ id: 0 }];
    let i = 0;
    for (let k = Math.min(45, Math.round((now + lag - S.t) / (STEP * 1000))), at = S.t; k > 0; k--) {
      at += STEP * 1000;
      const mine = at - lag + shift;
      while (i < this.past.length - 1 && this.past[i + 1].t <= mine) i++;
      const p = me?.racer && this.past[i];
      if (p) Object.assign(who[0], p);
      if (stepBall(b, this.map.field, STEP, p ? who : [])) break;
    }
    return b;
  }

  frame(dt) {
    const { g } = this;
    if (this.ballMesh && g.room) {
      const P = this.predict(), o = this.off ||= { x: 0, y: 0, z: 0 }, M = this.ballMesh, was = this.pos || P;
      // Yeni haber gelince oluşan fark birden değil, yumuşakça kapanır
      if (this.fresh) {
        this.fresh = false;
        const ex = was.x + was.vx * dt - P.x, ey = was.y + was.vy * dt - P.y, ez = was.z + was.vz * dt - P.z, far = Math.hypot(ex, ey, ez) > 5;
        o.x = far ? 0 : ex; o.y = far ? 0 : ey; o.z = far ? 0 : ez;
      }
      const k = Math.exp(-dt * 9); o.x *= k; o.y *= k; o.z *= k;
      const x = P.x + o.x, y = Math.max(BALL_R, P.y + o.y), z = P.z + o.z, dx = x - M.position.x, dz = z - M.position.z, d = Math.hypot(dx, dz);
      if (d > 1e-4 && d < 3) M.quaternion.premultiply((this.q ||= new THREE.Quaternion()).setFromAxisAngle((this.axis ||= new THREE.Vector3()).set(dz / d, 0, -dx / d), d / BALL_R));
      M.position.set(x, y, z);
      this.spot.position.x = x; this.spot.position.z = z; this.spot.scale.setScalar(Math.max(0.4, 1.1 - y * 0.06));
      this.pos = { x, y, z, vx: P.vx, vy: P.vy, vz: P.vz };
    }
    if (this.paint) this.paint.pop.forEach((p, i, a) => { if (p > 0) { a[i] = Math.max(0, p - dt); this.cell(i, 1 - a[i] * 2.6 + Math.sin(a[i] * 14) * 0.12); } });
    if (this.view?.eggs) this.eggs.forEach((m, i) => {
      const e = this.view.eggs[i], bean = e[3] ? g.beanOf(e[3]) : null, k = 1 - Math.exp(-dt * 14);
      if (bean?.root.visible) { const R = bean.root.position; m.position.set(R.x, R.y + 1.95, R.z); m.rotation.y = bean.root.rotation.y; return; }
      m.position.x += (e[0] - m.position.x) * k; m.position.z += (e[2] - m.position.z) * k; m.position.y += (e[1] + 0.52 + (e[4] < 0 ? Math.abs(Math.sin(performance.now() / 420 + i)) * 0.18 : 0) - m.position.y) * k;
    });
    // İşaret ismin üstünde durur
    for (const bean of [g.bean, ...[...g.remotes.values()].map((r) => r.bean)]) if (bean.teamKit) {
      const s = bean.teamKit[1], egg = this.view?.eggs?.some((e) => e[3] && g.beanOf(e[3]) === bean);
      s.position.y = (bean.label ? bean.labelY + (bean.role ? 0.95 : 0.42) : bean.labelY - 0.05) + (egg ? 0.75 : 0);
      s.visible = !bean.bubble;
    }
  }
}
