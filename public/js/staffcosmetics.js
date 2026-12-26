// Yetkililere özel parçalar. Yapıcılar parçayı gruba ekler, hareketliyse
// tick(saniye, koşu 0-1) döndürür. Malzeme ve geometriler paylaşılır; bu yüzden
// malzeme canlandırması yalnızca ortak zamana bağlıdır.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once, mat, part, cyl, sph, cone, tor, box, tex, star } from './kit.js';

const GOLD = { emissive: '#7a4e00' };
const glow = (color, opacity = 1) => once('g' + color + opacity, () => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false,
}));
/** Gölge düşürmeyen ışıklı parça. */
const light = (geo, material, x, y, z) => { const m = part(geo, material, x, y, z); m.castShadow = false; return m; };
const gem = (r) => once('gem' + r, () => new THREE.OctahedronGeometry(r));
const rnd = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** Tek geometride küçük taç. */
const crownGeo = () => once('crownGeo', () => {
  const list = [new THREE.CylinderGeometry(0.11, 0.1, 0.07, 12).toNonIndexed()];
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    list.push(new THREE.ConeGeometry(0.04, 0.11, 4).translate(Math.sin(a) * 0.09, 0.08, Math.cos(a) * 0.09).toNonIndexed());
  }
  return mergeGeometries(list);
});
/** Yan yana ve üst üste dikişsiz çizim. */
const wrap = (g, w, h, x, y, r, draw) => {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) if (x + dx > -r && x + dx < w + r && y + dy > -r && y + dy < h + r) { g.save(); g.translate(x + dx, y + dy); draw(); g.restore(); }
};
const picture = (key, w, h, draw) => once('p' + key, () => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
});

// ---- Şapkalar: y=0 baş tepesi ----
export const HATS = {
  hat_founder(g) {
    const gold = mat('#ffc928', GOLD);
    g.add(part(sph(0.33), '#a3123f', 0, 0.04, 0), part(cyl(0.4, 0.37, 0.16, 28), gold, 0, -0.02, 0));
    const rim = part(tor(0.39, 0.03), '#fff3c4', 0, 0.06, 0); rim.rotation.x = Math.PI / 2; g.add(rim);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, x = Math.sin(a), z = Math.cos(a), tall = i % 2 ? 0.24 : 0.36;
      g.add(part(cone(0.09, tall, 4), gold, x * 0.37, 0.06 + tall / 2, z * 0.37));
      g.add(part(gem(0.055), mat(['#ff2f5b', '#3fd0ff'][i % 2], { emissive: ['#7a0020', '#00567a'][i % 2] }), x * 0.41, -0.01, z * 0.41));
    }
    g.add(part(gem(0.1), mat('#ffffff', { emissive: '#7fd8ff' }), 0, 0.47, 0));
    const halo = new THREE.Group(); halo.position.y = 0.62;
    const ring = light(tor(0.36, 0.022), glow('#ffc21f'), 0, 0, 0); ring.rotation.x = Math.PI / 2; halo.add(ring);
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; halo.add(light(gem(0.05), glow('#fff6cc'), Math.sin(a) * 0.36, 0, Math.cos(a) * 0.36)); }
    g.add(halo);
    return (t) => { halo.rotation.set(Math.sin(t * 1.3) * 0.16, t * 1.5, 0); halo.position.y = 0.62 + Math.sin(t * 2) * 0.03; };
  },
  hat_dragon(g) {
    const dark = mat('#4a1226', { emissive: '#1c0008' }), tip = mat('#ffb52e', { emissive: '#a33c00' });
    for (const s of [-1, 1]) {
      let x = 0.24, y = -0.08, a = 0.95;
      for (let i = 0; i < 5; i++) {
        const r = 0.125 - i * 0.021, len = 0.17, c = i === 4 ? part(cone(0.045, 0.2, 10), tip, 0, 0, 0) : part(cyl(r - 0.018, r, len + 0.03, 12), i % 2 ? mat('#6e1b33', { emissive: '#2a000d' }) : dark, 0, 0, 0);
        c.position.set(s * (x + Math.sin(a) * len / 2), y + Math.cos(a) * len / 2, -0.02 - i * 0.025);
        c.rotation.z = -s * a; g.add(c);
        x += Math.sin(a) * len; y += Math.cos(a) * len; a -= 0.36;
      }
    }
    for (let i = 0; i < 4; i++) { const q = 0.1 + i * 0.42, f = part(cone(0.085 - i * 0.008, 0.24, 4), i % 2 ? dark : tip, 0, -0.45 + Math.cos(q) * 0.53, -Math.sin(q) * 0.53); f.rotation.x = -q; g.add(f); }
  },
  hat_beret(g) {
    const top = part(sph(0.44), '#6a27c9', 0.09, 0.02, -0.02); top.scale.set(1, 0.38, 1); top.rotation.z = -0.24;
    const band = part(tor(0.37, 0.045), '#2a0f5c', 0, -0.13, 0); band.rotation.x = Math.PI / 2;
    const b = part(gem(0.1), mat('#ffd34d', GOLD), -0.2, 0.03, 0.35); b.scale.z = 0.4; b.rotation.y = -0.45;
    g.add(top, band, b, part(sph(0.04), '#2a0f5c', 0.13, 0.19, -0.02));
  },
  hat_headset(g) {
    const arc = part(tor(0.49, 0.045, Math.PI), '#20303a', 0, -0.44, 0);
    g.add(arc);
    for (const s of [-1, 1]) {
      const c = part(cyl(0.17, 0.17, 0.11), '#20303a', s * 0.49, -0.46, 0), r = part(tor(0.12, 0.022), mat('#35f0a0', { emissive: '#0c8f58' }), s * 0.555, -0.46, 0);
      c.rotation.z = Math.PI / 2; r.rotation.y = Math.PI / 2; g.add(c, r);
    }
    const arm = part(cyl(0.018, 0.018, 0.42, 8), '#20303a', 0.42, -0.6, 0.24); arm.rotation.set(1.25, 0, 0.35); g.add(arm);
    const led = light(sph(0.045), mat('#35f0a0', { emissive: '#17c97f' }), 0.33, -0.66, 0.43); g.add(led);
    const ant = part(cyl(0.012, 0.018, 0.3, 6), '#20303a', -0.53, -0.2, -0.04); g.add(ant);
    const blip = light(sph(0.035), glow('#19d98a'), -0.53, -0.04, -0.04); g.add(blip);
    return (t) => { blip.scale.setScalar(t % 1 < 0.5 ? 1.5 : 0.7); };
  },
};

