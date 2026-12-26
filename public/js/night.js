// Mini oyun gecesinin ekrandaki yüzü: minderler, renk düğmeleri, balonlar, ışıklar ve göstergeler.
import * as THREE from 'three';
import { NIGHT as N, legAt, spotR } from '/shared/party.js';
import { play, playAt } from './audio.js';
import { Touch } from './touch.js';
import { lit, paint, mesh, box, ball, tube, disc, ring, slab, drop, shade } from './kit3.js';

const G = () => new THREE.Group(), { sin, cos, max, min, ceil } = Math;
export const PADS = [['Kırmızı', '#ff4d6a'], ['Mavi', '#3fa7ff'], ['Sarı', '#ffd23d'], ['Yeşil', '#4fd06b']];
const SEATS = ['#ff7aa5', '#5cc6e8', '#ffd93d', '#8be04e', '#c58bff', '#ff9d4d'], BALLOONS = ['#ff5d8f', '#5cc6e8', '#8be04e', '#c58bff', '#ff8a3d'];

export class NightPlay {
  constructor(game) { this.g = game; this.group = G(); game.scene.add(this.group); this.reset(); }
  get on() { return this.g.map?.kind === 'mini' && !!this.g.room && this.g.room.ground == null; }
  get live() { return this.on && this.g.room.state === 'RACING'; }
  get id() { return this.g.map.mini; }
  get t() { return this.g.clock(); }
  reset() {
    for (const o of [...this.group.children]) drop(o);
    Object.assign(this, { key: '', seats: null, pads: null, ids: [], balls: new Map(), leg: null, clock: null, red: false, n: 0, show: 0, ok: 0, bad: false, till: 0, quiet: false, sat: 0, times: null, tapped: false, res: null, lightT: 0 });
  }
  room(room) {
    const key = room && this.on ? `${room.code}${room.round}${room.state === 'LOBBY'}` : '';
    if (key === this.key) return;
    this.reset(); this.key = key; if (this.on) this.build();
  }
  build() {
    const g = this.group;
    if (this.id === 'renk') this.pads = N.PADS.map(([x, z], i) => { const p = G(); p.position.set(x, 0, z); mesh(tube(N.PAD_R, N.PAD_R + 0.15, 0.14, 40), '#e9e2ff', 0, 0.05, 0, p); const top = mesh(tube(N.PAD_R - 0.2, N.PAD_R - 0.2, 0.06, 40), new THREE.MeshLambertMaterial({ color: PADS[i][1] }), 0, 0.14, 0, p), beam = mesh(tube(N.PAD_R - 0.2, N.PAD_R - 0.2, 7, 32, true), paint(PADS[i][1], 0), 0, 3.6, 0, p); g.add(p); return { top, beam, lit: 0 }; });
    if (this.id === 'isik') {
      const L = G(); L.position.set(0, 0, N.TRACK + 2.1); mesh(tube(0.22, 0.28, 3.4), '#4a4066', -4.6, 1.7, 0, L); mesh(tube(0.22, 0.28, 3.4), '#4a4066', 4.6, 1.7, 0, L); mesh(box(10, 2.3, 0.7), '#2b2540', 0, 4.4, 0, L);
      this.lamps = [-1, 1].map((s) => mesh(ball(0.85, 22, 16), new THREE.MeshBasicMaterial({ color: '#444' }), s * 2.2, 4.4, -0.35, L)); shade(L); g.add(L);
      for (let i = 0; i < 24; i++) mesh(slab(0.5, 0.5), lit(i % 2 ? '#ffffff' : '#2b2540'), -5.75 + i * 0.5, 0.04, N.TRACK, g), mesh(slab(0.5, 0.5), lit(i % 2 ? '#2b2540' : '#ffffff'), -5.75 + i * 0.5, 0.04, N.TRACK + 0.5, g);
    }
    if (this.id === 'spot') { const r = spotR(this.g.room.players.filter((p) => p.racer).length); this.spotG = G(); this.disc = mesh(disc(r), paint('#fff3a8', 0.75), 0, 0.05, 0, this.spotG); mesh(ring(r - 0.15, r), paint('#ffffff', 0.95), 0, 0.06, 0, this.spotG); mesh(tube(0.5, r, 16, 36, true), paint('#fff3a8', 0.13), 0, 8, 0, this.spotG); this.r = r; g.add(this.spotG); }
    if (this.id === 'zaman') { this.dial = G(); this.dial.position.set(0, 3.2, 9.4); mesh(tube(2.4, 2.4, 0.4, 44).rotateX(Math.PI / 2), '#fff7ea', 0, 0, 0, this.dial); mesh(new THREE.TorusGeometry(2.4, 0.22, 10, 44), '#ff5d8f', 0, 0, -0.1, this.dial); this.hand = G(); this.hand.position.z = -0.3; mesh(box(0.18, 1.9, 0.1), '#2b2540', 0, 0.9, 0, this.hand); this.dial.add(this.hand); for (let i = 0; i < 12; i++) mesh(box(0.14, 0.4, 0.1), '#5b4bd6', sin((i * Math.PI) / 6) * 1.95, cos((i * Math.PI) / 6) * 1.95, -0.22, this.dial).rotation.z = (-i * Math.PI) / 6; g.add(shade(this.dial)); }
  }
  name(id) { return this.g.room.players.find((p) => p.id === id)?.name || 'Biri'; }
  /** Müzik şu an sussun mu? */
  get hush() { return this.live && this.id === 'sandalye' && this.quiet; }

