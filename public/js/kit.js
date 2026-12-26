// Kozmetik parçaların ortak yapı taşları: her geometri ve malzeme bir kez üretilir.
import * as THREE from 'three';

const memo = new Map();
export const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
export const mat = (color, extra) => once('m' + color + JSON.stringify(extra || ''), () => new THREE.MeshLambertMaterial({ color, ...extra }));
export const part = (geo, color, x, y, z, extra) => {
  const m = new THREE.Mesh(geo, typeof color === 'string' ? mat(color, extra) : color);
  m.position.set(x, y, z); m.castShadow = true;
  return m;
};
export const cyl = (a, b, h, n = 24) => once(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
export const sph = (r, ...a) => once(`s${r},${a}`, () => new THREE.SphereGeometry(r, 18, 14, ...a));
export const cone = (r, h, n = 20) => once(`k${r},${h},${n}`, () => new THREE.ConeGeometry(r, h, n));
export const tor = (r, t, arc = Math.PI * 2) => once(`t${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 10, 28, arc));
export const box = (w, h, d) => once(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));

export function tex(key, w, h, draw) {
  return once('x' + key, () => {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  });
}
export const star = (g, x, y, r) => {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.fill();
};
