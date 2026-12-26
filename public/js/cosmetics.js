// Kozmetiklerin 3D parçaları ve isim plakası çizimi. Geometri ve malzemeler
// modül genelinde paylaşılır; karakterler yalnızca referans tutar.
import * as THREE from 'three';
import { ITEM, RANK_NAMES } from '/shared/cosmetics.js';
import { leagueOf, RANK_STEPS } from '/shared/league.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once, mat, part, cyl, sph, cone, tor, box, tex, star } from './kit.js';
import * as staffOnly from './staffcosmetics.js';
import * as space from './spacecosmetics.js';
import * as winter from './wintercosmetics.js';
import * as tale from './talecosmetics.js';
import * as extra from './shopcosmetics.js';
import * as boss from './bosscosmetics.js';
import * as chars from './charcosmetics.js';

// Yetkili, sezon ve sonradan eklenen mağaza parçaları aynı biçimde kurulur
const staff = {
  HATS: { ...staffOnly.HATS, ...boss.HATS, ...chars.HATS, ...space.HATS, ...winter.HATS, ...tale.HATS, ...extra.HATS }, PLATES: { ...staffOnly.PLATES, ...boss.PLATES, ...chars.PLATES, ...space.PLATES, ...winter.PLATES, ...tale.PLATES, ...extra.PLATES }, BACKS: { ...staffOnly.BACKS, ...boss.BACKS, ...chars.BACKS, ...space.BACKS, ...winter.BACKS, ...tale.BACKS, ...extra.BACKS },
  AURAS: { ...staffOnly.AURAS, ...boss.AURAS }, PATTERNS: { ...staffOnly.PATTERNS, ...boss.PATTERNS, ...chars.PATTERNS, ...space.PATTERNS, ...winter.PATTERNS, ...tale.PATTERNS, ...extra.PATTERNS }, FACES: { ...staffOnly.FACES, ...boss.FACES, ...chars.FACES, ...space.FACES, ...winter.FACES, ...tale.FACES, ...extra.FACES },
};

