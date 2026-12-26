// Harita verisinden Three.js mesh'leri üretir ve her karede konumlarını günceller.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash, windAt, poseAt, tileOffset, dropTime, slimeY, crownY, beltSpeed, beltNext, impacts, trainRun, TRAIN_SPAN, METEOR_WARN } from '/shared/obstacles.js';
import { HEX } from '/shared/maps/final.js';
import { drawFruit, FRUIT_BG, FRUIT_COLORS } from './fruits.js';

export const THEMES = {
  day: {
    sky: ['#3fa9f5', '#9fdcff', '#fff0d9'], fog: '#d8efff', near: 60, far: 190,
    hemi: ['#ffffff', '#c9a7e8', 1.75], sun: ['#fff3d6', 2.3], cloud: '#ffffff',
    floor: ['#ffb8d2', '#ffa6c6', '#d9779f'], start: ['#a5e6c0', '#93dcb2', '#5fb389'],
    checkpoint: ['#ffe27a', '#ffd84f', '#d9a520'], block: ['#7fdcd2', '#6cd0c6', '#3fa39a'],
    mover: ['#77aeff', '#5c9bff', '#3568c4'], tilt: ['#ffb066', '#ff9c42', '#cc6f1d'],
    disc: ['#b98bf0', '#ffe27a', '#7d4fbf'], frame: '#7d4fbf', door: ['#ff7aa5', '#fff4dd'],
  },
  night: {
    sky: ['#16123f', '#4a2a86', '#e0669a'], fog: '#5a3388', near: 50, far: 170,
    hemi: ['#c9c4ff', '#5a3d9a', 2.2], sun: ['#ffd9f0', 1.9], cloud: '#9a78d6',
    floor: ['#6d6ad4', '#605dc6', '#403c94'], start: ['#4fb9b0', '#46aaa2', '#2b7670'],
    checkpoint: ['#ffd84f', '#ffcb2e', '#c98f12'], block: ['#ff8a5c', '#ff7a47', '#bf4f22'],
    mover: ['#4fc3e8', '#38b2da', '#1f7fa3'], tilt: ['#ff6fa0', '#f55a90', '#b03364'],
    disc: ['#8f5fe0', '#4fc3e8', '#5a349f'], frame: '#ffcb2e', door: ['#4fc3e8', '#f4f0ff'],
  },
  space: {
    sky: ['#0b0a2e', '#2a1d6b', '#7a3fa8'], fog: '#3a2a80', near: 55, far: 180, space: true,
    hemi: ['#d6d4ff', '#5b45a8', 2.1], sun: ['#fff0d8', 2.1], cloud: '#6a55b8',
    floor: ['#8f86e0', '#8278d6', '#4c41a0'], start: ['#5fd0c8', '#50c2ba', '#2b7f7a'],
    checkpoint: ['#ffe27a', '#ffd84f', '#d9a520'], block: ['#ff9d6b', '#ff8c55', '#c25a28'],
    mover: ['#5fc3ff', '#46b2f5', '#2570b8'], tilt: ['#ff7fb0', '#f86a9f', '#b83a70'],
    disc: ['#b98bf0', '#ffe27a', '#6a3fb8'], frame: '#ffcb2e', door: ['#5fc3ff', '#f4f0ff'],
  },
  winter: {
    sky: ['#4f9fe0', '#bfe6ff', '#fff6ee'], fog: '#e2f3ff', near: 55, far: 180,
    hemi: ['#ffffff', '#a9c3ea', 1.8], sun: ['#fff2dc', 2.1], cloud: '#ffffff',
    floor: ['#f2f9ff', '#deeefc', '#8fb4dc'], start: ['#d3edfb', '#bfe3f7', '#7fb2d9'],
    checkpoint: ['#ffe27a', '#ffd84f', '#d9a520'], block: ['#8fd0f5', '#7ac2ee', '#4585bb'],
    mover: ['#ff8f9f', '#ff7a8d', '#bf4459'], tilt: ['#9fdcff', '#7fcdf8', '#4a93c4'],
    disc: ['#6fb7f0', '#f4fbff', '#3f78b5'], frame: '#c9445c', door: ['#e8566c', '#fff7ea'],
  },
  castle: {
    sky: ['#4a4aa8', '#e8809a', '#ffd6a0'], fog: '#f2b3a6', near: 60, far: 195, castle: true,
    hemi: ['#fff0e4', '#8a6aa8', 1.8], sun: ['#ffdcae', 2.2], cloud: '#ffdcd8',
    floor: ['#efe2cb', '#e3d3b7', '#ad9474'], start: ['#a9d98c', '#97cc79', '#5f9a4c'],
    checkpoint: ['#ffe27a', '#ffd84f', '#d9a520'], block: ['#a99bc4', '#9a8bb8', '#64568a'],
    mover: ['#6f8fe8', '#5a7bdc', '#324ea3'], tilt: ['#e8667c', '#dc5269', '#99293f'],
    disc: ['#8d6fd0', '#ffe27a', '#5b4aa8'], frame: '#5b4aa8', door: ['#c4384f', '#fff4dd'],
  },
  neon: {
    sky: ['#04040f', '#0d0f2e', '#2a1650'], fog: '#120f33', near: 32, far: 130, space: true, glow: true,
    hemi: ['#b9bfff', '#4a3f94', 1.9], sun: ['#cfd6ff', 1.05], cloud: '#241d52',
    floor: ['#4a4d8f', '#404380', '#24265a'], start: ['#3d8f8a', '#36827d', '#1f5552'],
    checkpoint: ['#ffd84f', '#ffcb2e', '#c98f12'], block: ['#a04fc4', '#9244b6', '#5c2678'],
    mover: ['#2fa4dc', '#2394cc', '#145e85'], tilt: ['#d64a80', '#c43c70', '#822045'],
    disc: ['#6a45c9', '#2fa4dc', '#3f2688'], frame: '#ffcb2e', door: ['#38c0ee', '#f4f0ff'],
  },
  dusk: {
    sky: ['#3b5fc0', '#ff9a8b', '#ffe3a8'], fog: '#ffc2a1', near: 60, far: 190,
    hemi: ['#fff1e0', '#a56bb5', 1.85], sun: ['#ffd9a0', 2.2], cloud: '#ffe6da',
    floor: ['#ffd98a', '#ffcf70', '#d9953a'], start: ['#ff9fb0', '#ff8da1', '#c95a72'],
    checkpoint: ['#fff3c4', '#ffe58f', '#d1a63a'], block: ['#8d7be8', '#7c69de', '#5341a8'],
    mover: ['#5cc6c9', '#48b6ba', '#26868a'], tilt: ['#ff9c6b', '#ff8850', '#c95a26'],
    disc: ['#ff8fa8', '#fff0c9', '#c4506e'], frame: '#5341a8', door: ['#8d7be8', '#fff4dd'],
  },
  volcano: {
    sky: ['#2a0f2e', '#8a2a3c', '#ff8a4a'], fog: '#7a2c38', near: 45, far: 160,
    hemi: ['#ffe0c9', '#a8452f', 2], sun: ['#ffd2a0', 2.1], cloud: '#6a3346',
    floor: ['#8d7f96', '#80728a', '#4a3f56'], start: ['#ffd776', '#ffcb58', '#c98f20'],
    checkpoint: ['#fff3c4', '#ffe58f', '#d1a63a'], block: ['#a98be0', '#9a79d6', '#664aa3'],
    mover: ['#6aa8f0', '#5597e6', '#2f65ad'], tilt: ['#ff9c6b', '#ff8850', '#c95a26'],
    disc: ['#9a8aa6', '#c9bccf', '#54465f'], frame: '#54465f', door: ['#ff7aa5', '#fff4dd'],
  },
  swamp: {
    sky: ['#12455c', '#3f9c8c', '#e8f0a8'], fog: '#7cc0a0', near: 50, far: 170,
    hemi: ['#f0ffe8', '#4d7f86', 1.9], sun: ['#fff6c9', 2.1], cloud: '#d9f2df',
    floor: ['#f0b483', '#e8a670', '#a9683a'], start: ['#ffd776', '#ffcb58', '#c98f20'],
    checkpoint: ['#fff3c4', '#ffe58f', '#d1a63a'], block: ['#a98be0', '#9a79d6', '#664aa3'],
    mover: ['#6aa8f0', '#5597e6', '#2f65ad'], tilt: ['#ff9c6b', '#ff8850', '#c95a26'],
    disc: ['#a98be0', '#ffe27a', '#664aa3'], frame: '#664aa3', door: ['#ff7aa5', '#fff4dd'],
  },
};
// Temadan bağımsız zeminler: [açık, koyu, yan]
const COMMON = {
  pad: ['#8be04e', '#f6ffd9', '#4f9a1e'], finish: ['#ffffff', '#3a2b63', '#ff5d8f'], belt: ['#5b6178', '#ffd93d', '#3a3f52'], strip: ['#ffffff', '#8f8aa8', '#3a3f52'],
  rail: ['#8d86a5', '#837b9c', '#544c70'], rink: ['#d5f3ff', '#c2eafb', '#7cc4de'],
  ice: ['#c9f1ff', '#e9fbff', '#7cc4de'], slab: ['#ff5d6c', '#ff5d6c', '#ff5d6c'], wall: ['#ff5d8f', '#ff5d8f', '#ff5d8f'], low: ['#ffd93d', '#ffd93d', '#ffd93d'],
  teamA: ['#ffb978', '#ffa655', '#c25a10'], teamB: ['#8fc0ff', '#6faaff', '#2458b8'],
};
const STRIP = ['#7be38c', '#ffe066', '#ffab5c', '#ff6272'].map((c) => new THREE.Color(c));   // yavaştan hızlıya
const HEX_COLORS = ['#ffd93d', '#ff7aa5', '#5cc6e8'];

