// Karakterin ek duruşları: ifadeler, kuyruk ve konuşma baloncuğu.
import * as THREE from 'three';
import { SHOWS, poseShow } from './staffemotes.js';
import { DUO_S, DUO_WAIT, DUO_ALONE, poseDuo } from './duo.js';

const { sin, cos, abs, min, max, PI } = Math;
/** İfadelerin süresi (sn). */
export const EMOTE_S = { ...DUO_S, ...Object.fromEntries(Object.keys(DUO_S).flatMap((k) => [[k + '_bekle', DUO_WAIT + 2], [k + '_yalniz', DUO_ALONE]])), emo_wave: 1.8, emo_clap: 1.8, emo_laugh: 2, emo_dance: 3.2, emo_robot: 3.4, emo_flip: 1, emo_sleep: 4, emo_taunt: 2, emo_moonwalk: 3.4, emo_launch: 2.4, emo_bow: 2.2, emo_spin: 2.4, emo_pushup: 3.4, ...Object.fromEntries(Object.entries(SHOWS).map(([id, d]) => [id, d.s])) };

/**
 * Bir ifadenin t. saniyedeki duruşu. hands/feet: [sol, sağ] kürelerin yerleri.
 * Döndürdüğü: { lean, roll, bob, turn, spin }; spin gövde merkezinde tam dönüştür.
 */
