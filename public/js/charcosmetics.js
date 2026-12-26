// Karakter paketleri: Korsan, Ninja, Dinozor, Şövalye, Aşçı, Robot (mağaza) ile
// Gizli Ajan (yönetici) ve Şerif (moderatör). İfadeleri charshows.js içindedir.
import * as THREE from 'three';
import { once, mat, part, cyl, sph, cone, tor, box, tex, star } from './kit.js';
import { TAU, SKIN, put, still, glow, strand, suit, skull, on } from './bosscosmetics.js';

const { sin, cos, abs, max, PI } = Math;
const INK = '#221a2b', EAR = '#f7b48f', GOLD = '#ffc928';
const gold = () => mat(GOLD, { emissive: '#7a4e00' });
/** Başı saran eğri şerit: a radyan sağa ve sola uzanır, ön yüz +z'dir. */
export const band = (r, h, a, r2 = r) => once(`band${r},${h},${a},${r2}`, () => new THREE.CylinderGeometry(r2, r, h, 32, 1, a >= PI, -a, a * 2));
export const half = (r, a = PI / 2) => sph(r, 0, TAU, 0, a);
const add = (g, ...l) => { g.add(...l); return g; };

// ---- Ortak yüz parçaları ----
export const ears = (g, skin = SKIN) => { for (const s of [-1, 1]) g.add(put(part(sph(0.11), skin, s * 0.475, 1.04, 0.02), 0, 0, 0, 0.6, 1, 0.9), put(part(sph(0.06), EAR, s * 0.515, 1.04, 0.055), 0, 0, 0, 0.6, 1, 0.8)); };
export const nose = (g, k = 1, c = '#fbb892') => g.add(put(part(sph(0.05), c, ...on(0, 0.99, 0.014)), 0, 0, 0, 1.15 * k, 0.85 * k, 0.95 * k));
export const blush = (g, c = '#ffb59c') => { for (const s of [-1, 1]) g.add(put(part(sph(0.065), c, ...on(s * 0.255, 0.95, -0.008)), 0, s * 0.56, 0, 1, 0.72, 0.24)); };
/** Kapaklı göz çifti; lids: göz kapağının indiği açı (küçük = açık). Göz kırpan tick döner. */
export function eyes(g, { iris = '#6a4a2c', lids = [0.95, 0.95], skin = '#f8c39d', lash = INK, r = 0.1, x = 0.145, y = 1.09, sides = [-1, 1], tilt = 0 }) {
  const list = sides.map((s) => {
    const e = new THREE.Group(); e.position.set(...on(s * x, y, -0.02)); e.rotation.set(0, s * 0.3, s * tilt);
    e.add(put(part(sph(r), '#ffffff', 0, 0, 0), 0, 0, 0, 1, 1.06, 0.5), put(part(sph(r * 0.64), iris, -s * r * 0.18, -r * 0.1, r * 0.24), 0, 0, 0, 1, 1.05, 0.56), put(part(sph(r * 0.4), INK, -s * r * 0.2, -r * 0.1, r * 0.45), 0, 0, 0, 1, 1.05, 0.5));
    e.add(still(part(sph(r * 0.14), '#ffffff', r * 0.2 - s * r * 0.18, r * 0.04, r * 0.64)));
    const lid = (a) => { const l = new THREE.Group(); l.scale.set(1.04, 1.1, 0.66); l.add(part(half(r, a), skin, 0, 0, 0), put(part(tor(r * sin(a), 0.008, PI), lash, 0, r * cos(a), 0), PI / 2)); e.add(l); return l; };
    const open = lid(lids[s < 0 ? 0 : 1]), shut = lid(2.1); shut.visible = false; g.add(e); return [open, shut];
  });
  return (t) => { const c = t % 3.7 < 0.12; for (const [o, s] of list) { o.visible = !c; s.visible = c; } };
}
export const brows = (g, key, c, dy = 0, slant = 0.02, r = 0.024) => { for (const s of [-1, 1]) g.add(part(strand(key + s, [on(s * 0.25, 1.235 + dy, 0.01), on(s * 0.155, 1.26 + dy, 0.014), on(s * 0.06, 1.235 + dy - slant, 0.014)], r), c, 0, 0, 0)); };

