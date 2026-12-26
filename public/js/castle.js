// Şato görünümünün manzarası: iki yandaki kuleler, uzaktaki büyük şato ve bayraklar. Tek çizim çağrısı.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const STONE = ['#cdbfae', '#bdaea0', '#d8cbb6'], ROOF = ['#5b4aa8', '#b5405f', '#3f6fb8'], C = new THREE.Color();
/** length: haritanın sonu, floorY: bulut yüksekliği, arena: ortası sıfırda olan alan mı. */
export function makeCastle(length, floorY, arena) {
  const list = [];
  let s = 5; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const add = (geo, color, x, y, z, ry = 0) => {
    const g = geo.toNonIndexed(), n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(color); for (let i = 0; i < n; i++) C.toArray(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); if (ry) g.rotateY(ry); g.translate(x, y, z); list.push(g); geo.dispose();
  };
  const tower = (x, z, R, H, i) => {
    const y = floorY - 6, st = STONE[i % 3], rf = ROOF[i % 3], top = y + H;
    add(new THREE.CylinderGeometry(R, R * 1.1, H, 12), st, x, y + H / 2, z); add(new THREE.CylinderGeometry(R * 1.25, R, R * 0.5, 12), STONE[(i + 1) % 3], x, top, z);
    for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; add(new THREE.BoxGeometry(R * 0.4, R * 0.4, R * 0.3), st, x + Math.sin(a) * R * 1.12, top + R * 0.42, z + Math.cos(a) * R * 1.12, a); }
    add(new THREE.ConeGeometry(R * 1.12, R * 2.3, 12), rf, x, top + R * 1.4, z);
    // Bayrak ve ışıklı pencereler
    const p = top + R * 2.5; add(new THREE.CylinderGeometry(0.09, 0.09, R * 1.1, 5), '#6b4a34', x, p + R * 0.4, z);
    const f = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, R * 0.55, 0, R * 1.1, R * 0.27, 0, 0, 0, 0, R * 1.1, R * 0.27, 0, 0, R * 0.55, 0], 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); f.computeVertexNormals(); add(f, '#ffd23d', x, p + R * 0.35, z, r() - 0.5);
    for (let k = 0; k < 3; k++) { const a = r() * 6.28; add(new THREE.BoxGeometry(R * 0.28, R * 0.55, 0.3), '#ffe79a', x + Math.sin(a) * R * 1.02, top - R * (0.9 + k * 1.1), z + Math.cos(a) * R * 1.02, a); }
  };
  let i = 0;
  if (arena) for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28 + 0.3, d = 48 + r() * 16; tower(Math.sin(a) * d, Math.cos(a) * d, 2.6 + r() * 1.8, 20 + r() * 12, i++); }
  else for (let z = 5; z < length + 20; z += 30) for (const x of [-1, 1]) tower(x * (32 + r() * 18), z + r() * 14, 2.3 + r() * 1.8, 17 + r() * 12, i++);
  // Uzakta, yolun sonunda büyük şato
  const Z = arena ? 95 : length + 62;
  for (const [x, dz, R, H] of [[0, 14, 7, 44], [-15, 8, 4.6, 34], [15, 8, 4.6, 34], [-27, 0, 3.8, 26], [27, 0, 3.8, 26]]) tower(x, Z + dz, R, H, i++);
  for (const x of [-14, 14]) add(new THREE.BoxGeometry(26, 20, 4), STONE[0], x, floorY + 4, Z + 2); for (let x = -26; x <= 26; x += 4) add(new THREE.BoxGeometry(2, 2, 4), STONE[2], x, floorY + 15, Z + 2);
  const geo = mergeGeometries(list); for (const g of list) g.dispose();
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); m.frustumCulled = false; return m;
}
