// Patron Bebek paketi: takım elbiseli bebek patron. Yalnızca kurucu kullanır.
// Parçalar staffcosmetics.js, gösteriler staffemotes.js ile aynı biçimdedir.
import * as THREE from 'three';
import { once, mat, part, cyl, sph, tor, box, tex } from './kit.js';

const { sin, cos, abs, min, max, PI } = Math;
export const TAU = PI * 2;
export const SKIN = '#ffd3b0', EAR = '#f7b48f', HAIR = '#6b3a1e', GOLD = '#ffc928', INK = '#2b1b2e';
const gold = () => mat(GOLD, { emissive: '#7a4e00' });
export const still = (m) => { m.castShadow = false; return m; };
export const put = (m, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { m.rotation.set(rx, ry, rz); m.scale.set(sx, sy, sz); return m; };
export const glow = (color, opacity) => once('bossglow' + color + opacity, () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false }));

/** Banknot yüzü: izde, kutlamada ve gösterilerde aynı resim. */
export const billMap = () => tex('bill', 128, 64, (g, w, h) => {
  g.fillStyle = '#f4fff4'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#4b8f5e'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = '#4b8f5e'; g.beginPath(); g.arc(w / 2, h / 2, 17, 0, TAU); g.fill();
  g.fillStyle = '#f4fff4'; g.font = '800 26px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', w / 2, h / 2 + 2);
  g.fillStyle = '#4b8f5e'; for (const x of [24, w - 24]) { g.beginPath(); g.arc(x, h / 2, 6, 0, TAU); g.fill(); }
});

/** Biberon; merkezi gövdesindedir, ucu +y yönündedir. */
function bottle(to, k = 1, shade = true) {
  const b = new THREE.Group(); b.scale.setScalar(k);
  const list = [
    part(cyl(0.15, 0.15, 0.36), '#fffdf4', 0, -0.02, 0), part(cyl(0.153, 0.153, 0.1), '#bfe4ff', 0, 0.12, 0),
    part(cyl(0.165, 0.165, 0.08), gold(), 0, 0.2, 0), part(sph(0.1), '#ffab7d', 0, 0.26, 0), part(cyl(0.035, 0.05, 0.12, 12), '#ffab7d', 0, 0.37, 0), part(sph(0.04), '#ffab7d', 0, 0.43, 0),
  ];
  for (let i = 0; i < 3; i++) list.push(part(box(0.09, 0.016, 0.02), '#4aa3df', 0, -0.12 + i * 0.07, 0.148));
  for (const m of list) { m.castShadow = shade; b.add(m); }
  to.add(b); return b;
}