function canvasTex(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const checks = (a, b) => canvasTex(128, (g, s) => {
  g.fillStyle = a; g.fillRect(0, 0, s, s);
  g.fillStyle = b; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2);
});
const chevrons = (a, b) => canvasTex(128, (g, s) => {
  g.fillStyle = a; g.fillRect(0, 0, s, s);
  g.fillStyle = b;
  g.beginPath();
  g.moveTo(0, s * 0.75); g.lineTo(s / 2, s * 0.25); g.lineTo(s, s * 0.75);
  g.lineTo(s, s * 1.15); g.lineTo(s / 2, s * 0.65); g.lineTo(0, s * 1.15);
  g.fill();
});
const stripes = (a, b) => canvasTex(64, (g, s) => {
  g.fillStyle = a; g.fillRect(0, 0, s, s);
  g.fillStyle = b; g.fillRect(0, 0, s, s / 2);
});
const wedges = (a, b) => canvasTex(512, (g, s) => {
  for (let i = 0; i < 12; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.beginPath(); g.moveTo(s / 2, s / 2);
    g.arc(s / 2, s / 2, s, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6); g.fill();
  }
  g.fillStyle = a; g.beginPath(); g.arc(s / 2, s / 2, s * 0.12, 0, 7); g.fill();
});

const CHUNK = 45;   // duran parçalar bu uzunlukta (m) dilimler halinde birleşir, uzaktaki dilim çizilmez
const plain = (g) => (g.index ? g.toNonIndexed() : g.clone());
/** Tek renkli parçayı köşe rengiyle boyar; böylece farklı renkler tek çizimde birleşir. */
function tint(g, color) {
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}
/** Geometrinin yalnızca bir malzeme grubuna ait köşeleri. */
function groupOf(g, index) {
  const out = new THREE.BufferGeometry(), sel = g.groups.filter((x) => x.materialIndex === index), n = sel.reduce((a, x) => a + x.count, 0);
  for (const [name, at] of Object.entries(g.attributes)) {
    const a = new at.array.constructor(n * at.itemSize); let o = 0;
    for (const x of sel) { a.set(at.array.subarray(x.start * at.itemSize, (x.start + x.count) * at.itemSize), o); o += x.count * at.itemSize; }
    out.setAttribute(name, new THREE.BufferAttribute(a, at.itemSize));
  }
  return out;
}
const MOVING = { mover: 1, disc: 1, sweeper: 1, ball: 1, pendulum: 1, slab: 1, wall: 1, tile: 1, wind: 1, train: 1, drum: 1, knob: 1 };
const GLOW = { knob: 1, sweeper: 1, ball: 1, pendulum: 1, slab: 1, wall: 1 };

export class Course {
  constructor(map, world, theme = map.theme) {
    this.map = map; this.world = world;
    this.group = new THREE.Group();
    this.theme = THEMES[theme];
    this.own = [];                      // dispose edilecekler
    this.moving = []; this.banners = []; this.doors = new Map(); this.parts = [];
    this.pose = { x: 0, y: 0, z: 0, angle: 0 };
    this.tex = {};
    this.lambert = new Map();
    for (const el of map.els) if (el.mat !== 'hex') this.build(el);
    if (map.els.some((el) => el.mat === 'hex')) this.hexes();
    if (map.slime) this.slimePool();
    if (map.crown) this.crownProp(map.crown);
    if (map.flying) this.crownProp({ y: map.flying.high, z: 0 });
    if (map.keep) this.heldCrown();
    if (map.meteors) this.meteorPool();
    if (!map.arena) this.arches();
    this.bake();
  }

