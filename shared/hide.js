// Saklambaç: eşyalar, süreler, puanlar ve eşya yerleşimi. Three.js'ten bağımsızdır.
export const PROPS = [
  { id: 'kutu', name: 'Kutu', r: 0.62, h: 1.1 }, { id: 'varil', name: 'Varil', r: 0.55, h: 1.3 }, { id: 'koni', name: 'Koni', r: 0.5, h: 1.15 }, { id: 'top', name: 'Top', r: 0.62, h: 1.24 },
  { id: 'saksi', name: 'Saksı', r: 0.52, h: 1.4 }, { id: 'cali', name: 'Çalı', r: 0.72, h: 1.2 }, { id: 'tabela', name: 'Tabela', r: 0.45, h: 1.6 }, { id: 'sandik', name: 'Sandık', r: 0.68, h: 0.95 },
  { id: 'tabure', name: 'Tabure', r: 0.5, h: 0.9 }, { id: 'lamba', name: 'Lamba', r: 0.42, h: 1.75 },
];
export const propAt = (id) => PROPS.findIndex((p) => p.id === id);
export const HIDE = {
  ROUNDS: 3,
  HIDE_S: 20, SEEK_S: 100,          // saklanma ve arama süresi
  HIT_RANGE: 1.7, HIT_MS: 600,      // vuruşun eşya yüzeyine uzaklığı ve arası
  MISS_MS: 3000, MISS_HIT_MS: 1500, MISS_SLOW: 0.45,   // boş eşyaya vuran yavaşlar, bir süre vuramaz
  TURN_MS: 2000,                    // yakalanan bu kadar sonra vurmaya başlar
  PEEP_S: 20, PEEP_LAST_S: 7, PEEP_JITTER: 1.2,         // kendiliğinden çıkan ses ve yerinin bulanıklığı
  TAUNT_MS: 8000, SWAP_MS: 700,
  P_CATCH: 8, P_ALL: 5, P_STAY: 1, STAY_S: 5, P_END: 10, P_TAUNT: 3,
};
export const seekersFor = (n) => Math.max(1, Math.round(n / 4));

const solid = (map) => map.solids ||= map.els.filter((e) => e.type === 'box' && e.y + e.h / 2 > 0.3 && e.y - e.h / 2 < 1.4);
/** Yerdeki bir dairenin sabit parçalara değip değmediği. */
export const clearAt = (map, x, z, r) => Math.abs(x) < map.half.x - r && Math.abs(z) < map.half.z - r && !solid(map).some((e) => Math.abs(x - e.x) < e.w / 2 + r && Math.abs(z - e.z) < e.d / 2 + r);
/** En yakın duvara ya da sabit parçaya uzaklık; küçük olan daha kuytudur. */
const nook = (map, x, z) => Math.min(map.half.x - Math.abs(x), map.half.z - Math.abs(z), ...solid(map).map((e) => Math.hypot(Math.max(0, Math.abs(x - e.x) - e.w / 2), Math.max(0, Math.abs(z - e.z) - e.d / 2))));
/** Boş bir yer; taken içindekilere en az gap uzaklıkta. Bulunamazsa null. */
export function freeSpot(map, taken, r, gap, random, tries = 40) {
  let best = null;
  for (let k = 0, got = 0; k < tries && got < 2; k++) {
    const x = (random() * 2 - 1) * map.half.x, z = (random() * 2 - 1) * map.half.z;
    if (Math.hypot(x, z) < map.spawn.r + 2.2 || !clearAt(map, x, z, r + 0.08) || taken.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) continue;
    const s = nook(map, x, z); got++;
    if (!best || s < best.s) best = { x, z, s };
  }
  return best;
}
/** Turun gerçek eşyaları. Yerleri yalnızca sunucu seçer; haritadan ya da tohumdan bilinemez, yoksa fazladan eşya kendini ele verirdi. */
export function layProps(map, random) {
  // Eşyalar bir köşeyi kapatırsa dizilim baştan kurulur, en dolu olanı kalır
  const nav = new Nav(map); let best = [];
  for (let i = 0; i < 6 && best.length < map.props * 0.9; i++) { const l = layOnce(map, random, nav); if (l.length > best.length) best = l; }
  return best;
}
function layOnce(map, random, nav) {
  let out = []; const turn = () => random() * Math.PI * 2, kinds = map.kinds.map(propAt), any = () => kinds[Math.floor(random() * kinds.length)];
  for (const e of solid(map)) if (e.y + e.h / 2 < 1.5 && e.w > 2 && e.d > 2 && random() < 0.5) out.push({ k: any(), x: e.x + (random() - 0.5) * (e.w - 1.6), y: e.y + e.h / 2, z: e.z + (random() - 0.5) * (e.d - 1.6), ry: turn() });
  // Yanına yürünemeyen eşya kalmasın; atılanların yerine yenisi denenir
  for (let i = 0; i < 4 && out.length < map.props; i++) {
    while (out.length < map.props) {
      const k = any(), p = freeSpot(map, out, PROPS[k].r, 1.9, random);
      if (!p) break;
      out.push({ k, x: p.x, y: 0, z: p.z, ry: turn() });
    }
    out = out.filter((p) => p.y > 0 || nav.path({ x: 0, z: 0 }, p, out, PROPS[p.k].r + 1.1));
  }
  return out;
}

