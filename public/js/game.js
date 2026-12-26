import { withClub } from '/shared/clubs.js';
import * as THREE from 'three';
import { HIDE } from '/shared/hide.js';
import { STEP, NET_TICK_MS, HEIGHT, GRABS, PHRASES, EGG_SLOW, KEEP_SLOW, BOMB_FAST } from '/shared/constants.js';
import { twistTheme, mapFor, spawnPoint, nextCheckpoint, progressOf, fallY } from '/shared/maps.js';
import { slimeY, crownInReach } from '/shared/obstacles.js';
import { World, createBody, placeBody, stepBody, knock, raycast } from '/shared/physics.js';
import { Course, THEMES } from './obstacles.js';
import { Bean, ANIM } from './player.js';
import { Remote } from './remote.js';
import { Particles, Snow, makeClouds, makeSky } from './effects.js';
import { Input } from './input.js';
import { play } from './audio.js';
import { Sounds } from './sesler.js';
import { prefs } from './prefs.js';
import { Quality } from './quality.js';
import { Touch } from './touch.js';
import { Replay } from './replay.js';
import { TeamPlay, dressTeam } from './teamplay.js';
import { HidePlay } from './hide.js';
import { DuoPlay } from './duo.js';
import { BossPlay } from './boss.js';
import { NightPlay } from './night.js';
import { makeCastle } from './castle.js';
import { SQUADS } from '/shared/show.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lerp = (a, b, k) => a + (b - a) * k;