export function poseEmote(id, t, [hl, hr], [fl, fr], duo) {
  const P = { lean: 0, roll: 0, bob: 0, turn: 0, spin: 0 };
  if (SHOWS[id]) return poseShow(id, t, [hl, hr], [fl, fr], P);
  fl.position.set(-0.2, 0.1, 0.03); fr.position.set(0.2, 0.1, 0.03);
  hl.position.set(-0.52, 0.7, 0.02); hr.position.set(0.52, 0.7, 0.02);
  if (id.startsWith('duo_')) return poseDuo(id, t, [hl, hr], [fl, fr], P, duo);
  if (id === 'emo_wave') { hr.position.set(0.62 + sin(t * 13) * 0.16, 1.45, 0.1); P.roll = -0.08; }
  else if (id === 'emo_clap') { const k = 0.1 + abs(sin(t * 12)) * 0.3; hl.position.set(-k, 0.95, 0.55); hr.position.set(k, 0.95, 0.55); P.bob = abs(sin(t * 12)) * 0.05; }
  else if (id === 'emo_laugh') { const s = abs(sin(t * 14)); hl.position.set(-0.28, 0.6, 0.45); hr.position.set(0.28, 0.6, 0.45); P.lean = -0.25 + s * 0.12; P.bob = s * 0.06; }
  else if (id === 'emo_dance') {
    const s = sin(t * 8), c = cos(t * 8);
    P.roll = s * 0.22; P.turn = s * 0.5; P.bob = abs(c) * 0.14;
    hl.position.set(-0.5, 0.95 + s * 0.42, 0.25); hr.position.set(0.5, 0.95 - s * 0.42, 0.25);
    fl.position.y = 0.1 + Math.max(0, s) * 0.2; fr.position.y = 0.1 + Math.max(0, -s) * 0.2;
  } else if (id === 'emo_robot') {
    const k = Math.floor(t * 3.2), a = k % 2 ? 1 : -1;
    P.turn = [0, 0.5, 0, -0.5][k % 4]; P.roll = a * 0.08;
    hl.position.set(-0.56, a > 0 ? 1.25 : 0.55, 0.28); hr.position.set(0.56, a > 0 ? 0.55 : 1.25, 0.28);
  } else if (id === 'emo_flip') {
    const u = min(1, t / 0.75), up = 4 * u * (1 - u);
    P.bob = up * 1.1; P.spin = -2 * PI * u;
    if (up > 0.05) { hl.position.set(-0.45, 0.55, 0.3); hr.position.set(0.45, 0.55, 0.3); fl.position.set(-0.2, 0.2, 0.25); fr.position.set(0.2, 0.2, 0.25); }
  } else if (id === 'emo_sleep') {
    P.lean = 0.28 + sin(t * 2.2) * 0.08; P.roll = 0.16; P.bob = sin(t * 2.2) * 0.03;
    hl.position.set(-0.3, 0.55, 0.42); hr.position.set(0.3, 0.55, 0.42);
  } else if (id === 'emo_taunt') {
    const s = abs(sin(t * 7)); P.lean = -0.16; P.turn = -0.35;
    hl.position.set(-0.55, 0.62, -0.05); hr.position.set(0.4, 0.95 + s * 0.2, 0.62 - s * 0.24);
  }
  else if (id === 'emo_moonwalk') {
    // Yan dönüp olduğu yerde geriye kayan ayaklar
    const u = (t * 1.6) % 2, a = u < 1 ? u : 2 - u, k = sin(t * 5);
    P.turn = 1.35 * min(1, t * 4) * min(1, max(0, (3.4 - t) * 4)); P.lean = -0.1; P.bob = abs(k) * 0.03;
    fl.position.set(-0.2, 0.1 + (u < 1 ? 0 : 0.1), 0.32 - a * 0.6); fr.position.set(0.2, 0.1 + (u < 1 ? 0.1 : 0), -0.28 + a * 0.6);
    hl.position.set(-0.5, 0.75, k * 0.28); hr.position.set(0.5, 0.75, -k * 0.28);
  } else if (id === 'emo_bow') {
    // Tek kolunu açıp eğilir, bir an bekler, doğrulur
    const k = min(1, t * 2.6) * min(1, max(0, (2.2 - t) * 2.6));
    P.lean = 0.62 * k; P.turn = 0.15 * k;
    hl.position.set(-0.52 - 0.08 * k, 0.7 + 0.2 * k, 0.02 - 0.16 * k); hr.position.set(0.52 - 0.36 * k, 0.7 - 0.02 * k, 0.02 + 0.5 * k);
    fr.position.z = 0.03 - 0.22 * k;
  } else if (id === 'emo_spin') {
    // Hızlanıp yavaşlayan dört tur, sonunda kollar havada
    const u = min(1, t / 1.8), e = u * u * (3 - 2 * u), end = max(0, t - 1.8);
    P.turn = e * 8 * PI; P.bob = sin(u * PI) * 0.28; P.roll = sin(t * 9) * 0.05 * (1 - u);
    const w = 0.55 + sin(u * PI) * 0.2, h = end ? 1.4 : 0.95;
    hl.position.set(-w, h, 0); hr.position.set(w, h, 0);
    if (P.bob > 0.05) { fl.position.set(-0.1, 0.06, 0); fr.position.set(0.14, 0.24, 0.05); }
  } else if (id === 'emo_pushup') {
    // Yüzüstü iner, üç şınav çeker, kalkar
    const k = min(1, t * 3) * min(1, max(0, (3.4 - t) * 3)), up = 0.12 + 0.3 * (0.5 - 0.5 * cos(max(0, t - 0.4) * 6.8));
    P.lean = 1.45 * k; P.bob = (up - 0.26) * k;   // yatınca gövdeyi oyuncu çizimi kaldırır
    const z = 0.36 + up;
    hl.position.set(-0.52 + 0.02 * k, 0.7 + 0.42 * k, 0.02 + z * k); hr.position.set(0.52 - 0.02 * k, 0.7 + 0.42 * k, 0.02 + z * k);
    fl.position.z = fr.position.z = 0.03 + (0.28 + up * 0.8) * k;
  } else if (id === 'emo_launch') {
    // Titreyerek geri sayar, fırlar, süzülerek iner
    const up = t < 0.8 ? 0 : t < 1.4 ? ((t - 0.8) / 0.6) ** 2 : max(0, 1 - ((t - 1.4) / 0.9) ** 2);
    P.bob = up * 2.4 + (t < 0.8 ? -0.08 + sin(t * 60) * 0.02 : 0); P.turn = t > 0.8 ? min(1, (t - 0.8) / 1.4) * 2 * PI : 0;
    const h = up > 0.02 && t < 1.4 ? 1.75 : up > 0.02 ? 1.1 : 0.62, w = up > 0.02 && t >= 1.4 ? 0.7 : 0.26;
    hl.position.set(-w, h, 0); hr.position.set(w, h, 0);
    if (up > 0.02) { fl.position.set(-0.13, -0.02, 0); fr.position.set(0.13, -0.02, 0); }
  }
  return P;
}