/** Eşyanın fizikteki karşılığı. */
export const propEl = (k, x, y, z) => ({ type: 'disc', x, y: y + PROPS[k].h / 2, z, r: PROPS[k].r, h: PROPS[k].h, speed: 0, phase: 0 });

const CELL = 0.8;
/** Botlar için yol bulma: sabit parçalar bir kez, eşyalar her aramada işlenir. */
export class Nav {
  constructor(map) {
    this.nx = Math.ceil((map.half.x * 2) / CELL); this.nz = Math.ceil((map.half.z * 2) / CELL); this.map = map;
    this.wall = new Uint8Array(this.nx * this.nz);
    for (let i = 0; i < this.wall.length; i++) { const p = this.at(i); this.wall[i] = clearAt(map, p.x, p.z, 0.5) ? 0 : 1; }
  }
  at(i) { return { x: (i % this.nx + 0.5) * CELL - this.map.half.x, z: (Math.floor(i / this.nx) + 0.5) * CELL - this.map.half.z }; }
  cell(x, z) {
    const c = Math.max(0, Math.min(this.nx - 1, Math.floor((x + this.map.half.x) / CELL))), r = Math.max(0, Math.min(this.nz - 1, Math.floor((z + this.map.half.z) / CELL)));
    return r * this.nx + c;
  }
  /** Hedefe en çok near kadar yaklaşan yol: [{ x, z }]; yol yoksa null. props: [{ k, x, z }] */
  path(from, to, props, near = 0.8) {
    const { nx, nz } = this, shut = this.wall.slice(), prev = new Int32Array(nx * nz).fill(-1), a = this.cell(from.x, from.z);
    for (const p of props) {
      if (p === to || Math.abs(p.y || 0) > 0.6) continue;
      const R = PROPS[p.k].r + 0.42, k = Math.ceil(R / CELL), c = this.cell(p.x, p.z);
      for (let dz = -k; dz <= k; dz++) for (let dx = -k; dx <= k; dx++) {
        const x = (c % nx) + dx, z = Math.floor(c / nx) + dz;
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const q = this.at(z * nx + x);
        if (Math.hypot(q.x - p.x, q.z - p.z) < R) shut[z * nx + x] = 1;
      }
    }
    prev[a] = a;
    for (let list = [a], i = 0; i < list.length; i++) {
      const c = list[i], q = this.at(c), x = c % nx, z = Math.floor(c / nx);
      if (Math.hypot(q.x - to.x, q.z - to.z) <= near) {
        const out = []; for (let k = c; k !== a; k = prev[k]) out.push(this.at(k));
        return out.reverse();
      }
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const X = x + dx, Z = z + dz, n = Z * nx + X;
        if (X < 0 || Z < 0 || X >= nx || Z >= nz || shut[n] || prev[n] >= 0 || (dx && dz && (shut[z * nx + X] || shut[Z * nx + x]))) continue;
        prev[n] = c; list.push(n);
      }
    }
    return null;
  }
}