// Hepsi y=0 kabul edilen baş tepesine (kapsülün üstü) göre yerleşir
const HATS = {
  ...staff.HATS,
  hat_party(g) {
    g.add(part(cone(0.26, 0.62), '#ffd93d', 0, 0.24, 0), part(sph(0.09), '#ff5d8f', 0, 0.56, 0));
    for (const [y, r] of [[0.08, 0.235], [0.24, 0.16]]) { const t = part(tor(r, 0.028), '#ff5d8f', 0, y, 0); t.rotation.x = Math.PI / 2; g.add(t); }
  },
  hat_cap(g) {
    const visor = part(cyl(0.3, 0.3, 0.05), '#c22f4e', 0, -0.1, 0.36); visor.scale.set(1, 1, 0.9);
    g.add(part(sph(0.44, 0, Math.PI * 2, 0, Math.PI / 2), '#e63950', 0, -0.13, 0), visor, part(sph(0.05), '#fff7ea', 0, 0.31, 0));
  },
  hat_daisy(g) {
    g.add(part(cyl(0.025, 0.03, 0.34, 8), '#4f9a3a', 0, 0.12, 0), part(sph(0.11), '#ffcb2e', 0, 0.34, 0.03));
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, p = part(sph(0.1), '#fffdf5', Math.cos(a) * 0.18, 0.34 + Math.sin(a) * 0.18, 0); p.scale.set(1, 1, 0.5); g.add(p); }
  },
  hat_chef(g) {
    g.add(part(cyl(0.33, 0.31, 0.3), '#fffdf7', 0, 0.06, 0));
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; g.add(part(sph(0.2), '#fffdf7', Math.cos(a) * 0.22, 0.33, Math.sin(a) * 0.22)); }
    g.add(part(sph(0.26), '#fffdf7', 0, 0.42, 0));
  },
  hat_bunny(g) {
    for (const s of [-1, 1]) {
      const e = part(sph(0.13), '#fffaf3', s * 0.18, 0.3, 0), i = part(sph(0.08), '#ff9dbb', s * 0.185, 0.29, 0.075);
      e.scale.set(1, 3, 0.75); i.scale.set(1, 3.4, 0.6);
      e.rotation.z = i.rotation.z = -s * 0.18; g.add(e, i);
    }
  },
  hat_viking(g) {
    g.add(part(sph(0.46, 0, Math.PI * 2, 0, Math.PI / 2), '#9aa3b8', 0, -0.17, 0));
    const rim = part(tor(0.44, 0.05), '#d19a2a', 0, -0.13, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
    for (const s of [-1, 1]) {
      const h = part(cone(0.11, 0.46), '#fff3d6', s * 0.56, 0.16, 0); h.rotation.z = -s * 0.35;
      const b = part(sph(0.13), '#fff3d6', s * 0.47, -0.03, 0); g.add(h, b);
    }
  },
  hat_top(g) {
    g.add(part(cyl(0.5, 0.5, 0.05), '#2a2338', 0, -0.06, 0), part(cyl(0.33, 0.3, 0.56), '#2a2338', 0, 0.22, 0), part(cyl(0.312, 0.306, 0.11), '#ff5d8f', 0, 0.02, 0));
  },
  hat_crown(g) {
    const gold = mat('#ffcb2e', { emissive: '#6b4300' });
    g.add(part(cyl(0.34, 0.32, 0.17), gold, 0, 0, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, x = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3;
      g.add(part(cone(0.1, 0.25, 4), gold, x, 0.19, z), part(sph(0.045), i % 2 ? '#ff4d6d' : '#4d96ff', Math.sin(a) * 0.335, 0.01, Math.cos(a) * 0.335));
    }
  },
};

const PATTERNS = {
  ...extra.PLAIN,
  pat_stripes: () => tex('stripes', 64, 256, (g) => { g.fillStyle = '#8d8d8d'; for (let y = 0; y < 256; y += 48) g.fillRect(0, y, 64, 22); }),
  pat_dots: () => tex('dots', 512, 256, (g) => {
    g.fillStyle = '#8a8a8a';
    for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { g.beginPath(); g.ellipse(x * 64 + (y % 2) * 32, y * 46 + 14, 12, 14, 0, 0, 7); g.fill(); }
  }),
  pat_half: () => tex('half', 256, 8, (g) => { g.fillStyle = '#777'; g.fillRect(0, 0, 128, 8); }),
  pat_stars: () => tex('stars', 512, 256, (g) => {
    g.fillStyle = '#7d7d7d';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) star(g, x * 85 + (y % 2) * 42 + 10, y * 66 + 28, 21);
  }),
  pat_zebra: () => tex('zebra', 256, 256, (g) => {
    g.strokeStyle = '#33303c'; g.lineWidth = 13;
    for (let y = -10; y < 280; y += 34) { g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin((x / 256) * Math.PI * 4 + y * 0.6) * 11); g.stroke(); }
  }),
};

export const PLATES = {
  ...staff.PLATES,
  plate_rose: { bg: ['#ffc2d6', '#ff8fb3'], ink: '#5c1230', edge: '#fff' },
  plate_ocean: { bg: ['#8fe6ee', '#4aa9f0'], ink: '#0d2c4d', edge: '#fff' },
  plate_night: { bg: ['#3a2a7a', '#15103d'], ink: '#ffe27a', edge: '#8f7be0', stars: true },
  plate_champion: { bg: ['#ffe58a', '#f2ac1c'], ink: '#4a2c00', edge: '#fff7d6' },
  plate_bronz: { bg: ['#e8a877', '#a8612f'], ink: '#2e1604', edge: '#ffe3cb', shine: true },
  plate_gumus: { bg: ['#f4f7fb', '#a5b1c4'], ink: '#202b3d', edge: '#fff', shine: true },
  plate_altin: { bg: ['#ffe27a', '#e8a510'], ink: '#4a2c00', edge: '#fff6cf', shine: true },
  plate_platin: { bg: ['#a8f3e6', '#35b09c'], ink: '#05332c', edge: '#eafffb', shine: true },
  plate_elmas: { bg: ['#a9d4ff', '#6a6cf5'], ink: '#11124a', edge: '#fff', stars: true, shine: true },
  plate_cup: { bg: ['#ff5d8f', '#7a35ee'], ink: '#fff', edge: '#ffe27a', crown: true, shine: true },
  plate_trial: { bg: ['#ffe58a', '#f7a823', '#ff7a45'], ink: '#4a2100', edge: '#fff8dd', shine: true, mark: clock },
  plate_rainbow: { bg: ['#ff8a8a', '#ffd36b', '#8fe08a', '#7cc4ff', '#c79bff'], ink: '#2b1b4d', edge: '#fff' },
};