// ---- Desenler: { map, limb, emissive, moving } ----
export const PATTERNS = {
  pat_galaxy: () => ({
    limb: '#3a2388', glow: 0.75, drift: [0.025, 0],
    map: tex('galaxy', 1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h), r = rnd(77);
      gr.addColorStop(0, '#150b45'); gr.addColorStop(0.5, '#3a1480'); gr.addColorStop(1, '#0c1650');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const R = 60 + r() * 110, c = ['190,40,170', '40,110,230', '120,50,240', '230,90,130'][i % 4];
        wrap(g, w, h, r() * w, h * 0.5 + (r() - 0.5) * h * 0.8, R, () => {
          const q = g.createRadialGradient(0, 0, 0, 0, 0, R);
          q.addColorStop(0, `rgba(${c},.42)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(-R, -R, R * 2, R * 2);
        });
      }
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.65})`; g.beginPath(); g.arc(r() * w, r() * h, 0.8 + r() * 2.2, 0, 7); g.fill(); }
      g.fillStyle = '#fff6cf';
      for (let i = 0; i < 16; i++) wrap(g, w, h, r() * w, r() * h, 20, () => { g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, q = k % 2 ? 2.6 : 15; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); });
    }),
  }),
  pat_lava: () => ({
    limb: '#4a1a12', glow: 0.9, drift: [0.012, -0.03],
    map: tex('lava', 512, 512, (g, w, h) => {
      const r = rnd(41);
      g.fillStyle = '#ff7a12'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { const R = 40 + r() * 60; wrap(g, w, h, r() * w, r() * h, R, () => { const q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, 'rgba(255,232,90,.8)'); q.addColorStop(1, 'rgba(255,120,10,0)'); g.fillStyle = q; g.fillRect(-R, -R, R * 2, R * 2); }); }
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
        const cx = ((x + (y % 2) * 0.5) * w) / 6 + (r() - 0.5) * 16, cy = ((y + 0.5) * h) / 6 + (r() - 0.5) * 14, pts = Array.from({ length: 7 }, (_, k) => { const a = (k / 7) * 6.283 + r() * 0.5, q = 34 + r() * 11; return [Math.cos(a) * q, Math.sin(a) * q]; });
        const shade = r();
        wrap(g, w, h, cx, cy, 60, () => {
          g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); g.lineJoin = 'round';
          g.strokeStyle = '#8f1c06'; g.lineWidth = 9; g.stroke();
          g.fillStyle = shade > 0.5 ? '#2d0f0d' : '#3b1512'; g.fill();
        });
      }
    }),
  }),
  pat_circuit: () => ({
    limb: '#2c1d6b', glow: 0.95,
    map: tex('circuit', 512, 512, (g, w, h) => {
      const r = rnd(9);
      g.fillStyle = '#19113f'; g.fillRect(0, 0, w, h);
      g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const c = i % 3 ? '#b45cff' : '#3fe9ff', x0 = (i * w) / 22, up = 40 + r() * 150, y0 = r() * h, s = r() < 0.5 ? -1 : 1, d = 18 + r() * 30;
        wrap(g, w, h, x0, y0, 260, () => {
          g.beginPath(); g.moveTo(0, 0); g.lineTo(0, up * 0.6); g.lineTo(s * d, up * 0.6 + d); g.lineTo(s * d, up + d);
          g.strokeStyle = c; g.globalAlpha = 0.3; g.lineWidth = 11; g.stroke(); g.globalAlpha = 1; g.lineWidth = 4; g.stroke();
          g.fillStyle = c; for (const [x, y] of [[0, 0], [s * d, up + d]]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
          g.fillStyle = '#19113f'; g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fill();
        });
      }
    }),
  }),
  pat_armor: () => ({
    limb: '#3d4c59',
    map: tex('armor', 512, 512, (g, w, h) => {
      for (let y = 0; y < 5; y++) {
        const y0 = (y * h) / 5, gr = g.createLinearGradient(0, y0, 0, y0 + h / 5);
        gr.addColorStop(0, '#6d7f8e'); gr.addColorStop(0.5, '#aebcc7'); gr.addColorStop(1, '#5b6b79');
        g.fillStyle = gr; g.fillRect(0, y0, w, h / 5);
        g.fillStyle = '#33414d'; g.fillRect(0, y0, w, 7);
        for (let x = 0; x < 8; x++) {
          const X = ((x + (y % 2) * 0.5) * w) / 8;
          g.fillStyle = '#4b5a67'; g.fillRect(X, y0, 5, h / 5);
          g.fillStyle = '#e4ecf1'; g.beginPath(); g.arc(X + 18, y0 + 24, 5, 0, 7); g.fill();
        }
      }
      g.fillStyle = '#19b377'; g.fillRect(0, h * 0.42, w, 40); g.fillStyle = '#7bf3c0'; g.fillRect(0, h * 0.42 + 6, w, 7);
    }),
  }),
};