  on_(d) {
    const { g } = this, me = g.me?.id, flash = (big, sub, tone) => g.hooks.onTeam({ big, sub, tone });
    if (!this.on) return;
    if (d.k === 'music') { this.dropSeats(); this.quiet = false; this.n = d.round; this.sat = 0; }
    else if (d.k === 'seats') {
      this.dropSeats(); this.quiet = true; this.sat = 0; play('gavel'); Touch.buzz(40);
      this.seats = d.pads.map(([x, z, by], i) => { const s = G(), c = SEATS[i % SEATS.length]; mesh(tube(N.SIT_R, N.SIT_R + 0.1, 0.22, 32), c, 0, 0.12, 0, s); mesh(ball(0.2, 10, 8), '#fff7ea', 0, 0.24, 0, s).scale.y = 0.5; const b = mesh(tube(N.SIT_R * 0.9, N.SIT_R * 0.9, 5, 28, true), paint(c, 0.35), 0, 2.6, 0, s); s.position.set(x, 0, z); shade(s); this.group.add(s); return { s, b, by, at: this.t }; });
    } else if (d.k === 'sit') { const s = this.seats?.[d.i]; if (s) { s.by = d.id; s.b.visible = false; g.particles.dust(s.s.position.x, 0.5, s.s.position.z, 8, '#fff7ea'); } if (d.id === me) { this.sat = 1; play('checkpoint'); Touch.buzz(30); } else playAt('land', s ? s.s.position : g.body, g.camera); }
    else if (d.k === 'flash') { if (d.n === 1) { this.ok = 0; this.bad = false; this.till = 0; } this.pads[d.c].lit = 1; this.show = d.n; this.of = d.of; play('pad'); }
    else if (d.k === 'press') { this.till = d.till; this.show = 0; play('go'); }
    else if (d.k === 'pad') { this.pads[d.c].lit = d.good ? 0.8 : 0.3; if (d.id === me) { if (d.good) { this.ok++; play(d.done ? 'checkpoint' : 'peep'); if (d.done) flash('Tamam!', 'Sırayı bitirdin', 'good'); } else { this.bad = true; play('fake'); flash('Yanlış renk', 'Sıradaki diziyi bekle', 'bad'); } } }
    else if (d.k === 'hold') { this.ids = d.ids; if (d.to === me || (!d.to && d.ids.includes(me))) { play('zap'); Touch.buzz(60); g.shake = 0.25; flash('Bomba sende!', 'Birine değ, ona geçsin', 'bad'); } else if (d.from === me) { play('checkpoint'); flash('Verdin!', 'Şimdi kaç', 'good'); } }
    else if (d.k === 'blast') { this.ids = []; for (const id of d.ids) { const at = id === me ? g.body : g.remotes.get(id)?.pos; if (at) { g.particles.dust(at.x, at.y + 1, at.z, 26, '#ffb02e'); playAt('boom', at, g.camera); } } if (d.ids.includes(me)) { g.shake = 0.6; flash('Sende patladı', '', 'bad'); } }
    else if (d.k === 'light') { this.red = d.red; this.lightT = this.t; play(d.red ? 'gavel' : 'go'); Touch.buzz(d.red ? 45 : 15); }
    else if (d.k === 'caught') { if (d.id === me) { play('out'); flash('Kıpırdadın!', 'Başa döndün', 'bad'); } }
    else if (d.k === 'in') { if (d.id === me) { play('finish'); flash(`${d.n}. oldun!`, '', 'good'); g.particles.confetti(g.body.x, 1.5, g.body.z, 60); } }
    else if (d.k === 'balloon') { const [i, x, y, z, gold, at] = d.b, m = G(), c = gold ? '#ffd23d' : BALLOONS[i % BALLOONS.length]; mesh(ball(gold ? 0.62 : 0.55, 18, 14), c, 0, 0, 0, m).scale.y = 1.15; mesh(new THREE.ConeGeometry(0.12, 0.16, 8), c, 0, -0.68, 0, m); mesh(tube(0.012, 0.012, 0.8, 4), '#fff7ea', 0, -1.1, 0, m); mesh(ball(0.12, 8, 6), '#ffffff', -0.2, 0.25, 0.42, m); m.position.set(x, y, z); shade(m); this.group.add(m); this.balls.set(i, { m, y, at }); }
    else if (d.k === 'pop') { const b = this.balls.get(d.i); if (b) { const p = b.m.position; g.particles.dust(p.x, p.y, p.z, 14, d.n > 1 ? '#ffd23d' : '#ff9ac1'); playAt(d.n > 1 ? 'checkpoint' : 'shot', p, g.camera); drop(b.m); this.balls.delete(d.i); } if (d.id === me) { this.n += d.n; Touch.buzz(20); } }
    else if (d.k === 'leg') this.leg = d.leg;
    else if (d.k === 'clock') { this.clock = d; this.tapped = false; this.times = null; play('go'); }
    else if (d.k === 'tap') { if (d.id !== me) playAt('jump', g.remotes.get(d.id)?.pos || g.body, g.camera); }
    else if (d.k === 'times') { this.times = d.list; const mine = d.list.find(([id]) => id === me)?.[1]; if (g.me?.racer) flash(mine == null ? 'Zıplamadın' : `${mine.toFixed(2)} saniye`, mine == null ? '' : mine < 0.1 ? 'Tam zamanında!' : 'fark ettirdin', mine != null && mine < 0.5 ? 'good' : 'bad'); }
  }
  dropSeats() { for (const s of this.seats || []) drop(s.s); this.seats = null; }
  /** Zıplama: Tam Zamanında'da basılan an bildirilir. */
  jumped(t) { if (this.live && this.id === 'zaman' && this.clock && !this.tapped && !this.times && t > this.clock.from + 1) { this.tapped = true; this.g.net.send('tap', Math.round(t * 1000) / 1000); } }