/** Yetki rozetinin renkleri; sayfadaki .badge ile aynıdır. */
const BADGES = { owner: ['#ffe27a', '#f0a500', '#3d2500'], admin: ['#b98aff', '#7a35ee', '#ffffff'], mod: ['#7bf3c0', '#17a56d', '#06281b'], bot: ['#e8edf5', '#aab6c9', '#33405a'] };
/** Kronometre işareti. */
function clock(g) {
  g.beginPath(); g.arc(0, 2, 15, 0, 7); g.lineWidth = 5; g.stroke();
  g.beginPath(); g.moveTo(0, -8); g.lineTo(0, 3); g.lineTo(7, 7); g.lineWidth = 4; g.stroke();
  g.fillRect(-5, -23, 10, 6);
}
const crown = (g, x, y, s) => { g.beginPath(); for (const [a, b] of [[-1, -0.55], [-0.45, 0.05], [0, -0.85], [0.45, 0.05], [1, -0.55], [0.78, 0.7], [-0.78, 0.7]]) g.lineTo(x + a * s, y + b * s); g.closePath(); g.fill(); };
const bottle = (g, x, y, s, hole) => {
  g.beginPath(); g.roundRect(x - s * 0.5, y - s * 0.25, s, s * 1.25, s * 0.25); g.fill();
  g.beginPath(); g.roundRect(x - s * 0.58, y - s * 0.55, s * 1.16, s * 0.24, s * 0.1); g.fill();
  g.beginPath(); g.arc(x, y - s * 0.62, s * 0.34, Math.PI, 0); g.fill(); g.beginPath(); g.roundRect(x - s * 0.12, y - s * 1.2, s * 0.24, s * 0.4, s * 0.12); g.fill();
  g.fillStyle = hole; for (let i = 0; i < 3; i++) g.fillRect(x - s * 0.24, y + s * (0.05 + i * 0.26), s * 0.48, s * 0.1);
};
export const LABEL_H = 96, BADGE_H = 52;

/** İsim etiketini 512x96 canvas'a çizer; yetkilide üstüne rozet eklenir. */
export function drawLabel(cv, name, plateId, role = null, league = null) {
  const top = BADGES[role] ? BADGE_H : 0;
  cv.width = 512; cv.height = LABEL_H + top;
  const g = cv.getContext('2d'), P = PLATES[plateId];
  if (top) {
    const [a, b, ink] = BADGES[role], text = (RANK_NAMES[role] || 'Bot').toLocaleUpperCase('tr');
    g.font = '800 32px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(text).width + 62, x = 256 - w / 2, q = g.createLinearGradient(0, 4, 0, 50);
    q.addColorStop(0, a); q.addColorStop(1, b);
    g.beginPath(); g.roundRect(x, 4, w, 46, 14); g.fillStyle = q; g.fill(); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = ink; g.fillText(text, 270, 29);
    if (role === 'bot') { g.beginPath(); g.roundRect(x + 14, 19, 22, 18, 5); g.fill(); g.fillStyle = a; g.fillRect(x + 19, 25, 4, 5); g.fillRect(x + 27, 25, 4, 5); }
    else if (role === 'owner') crown(g, x + 25, 27, 12); else star(g, x + 25, 28, 12);
    g.translate(0, top);
  }
  g.font = '700 54px "Baloo 2", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  let edge = 0;
  if (P) {
    const sign = P.crown || P.mark, pad = sign ? 146 : 64;
    for (let px = 52; g.measureText(name).width > 500 - pad && px > 24; px -= 2) g.font = `700 ${px}px "Baloo 2", sans-serif`;
    const w = g.measureText(name).width + pad, x = 256 - w / 2;
    edge = x - 4;
    const gr = g.createLinearGradient(x, 0, x + (P.bg.length > 2 ? w : 0), P.bg.length > 2 ? 0 : 96);
    P.bg.forEach((c, i) => gr.addColorStop(i / (P.bg.length - 1), c));
    g.beginPath(); g.roundRect(x, 10, w, 76, 38);
    g.fillStyle = gr; g.fill();
    if (P.stars) { g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 9; i++) star(g, x + 20 + ((i * 67) % (w - 40)), 22 + ((i * 29) % 52), 4); }
    if (P.pin) { g.save(); g.clip(); g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = x + 12; i < x + w; i += 18) g.fillRect(i, 10, 2.5, 76); g.restore(); g.beginPath(); g.roundRect(x, 10, w, 76, 38); }
    if (P.shine) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.roundRect(x + 8, 15, w - 16, 28, 20); g.fill(); g.beginPath(); g.roundRect(x, 10, w, 76, 38); }
    g.lineWidth = sign ? 7 : 5; g.strokeStyle = P.edge; g.stroke();
    if (P.crown) { g.fillStyle = P.edge; for (const cx of [x + 42, x + w - 42]) crown(g, cx, 48, 21); }
    if (P.mark) for (const cx of [x + 42, x + w - 42]) { g.save(); g.fillStyle = g.strokeStyle = P.edge; if (P.mark === 'bottle') bottle(g, cx, 48, 26, P.bg[1]); else { g.translate(cx, 48); P.mark(g, P.bg[1]); } g.restore(); }
    g.fillStyle = P.ink; g.fillText(name, 256, 52);
  } else {
    for (let px = 52; g.measureText(name).width > (league !== null ? 440 : 496) && px > 24; px -= 2) g.font = `700 ${px}px "Baloo 2", sans-serif`;
    g.lineWidth = 12; g.strokeStyle = 'rgba(43,27,77,.85)'; g.strokeText(name, 256, 52);
    g.fillStyle = '#fff'; g.fillText(name, 256, 52);
    edge = 256 - g.measureText(name).width / 2 - 34;
  }
  if (league !== null) shield(g, Math.max(32, edge), 48, league);
}
/** Lig kalkanı: isim etiketinin solunda. */
function shield(g, x, y, rank) {
  const { colors: [a, b] } = leagueOf(rank), q = g.createLinearGradient(0, y - 30, 0, y + 32);
  q.addColorStop(0, a); q.addColorStop(1, b);
  g.beginPath(); g.moveTo(x - 25, y - 26); g.lineTo(x + 25, y - 26); g.lineTo(x + 25, y + 6); g.quadraticCurveTo(x + 22, y + 24, x, y + 34); g.quadraticCurveTo(x - 22, y + 24, x - 25, y + 6); g.closePath();
  g.lineWidth = 9; g.strokeStyle = '#2b1b4d'; g.stroke(); g.fillStyle = q; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
  g.font = '800 38px "Baloo 2", sans-serif'; g.fillStyle = '#2b1b4d'; g.fillText(String((rank % RANK_STEPS) + 1), x, y + 3);
}

