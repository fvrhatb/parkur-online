// Coinle satılan parçalar (ikinci dalga) ve renk seçenekleri.
import * as THREE from 'three';
import { once, mat, part, cyl, sph, cone, tor, box, tex, star } from './kit.js';

const PI = Math.PI, ink = '#2b1b4d';
const rnd = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const flat = (m) => { m.rotation.x = PI / 2; return m; };
const dome = (r) => sph(r, 0, PI * 2, 0, PI / 2);
const at = (m, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); return m; };
/** Kalınlığı olan düz şekil; draw(s) THREE.Shape üzerinde çizer. */
const solid = (key, depth, draw) => once('so' + key, () => {
  const s = new THREE.Shape(); draw(s);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2);
});

// Hepsi y=0 kabul edilen baş tepesine göre yerleşir
export const HATS = {
  // Hamur Kral'ın tacı: çörek halkası, üstünde pişmiş toplar
  hat_dough(g) {
    g.add(at(part(tor(0.36, 0.13), '#e0a65a', 0, 0.02, 0), 1, 1, 1, PI / 2), part(cyl(0.34, 0.36, 0.2), '#f3d6a4', 0, 0.02, 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, x = Math.sin(a) * 0.36, z = Math.cos(a) * 0.36; g.add(at(part(sph(0.12), i % 2 ? '#d08f45' : '#f0c27c', x, 0.24, z), 1, 1.35, 1), part(sph(0.045), '#fff3d9', x, 0.4, z)); }
    g.add(at(part(sph(0.1), '#ff5d8f', 0, 0.06, 0.48, { emissive: '#5a0f28' }), 1, 1, 0.6));
  },
  hat_dj(g) {
    const pink = mat('#ff5d8f'), sun = mat('#ffd93d', { emissive: '#a86f00' });
    g.add(part(tor(0.5, 0.06, PI), ink, 0, -0.44, 0), part(tor(0.5, 0.028, PI), pink, 0, -0.42, 0.045));
    const rings = [];
    for (const s of [-1, 1]) {
      const cup = part(cyl(0.23, 0.2, 0.13), ink, s * 0.5, -0.47, 0), pad = part(cyl(0.2, 0.2, 0.06), pink, s * 0.42, -0.47, 0), r = part(tor(0.15, 0.03), sun, s * 0.575, -0.47, 0), dot = part(sph(0.055), sun, s * 0.575, -0.47, 0);
      cup.rotation.z = pad.rotation.z = -s * PI / 2; r.rotation.y = PI / 2; dot.scale.x = 0.4;
      rings.push(r); g.add(cup, pad, r, dot);
    }
    return (t) => { const k = 1 + 0.09 * Math.max(0, Math.sin(t * 8)); for (const r of rings) r.scale.setScalar(k); };
  },
  hat_cowboy(g) {
    const brim = part(cyl(0.66, 0.6, 0.05), '#a8662f', 0, -0.1, 0); brim.scale.set(1, 1, 0.8); g.add(brim);
    for (const s of [-1, 1]) g.add(at(part(sph(0.2), '#a8662f', s * 0.57, -0.03, 0), 0.55, 0.45, 1.75, 0, 0, s * 0.5));
    g.add(at(part(cyl(0.27, 0.36, 0.42), '#a8662f', 0, 0.12, 0), 1, 1, 0.92), at(part(cyl(0.352, 0.362, 0.09), '#5b3214', 0, -0.03, 0), 1, 1, 0.93));
    for (const s of [-1, 1]) g.add(at(part(sph(0.16), '#a8662f', s * 0.12, 0.33, 0), 1, 0.55, 1.5));
    g.add(part(box(0.1, 0.08, 0.03), '#ffd24a', 0, -0.03, 0.34));
  },
  hat_mushroom(g) {
    g.add(at(part(dome(0.6), '#e8384f', 0, 0, 0), 1, 0.82, 1), part(cyl(0.6, 0.5, 0.07), '#fff3dc', 0, -0.03, 0), part(cyl(0.3, 0.36, 0.12), '#fff3dc', 0, -0.11, 0));
    for (const [a, h, r] of [[0.1, 0.42, 0.12], [1.35, 0.5, 0.1], [2.6, 0.35, 0.12], [3.9, 0.52, 0.11], [5.1, 0.32, 0.1], [0, 1.57, 0.12]]) {
      const x = Math.cos(h) * Math.sin(a) * 0.59, y = Math.sin(h) * 0.485, z = Math.cos(h) * Math.cos(a) * 0.59;
      const d = part(sph(r), '#fffdf7', x, y, z); d.scale.z = 0.3; d.lookAt(x * 2, y * 2.6, z * 2); g.add(d);
    }
  },
  hat_frog(g) {
    g.add(at(part(dome(0.485), '#57c23a', 0, -0.2, 0), 1, 0.92, 1), at(part(tor(0.475, 0.045), '#3f9c28', 0, -0.2, 0), 1, 1, 1, PI / 2));
    for (const s of [-1, 1]) {
      g.add(part(sph(0.17), '#57c23a', s * 0.24, 0.24, 0.1), part(sph(0.125), '#fffdf7', s * 0.24, 0.27, 0.17), part(sph(0.062), ink, s * 0.235, 0.275, 0.268));
      g.add(part(sph(0.05), '#ff9db5', s * 0.3, 0.02, 0.36));
    }
    const m = part(tor(0.13, 0.018, PI), '#2c6e1b', 0, 0.09, 0.4); m.rotation.set(-0.5, 0, PI); g.add(m);
  },
  hat_sombrero(g) {
    g.add(part(cyl(0.86, 0.62, 0.07, 32), '#f0b43c', 0, -0.07, 0), flat(part(tor(0.84, 0.055), '#e2475f', 0, -0.03, 0)), part(cyl(0.17, 0.36, 0.5), '#f0b43c', 0, 0.18, 0), part(sph(0.17), '#f0b43c', 0, 0.43, 0));
    for (const [y, r, c] of [[0, 0.345, '#e2475f'], [0.09, 0.31, '#2fa58a'], [0.18, 0.272, '#fff3dc']]) g.add(flat(part(tor(r, 0.034), c, 0, y, 0)));
    for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; g.add(part(sph(0.05), i % 2 ? '#2fa58a' : '#fff3dc', Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7)); }
  },
  hat_propeller(g) {
    const cols = ['#ff5d5d', '#ffd23d', '#3fa9ff', '#4fce6a'];
    cols.forEach((c, i) => g.add(part(once('wedge' + i, () => new THREE.SphereGeometry(0.46, 10, 10, (i * PI) / 2, PI / 2, 0, PI / 2)), c, 0, -0.15, 0)));
    g.add(at(part(cyl(0.3, 0.3, 0.045), '#ff5d5d', 0, -0.13, 0.36), 1, 1, 0.8), part(cyl(0.025, 0.025, 0.16, 8), '#5b6478', 0, 0.36, 0));
    const p = new THREE.Group(); p.position.y = 0.44; p.add(part(sph(0.055), '#ff5d5d', 0, 0, 0));
    for (const s of [-1, 1]) p.add(at(part(sph(0.17), '#ffd23d', s * 0.2, 0, 0), 1.2, 0.12, 0.42, s * 0.35));
    g.add(p);
    return (t, run) => { p.rotation.y = t * 5 + run * Math.sin(t) * 2; };
  },
  hat_cake(g) {
    g.add(part(cyl(0.44, 0.44, 0.24), '#ffe3b8', 0, 0.02, 0), part(cyl(0.455, 0.455, 0.09), '#ff8fb8', 0, 0.12, 0), part(cyl(0.29, 0.29, 0.2), '#ffe3b8', 0, 0.26, 0), part(cyl(0.305, 0.305, 0.08), '#fffdf7', 0, 0.35, 0));
    for (let i = 0; i < 10; i++) { const a = (i * PI) / 5; g.add(at(part(sph(0.065), '#ff8fb8', Math.sin(a) * 0.44, 0.06, Math.cos(a) * 0.44), 1, i % 2 ? 1.6 : 1, 0.7)); }
    for (let i = 0; i < 6; i++) { const a = (i * PI) / 3 + 0.3; g.add(part(sph(0.055), '#e8384f', Math.sin(a) * 0.37, 0.19, Math.cos(a) * 0.37)); }
    g.add(part(cyl(0.03, 0.03, 0.2, 10), '#5fc7ff', 0, 0.48, 0));
    const f = new THREE.Group(); f.position.y = 0.58;
    const a = part(sph(0.055), '#ffb02e', 0, 0.05, 0, { emissive: '#ff8a00' }); a.scale.y = 1.7; a.castShadow = false; f.add(a); g.add(f);
    return (t) => { f.scale.set(1, 0.9 + Math.sin(t * 17) * 0.14, 1); f.rotation.z = Math.sin(t * 7) * 0.12; };
  },
  hat_pirate(g) {
    const front = solid('pirate', 0.07, (s) => { s.moveTo(-0.66, -0.16); s.quadraticCurveTo(-0.6, 0.2, -0.28, 0.3); s.quadraticCurveTo(0, 0.58, 0.28, 0.3); s.quadraticCurveTo(0.6, 0.2, 0.66, -0.16); s.quadraticCurveTo(0, 0.02, -0.66, -0.16); });
    const trim = solid('piratetrim', 0.06, (s) => { s.moveTo(-0.71, -0.2); s.quadraticCurveTo(-0.64, 0.24, -0.3, 0.35); s.quadraticCurveTo(0, 0.64, 0.3, 0.35); s.quadraticCurveTo(0.64, 0.24, 0.71, -0.2); s.quadraticCurveTo(0, 0, -0.71, -0.2); });
    for (const s of [1, -1]) { g.add(at(part(front, '#2b2440', 0, 0.02, s * 0.29), 1, 1, 1, -s * 0.16), at(part(trim, '#f3c33c', 0, 0.02, s * 0.255), 1, 1, 1, -s * 0.16)); }
    g.add(at(part(dome(0.45), '#2b2440', 0, -0.14, 0), 1, 1, 0.85));
    g.add(at(part(sph(0.12), '#fffdf7', 0, 0.23, 0.33), 1, 0.95, 0.4), part(box(0.1, 0.07, 0.05), '#fffdf7', 0, 0.12, 0.35));
    for (const s of [-1, 1]) g.add(at(part(sph(0.034), '#2b2440', s * 0.045, 0.235, 0.375), 1, 1.1, 0.5), at(part(box(0.34, 0.035, 0.03), '#fffdf7', 0, 0.09, 0.335), 1, 1, 1, 0, 0, s * 0.35));
  },
  hat_wizard(g) {
    g.add(at(part(cyl(0.64, 0.64, 0.05, 32), '#5a3fc4', 0, -0.1, 0), 1, 1, 0.94), part(cyl(0.375, 0.385, 0.1), '#ffd23d', 0, -0.02, 0), part(cyl(0.2, 0.37, 0.42), '#5a3fc4', 0, 0.16, 0));
    g.add(at(part(cyl(0.09, 0.205, 0.3), '#5a3fc4', 0.05, 0.5, 0), 1, 1, 1, 0, 0, -0.3), at(part(cone(0.095, 0.3), '#5a3fc4', 0.18, 0.74, 0), 1, 1, 1, 0, 0, -0.75), part(sph(0.045), '#ffd23d', 0.29, 0.84, 0));
    const st = solid('wstar', 0.03, (s) => { for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 + PI / 2, r = i % 2 ? 0.045 : 0.1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } });
    for (const [a, y, k] of [[0.1, 0.2, 1], [1.5, 0.12, 0.8], [2.9, 0.24, 0.9], [4.5, 0.15, 0.8], [0.9, 0.36, 0.6], [-0.7, 0.34, 0.6]]) { const r = 0.385 - (y + 0.05) * 0.4, m = part(st, '#ffe98a', Math.sin(a) * r, y, Math.cos(a) * r); m.scale.setScalar(k); m.rotation.set(0, a, 0); g.add(m); }
  },
  hat_unicorn(g) {
    const band = part(tor(0.44, 0.035), '#ffffff', 0, -0.1, 0); flat(band); g.add(band);
    const horn = new THREE.Group(); horn.position.set(0, 0.04, 0.2); horn.rotation.x = 0.35;
    horn.add(part(cone(0.12, 0.62, 16), '#ffe08a', 0, 0.3, 0, { emissive: '#4a3000' }));
    for (let i = 0; i < 5; i++) horn.add(at(part(tor(0.105 - i * 0.019, 0.016), '#f2a93b', 0, 0.06 + i * 0.1, 0), 1, 1, 1, PI / 2 + 0.22));
    g.add(horn);
    ['#ff8ac0', '#c99bff', '#8fd4ff', '#ff8ac0', '#c99bff', '#8fd4ff'].forEach((c, i) => { const a = i * 0.36; g.add(at(part(sph(0.15), c, (i % 2 ? 0.07 : -0.07), 0.12 - Math.sin(a) * 0.1 - i * 0.05, -0.02 - i * 0.1), 0.85, 1, 1.1)); });
    for (const s of [-1, 1]) g.add(at(part(cone(0.1, 0.26), '#ffffff', s * 0.29, 0.14, 0.02), 1, 1, 0.6, 0, 0, -s * 0.25), at(part(cone(0.055, 0.17), '#ffb3d1', s * 0.292, 0.13, 0.045), 1, 1, 0.6, 0, 0, -s * 0.25));
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; g.add(part(sph(0.07), ['#ff8ac0', '#ffe08a', '#8fd4ff', '#ffe08a', '#c99bff'][i], Math.sin(a) * 0.45, -0.08, Math.cos(a) * 0.45)); }
  },
  hat_samurai(g) {
    const red = '#b3202f', dark = '#2a2338', gold = '#f3c33c';
    g.add(at(part(dome(0.485), dark, 0, -0.16, 0), 1, 0.95, 1), part(sph(0.07), gold, 0, 0.31, 0));
    for (let i = 0; i < 8; i++) { const a = (i * PI) / 4, r = part(tor(0.483, 0.013, PI / 2), gold, 0, -0.16, 0); r.rotation.y = a; r.scale.y = 0.95; g.add(r); }
    g.add(at(part(cyl(0.5, 0.56, 0.07, 28), red, 0, -0.17, 0.02), 1, 1, 1));
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.add(at(part(box(0.07, 0.11, 0.44), i % 2 ? dark : red, s * (0.53 + i * 0.045), -0.22 - i * 0.09, -0.14), 1, 1, 1, 0, 0, s * 0.35));
    for (let i = 0; i < 3; i++) g.add(at(part(box(0.7 + i * 0.08, 0.11, 0.06), i % 2 ? dark : red, 0, -0.22 - i * 0.09, -0.5 - i * 0.04), 1, 1, 1, 0.3));
    const horn = solid('kuwagata', 0.035, (s) => { s.moveTo(0, -0.02); s.quadraticCurveTo(0.3, 0.02, 0.36, 0.52); s.quadraticCurveTo(0.24, 0.42, 0.22, 0.3); s.quadraticCurveTo(0.14, 0.1, 0, 0.09); s.quadraticCurveTo(-0.14, 0.1, -0.22, 0.3); s.quadraticCurveTo(-0.24, 0.42, -0.36, 0.52); s.quadraticCurveTo(-0.3, 0.02, 0, -0.02); });
    g.add(at(part(horn, gold, 0, 0, 0.5), 1, 1, 1, 0.12), at(part(cyl(0.11, 0.11, 0.05), gold, 0, 0.02, 0.5), 1, 1, 1, PI / 2), at(part(cyl(0.07, 0.07, 0.06), red, 0, 0.02, 0.505), 1, 1, 1, PI / 2));
  },
};