// ---- Şapkalar: y=0 baş tepesi, kafanın merkezi y=-0.45 ----
/** Kıvrılan saç tutamı: içe doğru sarılan, ucu incelen boru. */
const curlGeo = () => once('bosscurl', () => {
  const pts = [];
  for (let i = 0; i <= 26; i++) { const k = i / 26, a = -0.5 + k * 7.4, r = 0.2 * (1 - k * 0.72); pts.push(new THREE.Vector3(k * 0.05, sin(a) * r, cos(a) * r)); }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.062, 10), p = geo.attributes.position, c = new THREE.Vector3();
  // Uca doğru incelir
  for (let i = 0; i <= 60; i++) { const q = 1 - 0.55 * (i / 60) ** 1.6; geo.parameters.path.getPointAt(i / 60, c); for (let j = 0; j <= 10; j++) { const n = i * 11 + j; p.setXYZ(n, c.x + (p.getX(n) - c.x) * q, c.y + (p.getY(n) - c.y) * q, c.z + (p.getZ(n) - c.z) * q); } }
  geo.computeVertexNormals(); return geo;
});
/** Ortası dolgun, uçları ince tutam ya da çizgi. */
export const strand = (key, pts, r, end = 0.25) => once(key, () => {
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = 28, geo = new THREE.TubeGeometry(path, n, r, 12), p = geo.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { const q = end + (1 - end) * sin((i / n) * PI) ** 0.6; path.getPointAt(i / n, c); for (let j = 0; j <= 12; j++) { const k = i * 13 + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * q, c.y + (p.getY(k) - c.y) * q, c.z + (p.getZ(k) - c.z) * q); } }
  geo.computeVertexNormals(); return geo;
});
const ears = (g) => { for (const s of [-1, 1]) g.add(put(part(sph(0.11), SKIN, s * 0.46, -0.46, 0.02), 0, 0, 0, 0.6, 1, 0.9), put(part(sph(0.06), EAR, s * 0.5, -0.46, 0.055), 0, 0, 0, 0.6, 1, 0.8)); };
export const HATS = {
  hat_boss(g) {
    ears(g);
    g.add(put(part(sph(0.475, 0, TAU, 0, 1.18), HAIR, 0, -0.45, -0.005), -0.5, 0, 0.1));
    // Yandan ayrılıp öne doğru kabaran, yana taranmış tutamlar
    [[[0.86, -0.75, 0], [0.66, -0.3, 0.05], [0.64, 0.3, 0.05], [0.9, 0.85, 0]], [[0.66, -1.25, 0], [0.38, -0.5, 0.06], [0.38, 0.6, 0.06], [0.82, 1.2, 0]], [[0.7, -1.9, 0], [0.22, -1.7, 0.05], [0.3, 1.5, 0.05], [0.85, 1.6, 0]]]
      .forEach((p, i) => g.add(part(strand('patronsac' + i, p.map(([a, b, up]) => { const r = 0.45 + up; return [sin(a) * sin(b) * r, cos(a) * r - 0.45, sin(a) * cos(b) * r]; }), 0.105, 0.3), i % 2 ? '#7d4624' : HAIR, 0, 0, 0)));
    const curl = new THREE.Group(); curl.position.set(0.05, 0.13, 0.14);
    curl.add(part(strand('patrontepe', [[-0.03, -0.04, -0.04], [-0.05, 0.08, -0.05], [0.01, 0.17, -0.02], [0.1, 0.17, 0.03], [0.13, 0.11, 0.05]], 0.05, 0.3), '#7d4624', 0, 0, 0)); g.add(curl);
    return (t, run) => { curl.rotation.x = sin(t * 2.2) * 0.05 + run * sin(t * 15) * 0.16; curl.scale.y = 1 + run * sin(t * 15 + 1) * 0.07; };
  },
  hat_bossfedora(g) {
    ears(g);
    const felt = mat('#241f2e'), brim = once('fedorabrim', () => new THREE.LatheGeometry([[0.3, 0], [0.42, -0.02], [0.56, -0.01], [0.63, 0.04], [0.625, 0.06], [0.55, 0.02], [0.42, 0.01], [0.3, 0.03]].map(([x, y]) => new THREE.Vector2(x, y)), 40));
    const h = new THREE.Group(); h.position.set(0, -0.05, -0.02); h.rotation.set(-0.08, 0, -0.1); g.add(h);
    h.add(part(brim, felt, 0, 0, 0), part(cyl(0.31, 0.39, 0.36, 32), felt, 0, 0.18, 0), part(cyl(0.385, 0.4, 0.1, 32), gold(), 0, 0.06, 0));
    for (const s of [-1, 1]) h.add(put(part(sph(0.2), felt, s * 0.13, 0.36, 0), 0, 0, 0, 0.9, 0.5, 1.35));
    h.add(put(part(box(0.2, 0.012, 0.11), '#6ccf8a', 0.37, 0.15, 0.12), 1.3, 1.15, 0.35));
    const lock = new THREE.Group(); lock.position.set(0.02, -0.17, 0.41); lock.rotation.set(-0.35, 0, 2.7); lock.add(put(part(curlGeo(), '#7d4624', 0, 0, 0), 0, -PI / 2, 0, 0.6));
    g.add(put(part(sph(0.475, 0, TAU, 0, 1), HAIR, 0, -0.45, -0.005), -0.5), lock);
    return (t, run) => { h.position.y = -0.05 + run * abs(sin(t * 15)) * 0.035; };
  },
};

// ---- Takım elbiseler: ten rengi baş, altında ceket. Ön yüz dokunun x = w/4 çizgisidir ----
export function suit(key, C) {
  return { limb: C.shoe, hand: SKIN, map: tex(key, 1024, 512, (g, w, h) => {
    const cx = w / 4, top = h * 0.5, poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (const [x, y] of p) g.lineTo(cx + x, y); g.closePath(); g.fill(); };
    g.fillStyle = SKIN; g.fillRect(0, 0, w, top + 2);
    g.fillStyle = C.cloth; g.fillRect(0, top, w, h - top);
    C.weave(g, w, h, top);
    const end = h * 0.71;
    poly('#ffffff', [-70, top], [70, top], [0, end]);
    // Yakalar
    for (const s of [-1, 1]) {
      poly(C.edge, [s * 66, top], [s * 132, top], [s * 118, top + 52], [s * 88, top + 48], [s * 5, end + 10], [0, end]);
      poly(C.lapel, [s * 72, top], [s * 125, top], [s * 112, top + 45], [s * 84, top + 41], [s * 7, end], [s * 3, end - 6]);
    }
    if (C.bow) {
      for (const s of [-1, 1]) { poly(INK, [0, top + 22], [s * 50, top + 2], [s * 50, top + 44]); poly('#5b4a6e', [s * 14, top + 23], [s * 40, top + 13], [s * 40, top + 19]); }
      g.fillStyle = INK; g.beginPath(); g.roundRect(cx - 11, top + 11, 22, 24, 7); g.fill();
      g.fillStyle = INK; for (const y of [58, 80]) { g.beginPath(); g.arc(cx, top + y, 4, 0, TAU); g.fill(); }
    } else {
      poly('#a8112f', [-13, top + 26], [13, top + 26], [25, end - 26], [0, end + 4], [-25, end - 26]);
      poly('#e0274b', [-19, top + 3], [19, top + 3], [11, top + 28], [-11, top + 28]);
      g.strokeStyle = '#ffcf5a'; g.lineWidth = 5; for (const y of [48, 68]) { g.beginPath(); g.moveTo(cx - 16, top + y + 8); g.lineTo(cx + 16, top + y - 6); g.stroke(); }
    }
    // Gömlek yakası ve ense
    g.fillStyle = '#ffffff'; g.fillRect(0, top - 7, w, 13);
    for (const s of [-1, 1]) poly('#eef1f8', [s * 6, top - 7], [s * 68, top - 7], [s * 48, top + 27]);
    // Mendil ve düğmeler
    poly('#ffffff', [148, top + 42], [156, top + 24], [168, top + 34], [178, top + 22], [190, top + 42]);
    g.fillStyle = C.edge; g.fillRect(cx + 142, top + 41, 54, 6);
    for (const y of [end + 20, end + 50]) { g.fillStyle = C.button; g.beginPath(); g.arc(cx, y, 9, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(cx - 3, y - 3, 3, 0, TAU); g.fill(); }
    g.strokeStyle = C.edge; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, end + 4); g.lineTo(cx, h); g.stroke();
    g.beginPath(); g.moveTo(w * 0.75, h * 0.62); g.lineTo(w * 0.75, h); g.stroke();
  }) };
}
export const PATTERNS = {
  pat_boss: () => suit('bosssuit', { cloth: '#262338', lapel: '#35314d', edge: '#14121f', button: GOLD, shoe: '#15121c', weave(g, w, h, top) { g.fillStyle = 'rgba(255,255,255,.13)'; for (let x = 0; x < w; x += 32) g.fillRect(x + 15, top, 2.5, h); } }),
  pat_bossgold: () => suit('bossgold', { cloth: '#f2b41f', lapel: '#2a2036', edge: '#8c5a00', button: '#2a2036', shoe: '#1d1626', bow: true, weave(g, w, h, top) {
    // Saten: yumuşak kıvrım parlaklığı ve seyrek ışıltılar
    const q = g.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 16; i++) q.addColorStop(i / 16, i % 2 ? '#ffd658' : '#eda818'); g.fillStyle = q; g.fillRect(0, top, w, h - top);
    g.fillStyle = '#fff8d8'; for (let i = 0; i < 46; i++) { const x = (i * 197) % w, y = top + 14 + ((i * 71) % (h - top - 20)), r = 4 + (i % 3) * 2; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * PI) / 4, d = k % 2 ? r * 0.28 : r; g.lineTo(x + cos(a) * d, y + sin(a) * d); } g.fill(); }
  } }),
};

