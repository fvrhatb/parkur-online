// Kuşbakışı canlı görüntü: parkuru ve oyuncuları üstten, düz çizer. 3D kullanmaz.
import { COLORS } from '/shared/constants.js';
import { mapFor } from '/shared/maps.js';
import { poseAt, slimeY, crownY, windAt, paintAt } from '/shared/obstacles.js';

const SKIN = {
  start: '#a5e6c0', floor: '#ffb8d2', checkpoint: '#ffe27a', finish: '#ffffff', block: '#7dcfc6', hub: '#a98be0', frame: '#8d6cc4', mover: '#77aeff', disc: '#c9a6f2', tilt: '#ffb066', glass: '#cdeeff', ice: '#d6f4ff',
  belt: '#8b90a8', pad: '#8be04e', gate: '#ffd93d', slab: '#ff5d6c', wall: '#ff5d8f', low: '#ffd93d', door: '#ff9cbc', hex: '#ffd93d', fruitTile: '#ffcf8a', rink: '#d5f3ff', teamA: '#ffb978', teamB: '#8fc0ff', fan: '#dfe6f5',
};
const HARD = '#e2407a', TEAM = ['#e8700f', '#2f6fd8'], DELAY = 280, INK = '#2b1b4d';

export class BirdView {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.info = null; this.map = null; this.frames = []; this.offset = null; this.pose = {};
    this.w = { live: false, broken: new Map() }; this.focus = 0;
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(canvas);
    const loop = () => { this.raf = requestAnimationFrame(loop); this.draw(); };
    loop();
  }
  stop() { cancelAnimationFrame(this.raf); this.ro.disconnect(); }

  setInfo(i) {
    const was = this.info;
    this.info = i;
    this.w.live = i.state === 'RACING' || i.state === 'ROUND_END' || i.state === 'FINISHED';
    if (was && was.epoch === i.epoch && was.map === i.map && was.ground === i.ground && was.seed === i.seed && was.twist === i.twist && was.rule === i.rule) return;
    this.w.broken = new Map(); this.frames = [];
    this.map = i.ground !== null ? mapFor(i.ground, 0) : mapFor(i.map, i.seed, i.twist, i.rule);
    // Alttan üste çizilsin diye yüksekliğe göre sıralanır
    this.els = [...this.map.els].sort((a, b) => a.y + (a.h || 0) / 2 - b.y - (b.h || 0) / 2);
    let x0 = -8, x1 = 8, z0 = 0, z1 = 0;
    for (const e of this.map.els) {
      const rx = e.r || (e.len && e.type === 'sweeper' ? e.len : 0) || (e.w || 1) / 2, rz = e.r || (e.d || 1) / 2;
      if (e.type === 'wall' || e.type === 'ball' || e.type === 'knob' || e.type === 'train') continue;
      if (e.type === 'drum') { x0 = Math.min(x0, e.x - e.len / 2); x1 = Math.max(x1, e.x + e.len / 2); z0 = Math.min(z0, -6); z1 = Math.max(z1, 6); continue; }
      x0 = Math.min(x0, e.x - rx); x1 = Math.max(x1, e.x + rx); z0 = Math.min(z0, e.z - rz); z1 = Math.max(z1, e.z + rz);
    }
    this.box = { x0: x0 - 1.5, x1: x1 + 1.5, z0: z0 - 2, z1: z1 + 2 };
    this.cam = undefined;
    this.fit();
  }
  setFrame(f) {
    const off = f.t - performance.now();
    // Geç gelen paket saati geri götürmesin; en erken gelen paket doğrudur
    this.offset = this.offset === null || Math.abs(off - this.offset) > 2000 ? off : Math.max(off, this.offset - 0.5);
    for (const [i, t] of f.b || []) this.w.broken.set(i, t);
    this.frames.push(f);
    while (this.frames.length > 12) this.frames.shift();
  }

  fit() {
    if (!this.map) return;
    const { cv } = this, W = cv.clientWidth, dpr = Math.min(2, devicePixelRatio || 1), w = this.box.x1 - this.box.x0, l = this.box.z1 - this.box.z0;
    if (!W) return;
    // Uzun parkurda üstte kalabalığı izleyen yakın görüntü, altta bütün parkur; meydan tek görüntüde sığar
    this.long = !this.map.arena && l > w * 1.6;
    if (this.long) {
      const s = Math.min(330 / w, W / 34), H = Math.round(w * s), s2 = W / l, H2 = Math.round(w * s2);
      this.main = { s, W, H, x: 0, y: 0 }; this.strip = { s: s2, W, H: H2, x: 0, y: H + 10 }; this.H = H + 10 + H2;
    } else { const s = Math.min(W / w, 520 / l), H = Math.round(l * s); this.main = { s, W, H, x: 0, y: 0 }; this.strip = null; this.H = H; }
    if (cv.style.height !== this.H + 'px') cv.style.height = this.H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(this.H * dpr);
    Object.assign(this, { dpr, W, side: this.long });
  }
  /** Dünya noktası -> ekran; o an çizilen görüntüye (this.v) göre. */
  at(x, z) {
    const { box: b, v } = this, cx = x - (b.x0 + b.x1) / 2, cz = z - v.z;
    return this.side ? [v.x + v.W / 2 + cz * v.s, v.y + v.H / 2 + cx * v.s] : [v.W / 2 - cx * v.s, v.H / 2 - cz * v.s];
  }
  get s() { return this.v.s; }
  disc(x, z, r, fill, min = 0) { const { g } = this, [a, b] = this.at(x, z); g.beginPath(); g.arc(a, b, Math.max(min, r * this.s), 0, 7); g.fillStyle = fill; g.fill(); return [a, b]; }
  rect(x, z, w, d, fill, min = 0) {
    const { g, s } = this, [a, b] = this.at(x, z), A = Math.max(min, (this.side ? d : w) * s), B = Math.max(min, (this.side ? w : d) * s);
    g.fillStyle = fill; g.fillRect(a - A / 2, b - B / 2, A, B);
  }

  /** Oyuncuların iki paket arasındaki yeri. */
  where(now) {
    const f = this.frames, t = now - DELAY;
    let i = f.length - 1;
    while (i > 0 && f[i - 1].t > t) i--;
    const b = f[i], a = f[i - 1] || b, k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 1, old = new Map(a.p.map((p) => [p[0], p]));
    const mix = (u, v, j) => (Math.abs(u[j] - v[j]) > 8 ? v[j] : u[j] + (v[j] - u[j]) * k);
    return { f: b, a, k, ps: b.p.map((p) => { const o = old.get(p[0]) || p; return [p[0], mix(o, p, 1), mix(o, p, 2), mix(o, p, 3)]; }) };
  }

  draw() {
    const { g, map, info, box: b } = this;
    if (!map || !this.frames.length || !this.W) return;
    const now = performance.now() + this.offset, snap = this.where(now), t = (now - DELAY - info.epoch) / 1000, mid = (b.z0 + b.z1) / 2;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    this.main.z = mid;
    if (this.long) {
      const { ps } = snap, me = ps.find((p) => p[0] === this.focus), zs = ps.map((p) => p[3]).sort((m, n) => m - n), half = this.W / this.main.s / 2;
      const want = Math.max(b.z0 + half, Math.min(b.z1 - half, me ? me[3] : zs.length ? zs[Math.floor(zs.length * 0.6)] : b.z0));
      this.cam = this.cam === undefined || Math.abs(want - this.cam) > 60 ? want : this.cam + (want - this.cam) * 0.06;
      this.main.z = this.cam; this.strip.z = mid;
    }
    this.scene(this.main, snap, t);
    if (this.strip) {
      this.scene(this.strip, snap, t);
      const S = this.strip, w = this.W / this.main.s * S.s, x = S.W / 2 + (this.cam - mid) * S.s;
      g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(Math.max(1, x - w / 2), S.y + 1, Math.min(w, S.W - 2), S.H - 2);
    }
  }
  scene(v, { f, a, k, ps }, t) {
    const { g, map, info, pose, w } = this, small = v === this.strip;
    this.v = v;
    g.save(); g.beginPath(); g.rect(v.x, v.y, v.W, v.H); g.clip();
    const slime = slimeY(map, t), open = new Set(f.d || []);
    for (const e of this.els) {
      poseAt(e, t, pose, w);
      if (pose.gone) continue;
      if (this.long && !small && Math.abs(pose.z - v.z) > v.W / v.s / 2 + 16 + (e.d || 0) / 2) continue;
      const { x, z } = pose, c = SKIN[e.mat] || SKIN.floor;
      g.globalAlpha = pose.y + (e.h || 0) / 2 < slime ? 0.25 : 1;
      if (e.type === 'sweeper') {
        const s = Math.sin(pose.angle) * e.len, q = Math.cos(pose.angle) * e.len, [x1, y1] = this.at(x + q, z - s), [x2, y2] = this.at(x - q, z + s);
        g.strokeStyle = HARD; g.lineCap = 'round'; g.lineWidth = Math.max(2.5, e.rad * 2 * this.s); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      } else if (e.type === 'ball') this.disc(x, z, e.rad, HARD, 2.5);
      else if (e.type === 'grav') { g.globalAlpha = 0.18; this.rect(x, z, Math.min(e.w, 16), e.d, e.g < 26 ? '#59c8ff' : HARD); }
      else if (e.type === 'drum') this.rect(x, z, e.len, e.r * 1.3, c);
      else if (e.type === 'knob') { if (pose.y > e.y + e.R * 0.6) this.disc(x, z, e.rad, HARD, 2.5); }
      else if (e.type === 'train') this.rect(x, z, e.w, e.d, HARD, 2.5);
      else if (e.type === 'bumper') this.disc(x, z, e.r, HARD, 2);
      else if (e.type === 'pendulum') this.disc(x, z, e.rad, HARD, 2.5);
      else if (e.type === 'wind') { g.globalAlpha = 0.15 + 0.5 * windAt(e, t); this.rect(x, z, e.w, e.d, '#9adcff'); }
      else if (e.type === 'door') { if (!open.has(e.row + ':' + e.idx)) this.rect(x, z, e.w * 0.92, Math.max(e.d, 0.5), HARD, 2); }
      else if (e.type === 'slab') { if (pose.y < e.y + e.h * 0.6) this.rect(x, z, e.w * 0.96, e.d, HARD, 2); }
      else if (e.type === 'wall') this.rect(x, z, e.w, e.d, HARD, 2.5);
      else if (e.r) this.disc(x, z, e.r * (e.mat === 'hex' ? 0.93 : 1), c);
      else this.rect(x, z, e.w, e.d, c, e.type === 'gate' ? 1.5 : 0);
      if (e.type === 'tile' && e.calls) { g.globalAlpha = 0.35; this.rect(x, z, e.w * 0.94, e.d * 0.94, '#fff'); }
    }
    g.globalAlpha = 1;
    if (f.c) for (let i = 0; i < f.c.length; i++) if (f.c[i] !== '.') { const o = paintAt(map, i); this.rect(o.x, o.z, map.paint.size * 0.96, map.paint.size * 0.96, TEAM[f.c[i]] + 'aa'); }
    if (map.meteors) for (const m of map.meteors) if (m.t > t && m.t - t < 1.9) { g.globalAlpha = 1 - (m.t - t) / 2.4; this.disc(m.x, m.z, m.r || 1.6, HARD); g.globalAlpha = 1; }
    if (map.finishZ && !map.arena) this.rect(0, map.finishZ, 12, 0.7, INK, 2);
    if (map.flying) { const [cx, cy] = this.at(0, 0); g.font = '22px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#e0a100'; g.globalAlpha = crownY(map, t) < 4 ? 1 : 0.45; g.fillText('♛', cx, cy + 8); g.globalAlpha = 1; }
    for (const e of f.e || []) this.disc(e[0], e[1], 0.5, '#fff6d8', 4);
    if (f.o) { const o = a.o && Math.hypot(a.o[0] - f.o[0], a.o[2] - f.o[2]) < 8 ? a.o.map((v, i) => v + (f.o[i] - v) * k) : f.o; const [x, y] = this.disc(o[0], o[2], map.field?.r || 1.6, '#fff', 6); g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(6, (map.field?.r || 1.6) * this.s), 0, 7); g.stroke(); }
    const who = new Map(info.players.map((p) => [p.id, p])), tails = new Set(f.k || []);
    g.font = '700 13px "Baloo 2 Variable", sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
    // Botlar altta, insanlar üstte; seçilen oyuncu en üstte
    const rank = (id) => (id === this.focus ? 2 : who.get(id)?.bot ? 0 : 1), names = ps.length <= 8;
    for (const [id, x, , z] of [...ps].sort((m, n) => rank(m[0]) - rank(n[0]))) {
      const p = who.get(id);
      if (!p) continue;
      const r = small ? (p.bot ? 3 : 4.5) : Math.max(p.bot ? 5 : 7, 0.55 * this.s), [px, py] = this.disc(x, z, 0, COLORS[p.color] ?? '#b9b2cc', r);
      g.lineWidth = small ? 1 : id === this.focus ? 4 : 2; g.strokeStyle = id === this.focus ? '#ffcb2e' : p.team !== null && this.map.team ? TEAM[p.team] : p.bot ? '#fff' : INK; g.stroke();
      if (small) continue;
      if (tails.has(id)) { g.fillStyle = '#ffcb2e'; g.beginPath(); g.arc(px + r * 0.8, py - r * 0.8, 4, 0, 7); g.fill(); g.lineWidth = 1; g.strokeStyle = INK; g.stroke(); }
      if (id === this.focus || (!p.bot && names) || (!p.bot && info.players.filter((q) => !q.bot).length <= 6)) { g.lineWidth = 4; g.strokeStyle = '#ffffffe0'; g.strokeText(p.name, px, py - r - 5); g.fillStyle = INK; g.fillText(p.name, px, py - r - 5); }
    }
    g.restore();
  }
}