  /** Köşe renkli ortak malzeme. */
  get painted() { return (this.paint ||= this.keep(new THREE.MeshLambertMaterial({ vertexColors: true }))); }
  /** Duran bütün parçaları dilim ve malzemeye göre birleştirir. */
  bake() {
    const sets = new Map();
    for (const { obj, tops } of this.still || []) {
      obj.updateMatrix(); obj.removeFromParent();
      const see = obj.material.transparent;
      const put = (key, material, geo) => {
        const k = key + '|' + Math.floor(obj.position.z / CHUNK);
        if (!sets.has(k)) sets.set(k, { material, list: [], see });
        sets.get(k).list.push(geo.applyMatrix4(obj.matrix));
      };
      const src = plain(obj.geometry);
      if (see) put('cam', obj.material, src);
      else if (!Array.isArray(obj.material)) put('renk', this.painted, tint(src, obj.material.color));
      else for (const i of [0, 1]) {
        src.groups = obj.geometry.groups;
        const g = groupOf(src, i), m = obj.material[i];
        if (i && tops) put(tops, m, g); else put('renk', this.painted, tint(g, m.color));
      }
    }
    for (const { material, list, see } of sets.values()) {
      const geo = this.keep(mergeGeometries(list)), mesh = new THREE.Mesh(geo, material);
      for (const g of list) g.dispose();
      mesh.castShadow = mesh.receiveShadow = !see;
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const { min, max } = geo.boundingBox;
      this.group.add(mesh);
      this.parts.push({ obj: mesh, z: (min.z + max.z) / 2, half: (max.z - min.z) / 2 });
    }
    this.still = null;
  }
  stay(obj, tops = null) { (this.still ||= []).push({ obj, tops }); }

  keep(o) { this.own.push(o); return o; }
  flat(color, opts) {
    const key = color + JSON.stringify(opts || '');
    if (!this.lambert.has(key)) this.lambert.set(key, this.keep(new THREE.MeshLambertMaterial({ color, ...opts })));
    return this.lambert.get(key);
  }
  texture(key, make) { return (this.tex[key] ||= this.keep(make())); }