// ---- Yüzler ----
// Tombul bebek kafası: gövdenin üst yarısını örten, yanakta genişleyen ten rengi kabuk
const RINGS = [[0.452, 0.765], [0.466, 0.79], [0.479, 0.84], [0.485, 0.9], [0.481, 0.96], [0.471, 1.02], [0.463, 1.07]];
export const wide = (y) => {
  if (y >= 1.07) return Math.sqrt(max(0, 0.463 ** 2 - (y - 1.05) ** 2));
  for (let i = 1; i < RINGS.length; i++) if (y <= RINGS[i][1]) { const [r0, y0] = RINGS[i - 1], [r1, y1] = RINGS[i]; return r0 + ((r1 - r0) * max(0, y - y0)) / (y1 - y0); }
};
export const skull = () => once('bebekkafa', () => {
  const pts = RINGS.map((p) => new THREE.Vector2(...p));
  for (let i = 1; i <= 14; i++) { const a = 0.043 + (i / 14) * (PI / 2 - 0.043); pts.push(new THREE.Vector2(max(0.0001, cos(a) * 0.463), 1.05 + sin(a) * 0.463)); }
  return new THREE.LatheGeometry(pts, 40);
});
export const front = (x, y) => Math.sqrt(max(0, wide(y) ** 2 - x * x));
export const on = (x, y, up = 0) => [x, y, front(x, y) + up];
function babyFace(g) {
  for (const s of [-1, 1]) g.add(put(part(sph(0.07), '#ffb59c', ...on(s * 0.255, 0.945, -0.008)), 0, s * 0.56, 0, 1, 0.72, 0.24));
  g.add(put(part(sph(0.045), '#fbb892', ...on(0, 0.985, 0.012)), 0, 0, 0, 1.12, 0.82, 0.85));
}
export const FACES = {
  face_boss: { plate: [SKIN], head: skull, build(g) {
    babyFace(g);
    const eyes = [-1, 1].map((s) => {
      const e = new THREE.Group(); e.position.set(...on(s * 0.145, 1.085, -0.022)); e.rotation.y = s * 0.3;
      e.add(put(part(sph(0.112), '#ffffff', 0, 0, 0), 0, 0, 0, 1, 1.06, 0.5), put(part(sph(0.072), '#3f9a72', -s * 0.022, -0.014, 0.026), 0, 0, 0, 1, 1.05, 0.56), put(part(sph(0.045), '#17201c', -s * 0.024, -0.014, 0.05), 0, 0, 0, 1, 1.05, 0.5));
      for (const [x, y, r] of [[0.024, 0.002, 0.016], [-0.02, -0.042, 0.009]]) e.add(still(part(sph(r), '#ffffff', x - s * 0.02, y, 0.071)));
      // Kendinden emin bakış: yarı inik göz kapağı ve kirpik çizgisi
      // Kapak, gözün üstünü örten başlıktır; kırparken tam kapalısı görünür
      const lid = (a) => {
        const l = new THREE.Group(); l.scale.set(1.04, 1.1, 0.66);
        l.add(part(sph(0.112, 0, TAU, 0, a), '#f8c39d', 0, 0, 0), put(part(tor(0.112 * sin(a), 0.0085, PI), HAIR, 0, 0.112 * cos(a), 0), PI / 2)); e.add(l); return l;
      };
      const open = lid(s < 0 ? 1.3 : 1.06), shut = lid(2.1); shut.visible = false;
      e.userData.lids = [open, shut]; g.add(e); return e;
    });
    // Sol kaş çatık, sağ kaş havada
    g.add(part(strand('kascatik', [on(-0.25, 1.235, 0.01), on(-0.16, 1.255, 0.012), on(-0.055, 1.2, 0.014)], 0.026), HAIR, 0, 0, 0));
    const brow = new THREE.Group(); brow.add(part(strand('kashavada', [on(0.06, 1.25, 0.012), on(0.15, 1.31, 0.014), on(0.26, 1.255, 0.012)], 0.026), HAIR, 0, 0, 0)); g.add(brow);
    // Yana çekilmiş sırıtış, gamze ve alt dudak
    g.add(part(strand('siritis', [on(-0.075, 0.888, 0.002), on(0, 0.868, 0.004), on(0.08, 0.88, 0.004), on(0.145, 0.925, 0.004)], 0.0135, 0.5), '#9c3a44', 0, 0, 0));
    g.add(part(strand('gamze', [on(0.135, 0.95, 0.002), on(0.163, 0.93, 0.002), on(0.158, 0.9, 0.002)], 0.009, 0.4), '#dd8a72', 0, 0, 0), put(part(sph(0.032), '#f4a78f', ...on(0.02, 0.838, -0.002)), 0, 0, 0, 1.3, 0.4, 0.4));
    return (t) => { const c = t % 3.9 < 0.12; for (const e of eyes) { e.userData.lids[0].visible = !c; e.userData.lids[1].visible = c; } brow.position.y = sin(t * 1.1) > 0.7 ? 0.02 : 0; };
  } },
  face_bosschill: { plate: [SKIN], head: skull, build(g) {
    babyFace(g);
    for (const s of [-1, 1]) {
      g.add(put(part(cyl(0.105, 0.105, 0.035, 28), '#1a1524', s * 0.12, 1.075, 0.485), PI / 2, 0, -s * 0.18), put(part(tor(0.105, 0.016), gold(), s * 0.12, 1.075, 0.5), 0, s * 0.18));
      g.add(put(part(box(0.075, 0.018, 0.006), '#9fdcff', s * 0.12 - 0.025, 1.105, 0.514), 0, s * 0.18, 0.7));
      g.add(part(strand('gozluksap' + s, [on(s * 0.2, 1.09, 0.03), on(s * 0.34, 1.095, 0.012), on(s * 0.43, 1.09, 0.012), [s * 0.475, 1.08, 0.05]], 0.012, 0.8), gold(), 0, 0, 0));
    }
    g.add(part(box(0.05, 0.02, 0.03), gold(), 0, 1.09, 0.51));
    // Altın emzik; ağır ağır emilir
    const p = new THREE.Group(); p.position.set(0, 0.905, 0.475); p.rotation.x = 0.2; g.add(p);
    p.add(put(part(cyl(0.1, 0.1, 0.03, 28), gold(), 0, 0, 0.015), PI / 2, 0, 0, 1.25, 1, 0.85), part(sph(0.045), '#ffffff', 0, 0, 0.04), put(part(tor(0.055, 0.013), '#57c7ff', 0, -0.035, 0.085), 0.25));
    return (t) => { const k = sin(t * 5); p.position.z = 0.475 + (t % 4 < 1.9 ? k * 0.012 : 0); p.rotation.z = sin(t * 1.3) * 0.08; };
  } },
};

