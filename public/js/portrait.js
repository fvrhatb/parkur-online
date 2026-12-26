// Parça, karakter ve oyuncu resimleri. Oyundaki mağaza ile yönetim paneli ortak kullanır.
import * as THREE from 'three';
import { ITEM, EMOTES, STAFF_EMOTES, SETS, DUO, duoGap } from '/shared/cosmetics.js';
import { Bean } from './player.js';
import { drawLabel } from './cosmetics.js';
import { partyThumb, trailThumb } from './effects.js';
import { EMOTE_S } from './moves.js';

/** Sahneli ifadelerin küçük resmi: an, bakış yüksekliği, uzaklık. */
const SCENES = { emo_throne: [0.95, 1.75, 8.2], emo_dragon: [2, 1.75, 7.6], emo_meteor: [2.32, 0.9, 7], emo_storm: [2.95, 2.4, 10.6], emo_zerog: [1.6, 1.6, 9], emo_dome: [2, 1.2, 9.6], emo_gavel: [2.12, 1.9, 9], emo_boss: [3.2, 2.05, 10], emo_cash: [2.1, 1.35, 7.4], emo_tantrum: [2.2, 1.8, 8.4], emo_spell: [1.7, 1.2, 6], emo_salute: [0.8, 1.15, 5], emo_buy: [2.2, 1.35, 7.6], emo_per: [2.6, 1.25, 7], emo_kor: [2.6, 1.1, 6], emo_nin: [2.3, 1, 5], emo_din: [2.1, 1.9, 7.6], emo_sov: [2.4, 1.6, 7], emo_asc: [1.2, 1.2, 5.4], emo_rob: [2.6, 1.3, 5.8], emo_ajan: [3.4, 1.8, 7.6], emo_serif: [3.2, 1.9, 8] };

/** Resim çizmek için geçici sahne kurar; iş bitince close() çağrılmalı. */
function open3d(color, size = 150) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(size, size);
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  const sun = new THREE.DirectionalLight('#fff3d6', 2.2); sun.position.set(-2, 4, 4);
  sc.add(new THREE.HemisphereLight('#ffffff', '#c9a7e8', 1.9), sun);
  const bean = new Bean(color); sc.add(bean.root);
  return { r, sc, cam, bean, close: () => { bean.dispose(); r.dispose(); r.forceContextLoss(); } };
}
/** Ortak kutlama iki karakterle, en belirgin anında çizilir. */
const DUO_AT = { duo_five: 0.64, duo_dance: 1.45, duo_hug: 1.3, duo_rps: 2.1, duo_selfie: 1, duo_lift: 1.6 };
function drawDuo({ r, sc, cam, bean }, id) {
  const pal = new Bean(5), t = DUO_AT[id], g = duoGap(id) / 2, front = id === 'duo_lift' || id === 'duo_selfie'; sc.add(pal.root);
  [bean, pal].forEach((b, side) => {
    b.setLook({}); b.root.position.set(side ? g : -g, id === 'duo_lift' && side ? 1.3 : 0, 0); b.root.rotation.y = front ? 0 : side ? -PI / 2 + 0.45 : PI / 2 - 0.45;
    b.emote(id); b.duo = { side, win: 0 }; b.emoT = t; b.update(0.4, 0); b.emoT = t; b.update(0.001, 0);
  });
  const y = id === 'duo_lift' ? 1.45 : 0.95;
  cam.position.set(0, y + 0.5, id === 'duo_lift' ? 7.2 : 5.9); cam.lookAt(0, y, 0); r.render(sc, cam);
  const url = r.domElement.toDataURL();
  pal.root.removeFromParent(); pal.dispose(); bean.emo = null; bean.duo = undefined; bean.root.position.set(0, 0, 0);
  return url;
}
const { PI } = Math;
/** Parçayı, ifadeyi ya da karakter paketini çizip resim adresi döndürür. */
function drawItem({ r, sc, cam, bean }, id, name) {
  const set = SETS.find((s) => s.id === id);
  if (set) {
    bean.hush(); bean.emo = null; bean.lean = 0; bean.tilt.rotation.set(0, 0, 0);
    bean.setLook({ ...set.look, plate: null }); bean.root.rotation.y = 0.3; bean.update(0.05, 0);
    cam.position.set(0, 1.35, 4.6); cam.lookAt(0, 0.92, 0); r.render(sc, cam);
    return r.domElement.toDataURL();
  }
  if (DUO[id]) { bean.hush(); bean.lean = 0; bean.tilt.rotation.set(0, 0, 0); return drawDuo({ r, sc, cam, bean }, id); }
  const it = ITEM[id] || EMOTES.find((e) => e.id === id) || STAFF_EMOTES.find((e) => e.id === id), staff = !!it.rank;
  if (it.slot === 'trail') return trailThumb(id);
  if (it.slot === 'party') return partyThumb(id);
  if (it.slot === 'plate') { const cv = document.createElement('canvas'); drawLabel(cv, name, id); return cv.toDataURL(); }
  bean.hush(); bean.emo = null; bean.lean = 0; bean.tilt.rotation.set(0, 0, 0);
  if (it.slot === 'pet') {
    // Yol arkadaşı tek başına çizilir
    bean.setLook({ pet: id }); bean.root.rotation.y = 0; bean.update(0.05, 0);
    bean.tilt.visible = false; bean.pet.rest(0, 0, -0.45);
    const y = 0.45 + (bean.pet.def.air || 0) * 0.9;
    cam.position.set(0, y + 0.45, 2.5); cam.lookAt(0, y, 0); r.render(sc, cam);
    bean.tilt.visible = true;
    return r.domElement.toDataURL();
  }
  if (it.slot && it.slot !== 'emote') {
    const [y, d] = { hat: staff ? [1.62, 3.9] : [1.5, 3.4], pattern: [0.8, 4.2], face: [1.05, 2.6], back: [0.85, 4.4], aura: [0.8, 4.8] }[it.slot];
    bean.setLook({ [it.slot]: id });
    bean.root.rotation.y = it.slot === 'back' ? Math.PI * 0.86 : 0;
    bean.update(0.05, 0);
    cam.position.set(it.slot === 'pattern' ? 1.4 : 0.7, y + 0.35, d); cam.lookAt(0, y, 0);
  } else if (SCENES[id]) {
    // Özel ifadeler sahnesiyle birlikte, en gösterişli anında çizilir
    const [t, y, d] = SCENES[id];
    bean.setLook({}); bean.root.rotation.y = id === 'emo_gavel' ? 1 : 0.35;
    bean.emote(id); bean.emoT = t; bean.update(0.4, 0); bean.emoT = t; bean.update(0.001, 0);
    cam.position.set(0, y + d * 0.2, d); cam.lookAt(0, y, 0);
  } else {
    bean.setLook({}); bean.root.rotation.y = 0.35;
    bean.emote(id); bean.emoT = EMOTE_S[id] * { emo_flip: 0.3, emo_dance: 0.09 }[id] || 0.5;
    bean.update(0.001, 0); bean.update(0.4, 0);
    cam.position.set(0.7, 1.35, 4.9); cam.lookAt(0, id === 'emo_flip' ? 1.2 : 0.85, 0);
  }
  r.render(sc, cam);
  return r.domElement.toDataURL();
}