export const FACES = {
  face_kor: { plate: [SKIN], head: skull, build(g) {
    ears(g); nose(g, 1.25, '#f2a07c'); blush(g, '#f29a7c');
    // Kızıl sakal: çeneyi saran kabuk ve kıvrımlar
    const red = '#b5491f', dark = '#8f3513';
    g.add(part(once('sakal', () => new THREE.LatheGeometry([[0.466, 0.74], [0.5, 0.78], [0.512, 0.84], [0.505, 0.9], [0.485, 0.935]].map((p) => new THREE.Vector2(...p)), 32, -1.45, 2.9)), red, 0, 0, 0));
    for (let i = -4; i <= 4; i++) { const a = i * 0.31; g.add(put(part(sph(0.085), i % 2 ? dark : red, sin(a) * 0.475, 0.79 - (4 - abs(i)) * 0.012, cos(a) * 0.475), 0, a, 0, 1, 1.1, 0.7)); }
    for (const s of [-1, 1]) g.add(part(strand('korbiyik' + s, [on(s * 0.01, 0.945, 0.03), on(s * 0.1, 0.94, 0.045), on(s * 0.19, 0.915, 0.04), on(s * 0.27, 0.955, 0.03)], 0.04, 0.2), dark, 0, 0, 0));
    g.add(put(part(box(0.15, 0.045, 0.03), '#fffaf0', 0, 0.878, 0.505), 0.1), part(box(0.04, 0.047, 0.034), gold(), 0.035, 0.878, 0.506));
    // Göz bandı ve kayışı
    const p = on(-0.145, 1.09, 0.005); g.add(put(part(cyl(0.105, 0.115, 0.035, 26), INK, ...p), PI / 2, 0, 0.3), put(part(tor(0.473, 0.016), INK, 0, 1.14, 0), PI / 2, 0.22));
    g.add(part(strand('korkas', [on(0.06, 1.245, 0.012), on(0.15, 1.285, 0.014), on(0.26, 1.235, 0.012)], 0.03), dark, 0, 0, 0));
    g.add(put(part(tor(0.05, 0.012), gold(), -0.5, 0.93, 0.05), 0, PI / 2));
    return eyes(g, { iris: '#3a86b8', lids: [1, 0.95], sides: [1] });
  } },
  face_nin: { plate: ['#262a45'], head: skull, build(g) {
    g.add(part(band(0.478, 0.17, 0.95), SKIN, 0, 1.095, 0));
    for (const y of [1.005, 1.185]) g.add(put(part(tor(0.476, 0.016, 1.9), '#1a1d33', 0, y, 0), PI / 2, 0, PI / 2 - 0.95));
    g.add(part(strand('ninmaske', [on(-0.2, 0.93, 0.004), on(0, 0.9, 0.012), on(0.2, 0.93, 0.004)], 0.014), '#1a1d33', 0, 0, 0), part(strand('ninmaske2', [on(-0.16, 0.86, 0.004), on(0, 0.835, 0.01), on(0.16, 0.86, 0.004)], 0.012), '#1a1d33', 0, 0, 0));
    for (const s of [-1, 1]) g.add(part(strand('ninkas' + s, [on(s * 0.25, 1.185, 0.014), on(s * 0.14, 1.165, 0.02), on(s * 0.05, 1.135, 0.018)], 0.02), INK, 0, 0, 0));
    return eyes(g, { iris: '#c0392f', lids: [1.18, 1.18], r: 0.08, y: 1.085, x: 0.14, tilt: 0.12 });
  } },
  face_din: { plate: ['#57b947'], head: skull, build(g) {
    g.add(put(part(sph(0.3), '#fff3cf', 0, 0.99, 0.27), 0, 0, 0, 1.02, 0.72, 0.82));
    const list = [-1, 1].map((s) => { const e = new THREE.Group(); e.position.set(s * 0.115, 1.03, 0.482); e.add(put(part(sph(0.052), INK, 0, 0, 0), 0, 0, 0, 1, 1.35, 0.6), still(part(sph(0.017), '#ffffff', 0.016, 0.028, 0.03))); g.add(e); return e; });
    for (const s of [-1, 1]) g.add(put(part(sph(0.042), '#ff9f8f', s * 0.2, 0.955, 0.445), 0, s * 0.6, 0, 1, 0.7, 0.35), put(part(cone(0.02, 0.055, 6), '#ffffff', s * 0.045, 0.905, 0.505), PI));
    g.add(put(part(tor(0.065, 0.015, PI), '#8a2f3a', 0, 0.955, 0.503), 0, 0, PI));
    return (t) => { const c = t % 3.3 < 0.12 ? 0.12 : 1; for (const e of list) e.scale.y = c; };
  } },
  face_sov: { plate: ['#aeb9ca'], head: skull, build(g) {
    const steel = '#c9d2df', dark = '#6f7c92';
    g.add(part(band(0.487, 0.1, 1.05), '#12141f', 0, 1.1, 0));
    g.add(part(band(0.5, 0.2, 1.15, 0.492), steel, 0, 0.945, 0), part(band(0.503, 0.03, 1.15), gold(), 0, 1.045, 0), part(band(0.492, 0.03, 1.15), gold(), 0, 1.16, 0));
    g.add(put(part(box(0.045, 0.36, 0.05), gold(), 0, 1.03, 0.498), 0, PI / 4));
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const a = s * (0.24 + i * 0.17); g.add(put(part(cyl(0.017, 0.017, 0.02, 10), '#2a3042', sin(a) * 0.499, 0.91 + j * 0.06, cos(a) * 0.499), PI / 2, 0, -a)); } g.add(put(part(cyl(0.075, 0.075, 0.05, 20), dark, s * 0.485, 1.09, 0), 0, 0, PI / 2), part(sph(0.032), gold(), s * 0.515, 1.09, 0)); }
    const e = [-1, 1].map((s) => { const m = still(put(part(sph(0.04), mat('#8fe6ff', { emissive: '#3fc4f0' }), s * 0.14, 1.1, 0.47), 0, s * 0.3, 0, 1.25, 0.75, 0.6)); g.add(m); return m; });
    return (t) => { const c = t % 4.1 < 0.12 ? 0.1 : 0.75; for (const m of e) m.scale.y = c; };
  } },
  face_asc: { plate: [SKIN], head: skull, build(g) {
    ears(g); nose(g, 1.4, '#f7a283'); blush(g, '#ff9f8a'); brows(g, 'asckas', '#3b2a22', 0.02, -0.005, 0.022);
    for (const s of [-1, 1]) g.add(part(strand('ascbiyik' + s, [on(s * 0.005, 0.938, 0.03), on(s * 0.09, 0.925, 0.04), on(s * 0.18, 0.93, 0.035), on(s * 0.245, 0.985, 0.03), on(s * 0.215, 1.02, 0.03)], 0.034, 0.25), '#3b2a22', 0, 0, 0), put(part(sph(0.13), '#3b2a22', s * 0.415, 1.24, -0.05), 0, 0, 0, 0.6, 0.9, 1.2));
    g.add(put(part(band(0.488, 0.2, 1.5, 0.478), '#3b2a22', 0, 1.2, 0), 0, PI));
    g.add(put(part(tor(0.05, 0.013, PI), '#9c3a44', ...on(0, 0.89, 0.006)), 0.1, 0, PI), put(part(sph(0.026), '#3b2a22', ...on(0, 0.812, 0.004)), 0, 0, 0, 1, 1.3, 0.5));
    return eyes(g, { iris: '#7a4a24', lids: [0.7, 0.7] });
  } },
  face_rob: { plate: ['#b8c4d6'], head: skull, build(g) {
    g.add(part(band(0.488, 0.36, 0.9), '#5d6a80', 0, 1.03, 0), part(band(0.493, 0.31, 0.84), '#101b2e', 0, 1.03, 0));
    const led = mat('#5ff2ff', { emissive: '#28c8e0' }), at = (a, y, w, h, r = 0.498) => still(put(part(box(w, h, 0.014), led, sin(a) * r, y, cos(a) * r), 0, a));
    const e = [-1, 1].map((s) => { const m = at(s * 0.32, 1.085, 0.11, 0.1); g.add(m); return m; });
    const bars = [-3, -2, -1, 0, 1, 2, 3].map((i) => { const m = at(i * 0.095, 0.945, 0.03, 0.05); g.add(m); return m; });
    for (const s of [-1, 1]) g.add(put(part(cyl(0.1, 0.1, 0.09, 6), '#ff8a2b', s * 0.5, 1.05, 0), 0, 0, PI / 2), put(part(cyl(0.05, 0.05, 0.12, 14), '#5d6a80', s * 0.52, 1.05, 0), 0, 0, PI / 2));
    return (t, run) => {
      const c = t % 3.1 < 0.14 ? 0.12 : 1, look = Math.round(sin(t * 0.7) * 1.4) * 0.035; e.forEach((m, i) => { const a = (i ? 0.32 : -0.32) + look; m.scale.y = c; m.position.x = sin(a) * 0.498; m.position.z = cos(a) * 0.498; m.rotation.y = a; });
      bars.forEach((m, i) => { m.scale.y = 0.35 + abs(sin(t * (5 + run * 6) + i * 1.7)) * 1.1; });
    };
  } },
  face_ajan: { plate: [SKIN], head: skull, build(g) {
    ears(g); nose(g, 0.95); brows(g, 'ajankas', '#1f1a22', 0.005, 0.012, 0.02);
    g.add(part(band(0.494, 0.115, 0.78, 0.5), '#0f0e16', 0, 1.09, 0), part(band(0.5, 0.018, 0.8), '#2c2a3a', 0, 1.15, 0));
    for (const s of [-1, 1]) g.add(part(strand('ajansap' + s, [on(s * 0.34, 1.12, 0.012), on(s * 0.44, 1.11, 0.01), [s * 0.485, 1.09, 0.04]], 0.013, 0.8), '#2c2a3a', 0, 0, 0));
    const scan = still(part(box(0.03, 0.095, 0.012), mat('#ff3b4e', { emissive: '#ff1030' }), 0, 1.09, 0.5)); g.add(scan);
    g.add(part(strand('ajanagiz', [on(-0.08, 0.9, 0.003), on(0.01, 0.894, 0.005), on(0.1, 0.912, 0.003)], 0.013, 0.5), '#9c4a4a', 0, 0, 0), put(part(sph(0.05), '#f3bd98', ...on(0, 0.825, -0.012)), 0, 0, 0, 1.4, 0.7, 0.5));
    // Kulaklık ve boyna inen kıvırcık teli
    g.add(part(sph(0.04), '#f4f4f8', 0.525, 1.03, 0.07)); for (let i = 0; i < 6; i++) g.add(put(part(tor(0.022, 0.008), '#f4f4f8', 0.515 - i * 0.006, 0.985 - i * 0.034, 0.05 - i * 0.012), PI / 2.4));
    return (t) => { const a = sin(t * 1.9) * 0.62; scan.position.set(sin(a) * 0.5, 1.09, cos(a) * 0.5); scan.rotation.y = a; };
  } },
  face_serif: { plate: [SKIN], head: skull, build(g) {
    ears(g); nose(g, 1.2, '#f5a583'); brows(g, 'serifkas', '#7c7f8c', 0, 0.03, 0.032);
    for (const s of [-1, 1]) g.add(part(strand('serifbiyik' + s, [on(s * 0.0, 0.95, 0.03), on(s * 0.09, 0.945, 0.05), on(s * 0.17, 0.9, 0.045), on(s * 0.205, 0.815, 0.03)], 0.052, 0.4), '#8d909e', 0, 0, 0));
    g.add(part(strand('serifcop', [[0.06, 0.895, 0.5], [0.16, 0.885, 0.6], [0.24, 0.88, 0.68]], 0.012, 0.9), '#e2c069', 0, 0, 0), put(part(sph(0.06), '#f3bd98', ...on(0, 0.82, -0.01)), 0, 0, 0, 1.4, 0.6, 0.5));
    return eyes(g, { iris: '#4b7fa6', lids: [1.3, 1.22], r: 0.09 });
  } },
};