export class Game {
  constructor(canvas, net, hooks) {
    this.net = net; this.hooks = hooks; this.sounds = new Sounds();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
    this.hemi = new THREE.HemisphereLight();
    this.sun = new THREE.DirectionalLight();
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 30, bottom: -26, near: 1, far: 90 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.particles = new Particles(this.scene); this.snow = new Snow(this.scene);
    this.quality = new Quality(this.renderer, this.sun, () => hooks.onSlow?.()); this.quality.onSee = () => { if (this.map) this.reach(); };
    this.cap = this.due = this.frames = 0; this.probe = this.meter = null;

    this.input = new Input(canvas); this.menuYaw = this.menuTurn = 0;
    this.touch = new Touch(this.input, canvas, hooks);
    this.body = createBody(); this.prev = { x: 0, y: 0, z: 0 };
    // Özel ifadelerin efekt kapısı; uzaktakinin sesi ve sarsıntısı gelmez
    const near = (p) => p.distanceTo(this.camera.position) < 28;
    this.stage = { particles: this.particles, sound: (n, p) => { if (near(p)) play(n); }, shake: (k, p) => { if (near(p)) this.shake = Math.max(this.shake, k); } };
    this.bean = new Bean(0); this.bean.stage = this.stage;
    this.scene.add(this.bean.root);
    this.remotes = new Map(); this.myTrail = {};
    this.team = new TeamPlay(this); this.replay = new Replay(this); this.hide = new HidePlay(this); this.boss = new BossPlay(this); this.night = new NightPlay(this); this.duo = new DuoPlay(this);
    this.inp = { x: 0, z: 0, jump: false, dive: false, grab: false };
    this.grips = new Map();        // tutan -> tutulan
    this.tails = new Set(); this.grabSent = false;
    this.events = [];
    this.room = null; this.me = null; this.cp = 0;
    this.simT = null; this.sendAt = 0; this.hudAt = 0; this.shake = 0; this.stepDust = 0;
    this.bumpCd = 0; this.pushCd = 0; this.doorCd = 0; this.finished = false; this.acted = false; this.watch = 0;
    this.cam = new THREE.Vector3(0, 5, -10); this.look = new THREE.Vector3();
    this.menuEpoch = performance.now();
    this.loadMap(0, 0);
    this.input.onSide = (d) => { if (this.room && !this.me.racer) this.watchNext(d); };

    const fit = () => {
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.fov = innerWidth < innerHeight ? 78 : 62;
      this.camera.updateProjectionMatrix();
    };
    addEventListener('resize', fit); fit();
    // Ekran kartı bağlantısı koparsa sahne kendiliğinden yeniden yüklenir; dönmezse sayfa yenilenir
    let back = 0;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hooks.onGl?.(false); back = setTimeout(() => location.reload(), 8000); });
    canvas.addEventListener('webglcontextrestored', () => { clearTimeout(back); hooks.onGl?.(true); this.quality.pause(3); });
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  loadMap(i, seed, twist = null, rule = null) {
    const next = mapFor(i, seed, twist, rule), theme = twistTheme(twist) || (this.season && (this.season.map === next.id || next.yard) ? this.season.theme : next.theme);
    if (this.map && this.map.index === i && this.map.seed === seed && (this.map.twist || null) === (twist || null) && (this.map.rule || null) === (rule || null) && this.theme === theme) return;
    this.map = next; this.theme = theme; document.body.dataset.theme = theme;
    this.quality.pause();
    this.course?.dispose();
    for (const o of [this.sky, this.clouds]) if (o) { o.removeFromParent(); o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); }
    this.castle?.removeFromParent(); this.castle?.geometry.dispose(); this.castle?.material.dispose(); this.castle = null;
    const T = THEMES[theme];
    this.world = new World(this.map);
    this.course = new Course(this.map, this.world, theme); this.course.onImpact = (m) => this.onImpact(m); this.keep = null;
    this.team.load();
    this.sky = makeSky(T.sky, T.space);
    this.clouds = makeClouds(T.cloud, this.map.endZ, this.map.arena ? this.map.killY - 4 : this.map.killY + 10);
    this.scene.add(this.course.group, this.sky, this.clouds);
    if (T.castle) this.scene.add(this.castle = makeCastle(this.map.endZ, this.map.arena ? this.map.killY - 4 : this.map.killY + 10, !!this.map.arena || !!this.map.yard));
    this.scene.fog = new THREE.Fog(T.fog, T.near, T.far); this.reach();
    this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.hemi[2];
    this.sun.color.set(T.sun[0]); this.sun.intensity = T.sun[1];
  }

  /** Sis ve görüş uzaklığı; Ultra görüntüde uzar. */
  reach() { const T = THEMES[this.theme], k = this.quality.see, F = this.map.fog; this.far = F ? F[1] : T.far * k; Object.assign(this.scene.fog, { near: F ? F[0] : T.near * k, far: this.far }); }
  setRule() { const { size = 1, fog } = this.map; this.bean.setRule(size, !!fog); for (const r of this.remotes.values()) r.bean.setRule(size, !!fog); }

  /** Sezon görünümü; ana ekrandaysa hemen, odadaysa sıradaki haritada geçerli olur. */
  setSeason(s) { if (this.season === s) return; this.season = s; if (!this.room) { this.loadMap(0, 0); this.resetWorld(); } }

  // ---- Oda durumu ----
  setRoom(room, myId) {
    if (!room) this.sounds.room(null);
    if (this.replay.on) {
      // Kayıt sürerken yeni durum bekletilir; yeni tur ya da lobi, tekrarı bitirir
      if (!room) this.replay.abort();
      else if (this.replay.filming || room.state === 'LOBBY' || room.state === 'COUNTDOWN') {
        this.replay.stash = [room, myId];
        if (!this.replay.filming) this.replay.stop();
        return;
      }
    }
    const old = this.room;
    this.room = room;
    if (!room) this.replay.reset(true);
    if (!room) {
      this.me = null; this.finished = false;
      for (const r of this.remotes.values()) r.dispose();
      this.remotes.clear(); this.particles.clear();
      this.hide.clear(); this.boss.reset(); this.night.reset(); this.loadMap(0, 0); this.setRule(); this.resetWorld();
      this.input.setEnabled(false); this.freeAll(); this.setTails([]); dressTeam(this.bean, null); this.team.set(null);
      this.bean.hush(); this.bean.emo = null; this.bean.setName(''); this.bean.root.visible = true;
      return;
    }
    this.me = room.players.find((p) => p.id === myId);
    const fresh = !old || old.code !== room.code;
    const stateChanged = fresh || old.state !== room.state || old.round !== room.round
      || (room.state === 'LOBBY' && old.seed !== room.seed && room.ground == null);   // sahip lobide haritayı değiştirdi
    const wasRacer = !fresh && this.me && old.players.find((p) => p.id === myId)?.racer;
    if (stateChanged && (fresh || room.state === 'LOBBY' || room.state === 'COUNTDOWN')) {
      if (room.state === 'COUNTDOWN') this.replay.reset(room.stage === 1);
      if (room.ground != null) this.loadMap(room.ground, 0, null, room.rule); else this.loadMap(room.map, room.seed, room.twist, room.rule);
      this.resetWorld();
      for (const r of this.remotes.values()) r.reset();
      this.respawn(0);
      this.finished = false; this.input.yaw = this.body.ry; this.input.pitch = this.map.camera?.pitch ?? 0.32; this.watch = 0; this.sunk = false;
      this.simT = null; this.freeAll(); this.course.crownTaken = false;
      this.input.setEnabled(true);
    }
    if (room.state === 'LOBBY' && this.panel) this.input.setEnabled(false);
    this.world.live = room.state === 'RACING' || room.state === 'ROUND_END' || room.state === 'FINISHED';
    for (const [i, t] of room.broken) this.world.broken.set(i, t);
    for (const k of room.doors) {
      if (!this.world.openDoors.has(k)) { this.world.openDoors.add(k); this.course.openDoor(...k.split(':'), true); }
    }
    const ids = new Set();
    for (const p of room.players) {
      if (p.id === myId) continue;
      ids.add(p.id);
      if (!this.remotes.has(p.id)) { const r = new Remote(this.scene, p); r.bean.stage = this.stage; this.remotes.set(p.id, r); }
      const r = this.remotes.get(p.id);
      if (p.finish !== null && old?.players.find((q) => q.id === p.id)?.finish === null && r.bean.root.visible) {
        this.celebrate(p, r.pos, 40);
      }
      r.info = p;
      if (!p.racer && r.bean.root.visible) { this.particles.dust(r.pos.x, r.pos.y + 0.6, r.pos.z, 14); r.reset(); }
      dressTeam(r.bean, p.team); r.bean.setMate(p.squad != null && p.squad === this.me.squad ? SQUADS[p.squad].color : null);
      r.bean.setLook(p.look); r.bean.setColor(p.color); r.bean.setRole(p.bot ? 'bot' : p.role); r.bean.setLeague(p.league); r.bean.setName(withClub(p.name, p.club));
    }
    if (room.keep) this.keep = room.keep;
    this.setTails(room.tails); dressTeam(this.bean, this.me.team); this.team.set(room.teams);
    for (const [id, r] of this.remotes) if (!ids.has(id)) { r.dispose(); this.remotes.delete(id); }
    this.bean.setLook((room.state === 'LOBBY' && this.draft) || this.me.look);
    this.bean.setColor(this.me.color); this.bean.setRole(room.state === 'LOBBY' || room.state === 'FINISHED' ? this.me.role : null);   // yarışta kendi rozeti görüşü kapatmasın
    this.bean.root.visible = this.me.racer;
    if (wasRacer && !this.me.racer && this.me.out) this.hooks.onOut(this.me.out);
    if (this.me.finish !== null && !this.finished) {
      this.finished = true;
      this.celebrate(this.me, this.body, 140);
      play('finish'); this.replay.mark(this.map.flying || this.map.keep ? 'crown' : 'finish');
      this.hooks.onFinish(this.me.finish);
    }
    this.setRule(); this.hide.room(room); this.boss.room(room); this.night.room(room); this.duo.room(); this.sounds.room(room, myId);
    // Bitiş çizgisi olmayan haritada kazanan, kutlamasını podyumda yapar
    const won = room.state === 'FINISHED' && old?.state !== 'FINISHED' && !fresh && room.players.find((p) => p.id === room.winner);
    if (won && won.finish === null && won.id === myId && !room.teams) this.replay.mark(room.single ? 'last' : 'champ');
    if (won && won.finish === null && won.look?.party) this.celebrate(won, this.placeOf(won), 60);
  }

  /** Oyuncunun ekrandaki yeri; henüz konumu gelmediyse başlangıç noktası. */
  placeOf(p) {
    if (this.me && p.id === this.me.id) return this.body;
    const r = this.remotes.get(p.id);
    return r?.bean.root.visible ? r.pos : spawnPoint(this.map, 0, p.slot, -1);
  }
  boom(party) { return (i) => { if (!(i % 2)) play(party === 'party_storm' ? 'zap' : 'boom'); }; }
  celebrate(p, at, n) {
    if (!this.particles.party(p.look?.party, at, 'finish', this.boom(p.look?.party))) this.particles.confetti(at.x, at.y + 1.5, at.z, n);
  }
  // ---- Tutma, kuyruk, ifade ----
  beanOf(id) { return this.me && id === this.me.id ? this.bean : this.remotes.get(id)?.bean; }
  /** Beni tutan ya da benim tuttuğum oyuncunun kimliği; yoksa 0. */
  get holder() { for (const [a, b] of this.grips) if (b === this.me?.id) return a; return 0; }
  get holding() { return this.grips.get(this.me?.id) || 0; }
  freeAll() { for (const id of [...this.grips.keys()]) this.onFree({ id }); this.bean.reach = this.bean.held = false; this.grabSent = false; this.hooks.onHeld(false); }
  onGrab({ id, to }) {
    this.grips.set(id, to);
    const a = this.beanOf(id), b = this.beanOf(to), mine = this.me && (id === this.me.id || to === this.me.id);
    if (a) a.reach = true;
    if (b) b.held = true;
    if (this.me && id === this.me.id) this.hooks.onDid?.('grab');
    if (this.me && id === this.me.id) this.replay.touch('drop', to);
    if (mine) { play('grab'); Touch.buzz(25); this.hooks.onHeld(to === this.me.id); }
  }
  onFree({ id }) {
    const to = this.grips.get(id);
    this.grips.delete(id);
    const a = this.beanOf(id), b = this.beanOf(to);
    if (a) a.reach = false;
    if (b) b.held = false;
    if (this.me && to === this.me.id) this.hooks.onHeld(false);
  }
  setTails(ids) {
    this.tails = new Set(ids);
    if (this.me) for (const p of this.room.players) { const b = this.beanOf(p.id), on = this.tails.has(p.id); b?.setTail(on && !this.map.keep && !this.map.bomb); b?.setBomb(on && !!this.map.bomb); }
    else { this.bean.setTail(false); this.bean.setBomb(false); }
  }
  /** Tacı Koru: oyuncunun toplam taşıma süresi (ms). */
  heldOf(id) {
    const K = this.keep, on = this.tails.has(id) && this.room?.state === 'RACING';
    return K ? (K.ms.find((m) => m[0] === id)?.[1] || 0) + (on ? Math.max(0, this.net.now() - K.at) : 0) : 0;
  }
  crownOf(tails) { const [id] = tails, b = id && this.beanOf(id); return b?.root.visible ? b.root.position : null; }
  onTail({ id, to, tails, keep }) {
    if (keep) this.keep = keep;
    this.setTails(tails);
    const r = to === this.me?.id ? this.body : this.remotes.get(to)?.pos;
    if (r) this.particles.dust(r.x, r.y + 0.6, r.z, 14, '#ff8a1f');
    if (to === this.me?.id) { play(this.map.bomb ? 'fake' : 'checkpoint'); if (!this.map.bomb) this.replay.mark(this.map.keep ? 'keep' : 'tail', id); } else if (id === this.me?.id) { play(this.map.bomb ? 'checkpoint' : 'fake'); if (!this.map.bomb) this.shake = 0.25; }
    if (to === this.me?.id || id === this.me?.id) this.hooks.onTail(to === this.me.id);
  }
  /** Bomba Kimde: patlamaya kalan saniye. */
  fuse(t) { const { bomb } = this.map; return (bomb?.at.find((x) => x > t) ?? t + 99) - t; }
  onBombs({ tails }) {
    this.setTails(tails);
    const mine = this.me && tails.includes(this.me.id);
    if (tails.length) { play(mine ? 'fake' : 'tick'); this.hooks.onBomb(mine); }
  }
  onBoom({ ids }) {
    for (const id of ids) { const q = this.room.players.find((x) => x.id === id), p = q && this.placeOf(q); if (p) { this.particles.dust(p.x, p.y + 1, p.z, 26, '#ff8a3a'); this.particles.dust(p.x, p.y + 0.6, p.z, 14, '#4a3f56'); } }
    this.setTails([]);
    if (ids.length) { play('boom'); this.shake = Math.max(this.shake || 0, 0.4); }
  }
  /** Meteor düştü. */
  onImpact(m) {
    const d = Math.hypot(this.camera.position.x - m.x, this.camera.position.z - m.z);
    this.particles.dust(m.x, 0.4, m.z, m.r > 1.5 ? 26 : 16, '#ff8a3a'); this.particles.dust(m.x, 0.2, m.z, 8, '#6b4a55');
    if (d < 26 && !this.replay.on) { play('boom'); this.shake = Math.max(this.shake || 0, 0.28 * (1 - d / 34)); }
  }
  onCrown() { this.course.crownTaken = true; play('enter'); }
  onSay({ k, id, e, m }) {
    const b = this.beanOf(id);
    if (!b || (this.quiet && id !== this.me?.id)) return;
    if (k === 'emote') b.emote(e); else if (PHRASES[m]) { b.say(PHRASES[m]); if (id === this.me.id || b.root.position.distanceTo(this.camera.position) < 25) play('say'); }
  }
  /** Tutmanın hıza etkisi; sunucudaki kuralla aynıdır. */
  grip(b) {
    const rule = GRABS[this.room.grab], h = this.holder, r = h && this.remotes.get(h);
    b.slow = !rule ? 1 : h ? rule.held : this.holding ? rule.hold : 1;
    if (this.team.carrying) b.slow *= EGG_SLOW;
    if (this.map.keep && this.tails.has(this.me.id)) b.slow *= KEEP_SLOW;
    if (this.map.bomb && this.tails.has(this.me.id)) b.slow *= BOMB_FAST;
    if (performance.now() < this.hide.slowUntil && this.hide.seeking) b.slow *= HIDE.MISS_SLOW;
    b.pullX = b.pullZ = 0;
    if (!rule || !r) return;
    const dx = r.pos.x - b.x, dz = r.pos.z - b.z, d = Math.hypot(dx, dz);
    if (d > 1.1) { b.pullX = (dx / d) * rule.pull; b.pullZ = (dz / d) * rule.pull; }
  }

  /** Yetkilinin lobiye girişi (enter) ya da gösterisi (show). */
  onParty({ k, id, party }) {
    const p = this.room?.players.find((q) => q.id === id);
    if (!p) return;
    this.particles.party(party, this.placeOf(p), k, this.boom(party));
    if (k === 'enter') play('enter');
  }

  resetWorld() {
    this.world.openDoors.clear(); this.world.broken.clear(); this.world.live = false;
    this.course.resetDoors();
  }
  respawn(cp = this.cp) {
    this.cp = cp;
    const slot = this.me ? this.me.slot : 2;
    placeBody(this.body, spawnPoint(this.map, cp, slot, this.world.live ? this.clock() : -1));
    this.prev = { x: this.body.x, y: this.body.y, z: this.body.z };
  }

  onTile({ i, t }) { this.world.broken.set(i, t); }
  /** Boş beklediği için zemini açılan oyuncu. */
  onSink(id) {
    const mine = this.me && id === this.me.id, p = mine ? this.body : this.remotes.get(id)?.pos;
    if (!p) return;
    this.particles.dust(p.x, p.y, p.z, 18, '#7a5a3a');
    if (mine) { this.body.ghost = 1.2; this.shake = 0.3; play('door'); }
  }
  get targets() { return [...this.remotes.values()].filter((r) => r.info.racer && r.info.finish === null && r.bean.root.visible); }
  watchNext(d) { this.watch += d; }

  /** Aynı takımda mıyız? */
  mate(r) { const m = this.me; return !!m && ((m.team != null && r.info.team === m.team) || (m.squad != null && r.info.squad === m.squad)); }
  onTeam({ ev, ...view }) { if (!this.room) return; this.team.set(view, ev); }
  snapshot(s) {
    this.team.snapshot(s); this.hide.snapshot(s);
    for (const [id, x, y, z, ry, a] of s.p) if (this.remotes.get(id)?.info.racer) this.remotes.get(id).push(s.t, x, y, z, ry, a);
  }
  onHit(h) {
    if (!this.me?.racer) return;
    knock(this.body, h.x, h.z, h.y, h.s);
    this.shake = 0.25; play('hit'); Touch.buzz(35); if (h.s > 0.4) this.replay.mark('hit');
  }
  onCorrect(p) { placeBody(this.body, p); this.prev = { ...p }; }
  onDoor({ row, idx }) {
    this.world.openDoors.add(row + ':' + idx);
    const el = this.course.openDoor(row, idx);
    const far = Math.abs(el.z - this.body.z);
    if (far < 25) { this.particles.dust(el.x, el.y - 1, el.z, 14); play('door'); }
  }
  onFake({ row, idx }) {
    this.course.shakeDoor(row, idx);
    knock(this.body, this.body.vx * 0.3, -5, 3, 0.22);
    play('fake');
  }
  /** Lobi alanında gol: yalnızca eğlencesine, sayılmaz. */
  onYardGoal({ id, s }) {
    if (!this.map.yard) return;
    const p = this.room?.players.find((q) => q.id === id);
    this.particles.confetti(0, 2.5, s * this.map.field.hl, 60); play('checkpoint');
    this.hooks.onTeam?.({ big: 'Gol!', sub: p ? (id === this.me?.id ? 'Sen attın' : p.name) : '' });
  }
  onPushFx({ id, to }) {
    const r = this.remotes.get(id);
    if (r) r.bean.push();
    const q = this.remotes.get(to);
    if (q && id === this.me?.id) this.hooks.onDid?.('push');
    if (q && this.me && id === this.me.id) { play('hit'); this.replay.touch('shove', to); this.particles.dust(q.pos.x, q.pos.y + 0.7, q.pos.z, 8, '#ffd93d'); }
  }

  /** Süren ayrı modun göstergeleri ya da null. */
  get modeHud() { return this.boss.hud() || this.night.hud(); }
  onGm(d) { this.boss.on_(d); this.night.on_(d); }

  /** Tur zamanı (sn): engellerin tek girdisi. */
  clock() {
    return this.room ? (this.net.now() - this.room.epoch) / 1000 : (performance.now() - this.menuEpoch) / 1000;
  }

  // ---- Simülasyon ----
  simulate(target, dt) {
    if (this.simT === null || Math.abs(target - this.simT) > 0.3) this.simT = target - STEP;
    this.world.gateOpen = !!this.room && (this.room.state === 'RACING' || this.room.state === 'FINISHED'
      || (this.room.state === 'COUNTDOWN' && this.net.now() >= this.room.startAt));
    this.bumpCd -= dt; this.pushCd -= dt; this.doorCd -= dt;
    while (this.simT + STEP <= target) {
      const b = this.body, P = this.prev;
      P.x = b.x; P.y = b.y; P.z = b.z;
      if (this.pilot) Object.assign(this.inp, this.pilot(b, this.simT));
      else { this.input.move(this.inp); this.inp.jump = this.input.takeJump(); this.inp.dive = this.input.takeDive(); this.inp.grab = this.input.grab; }
      if (this.inp.x || this.inp.z || this.inp.jump || this.inp.dive) this.acted = true;
      if (this.inp.x || this.inp.z || this.inp.jump) this.bean.emo = null;
      if (this.hide.live) { this.inp.grab = false; if (this.hide.hiding) this.inp.dive = false; else if (this.hide.wait > 0) this.inp.x = this.inp.z = this.inp.jump = this.inp.dive = 0; }
      this.grip(b); this.boss.step(b, this.simT, this.inp);
      if (this.holder) {
        if (this.inp.jump) { this.net.send('struggle'); this.bean.land(); }
        this.inp.jump = this.inp.dive = false;
      }
      this.simT += STEP;
      stepBody(this.world, b, this.inp, this.simT, STEP, this.events);
      this.collidePlayers(b);
      this.team.step(b);
      for (const e of this.events) this.handle(e);
      this.events.length = 0;
      if (this.room.state === 'RACING') {
        const cp = nextCheckpoint(this.map, this.cp, b);
        if (cp !== this.cp) { this.cp = cp; play('checkpoint'); this.hooks.onCheckpoint(cp, this.map.checkpoints.length); }
      }
      const race = this.room.state === 'RACING' && !this.finished;
      if (race && (b.y < slimeY(this.map, this.simT) - 0.1 || (this.map.oneLife && !this.room.practice && b.y < fallY(this.map, this.cp)) || (this.map.arena && !this.map.respawn && b.y < fallY(this.map, 0, this.simT)))) {
        // Eleme kararı sunucunun: düştüğünü bildir, bekle
        if (!this.sunk) { this.sunk = true; this.replay.mark('fall'); play('fall'); this.sounds.say('aaa', this.me.id, 0.8); this.sendMove(); }
        if (b.y < this.map.killY) { b.y = this.map.killY; b.vy = 0; }
      } else if (b.y < fallY(this.map, this.cp)) {
        // Bitirdikten sonra düşen, bitiş alanına döner
        play('fall'); this.sounds.say('aaa', this.me?.id || 0, 0.8); this.replay.mark('fall');
        this.respawn();
        this.particles.dust(b.x, b.y, b.z, 12);
      }
    }
    const tk = this.hide.live && this.input.grab; if (tk && !this.tauntKey) this.hide.taunt(); this.tauntKey = tk;
    const grab = !!this.inp.grab && !this.finished && !this.hide.live;
    if (grab !== this.grabSent) { this.grabSent = grab; if (grab) { this.acted = true; this.sendMove(); } this.net.send('grab', grab); }
    if (this.input.takePush() && this.pushCd <= 0) {
      if (this.duo.join()) { this.pushCd = 0.5; return; }
      if (this.boss.push()) { this.pushCd = 0.35; return; }
      if (this.hide.push()) { this.pushCd = HIDE.SWAP_MS / 1000; return; }
      if (this.hide.live && this.hide.wait > 0) return;
      this.pushCd = this.hide.live ? HIDE.HIT_MS / 1000 : this.map.push ? 0.45 : 0.9; this.acted = true; this.bean.push(); play('push'); this.sounds.say('hih', this.me.id, 0.8); this.sendMove(); this.net.send('push');
    }
  }

  collidePlayers(b) {
    if (this.finished || b.ghost > 0) return;
    for (const r of this.remotes.values()) {
      if (!r.bean.root.visible || r.info.finish !== null) continue;
      const dx = b.x - r.pos.x, dz = b.z - r.pos.z, d = Math.hypot(dx, dz);
      const near = 0.9 * (this.map.size || 1);
      if (d >= near || Math.abs(b.y - r.pos.y) > HEIGHT * 0.8 * (this.map.size || 1)) continue;
      const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
      const push = (near - d) * 0.35;
      b.x += nx * push; b.z += nz * push;
      const closing = -((b.vx - r.vel.x) * nx + (b.vz - r.vel.z) * nz);
      if (this.grips.get(r.id) === this.me.id || this.holding === r.id || this.mate(r)) continue;
      if (!this.hide.live && !this.boss.live && closing > 5.5 && this.bumpCd <= 0 && b.stun <= 0) {
        this.bumpCd = 0.7;
        // Takla atan biri çarptıysa daha sert sendeletir
        const roll = r.anim === ANIM.TUMBLE || r.anim === ANIM.DIVE;
        knock(b, nx * (roll ? 5.5 : 3.5), nz * (roll ? 5.5 : 3.5), roll ? 3 : 2, roll ? 0.4 : 0.15);
        play('push'); this.sendMove(); this.net.send('bump', r.id);
      }
    }
  }

  handle(e) {
    const b = this.body;
    this.hooks.onDid?.(e.type);
    if (e.type === 'jump') { play('jump'); this.night.jumped(this.simT); if (Math.random() < 0.6) this.sounds.say('hop', this.me?.id || 0, 0.5); this.particles.dust(b.x, b.y, b.z, 5); }
    else if (e.type === 'land') { this.bean.land(); if (e.speed > 7) { play('land'); this.particles.dust(b.x, b.y, b.z, 7); } }
    else if (e.type === 'pad') { play('pad'); this.course.bouncePad(b.z, b.x); this.particles.dust(b.x, b.y, b.z, 14, '#d9ff9c'); }
    else if (e.type === 'dive') { play('dive'); this.particles.dust(b.x, b.y, b.z, 6); }
    else if (e.type === 'hang') play('push');
    else if (e.type === 'bump') { play('pad'); this.course.bump(e.i); this.shake = 0.15; Touch.buzz(20); this.particles.dust(b.x, b.y + 0.5, b.z, 8, '#ffd93d'); }
    else if (e.type === 'hit') { play('hit'); this.sounds.say('of', this.me?.id || 0, 0.9); if (Math.hypot(b.vx, b.vy, b.vz) > 9) this.replay.mark('hit'); Touch.buzz(35); this.shake = 0.35; this.particles.dust(b.x, b.y + 0.7, b.z, 10, '#ffd93d'); }
    else if (e.type === 'door' && this.doorCd <= 0 && this.room.state === 'RACING') {
      this.doorCd = 0.35; this.sendMove(); this.net.send('door', e.row, e.idx);
    }
  }

  get anim() {
    const b = this.body;
    if (b.tumble > 0) return ANIM.TUMBLE;
    if (b.stun > 0) return ANIM.STUN;
    if (b.hang) return ANIM.HANG;
    if (b.dive) return ANIM.DIVE;
    if (!b.grounded && b.coyote <= 0) return ANIM.AIR;
    if (this.grabSent) return ANIM.REACH;
    return this.inp.x || this.inp.z ? ANIM.RUN : ANIM.IDLE;
  }
  sendMove() {
    const b = this.body, r = (v) => Math.round(v * 100) / 100;
    this.net.send('m', [r(b.x), r(b.y), r(b.z), r(b.ry), this.anim + (this.acted ? 8 : 0), ...(this.boss.live || this.night.live ? [Math.round((this.simT ?? 0) * 1000) / 1000] : [])]);
    this.acted = false;
  }

  // ---- Kare ----
  frame() {
    const now = performance.now();
    if (this.probe) { this.last = now; this.probe(now); return; }   // sistem testi çiziyor
    // Kare hızı sınırı (Windows uygulaması): sırası gelmeyen kare çizilmez. Gecikme sonraki kareden düşülür, ortalama tam tutar
    if (this.cap) { const gap = 1000 / this.cap; if (now < this.due - 1.5) return; this.due = this.due + gap < now ? now + gap : this.due + gap; }
    this.meter?.begin(now); this.draw(now); this.meter?.end();
  }
  draw(now) {
    this.frames++;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.quality.frame((now - this.last) / 1000);
    this.snow.update(dt, this.camera.position, this.theme === 'winter' && !calm && !this.quality.plain);
    this.last = now;
    const cm = this.camera.matrixWorld.elements;
    this.sounds.frame(this, now, this.clock(), this.room && (this.me?.racer ? this.body : this.lead?.pos || this.camera.position), { x: cm[0], z: cm[2] });
    if (this.replay.on && this.replay.frame(dt)) { this.replayFrame(dt); return; }
    const t = this.clock();
    let focus = null;

    if (!this.room) {
      this.menuFrame(dt);
    } else {
      const sv = this.net.now();
      for (const r of this.remotes.values()) {
        r.bean.lite(this.quality.lite);
        r.update(sv, dt, this.camera.position, this.quality.plain);
        if (r.bean.root.visible && (r.anim === ANIM.RUN || r.anim === ANIM.AIR)) this.particles.trail(r.info.look?.trail, r.trail, r.pos, dt);
      }
      if (this.me.racer) {
        this.simulate(t, dt);
        const k = Math.max(0, Math.min(1, (t - this.simT) / STEP)), b = this.body, P = this.prev, R = this.bean.root;
        const far = Math.hypot(b.x - P.x, b.y - P.y, b.z - P.z) > 3;
        R.position.set(far ? b.x : lerp(P.x, b.x, k), far ? b.y : lerp(P.y, b.y, k), far ? b.z : lerp(P.z, b.z, k));
        let d = (b.ry - R.rotation.y) % (2 * Math.PI);
        if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
        R.rotation.y += d * (1 - Math.exp(-dt * 16));
        const a = this.anim;
        const fit = this.fitting, run = fit && this.trailNow();
        if (fit) R.rotation.y = this.menuTurnTo(dt, run);
        this.bean.update(dt, run ? ANIM.RUN : a, !!(this.inp.x || this.inp.z));
        if (run) this.menuTrail(run, R.position, dt);
        else if (a === ANIM.RUN || (a === ANIM.AIR && (this.inp.x || this.inp.z))) this.particles.trail(this.me.look?.trail, this.myTrail, R.position, dt);
        if (a === ANIM.RUN && (this.stepDust -= dt) < 0) { this.stepDust = 0.16; this.particles.dust(R.position.x, R.position.y, R.position.z, 1); }
        if (now >= this.sendAt) { this.sendAt = now + NET_TICK_MS - 2; this.sendMove(); }
        focus = R.position;
      } else {
        // İzleyici: en öndekinden başlar, A/D ile oyuncu değiştirir
        let list = this.targets;
        if (!list.includes(this.lead)) this.lead = null;
        if (!list.length) list = [...this.remotes.values()].filter((r) => r.bean.root.visible);
        if (list.length && (!this.lead || this.watch)) {
          const at = list.indexOf(this.lead);
          // Elenen, önce takım arkadaşını izler
          const mates = this.me.squad == null ? [] : list.filter((r) => r.info.squad === this.me.squad);
          this.lead = at < 0 ? (mates.length ? mates : list).reduce((a, r) => (r.pos.z > a.pos.z ? r : a)) : list[(at + this.watch + list.length * 9) % list.length];
        }
        this.watch = 0;
        focus = this.lead ? this.lead.bean.root.position : new THREE.Vector3(0, 0, 0);
        this.hooks.onWatch(this.lead?.info.name || '');
      }
      if (this.fitting) this.shopCamera(this.bean.root.position); else if (this.photo) this.photo.aim(focus, dt); else this.followCamera(focus, dt);
      if (this.course.gate) this.course.gate.visible = !this.world.gateOpen;
      if (now >= this.hudAt) { this.hudAt = now + 150; this.hooks.onHud(this.standings(), this.team.carrying, (this.map.tails || this.map.bomb) && this.me.racer && this.room.state === 'RACING' ? this.tails.has(this.me.id) : null); this.hooks.onCall(this.call(t)); }
    }

    this.hide.frame(dt); this.boss.frame(dt); this.night.frame(dt); this.duo.frame(dt); this.team.frame(dt); this.trial?.frame(t, dt);
    if (this.room) { this.replay.record(t); if (!this.photo) this.replay.poll(); }
    if (this.map.keep) this.course.crownOn = this.crownOf(this.tails);
    if (this.map.bomb && this.room) { const left = this.fuse(t); for (const id of this.tails) this.beanOf(id)?.bomb?.userData.tick(t, left); const k = Math.ceil(left); if (left < 4 && k !== this.beep && this.tails.size) play('tick'); this.beep = k; }
    // Engeller, gövdeyle aynı ara zamanda çizilir
    this.course.update(t - STEP, dt, this.camera.position.z, this.far);
    if (!this.room && this.course.gate) this.course.gate.visible = false;
    this.particles.update(dt);
    this.sky.position.copy(this.camera.position);
    const f = focus || this.bean.root.position;
    this.sun.target.position.set(0, f.y, f.z + 8);
    this.sun.position.set(-14, f.y + 38, f.z - 8);
    this.renderer.render(this.scene, this.camera);
  }

  /** Tekrarın bir karesi: karakterleri ve kamerayı replay.js yerleştirdi. */
  replayFrame(dt) {
    const f = this.bean.root.position;
    this.course.update(this.replay.t, dt * 0.5, this.camera.position.z, this.far);
    if (this.course.gate) this.course.gate.visible = false;
    this.particles.update(dt);
    this.sky.position.copy(this.camera.position);
    this.sun.target.position.set(0, f.y, f.z + 8); this.sun.position.set(-14, f.y + 38, f.z - 8);
    this.renderer.render(this.scene, this.camera);
    this.replay.paint?.(this.renderer.domElement);
  }

  /** Ana ekrandaki karakteri çevirir: 'back' sırtını, 'front' yüzünü gösterir, sayı ekler. */
  turnMenu(v) {
    const T = Math.PI * 2;
    if (typeof v === 'number') this.menuTurn += v; else this.menuTurn = Math.round((this.menuTurn - (v === 'back' ? 2.6 : 0)) / T) * T + (v === 'back' ? 2.6 : 0);
  }
  /** Denenen koşu izi birkaç saniye koşarak gösterilir, sonra karakter durur. */
  runTrail(id) { this.tryTrail = id; this.tryUntil = performance.now() + 4000; }
  trailNow() { if (this.tryTrail && performance.now() > this.tryUntil) this.tryTrail = null; return this.tryTrail; }
  menuTrail(id, p, dt) { this.particles.trail(id, this.myTrail, { x: p.x - 0.25, y: p.y, z: p.z }, dt, { x: -4.5, z: 0.6 }); }
  /** Ana ekranda ve mağazada karakterin baktığı yön; iz denenirken yan döner. */
  menuTurnTo(dt, trail) {
    const k = 1 - Math.exp(-dt * 9);
    this.menuYaw = lerp(this.menuYaw, this.menuTurn, k);
    this.side = lerp(this.side || 0, trail ? 1 : 0, k);
    const sway = calm || Math.abs(this.menuTurn) > 0.1 ? 0 : Math.sin(performance.now() / 1400) * 0.35;
    return this.menuYaw + Math.PI + lerp(sway, -Math.PI * 0.4, this.side);
  }
  /** Hesap pencereleri. Lobide pencere açıkken karakter yürümez. */
  setPanel(id) { const was = this.panel; this.panel = id; if (this.room && !!was !== !!id) this.input.setEnabled(!id); }
  /** Lobide kostüm deneniyor: kamera karakterin önüne geçer. */
  get fitting() { return this.room?.state === 'LOBBY' && (this.panel === 'shop' || this.panel === 'season'); }
  shopCamera(p) {
    const c = this.camera, tall = innerWidth < innerHeight && innerWidth <= 860, x = tall ? 0 : innerWidth <= 860 ? 3 : innerWidth <= 1100 ? 1.7 : 0.65;
    c.position.set(p.x + x, p.y + (tall ? 1.5 : 1.7), p.z - (tall ? 6.6 : 5));
    if (tall && this.panel === 'shop') c.lookAt(p.x, p.y - 1.45, p.z); else c.lookAt(p.x + x, p.y + 1.35, p.z + 6);
    this.look.set(p.x, p.y + 1.3, p.z);
  }
  menuFrame(dt) {
    // Küçük ekranda mağaza açıkken karakter, pencerenin boş bıraktığı yere geçer
    const shop = innerWidth <= 860 && document.body.dataset.panel === 'shop', side = shop && innerWidth > innerHeight, wide = innerWidth > 860 || side;
    const R = this.bean.root;
    R.position.set(side ? -3 : wide ? -1.7 : 0, 0, 0);
    const trail = this.trailNow();
    R.rotation.y = this.menuTurnTo(dt, trail);
    // Mağazada iz denenirken karakter yan dönüp yerinde koşar
    this.bean.update(dt, trail ? ANIM.RUN : ANIM.IDLE);
    if (trail) this.menuTrail(trail, R.position, dt);
    this.camera.position.set(0, wide ? 1.7 : 2.4, wide ? -5 : -6.4);
    this.camera.lookAt(0, wide ? 1.35 : 0.1, 6);
    if (shop && !side) { this.camera.position.set(0, 1.5, -6.6); this.camera.lookAt(0, -1.45, 0); }
    this.cam.copy(this.camera.position);
  }

  followCamera(p, dt) {
    const { yaw, pitch } = this.input, small = this.map.size || 1, dist = (this.map.camera?.dist ?? 7.6) * (small < 1 ? 0.72 : 1), up = 1.3 * small, L = this.look;
    if (L.distanceToSquared(p) > 100) L.set(p.x, p.y + up, p.z);
    const k = 1 - Math.exp(-dt * 20), ky = 1 - Math.exp(-dt * 9);
    L.x = lerp(L.x, p.x, k); L.z = lerp(L.z, p.z, k); L.y = lerp(L.y, p.y + up, ky);
    const c = Math.cos(pitch);
    const want = { x: L.x - Math.sin(yaw) * c * dist, y: L.y + Math.sin(pitch) * dist, z: L.z - Math.cos(yaw) * c * dist };
    const f = Math.max(0.18, raycast(this.world, L, want));
    this.zoom = f < (this.zoom ?? 1) ? f : lerp(this.zoom ?? 1, f, 1 - Math.exp(-dt * 5));
    const z = this.zoom;
    this.camera.position.set(lerp(L.x, want.x, z), lerp(L.y, want.y, z), lerp(L.z, want.z, z));
    this.camera.lookAt(L);
    this.shake = Math.max(0, this.shake - dt);
    if (this.shake > 0 && prefs.shake) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.5;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.5;
    }
  }

  /** Meyve Eşleştirme'de ekranda gösterilecek ipucu. */
  call(t) {
    if (!this.map.calls || this.room.state !== 'RACING') return null;
    const c = this.map.calls.find((k) => t < k.back);
    if (!c) return null;
    return t < c.call ? { memo: c.hide } : { target: c.target, left: Math.max(0, c.drop - t) };
  }

  /** HUD için canlı sıralama. */
  standings() {
    const list = [];
    for (const p of this.room.players) {
      if (!p.racer) continue;
      const mine = p.id === this.me.id;
      const z = mine ? this.body.z : this.remotes.get(p.id)?.pos.z ?? 0;
      list.push({ id: p.id, color: p.color, name: p.name, mine, squad: p.squad, finish: p.finish, z, progress: p.finish !== null ? 1 : this.map.keep ? Math.min(1, this.heldOf(p.id) / (this.map.keep * 1000)) : progressOf(this.map, z) });
    }
    if (this.map.keep) return list.sort((a, b) => b.progress - a.progress);
    list.sort((a, b) => (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.z - a.z);
    return list;
  }
}
