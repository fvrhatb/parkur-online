// 1. sezon (Uzay) parçaları.
import * as THREE from 'three';
import { once, mat, part, cyl, sph, cone, tor, box, tex, star } from './kit.js';

const rnd = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
/** Gölge düşürmeyen, kendi rengiyle parlayan parça. */
const shine = (geo, color, x, y, z, opacity = 1) => {
  const m = new THREE.Mesh(geo, once('sg' + color + opacity, () => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 })));
  m.position.set(x, y, z);
  return m;
};

export const HATS = {
  hat_saturn(g) {
    g.add(part(sph(0.24), '#ffb347', 0, 0.3, 0), part(cyl(0.02, 0.03, 0.2, 8), '#8a7bb8', 0, 0.02, 0));
    const p = new THREE.Group(); p.position.y = 0.3; p.rotation.set(0.35, 0, 0.25);
    for (const [r, t, c] of [[0.38, 0.035, '#ffe6a8'], [0.46, 0.028, '#c98bff']]) { const m = part(tor(r, t), c, 0, 0, 0); m.rotation.x = Math.PI / 2; m.scale.z = 0.35; p.add(m); }
    const moon = part(sph(0.055), '#e9f3ff', 0.58, 0, 0); p.add(moon); g.add(p);
    return (t) => { moon.position.set(Math.cos(t * 1.6) * 0.58, 0, Math.sin(t * 1.6) * 0.58); };
  },
  hat_astro(g) {
    // Yüzü açıkta bırakan kask: arkası kapalı kubbe, önünde ince cam
    const shell = once('astroShell', () => new THREE.SphereGeometry(0.66, 28, 18, Math.PI * 0.5 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.68));
    const s = part(shell, once('astroMat', () => new THREE.MeshLambertMaterial({ color: '#f7f9ff', side: THREE.DoubleSide })), 0, -0.42, 0.02); g.add(s);
    const glass = new THREE.Mesh(once('astroGlass', () => new THREE.SphereGeometry(0.645, 24, 16, Math.PI * 0.5 - 0.98, 1.96, 0.42, 1.55)), once('astroGlassM', () => new THREE.MeshBasicMaterial({ color: '#9fe3ff', transparent: true, opacity: 0.2, depthWrite: false })));
    glass.position.set(0, -0.42, 0.02); g.add(glass);
    const rim = part(tor(0.52, 0.055), '#ff7a3d', 0, -0.92, 0.02); rim.rotation.x = Math.PI / 2; g.add(rim);
    for (const x of [-1, 1]) { const c = part(cyl(0.13, 0.13, 0.1), '#ff7a3d', x * 0.67, -0.42, 0); c.rotation.z = Math.PI / 2; g.add(c); }
    g.add(part(cyl(0.018, 0.018, 0.26, 8), '#aab4c8', 0.4, 0.2, -0.1));
    const lamp = shine(sph(0.05), '#ff4d6d', 0.4, 0.35, -0.1); g.add(lamp);
    return (t) => { lamp.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(t * 3))); };
  },
};

export const FACES = {
  face_alien: { plate: ['#8be36a'], build(g) {
    for (const s of [-1, 1]) {
      const e = part(sph(0.085), '#15102b', s * 0.12, 1.06, 0.47); e.scale.set(0.85, 1.35, 0.45); e.rotation.z = s * 0.5;
      g.add(e, shine(sph(0.022), '#ffffff', s * 0.12 - 0.02, 1.11, 0.515));
    }
    const m = part(tor(0.045, 0.014, Math.PI), '#2f7a26', 0, 0.92, 0.475); m.rotation.z = Math.PI; g.add(m);
  } },
};

export const PATTERNS = {
  pat_space: () => ({
    limb: '#2b2f7a', glow: 0.55, drift: [0.012, 0],
    map: tex('space', 512, 256, (g, w, h) => {
      const r = rnd(19), q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#1b1f5e'); q.addColorStop(1, '#4a2b86'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`; g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 1.6, 0, 7); g.fill(); }
      for (const [x, y, R, c, ring] of [[70, 90, 22, '#ffb347', 1], [210, 180, 15, '#7fe0ff', 0], [330, 70, 18, '#ff7aa8', 0], [440, 170, 24, '#8be36a', 1]]) {
        g.fillStyle = c; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
        g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.arc(x, y, R, 0.3, 2.6); g.fill();
        if (ring) { g.strokeStyle = '#ffe6a8'; g.lineWidth = 4; g.beginPath(); g.ellipse(x, y, R * 1.65, R * 0.45, -0.35, 0, 7); g.stroke(); }
      }
      g.fillStyle = '#ffe27a'; for (const [x, y] of [[140, 40], [270, 120], [390, 225], [20, 200]]) star(g, x, y, 9);
    }),
  }),
  pat_moon: () => ({
    limb: '#c9ccd8',
    map: tex('moon', 512, 256, (g, w, h) => {
      const r = rnd(5); g.fillStyle = '#dfe1ea'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 34; i++) {
        const x = 26 + r() * (w - 52), y = r() * h, R = 6 + r() * 20;
        g.fillStyle = '#b9bdcc'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
        g.fillStyle = '#a4a9bb'; g.beginPath(); g.arc(x - R * 0.12, y - R * 0.12, R * 0.74, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R, 0.4, 2.4); g.stroke();
      }
    }),
  }),
};

export const PLATES = {
  plate_orbit: { bg: ['#22c1d6', '#3a4fd0'], ink: '#ffffff', edge: '#bff3ff', stars: true },
  plate_nova: { bg: ['#ff5d8f', '#8a3df0', '#2b2f9a'], ink: '#ffffff', edge: '#ffd9a0', stars: true, shine: true },
};

export const BACKS = {
  back_rocket(g) {
    const r = new THREE.Group(); r.position.set(0, 0.82, -0.56);
    r.add(part(cyl(0.17, 0.19, 0.5), '#f4f6ff', 0, 0, 0), part(cone(0.17, 0.26), '#ff4d6d', 0, 0.38, 0), part(cyl(0.1, 0.15, 0.1), '#4a4f66', 0, -0.3, 0), part(cyl(0.195, 0.195, 0.05), '#ff4d6d', 0, -0.12, 0));
    const w = part(cyl(0.08, 0.08, 0.05), '#5fd4ff', 0, 0.1, -0.165); w.rotation.x = Math.PI / 2; r.add(w);
    for (let i = 0; i < 3; i++) { const a = (i * Math.PI * 2) / 3 + Math.PI / 6, f = part(box(0.035, 0.24, 0.17), '#ff4d6d', Math.sin(a) * 0.24, -0.2, Math.cos(a) * 0.24); f.rotation.y = a; r.add(f); }
    r.add(part(box(0.24, 0.3, 0.1), '#4a4f66', 0, 0, 0.13));
    const a = shine(cone(0.11, 0.4, 12), '#ffae2e', 0, -0.5, 0, 0.85), b = shine(cone(0.06, 0.26, 10), '#fff3c0', 0, -0.45, 0, 0.95);
    a.rotation.x = b.rotation.x = Math.PI; r.add(a, b); g.add(r);
    return (t, run) => { const k = 0.35 + run * 0.8 + Math.sin(t * 29) * 0.1; a.scale.set(1, k, 1); b.scale.set(1, k, 1); a.position.y = -0.35 - 0.2 * k; b.position.y = -0.35 - 0.13 * k; };
  },
};