// ---- Başlıklar: y=0 baş tepesi ----
const ribbon = (key, w, l) => once(key, () => new THREE.PlaneGeometry(w, l, 1, 6).translate(0, -l / 2, 0));
const cloth = (c) => once('kumas' + c, () => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
export const HATS = {
  hat_nin(g) {
    g.add(part(band(0.49, 0.11, PI), '#c8283c', 0, -0.225, 0), put(part(band(0.5, 0.095, 0.36), '#c3ccd9', 0, -0.225, 0), 0));
    for (const s of [-1, 1]) g.add(part(sph(0.018), '#6f7c92', sin(s * 0.3) * 0.505, -0.225, cos(0.3) * 0.505));
    g.add(put(part(tor(0.03, 0.01), '#6f7c92', 0, -0.225, 0.507), 0), part(sph(0.075), '#a51d30', 0, -0.225, -0.5));
    const tails = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.04, -0.225, -0.53); p.add(part(ribbon('ninkurdele', 0.12, 0.62), cloth('#c8283c'), 0, 0, 0)); g.add(p); return [p, s]; });
    // Saç topuzu
    g.add(put(part(half(0.475, 0.75), '#1c1f35', 0, -0.45, 0), -0.1), part(sph(0.1), '#1c1f35', 0, 0.06, -0.06), put(part(tor(0.075, 0.022), '#c8283c', 0, 0.0, -0.055), PI / 2));
    return (t, run) => { for (const [p, s] of tails) p.rotation.set(0.35 + run * 0.95 + sin(t * (3 + run * 9) + s) * (0.08 + run * 0.12), 0, s * (0.22 + sin(t * 2.3 + s) * 0.08)); };
  },
  hat_din(g) {
    const green = '#57b947', dark = '#3d8f33';
    g.add(put(part(half(0.505, 1.15), green, 0, -0.45, -0.01), -0.28));
    const h = new THREE.Group(); h.position.set(0, -0.04, 0.2); g.add(h);
    h.add(put(part(sph(0.34), green, 0, 0, 0), 0, 0, 0, 1, 0.52, 1.12), put(part(sph(0.33), '#8ed67d', 0, -0.055, 0.015), 0, 0, 0, 0.98, 0.4, 1.1));
    for (const s of [-1, 1]) {
      h.add(part(sph(0.03), dark, s * 0.1, 0.1, 0.33), part(sph(0.105), green, s * 0.17, 0.17, -0.02), part(sph(0.08), '#fffdf0', s * 0.185, 0.19, 0.05), put(part(sph(0.042), INK, s * 0.19, 0.195, 0.113), 0, 0, 0, 0.7, 1.2, 0.6));
      for (let i = 0; i < 3; i++) { const a = s * (0.2 + i * 0.36); h.add(put(part(cone(0.03, 0.085, 6), '#fffdf0', sin(a) * 0.31, -0.155, cos(a) * 0.34), PI)); }
    }
    for (let i = 0; i < 4; i++) { const a = 0.05 + i * 0.42; g.add(put(part(cone(0.1 - i * 0.008, 0.22, 4), '#ff9a3c', 0, -0.45 + cos(a) * 0.56, -sin(a) * 0.56), -a, 0, 0, 0.6, 1, 1)); }
    return (t, run) => { h.rotation.x = -abs(sin(t * (1.6 + run * 8))) * (0.05 + run * 0.09); };
  },
  hat_sov(g) {
    g.add(put(part(half(0.505, 1.3), '#aeb9ca', 0, -0.45, 0), 0), part(band(0.505, 0.05, PI), gold(), 0, -0.32, 0), put(part(tor(0.505, 0.028, PI), gold(), 0, -0.45, 0), 0, PI / 2));
    const plume = new THREE.Group(); plume.position.set(0, 0.06, -0.02); g.add(plume);
    plume.add(part(cyl(0.05, 0.06, 0.1, 14), gold(), 0, 0, 0));
    for (const [i, c] of ['#d3203f', '#a8142f', '#e8455f'].entries()) plume.add(part(strand('sorguc' + i, [[(i - 1) * 0.03, 0.02, 0.02], [(i - 1) * 0.06, 0.3, -0.03], [(i - 1) * 0.08, 0.36, -0.28], [(i - 1) * 0.07, 0.12, -0.52], [(i - 1) * 0.05, -0.12, -0.6]], 0.095, 0.3), c, 0, 0, 0));
    return (t, run) => { plume.rotation.x = sin(t * (2 + run * 11)) * (0.04 + run * 0.08) + run * 0.08; };
  },
  hat_rob(g) {
    g.add(part(half(0.495, 1), '#8d9bb2', 0, -0.45, 0), put(part(tor(0.42, 0.03), '#ff8a2b', 0, -0.18, 0), PI / 2), part(cyl(0.11, 0.16, 0.08, 20), '#5d6a80', 0, 0.06, 0));
    const a = new THREE.Group(); a.position.y = 0.1; g.add(a); a.add(part(cyl(0.018, 0.024, 0.3, 8), '#5d6a80', 0, 0.15, 0));
    const tip = still(part(sph(0.07), mat('#ff5a4a', { emissive: '#d01c10' }), 0, 0.33, 0)); a.add(tip);
    for (const y of [0.1, 0.17]) a.add(put(part(tor(0.045, 0.011), '#b8c4d6', 0, y, 0), PI / 2));
    for (let i = 0; i < 6; i++) { const q = (i * TAU) / 6; g.add(part(sph(0.026), '#e6ecf5', sin(q) * 0.33, -0.1, cos(q) * 0.33)); }
    return (t, run) => { a.rotation.z = sin(t * (4 + run * 14)) * (0.05 + run * 0.16); tip.scale.setScalar(t % 1 < 0.5 ? 1.15 : 0.8); };
  },
  hat_ajan(g) {
    const c = '#1f1a22', c2 = '#332b38';
    g.add(put(part(half(0.482, 1.16), c, 0, -0.45, -0.005), -0.46));
    [-0.26, -0.13, 0, 0.13, 0.26].forEach((x, i) => g.add(part(strand('ajansac' + i, [[x, -0.12 - abs(x) * 0.25, 0.33], [x * 1.05, 0.045 - abs(x) * 0.2, 0.2], [x * 0.9, 0.05 - abs(x) * 0.18, -0.1], [x * 0.7, -0.12, -0.36]], 0.075, 0.45), i % 2 ? c2 : c, 0, 0, 0)));
  },
  hat_serif(g) {
    const brown = '#7a4a26', dark = '#4d2b13', h = new THREE.Group(); h.position.set(0, -0.04, -0.01); g.add(h);
    const brim = once('serifkenar', () => { const b = new THREE.RingGeometry(0.28, 0.72, 44, 5).rotateX(-PI / 2), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, x * x * 0.42); p.setZ(i, p.getZ(i) * 0.86); } b.computeVertexNormals(); return b; });
    h.add(part(brim, once('serifkece', () => new THREE.MeshLambertMaterial({ color: brown, side: THREE.DoubleSide })), 0, 0, 0), put(part(cyl(0.29, 0.38, 0.4), brown, 0, 0.18, 0), 0, 0, 0, 1, 1, 0.92), put(part(cyl(0.372, 0.386, 0.085), dark, 0, 0.045, 0), 0, 0, 0, 1, 1, 0.93));
    for (const s of [-1, 1]) h.add(put(part(sph(0.17), brown, s * 0.13, 0.38, 0), 0, 0, 0, 1, 0.5, 1.5));
    const st = part(once('yildiz3', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 + PI / 2, r = i % 2 ? 0.045 : 0.1; s[i ? 'lineTo' : 'moveTo'](cos(a) * r, sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: false }); }), gold(), 0, 0.1, 0.345); st.rotation.x = -0.18; h.add(st);
    g.add(put(part(half(0.478, 1.25), '#8d909e', 0, -0.45, -0.01), -0.62));
    return (t, run) => { h.position.y = -0.04 + run * abs(sin(t * 15)) * 0.03; };
  },
};

