import * as THREE from 'three';
import { COLORS, RADIUS, HEIGHT } from '/shared/constants.js';
import { applyPattern, drawLabel, driftPattern, handOf, makeAura, makeBack, makeFace, makeHat, LABEL_H } from './cosmetics.js';
import { EMOTE_S, makeBubble, makeTail, makeBomb, poseEmote } from './moves.js';
import { makePet } from './pets.js';
import { SHOWS, Show, tagLift } from './staffemotes.js';

export const ANIM = { IDLE: 0, RUN: 1, AIR: 2, STUN: 3, DIVE: 4, HANG: 5, TUMBLE: 6, REACH: 7 };

const geo = {
  body: new THREE.CapsuleGeometry(RADIUS, HEIGHT - RADIUS * 2, 6, 18),
  limb: new THREE.SphereGeometry(0.15, 12, 10),
  foot: new THREE.SphereGeometry(0.17, 12, 10),
};

/** Fasulye karakter. Ön yüzü +z'ye bakar, orijini ayak hizasıdır. */
let MARK = null;   // takım arkadaşı oku, ortak biçim
let talkTex = null;
function talkMap() {
  if (talkTex) return talkTex;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
  g.fillStyle = '#1c9a52'; g.strokeStyle = '#fff'; g.lineWidth = 8;
  g.beginPath(); g.arc(64, 64, 56, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(28, 52); g.lineTo(44, 52); g.lineTo(64, 34); g.lineTo(64, 94); g.lineTo(44, 76); g.lineTo(28, 76); g.fill();
  g.lineCap = 'round'; for (const r of [16, 32]) { g.beginPath(); g.arc(66, 64, r, -0.85, 0.85); g.stroke(); }
  talkTex = new THREE.CanvasTexture(c); talkTex.colorSpace = THREE.SRGBColorSpace;
  return talkTex;
}

export class Bean {
  constructor(colorIndex, name = '', look = null) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.mat = new THREE.MeshLambertMaterial();
    this.dark = new THREE.MeshLambertMaterial();
    this.palm = new THREE.MeshLambertMaterial();
    const mesh = (g, m, x, y, z) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.tilt.add(o);
      return o;
    };
    this.main = mesh(geo.body, this.mat, 0, HEIGHT / 2, 0);
    this.hands = [mesh(geo.limb, this.dark, -0.52, 0.72, 0), mesh(geo.limb, this.dark, 0.52, 0.72, 0)];
    this.feet = [mesh(geo.foot, this.dark, -0.2, 0.1, 0), mesh(geo.foot, this.dark, 0.2, 0.1, 0)];
    this.colorIndex = colorIndex;
    this.setLook(look);
    this.setColor(colorIndex);
    this.time = Math.random() * 9; this.run = 0;
    this.size = 1; this.foggy = false;
    this.phase = 0; this.squash = 0; this.pushT = 0; this.blink = 2;
    this.reach = false;            // birini tutuyor: kollar önde
    this.held = false;             // tutuluyor: kollar havada çırpınır
    this.stage = null; this.show = null; // özel ifade: oyunun efekt kapısı ve süren gösteri
    this.emo = null; this.emoT = 0; this.spin = 0; this.sayT = 0;
    this.setName(name);
  }

  setColor(i) {
    this.colorIndex = i;
    const limb = applyPattern(this.mat, this.look?.pattern, COLORS[i] || COLORS[0]);
    if (limb) this.dark.color.set(limb); else this.dark.color.copy(this.mat.color).multiplyScalar(0.72);
    const hand = handOf(this.look?.pattern);
    if (hand) this.palm.color.set(hand);
    for (const h of this.hands) h.material = hand ? this.palm : this.dark;
  }

  /** look: yuva -> kozmetik kimliği ya da null. İz ve kutlamayı oyun çizer. */
  setLook(look) {
    const L = look || {}, old = this.look || {};
    this.look = L;
    if (L.hat !== old.hat || !this.face) {
      this.hat?.removeFromParent();
      this.hat = makeHat(L.hat);
      if (this.hat) this.tilt.add(this.hat);
    }
    if (L.face !== old.face || !this.face) {
      this.face?.group.removeFromParent();
      this.face = makeFace(L.face);
      this.tilt.add(this.face.group);
    }
    if (L.back !== old.back) {
      this.back?.removeFromParent(); this.grip?.removeFromParent();
      this.back = makeBack(L.back);
      if (this.back) this.tilt.add(this.back);
      // Elde taşınan parça sağ eli izler
      this.grip = this.back?.userData.grip || null;
      if (this.grip) { this.grip.visible = !this.show; this.hands[1].add(this.grip); }
    }
    if (L.aura !== old.aura) {
      this.aura?.removeFromParent();
      this.aura = makeAura(L.aura);
      if (this.aura) this.root.add(this.aura);
    }
    if (L.pet !== old.pet) {
      this.pet?.dispose();
      this.pet = makePet(L.pet);
      if (this.pet) { this.pet.lite(!!this.light); this.root.add(this.pet.group); }
    }
    this.ticks = [this.hat, this.face.group, this.back, this.aura].map((g) => g?.userData.tick).filter(Boolean);
    if (L.pattern !== old.pattern) this.setColor(this.colorIndex);
    if (L.plate !== old.plate) this.redrawName();
    if (this.label) this.label.position.y = this.labelY;
    if (this.light) { this.light = false; this.lite(true); }
  }
  /** Hafif çizim: yalnızca gövdenin gölgesi düşer. */
  lite(on) {
    if (!!this.light === on) return;
    this.light = on; this.pet?.lite(on);
    for (const o of this.tilt.children) if (o !== this.main) o.traverse((m) => {
      if (!m.isMesh) return;
      m.userData.shade ??= m.castShadow;
      m.castShadow = !on && m.userData.shade;
    });
  }

  get labelY() { return !this.hat ? 2.05 : this.look.hat === 'hat_founder' ? 2.75 : 2.45; }
  redrawName() { if (this.name) { const n = this.name; this.setName(''); this.setName(n); } }
  /** İsmin üstündeki yetki rozeti; yalnızca sunucunun bildirdiği rolle çizilir. */
  setRole(role = null) {
    if ((this.role || null) === role) return;
    this.role = role; this.redrawName();
  }

  /** Dereceli basamağı; isim etiketinde kalkan olarak görünür. */
  setLeague(rank = null) {
    if ((this.league ?? null) === rank) return;
    this.league = rank; this.redrawName();
  }

  /** Özel kurala göre boy (Minikler) ve sisin içinde kaybolan isim. */
  setRule(size = 1, foggy = false) {
    if (this.size === size && this.foggy === foggy) return;
    this.size = size; this.foggy = foggy; this.root.scale.setScalar(size); this.redrawName();
  }

  /** Takım arkadaşının başındaki ok; duvarın arkasından da görünür. */
  setMate(color = null) {
    if ((this.mateC || null) === color) return;
    this.mateC = color;
    if (this.mark) { this.root.remove(this.mark); this.mark.material.dispose(); this.mark = null; }
    if (!color) return;
    this.mark = new THREE.Mesh(MARK ||= new THREE.ConeGeometry(0.2, 0.34, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, fog: false }));
    this.mark.renderOrder = 5; this.root.add(this.mark);
  }

  setName(name) {
    if (this.name === name) return;
    this.name = name;
    if (this.label) { this.root.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); this.label = null; }
    if (!name) return;
    const cv = document.createElement('canvas');
    drawLabel(cv, name, this.look?.plate, this.role, this.league ?? null);
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    // Rozet eklenince isim aynı yerde kalır, etiket yukarı uzar
    const k = this.size < 1 ? 0.75 / this.size : 1;   // küçülen karakterin ismi okunur kalsın
    this.label.scale.set(2.6 * k, ((0.49 * cv.height) / LABEL_H) * k, 1); this.label.material.fog = !!this.foggy;
    this.label.center.set(0.5, LABEL_H / 2 / cv.height);
    this.label.position.y = this.labelY;
    this.root.add(this.label);
  }

  /** Sesli sohbette konuşurken başının üstünde duran simge. */
  setTalk(on) {
    if (on === !!this.talkIcon) return;
    if (!on) { this.talkIcon.removeFromParent(); this.talkIcon.material.dispose(); this.talkIcon = null; return; }
    this.talkIcon = new THREE.Sprite(new THREE.SpriteMaterial({ map: talkMap(), transparent: true, depthWrite: false, fog: false }));
    const k = this.size < 1 ? 0.75 / this.size : 1;
    this.talkIcon.scale.setScalar(0.62 * k); this.talkIcon.center.set(0.5, 0); this.root.add(this.talkIcon); this.placeTalk();
  }
  placeTalk() { this.talkIcon.position.y = this.labelY + (this.role || this.league ? 0.75 : 0.35) + (this.bubble ? 0.75 : 0); }

  land() { this.squash = 0.28; }
  push() { this.pushT = 0.3; }
  emote(id) {
    this.endShow(); this.emo = id; this.emoT = 0; this.duo = undefined;
    if (SHOWS[id]) { this.show = new Show(id, this.root, this.stage); if (this.grip) this.grip.visible = false; }
  }
  /** Özel ifadenin sahnesini kaldırır; tam dönüşler geri sarılmasın diye açı sadeleşir. */
  endShow() {
    if (!this.show) return;
    this.show.dispose(); this.show = null;
    if (this.grip) this.grip.visible = true;
    this.tilt.rotation.y = Math.atan2(Math.sin(this.tilt.rotation.y), Math.cos(this.tilt.rotation.y));
    if (this.label) this.label.position.y = this.labelY;
  }
  say(text) {
    this.hush();
    this.bubble = makeBubble(text); this.sayT = 2.6;
    this.root.add(this.bubble);
  }
  hush() { if (this.bubble) { this.bubble.removeFromParent(); this.bubble.material.map.dispose(); this.bubble.material.dispose(); this.bubble = null; } }
  /** Bomba: başın üstünde durur, süre azaldıkça hızlı yanıp söner. left: kalan saniye. */
  setBomb(on) {
    if (!!this.bomb === on) return;
    if (on) { this.bomb = makeBomb(); this.root.add(this.bomb); } else { this.bomb.removeFromParent(); this.bomb = null; }
  }
  setTail(on) {
    if (!!this.tail === on) return;
    if (on) { this.tail = makeTail(); this.tilt.add(this.tail); } else { this.tail.removeFromParent(); this.tail = null; }
  }

  /** moving: REACH duruşunda bacaklar koşsun mu. */
  update(dt, anim, moving = false) {
    const reach = this.reach || anim === ANIM.REACH;
    if (anim === ANIM.REACH) anim = moving ? ANIM.RUN : ANIM.IDLE;
    if (this.talkIcon) this.placeTalk();
    if (this.bubble) {
      this.sayT -= dt;
      this.bubble.position.y = this.labelY + (this.role ? 0.75 : 0.35);
      this.bubble.material.opacity = Math.min(1, this.sayT * 4);
      if (this.sayT <= 0) this.hush();
    }
    this.tail?.userData.tick(this.time, this.run);
    this.squash = Math.max(0, this.squash - dt * 1.8);
    this.pushT = Math.max(0, this.pushT - dt);
    this.blink -= dt;
    if (this.blink < 0) this.blink = 1.5 + Math.random() * 3;
    for (const e of this.face.eyes) e.scale.y = this.blink < 0.1 ? 0.2 : this.face.open;

    this.pet?.update(dt, this.root, !!this.emo);
    this.time += dt;
    this.run += ((anim === ANIM.RUN || anim === ANIM.AIR ? 1 : 0) - this.run) * Math.min(1, dt * 8);
    for (const f of this.ticks) f(this.time, this.run);
    driftPattern(this.look.pattern, performance.now() / 1000);

    const T = this.tilt, [hl, hr] = this.hands, [fl, fr] = this.feet;
    let lean = 0, roll = 0, bob = 0, stretch = 0, turn = 0, spin = 0, low = 0;
    if (this.emo && (anim !== ANIM.IDLE || this.held || reach || (this.emoT += dt) > EMOTE_S[this.emo])) this.emo = null;
    if (this.show && !this.emo) this.endShow();
    if (anim === ANIM.RUN) {
      this.phase += dt * 15;
      const s = Math.sin(this.phase);
      fl.position.set(-0.2, 0.1 + Math.max(0, s) * 0.18, Math.cos(this.phase) * 0.28);
      fr.position.set(0.2, 0.1 + Math.max(0, -s) * 0.18, -Math.cos(this.phase) * 0.28);
      hl.position.set(-0.52, 0.75, -Math.cos(this.phase) * 0.28);
      hr.position.set(0.52, 0.75, Math.cos(this.phase) * 0.28);
      lean = 0.16; roll = s * 0.07; bob = Math.abs(s) * 0.05;
    } else if (anim === ANIM.AIR) {
      fl.position.set(-0.2, 0.05, -0.12); fr.position.set(0.2, 0.05, 0.1);
      hl.position.set(-0.55, 1.15, 0.05); hr.position.set(0.55, 1.15, 0.05);
      stretch = 0.06;
    } else if (anim === ANIM.DIVE) {
      lean = 1.3; low = 0.26; stretch = 0.08;
      hl.position.set(-0.32, 1.62, 0.02); hr.position.set(0.32, 1.62, 0.02);
      fl.position.set(-0.22, 0, -0.08); fr.position.set(0.22, 0, -0.08);
    } else if (anim === ANIM.HANG) {
      lean = 0.1; hl.position.set(-0.3, 1.5, 0.42); hr.position.set(0.3, 1.5, 0.42);
      fl.position.set(-0.2, 0, -0.1); fr.position.set(0.2, 0.05, 0.05);
    } else if (anim === ANIM.TUMBLE) {
      this.phase += dt * 11; spin = -this.phase; low = 0.15;
      hl.position.set(-0.62, 1.05, 0.15); hr.position.set(0.62, 0.6, 0.2);
      fl.position.set(-0.28, 0.05, 0.3); fr.position.set(0.28, 0.1, -0.2);
    } else if (this.emo) {
      const P = poseEmote(this.emo, this.emoT, this.hands, this.feet, this.duo);
      ({ lean, roll, bob, turn, spin } = P);
      if (this.show) { this.show.update(this.emoT); if (this.label) this.label.position.y = this.labelY + Math.max(0, bob) + tagLift(this.emo, this.emoT); }
    } else if (anim === ANIM.STUN) {
      this.phase += dt * 22;
      lean = -0.75; roll = Math.sin(this.phase) * 0.25;
      hl.position.set(-0.6, 1.1, 0.1); hr.position.set(0.6, 1.1, 0.1);
      fl.position.set(-0.25, 0.1, 0.25); fr.position.set(0.25, 0.1, 0.25);
    } else {
      this.phase += dt * 2.6;
      bob = Math.sin(this.phase) * 0.015;
      fl.position.set(-0.2, 0.1, 0.03); fr.position.set(0.2, 0.1, 0.03);
      hl.position.set(-0.52, 0.7, 0.02); hr.position.set(0.52, 0.7, 0.02);
    }
    if (this.pushT > 0) {
      hl.position.set(-0.25, 0.85, 0.62); hr.position.set(0.25, 0.85, 0.62);
      lean = 0.3;
    } else if (this.held) {
      const w = performance.now() / 45;
      hl.position.set(-0.6, 1.2 + Math.sin(w) * 0.25, 0.1); hr.position.set(0.6, 1.2 - Math.sin(w) * 0.25, 0.1);
      lean = -0.22;
    } else if (reach) { hl.position.set(-0.24, 0.85, 0.72); hr.position.set(0.24, 0.85, 0.72); lean += 0.12; }
    const k = 1 - Math.exp(-dt * 14);
    this.lean = (this.lean || 0) + (lean - (this.lean || 0)) * k;
    this.low = (this.low || 0) + (low - (this.low || 0)) * k;
    T.rotation.z += (roll - T.rotation.z) * k;
    T.rotation.y += (turn - T.rotation.y) * k;
    // Takla gövde merkezinde, eğilme ayak ucunda döner; dalışta gövde yere yatar
    const flat = Math.max(0, (this.lean - 0.4) / 1.02), mid = HEIGHT / 2;
    T.rotation.x = this.lean + spin;
    T.position.y = bob - this.low + (spin ? mid - mid * Math.cos(spin) : flat * mid * (1 - Math.cos(this.lean)));
    T.position.z = spin ? -mid * Math.sin(spin) : -flat * mid * Math.sin(this.lean);
    const sy = 1 - this.squash + stretch;
    T.scale.set(1 + this.squash * 0.5, sy, 1 + this.squash * 0.5);
    if (this.mark) { const w = performance.now() / 1000; this.mark.position.y = this.labelY + (this.role ? 0.85 : 0.5) + Math.sin(w * 3) * 0.05; this.mark.rotation.y = w; }
  }

  dispose() {
    this.setTalk(false); this.setName(''); this.setMate(null); this.hush(); this.endShow();
    this.mat.dispose(); this.dark.dispose(); this.palm.dispose();
    this.root.removeFromParent();
  }
}
