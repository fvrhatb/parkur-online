// Tekrar: son saniyelerin konumlarını tutar, en iyi anı ağır çekim yeniden çizer.
// Görüntü saklanmaz; engeller zamana göre hesaplandığı için konumlar yeter.
import * as THREE from 'three';
import { raycast } from '/shared/physics.js';
import { mapAt } from '/shared/maps.js';
import { prefs } from './prefs.js';

const KEEP = 5, RATE = 1 / 30, BEFORE = 2.1, AFTER = 0.8;   // sn
const SLOW = 0.4;                                            // anın hızı
/** Anlar: başlık ve ağırlık; turun en ağır anı gösterilir. */
export const MOMENTS = {
  crown: ['Tacı kaptın!', 100], champ: ['Şampiyon!', 95], goal: ['Golü attın!', 80], drop: ['Tuttun, düşürdün!', 78], close: ['Kıl payı geçtin!', 75],
  shove: ['Bir ittin, uçtu!', 72], first: ['Herkesten önce!', 65], tail: ['Kuyruğu kaptın!', 55], keep: ['Tacı çaldın!', 60], egg: ['Yumurta yuvada!', 50], finish: ['Bitirdin!', 40],
  last: ['Son kalan sensin!', 70], hit: ['Fena uçtun!', 30], fall: ['Hoşça kal!', 25],
};
const mix = (a, b, k) => a + (b - a) * k;
const turn = (a, b, k) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };

/** Tarayıcının kaydedebildiği video türleri; telefonlarda en çok açılan başta. Bazıları desteklerim deyip boş dosya verir, o zaman sıradaki denenir. */
export const videoTypes = () => ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm'].filter((t) => window.MediaRecorder?.isTypeSupported?.(t));

export class Replay {
  constructor(game) {
    this.g = game; this.buf = []; this.wait = []; this.clips = []; this.best = null;
    this.clip = null; this.stash = null; this.done = null; this.shown = false; this.foes = new Map();
    this.look = new THREE.Vector3();
  }
  get on() { return !!this.clip; }
  /** Yeni tur: eski kayıt silinir. Yeni şovda saklanan en iyi an da gider. */
  reset(show = false) {
    this.buf.length = this.wait.length = this.clips.length = 0; this.foes.clear(); this.shown = false; this.crownT = null;
    if (show) { this.best = null; this.over = false; this.keepTape(); }
  }

  // ---- Kayıt ----
  record(t) {
    if (this.g.room.extra) return;
    const { g } = this, live = g.room.state === 'RACING', last = this.buf.at(-1);
    if (!live && !this.wait.length) return;
    if (last && t - last.t < RATE && t >= last.t) return;
    if (last && t < last.t) this.buf.length = 0;
    const p = [], add = (id, bean, an, run) => { const R = bean.root; if (R.visible) p.push([id, R.position.x, R.position.y, R.position.z, R.rotation.y, an, run]); };
    if (g.me.racer) add(g.me.id, g.bean, g.anim, !!(g.inp.x || g.inp.z));
    for (const [id, r] of g.remotes) add(id, r.bean, r.anim, Math.hypot(r.vel.x, r.vel.z) > 1);
    const f = { t, p, tails: g.tails }, T = g.team;
    if (T.ballMesh) { const { position: a, quaternion: q } = T.ballMesh; f.ball = [a.x, a.y, a.z, q.x, q.y, q.z, q.w]; }
    if (T.eggs.length) f.eggs = T.eggs.map((m) => [m.position.x, m.position.y, m.position.z]);
    this.buf.push(f);
    while (this.buf[0].t < t - KEEP) this.buf.shift();
    // Tuttuğum ya da ittiğim rakip kısa süre içinde düştü mü?
    for (const [id, x] of this.foes) {
      const r = g.remotes.get(id);
      if (!r || t > x.t + 2.6) { this.foes.delete(id); continue; }
      if (r.pos.y < x.y - 2.2) { this.foes.delete(id); this.mark(x.kind, id); }
    }
    for (let i = this.wait.length - 1; i >= 0; i--) if (t >= this.wait[i].t + AFTER) this.cut(this.wait.splice(i, 1)[0]);
  }
  /** Rakibe dokundum; düşerse an sayılır. */
  touch(kind, id) { const r = this.g.remotes.get(id); if (r && this.g.room?.state === 'RACING') this.foes.set(id, { kind, t: this.g.clock(), y: r.pos.y }); }
  mark(kind, other = 0) {
    const { g } = this;
    if (!g.room || g.room.lesson || g.room.extra || !g.me || (g.room.state !== 'RACING' && kind !== 'champ' && kind !== 'last' && kind !== 'finish' && kind !== 'crown')) return;
    if (kind === 'crown') this.crownT = g.clock();
    if (this.wait.some((w) => w.kind === kind)) return;
    this.wait.push({ kind, other, t: g.clock() });
  }
  cut(m) {
    const { g } = this, frames = this.buf.filter((f) => f.t >= m.t - BEFORE);
    if (frames.length < 20 || !frames.some((f) => f.p.some((q) => q[0] === g.me.id))) return;
    this.clips.push({ ...m, frames, me: g.me.id, map: g.map.index, seed: g.map.seed, twist: g.map.twist, rule: g.map.rule, broken: new Map(g.world.broken), doors: [...g.world.openDoors], crownT: this.crownT, weight: MOMENTS[m.kind][1] });
    if (this.clips.length > 6) this.clips.splice(this.clips.indexOf(this.clips.reduce((a, b) => (b.weight < a.weight ? b : a))), 1);
  }