// ---- Kıyafetler: ön yüz x = w/4, bel y = 0.5h altı ----
export const wear = (key, { limb, hand = null, top }, draw) => ({ limb, hand, map: tex(key, 1024, 512, (g, w, h) => {
  const cx = w / 4, y0 = h * 0.5, poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (const [x, y] of p) g.lineTo(cx + x, y); g.closePath(); g.fill(); };
  const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(cx + x, y, r, 0, TAU); g.fill(); }, bar = (c, y, k) => { g.fillStyle = c; g.fillRect(0, y, w, k); };
  bar(top, 0, h); draw(g, { w, h, cx, y0, poly, dot, bar });
}) });
export const PATTERNS = {
  pat_kor: () => wear('korkiyafet', { limb: '#2a1a16', hand: SKIN, top: SKIN }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    for (let i = 0; i < 8; i++) bar(i % 2 ? '#d8344a' : '#fff6e8', y0 + i * 18, 18);
    bar('#fff6e8', y0 - 6, 12);
    // Açık yelek
    g.fillStyle = '#3a2620'; g.fillRect(0, y0, cx - 74, 120); g.fillRect(cx + 74, y0, w - cx - 74, 120);
    for (const s of [-1, 1]) { poly('#5a3a2c', [s * 74, y0], [s * 92, y0], [s * 84, y0 + 120], [s * 66, y0 + 120]); for (const y of [30, 62, 94]) dot(GOLD, s * 98, y0 + y, 7); }
    bar('#241612', y0 + 112, 34); g.fillStyle = GOLD; g.fillRect(cx - 34, y0 + 106, 68, 46); g.fillStyle = '#241612'; g.fillRect(cx - 19, y0 + 118, 38, 22); bar('#4a4660', y0 + 146, h);
  }),
  pat_nin: () => wear('ninkiyafet', { limb: '#1c1f35', hand: '#1c1f35', top: '#262a45' }, (g, { w, h, cx, y0, poly, bar }) => {
    bar('#2b3052', y0, h); g.fillStyle = 'rgba(255,255,255,.05)'; for (let x = 0; x < w; x += 22) g.fillRect(x, y0, 9, h);
    poly('#d9dff0', [-60, y0 - 6], [60, y0 - 6], [0, y0 + 74]); poly('#14172b', [58, y0 - 6], [92, y0 - 6], [-66, y0 + 116], [-86, y0 + 104]); poly('#14172b', [-58, y0 - 6], [-92, y0 - 6], [-8, y0 + 66], [16, y0 + 50]);
    bar('#c8283c', y0 + 104, 32); bar('#9c1a2c', y0 + 130, 6); poly('#c8283c', [-22, y0 + 98], [22, y0 + 98], [22, y0 + 142], [-22, y0 + 142]); poly('#a51d30', [-12, y0 + 140], [4, y0 + 140], [-14, y0 + 196], [-36, y0 + 190]); poly('#c8283c', [4, y0 + 140], [18, y0 + 140], [36, y0 + 184], [14, y0 + 194]);
  }),
  pat_din: () => wear('dinkiyafet', { limb: '#3d8f33', top: '#57b947' }, (g, { w, h, cx, y0, bar }) => {
    let s = 9; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 34; i++) { const x = (w * 0.45 + r() * w * 0.6) % w, y = r() * h, q = 9 + r() * 17; g.fillStyle = '#48a53a'; for (const d of [-w, 0]) { g.beginPath(); g.ellipse(x + d, y, q, q * 0.8, 0, 0, TAU); g.fill(); } }
    g.fillStyle = '#fff0bf'; g.beginPath(); g.ellipse(cx, h * 0.62, 118, h * 0.27, 0, 0, TAU); g.fill();
    g.save(); g.clip(); g.fillStyle = '#f0d58c'; for (let y = h * 0.4; y < h; y += 26) g.fillRect(cx - 130, y, 260, 7); g.restore();
  }),
  pat_sov: () => wear('sovkiyafet', { limb: '#7d8aa0', top: '#aeb9ca' }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    for (let y = y0 - 10; y < h; y += 14) for (let x = 0; x < w; x += 16) { g.strokeStyle = '#66738a'; g.lineWidth = 3; g.beginPath(); g.arc(x + ((y / 14) | 0) % 2 * 8, y, 7, 0, PI); g.stroke(); }
    poly('#2b52b8', [-92, y0 - 8], [92, y0 - 8], [80, h], [-80, h]); poly('#3d6ad8', [-92, y0 - 8], [0, y0 - 8], [0, h], [-80, h]);
    g.strokeStyle = GOLD; g.lineWidth = 8; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 88, y0 - 8); g.lineTo(cx + s * 77, h); g.stroke(); }
    g.fillStyle = GOLD; star(g, cx, y0 + 50, 38); bar('#6b3d1c', y0 + 104, 24); g.fillStyle = GOLD; g.fillRect(cx - 24, y0 + 99, 48, 34); g.fillStyle = '#6b3d1c'; g.fillRect(cx - 12, y0 + 109, 24, 14);
    for (const x of [-w * 0.25 + 40, w * 0.25 + 30]) dot('#dfe6f0', x, y0 + 20, 26);
  }),
  pat_asc: () => wear('asckiyafet', { limb: '#3a3a48', hand: SKIN, top: SKIN }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    bar('#fffdf7', y0, h); g.strokeStyle = '#d9d6e2'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 62, y0 + 24); g.lineTo(cx - 52, h * 0.82); g.stroke();
    for (const y of [48, 80, 112]) for (const s of [-1, 1]) dot('#2f3547', s * 34, y0 + y, 8);
    bar('#d8344a', y0 - 8, 22); poly('#d8344a', [-40, y0 + 6], [40, y0 + 6], [0, y0 + 40]); poly('#b3223a', [-10, y0 + 24], [10, y0 + 24], [24, y0 + 66], [-22, y0 + 60]);
    bar('#e9e6f0', y0 + 128, 8);
    for (let y = y0 + 140; y < h; y += 14) for (let x = 0; x < w; x += 16) { g.fillStyle = ((x / 16 + ((y - y0) / 14 | 0)) & 1) ? '#3a3a48' : '#f4f2f8'; g.fillRect(x, y, 16, 14); }
  }),
  pat_rob: () => wear('robkiyafet', { limb: '#5d6a80', top: '#b8c4d6' }, (g, { w, h, cx, y0, dot, bar }) => {
    bar('#a7b4c8', y0 - 6, h); bar('#ff8a2b', y0 - 6, 14); g.strokeStyle = '#7d8aa3'; g.lineWidth = 4; for (let x = 0; x < w; x += 128) { g.beginPath(); g.moveTo(x, y0 + 8); g.lineTo(x, h); g.stroke(); } bar('#7d8aa3', y0 + 122, 5);
    for (let x = 16; x < w; x += 128) for (const y of [22, 108]) dot('#e6ecf5', x - cx, y0 + y, 6), dot('#e6ecf5', x - cx + 96, y0 + y, 6);
    g.fillStyle = '#3d4860'; g.beginPath(); g.roundRect(cx - 84, y0 + 20, 168, 92, 14); g.fill(); g.fillStyle = '#101b2e'; g.beginPath(); g.roundRect(cx - 74, y0 + 30, 92, 50, 8); g.fill();
    g.strokeStyle = '#5ff2ff'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); [[-70, 56], [-48, 56], [-38, 38], [-26, 72], [-16, 56], [12, 56]].forEach(([x, y]) => g.lineTo(cx + x, y0 + y)); g.stroke();
    for (const [i, c] of ['#ff5a4a', '#ffd23d', '#4fe08a'].entries()) dot(c, 34 + i * 18, y0 + 44, 7);
    dot('#e6ecf5', 52, y0 + 78, 19); g.strokeStyle = '#ff5a4a'; g.beginPath(); g.moveTo(cx + 52, y0 + 78); g.lineTo(cx + 63, y0 + 66); g.stroke(); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#ff8a2b' : '#2a3347'; g.fillRect(cx - 72 + i * 18, y0 + 90, 18, 10); }
  }),
  pat_ajan: () => suit('ajantakim', { cloth: '#17151f', lapel: '#24212f', edge: '#08070c', button: '#3b3648', shoe: '#0d0b12', bow: true, weave(g, w, h, top) { g.fillStyle = 'rgba(120,130,190,.08)'; for (let y = top; y < h; y += 6) g.fillRect(0, y, w, 2); } }),
  pat_serif: () => wear('serifkiyafet', { limb: '#3f2312', hand: SKIN, top: SKIN }, (g, { w, h, cx, y0, poly, dot, bar }) => {
    bar('#e6d3a7', y0, h); g.strokeStyle = '#cdb27a'; g.lineWidth = 3; for (let x = 0; x < w; x += 26) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, h); g.stroke(); }
    g.fillStyle = '#6a3b1c'; g.fillRect(0, y0, cx - 60, 124); g.fillRect(cx + 60, y0, w - cx - 60, 124); for (const s of [-1, 1]) poly('#4d2912', [s * 60, y0], [s * 74, y0], [s * 98, y0 + 124], [s * 84, y0 + 124]);
    poly('#c8283c', [-74, y0 - 8], [74, y0 - 8], [0, y0 + 58]); for (const [x, y] of [[-36, 6], [0, 4], [36, 6], [-17, 22], [17, 22], [0, 38]]) dot('#ffffff', x, y0 + y, 5);
    g.fillStyle = '#9a6a10'; star(g, cx + 128, y0 + 56, 37); g.fillStyle = GOLD; star(g, cx + 128, y0 + 54, 33); dot('#fff3b8', 128, y0 + 55, 9);
    bar('#33190a', y0 + 122, 28); g.fillStyle = GOLD; g.beginPath(); g.ellipse(cx, y0 + 136, 32, 21, 0, 0, TAU); g.fill(); g.fillStyle = '#9a6a10'; star(g, cx, y0 + 137, 13); bar('#3c5a8c', y0 + 150, h);
  }),
};