export const PLATES = { plate_boss: { bg: ['#3a3350', '#100d18'], ink: '#ffe08a', edge: GOLD, mark: 'bottle', shine: true, pin: true } };

// ---- Sırt ----
export const BACKS = {
  // Çanta sırtta değil sağ elde taşınır (player.js userData.grip düğümünü ele bağlar)
  back_case(g) {
    const c = new THREE.Group(), skin = mat('#7a3d1a'), dark = mat('#4f240d'); g.userData.grip = c;
    c.add(part(box(0.17, 0.36, 0.56), skin, 0.03, -0.32, 0), part(box(0.18, 0.03, 0.57), dark, 0.03, -0.25, 0));
    for (const z of [-0.255, 0.255]) for (const y of [-0.48, -0.16]) c.add(part(box(0.19, 0.07, 0.07), gold(), 0.03, y, z));
    for (const z of [-0.14, 0.14]) c.add(part(box(0.2, 0.06, 0.05), gold(), 0.03, -0.23, z), part(box(0.04, 0.1, 0.03), dark, 0.03, -0.1, z * 0.8));
    c.add(part(box(0.04, 0.035, 0.25), dark, 0.03, -0.05, 0));
    // Kapaktan taşan paralar
    for (const [z, a, y] of [[-0.19, 0.3, -0.13], [0.04, -0.2, -0.12], [0.2, 0.15, -0.13]]) c.add(put(part(box(0.012, 0.12, 0.17), '#6ccf8a', 0.075, y, z), a, 0, -0.25));
    return null;
  },
  back_bottle(g) {
    const jets = [];
    g.add(part(box(0.3, 0.3, 0.12), '#262338', 0, 0.82, -0.47), part(box(0.18, 0.05, 0.13), gold(), 0, 0.82, -0.475));
    for (const s of [-1, 1]) {
      const b = bottle(g, 1.05); b.position.set(s * 0.19, 0.88, -0.58); b.rotation.z = PI;
      for (const [r, l, o, c] of [[0.1, 0.44, 0.75, '#bfe9ff'], [0.055, 0.3, 0.95, '#ffffff']]) { const f = still(put(part(once('sutjet' + r, () => new THREE.ConeGeometry(r, l, 14).translate(0, -l / 2, 0)), glow(c, o), s * 0.19, 0.4, -0.58), PI)); f.rotation.x = 0; f.scale.y = -1; f.rotation.z = PI; jets.push(f); g.add(f); }
    }
    return (t, run) => { jets.forEach((f, i) => { f.scale.set(0.7 + run * 0.4, (0.25 + run * 0.85 + sin(t * 29 + i) * 0.1), 0.7 + run * 0.4); }); };
  },
};