// ---- Yüzler: grup ve zemin plakası hazır gelir ----
export const FACES = {
  face_gold: { plate: ['#ffc21f', { emissive: '#8a5600' }], build(g) {
    for (const s of [-1, 1]) {
      const e = part(sph(0.075), '#2a1230', s * 0.115, 1.06, 0.475); e.scale.set(1.15, 0.8, 0.5); e.rotation.z = s * 0.3;
      const p = light(sph(0.03), mat('#7ff0ff', { emissive: '#23c4e8' }), s * 0.115, 1.06, 0.515);
      const b = part(box(0.15, 0.03, 0.05), mat('#fff0b0', GOLD), s * 0.12, 1.155, 0.45); b.rotation.z = s * 0.32;
      g.add(e, p, b);
    }
    const m = part(tor(0.075, 0.018, Math.PI), '#7a3b00', 0, 0.955, 0.47); m.rotation.z = Math.PI;
    g.add(m, part(gem(0.055), mat('#ff2f5b', { emissive: '#8a0024' }), 0, 1.2, 0.44), part(cone(0.035, 0.1, 4), mat('#fff0b0', GOLD), 0, 1.03, 0.5));
  } },
  face_laser: { plate: ['#1a0f24'], build(g) {
    const beams = [];
    for (const s of [-1, 1]) {
      const e = light(box(0.13, 0.05, 0.05), mat('#ff3b4e', { emissive: '#ff1030' }), s * 0.115, 1.07, 0.485); e.rotation.z = s * 0.3;
      const h = light(sph(0.085), glow('#ff2440', 0.55), s * 0.115, 1.07, 0.5);
      const b = light(cyl(0.012, 0.03, 0.75, 8), glow('#ff3350', 0.8), s * 0.115, 1.05, 0.87); b.rotation.x = Math.PI / 2;
      beams.push(h, b); g.add(e, h, b);
    }
    for (let i = -2; i <= 2; i++) g.add(light(box(0.022, 0.05, 0.03), mat('#ff3b4e', { emissive: '#ff1030' }), i * 0.045, 0.94, 0.475));
    return (t) => { const k = 0.8 + Math.sin(t * 23) * 0.2; for (const b of beams) b.scale.x = b.scale.z = k; };
  } },
  face_visor: { plate: ['#f3ecff'], build(g) {
    const v = part(sph(0.31), mat('#4b1fb0', { emissive: '#3a0fa0' }), 0, 1.06, 0.27); v.scale.set(1.04, 0.42, 0.85);
    const line = light(tor(0.27, 0.012, Math.PI), glow('#5ff2ff'), 0, 1.06, 0.29); line.rotation.x = Math.PI / 2;
    const m = part(tor(0.05, 0.015, Math.PI), '#6a27c9', 0, 0.915, 0.475); m.rotation.z = Math.PI;
    g.add(v, line, m);
    for (const s of [-1, 1]) g.add(light(gem(0.045), mat('#5ff2ff', { emissive: '#1fb9d6' }), s * 0.1, 1.06, 0.53));
    return (t) => { line.position.y = 1.06 + Math.sin(t * 2.4) * 0.07; };
  } },
  face_shield: { plate: ['#2c3b46'], build(g) {
    const em = mat('#48ffb0', { emissive: '#12b574' });
    g.add(light(box(0.36, 0.055, 0.05), em, 0, 1.08, 0.47), light(box(0.055, 0.2, 0.05), em, 0, 0.97, 0.485));
    for (const s of [-1, 1]) {
      const p = part(box(0.13, 0.17, 0.05), '#93a5b2', s * 0.125, 0.95, 0.445); p.rotation.y = s * 0.35;
      g.add(p, part(sph(0.025), '#e4ecf1', s * 0.19, 1.15, 0.41));
    }
  } },
};