// ---- Sırt ve elde taşınanlar (userData.grip sağ eli izler) ----
const blade = (key, w, l, curve, tip = 0.12) => once(key, () => {
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.quadraticCurveTo(-w / 2 - curve, l / 2, curve * 0.3, l); s.lineTo(curve * 0.3 + w * tip * 4, l * 0.93); s.quadraticCurveTo(w / 2 + w * 0.7 - curve, l / 2, w / 2, 0); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 12 }).translate(0, 0, -0.011);
});
const grip = (g) => { const c = new THREE.Group(); g.userData.grip = c; return c; };
export const BACKS = {
  back_kor(g) {
    const c = grip(g), h = new THREE.Group(); h.rotation.set(0.95, 0, 0); c.add(h); h.position.set(0.05, 0, 0.04);
    add(h, put(part(blade('pala', 0.11, 0.66, 0.1), '#dfe6f0', 0, 0.1, 0), 0, PI / 2), part(cyl(0.03, 0.03, 0.2, 12), '#4d2912', 0, -0.02, 0), put(part(cyl(0.1, 0.1, 0.025, 22), gold(), 0, 0.09, 0), 0, 0, 0, 0.6, 1, 1), part(sph(0.042), gold(), 0, -0.13, 0), put(part(tor(0.1, 0.018, PI), gold(), 0, -0.01, 0.0), 0, PI / 2, -PI / 2));
  },
  back_nin(g) {
    for (const s of [-1, 1]) {
      const k = new THREE.Group(); k.position.set(0, 0.86, -0.5 - (s > 0 ? 0.05 : 0)); k.rotation.z = s * 0.75; g.add(k);
      add(k, put(part(cyl(0.05, 0.045, 0.8, 14), '#14172b', 0, -0.08, 0), 0, 0, 0, 1, 1, 0.6), put(part(cyl(0.09, 0.09, 0.025, 20), gold(), 0, 0.33, 0), 0, 0, 0, 1, 1, 0.7), part(cyl(0.032, 0.032, 0.26, 12), '#c8283c', 0, 0.47, 0), part(sph(0.036), gold(), 0, 0.6, 0));
      for (let i = 0; i < 3; i++) k.add(put(part(tor(0.034, 0.008), '#f3f3f8', 0, 0.4 + i * 0.07, 0), PI / 2)); k.add(put(part(tor(0.05, 0.014), '#c8283c', 0, 0.1, 0), PI / 2));
    }
  },
  back_din(g) {
    // Yere doğru inip ucu kalkan kuyruk; zincir halinde sallanır
    const root = new THREE.Group(); root.position.set(0, 0.42, -0.36); g.add(root); const seg = []; let p = root;
    for (let i = 0; i < 5; i++) { const s = new THREE.Group(), r = 0.2 - i * 0.034; s.position.z = i ? -0.19 : 0; p.add(s); s.add(put(part(sph(r), i % 2 ? '#4cab3d' : '#57b947', 0, 0, -0.07), 0, 0, 0, 1, 0.92, 1.25), put(part(cone(0.07 - i * 0.009, 0.15, 4), '#ff9a3c', 0, r * 0.95 + 0.02, -0.07), 0, 0, 0, 0.6, 1, 1)); seg.push(s); p = s; }
    return (t, run) => { seg.forEach((s, i) => { s.rotation.y = sin(t * (2.2 + run * 9) - i * 0.6) * (0.14 + run * 0.1); s.rotation.x = i ? 0.17 : -0.12; }); };
  },
  back_sov(g) {
    const c = grip(g), s = new THREE.Group(); s.position.set(0.13, -0.02, 0.03); s.rotation.y = PI / 2; c.add(s);
    const shape = (k, d) => once('kalkan' + k, () => { const q = new THREE.Shape(); q.moveTo(-0.27 * k, 0.28 * k); q.quadraticCurveTo(0, 0.36 * k, 0.27 * k, 0.28 * k); q.lineTo(0.27 * k, 0.02 * k); q.quadraticCurveTo(0.24 * k, -0.26 * k, 0, -0.4 * k); q.quadraticCurveTo(-0.24 * k, -0.26 * k, -0.27 * k, 0.02 * k); q.closePath(); return new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 12 }); });
    add(s, part(shape(1, 0.03), gold(), 0, 0, 0), part(shape(0.86, 0.02), '#2b52b8', 0, 0, 0.028), part(box(0.07, 0.56, 0.02), '#f4f6fb', 0, -0.03, 0.062), part(box(0.44, 0.07, 0.02), '#f4f6fb', 0, 0.06, 0.063), put(part(sph(0.07), gold(), 0, 0.06, 0.075), 0, 0, 0, 1, 1, 0.5));
  },
  back_asc(g) {
    const c = grip(g), p = new THREE.Group(); p.position.set(0.02, 0.02, 0.12); c.add(p);
    add(p, put(part(cyl(0.03, 0.025, 0.34, 12), '#6b3d1c', 0, 0, 0.1), PI / 2), part(cyl(0.21, 0.17, 0.07, 28), '#2f3547', 0, 0, 0.46), part(cyl(0.19, 0.19, 0.01, 28), '#474e64', 0, 0.033, 0.46));
    const egg = new THREE.Group(); egg.position.set(0, 0.045, 0.46); p.add(egg); add(egg, put(part(sph(0.12), '#fffdf7', 0, 0, 0), 0, 0.3, 0, 1.15, 0.13, 0.95), put(part(sph(0.055), '#ffb91f', 0.01, 0.018, 0), 0, 0, 0, 1, 0.6, 1));
    return (t, run) => { const k = abs(sin(t * (1.4 + run * 6))); egg.position.y = 0.045 + max(0, k - 0.55) * (0.5 + run * 0.25); egg.rotation.x = max(0, k - 0.55) * 1.2; };
  },
  back_rob(g) {
    add(g, part(box(0.42, 0.46, 0.18), '#7d8aa3', 0, 0.8, -0.5), part(box(0.34, 0.38, 0.03), '#3d4860', 0, 0.8, -0.6));
    const cells = [0, 1, 2, 3].map((i) => { const m = still(part(box(0.24, 0.06, 0.02), mat('#4fe08a', { emissive: '#1a9a52' }), 0, 0.67 + i * 0.085, -0.622)); g.add(m); return m; });
    // Kurma anahtarı
    const k = new THREE.Group(); k.position.set(0, 1.0, -0.62); g.add(k); k.add(put(part(cyl(0.03, 0.03, 0.24, 12), gold(), 0, 0, -0.06), PI / 2));
    for (const s of [-1, 1]) k.add(put(part(tor(0.09, 0.028), gold(), s * 0.1, 0, -0.18), 0, 0, 0, 1, 1, 1));
    return (t, run) => { k.rotation.z = t * (0.8 + run * 2); cells.forEach((m, i) => { m.visible = run > 0.5 || (t * 1.5) % 5 > i; }); };
  },
  back_ajan(g) {
    const c = grip(g);
    add(c, part(box(0.15, 0.34, 0.54), '#c3ccd9', 0.03, -0.31, 0), part(box(0.16, 0.02, 0.55), '#5a6478', 0.03, -0.29, 0), part(box(0.04, 0.035, 0.22), '#2c2a3a', 0.03, -0.06, 0)); for (const z of [-0.1, 0.1]) c.add(part(box(0.04, 0.1, 0.03), '#2c2a3a', 0.03, -0.1, z));
    const lamp = [-0.1, 0, 0.1].map((z, i) => { const m = still(part(box(0.012, 0.045, 0.06), mat(['#ff3b4e', '#ffc928', '#48ffb0'][i], { emissive: ['#d01030', '#a87000', '#12b574'][i] }), 0.112, -0.2, z)); c.add(m); return m; });
    for (const z of [-0.25, 0.25]) for (const y of [-0.46, -0.16]) c.add(part(box(0.165, 0.05, 0.05), '#5a6478', 0.03, y, z));
    return (t) => { lamp.forEach((m, i) => { m.visible = Math.floor(t * 3) % 3 === i; }); };
  },
  back_serif(g) {
    const c = grip(g), l = new THREE.Group(); l.position.set(0.06, -0.2, 0); l.rotation.y = PI / 2; c.add(l);
    for (let i = 0; i < 4; i++) l.add(put(part(tor(0.2 - i * 0.008, 0.02), i % 2 ? '#d9b36a' : '#c79a4c', 0, i * 0.006, -0.045 + i * 0.03), 0, 0, i));
    l.add(part(box(0.06, 0.09, 0.17), '#7a4a26', 0, 0.19, 0), part(strand('kementuc', [[0.02, 0.19, 0.03], [0.16, 0.05, 0.09], [0.13, -0.2, 0.06], [0.2, -0.34, 0.02]], 0.02, 0.9), '#c79a4c', 0, 0, 0));
    return (t, run) => { l.rotation.x = sin(t * (2 + run * 13)) * (0.05 + run * 0.2); };
  },
};