  // ---- Gösterim ----
  /** Tur bitti: sırası son geçen ya da ilk olan bitirişin ağırlığı artar. */
  judge(room, id) {
    const R = room.results || [], i = R.findIndex((r) => r.id === id), n = R.filter((r) => r.passed).length, f = this.clips.find((c) => c.kind === 'finish');
    if (!f || i < 0) return;
    f.kind = room.winner === id && room.final && !room.single && !room.teams ? 'champ' : i === 0 ? 'first' : R[i].passed && i === n - 1 && n < R.length ? 'close' : 'finish';
    f.weight = MOMENTS[f.kind][1];
  }
  /** Her karede: tur bitince bekleyen kayıt kapanır kapanmaz en iyi an oynar. */
  poll() {
    const { room, me } = this.g;
    if (this.shown || this.on || room.practice || (room.state !== 'ROUND_END' && room.state !== 'FINISHED') || this.wait.length) return;
    this.shown = true; this.over = room.state === 'FINISHED';
    this.judge(room, me.id);
    const top = this.clips.reduce((a, b) => (!a || b.weight >= a.weight ? b : a), null);
    if (!top) { this.keepTape(); return; }
    if (!this.best || top.weight >= this.best.weight) this.best = top;
    if (!prefs.replay || room.endsAt - this.g.net.now() < 3500) { this.keepTape(); return; }
    this.play(top); this.roll(top);
  }
  // ---- Kendiliğinden kayıt (Windows uygulaması): oynayan tekrar aynı anda videoya çekilir, şov bitince en iyisi saklanır ----
  roll(clip) {
    if (!this.tape || !this.on || (this.kept && this.kept.weight > clip.weight)) return;
    const type = videoTypes()[0], cv = document.createElement('canvas');
    if (!type || !cv.captureStream) return;
    cv.width = 1280; cv.height = 720;
    const g = cv.getContext('2d'), rec = new MediaRecorder(cv.captureStream(30), { mimeType: type, videoBitsPerSecond: 5e6 }), parts = [], draw = this.onDraw?.(clip);
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    rec.onstop = () => { this.rolling = null; if (!rec.cut) this.kept = { weight: clip.weight, kind: clip.kind, blob: new Blob(parts, { type: type.split(';')[0] }) }; if (this.over || !this.g.room) this.keepTape(); };
    this.paint = (src) => {
      const s = Math.max(1280 / src.width, 720 / src.height), sw = 1280 / s, sh = 720 / s;
      g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, 1280, 720); draw?.(g, 1280, 720);
    };
    this.rolling = rec; rec.start();
  }
  keepTape() { if (this.rolling || !this.kept) return; const { blob, kind } = this.kept; this.kept = null; if (blob.size > 20000) this.onTape?.(blob, MOMENTS[kind][0].replace('!', '')); }

  play(clip, done = null) {
    const { g } = this, w = g.world;
    this.back = { labels: new Map(), crown: g.course.crownTaken };
    if (clip.map !== g.map.index || clip.seed !== g.map.seed) {
      g.loadMap(clip.map, clip.seed, clip.twist, clip.rule); g.world.live = true;
      for (const [i, t] of clip.broken) g.world.broken.set(i, t);
      for (const k of clip.doors) { g.world.openDoors.add(k); g.course.openDoor(...k.split(':'), true); }
      this.back.moved = true;
    } else w.live = true;
    this.clip = clip; this.done = done; this.t = clip.frames[0].t; this.i = 0; this.yaw = null; this.wide = 1;
    g.quality.pause(2);
    g.hooks.onReplay?.({ title: MOMENTS[clip.kind][0], film: !!done });
  }
  /** Tekrarı bitirir ve sahneyi şimdiki haline döndürür. */
  stop() {
    if (!this.on) return;
    const { g, done, back, stash, clip } = this, room = g.room;
    this.clip = null; this.done = this.stash = null; this.crownT = null;
    if (this.rolling) { this.paint = null; this.rolling.cut = this.t < clip.t + 0.4; this.rolling.stop(); }
    for (const [bean, v] of back.labels) if (bean.label) bean.label.visible = v;
    g.simT = null;
    if (room) {
      if (back.moved) { if (room.ground != null) g.loadMap(room.ground, 0, null, room.rule); else g.loadMap(room.map, room.seed, room.twist, room.rule); g.world.live = room.state !== 'LOBBY'; }
      g.course.crownTaken = back.crown;
      for (const r of g.remotes.values()) r.bean.root.visible = r.buf.length > 0;
      g.bean.root.visible = !!g.me?.racer;
      g.setTails([...g.tails]);
      g.setRoom(...(stash || [room, g.me.id]));
    }
    g.hooks.onReplay?.(null);
    done?.();
  }

  frame(dt) {
    const { g, clip } = this, F = clip.frames, end = F.at(-1).t, near = this.t > clip.t - 0.5 && this.t < clip.t + 0.5;
    this.t += dt * (near ? SLOW : 0.95);
    if (this.t >= end) { this.stop(); return false; }
    while (this.i < F.length - 2 && F[this.i + 1].t <= this.t) this.i++;
    const a = F[this.i], b = F[this.i + 1], k = Math.max(0, Math.min(1, (this.t - a.t) / (b.t - a.t || 1))), sd = dt * (near ? SLOW : 1);
    const seen = new Set(), tails = a.tails;
    for (const p of a.p) {
      const q = b.p.find((x) => x[0] === p[0]) || p, bean = p[0] === clip.me ? g.bean : g.remotes.get(p[0])?.bean;
      if (!bean) continue;
      seen.add(bean);
      const far = Math.hypot(q[1] - p[1], q[2] - p[2], q[3] - p[3]) > 3 ? 0 : k, R = bean.root;
      R.visible = true; bean.tilt.visible = true;
      R.position.set(mix(p[1], q[1], far), mix(p[2], q[2], far), mix(p[3], q[3], far)); R.rotation.y = turn(p[4], q[4], far);
      bean.emo = null; bean.setTail(!g.map.keep && !g.map.bomb && tails.has(p[0])); bean.setBomb(!!g.map.bomb && tails.has(p[0]));
      bean.update(sd, p[5], p[6]);
    }
    for (const bean of [g.bean, ...[...g.remotes.values()].map((r) => r.bean)]) {
      if (!seen.has(bean)) bean.root.visible = false;
      // Paylaşılan görüntüde kimsenin adı çıkmaz
      if (bean.label) { if (!this.back.labels.has(bean)) this.back.labels.set(bean, bean.label.visible); bean.label.visible = false; }
    }
    if (g.map.keep) g.course.crownOn = g.crownOf(tails);
    const T = g.team;
    if (a.ball && T.ballMesh) {
      const q = b.ball || a.ball, jump = Math.hypot(q[0] - a.ball[0], q[2] - a.ball[2]) > 3 ? 0 : k;
      T.ballMesh.position.set(mix(a.ball[0], q[0], jump), mix(a.ball[1], q[1], jump), mix(a.ball[2], q[2], jump)); T.ballMesh.quaternion.set(...a.ball.slice(3)); T.spot.position.x = T.ballMesh.position.x; T.spot.position.z = T.ballMesh.position.z;
    }
    if (a.eggs) a.eggs.forEach((e, i) => { const q = b.eggs[i], m = T.eggs[i]; if (m) m.position.set(mix(e[0], q[0], k), mix(e[1], q[1], k), mix(e[2], q[2], k)); });
    g.course.crownTaken = clip.crownT !== null && this.t >= clip.crownT;
    this.camera(dt);
    return true;
  }
  /** Çevresinde yavaşça dönen, düşeni aşağı kadar izlemeyen kamera. */
  camera(dt) {
    const { g, clip, look } = this, me = g.bean.root.position, r = clip.other && g.remotes.get(clip.other)?.bean.root, F = clip.frames;
    const first = this.yaw === null, pos = (f) => f.p.find((q) => q[0] === clip.me);
    if (first) {
      const a = F.filter((f) => f.t <= clip.t + 0.05).map(pos).filter(Boolean), s = a[0] || F.map(pos).find(Boolean), e = a.at(-1) || s, dx = e[1] - s[1], dz = e[3] - s[3];
      this.yaw = (Math.hypot(dx, dz) > 1 ? Math.atan2(dx, dz) : s[4]) + Math.PI + 0.75; this.floor = s[2] - 1.5;
    }
    const f = r?.visible ? { x: mix(me.x, r.position.x, 0.4), y: mix(me.y, r.position.y, 0.4), z: mix(me.z, r.position.z, 0.4) } : me;
    const want = { x: f.x, y: Math.max(this.floor, f.y) + 1, z: f.z }, k = first ? 1 : 1 - Math.exp(-dt * 9);
    look.set(mix(look.x, want.x, k), mix(look.y, want.y, k), mix(look.z, want.z, k));
    this.yaw += dt * 0.16;
    const tall = g.camera.aspect < 1, big = !!g.team.ballMesh, d = (tall ? 6.4 : 7.2) + (big ? 2 : 0), h = big ? 4.6 : 2.5, at = { x: look.x + Math.sin(this.yaw) * d, y: look.y + h, z: look.z + Math.cos(this.yaw) * d };
    const free = Math.max(0.35, raycast(g.world, look, at));
    this.wide = first || free < this.wide ? free : mix(this.wide, free, 1 - Math.exp(-dt * 4));
    g.camera.position.set(mix(look.x, at.x, this.wide), mix(look.y, at.y, this.wide), mix(look.z, at.z, this.wide));
    g.camera.lookAt(look);
  }

  /**
   * Klibi yeniden oynatıp videoya çevirir. draw(ctx, w, h) her karede yazıları ekler.
   * canvas ekranda önizleme olarak gösterilebilir. Desteklenmiyorsa null döner.
   */
  async film(clip, canvas, draw, type) {
    if (!type || !canvas.captureStream || this.on) return null;
    const ctx = canvas.getContext('2d'), rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 5e6 }), parts = [];
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const over = new Promise((ok) => { rec.onstop = ok; });
    this.paint = (src) => {
      const { width: w, height: h } = canvas, s = Math.max(w / src.width, h / src.height), sw = w / s, sh = h / s;
      ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
      draw(ctx, w, h);
    };
    this.filming = true;
    await new Promise((ok) => { this.play(clip, ok); rec.start(); });
    this.paint = null; this.filming = false;
    if (this.cancel) { this.cancel = false; rec.stop(); return null; }
    await new Promise((ok) => setTimeout(ok, 250));   // son kare videoda biraz kalsın
    rec.stop(); await over;
    return new Blob(parts, { type: type.split(';')[0] });
  }
  /** Odadan çıkıldı. */
  abort() { if (this.filming) this.cancel = true; this.stash = null; this.stop(); this.reset(true); }
  get mapName() { return this.best ? mapAt(this.best.map).name : ''; }
}