/** Resimleri sırayla çizer ve saklar. color(): karakterin rengi, name(): isim plakasındaki ad. */
export class Pics {
  constructor({ color, name }) { Object.assign(this, { color, name, pics: new Map(), jobs: [], outfits: new Map() }); }
  /** Parça resmini img'ye koyar. Eksik resimler oyunu dondurmasın diye karelere bölünerek çizilir. */
  pic(img, id) {
    const key = this.color() + '|' + this.name();
    if (this.key !== key) { this.key = key; this.pics = new Map(); }
    const pics = this.pics, have = pics.get(id);
    if (have) { img.src = have; return; }
    this.jobs.push({ img, id, pics });
    if (this.drawing) return;
    this.drawing = true;
    const work = () => {
      const end = performance.now() + 7;
      try {
        while (this.jobs.length && performance.now() < end) {
          const { img: to, id: what, pics: box } = this.jobs.shift();
          if (box !== this.pics || !to.isConnected) continue;       // sekme değişti
          if (!box.has(what)) { this.booth ||= open3d(this.color()); this.booth.bean.setColor(this.color()); box.set(what, drawItem(this.booth, what, this.name())); }
          to.src = box.get(what);
        }
      } catch (e) { console.error(e); this.jobs = []; }
      if (this.jobs.length) { requestAnimationFrame(work); return; }
      this.booth?.close(); this.booth = null; this.drawing = false;
    };
    requestAnimationFrame(work);
  }
  /** Giyinmiş karakterin resmi. o: { color, look } */
  outfit(o) {
    const key = JSON.stringify([o.color, o.look]);
    if (!this.outfits.has(key)) {
      const { r, sc, cam, bean, close } = open3d(o.color);
      bean.setLook(o.look); bean.root.rotation.y = 0.35; bean.update(0.05, 0);
      cam.position.set(0, 1.35, 5.2); cam.lookAt(0, 1, 0); r.render(sc, cam);
      this.outfits.set(key, r.domElement.toDataURL()); close();
    }
    return this.outfits.get(key);
  }
}

/** Kendi kendine dönen canlı karakter; sayfadan çıkınca kapanır. Sürükleyince elle döner. */
export function standee(canvas, { color, look, name = '', role = null }) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  const sun = new THREE.DirectionalLight('#fff3d6', 2.2); sun.position.set(-2, 4, 4);
  sc.add(new THREE.HemisphereLight('#ffffff', '#c9a7e8', 1.9), sun);
  const bean = new Bean(color, name, look); if (role) bean.setRole(role); sc.add(bean.root);
  let a = 0.35, last = performance.now(), drag = null, w = 0, h = 0;
  canvas.addEventListener('pointerdown', (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (drag !== null) { a += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { drag = null; });
  const frame = (now) => {
    if (!canvas.isConnected) { bean.dispose(); r.dispose(); r.forceContextLoss(); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) {
      w = canvas.clientWidth; h = canvas.clientHeight;
      if (w && h) { r.setPixelRatio(Math.min(2, devicePixelRatio)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    }
    if (drag === null && !calm) a += dt * 0.5;
    bean.root.rotation.y = a; bean.update(dt, 0);
    cam.position.set(0, 1.7, 7.2); cam.lookAt(0, 1.3, 0);
    if (w && h) r.render(sc, cam);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return { emote: (id) => bean.emote(id) };
}