// ---- İsim plakaları; mark(g, zemin): merkezi (0, 0) olan 50 piksellik işaret ----
export const line = (g, w, ...p) => { g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const [x, y] of p) g.lineTo(x, y); g.stroke(); };
export const blob = (g, x, y, r, r2 = r) => { g.beginPath(); g.ellipse(x, y, r, r2, 0, 0, TAU); g.fill(); };
export const PLATES = {
  plate_kor: { bg: ['#3b3150', '#17121f'], ink: '#fff3d6', edge: '#f3e6c8', mark(g, hole) { line(g, 6, [-19, 6], [19, 21]); line(g, 6, [19, 6], [-19, 21]); blob(g, 0, -6, 16, 14); g.fillRect(-8, 2, 16, 10); g.fillStyle = hole; blob(g, -6, -6, 4.5); blob(g, 6, -6, 4.5); } },
  plate_nin: { bg: ['#343a63', '#11132a'], ink: '#ffffff', edge: '#ff5468', mark(g, hole) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + 0.3, r = i % 2 ? 8 : 23; g.lineTo(cos(a) * r, sin(a) * r); } g.fill(); g.fillStyle = hole; blob(g, 0, 0, 5); } },
  plate_din: { bg: ['#8fdc70', '#37932f'], ink: '#123b10', edge: '#fff7d0', mark(g) { blob(g, 0, 9, 13, 11); for (const [x, y] of [[-14, -6], [0, -13], [14, -6]]) blob(g, x, y, 6, 8.5); } },
  plate_sov: { bg: ['#3d6ad8', '#1b3a8f'], ink: '#ffffff', edge: '#ffd24a', shine: true, mark(g, hole) { g.beginPath(); g.moveTo(-18, -20); g.lineTo(18, -20); g.lineTo(18, 2); g.quadraticCurveTo(15, 16, 0, 24); g.quadraticCurveTo(-15, 16, -18, 2); g.fill(); g.fillStyle = hole; g.fillRect(-3.5, -14, 7, 30); g.fillRect(-13, -6, 26, 7); } },
  plate_asc: { bg: ['#ffffff', '#ffe3e0'], ink: '#8f1f30', edge: '#e0364c', mark(g) { for (const [x, y, r] of [[-12, -5, 10], [0, -11, 11], [12, -5, 10]]) blob(g, x, y, r); g.fillRect(-13, -3, 26, 23); } },
  plate_rob: { bg: ['#e3eaf4', '#93a2ba'], ink: '#17263d', edge: '#ff8a2b', shine: true, mark(g, hole) { for (let i = 0; i < 8; i++) { g.rotate(PI / 4); g.fillRect(-5, -24, 10, 12); } blob(g, 0, 0, 17); g.fillStyle = hole; blob(g, 0, 0, 8); } },
  plate_ajan: { bg: ['#2b2a3a', '#08070d'], ink: '#ffffff', edge: '#b98aff', pin: true, mark(g) { g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 14, 0, TAU); g.stroke(); line(g, 4, [-24, 0], [-9, 0]); line(g, 4, [24, 0], [9, 0]); line(g, 4, [0, -24], [0, -9]); line(g, 4, [0, 24], [0, 9]); } },
  plate_serif: { bg: ['#a9713c', '#5c3213'], ink: '#fff0c4', edge: '#ffd24a', mark(g, hole) { star(g, 0, 1, 25); g.fillStyle = hole; star(g, 0, 1, 11); } },
};