// ---- Sırt: +z ön, gövde yarıçapı 0.45 ----
export const BACKS = {
  back_wings(g) {
    const map = picture('wing', 320, 384, (c) => {
      // Kök solda, tüyler sağa yelpaze
      for (const [n, len, col, edge] of [[8, 236, ['#fff8dc', '#ffc02e'], '#c97a00'], [6, 150, ['#ffffff', '#ffe28a'], '#e0a020']]) {
        for (let i = 0; i < n; i++) {
          const a = -1.15 + (i / (n - 1)) * 1.95, L = len * (1 - Math.abs(i / (n - 1) - 0.25) * 0.55);
          c.save(); c.translate(14, 230); c.rotate(a);
          const q = c.createLinearGradient(0, 0, L, 0); q.addColorStop(0, col[0]); q.addColorStop(1, col[1]);
          c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(L * 0.6, -27, L, 0); c.quadraticCurveTo(L * 0.6, 21, 0, 9); c.closePath();
          c.fillStyle = q; c.fill(); c.strokeStyle = edge; c.lineWidth = 3; c.stroke(); c.restore();
        }
      }
    });
    const m = once('wingMat', () => new THREE.MeshLambertMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45, alphaTest: 0.45, side: THREE.DoubleSide }));
    const geo = once('wingGeo', () => new THREE.PlaneGeometry(1.44, 1.73).translate(0.656, 0.17, 0));
    const wings = [-1, 1].map((s) => { const p = new THREE.Group(), w = part(geo, m, 0, 0, 0); p.position.set(s * 0.1, 0.95, -0.43); p.scale.x = s; p.add(w); g.add(p); return [s, p]; });
    return (t, run) => { const f = 0.42 + Math.sin(t * (2.2 + 0)) * 0.16 + run * (0.12 + Math.sin(t * 11) * 0.2); for (const [s, p] of wings) p.rotation.y = s * f; };
  },
  back_cape(g) {
    const map = picture('cape', 256, 256, (c, w, h) => {
      const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#c4153f'); q.addColorStop(1, '#7d0a2b');
      c.fillStyle = q; c.fillRect(0, 0, w, h);
      c.fillStyle = 'rgba(60,0,20,.35)'; for (let x = 20; x < w; x += 44) c.fillRect(x, 0, 12, h);
      c.fillStyle = '#ffcf3d'; star(c, w / 2, h * 0.42, 34); c.fillRect(0, h - 62, w, 8); c.fillRect(0, 0, 8, h); c.fillRect(w - 8, 0, 8, h);
      c.fillStyle = '#fffaf0'; c.fillRect(0, h - 54, w, 54);
      c.fillStyle = '#2b1b4d'; for (let x = 0; x < 9; x++) { c.beginPath(); c.ellipse(16 + x * 28, h - (x % 2 ? 36 : 18), 4, 8, 0, 0, 7); c.fill(); }
    });
    const m = once('capeMat', () => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide }));
    const geo = once('capeGeo', () => new THREE.CylinderGeometry(0.47, 0.68, 0.98, 18, 1, true, Math.PI - 1.05, 2.1).translate(0, -0.49, 0));
    const p = new THREE.Group(); p.position.set(0, 1.14, 0); p.add(part(geo, m, 0, 0, 0)); g.add(p);
    const fur = part(tor(0.43, 0.075), '#fffaf0', 0, 1.14, -0.01); fur.rotation.x = Math.PI / 2; fur.scale.set(1, 1, 0.8); fur.position.y = 0.76;
    g.add(fur, part(gem(0.08), mat('#ffcf3d', GOLD), 0, 0.76, 0.5));
    p.position.y = 0.96; p.scale.y = 0.86;
    return (t, run) => { p.rotation.x = 0.03 + Math.sin(t * 1.8) * 0.02 + run * (0.34 + Math.sin(t * 13) * 0.07); };
  },
  back_jet(g) {
    const flames = [];
    for (const s of [-1, 1]) {
      g.add(part(cyl(0.14, 0.15, 0.5), '#8b46f0', s * 0.17, 0.82, -0.55), part(sph(0.14), '#d9c6ff', s * 0.17, 1.07, -0.55), part(cyl(0.09, 0.14, 0.12), '#2a0f5c', s * 0.17, 0.52, -0.55));
      const ring = part(tor(0.148, 0.018), mat('#5ff2ff', { emissive: '#17a9c4' }), s * 0.17, 0.88, -0.55); ring.rotation.x = Math.PI / 2; g.add(ring);
      const f = light(cone(0.1, 0.42, 12), glow('#35c8ff', 0.8), s * 0.17, 0.3, -0.55), c = light(cone(0.055, 0.26, 10), glow('#ffffff', 0.9), s * 0.17, 0.36, -0.55);
      f.rotation.x = c.rotation.x = Math.PI; flames.push([f, 0.46, 0.21], [c, 0.46, 0.13]); g.add(f, c);
    }
    g.add(part(box(0.2, 0.26, 0.12), '#2a0f5c', 0, 0.84, -0.47));
    return (t, run) => { const k = 0.45 + run * 0.7 + Math.sin(t * 31) * 0.09; for (const [f, y, h] of flames) { f.scale.set(0.8 + run * 0.3, k, 0.8 + run * 0.3); f.position.y = y - h * k; } };
  },
  back_shield(g) {
    const map = picture('shield', 256, 256, (c, w) => {
      const q = c.createRadialGradient(128, 128, 10, 128, 128, 128); q.addColorStop(0, '#2fe0a0'); q.addColorStop(1, '#0c7a52');
      c.fillStyle = q; c.fillRect(0, 0, w, w); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(118, 0, 20, w); c.fillRect(0, 118, w, 20);
      c.fillStyle = '#eafff6'; star(c, 128, 128, 66);
    });
    const m = once('shieldMat', () => new THREE.MeshLambertMaterial({ map, emissive: '#0a4a33' }));
    const d = new THREE.Group(); d.position.set(0, 0.8, -0.52); d.rotation.set(0.05, Math.PI, 0);
    const disc = part(once('disc', () => new THREE.CircleGeometry(0.43, 32)), m, 0, 0, 0.055), body = part(cyl(0.43, 0.38, 0.09, 32), '#5b6b79', 0, 0, 0);
    body.rotation.x = Math.PI / 2;
    d.add(disc, body, part(tor(0.43, 0.045), '#dbe5ec', 0, 0, 0.04));
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; d.add(part(sph(0.026), '#8fa1ae', Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0.085)); }
    g.add(d);
  },
};

