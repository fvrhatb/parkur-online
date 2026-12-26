// Saklambaç'ın ekrandaki yüzü: eşya modelleri, kılıklar, ebe perdesi ve olaylar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROPS, HIDE, propEl } from '/shared/hide.js';
import { play, playAt } from './audio.js';
import { Touch } from './touch.js';

const C = (r1, r2, h, y, c, n = 20) => [new THREE.CylinderGeometry(r1, r2, h, n), c, 0, y, 0];
const B = (w, h, d, x, y, z, c, ry = 0) => [new THREE.BoxGeometry(w, h, d), c, x, y, z, ry];
const S = (r, x, y, z, c, sy = 1) => [new THREE.SphereGeometry(r, 16, 12), c, x, y, z, 0, sy];
const MODELS = {
  kutu: () => [B(1, 1.04, 1, 0, 0.54, 0, '#d9a066'), B(1.03, 0.16, 1.03, 0, 0.98, 0, '#b97f45'), B(1.03, 0.16, 1.03, 0, 0.1, 0, '#b97f45'), B(0.2, 0.74, 1.04, 0, 0.54, 0, '#f2cf9a'), B(1.04, 0.74, 0.2, 0, 0.54, 0, '#f2cf9a')],
  varil: () => [C(0.46, 0.46, 1.3, 0.65, '#3f8fd6'), C(0.54, 0.54, 0.12, 0.3, '#2b6aa8'), C(0.54, 0.54, 0.12, 0.98, '#2b6aa8'), C(0.5, 0.46, 0.08, 1.26, '#8fc6f2'), C(0.12, 0.12, 0.06, 1.32, '#2b6aa8')],
  koni: () => [B(0.92, 0.1, 0.92, 0, 0.05, 0, '#d9541f'), C(0.3, 0.38, 0.34, 0.27, '#ff7a33'), C(0.22, 0.3, 0.26, 0.57, '#fff7ea'), C(0.14, 0.22, 0.26, 0.83, '#ff7a33'), C(0.07, 0.14, 0.2, 1.05, '#fff7ea')],
  top: () => [S(0.62, 0, 0.62, 0, '#ff5d8f'), [new THREE.SphereGeometry(0.627, 16, 6, 0, Math.PI * 2, Math.PI * 0.4, Math.PI * 0.2), '#fff7ea', 0, 0.62, 0], [new THREE.SphereGeometry(0.63, 14, 4, 0, Math.PI * 2, 0, Math.PI * 0.14), '#ffd93d', 0, 0.62, 0]],
  saksi: () => [C(0.44, 0.3, 0.6, 0.3, '#c9673c'), C(0.5, 0.5, 0.14, 0.6, '#e07f50'), S(0.34, 0, 0.98, 0, '#4fae54'), S(0.24, 0.24, 0.86, 0.12, '#66c46a'), S(0.24, -0.22, 0.9, -0.1, '#3f9a48'), S(0.13, 0.12, 1.26, 0.12, '#ff7aa5'), S(0.12, -0.16, 1.2, 0.16, '#ffd93d'), S(0.11, 0.05, 1.18, -0.24, '#ff7aa5')],
  cali: () => [S(0.52, 0, 0.5, 0, '#4fae54', 0.95), S(0.38, 0.34, 0.38, 0.14, '#5fbf63'), S(0.36, -0.34, 0.4, -0.08, '#3f9a48'), S(0.34, 0.02, 0.86, 0.02, '#66c46a'), S(0.32, 0.02, 0.36, -0.4, '#5fbf63'), S(0.07, 0.3, 0.7, 0.34, '#ff5d6c'), S(0.07, -0.2, 0.92, 0.3, '#ff5d6c'), S(0.07, -0.4, 0.5, 0.32, '#ff5d6c')],
  tabela: () => [C(0.3, 0.34, 0.1, 0.05, '#8a5a34'), B(0.14, 1.3, 0.14, 0, 0.65, 0, '#a87042'), B(0.86, 0.56, 0.12, 0, 1.28, 0.06, '#d9a066'), B(0.7, 0.4, 0.03, 0, 1.28, 0.13, '#fff3d6'), B(0.34, 0.1, 0.03, -0.06, 1.28, 0.15, '#ff5d8f'), B(0.16, 0.16, 0.03, 0.14, 1.28, 0.15, '#ff5d8f', 0)],
  sandik: () => [B(1.2, 0.56, 0.76, 0, 0.28, 0, '#a5602f'), [new THREE.CylinderGeometry(0.38, 0.38, 1.2, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0), '#8a4c22', 0, 0.56, 0], B(0.12, 0.6, 0.8, -0.42, 0.3, 0, '#f2b632'), B(0.12, 0.6, 0.8, 0.42, 0.3, 0, '#f2b632'), B(0.22, 0.26, 0.06, 0, 0.5, 0.4, '#f2b632')],
  tabure: () => [C(0.46, 0.46, 0.14, 0.82, '#ff7aa5'), C(0.42, 0.42, 0.06, 0.72, '#c94c78'), ...[0, 1, 2, 3].map((i) => B(0.1, 0.72, 0.1, Math.cos(i * 1.571 + 0.785) * 0.34, 0.36, Math.sin(i * 1.571 + 0.785) * 0.34, '#e8c08a')), C(0.3, 0.3, 0.05, 0.32, '#e8c08a')],
  lamba: () => [C(0.34, 0.38, 0.1, 0.05, '#54465f'), C(0.05, 0.05, 1.1, 0.6, '#54465f', 10), C(0.24, 0.42, 0.56, 1.42, '#ffe27a'), C(0.25, 0.25, 0.05, 1.71, '#d9a520'), C(0.43, 0.43, 0.05, 1.14, '#d9a520')],
};
const geos = [];
/** Eşyanın tek parça, köşe renkli geometrisi. */
export function propGeo(k) {
  return geos[k] ||= mergeGeometries(MODELS[PROPS[k].id]().map(([g, color, x, y, z, ry = 0, sy = 1]) => {
    const q = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), n = q.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv');
    return q.scale(1, sy, 1).rotateY(ry).translate(x, y, z);
  }));
}
let skin = null;
const material = () => (skin ||= new THREE.MeshLambertMaterial({ vertexColors: true }));
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);