const smile = (g, y = 0.94, r = 0.055, color = ink) => { const m = part(tor(r, 0.018, PI), color, 0, y, 0.487); m.rotation.z = PI; g.add(m); };
const eye = (g, x, r = 0.06) => g.add(at(part(sph(r), ink, x, 1.05, 0.475), 1, 1.6, 0.6), part(sph(r * 0.3), '#ffffff', x - 0.015, 1.1, 0.51));
export const FACES = {
  face_wink: { plate: ['#fffaf0'], build(g) {
    eye(g, -0.115); g.add(part(tor(0.065, 0.021, PI), ink, 0.115, 1.03, 0.485)); smile(g, 0.95, 0.07);
    g.add(at(part(sph(0.045), '#ff7a9c', 0.02, 0.89, 0.478), 1, 1.1, 0.5));
    for (const s of [-1, 1]) g.add(at(part(sph(0.04), '#ffb3c4', s * 0.19, 0.95, 0.43), 1, 0.7, 0.5));
  } },
  face_angry: { plate: ['#ffe9d6'], build(g) {
    for (const s of [-1, 1]) { g.add(at(part(sph(0.055), ink, s * 0.115, 1.03, 0.477), 1, 1.25, 0.6)); g.add(at(part(box(0.16, 0.042, 0.05), ink, s * 0.12, 1.135, 0.475), 1, 1, 1, 0, 0, s * 0.45)); }
    g.add(part(tor(0.06, 0.02, PI), ink, 0, 0.885, 0.485));
    for (const [x, r] of [[-0.02, 0.6], [0.02, -0.6]]) g.add(at(part(box(0.05, 0.016, 0.02), '#e2475f', 0.2 + x, 1.17, 0.42), 1, 1, 1, 0, 0, r));
  } },
  face_star: { plate: ['#fffaf0'], build(g) {
    const s1 = solid('facestar', 0.03, (s) => { for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 + PI / 2, r = i % 2 ? 0.05 : 0.108; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } });
    for (const s of [-1, 1]) g.add(at(part(s1, '#ffc21a', s * 0.125, 1.06, 0.492, { emissive: '#7a4a00' }), 1, 1, 1, 0, s * 0.18));
    g.add(at(part(sph(0.075), '#a3264f', 0, 0.91, 0.462), 1.2, 0.85, 0.5), at(part(sph(0.04), '#ff7a9c', 0, 0.885, 0.49), 1.2, 0.7, 0.5));
  } },
  face_mustache: { plate: ['#ffe9d6'], build(g) {
    eye(g, -0.11, 0.05); eye(g, 0.11, 0.05);
    for (const s of [-1, 1]) {
      g.add(at(part(sph(0.085), '#5b3214', s * 0.07, 0.945, 0.48), 1.15, 0.6, 0.5, 0, 0, -s * 0.2), at(part(tor(0.05, 0.02, PI * 1.1), '#5b3214', s * 0.185, 0.965, 0.45), 1, 1, 1, 0, s * 0.45, PI + s * 0.25));
      g.add(at(part(box(0.11, 0.028, 0.03), '#5b3214', s * 0.115, 1.17, 0.45), 1, 1, 1, 0, 0, -s * 0.18));
    }
    g.add(at(part(sph(0.036), '#f2a68c', 0, 0.995, 0.5), 1.1, 0.9, 0.8));
  } },
  face_ninja: { plate: ['#2a2740'], build(g) {
    g.add(at(part(sph(0.27), '#ffdcb8', 0, 1.06, 0.322), 0.95, 0.36, 0.75));
    for (const s of [-1, 1]) g.add(at(part(sph(0.042), ink, s * 0.1, 1.055, 0.51), 1, 1.15, 0.5), at(part(box(0.13, 0.03, 0.04), ink, s * 0.105, 1.12, 0.505), 1, 1, 1, 0, 0, s * 0.3));
    g.add(at(part(tor(0.398, 0.034), '#d8293f', 0, 1.24, 0), 1, 1, 1.5, PI / 2 + 0.03));
    for (const [x, r] of [[-0.06, 0.35], [0.06, -0.3]]) g.add(at(part(box(0.08, 0.34, 0.02), '#d8293f', x, 1.07, -0.44), 1, 1, 1, 0.12, 0, r));
    g.add(part(sph(0.06), '#d8293f', 0, 1.24, -0.42));
  } },
  face_panda: { plate: ['#ffffff'], build(g) {
    for (const s of [-1, 1]) g.add(at(part(sph(0.095), '#2a2338', s * 0.12, 1.04, 0.45), 0.85, 1.2, 0.55, 0, 0, -s * 0.45), part(sph(0.04), '#ffffff', s * 0.112, 1.055, 0.49), part(sph(0.023), '#15102b', s * 0.108, 1.055, 0.522));
    g.add(at(part(sph(0.045), '#2a2338', 0, 0.955, 0.495), 1.25, 0.8, 0.6));
    for (const s of [-1, 1]) { const m = part(tor(0.03, 0.012, PI), '#2a2338', s * 0.03, 0.915, 0.492); m.rotation.z = PI; g.add(m); }
  } },
};