// ---- Aura: karakterin çevresinde, gövde eğiminden bağımsız ----
export const AURAS = {
  aura_crowns(g) {
    const list = [0, 1, 2].map((i) => { const c = light(crownGeo(), mat('#ffcb2e', { emissive: '#a86a00' }), 0, 0, 0); c.scale.setScalar(1.25); g.add(c); return [c, (i * Math.PI * 2) / 3]; });
    const ring = light(tor(0.82, 0.02), glow('#ffc21f', 0.75), 0, 0.08, 0); ring.rotation.x = Math.PI / 2; g.add(ring);
    return (t) => { for (const [c, a] of list) { const q = a + t * 1.4; c.position.set(Math.cos(q) * 0.85, 0.85 + Math.sin(t * 2 + a) * 0.16, Math.sin(q) * 0.85); c.rotation.y = -t * 2.2; } };
  },
  aura_rings(g) {
    const a = light(tor(0.84, 0.026), glow('#a03cff', 0.9), 0, 0.75, 0), b = light(tor(0.78, 0.02), glow('#19d3f0', 0.9), 0, 0.75, 0);
    g.add(a, b);
    return (t) => { a.rotation.set(Math.PI / 2 + Math.sin(t) * 0.35, Math.cos(t * 0.8) * 0.35, 0); b.rotation.set(Math.PI / 2 - Math.cos(t * 1.2) * 0.4, Math.sin(t * 1.1) * 0.4, 0); a.position.y = 0.75 + Math.sin(t * 1.4) * 0.35; b.position.y = 0.75 - Math.sin(t * 1.4) * 0.35; };
  },
  aura_fireflies(g) {
    const dot = picture('dot', 64, 64, (c) => { const q = c.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff'); q.addColorStop(0.22, '#f3ff9a'); q.addColorStop(0.45, 'rgba(70,220,110,.75)'); q.addColorStop(1, 'rgba(40,200,110,0)'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
    const m = once('flyMat', () => new THREE.PointsMaterial({ map: dot, size: 0.27, transparent: true, depthWrite: false, fog: false }));
    const swarm = [5, 13].map((seed) => {
      const geo = once('fly' + seed, () => { const r = rnd(seed), p = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + r(), d = 0.68 + r() * 0.35; p.push(Math.cos(a) * d, 0.15 + r() * 1.35, Math.sin(a) * d); } return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); });
      const s = new THREE.Points(geo, m); g.add(s); return s;
    });
    return (t) => { swarm[0].rotation.y = t * 0.7; swarm[1].rotation.y = -t * 0.5; swarm[0].position.y = Math.sin(t * 1.3) * 0.12; swarm[1].position.y = Math.cos(t * 1.1) * 0.12; };
  },
};

export const PLATES = {
  plate_founder: { bg: ['#4a3812', '#0f0b05'], ink: '#ffdf80', edge: '#ffc928', crown: true, shine: true },
  plate_nightking: { bg: ['#28409c', '#070b2c'], ink: '#ffffff', edge: '#ffc928', stars: true, crown: true },
  plate_admin: { bg: ['#7a35ee', '#2c0b78'], ink: '#ffffff', edge: '#5ff2ff', shine: true },
  plate_mod: { bg: ['#1fae76', '#075038'], ink: '#f2fff9', edge: '#9bf7d0', shine: true },
};
