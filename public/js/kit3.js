// Patron savaşı ve mini oyunların ortak çizim parçaları.
import * as THREE from 'three';

const mats = new Map(), glows = new Map();
export const flat = (color) => { if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color })); return mats.get(color); };
export const lit = (color) => { if (!glows.has(color)) glows.set(color, new THREE.MeshBasicMaterial({ color })); return glows.get(color); };
/** Yerde duran saydam işaret; her parçanın kendi malzemesi olur, sonra bırakılır. */
export const paint = (color, opacity = 0.4) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
export function mesh(geo, mat, x = 0, y = 0, z = 0, parent = null) {
  const m = new THREE.Mesh(geo, typeof mat === 'string' ? flat(mat) : mat); m.position.set(x, y, z); parent?.add(m); return m;
}
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
export const tube = (a, b, h, n = 20, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open);
export const disc = (r, n = 40) => new THREE.CircleGeometry(r, n).rotateX(-Math.PI / 2);
export const ring = (a, b, n = 48) => new THREE.RingGeometry(a, b, n).rotateX(-Math.PI / 2);
export const slab = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
/** Merkezden 0 yönüne (+z) açılan yelpaze. */
export function fan(r, half, n = 24) {
  const p = [0, 0, 0], idx = [];
  for (let i = 0; i <= n; i++) { const a = -half + (2 * half * i) / n; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); if (i < n) idx.push(0, i + 1, i + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Grubu sahneden kaldırır, kendine ait geometri ve malzemeleri bırakır. */
export function drop(o) {
  o.removeFromParent();
  o.traverse((m) => { if (m.isInstancedMesh) m.dispose(); m.geometry?.dispose(); if (m.material && ![...mats.values(), ...glows.values()].includes(m.material)) m.material.dispose(); });
}
export const shade = (g) => { g.traverse((m) => { if (m.isMesh && !m.material.transparent) { m.castShadow = true; m.receiveShadow = true; } }); return g; };