const heart = (g, x, y, r) => { g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.3, x - r * 0.8, y - r * 1.3, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.3, x, y + r); g.fill(); };
/** Kenardan taşan lekeyi öbür kenarda da çizer; desen gövdeyi dolanırken dikiş görünmez. */
const wrap = (g, w, x, r, draw) => { for (const d of x < r ? [0, w] : x > w - r ? [0, -w] : [0]) { g.save(); g.translate(x + d, 0); draw(); g.restore(); } };
const blobs = (g, w, h, r, n, min, max, colors) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, R = min + r() * (max - min), a = Array.from({ length: 9 }, () => 0.65 + r() * 0.55);
    g.fillStyle = colors[i % colors.length];
    wrap(g, w, x, R * 1.4, () => {
      const p = a.map((k, j) => [Math.cos((j / 9) * PI * 2) * R * k * 1.25, y + Math.sin((j / 9) * PI * 2) * R * k]);
      g.beginPath(); for (let j = 0; j <= 9; j++) { const A = p[j % 9], B = p[(j + 1) % 9]; g[j ? 'quadraticCurveTo' : 'moveTo'](...(j ? [A[0], A[1], (A[0] + B[0]) / 2, (A[1] + B[1]) / 2] : [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2])); } g.fill();
    });
  }
};
/** Karakterin kendi rengini koyulaştıran desenler. */
export const PLAIN = {
  pat_check: () => tex('check', 512, 256, (g) => { g.fillStyle = '#858585'; for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) g.fillRect(x * 64, y * 64, 64, 64); }),
  pat_hearts: () => tex('hearts', 512, 256, (g) => { g.fillStyle = '#7d7d7d'; for (let y = 0; y < 4; y++) for (let x = 0; x < 7; x++) heart(g, x * 73 + (y % 2) * 36 + 20, y * 66 + 30, 19); }),
};
/** Kendi rengi olan desenler. */
export const PATTERNS = {
  pat_camo: () => ({ limb: '#46582c', map: tex('camo', 512, 256, (g, w, h) => { g.fillStyle = '#8a9a5b'; g.fillRect(0, 0, w, h); blobs(g, w, h, rnd(31), 42, 20, 44, ['#5a6b35', '#c9b98a', '#3b4427']); }) }),
  pat_cow: () => ({ limb: '#f7b7c4', map: tex('cow', 512, 256, (g, w, h) => { blobs(g, w, h, rnd(12), 15, 24, 46, ['#2f2a3a']); }) }),
  pat_tiger: () => ({ limb: '#e07a14', map: tex('tiger', 512, 256, (g, w, h) => {
    g.fillStyle = '#ff9d2e'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f1d18';
    const r = rnd(8);
    for (let y = 12; y < h; y += 34) for (const side of [0, 1, 2, 3]) {
      const x = side * 128 + (((y / 34) | 0) % 2) * 64, L = 50 + r() * 26;
      wrap(g, w, x, L, () => { g.beginPath(); g.moveTo(-L, y + 11); g.quadraticCurveTo(0, y - 24, L, y + 11); g.quadraticCurveTo(0, y + 4, -L, y + 11); g.fill(); });
    }
  }) }),
  pat_candy: () => ({ limb: '#ff6d9e', map: tex('candy', 512, 256, (g, w, h) => {
    g.fillStyle = '#fff6fa'; g.fillRect(0, 0, w, h);
    for (let i = -3; i < 9; i++) { g.fillStyle = i % 2 ? '#ff5d8f' : '#5fd0c0'; g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + 30, 0); g.lineTo(i * 64 + 158, h); g.lineTo(i * 64 + 128, h); g.fill(); }
  }) }),
  pat_melon: () => ({ limb: '#2f8a3c', map: tex('melon', 512, 256, (g, w, h) => {
    // Üstte kabuk, altta çekirdekli kırmızı iç
    g.fillStyle = '#ff5266'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#eafbd0'; g.fillRect(0, h * 0.66, w, h); g.fillStyle = '#3fae4c'; g.fillRect(0, h * 0.72, w, h);
    g.fillStyle = '#2a7d37'; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 32 + 4, h * 0.72); g.quadraticCurveTo(i * 32 + 24, h * 0.85, i * 32 + 8, h); g.lineTo(i * 32 + 18, h); g.quadraticCurveTo(i * 32 + 32, h * 0.85, i * 32 + 16, h * 0.72); g.fill(); }
    g.fillStyle = '#2f1d2c'; for (let y = 0; y < 4; y++) for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(i * 43 + (y % 2) * 21 + 10, 26 + y * 40, 5, 9, 0, 0, 7); g.fill(); }
  }) }),
  pat_fade: () => ({ limb: '#5a2a9a', map: tex('fade', 8, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); for (const [k, c] of [[0.12, '#ffd75e'], [0.4, '#ff8a4a'], [0.62, '#f2447e'], [0.88, '#6a2fb4']]) q.addColorStop(k, c); g.fillStyle = q; g.fillRect(0, 0, w, h); }) }),
};