let tailGeo = null, tailMat = null;
/** Kuyruk Kapmaca kuyruğu; tick ile sallanır. */
let bombGeo = null, bombMat = null;
/** Bomba Kimde: karakterin başının üstündeki bomba. tick(left): patlamaya kalan saniye. */
export function makeBomb() {
  bombGeo ||= [new THREE.SphereGeometry(0.46, 20, 16), new THREE.CylinderGeometry(0.14, 0.16, 0.16, 12), new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), new THREE.IcosahedronGeometry(0.13, 0)];
  bombMat ||= [new THREE.MeshLambertMaterial({ color: '#8f8aa8' }), new THREE.MeshLambertMaterial({ color: '#fff4dd' }), new THREE.MeshBasicMaterial({ color: '#ffd93d' })];
  const root = new THREE.Group(), skin = new THREE.MeshLambertMaterial({ color: '#2b2440', emissive: '#ff2b3d', emissiveIntensity: 0 });
  const ball = new THREE.Mesh(bombGeo[0], skin), cap = new THREE.Mesh(bombGeo[1], bombMat[0]), wick = new THREE.Mesh(bombGeo[2], bombMat[1]), fire = new THREE.Mesh(bombGeo[3], bombMat[2]);
  cap.position.y = 0.48; wick.position.set(0.05, 0.66, 0); wick.rotation.z = -0.35; fire.position.set(0.12, 0.84, 0); ball.castShadow = true;
  root.add(ball, cap, wick, fire); root.position.y = 2.15;
  root.userData.tick = (t, left) => {
    const beat = 0.5 + 0.5 * sin(t * (left < 3 ? 26 : left < 7 ? 13 : 6));
    skin.emissiveIntensity = beat * (left < 7 ? 0.95 : 0.45); ball.scale.setScalar(1 + beat * (left < 3 ? 0.16 : 0.05));
    fire.scale.setScalar(0.8 + 0.5 * abs(sin(t * 31))); fire.rotation.y = t * 9;
  };
  return root;
}
export function makeTail() {
  tailGeo ||= [0, 1, 2, 3, 4].map((i) => new THREE.SphereGeometry([0.13, 0.18, 0.23, 0.22, 0.15][i], 12, 10));
  tailMat ||= [new THREE.MeshLambertMaterial({ color: '#ff8a1f', emissive: '#5a2400' }), new THREE.MeshLambertMaterial({ color: '#fff6e6', emissive: '#4a4030' })];
  const root = new THREE.Group(); let at = root;
  root.position.set(0, 0.38, -0.42);
  const joints = tailGeo.map((g, i) => {
    const j = new THREE.Group(), m = new THREE.Mesh(g, tailMat[i > 3 ? 1 : 0]);
    m.castShadow = true; j.add(m); at.add(j); at = j;
    if (i) j.position.set(0, 0.13, -0.18);
    return j;
  });
  root.userData.tick = (t, run) => joints.forEach((j, i) => { j.rotation.y = sin(t * (5 + run * 6) - i * 0.7) * 0.2; });
  return root;
}

/** Kafanın üstünde kısa süre duran hazır mesaj. */
export function makeBubble(text) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), font = '700 46px "Baloo 2", sans-serif';
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 56;
  cv.width = w; cv.height = 110;
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#fff'; g.strokeStyle = '#2b1b4d'; g.lineWidth = 6; g.lineJoin = 'round';
  g.beginPath(); g.roundRect(5, 5, w - 10, 76, 30); g.stroke(); g.fill();
  g.beginPath(); g.moveTo(w / 2 - 15, 78); g.lineTo(w / 2, 104); g.lineTo(w / 2 + 15, 78); g.stroke(); g.fill();
  g.fillStyle = '#2b1b4d'; g.fillText(text, w / 2, 46);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  s.center.set(0.5, 0); s.scale.set(w / 150, 110 / 150, 1); s.renderOrder = 5;
  return s;
}
