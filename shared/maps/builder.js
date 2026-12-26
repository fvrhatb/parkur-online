// Parkurlar +z yönünde ilerler. Builder bir imleç (z, y) tutar; her çağrı
// parçayı imlecin olduğu yere koyar ve imleci ilerletir. y = zeminin üst yüzü.
export class Builder {
  constructor(seed = 0) {
    this.seed = seed; this.top = 0;
    this.els = []; this.checkpoints = []; this.doors = [];
    this.z = 0; this.y = 0;
  }
  add(el) { el.i = this.els.length; this.els.push(el); return el; }
  box(x, top, z0, len, w, h, extra = {}) {
    return this.add({ type: 'box', x, y: top - h / 2, z: z0 + len / 2, w, h, d: len, mat: 'floor', ...extra });
  }
  gap(n) { this.z += n; return this; }
  up(n) { this.y += n; return this; }
  floor(len, w, extra) {
    this.box(0, this.y, this.z, len, w, 1, extra);
    this.z += len;
    return this;
  }
  start() {
    // Yarış başlayınca arkadan öne düşen zemin; kapının önündeki şerit kalır
    const tile = (x, top, z0, len, w, h, mat, dropAt) => this.box(x, top, z0, len, w, h, { type: 'tile', mat, dropAt });
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) {
      tile(-6 + c * 4, 0, -10 + r * 2.65, 2.65, 4, 1, 'start', 5 + r * 1.15 + ((c * 7 + r * 3) % 4) * 0.22);
    }
    this.box(0, 0, 5.9, 2.1, 16, 1, { mat: 'start' });
    for (const x of [-7.9, 7.9]) for (let r = 0; r < 6; r++) tile(x, 3, -10 + r * 2.65, 2.65, 0.3, 3, 'glass', 5.4 + r * 1.15);
    tile(0, 3, -10.1, 0.3, 16, 3, 'glass', 5);
    this.gateZ = 5.5;
    this.add({ type: 'gate', x: 0, y: 1.5, z: this.gateZ, w: 16, h: 3, d: 0.4, mat: 'gate' });
    this.z = 8;
    return this;
  }
  checkpoint(len, w) {
    this.checkpoints.push({ z0: this.z, z1: this.z + len, y: this.y, w });
    return this.floor(len, w, { mat: 'checkpoint' });
  }
  finish() {
    this.finishZ = this.z + 5;
    this.floor(18, 16, { mat: 'finish' });
    const top = this.y + 3, glass = { mat: 'glass' };
    this.box(-7.9, top, this.finishZ, 13, 0.3, 3, glass);
    this.box(7.9, top, this.finishZ, 13, 0.3, 3, glass);
    this.box(0, top, this.z - 0.3, 0.3, 16, 3, glass);
    return this;
  }
  /** Son döşenen zeminin üstüne, imleçten `back` metre geriye süpürücü koyar. */
  sweeper(back, len, speed, { x = 0, height = 0.75, phase = 0 } = {}) {
    const z = this.z - back;
    this.add({ type: 'sweeper', x, y: this.y + height, z, len, rad: 0.28, speed, phase });
    this.box(x, this.y + height + 0.55, z - 0.45, 0.9, 0.9, height + 0.55, { mat: 'hub' });
    return this;
  }
  mover(len, w, axis, amp, period, phase = 0, x = 0) {
    this.add({ type: 'mover', x, y: this.y - 0.4, z: this.z + len / 2, w, h: 0.8, d: len, axis, amp, period, phase, mat: 'mover' });
    this.z += len;
    return this;
  }
  disc(r, speed) {
    this.add({ type: 'disc', x: 0, y: this.y - 0.5, z: this.z + r, r, h: 1, speed, phase: 0, mat: 'disc' });
    this.z += 2 * r;
    return this;
  }
  tilt(len, w, rz) {
    this.box(0, this.y, this.z, len, w, 1, { rz, slide: 15, mat: 'tilt' });
    this.z += len;
    return this;
  }
  /** `rise` kadar yükselen (eksi: alçalan) rampa. */
  ramp(len, w, rise, extra = {}) {
    const a = Math.atan2(rise, len), h = 1;
    this.add({
      type: 'box', x: 0, y: this.y + rise / 2 - (h / 2) * Math.cos(a), z: this.z + len / 2 + (h / 2) * Math.sin(a),
      w, h, d: len / Math.cos(a), rx: -a, mat: 'floor', ...extra,
    });
    this.z += len; this.y += rise;
    return this;
  }
  /** Kaygan düz zemin. */
  rink(len, w, extra) { return this.floor(len, w, { mat: 'rink', grip: 0.2, ...extra }); }
  /** İmlecin `back` gerisinden başlayan `len` uzunluğunda yan rüzgâr; v > 0 +x yönüne iter. Pervanesi estiği yandadır. */
  wind(back, len, v, { period = 4, open = 2.2, phase = 0, side = 9 } = {}) {
    this.add({ type: 'wind', x: 0, y: this.y + 3, z: this.z - back + len / 2, w: side * 2, h: 9, d: len, v, period, open, phase, mat: 'fan' });
    return this;
  }
  /** Üstündekini z yönünde `v` hızıyla taşıyan bant. */
  belt(len, w, v) { return this.floor(len, w, { mat: 'belt', belt: { z: v } }); }
  /** İmlecin `back` gerisinde, yan yana inip kalkan kapılar. */
  slabRow(back, count, cell, { period = 3.4, open = 1.9, shift = 0.5, phase = 0 } = {}) {
    const z = this.z - back, x0 = -((count - 1) * cell) / 2;
    for (let i = 0; i < count; i++) {
      this.add({ type: 'slab', x: x0 + i * cell, y: this.y + 1.6, z, w: cell - 0.5, h: 3.2, d: 0.6, period, open, phase: phase + (i % 2 ? shift * period : 0), mat: 'slab' });
    }
    for (let i = 0; i <= count; i++) this.box(x0 - cell / 2 + i * cell, this.y + 6.8, z - 0.45, 0.9, 0.45, 6.8, { mat: 'frame' });
    this.box(0, this.y + 7.2, z - 0.45, 0.9, count * cell + 0.45, 0.5, { mat: 'frame' });
    return this;
  }
  /** Sarkaç: ucu zemine `clear` kadar yaklaşan top. */
  pendulum(back, { x = 0, len = 6, rad = 1, amp = 0.9, period = 3, phase = 0, clear = 0.35 } = {}) {
    const z = this.z - back, top = this.y + clear + rad + len;
    this.add({ type: 'pendulum', x, y: top, z, len, rad, amp, period, phase, mat: 'bob' });
    const w = 2 * Math.sin(amp) * len + 2 * rad + 2.2;
    this.box(x, top + 0.35, z - 0.25, 0.5, w, 0.7, { mat: 'frame' });
    return this;
  }
  /** points: topun yuvarlandığı [z, y] noktaları (yukarıdan aşağıya). */
  balls(points, count, { rad = 0.9, speed = 7, period = 5, lanes = [-3, 0, 3], hop = 0, hopLen = 6, mat = 'ball' } = {}) {
    let s = 0;
    const path = points.map(([z, y], i) => { if (i) s += Math.hypot(z - points[i - 1][0], y - points[i - 1][1]); return { z, y, s }; });
    for (let i = 0; i < count; i++) {
      this.add({ type: 'ball', x: 0, y: path[0].y, z: path[0].z, rad, speed, period, phase: i / count, lanes, path, total: s, hop, hopLen, seed: this.seed, mat });
    }
    return this;
  }
  /**
   * Yolu kesen ray ve iki yandaki tünel. dir: 1 sağa, -1 sola. cars: lokomotifin ardındaki vagon sayısı.
   * Vagonların üstüne zıplanabilir, lokomotif yüksektir.
   */
  track({ v = 9, period = 5.5, phase = 0, dir = 1, cars = 2 } = {}) {
    const len = 3.2, z = this.z + len / 2;
    this.floor(len, 25, { mat: 'rail' });
    for (let i = 0; i <= cars; i++) {
      const h = i ? 1.35 : 2.5;
      this.add({ type: 'train', x: 0, y: this.y + 0.1 + h / 2, z, w: 4.1, h, d: 2.3, v, period, phase, dir, off: i * 4.5, mat: i ? 'wagon' : 'loco' });
    }
    for (const s of [-1, 1]) this.box(s * 14.5, this.y + 4.4, z - 2.1, 4.2, 5.4, 5.4, { mat: 'tunnel' });
    return this;
  }
  /** Tampon; son zeminin üstüne, imlecin `back` gerisine. */
  bumper(back, x, { r = 1, power = 11 } = {}) {
    this.add({ type: 'bumper', x, y: this.y + 0.75, z: this.z - back, r, h: 1.5, power, mat: 'bumper' });
    return this;
  }
  /** Yer çekimi bölgesi: imlecin `back` gerisinden `len` uzunluğunda; low ... top imlecin yüksekliğine göre. */
  grav(back, len, g, { w = 20, low = -10, top = 14 } = {}) {
    this.add({ type: 'grav', x: 0, y: this.y + (low + top) / 2, z: this.z - back + len / 2, w, h: top - low, d: len, g, mat: 'grav' });
    return this;
  }
  /** Son zeminin sonuna zıplama pedi. */
  pad(w, vy, vz) {
    this.add({ type: 'pad', x: 0, y: this.y + 0.1, z: this.z - 1.6, w, h: 0.3, d: 2.8, vy, vz, mat: 'pad' });
    return this;
  }
  /** İmleçten `back` metre geriye, `count` kapılı duvar; `real` tanesi açılır. */
  doorRow(back, count, real) {
    const z = this.z - back, cell = 3, row = this.doors.length;
    const x0 = -((count - 1) * cell) / 2;
    const xs = [];
    for (let i = 0; i < count; i++) {
      const x = x0 + i * cell;
      xs.push(x);
      this.add({ type: 'door', row, idx: i, x, y: this.y + 1.5, z, w: cell - 0.4, h: 3, d: 0.4, mat: 'door' });
    }
    for (let i = 0; i <= count; i++) {
      this.box(x0 - cell / 2 + i * cell, this.y + 3.1, z - 0.3, 0.6, 0.4, 3.1, { mat: 'frame' });
    }
    this.box(0, this.y + 3.9, z - 0.3, 0.6, count * cell + 0.4, 0.8, { mat: 'frame' });
    const side = (count * cell) / 2 + 1.7;
    for (const s of [-1, 1]) this.box(s * side, this.y + 3.9, z - 0.3, 0.6, 3, 5, { mat: 'frame' });
    this.doors.push({ z, y: this.y, xs, real });
    return this;
  }
  build(meta) {
    const lowest = Math.min(...this.els.map((e) => (e.path ? e.path[e.path.length - 1].y : e.y)));
    return {
      ...meta, els: this.els, checkpoints: this.checkpoints, doors: this.doors,
      gateZ: this.gateZ, finishZ: this.finishZ, endZ: this.z, endY: this.y, killY: lowest - 10,
      maxY: Math.max(...this.els.map((e) => e.y)) + 25,
    };
  }
}