  roundedBox(w, h, d, r) { return this.topBox(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1))); }
  /** Kutu: 0. malzeme gövde, 1. malzeme üst yüz. */
  topBox(g) {
    this.keep(g);
    // 6 yüz grubunu 2'ye indir: üst yüz sona alınır, geri kalanı tek grup olur
    const n = g.attributes.position.count / 6;
    for (const a of Object.values(g.attributes)) {
      const k = n * a.itemSize, top = a.array.slice(2 * k, 3 * k);
      a.array.copyWithin(2 * k, 3 * k); a.array.set(top, 5 * k);
    }
    g.clearGroups();
    g.addGroup(0, 5 * n, 0); g.addGroup(5 * n, n, 1);
    return g;
  }

  build(el) {
    const T = this.theme;
    let obj;
    if (el.type === 'grav') { this.gravZone(el); return; }
    if (el.mat === 'rail') this.rails(el);
    if (el.mat === 'tunnel') { this.tunnel(el); return; }
    if (el.type === 'sweeper') obj = this.sweeper(el);
    else if (el.type === 'train') obj = this.train(el);
    else if (el.type === 'bumper') obj = this.bumper(el);
    else if (el.type === 'drum') obj = this.drum(el);
    else if (el.type === 'knob') obj = this.knob(el);
    else if (el.type === 'disc') obj = this.disc(el);
    else if (el.type === 'door') obj = this.door(el);
    else if (el.type === 'ball') obj = this.ball(el);
    else if (el.type === 'pendulum') obj = this.bob(el);
    else if (el.type === 'wind') obj = this.fan(el);
    else if (el.mat === 'fruitTile') obj = this.fruitTile(el);
    else if (el.mat === 'glass' || el.mat === 'gate') {
      obj = new THREE.Mesh(
        this.keep(new THREE.BoxGeometry(el.w, el.h, el.d)),
        this.flat(el.mat === 'gate' ? '#ff5d8f' : '#ffffff', { transparent: true, opacity: el.mat === 'gate' ? 0.42 : 0.14, depthWrite: false }),
      );
      if (el.mat === 'gate') this.gate = obj;
    } else if (el.mat === 'hub' || el.mat === 'frame') {
      obj = new THREE.Mesh(this.roundedBox(el.w, el.h, el.d, 0.15), [this.flat(el.mat === 'hub' ? '#fff4dd' : T.frame), this.flat(el.mat === 'hub' ? '#ff5d6c' : T.frame)]);
      obj.castShadow = true;
    } else {
      const arrow = el.mat === 'tilt' || el.mat === 'pad' || el.mat === 'belt' || el.mat === 'ice';
      const kind = el.belt?.plan ? 'strip' : el.mat, pal = COMMON[kind] || T[kind] || T.floor;
      const draw = () => (arrow ? chevrons : checks)(pal[0], pal[1]);
      const cell = arrow ? 2.6 : 4, rx = Math.max(1, Math.round(el.w / cell)), rz = Math.max(1, Math.round(el.d / cell));
      let top, map;
      if (el.belt) {   // akan bant: dokusu kendine ait
        map = this.keep(this.texture(kind, draw).clone()); map.repeat.set(rx, rz);
        top = this.keep(new THREE.MeshLambertMaterial({ map }));
      } else top = this.flatMap(el.mat, draw);
      const box = this.roundedBox(el.w, el.h, el.d, el.mat === 'pad' ? 0.12 : 0.22);
      if (!el.belt) { const uv = box.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * rz); }
      obj = new THREE.Mesh(box, [this.flat(pal[2]), top]);
      obj.receiveShadow = true;
      obj.castShadow = true;
      if (el.belt) { map.rotation = el.belt.z > 0 ? Math.PI : 0; this.belts = [...(this.belts || []), { map, el, cell, mat: top }]; }
      if (el.mat === 'pad') this.pads = [...(this.pads || []), { obj, t: 0, z: el.z }];
    }
    obj.position.set(el.x, el.y, el.z);
    if (el.rz) obj.rotation.z = el.rz;
    if (el.rx) obj.rotation.x = el.rx;
    this.group.add(obj);
    if (!MOVING[el.type] && el.type !== 'bumper' && obj.isMesh && obj !== this.gate && !el.belt && el.mat !== 'pad' && el.mat !== 'fruitTile' && el.type !== 'door') {
      this.stay(obj, Array.isArray(obj.material) && obj.material[1].map ? el.mat : null);
      return;
    }
    this.parts.push({ obj, z: el.z, half: (el.d || (el.r || el.len || 1) * 2) / 2 + (el.axis === 'z' ? el.amp : 0), free: el.type === 'ball' || el.type === 'wall' || !!this.map.drums });
    if (MOVING[el.type]) this.moving.push({ el, obj });
    if (T.glow && GLOW[el.type]) obj.traverse((o) => { for (const m of [o.material].flat()) if (m) { m.emissive.set(m.map ? '#ffffff' : m.color); m.emissiveMap = m.map; m.emissiveIntensity = 0.6; m.needsUpdate = true; } });
  }

  sweeper(el) {
    const g = new THREE.Group();
    const map = this.texture('bar', () => stripes('#ff4d6d', '#fff7ea')).clone();
    this.keep(map); map.repeat.set(1, Math.round(el.len));
    const bar = new THREE.Mesh(this.keep(new THREE.CapsuleGeometry(el.rad, el.len * 2, 6, 14)), this.keep(new THREE.MeshLambertMaterial({ map })));
    bar.rotation.z = Math.PI / 2;
    bar.castShadow = true;
    const caps = [-1, 1].map((s) => new THREE.SphereGeometry(el.rad * 1.5, 14, 12).translate(s * el.len, 0, 0));
    const ends = new THREE.Mesh(this.keep(mergeGeometries(caps)), this.flat('#ffd93d'));
    ends.castShadow = true;
    g.add(bar, ends);
    return g;
  }

  /** Ray, travers ve hattın çakılı; zeminle birlikte birleşir. */
  rails(el) {
    const top = el.y + el.h / 2, put = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(this.keep(new THREE.BoxGeometry(w, h, d)), this.flat(c)); m.position.set(x, y, z); this.stay(m); };
    for (let x = -el.w / 2 + 0.6; x < el.w / 2; x += 1.25) put(0.5, 0.05, el.d * 0.86, x, top + 0.01, el.z, '#a9714a');
    for (const s of [-1, 1]) put(el.w, 0.07, 0.16, 0, top + 0.05, el.z + s * 0.72, '#e9e6f5');
  }
  /** Hattın iki ucundaki tünel ağzı ve tren gelmeden yanıp sönen ışık. */
  tunnel(el) {
    const s = Math.sign(el.x), T = this.theme, g = new THREE.Group(), x = -s * (el.w / 2);
    const put = (geo, c, px, py, pz) => { const m = new THREE.Mesh(this.keep(geo), typeof c === 'string' ? this.flat(c) : c); m.position.set(px, py, pz); m.castShadow = true; g.add(m); return m; };
    put(new RoundedBoxGeometry(el.w, el.h, el.d, 2, 0.5), T.block[0], 0, 0, 0);
    put(new RoundedBoxGeometry(0.5, el.h + 0.5, el.d + 0.5, 2, 0.2), T.block[2], x + s * 0.1, 0.1, 0);
    const mouth = new THREE.Shape(); mouth.moveTo(-1.45, -1.7); mouth.lineTo(-1.45, 0.45); mouth.absarc(0, 0.45, 1.45, Math.PI, 0, true); mouth.lineTo(1.45, -1.7);
    const hole = put(new THREE.ShapeGeometry(mouth, 14), new THREE.MeshBasicMaterial({ color: '#1a1230' }), x - s * 0.18, 0, 0);
    this.keep(hole.material); hole.rotation.y = -s * Math.PI / 2; hole.castShadow = false;
    const lamp = put(new THREE.SphereGeometry(0.36, 14, 10), this.keep(new THREE.MeshBasicMaterial({ color: '#5a2030' })), x - s * 0.3, el.h / 2 + 0.1, 0);
    g.position.set(el.x, el.y, el.z); this.group.add(g);
    this.parts.push({ obj: g, z: el.z, half: el.d });
    (this.lamps ||= []).push({ lamp, s, z: el.z, y: el.y });
  }
  /** Tren gelmeden 1,4 sn önce geleceği tünelin ışığı yanıp söner. */
  updateLamps(t) {
    this.heads ||= this.map.els.filter((e) => e.type === 'train' && !e.off);
    for (const L of this.lamps) {
      const e = this.heads.find((h) => h.dir === -L.s && Math.abs(h.z - L.z) < 2), wait = e ? (e.period * e.v - trainRun(e, t)) / e.v : 9, now = e ? trainRun(e, t) : 99;
      L.lamp.material.color.set((wait < 1.4 || now < 3) && Math.sin(t * 18) > 0 ? '#ff4050' : wait < 1.4 || now < 3 ? '#ffd93d' : '#5a2030');
    }
  }
  /** Parçaları köşe rengiyle tek çizimde birleştirir: [geometri, renk, x, y, z]. */
  fuse(list) {
    const m = new THREE.Mesh(this.keep(mergeGeometries(list.map(([geo, c, x, y, z]) => { const p = tint(plain(geo), c).translate(x, y, z); geo.dispose(); return p; }))), this.painted);
    m.castShadow = true;
    return m;
  }
  train(el) {
    const list = [], loco = el.mat === 'loco', d = el.dir, put = (...part) => list.push(part);
    const body = loco ? '#ff5d6c' : ['#4fb6ff', '#7be38c', '#ffb02e'][Math.round(el.off / 4.5) % 3], low = -el.h / 2;
    if (loco) {
      put(new RoundedBoxGeometry(1.7, el.h - 0.35, el.d, 2, 0.25), body, -d * 1.2, 0.17, 0);
      put(new RoundedBoxGeometry(1.9, 0.22, el.d + 0.3, 2, 0.1), '#2b1b4d', -d * 1.2, el.h / 2 - 0.05, 0);
      put(new THREE.CylinderGeometry(0.85, 0.85, 2.5, 20).rotateZ(Math.PI / 2), body, d * 0.75, low + 1.25, 0);
      put(new THREE.CylinderGeometry(0.9, 0.9, 0.16, 20).rotateZ(Math.PI / 2), '#ffd93d', d * 1.95, low + 1.25, 0);
      put(new THREE.CylinderGeometry(0.34, 0.2, 0.8, 14), '#2b1b4d', d * 1.2, low + 2.25, 0);
      put(new THREE.SphereGeometry(0.24, 12, 10), '#fff7ea', d * 2.05, low + 1.55, 0);
      for (const s of [-1, 1]) put(new THREE.BoxGeometry(0.75, 0.7, 0.06), '#cfeeff', -d * 1.2, 0.55, s * (el.d / 2 + 0.01));
    } else {
      put(new RoundedBoxGeometry(el.w, el.h - 0.3, el.d, 2, 0.2), body, 0, 0.15, 0);
      put(new THREE.BoxGeometry(el.w - 0.3, 0.05, el.d - 0.3), '#fff7ea', 0, el.h / 2, 0);
      for (const s of [-1, 1]) put(new THREE.BoxGeometry(el.w - 0.5, 0.2, 0.06), '#fff7ea', 0, 0.12, s * (el.d / 2 + 0.01));
    }
    for (const x of [-1.3, 0, 1.3]) for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 14).rotateX(Math.PI / 2), '#2b1b4d', x, low + 0.34, s * (el.d / 2 - 0.02));
    return this.fuse(list);
  }
  bumper(el) {
    const list = [], put = (geo, c, y) => list.push([geo, c, 0, y, 0]), low = -el.h / 2;
    put(new THREE.CylinderGeometry(el.r * 0.72, el.r * 0.86, el.h * 0.72, 22), '#fff7ea', low + el.h * 0.36);
    put(new THREE.TorusGeometry(el.r * 0.84, el.r * 0.17, 10, 28).rotateX(Math.PI / 2), '#ffd93d', low + el.h * 0.46);
    put(new THREE.SphereGeometry(el.r, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), ['#ff5d8f', '#4fb6ff', '#8f5fe0'][el.i % 3], low + el.h * 0.68);
    put(new THREE.CylinderGeometry(el.r * 0.36, el.r * 0.36, 0.07, 18), '#fff7ea', low + el.h * 0.68 + el.r * 0.49);
    const g = this.fuse(list);
    (this.bumpers ||= []).push({ i: el.i, obj: g, t: 0 });
    return g;
  }
  bump(i) { const b = this.bumpers?.find((x) => x.i === i); if (b) b.t = 0.35; }
  drum(el) {
    const g = new THREE.Group(), k = Math.round(el.x) & 1, [a, b] = k ? ['#8f86e0', '#6f64c9'] : ['#5fc3ff', '#3a97d8'];
    const map = this.texture('drum' + k, () => canvasTex(256, (c, s) => {
      c.fillStyle = a; c.fillRect(0, 0, s, s); c.fillStyle = b; c.fillRect(0, 0, s / 2, s);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(0, 0, 8, s); c.fillRect(s / 2, 0, 8, s);
    })).clone();
    this.keep(map); map.repeat.set(12, 1);
    const m = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(el.r, el.r, el.len, 72).rotateZ(Math.PI / 2)), [this.keep(new THREE.MeshLambertMaterial({ map })), this.flat('#fff4dd'), this.flat('#fff4dd')]);
    m.receiveShadow = true; g.add(m);
    return g;
  }
  knob(el) {
    const m = new THREE.Mesh(this.keep(new THREE.SphereGeometry(el.rad, 20, 14)), this.flat('#ff5d8f')); m.castShadow = true;
    return m;
  }
  /** Yer çekimi bölgesi: hafifse mavi ve yukarı, ağırsa kırmızı ve aşağı süzülen oklar. */
  gravZone(el) {
    const low = el.g < 26, color = low ? '#59c8ff' : '#ff5a5a', n = Math.round(el.d * 1.6);
    const box = new THREE.Mesh(this.keep(new THREE.BoxGeometry(el.w, el.h, el.d)), this.keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide })));
    box.position.set(el.x, el.y, el.z);
    const arrow = new THREE.ConeGeometry(0.17, 0.55, 5); if (!low) arrow.rotateX(Math.PI);
    const air = new THREE.InstancedMesh(this.keep(arrow), this.keep(new THREE.MeshBasicMaterial({ color: low ? '#7fd6ff' : '#ff7a6b', transparent: true, opacity: 0.8, depthWrite: false })), n);
    air.frustumCulled = false; this.keep(air); this.group.add(box, air);
    for (const obj of [box, air]) this.parts.push({ obj, z: el.z, half: el.d / 2 });
    (this.gravs ||= []).push({ el, air, n, low });
  }
  updateGravs(t) {
    const o = this.dummy ||= new THREE.Object3D(); o.rotation.set(0, 0, 0);
    for (const { el, air, n, low } of this.gravs) {
      if (!air.visible) continue;
      for (let i = 0; i < n; i++) {
        const u = (hash(el.i, i) + t * (low ? 0.05 : 0.12) * (0.7 + hash(el.i, i, 1) * 0.6)) % 1, side = i % 2 ? 1 : -1;
        o.position.set(el.x + side * (4.6 + hash(el.i, i, 2) * (el.w / 2 - 5)), el.y + (low ? u - 0.5 : 0.5 - u) * el.h, el.z + (hash(el.i, i, 3) - 0.5) * el.d);
        o.scale.setScalar(Math.sin(u * Math.PI) + 0.05); o.updateMatrix(); air.setMatrixAt(i, o.matrix);
      }
      air.instanceMatrix.needsUpdate = true;
    }
  }

  disc(el) {
    const T = this.theme.disc;
    const top = this.keep(new THREE.MeshLambertMaterial({ map: this.texture('disc', () => wedges(T[0], T[1])) }));
    const m = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(el.r, el.r * 0.94, el.h, 40)), [this.flat(T[2]), top, this.flat(T[2])]);
    m.receiveShadow = m.castShadow = true;
    return m;
  }

  ball(el) {
    const fruit = el.mat === 'fruit', c = fruit ? FRUIT_COLORS[[0, 3, 2, 5, 4][el.i % 5]] : '#fff7ea';
    const g = new THREE.Group();
    const map = this.texture('ball' + c, () => (fruit ? stripes(c, new THREE.Color(c).lerp(new THREE.Color('#fff'), 0.22).getStyle()) : stripes('#ff4d6d', c))).clone();
    this.keep(map); map.repeat.set(1, fruit ? 5 : 3);
    const m = new THREE.Mesh(this.keep(new THREE.SphereGeometry(el.rad, 22, 16)), this.keep(new THREE.MeshLambertMaterial({ map })));
    m.rotation.z = Math.PI / 2; m.castShadow = true;
    g.add(m);
    if (fruit) {
      const s = new THREE.Mesh(this.keep(new THREE.ConeGeometry(el.rad * 0.4, el.rad * 0.5, 6)), this.flat('#2f9e52'));
      s.position.y = el.rad * 1.05; g.add(s);
    }
    return g;
  }

  /** Rüzgâr: estiği yanda pervane, bölgede uçuşan çizgiler. */
  fan(el) {
    const g = new THREE.Group(), s = Math.sign(el.v), rotor = new THREE.Group(), R = 1.9;
    const ring = new THREE.Mesh(this.keep(new THREE.TorusGeometry(R + 0.2, 0.2, 10, 30)), this.flat(this.theme.frame));
    const blades = new THREE.Mesh(this.keep(mergeGeometries([0, 1, 2, 3].map((i) => new THREE.BoxGeometry(0.62, R * 0.92, 0.1).rotateY(0.5).translate(0, R * 0.5, 0).rotateZ((i * Math.PI) / 2)))), this.flat('#5cc6e8'));
    const hub = new THREE.Mesh(this.keep(new THREE.SphereGeometry(0.36, 14, 10)), this.flat('#ffd93d'));
    const post = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.2, 0.26, 12, 10)), this.flat('#fff7ea'));
    rotor.add(blades, hub);
    const head = new THREE.Group(); head.add(ring, rotor); head.rotation.y = Math.PI / 2; head.position.set(-s * (el.w / 2 - 0.4), -1, 0);
    post.position.set(-s * (el.w / 2 - 0.4) - s * 0.5, -7, 0);
    for (const m of [ring, blades, post]) m.castShadow = true;
    const n = 14, air = new THREE.InstancedMesh(this.keep(new THREE.BoxGeometry(1.6, 0.035, 0.035)), this.keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })), n);
    air.frustumCulled = false; this.keep(air);
    g.add(head, post, air);
    (this.fans ||= []).push({ el, obj: g, rotor, air, n, s, spin: 0 });
    return g;
  }
  updateFans(t, dt) {
    const o = this.dummy ||= new THREE.Object3D();
    for (const f of this.fans) {
      if (!f.obj.visible) continue;
      const { el, air } = f, k = windAt(el, t);
      f.spin += dt * (1.2 + k * 20); f.rotor.rotation.z = f.spin;
      air.visible = k > 0.02; air.material.opacity = k * 0.6;
      if (air.visible) for (let i = 0; i < f.n; i++) {
        const u = (hash(el.i, i) + t * (0.5 + hash(el.i, i, 1) * 0.35)) % 1;
        o.position.set(f.s * (u - 0.5) * el.w * 0.94, -2.6 + hash(el.i, i, 2) * 2.6, (hash(el.i, i, 3) - 0.5) * el.d * 0.9);
        o.rotation.set(0, 0, 0); o.scale.set(Math.sin(u * Math.PI) + 0.05, 1, 1); o.updateMatrix(); air.setMatrixAt(i, o.matrix);
      }
      air.instanceMatrix.needsUpdate = true;
    }
  }

  /** Sarkaç: grup asıldığı noktada durur ve döner. */
  bob(el) {
    const g = new THREE.Group();
    const rope = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.09, 0.09, el.len, 8)), this.flat('#fff7ea'));
    rope.position.y = -el.len / 2;
    const map = this.texture('bob', () => stripes('#7d4fbf', '#ffd93d')).clone();
    this.keep(map); map.repeat.set(1, 2);
    const ball = new THREE.Mesh(this.keep(new THREE.SphereGeometry(el.rad, 24, 18)), this.keep(new THREE.MeshLambertMaterial({ map })));
    ball.position.y = -el.len; ball.castShadow = true;
    g.add(rope, ball);
    return g;
  }

  fruitTile(el) {
    const mats = [...FRUIT_BG.keys()].map((i) => this.flatMap('fruit' + i, () => canvasTex(256, (g, s) => {
      g.fillStyle = FRUIT_BG[i]; g.fillRect(0, 0, s, s);
      g.translate(s / 2, s / 2); g.scale(-1, -1); drawFruit(g, i, 0, 0, s * 0.92);   // koşan yöne göre düz görünsün
    })));
    const blank = this.flatMap('fruit?', () => canvasTex(256, (g, s) => {
      g.fillStyle = '#efe7ff'; g.fillRect(0, 0, s, s); g.strokeStyle = '#cdbcf0'; g.lineWidth = 18; g.strokeRect(20, 20, s - 40, s - 40);
    }));
    const m = new THREE.Mesh(this.topBox(plain(new THREE.BoxGeometry(el.w, el.h, el.d))), [this.flat('#8d7be8'), blank]);
    m.receiveShadow = m.castShadow = true;
    (this.fruits ||= []).push({ m, el, mats, blank });
    return m;
  }
  flatMap(key, make) {
    const k = 'map:' + key;
    if (!this.lambert.has(k)) this.lambert.set(k, this.keep(new THREE.MeshLambertMaterial({ map: this.texture(key, make) })));
    return this.lambert.get(k);
  }

  hexes() {
    const geo = this.keep(new THREE.CylinderGeometry(HEX * 0.97, HEX * 0.9, 0.5, 6));
    this.hexLayers = HEX_COLORS.map((c, layer) => {
      const els = this.map.els.filter((e) => e.layer === layer);
      const mesh = new THREE.InstancedMesh(geo, this.keep(new THREE.MeshLambertMaterial({ color: '#ffffff' })), els.length);
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.keep(mesh); this.group.add(mesh);
      const base = new THREE.Color(c), light = base.clone().lerp(new THREE.Color('#ffffff'), 0.3);
      return { mesh, els, colors: els.map((e, i) => (i % 2 ? base : light)) };
    });
  }

  slimePool() {
    const [base, hi, lo] = this.map.lava ? ['#ff6a1a', '#ffb02e', '#d93a0c'] : ['#9be33b', '#b9f25e', '#86cc2b'];
    const tex = this.texture('slime', () => canvasTex(256, (g, s) => {
      g.fillStyle = base; g.fillRect(0, 0, s, s);
      for (const [x, y, r] of [[50, 60, 26], [170, 40, 16], [120, 140, 34], [220, 190, 22], [40, 210, 18]]) { g.fillStyle = hi; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = lo; g.beginPath(); g.arc(x + 5, y + 5, r * 0.6, 0, 7); g.fill(); }
    }));
    tex.repeat.set(16, 40);
    this.pool = new THREE.Mesh(this.keep(new THREE.PlaneGeometry(160, 420)), this.keep(this.map.lava ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.93 })));
    this.pool.rotation.x = -Math.PI / 2; this.pool.position.z = this.map.endZ / 2;
    this.pool.tex = tex;
    this.group.add(this.pool);
  }

  /** Tacı Koru: ortada bekleyen ya da taşıyanın başında dönen taç; uzaktan görünsün diye ışık sütunuyla. */
  heldCrown() {
    this.crownProp({ ...this.map.crownAt, y: this.map.crownAt.y + 0.4 });
    this.beam = new THREE.Mesh(this.keep(new THREE.CylinderGeometry(0.55, 0.55, 26, 16, 1, true)), this.keep(new THREE.MeshBasicMaterial({ color: '#ffd84f', transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false })));
    this.group.add(this.beam);
  }
  /** Gölgeler, meteorlar ve kuyrukları; aynı anda en çok n tane görünür. */
  meteorPool() {
    const n = 6, inst = (g, m) => { const o = new THREE.InstancedMesh(this.keep(g), this.keep(m), n); o.frustumCulled = false; this.keep(o); this.group.add(o); return o; };
    const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.rocks = {
      n, last: null, hits: [],
      disc: inst(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), flat('#3a1030', 0.5)),
      ring: inst(new THREE.RingGeometry(0.9, 1.04, 32).rotateX(-Math.PI / 2), flat('#ff3b3b', 0.95)),
      rock: inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#8a4a35', emissive: '#d9430f', emissiveIntensity: 0.55, flatShading: true })),
      tail: inst(new THREE.ConeGeometry(0.85, 4.6, 12, 1, true).translate(0, 2.3, 0), new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.6, depthWrite: false })),
    };
  }
  updateRocks(t) {
    const R = this.rocks, o = this.dummy ||= new THREE.Object3D(), live = this.world.live, seen = live ? this.map.meteors.filter((m) => m.t > t && m.t <= t + METEOR_WARN).slice(0, R.n) : [];
    if (live && R.last !== null && t > R.last && t - R.last < 1) for (const m of impacts(this.map, R.last, t)) this.onImpact?.(m);
    R.last = t;
    for (let i = 0; i < R.n; i++) {
      const m = seen[i], left = m ? m.t - t : 0, k = m ? 1 - left / METEOR_WARN : 0, put = (mesh, y, s, dx = 0, spin = 0) => {
        o.position.set((m?.x || 0) + dx, y, m?.z || 0); o.rotation.set(spin, 0, spin ? spin * 0.7 : 0); o.scale.setScalar(m ? s : 0.0001); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.instanceMatrix.needsUpdate = true;
      };
      const size = m ? m.r + 0.35 : 0;
      put(R.disc, 0.03, size * (0.3 + 0.7 * k)); put(R.ring, 0.04, size);
      const y = left * 30 + size * 0.5, dx = left * 7;
      put(R.rock, y, size * 0.62, dx, t * 5 + i);
      o.position.set((m?.x || 0) + dx, y, m?.z || 0); o.rotation.set(0, 0, -0.23); o.scale.setScalar(m ? size * 0.6 : 0.0001); o.updateMatrix(); R.tail.setMatrixAt(i, o.matrix); R.tail.instanceMatrix.needsUpdate = true;
    }
  }

  crownProp({ y, z }) {
    const g = new THREE.Group(), gold = this.keep(new THREE.MeshLambertMaterial({ color: '#ffc21a', emissive: '#7a4a00' })), gem = this.flat('#ff5d8f');
    g.add(new THREE.Mesh(this.keep(new THREE.CylinderGeometry(1, 0.9, 0.55, 24, 1, true)), gold));
    gold.side = THREE.DoubleSide;
    const spike = this.keep(new THREE.ConeGeometry(0.3, 0.9, 4)), ball = this.keep(new THREE.SphereGeometry(0.15, 10, 8));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, s = new THREE.Mesh(spike, gold), b = new THREE.Mesh(ball, gem);
      s.position.set(Math.sin(a), 0.65, Math.cos(a)); b.position.set(Math.sin(a), 1.12, Math.cos(a));
      s.castShadow = true; g.add(s, b);
    }
    g.position.set(0, y + 0.6, z); g.scale.setScalar(1.35);
    this.crown = g; this.group.add(g);
  }

  door(el) {
    const pivot = new THREE.Group();   // alt kenardan devrilir
    const [c, light] = this.theme.door;
    const panel = new THREE.Mesh(this.keep(mergeGeometries([
      tint(plain(this.roundedBox(el.w, el.h, el.d, 0.18)), c).translate(0, el.h / 2, 0),
      tint(plain(new THREE.TorusGeometry(0.55, 0.13, 8, 24)), light).translate(0, el.h * 0.55, -el.d / 2),
    ])), this.painted);
    panel.castShadow = true;
    const inner = new THREE.Group();
    inner.position.y = -el.h / 2;
    inner.add(panel);
    pivot.add(inner);
    this.doors.set(el.row + ':' + el.idx, { inner, t: 0, open: false, shake: 0, h: el.h, el });
    return pivot;
  }

  arch(z, y, w, color, text) {
    const pole = this.keep(new THREE.CylinderGeometry(0.22, 0.3, 7, 12));
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(pole, this.flat('#fff7ea'));
      p.position.set((s * w) / 2, y + 3.5, z);
      this.stay(p);
    }
    const cv = document.createElement('canvas');
    cv.width = 1024; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = color; g.fillRect(0, 0, 1024, 128);
    g.fillStyle = 'rgba(255,255,255,.22)';
    for (let x = -128; x < 1024; x += 128) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 64, 128); g.lineTo(x + 192, 0); g.lineTo(x + 128, 0); g.fill(); }
    g.font = '800 92px "Baloo 2", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#2b1b4d'; g.fillText(text, 512, 72);
    const map = this.keep(new THREE.CanvasTexture(cv));
    map.colorSpace = THREE.SRGBColorSpace;
    // Yazı iki yandan da düz okunur
    const sides = [new THREE.PlaneGeometry(w, w / 8).rotateY(Math.PI), new THREE.PlaneGeometry(w, w / 8).translate(0, 0, 0.02)];
    const b = new THREE.Mesh(this.keep(mergeGeometries(sides)), this.keep(new THREE.MeshBasicMaterial({ map })));
    b.position.set(0, y + 7, z);
    this.group.add(b);
    this.banners.push({ z, meshes: [b] });
  }

  arches() {
    this.map.checkpoints.forEach((c, i) => this.arch(c.z0 + 0.6, c.y, c.w - 0.8, '#ffd93d', `KONTROL ${i + 1}`));
    const f = this.map.els.find((e) => e.mat === 'finish');
    this.arch(this.map.finishZ, f.y + f.h / 2, 15, '#ff8fb3', 'BİTİŞ');
  }

  openDoor(row, idx, instant) {
    const d = this.doors.get(row + ':' + idx);
    if (d && !d.open) { d.open = true; if (instant) d.t = 1; }
    return d && d.el;
  }
  shakeDoor(row, idx) {
    const d = this.doors.get(row + ':' + idx);
    if (d) d.shake = 0.35;
  }
  bouncePad(z) {
    for (const p of this.pads || []) if (Math.abs(p.z - z) < 4) p.t = 0.35;
  }
  resetDoors() {
    for (const d of this.doors.values()) { d.open = false; d.t = 0; d.shake = 0; d.inner.rotation.set(0, 0, 0); d.inner.visible = true; }
  }

  update(t, dt, camZ, far) {
    for (const p of this.parts) p.obj.visible = p.free || p.z + p.half > camZ - far && p.z - p.half < camZ + far;
    // Kamera tabelanın içinden geçerken görüşü kapatmasın
    for (const b of this.banners) for (const m of b.meshes) m.visible = Math.abs(b.z - camZ) > 3.5 && Math.abs(b.z - camZ) < far;
    for (const { el, obj } of this.moving) {
      if (!obj.visible) continue;
      const P = poseAt(el, t, this.pose, this.world);
      if (el.type === 'drum') { obj.rotation.x = P.angle; continue; }
      if (el.type === 'pendulum') { obj.rotation.z = P.angle; continue; }
      if (el.type === 'tile') { this.tile(el, obj, t, P); continue; }
      obj.visible = !P.gone;
      obj.position.set(P.x, P.y, P.z);
      if (el.type === 'ball') {
        // Yolun başında ve sonunda büyüyüp küçülür, birden belirmez
        const s = P.angle * el.rad;
        obj.scale.setScalar(Math.max(0.01, Math.min(1, s / 0.8, (el.total - s) / 0.8)));
        obj.rotation.x = -P.angle;
      } else obj.rotation.y = P.angle;
    }
    if (this.fans) this.updateFans(t, dt);
    if (this.lamps) this.updateLamps(t);
    if (this.gravs) this.updateGravs(t);
    for (const b of this.bumpers || []) if (b.t > 0) { b.t = Math.max(0, b.t - dt); const k = 1 + Math.sin(b.t * 26) * b.t * 0.7; b.obj.scale.set(k, 2 - k, k); }
    for (const b of this.belts || []) {
      const v = beltSpeed(b.el, t), plan = b.el.belt.plan;
      b.map.offset.y -= (Math.abs(v) / b.cell) * dt;
      if (!plan) continue;
      // Şeridin rengi hızını anlatır; değişmeden önce yeni rengine doğru yanıp söner
      const next = beltNext(b.el, t), now = plan.findLast((s) => s.t <= t) || plan[0];
      b.mat.color.copy(STRIP[now.kind]);
      if (next && next.t - t < 1.4 && Math.sin(t * 16) > 0) b.mat.color.copy(STRIP[next.kind]);
    }
    if (this.rocks) this.updateRocks(t);
    if (this.hexLayers) this.updateHexes(t);
    if (this.fruits) this.updateFruits(t);
    if (this.pool) { this.pool.position.y = slimeY(this.map, this.world.live ? t : 0); this.pool.tex.offset.y = t * 0.01; }
    if (this.crown) {
      this.crown.rotation.y = t * 1.4;
      if (this.map.flying) { this.crown.position.y = crownY(this.map, this.world.live ? t : 0); this.crown.visible = !this.crownTaken; }
      if (this.map.keep) {
        const at = this.crownOn, C = this.map.crownAt, k = 1 - Math.exp(-dt * 16), P = this.crown.position, y = (at ? at.y + 2.35 : C.y + 1.1) + Math.sin(t * 3) * 0.1;
        P.x += ((at ? at.x : C.x) - P.x) * k; P.y += (y - P.y) * k; P.z += ((at ? at.z : C.z) - P.z) * k;
        this.crown.scale.setScalar(at ? 0.62 : 0.95); this.beam.position.set(P.x, P.y + 12, P.z);
      }
    }
    for (const d of this.doors.values()) {
      if (d.open) {
        d.t = Math.min(1, d.t + dt * 2.6);
        d.inner.rotation.x = d.t * d.t * (Math.PI / 2);
        d.inner.position.y = -d.h / 2 - d.t * d.t * 0.17;
      } else if (d.shake > 0) {
        d.shake = Math.max(0, d.shake - dt);
        d.inner.rotation.z = Math.sin(d.shake * 60) * d.shake * 0.12;
      }
    }
    for (const p of this.pads || []) {
      p.t = Math.max(0, p.t - dt);
      p.obj.scale.y = 1 + Math.sin(p.t * 18) * p.t * 4;
    }
  }

  /** Düşecek zemin önce titrer, sonra düşer. */
  tile(el, obj, t, P) {
    obj.visible = P.y > el.y - 13;
    const left = this.world.live ? dropTime(el, this.world) - t : Infinity;
    const shake = left > 0 && left < 1.4 ? 0.05 : 0;
    obj.position.set(P.x + (shake && Math.sin(t * 70 + el.i) * shake), P.y, P.z);
    obj.rotation.x = left < 0 ? Math.min(0.9, -left * 0.7) * (el.i % 2 ? 1 : -1) : 0;
  }
  updateHexes(t) {
    const o = this.dummy ||= new THREE.Object3D(), hot = this.hot ||= new THREE.Color('#ff3b3b'), pale = this.pale ||= new THREE.Color('#fff7d6'), c = this.tmpC ||= new THREE.Color();
    for (const { mesh, els, colors } of this.hexLayers) {
      els.forEach((el, i) => {
        const off = tileOffset(el, t, this.world), left = this.world.live ? dropTime(el, this.world) - t : Infinity;
        o.position.set(el.x, el.y + off, el.z);
        if (left > 0 && left < 1) o.position.y -= 0.1;
        // Sırası gelen basamak yerinde büyüyerek belirir
        const wait = el.showAt === undefined ? 0 : el.showAt - t, s = off < -14 || wait > 1.4 ? 0.0001 : wait > 0 ? 0.15 + 0.6 * (1 - wait / 1.4) : 1;
        o.scale.set((s * el.r) / HEX, s, (s * el.r) / HEX);
        o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
        c.copy(colors[i]); if (left < 1) c.lerp(hot, 0.65); if (wait > 0) c.lerp(pale, 0.6);
        mesh.setColorAt(i, c);
      });
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    }
  }
  updateFruits(t) {
    const k = this.world.live ? this.map.calls.findIndex((c) => t < c.back) : -1, c = this.map.calls[k];
    const show = !!c && t >= c.show && !(c.hide && t > c.call);
    const state = k + (show ? 's' : 'h');
    if (state === this.fruitState) return;
    this.fruitState = state;
    for (const f of this.fruits) f.m.material[1] = show ? f.mats[c.syms[f.el.i]] : f.blank;
  }

  dispose() {
    for (const o of this.own) o.dispose();
    this.group.removeFromParent();
  }
}