export const PLATES = {
  plate_forest: { bg: ['#b6e88a', '#3f9a4d'], ink: '#0e3316', edge: '#f4ffe6' },
  plate_sunset: { bg: ['#ffd36b', '#ff7a59'], ink: '#4d1408', edge: '#fff' },
  plate_candy: { bg: ['#ffd0e6', '#c9b6ff', '#a8ecff'], ink: '#4a1f5c', edge: '#fff', shine: true },
  plate_neon: { bg: ['#1c1440', '#2b1060'], ink: '#7dfcff', edge: '#ff4fd8', shine: true },
  plate_aurora: { bg: ['#1b6b7a', '#2fc79a', '#6a4fd0'], ink: '#ffffff', edge: '#c9ffe9', stars: true, shine: true },
};

export const BACKS = {
  back_bag(g) {
    const b = new THREE.Group(); b.position.set(0, 0.76, -0.55); g.add(b);
    b.add(at(part(sph(0.34), '#e8485f', 0, 0, 0), 0.92, 1.05, 0.55), at(part(sph(0.24), '#c22f4e', 0, -0.12, -0.12), 1, 0.72, 0.5), at(part(sph(0.33), '#c22f4e', 0, 0.13, -0.015), 0.9, 0.62, 0.55));
    b.add(part(box(0.09, 0.14, 0.03), '#ffd23d', 0, 0.02, -0.19), part(box(0.05, 0.05, 0.04), '#8a6a10', 0, -0.03, -0.2), at(part(tor(0.07, 0.02, PI), '#c22f4e', 0, 0.33, 0), 1, 1, 1));
    for (const s of [-1, 1]) { b.add(at(part(tor(0.27, 0.035, PI), '#c22f4e', s * 0.25, 0.03, 0.3), 1, 1.12, 1, 0, PI / 2)); b.add(at(part(cyl(0.055, 0.055, 0.2, 12), s < 0 ? '#5fc7ff' : '#ffd23d', s * 0.34, -0.1, 0), 1, 1, 1)); }
  },
  back_shell(g) {
    const b = new THREE.Group(); b.position.set(0, 0.76, -0.36); b.rotation.x = -PI / 2; g.add(b);
    b.add(at(part(dome(0.46), '#4fae57', 0, 0, 0), 0.95, 0.72, 1.1), at(part(tor(0.45, 0.065), '#f4dfae', 0, 0.01, 0), 0.95, 1.1, 1, PI / 2));
    const hex = once('hex', () => new THREE.CylinderGeometry(0.13, 0.15, 0.05, 6));
    for (const [x, z] of [[0, 0], [0, 0.27], [0, -0.27], [0.24, 0.14], [-0.24, 0.14], [0.24, -0.14], [-0.24, -0.14]]) {
      const y = 0.72 * Math.sqrt(Math.max(0, 0.46 ** 2 - (x / 0.95) ** 2 - (z / 1.1) ** 2)), m = part(hex, '#2f7f3f', x, y, z);
      m.rotation.set(z * 1.9, 0, -x * 1.9); b.add(m);
    }
  },
  back_guitar(g) {
    const b = new THREE.Group(); b.position.set(-0.04, 0.72, -0.58); b.rotation.z = -0.62; g.add(b);
    b.add(at(part(cyl(0.27, 0.27, 0.12, 28), '#d9772b', 0, -0.16, 0), 1, 1, 1, PI / 2), at(part(cyl(0.2, 0.2, 0.119, 28), '#d9772b', 0, 0.13, 0), 1, 1, 1, PI / 2), at(part(cyl(0.225, 0.225, 0.122, 28), '#f0a552', 0, -0.16, 0), 1, 1, 1, PI / 2), at(part(cyl(0.16, 0.16, 0.121, 28), '#f0a552', 0, 0.13, 0), 1, 1, 1, PI / 2));
    b.add(at(part(cyl(0.085, 0.085, 0.126), '#3a1f10', 0, 0.03, 0), 1, 1, 1, PI / 2), part(box(0.09, 0.62, 0.05), '#5b3214', 0, 0.55, -0.04), part(box(0.15, 0.17, 0.05), '#d9772b', 0, 0.92, -0.04), part(box(0.17, 0.04, 0.03), '#3a1f10', 0, -0.24, -0.07));
    for (const x of [-0.022, 0, 0.022]) b.add(part(box(0.006, 1.05, 0.006), '#fff3dc', x, 0.31, -0.075));
    for (const s of [-1, 1]) for (const y of [0.88, 0.95]) b.add(part(sph(0.025), '#ffd23d', s * 0.09, y, -0.04));
    const strap = part(tor(0.475, 0.032), '#2f2a3a', 0, 0.8, 0); strap.rotation.set(PI / 2, 0.75, 0); g.add(strap);
  },
  back_butterfly(g) {
    const up = solid('bfup', 0.02, (s) => { s.moveTo(0, 0); s.bezierCurveTo(0.1, 0.55, 0.5, 0.85, 0.82, 0.72); s.bezierCurveTo(0.98, 0.5, 0.7, 0.06, 0, 0); });
    const low = solid('bflow', 0.02, (s) => { s.moveTo(0, 0); s.bezierCurveTo(0.35, 0.06, 0.68, -0.08, 0.66, -0.32); s.bezierCurveTo(0.56, -0.66, 0.16, -0.5, 0, 0); });
    const wings = [], M = (c, e) => mat(c, { emissive: e });
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * 0.05, 0.82, -0.5); w.scale.x = s;
      for (const [geo, k, y] of [[up, 1, 0], [low, 1, 0]]) {
        const o = part(geo, M('#2a2050', '#0c0822'), 0, y, 0), i = part(geo, M('#ff8a2b', '#8a3c00'), 0.05, geo === up ? 0.035 : -0.03, -0.008), c = part(geo, M('#ffd84a', '#94700a'), 0.1, geo === up ? 0.07 : -0.06, -0.016);
        i.scale.set(0.84, 0.84, 1.1); c.scale.set(0.5, 0.5, 1.4); w.add(o, i, c);
        for (const q of [i, c]) { const f = q.clone(); f.position.z = 0.016 * k; f.castShadow = false; w.add(f); }
      }
      for (const [x, y] of [[0.74, 0.66], [0.8, 0.54], [0.58, -0.3]]) w.add(at(part(sph(0.035), '#ffffff', x, y, 0), 1, 1, 0.6));
      g.add(w); wings.push(w);
    }
    g.add(at(part(sph(0.07), '#2a2050', 0, 0.82, -0.5), 1, 3, 1));
    return (t, run) => { const k = 0.32 + Math.sin(t * (2.6 + run * 8)) * (0.24 + run * 0.16); wings[0].rotation.y = -k; wings[1].rotation.y = k; };
  },
  // Demir Usta'nın eldiveni: sırtta taşınan dev yumruk
  back_gauntlet(g) {
    const m = new THREE.Group(); m.position.set(0, 0.86, -0.56); m.rotation.z = -0.35; g.add(m);
    m.add(part(cyl(0.2, 0.27, 0.34), '#58647c', 0, -0.3, 0), at(part(tor(0.25, 0.04), '#ffb02e', 0, -0.44, 0), 1, 1, 1, PI / 2), at(part(tor(0.2, 0.035), '#ffb02e', 0, -0.14, 0), 1, 1, 1, PI / 2), part(box(0.5, 0.36, 0.34), '#8d9ab3', 0, 0.08, 0));
    for (let i = 0; i < 4; i++) m.add(part(box(0.11, 0.2, 0.3), '#a9b5cc', -0.186 + i * 0.124, 0.32, -0.03), part(sph(0.035), '#ffb02e', -0.186 + i * 0.124, 0.24, -0.19));
    m.add(at(part(box(0.14, 0.28, 0.2), '#a9b5cc', 0.31, 0.06, 0), 1, 1, 1, 0, 0, -0.4)); const core = part(sph(0.09), mat('#ff5a3c', { emissive: '#a82a10' }), 0, 0.06, -0.18); m.add(core);
    return (t) => { core.scale.setScalar(1 + 0.15 * Math.sin(t * 4)); };
  },
  // Fırtına Ejderi'nin kanatları
  back_dragonwing(g) {
    const web = solid('bdw', 0.03, (s) => { s.moveTo(0, 0); s.lineTo(0.24, 0.5); s.lineTo(1.02, 0.66); s.quadraticCurveTo(0.84, 0.42, 0.88, 0.16); s.quadraticCurveTo(0.68, 0.24, 0.6, -0.08); s.quadraticCurveTo(0.42, 0.06, 0.1, -0.24); }), w = [];
    for (const k of [-1, 1]) {
      const m = new THREE.Group(); m.position.set(k * 0.12, 0.92, -0.44); m.scale.x = k; g.add(m); w.push(m);
      m.add(part(web, mat('#8f7bff', { side: THREE.DoubleSide }), 0, 0, 0), at(part(cyl(0.03, 0.045, 0.56), '#3c2fa3', 0.12, 0.25, 0), 1, 1, 1, 0, 0, -0.45), at(part(cyl(0.022, 0.03, 0.8), '#3c2fa3', 0.63, 0.58, 0), 1, 1, 1, 0, 0, -1.37), part(cone(0.05, 0.16, 8), '#ffe08a', 0.24, 0.58, 0));
    }
    return (t, run) => { const k = 0.3 + Math.sin(t * (2.2 + run * 7)) * (0.18 + run * 0.18); w[0].rotation.y = -k; w[1].rotation.y = k; };
  },
};

