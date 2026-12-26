import { INTERP_MS } from '/shared/constants.js';
import { Bean, ANIM } from './player.js';

/** Diğer oyuncu: gelen konumları tamponlar, biraz geçmişi yumuşatarak çizer. */
export class Remote {
  constructor(scene, p) {
    this.id = p.id;
    this.bean = new Bean(p.color, p.name, p.look);
    this.bean.setRole(p.bot ? 'bot' : p.role);
    this.bean.setLeague(p.league);
    this.trail = {};
    this.bean.root.visible = false;
    scene.add(this.bean.root);
    this.buf = [];
    this.pos = { x: 0, y: 0, z: 0 }; this.vel = { x: 0, z: 0 };
    this.anim = 0;
  }
  push(t, x, y, z, ry, a) {
    const last = this.buf[this.buf.length - 1];
    if (last && t <= last.t) return;
    this.buf.push({ t, x, y, z, ry, a });
    if (this.buf.length > 30) this.buf.shift();
  }
  reset() { this.buf.length = 0; this.vel.x = this.vel.z = 0; this.bean.root.visible = false; }
  /** plain: düşük görüntü kalitesinde başkalarının yol arkadaşı çizilmez. */
  update(now, dt, cam, plain = false) {
    const B = this.buf;
    if (!B.length) return;
    const t = now - INTERP_MS;
    while (B.length > 2 && B[1].t <= t) B.shift();
    const a = B[0], b = B[1] || a;
    const span = b.t - a.t;
    let k = span > 0 ? Math.max(0, Math.min(1, (t - a.t) / span)) : 1;
    const jump = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > 5;   // ışınlanma: arayı çizme
    if (jump) k = k < 1 ? 0 : 1;
    const P = this.pos, r = this.bean.root;
    P.x = a.x + (b.x - a.x) * k; P.y = a.y + (b.y - a.y) * k; P.z = a.z + (b.z - a.z) * k;
    this.vel.x = span > 0 && !jump ? ((b.x - a.x) / span) * 1000 : 0;
    this.vel.z = span > 0 && !jump ? ((b.z - a.z) / span) * 1000 : 0;
    let d = (b.ry - a.ry) % (2 * Math.PI);
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    r.position.set(P.x, P.y, P.z);
    r.rotation.y = a.ry + d * k;
    const an = k < 0.5 ? a.a : b.a;
    if (this.anim === ANIM.AIR && an !== ANIM.AIR && an !== ANIM.DIVE) this.bean.land();
    this.anim = an;
    // Kameraya çok yakın rakip görüşü kapatmasın
    r.visible = true;
    const near = cam.distanceTo(r.position);
    this.bean.tilt.visible = near > 1.6;
    if (this.bean.pet) { this.bean.pet.on = !plain && near < 34; this.bean.pet.near = near > 1.9; }
    if (this.bean.aura) this.bean.aura.visible = near > 1.9;
    if (this.bean.label) this.bean.label.visible = near > 4;
    if (this.bean.bubble) this.bean.bubble.visible = near > 2;
    this.bean.update(dt, an, Math.hypot(this.vel.x, this.vel.z) > 1);
  }
  dispose() { this.bean.dispose(); }
}