// ---- Aura: çevresinde dönen biberonlar ve altınlar ----
export const AURAS = {
  aura_boss(g) {
    const ring = still(put(part(tor(0.84, 0.02), glow(GOLD, 0.8), 0, 0.07, 0), PI / 2)); g.add(ring);
    const list = [0, 1, 2, 3].map((i) => {
      const o = new THREE.Group(); g.add(o);
      if (i % 2) { bottle(o, 0.52, false).rotation.z = 0.35; } else {
        o.add(still(put(part(cyl(0.13, 0.13, 0.035, 28), mat(GOLD, { emissive: '#8a5a00' }), 0, 0, 0), PI / 2)));
        for (const z of [-0.022, 0.022]) o.add(still(part(tor(0.085, 0.012), '#fff3b8', 0, 0, z)));
      }
      return [o, (i * TAU) / 4];
    });
    return (t) => { for (const [o, a] of list) { const q = a + t * 1.1; o.position.set(cos(q) * 0.92, 0.75 + sin(t * 1.9 + a * 2) * 0.17, sin(q) * 0.92); o.rotation.y = t * 2.4 + a; } };
  },
};

// ---- Özel ifadeler ----
export const ease = (t, a, b) => { const k = min(1, max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
export const pop = (t, a, b) => { const k = min(1, max(0, (t - a) / (b - a))) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
export const small = (v) => max(0.001, v), rnd = (v) => (Math.random() - 0.5) * 2 * v, any = (l) => l[(Math.random() * l.length) | 0];
const CASH = ['#a8f0b8', '#d9ffd9', '#7fe09a'], COIN = ['#ffd23d', '#fff3b8', '#ffb21a'], TEAR = ['#6fd0ff', '#bfeaff', '#ffffff'];
const bx = (x, y, z) => box(x, y, z);
/** Bantlı para destesi. */
const wad = (s, M, x, y, z, to, turn = 0) => { const n = s.node(x, y, z, to); n.rotation.y = turn; s.add(bx(0.46, 0.15, 0.24), M.green, 0, 0, 0, n); s.add(bx(0.11, 0.16, 0.25), M.band, 0, 0, 0, n); return n; };
const cashMats = (s) => ({ green: s.solid('#4fbf74', 0.3), band: s.solid('#fff6d8', 0.35) });
const sign = (s, str) => {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 256; cv.height = 64;
  g.fillStyle = '#ffcf3d'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#2b1b2e'; g.fillRect(6, 6, 244, 52);
  g.fillStyle = '#ffdf80'; g.font = '800 44px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, 128, 36);
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshBasicMaterial({ map, fog: false }); s.mats.push(m); return m;
};

export const BOSS_SHOWS = {
  // Koltuğunda dönüp gelir, masaya vurur ve kovar
  emo_boss: {
    s: 5, tag: 0.15, hits: [1.45, 1.95],
    turn: (t) => ease(t, 0.25, 1.15) * TAU,
    bang(t) { let k = 0; for (const h of this.hits) k = max(k, ease(t, h - 0.24, h - 0.08) * (1 - ease(t, h - 0.08, h))); return k; },
    pose(t, H, F, P) {
      const sit = ease(t, 0.05, 0.35) * (1 - ease(t, 4.6, 5)), k = this.bang(t), fire = ease(t, 2.4, 2.6) * (1 - ease(t, 4.3, 4.6));
      P.bob = sit * 0.5 + fire * 0.12; P.turn = this.turn(t); P.lean = 0.12 * fire - 0.18 * k; P.roll = fire * sin(t * 22) * 0.02;
      F[0].position.set(-0.2, 0.18, 0.03 + sit * 0.36); F[1].position.set(0.2, 0.18, 0.03 + sit * 0.36);
      const rest = sit * (1 - fire);
      H[0].position.set(-0.5, 0.62 + k * 0.62, 0.02 + sit * 0.42); H[1].position.set(0.5 - fire * 0.22, 0.62 + k * 0.62 + fire * 0.4, 0.02 + rest * 0.42 + fire * (0.82 + sin(t * 14) * 0.06));
    },
    build(s) {
      const wood = s.solid('#6b3417', 0.22), top = s.solid('#8f4a22', 0.25), red = s.solid('#b01c38', 0.3), au = s.solid('#ffc928', 0.4), M = cashMats(s), milk = s.solid('#fffdf4', 0.4), teat = s.solid('#ffab7d', 0.35), dark = s.solid('#241c2c', 0.25);
      const chair = s.node(0, 0, -0.08);
      s.add(bx(0.95, 0.16, 0.8), red, 0, 0.42, 0, chair); s.add(bx(1.05, 1.75, 0.2), red, 0, 1.35, -0.5, chair); s.add(cyl(0.525, 0.525, 0.2, 28), red, 0, 2.2, -0.5, chair).rotation.x = PI / 2;
      s.add(tor(0.53, 0.05, PI), au, 0, 2.2, -0.5, chair); s.add(cyl(0.07, 0.07, 0.4), au, 0, 0.2, 0, chair); s.add(cyl(0.42, 0.46, 0.07), dark, 0, 0.05, 0, chair);
      for (const x of [-1, 1]) { s.add(bx(0.07, 1.75, 0.22), au, x * 0.53, 1.35, -0.5, chair); s.add(bx(0.14, 0.12, 0.7), red, x * 0.56, 0.82, -0.08, chair); for (const y of [1.1, 1.6, 2.1]) s.add(sph(0.05), au, x * 0.22, y, -0.39, chair); }
      const desk = s.node(0, 0, 1.15);
      s.add(bx(2.5, 0.12, 0.95), top, 0, 0.82, 0, desk); s.add(bx(2.2, 0.72, 0.7), wood, 0, 0.4, 0, desk); s.add(bx(2.54, 0.04, 0.99), au, 0, 0.77, 0, desk);
      for (const x of [-0.72, 0.72]) s.add(bx(0.62, 0.48, 0.04), top, x, 0.4, 0.36, desk);
      const plate = s.add(bx(0.78, 0.2, 0.05), sign(s, 'PATRON'), 0, 0.98, 0.4, desk); plate.rotation.x = -0.15;
      wad(s, M, -0.9, 0.96, 0.12, desk, 0.2); wad(s, M, -0.87, 1.11, 0.12, desk, -0.1); wad(s, M, -0.92, 1.26, 0.12, desk, 0.25); wad(s, M, -0.5, 0.96, -0.1, desk, 0.5);
      const mug = s.node(0.62, 1.06, 0.2, desk); s.add(cyl(0.11, 0.11, 0.32), milk, 0, 0, 0, mug); s.add(cyl(0.12, 0.12, 0.06), au, 0, 0.18, 0, mug); s.add(sph(0.08), teat, 0, 0.23, 0, mug); s.add(cyl(0.028, 0.04, 0.1, 10), teat, 0, 0.32, 0, mug);
      const phone = s.node(1, 0.95, 0, desk); s.add(bx(0.34, 0.14, 0.3), red, 0, 0, 0, phone); const horn = s.node(0, 0.13, 0, phone); s.add(bx(0.5, 0.07, 0.1), red, 0, 0, 0, horn); for (const x of [-0.2, 0.2]) s.add(sph(0.075), red, x, -0.03, 0, horn);
      const word = s.text('KOVULDUN!', '#ff4b5f', '#ffffff'), waves = this.hits.map(() => s.shock('#ffd23d')), last = s.shock('#ff4b5f');
      return (t) => {
        const out = 1 - ease(t, 4.6, 5), k = small(pop(t, 0, 0.4) * out), d = small(pop(t, 0.3, 0.8) * out); chair.scale.setScalar(k); chair.rotation.y = BOSS_SHOWS.emo_boss.turn(t); desk.scale.setScalar(d);
        let j = 0; this.hits.forEach((h, i) => { if (t > h) j += max(0, 1 - (t - h) * 5); shock(waves[i], t - h, 3.2); }); shock(last, t - 2.55, 6);
        for (const o of [mug, horn]) o.position.y = (o === mug ? 1.06 : 0.13) + j * 0.22; mug.rotation.z = j * 0.3; desk.position.y = -j * 0.03;
        horn.rotation.z = t > 2.5 && t < 4.3 ? sin(t * 40) * 0.09 : 0;
        const w = t > 2.5 ? pop(t, 2.5, 2.75) * (1 - ease(t, 4.4, 4.7)) : 0; word.visible = w > 0.01; word.scale.set(3.9 * w, 1.14 * w, 1); word.position.set(0, 4.25, 0.6); word.material.rotation = 0.08 + sin(t * 24) * 0.02 * (t < 3.3 ? 1 : 0);
      };
    },
    cues: [
      [0.05, (E) => E.sound('warp')],
      ...[1.45, 1.95].map((t) => [t, (E) => { E.sound('slam'); E.shake(0.25); for (let i = 0; i < 9; i++) E.bill(-0.8 + rnd(0.3), 1.2, 1.2, rnd(1.6), 3 + Math.random() * 2, rnd(1.4), { g: 3.5, drag: 0.8, size: 0.3, life: 1.6 }, any(CASH)); }]),
      [2.5, (E) => { E.sound('fired'); E.sound('gavel'); E.shake(0.5); E.burst(0, 2.6, 0.6, ['#ff4b5f', '#ffd23d', '#ffffff'], 60, 'star', 8, 0.24); }],
      [4.2, (E) => E.sound('cash')],
    ],
    every: 0.06,
    rain(t, E) { if (t > 2.6 && t < 4.4) E.bill(rnd(2.6), 4.6, rnd(1.5) + 0.3, rnd(0.6), -0.8, rnd(0.6), { g: 0.5, size: 0.3, life: 2.2, spin: 5 }, any(CASH)); },
  },

  // Para tepesinin üstüne çıkar, banknotları savurur
  emo_cash: {
    s: 4.8, tag: 0.1,
    rise: (t) => pop(t, 0.1, 0.8) * (1 - ease(t, 4.4, 4.8)) * 0.72,
    pose(t, H, F, P) {
      const go = ease(t, 0.7, 0.95) * (1 - ease(t, 3.3, 3.5)), fin = ease(t, 3.45, 3.7) * (1 - ease(t, 4.4, 4.7)), f = (t * 3.4) % 1, s = sin(t * 10);
      P.bob = max(0, this.rise(t)) + fin * abs(s) * 0.16; P.roll = go * sin(t * 5) * 0.12; P.turn = go * sin(t * 2.4) * 0.55; P.lean = -0.1 * go - 0.12 * fin;
      H[0].position.set(-0.52 + 0.4 * go - 0.06 * fin, 0.7 + 0.1 * go + 0.8 * fin, 0.02 + 0.55 * go); H[1].position.set(0.52 - (0.4 - f * 0.45) * go + 0.06 * fin, 0.7 + (0.14 + f * 0.5) * go + 0.8 * fin, 0.02 + (0.5 + f * 0.25) * go);
    },
    build(s) {
      const M = cashMats(s), au = s.solid('#ffc928', 0.45), pile = s.node(), list = [];
      // Dört katlı deste tepesi, en üstte üzerine basılan düz kat
      [[1.35, 13], [1.02, 10], [0.66, 6], [0.24, 3]].forEach(([r, n], j) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + j * 0.4; list.push([wad(s, M, cos(a) * r, 0.08 + j * 0.16, sin(a) * r, pile, -a + PI / 2 + (i % 3) * 0.12), j]); } });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2, c = s.add(cyl(0.12, 0.12, 0.04), au, cos(a) * 1.75, 0.03 + (i % 3) * 0.03, sin(a) * 1.75, pile); c.rotation.set((i % 2) * 0.3, 0, 0.2); }
      const hand = wad(s, M, 0, 0, 0), sun = s.add(once('kasaray', () => { const p = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.push(0, 0, 0, cos(a) * 2.8, sin(a) * 2.8, 0, cos(a + 0.24) * 2.8, sin(a + 0.24) * 2.8, 0); } return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }), s.light('#ffd23d', 0.5), 0, 2, -1.3);
      const w1 = s.shock('#7fe09a'), w2 = s.shock('#ffd23d');
      return (t) => {
        const out = 1 - ease(t, 4.4, 4.8); for (const [n, j] of list) n.scale.setScalar(small(pop(t, 0.05 + j * 0.12, 0.4 + j * 0.12) * out));
        pile.scale.setScalar(small(out)); const go = ease(t, 0.7, 0.95) * (1 - ease(t, 3.3, 3.5)), turn = sin(t * 2.4) * 0.55 * go;
        hand.visible = go > 0.05; hand.scale.setScalar(small(go * 0.95)); hand.position.set(-0.1 * cos(turn) + sin(turn) * 0.62, this.rise(t) + 0.92, cos(turn) * 0.62 + sin(turn) * 0.1); hand.rotation.y = turn;
        const l = ease(t, 3.4, 3.7) * out; sun.scale.setScalar(small(l)); sun.rotation.z = t * 0.6; shock(w1, t - 0.45, 3.5); shock(w2, t - 3.5, 6);
      };
    },
    cues: [
      [0.05, (E) => E.sound('cash')], [0.9, (E) => E.sound('giggle')], [2.2, (E) => E.sound('cash')],
      [3.5, (E) => { E.sound('enter'); E.sound('cash'); E.shake(0.2); E.burst(0, 3, 0, COIN, 70, 'star', 8, 0.28); for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, v = 2 + Math.random() * 3; E.bill(0, 2.4, 0, cos(a) * v, 4 + Math.random() * 4, sin(a) * v, { g: 5, drag: 0.7, size: 0.34, life: 2 }, any(CASH)); } }],
    ],
    every: 0.045,
    rain(t, E) {
      if (t > 0.9 && t < 3.3) { const y = sin(t * 2.4) * 0.55 + rnd(0.45), v = 3 + Math.random() * 2.5; E.bill(sin(y) * 0.7, 1.95, cos(y) * 0.7, sin(y) * v, 2 + Math.random() * 2, cos(y) * v, { g: 4, drag: 0.8, size: 0.32, life: 1.7 }, any(CASH)); }
      if (t > 0.6 && t < 4.3) E.bill(rnd(2.4), 4.8, rnd(1.8), rnd(0.5), -1, rnd(0.5), { g: 0.6, size: 0.28, life: 2.2, spin: 5 }, any(CASH));
    },
  },

  // Yere oturup ağlar; gökten dev biberon gelince susar
  emo_tantrum: {
    s: 4.8, tag: 0,
    pose(t, H, F, P) {
      const sit = ease(t, 0.05, 0.3) * (1 - ease(t, 4.4, 4.8)), cry = ease(t, 0.3, 0.45) * (1 - ease(t, 3, 3.25)), joy = ease(t, 3.4, 3.6) * (1 - ease(t, 4.3, 4.6)), s = sin(t * 19);
      P.lean = -0.22 * cry; P.roll = s * 0.07 * cry + sin(t * 9) * 0.1 * joy; P.bob = abs(s) * 0.04 * cry + abs(sin(t * 9)) * 0.14 * joy;
      F[0].position.set(-0.24, 0.12 + max(0, s) * 0.3 * cry, 0.03 + 0.42 * sit); F[1].position.set(0.24, 0.12 + max(0, -s) * 0.3 * cry, 0.03 + 0.42 * sit);
      H[0].position.set(-0.58, 0.6 + max(0, -s) * 0.6 * cry + 0.7 * joy, 0.02 + 0.24 * cry); H[1].position.set(0.58, 0.6 + max(0, s) * 0.6 * cry + 0.7 * joy, 0.02 + 0.24 * cry);
    },
    build(s) {
      const pool = s.add(once('gozyasi', () => new THREE.CircleGeometry(1, 44).rotateX(-PI / 2)), s.light('#6fd0ff', 0.75), 0, 0.03), rim = s.add(once('gozkenar', () => new THREE.RingGeometry(0.94, 1, 44).rotateX(-PI / 2)), s.light('#e6f8ff', 0.95), 0, 0.045);
      const word = s.text('UAAAA!', '#6fd0ff', '#1b3a66'), b = s.node(1.35, 0, 0.2), milk = s.solid('#fffdf4', 0.4), au = s.solid('#ffc928', 0.4), teat = s.solid('#ffab7d', 0.35), blue = s.solid('#4aa3df', 0.4);
      s.add(cyl(0.5, 0.5, 1.2, 28), milk, 0, 0.62, 0, b); s.add(cyl(0.55, 0.55, 0.24, 28), au, 0, 1.32, 0, b); s.add(sph(0.36), teat, 0, 1.5, 0, b); s.add(cyl(0.12, 0.17, 0.4, 16), teat, 0, 1.9, 0, b); s.add(sph(0.13), teat, 0, 2.1, 0, b);
      for (let i = 0; i < 4; i++) s.add(bx(0.3, 0.045, 0.05), blue, 0, 0.3 + i * 0.2, 0.49, b);
      const waves = [0.6, 1.4, 2.2].map(() => s.shock('#bfeaff')), land = s.shock('#ffd23d'); land.position.x = 1.35;
      return (t) => {
        const k = ease(t, 0.5, 2.8) * (1 - ease(t, 4.2, 4.8)); pool.scale.setScalar(small(1.9 * k)); rim.scale.setScalar(small(1.9 * k));
        waves.forEach((w, i) => shock(w, t - 0.6 - i * 0.8, 4));
        const w = t > 0.45 ? pop(t, 0.45, 0.7) * (1 - ease(t, 2.9, 3.1)) : 0; word.visible = w > 0.01; word.scale.set((3.2 + sin(t * 26) * 0.18) * w, 0.94 * w, 1); word.position.set(0, 3.85, 0.4); word.material.rotation = sin(t * 17) * 0.05;
        const fall = min(1, max(0, (t - 2.75) / 0.45)), q = max(0, t - 3.2), sq = q > 0 ? Math.exp(-q * 7) * cos(q * 26) * 0.28 : 0, out = 1 - ease(t, 4.4, 4.8); b.visible = t > 2.75; b.position.y = 7 * (1 - fall * fall); b.scale.set(small((1 + sq) * out), small((1 - sq) * out), small((1 + sq) * out)); b.rotation.y = -0.35; shock(land, t - 3.2, 4.5);
      };
    },
    cues: [
      [0.4, (E) => E.sound('cry')], [1.35, (E) => E.sound('cry')], [2.3, (E) => E.sound('cry')], [0.6, (E) => E.shake(0.15)],
      [3.2, (E) => { E.sound('slam'); E.shake(0.35); E.dust(16); E.burst(1.35, 0.3, 0.2, ['#ffffff', '#ffe27a', '#bfeaff'], 44, 'star', 6, 0.22); }], [3.5, (E) => E.sound('giggle')],
    ].sort((a, b) => a[0] - b[0]),
    every: 0.02,
    rain(t, E) { if (t > 0.45 && t < 3) for (const s of [-1, 1]) E.spark(s * 0.14, 1.15, 0.45, s * (1.4 + Math.random() * 0.9), 2.6 + Math.random() * 1.2, 0.9 + rnd(0.5), { g: 8, size: 0.13 + Math.random() * 0.08, tall: 1.6, life: 0.75 }, any(TEAR)); },
  },
};
/** Yerde açılan halka (staffemotes.js wave ile aynı). */
export function shock(m, t, r = 4.5, life = 0.7) { const k = t / life; m.visible = k > 0 && k < 1; if (m.visible) { const s = 0.3 + r * (1 - (1 - k) ** 2.4); m.scale.set(s, 1, s); m.material.opacity = 0.9 * (1 - k); } }