/** Renk seçenekleri: parçanın malzemeleri bu eşleşmeyle değişir. İlk renk düğmede görünür. */
const swap = (from, sets) => sets.map((to) => ({ dot: to[0], map: Object.fromEntries(from.map((c, i) => [c, to[i]])) }));
export const TINTS = {
  hat_cap: swap(['#e63950', '#c22f4e'], [['#2f7bea', '#1f56b5'], ['#34b45a', '#218543'], ['#3a3350', '#ffb52e']]),
  hat_bunny: swap(['#fffaf3', '#ff9dbb'], [['#4a4260', '#c99bff'], ['#ffb3d1', '#fff0f6'], ['#b98455', '#ffdcb8']]),
  hat_viking: swap(['#9aa3b8', '#d19a2a', '#fff3d6'], [['#3a3550', '#c9d3e6', '#ff6a55'], ['#e0b13c', '#a8202f', '#fffdf7'], ['#4fb7c9', '#f4f7fb', '#e6fbff']]),
  hat_cowboy: swap(['#a8662f', '#5b3214'], [['#3a3350', '#e8384f'], ['#f7efe0', '#b98455'], ['#ff8fb8', '#ffffff']]),
  hat_propeller: swap(['#ff5d5d', '#ffd23d', '#3fa9ff', '#4fce6a'], [['#7a4fe0', '#ff8ac0', '#5f36c4', '#b79bff'], ['#2a2740', '#7dfcff', '#3b3566', '#ff4fd8'], ['#ffb3d1', '#fff3c4', '#b6e3ff', '#c4f2cf']]),
  hat_wizard: swap(['#5a3fc4', '#ffd23d', '#ffe98a'], [['#1f8a6a', '#ffd23d', '#d8ffe9'], ['#b3264a', '#f4f7fb', '#ffd0dc'], ['#2a2740', '#7dfcff', '#b8fdff']]),
  back_bag: swap(['#e8485f', '#c22f4e'], [['#3f8ff0', '#2a68bd'], ['#45b36b', '#2c8550'], ['#8a5fe0', '#6540b4']]),
  back_butterfly: swap(['#ff8a2b', '#ffd84a'], [['#2f9bff', '#9be8ff'], ['#ff5da8', '#ffd0e6'], ['#38c47a', '#d8ff8a']]),
};
/** Kurulmuş parçayı seçilen renge boyar. */
export function tint(g, { map }) {
  g.traverse((o) => {
    const to = o.isMesh && map['#' + o.material.color.getHexString()];
    if (!to) return;
    const glow = '#' + o.material.emissive.getHexString();
    o.material = glow === '#000000' ? mat(to) : mat(to, { emissive: '#' + new THREE.Color(to).multiplyScalar(0.4).getHexString() });
  });
}