export class HidePlay {
  constructor(game) {
    this.g = game; this.props = new Map(); this.kinds = new Map(); this.own = new Map(); this.meshes = [];
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.slowUntil = 0; this.still = 0;
  }
  get on() { return this.g.map?.kind === 'hide' && !!this.g.room; }
  get live() { return this.on && this.g.room.state === 'RACING'; }
  /** Bu turda saklanan mıyım? */
  get hiding() { return this.live && this.g.me?.racer && this.g.me.side === 'hide'; }
  get seeking() { return this.live && this.g.me?.racer && this.g.me.side === 'seek'; }
  /** Ebelerin beklediği sürenin kalanı (sn); arama başladıysa 0. */
  get wait() { const h = this.g.room?.hide; return this.live && h ? Math.max(0, (h.from - this.g.net.now()) / 1000) : 0; }

  clear() {
    for (const i of this.props.keys()) this.g.world.put('e' + i, null);
    this.props.clear(); this.kinds.clear();
    for (const m of this.own.values()) m.removeFromParent();
    this.own.clear();
    for (const m of this.meshes) { m?.removeFromParent(); m?.dispose(); }
    this.meshes = []; this.slowUntil = 0;
  }
  /** Oda durumu değişti. */
  room(room) {
    const key = room && this.on ? `${room.code}${room.round}` : '';
    if (!room || !this.on || room.state === 'LOBBY' || (room.state === 'COUNTDOWN' && key !== this.key)) this.clear();
    this.key = key;
    if (!this.on) return;
    // Tur bitti: saklananlar görünür olur, kılıkları kalkar
    if (room.hide?.who) for (const [, , code] of room.hide.who) this.drop(code);
    if (room.hide?.who) { for (const m of this.own.values()) m.removeFromParent(); this.own.clear(); this.kinds.clear(); }
  }
  /** Sunucudan gelen tam eşya listesi. */
  load({ props, who }) {
    if (!this.on) return;
    const slow = this.slowUntil; this.clear(); this.slowUntil = slow;
    for (const p of props) this.put(p, true);
    for (const [id, k] of who) this.kinds.set(id, k);
    this.dirty = true;
  }
  put([i, k, x, y, z, ry], now = false) {
    const old = this.props.get(i);
    if (old && old.k === k && !now) Object.assign(old, { x, y, z, ry });
    else this.props.set(i, { i, k, x, y, z, ry, at: { x, y, z, ry }, wob: 0 });
    if (!old || old.k !== k) this.dirty = true;
    this.g.world.put('e' + i, propEl(k, x, y, z));
  }
  drop(i) { if (!this.props.delete(i)) return; this.g.world.put('e' + i, null); this.dirty = true; }
  snapshot(s) { if (s.m && this.live) for (const p of s.m) this.put(p); }

