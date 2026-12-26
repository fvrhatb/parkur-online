// Masaüstü arkadaşının hareket kareleri. Uygulama saat yanında beklerken 3B çizmez; oyun açıkken bir kez çizilen bu resim oynar.
import * as THREE from 'three';
import { Bean, ANIM } from './player.js';
import { makePet } from './pets.js';

/** Çizim değişince artar; uygulamadaki resim yenilenir. */
const VERSION = 1;
const CELL = 256, COLS = 8, VIEW = 3.2, FOOT = 0.25, { PI, sin, min } = Math;
/** ad: [kare, saniyede kare, sürekli mi] */
const ACTS = { walk: [10, 14, 1], idle: [6, 3, 1], look: [7, 1, 0], sit: [4, 2, 1], sleep: [4, 1.5, 1], yawn: [8, 6, 0], held: [6, 12, 1], fall: [1, 1, 0], hit: [6, 9, 0], wave: [16, 12, 0], pwalk: [8, 14, 1], pidle: [8, 4, 1] };

export const sheetKey = (color, look) => VERSION + JSON.stringify([color, look?.hat, look?.face, look?.pattern, look?.back, look?.aura, look?.pet].map((x) => x ?? 0));

const eyes = (b, k) => { for (const e of b.face.eyes) e.scale.y = k; };
/** Oturur: ayaklar önde, eller yanda. */
function seat(b, breathe) {
  const [hl, hr] = b.hands, [fl, fr] = b.feet;
  fl.position.set(-0.22, 0.14, 0.46); fr.position.set(0.22, 0.14, 0.46);
  hl.position.set(-0.5, 0.42, 0.12); hr.position.set(0.5, 0.42, 0.12);
  b.tilt.rotation.set(-0.06, 0, 0); b.tilt.position.set(0, -0.04 + breathe * 0.01, 0); b.tilt.scale.set(1, 1 + breathe * 0.012, 1);
}
const poses = {
  walk(b, i) { b.root.rotation.y = PI / 2 - 0.4; if (!i) for (let n = 0; n < 20; n++) b.update(0.0419, ANIM.RUN); b.update(0.0419, ANIM.RUN); },
  idle(b, i) { b.root.rotation.y = 0.25; if (!i) for (let n = 0; n < 12; n++) b.update(0.1, 0); b.update(0.403, 0); },
  look(b, i) { b.root.rotation.y = (i - 3) * 0.36; b.update(0.05, 0); },
  sit(b, i) { b.root.rotation.y = 0.3; b.update(0.1, 0); seat(b, sin(i * PI / 2)); },
  sleep(b, i) { b.root.rotation.y = 0.45; b.update(0.1, 0); seat(b, sin(i * PI / 2)); b.tilt.rotation.set(0.2 + sin(i * PI / 2) * 0.03, 0, 0.14); eyes(b, 0.12); },
  yawn(b, i) {
    b.root.rotation.y = 0.25; b.update(0.1, 0);
    const k = sin(min(1, i / 7) * PI), [hl, hr] = b.hands;
    hl.position.set(-0.52 - 0.12 * k, 0.7 + 0.85 * k, 0.05); hr.position.set(0.52 + 0.12 * k, 0.7 + 0.85 * k, 0.05);
    b.tilt.rotation.set(-0.16 * k, 0, 0.06 * k); b.tilt.scale.set(1 - 0.03 * k, 1 + 0.06 * k, 1); eyes(b, k > 0.3 ? 0.12 : 1);
  },
  held(b, i) {
    b.root.rotation.y = 0.2; b.update(0.1, 0);
    const a = (i / 6) * PI * 2, [hl, hr] = b.hands, [fl, fr] = b.feet;
    hl.position.set(-0.6, 1.2 + sin(a) * 0.25, 0.1); hr.position.set(0.6, 1.2 - sin(a) * 0.25, 0.1);
    fl.position.set(-0.2, 0.02, sin(a) * 0.2); fr.position.set(0.2, 0.02, -sin(a) * 0.2); b.tilt.rotation.set(-0.1, 0, sin(a) * 0.09);
  },
  fall(b) { b.root.rotation.y = 0.3; for (let n = 0; n < 8; n++) b.update(0.05, ANIM.AIR); },
  hit(b, i) { b.root.rotation.y = 0.3; if (!i) for (let n = 0; n < 6; n++) b.update(0.05, ANIM.STUN); b.update(0.045, ANIM.STUN); if (i === 5) b.update(0.12, 0); eyes(b, 0.12); },
  wave(b, i) { b.root.rotation.y = 0.2; if (!i) { b.update(1, 0); b.emote('emo_wave'); for (let n = 0; n < 3; n++) b.update(0.05, 0); } b.update(0.083, 0); },
};

/** Kareleri oyunu dondurmadan çizer. Döndürdüğü: { data: ArrayBuffer (webp), meta } */
export async function drawSheet(color, look) {
  const names = Object.keys(ACTS), acts = {}; let total = 0;
  for (const n of names) { const [count, fps, loop] = ACTS[n]; acts[n] = [total, count, fps, loop]; total += count; }
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(CELL, CELL);
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-VIEW / 2, VIEW / 2, VIEW - FOOT, -FOOT, 0.1, 40);
  cam.position.set(0, 1.1, 12); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const sun = new THREE.DirectionalLight('#fff3d6', 2.2); sun.position.set(-2, 4, 4); sc.add(new THREE.HemisphereLight('#ffffff', '#c9a7e8', 1.9), sun);
  const bean = new Bean(color, '', { ...look, pet: null, plate: null }), pet = makePet(look?.pet); sc.add(bean.root);
  const out = document.createElement('canvas'), g = out.getContext('2d'); out.width = CELL * COLS; out.height = CELL * Math.ceil(total / COLS);
  try {
    let at = 0;
    const put = () => { r.render(sc, cam); g.drawImage(r.domElement, (at % COLS) * CELL, Math.floor(at / COLS) * CELL); at++; };
    for (const n of names) {
      if (n === 'pwalk') { bean.root.visible = false; if (pet) sc.add(pet.group); }
      for (let i = 0; i < ACTS[n][0]; i++) {
        if (n[0] === 'p') { if (pet) petPose(pet, n === 'pwalk', i); else { at++; continue; } } else { bean.blink = 9; poses[n](bean, i); }
        put();
        if (at % 4 === 0 && !document.hidden) await new Promise((ok) => setTimeout(ok, 12));
      }
    }
  } finally { bean.dispose(); pet?.dispose(); r.dispose(); r.forceContextLoss(); }
  const blob = await new Promise((ok) => out.toBlob(ok, 'image/webp', 0.9));
  return { data: await blob.arrayBuffer(), meta: { cell: CELL, cols: COLS, view: VIEW, foot: FOOT, acts, pet: !!pet } };
}
/** Yol arkadaşı kendi başına çizilir; masaüstünde sahibini arkadan izler. */
const lead = { position: new THREE.Vector3(), rotation: { y: 0 } };
function petPose(p, walk, i) {
  const step = (dt) => { if (walk) lead.position.x += 4 * dt; p.update(dt, lead, false); };
  if (!i) { lead.rotation.y = walk ? PI / 2 : 0; p.at = null; for (let n = 0; n < 60; n++) step(0.05); }
  step(walk ? 0.0604 : 0.327);
  const y = p.group.position.y; p.group.position.set(0, y, 0); p.group.rotation.y = walk ? PI / 2 - 0.35 : 0.3;
}