  frame(dt) {
    if (!this.on) return;
    const { g } = this, t = this.t;
    if (this.seats) for (const s of this.seats) { const k = min(1, (t - s.at) * 5); s.s.scale.setScalar(max(0.05, k * (1 + 0.25 * sin(k * Math.PI)))); if (!s.by) s.b.material.opacity = 0.22 + 0.14 * sin(t * 8); }
    if (this.pads) for (const p of this.pads) { p.lit = max(0, p.lit - dt * 1.7); p.beam.material.opacity = p.lit * 0.6; p.top.material.emissive.copy(p.top.material.color).multiplyScalar(p.lit * 0.8); p.top.position.y = 0.14 - (p.lit > 0.5 ? 0.04 : 0); }
    if (this.lamps) { const [r, gr] = this.lamps, on = this.live; r.material.color.set(on && this.red ? '#ff2a45' : '#4a1522'); gr.material.color.set(on && !this.red ? '#41ff7a' : '#12401f'); (this.red ? r : gr).scale.setScalar(1 + 0.07 * sin(t * 9)); }
    for (const b of this.balls.values()) { b.m.position.y = b.y + 0.08 * sin(t * 2 + b.y * 9); b.m.scale.setScalar(max(0.02, min(1, 1 - (b.at - t) * 2))); }
    if (this.spotG && this.leg) { const c = legAt(this.leg, t); this.spotG.position.set(c.x, 0, c.z); const inside = g.me?.racer && Math.hypot(g.body.x - c.x, g.body.z - c.z) < this.r; this.disc.material.color.set(inside ? '#9dff9a' : '#fff3a8'); if (inside && this.live) this.n += dt; this.inside = inside; }
    if (this.hand) { const c = this.clock, s = c ? t - c.from : 0, hide = c && s > N.HIDE_S && !this.times; this.hand.visible = !hide; this.hand.rotation.z = (this.times && c ? c.goal : max(0, s)) * -Math.PI / 6; this.dial.rotation.z = hide ? 0.03 * sin(t * 3) : 0; }
    for (const q of g.room.players) { const b = g.beanOf(q.id); if (!b) continue; const on = this.live && this.ids.includes(q.id); b.setBomb(on); b.bomb?.userData.tick(t, 3); if (b.fell) { b.fell = 0; b.root.rotation.x = 0; } }
  }
  hud() {
    if (!this.live) return null;
    const { g } = this, t = this.t, me = g.me, racer = me?.racer;
    let text = '', tone = '', score = '';
    if (this.id === 'sandalye') { [text, tone] = !this.quiet ? ['Müzik çalıyor, dolaş', ''] : this.sat ? ['Oturdun!', 'good'] : this.seats?.every((s) => s.by) ? ['Yer kalmadı', 'bad'] : ['Müzik sustu, otur!', 'warn']; score = `${this.n}/${N.CHAIRS}`; }
    else if (this.id === 'renk') { [text, tone] = this.till ? (this.bad ? ['Yanlış bastın, bekle', 'bad'] : [`Sırayla bas: ${this.ok}/${this.of}`, 'good']) : this.show ? [`İzle: ${this.show}/${this.of}`, 'warn'] : ['Hazır ol, izle', '']; score = this.till ? `${max(0, ceil(this.till - t))} sn` : ''; }
    else if (this.id === 'bombapasi') [text, tone] = this.ids.includes(me?.id) ? ['Bomba sende! Birine değ', 'bad'] : this.ids.length ? ['Bombadan kaç', ''] : ['Bomba dağıtılıyor', ''];
    else if (this.id === 'isik') { [text, tone] = this.red ? ['KIRMIZI, kıpırdama!', 'bad'] : ['YEŞİL, koş!', 'good']; if (g.body.z >= N.TRACK) [text, tone] = ['Bitirdin', 'good']; else score = `${max(0, ceil(N.TRACK - g.body.z))} m`; }
    else if (this.id === 'balon') { text = 'Balonlara değ, altın üç puan'; score = `${this.n} puan`; }
    else if (this.id === 'spot') { [text, tone] = this.inside ? ['Işıktasın, kal!', 'good'] : ['Işığa gir', 'warn']; score = `${this.n.toFixed(1)} sn`; }
    else if (this.id === 'buz') text = racer ? 'Buz küçülüyor, ortada kal' : 'Düştün, bu oyun bitti';
    else if (this.id === 'zaman' && this.clock) { const s = t - this.clock.from; text = this.times ? 'Sonuçlar' : this.tapped ? 'Zıpladın, bekle' : `Tam ${this.clock.goal}. saniyede zıpla`; score = this.times ? '' : s < 0 ? '0' : s < N.HIDE_S ? s.toFixed(1) : '?'; tone = !this.times && !this.tapped && s >= N.HIDE_S ? 'warn' : ''; }
    if (!racer && this.id !== 'buz') text = 'İzliyorsun';
    return { text, tone, score, keys: this.id === 'zaman' ? [['jump', 'zıpla']] : ['buz', 'spot', 'sandalye', 'balon', 'bombapasi'].includes(this.id) ? [['push', 'it']] : [], push: 'İt' };
  }
}