/**
 * Gruptaki sabit parçaları malzemeye göre tek modelde birleştirir (çizim sayısı düşer).
 * Hareketli olanlar ya alt gruptadır ya da gölgesizdir (light); onlara dokunulmaz.
 */
function fuse(g, id) {
  const sets = new Map();
  for (const m of g.children) if (m.isMesh && m.castShadow) { if (!sets.has(m.material)) sets.set(m.material, []); sets.get(m.material).push(m); }
  let n = 0;
  for (const [material, list] of sets) {
    const key = `fuse${id}${n++}`;
    if (list.length < 2) continue;
    const geo = once(key, () => mergeGeometries(list.map((m) => { m.updateMatrix(); return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); })));
    for (const m of list) m.removeFromParent();
    g.add(part(geo, material, 0, 0, 0));
  }
}
/** Alt gruplar kendi içinde birleşir; grubun hareketi bozulmaz. */
function fuseAll(g, id) {
  fuse(g, id);
  if (tale.DEEP.has(id.split('/')[0])) g.children.filter((c) => c.isGroup).forEach((c, i) => fuseAll(c, `${id}/${i}`));
}
const build = (make, id, y = 0) => {
  if (!make) return null;
  const g = new THREE.Group();
  g.position.y = y;
  g.userData.tick = make(g) || null;
  const it = ITEM[id];
  if (it?.tintOf) extra.tint(g, extra.TINTS[it.tintOf][it.tint]);
  fuseAll(g, id);
  if (g.userData.grip) fuse(g.userData.grip, id + 'grip');
  return g;
};
/** Renk seçeneği, asıl parçanın modelini kullanır. */
const base = (id) => ITEM[id]?.tintOf || id;
export const makeHat = (id) => build(HATS[base(id)], id, 1.5);
export const makeBack = (id) => build(staff.BACKS[base(id)], id);
export const makeAura = (id) => build(staff.AURAS[id], id);