  fx(f) {
    const { g } = this, me = g.me?.id;
    if (!this.on) return false;
    if (f.k === 'peep') {
      const d = playAt('peep', f, g.camera);
      if (d < 26) for (let i = 0; i < 3; i++) g.particles.dust(f.x, f.y + 1.2 + i * 0.3, f.z, 3, '#ffd93d');
    } else if (f.k === 'bonk') { const p = this.props.get(f.i); if (p) { p.wob = 1; playAt('hit', p, g.camera); g.particles.dust(p.x, p.y + 0.8, p.z, 6, '#fff7ea'); } }
    else if (f.k === 'gone') { this.drop(f.i); this.uncover(f.id); }
    else if (f.k === 'found') {
      this.drop(f.i); this.uncover(f.id);
      g.particles.confetti(f.x, f.y + 1.2, f.z, 40); playAt('checkpoint', f, g.camera);
      if (f.id === me) { Touch.buzz(60); g.shake = 0.3; play('out'); g.hooks.onHide('caught'); }
      else if (f.by === me) { Touch.buzz(35); g.hooks.onHide('catch', this.name(f.id)); }
      else g.hooks.onHide('found', this.name(f.id), this.name(f.by));
    } else if (f.k === 'swap') { this.kinds.set(f.id, f.kind); this.uncover(f.id); if (f.id === me) { play('pad'); g.particles.dust(g.body.x, g.body.y + 0.6, g.body.z, 12, '#fff7ea'); } }
    else if (f.k === 'taunt') g.hooks.onHide('taunt', f.n);
    else if (f.k === 'miss') { this.slowUntil = performance.now() + f.ms; play('fake'); g.hooks.onHide('miss'); }
    else return false;
    return true;
  }
  name(id) { return this.g.room.players.find((p) => p.id === id)?.name || 'Biri'; }
  uncover(id) { this.own.get(id)?.removeFromParent(); this.own.delete(id); }
  /** İtme tuşu: ebe vurur, saklanan kılık değiştirir. true: iş burada bitti. */
  push() {
    if (!this.hiding) return false;
    this.g.net.send('swap'); this.g.acted = true;
    return true;
  }
  taunt() {
    if (!this.hiding) return;
    if (this.wait > 0) this.g.hooks.onHide('early'); else this.g.net.send('taunt');
    this.g.acted = true;
  }

  /** Eşya kılığındaki oyuncunun modeli. */
  cover(id, k, pos, ry, name) {
    let m = this.own.get(id);
    if (!m || m.userData.k !== k) {
      this.uncover(id);
      m = new THREE.Mesh(propGeo(k), material()); m.castShadow = m.receiveShadow = true; m.userData.k = k; m.userData.pop = 1;
      this.group.add(m); this.own.set(id, m);
      if (name) { const r = this.g.remotes.get(id); if (r?.bean.label) { const l = new THREE.Sprite(r.bean.label.material); l.scale.copy(r.bean.label.scale); l.center.copy(r.bean.label.center); l.position.y = PROPS[k].h + 0.45; m.add(l); } }
    }
    m.position.set(pos.x, pos.y, pos.z); m.rotation.y = ry;
    m.userData.pop = Math.max(0, m.userData.pop - 0.06); const s = 1 + Math.sin(m.userData.pop * Math.PI) * 0.25; m.scale.set(s, 1 / s, s);
  }
  /** Her karede, karakterler yerleştikten sonra. */
  frame(dt) {
    const { g } = this;
    if (!this.on) return;
    const { me, remotes } = g, live = this.live, mine = live && me.racer && me.side === 'hide';
    for (const [id, r] of remotes) {
      if (!live || r.info.side !== 'hide' || !r.info.racer) { if (this.own.has(id)) this.uncover(id); continue; }
      // Ebe, saklananın yerini zaten almaz; geri sayımdan kalan son görüntüsü de silinir
      if (!mine) { if (r.buf.length) r.reset(); continue; }
      const seen = r.bean.root.visible; r.bean.root.visible = false;
      if (seen && this.kinds.has(id)) this.cover(id, this.kinds.get(id), r.pos, r.bean.root.rotation.y, r.info.name);
    }
    if (mine && this.kinds.has(me.id)) { const R = g.bean.root; R.visible = false; this.cover(me.id, this.kinds.get(me.id), R.position, R.rotation.y); }
    else { this.uncover(me.id); if (me.racer) g.bean.root.visible = true; }
    this.still = mine && !g.inp.x && !g.inp.z && g.body.grounded ? this.still + dt : 0;
    if (this.dirty) this.build();
    this.place(dt);
  }
  build() {
    this.dirty = false;
    for (const m of this.meshes) { m?.removeFromParent(); m?.dispose(); }
    this.meshes = [];
    const by = new Map();
    for (const p of this.props.values()) { if (!by.has(p.k)) by.set(p.k, []); by.get(p.k).push(p); }
    for (const [k, list] of by) {
      const m = new THREE.InstancedMesh(propGeo(k), material(), list.length);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.list = list; this.group.add(m); this.meshes.push(m);
      list.forEach((p, i) => { p.fresh = true; p.slot = i; });
    }
  }
  place(dt) {
    const k = 1 - Math.exp(-dt * 14);
    for (const m of this.meshes) {
      let any = false;
      for (const p of m.userData.list) {
        const a = p.at, far = Math.abs(p.x - a.x) + Math.abs(p.y - a.y) + Math.abs(p.z - a.z);
        let d = (p.ry - a.ry) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
        if (!p.fresh && far < 0.002 && Math.abs(d) < 0.004 && !p.wob) continue;
        const j = far > 4 ? 1 : k;
        a.x += (p.x - a.x) * j; a.y += (p.y - a.y) * j; a.z += (p.z - a.z) * j; a.ry += d * j;
        p.wob = Math.max(0, p.wob - dt * 2.2); p.fresh = false; any = true;
        const w = p.wob * Math.sin(p.wob * 18) * 0.28;
        m.setMatrixAt(p.slot, M.compose(V.set(a.x, a.y, a.z), Q.setFromEuler(E.set(w, a.ry, w * 0.6)), ONE));
      }
      if (any) m.instanceMatrix.needsUpdate = true;
    }
  }
}