/** Gövde malzemesine desen uygular. Desenin kendi el-ayak rengi varsa onu döndürür. */
export function applyPattern(material, id, color) {
  const S = staff.PATTERNS[id] ? staff.PATTERNS[id]() : null;
  const map = S ? S.map : PATTERNS[id] ? PATTERNS[id]() : null, glow = S?.glow ? map : null;
  if (!!material.map !== !!map || !!material.emissiveMap !== !!glow) material.needsUpdate = true;
  material.map = map; material.emissiveMap = glow; material.emissiveIntensity = S?.glow || 1;
  const gold = id === 'pat_gold';
  material.color.set(gold ? '#ffc93d' : S ? '#ffffff' : color);
  material.emissive.set(gold ? '#6e4500' : glow ? '#ffffff' : '#000000');
  return S?.limb || null;
}
/** Ellerin ayaklardan ayrı rengi (takım elbiseden çıkan ten rengi eller) ya da null. */
export const handOf = (id) => staff.PATTERNS[id]?.().hand || null;
/** Hareketli desenler ortak saate bağlı kayar. */
export function driftPattern(id, t) {
  const d = staff.PATTERNS[id]?.().drift;
  if (d) { const o = staff.PATTERNS[id]().map.offset; o.set((t * d[0]) % 1, (t * d[1]) % 1); }
}

/** Yüzü kurar. Dönen { eyes, blink } göz kırpma içindir. */
export function makeFace(id) {
  const g = new THREE.Group(), ink = '#2b1b4d', eyes = [];
  const special = staff.FACES[id];
  const plate = part(sph(0.3), special ? mat(...special.plate) : id === 'face_robot' ? '#2a2f45' : '#fffaf0', 0, 1.02, 0.27);
  plate.scale.set(1, 0.82, 0.75);
  if (special?.head) { plate.geometry = special.head(); plate.position.set(0, 0, 0); plate.scale.set(1, 1, 1); }
  g.add(plate);
  const eye = (x, r, color, extra) => { const e = part(sph(r), color, x, 1.05, 0.485, extra); e.scale.y = 1.7; g.add(e); eyes.push(e); return e; };
  let blink = true, open = 1.7;
  if (special) {
    g.userData.tick = special.build(g) || null;
    fuseAll(g, id);
    blink = false;
  } else if (id === 'face_happy') {
    for (const s of [-1, 1]) { const a = part(tor(0.065, 0.022, Math.PI), ink, s * 0.11, 1.05, 0.49); g.add(a); }
    const m = part(tor(0.07, 0.022, Math.PI), '#e0457a', 0, 0.96, 0.495); m.rotation.z = Math.PI; g.add(m);
    blink = false;
  } else if (id === 'face_sleepy') {
    for (const s of [-1, 1]) { const a = part(tor(0.065, 0.02, Math.PI), ink, s * 0.11, 1.05, 0.49); a.rotation.z = Math.PI; g.add(a); }
    g.add(part(sph(0.035), ink, 0, 0.95, 0.495));
    blink = false;
  } else if (id === 'face_shades') {
    for (const s of [-1, 1]) { const l = part(box(0.21, 0.14, 0.05), '#1d1829', s * 0.125, 1.06, 0.5); g.add(l); g.add(part(box(0.05, 0.05, 0.012), '#8fd4ff', s * 0.125 - 0.05, 1.09, 0.528)); }
    g.add(part(box(0.08, 0.035, 0.05), '#1d1829', 0, 1.1, 0.5));
    const m = part(tor(0.05, 0.016, Math.PI), ink, 0.02, 0.93, 0.48); m.rotation.z = Math.PI; g.add(m);
    blink = false;
  } else if (id === 'face_cyclops') {
    const e = eye(0, 0.13, '#3aa76d'); e.scale.set(1, 1.05, 0.5); open = 1.05;
    const p = part(sph(0.07), ink, 0, 1.05, 0.535); p.scale.z = 0.5; g.add(p); eyes.push(p);
  } else if (id === 'face_robot') {
    for (const s of [-1, 1]) g.add(part(box(0.1, 0.09, 0.04), '#5ff2ff', s * 0.11, 1.07, 0.485, { emissive: '#2fc8dc' }));
    for (let i = -1; i <= 1; i++) g.add(part(box(0.035, 0.045, 0.03), '#5ff2ff', i * 0.055, 0.94, 0.485, { emissive: '#2fc8dc' }));
    blink = false;
  } else {
    eye(-0.11, 0.06, ink); eye(0.11, 0.06, ink);
  }
  return { group: g, eyes: blink ? eyes : [], open };
}
