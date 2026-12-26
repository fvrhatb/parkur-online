import { Builder } from './builder.js';

export function sekerVadisi(seed) {
  const b = new Builder(seed).start();
  // Isınma: iki ağır süpürücü
  b.gap(2.5).floor(26, 14).sweeper(19, 6.2, 1.15).sweeper(7, 6.2, -1.4, { phase: 1 });
  b.box(-4.5, 1, 21, 1.4, 3, 1, { mat: 'block' });
  b.box(4.5, 1, 21, 1.4, 3, 1, { mat: 'block' });
  b.checkpoint(7, 14);
  // Kayan platformlar
  b.gap(1.8).mover(5, 5.5, 'x', 3.6, 6);
  b.gap(1.8).mover(5, 5.5, 'x', 3.6, 6, Math.PI);
  b.gap(4).mover(5, 7, 'z', 2, 5).gap(4);
  b.checkpoint(7, 14);
  // Kapılar
  b.floor(26, 15).doorRow(19, 5, 3).doorRow(7, 5, 2);
  b.checkpoint(7, 14);
  // Zıplama pedi
  b.floor(6, 10).pad(8, 17, 13).gap(9).up(1.5).floor(8, 13);
  // Eğimli zemin
  b.tilt(11, 9, 0.17).tilt(11, 9, -0.17);
  b.checkpoint(7, 13);
  // Dönen diskler
  b.gap(1.2).disc(6, 0.7).gap(1.2).disc(6, -0.9).gap(1.2);
  b.finish();
  return b.build({ id: 'seker', name: 'Şeker Vadisi', theme: 'day', kind: 'race', level: 1, goal: 'Bitişe koş' });
}

export function geceFirtinasi(seed) {
  const b = new Builder(seed).start();
  // Basamak taşları
  for (let i = 0; i < 5; i++) {
    b.gap(2.1).up(0.3);
    const shift = i % 2 ? 1.4 : -1.4;
    for (const x of [-4.4, 0, 4.4]) b.box(x + shift, b.y, b.z, 4, 3.6, 1, { mat: 'block' });
    b.z += 4;
  }
  b.gap(2).checkpoint(6, 11);
  // Dar yolda hızlı süpürücüler
  b.floor(27, 9).sweeper(21, 4.3, 1.9).sweeper(13, 4.3, -2.1, { phase: 1.2 }).sweeper(5, 4.3, 2.3);
  b.checkpoint(6, 11);
  // Hızlı platformlar
  b.gap(2).mover(4, 4.5, 'x', 4, 4.4);
  b.gap(2).mover(4, 4.5, 'x', 4, 4.4, 2.2);
  b.gap(2).mover(4, 5, 'y', 1, 3.6);
  b.gap(2).mover(4, 4.5, 'x', 4, 3.8, 4).gap(2);
  b.checkpoint(6, 11);
  // Üç sıra kapı
  b.floor(32, 15).doorRow(25, 5, 2).doorRow(15, 5, 1).doorRow(5, 5, 2);
  b.checkpoint(6, 13);
  // Süpürücülü disk ve ters disk
  b.gap(1.4).disc(5.5, 1.1).sweeper(5.5, 5.2, -1.3).gap(1.4).disc(5, -1.3).gap(1.4);
  b.checkpoint(6, 10);
  // Çift zıplama
  b.floor(5, 7).pad(6, 17, 13).gap(9.5).up(1.5).floor(9, 8).pad(6, 17, 13).gap(9.5).up(1.5).floor(6, 8);
  // Dar eğimler
  b.tilt(9, 6.5, -0.2).tilt(9, 6.5, 0.2).tilt(9, 6.5, -0.2);
  b.checkpoint(6, 10);
  // Son düzlük
  b.floor(16, 10).sweeper(11, 4.8, 2.2).sweeper(4, 4.8, -2.4);
  b.finish();
  return b.build({ noTwist: ['ay'], id: 'gece', name: 'Gece Fırtınası', theme: 'night', kind: 'race', level: 3, goal: 'Bitişe koş' });
}

export function kapiTelasi(seed) {
  const b = new Builder(seed).start();
  b.floor(30, 16).slabRow(21, 4, 4, { period: 4, open: 2.3 }).slabRow(8, 4, 4, { period: 3.6, open: 2, phase: 1 });
  b.checkpoint(6, 14);
  b.gap(2).floor(18, 12).slabRow(12, 3, 4, { period: 3.4, phase: 0.6 }).slabRow(4, 3, 4, { period: 3.4, phase: 1.9 });
  b.gap(2.2).mover(5, 7, 'x', 2.6, 5).gap(2.2);
  b.checkpoint(6, 14);
  b.floor(34, 16).slabRow(27, 4, 4, { period: 3, open: 1.6 }).slabRow(17, 4, 4, { period: 2.8, open: 1.5, phase: 0.8 }).slabRow(7, 4, 4, { period: 2.6, open: 1.4, phase: 0.3 });
  b.checkpoint(6, 14);
  b.floor(10, 12).sweeper(5, 5.6, 1.6);
  // Kaygan iniş
  b.ramp(30, 14, -9, { slide: 14, mat: 'ice' }).floor(14, 14).slabRow(7, 4, 3.5, { period: 3, open: 1.7 });
  b.checkpoint(6, 14);
  b.ramp(26, 12, -8, { slide: 14, mat: 'ice' }).floor(8, 14);
  b.finish();
  return b.build({ id: 'kapi', name: 'Kapı Telaşı', theme: 'day', kind: 'race', level: 1, goal: 'Kapı kalkınca geç' });
}

export function donenTepeler(seed) {
  const b = new Builder(seed).start();
  b.gap(1.2).disc(6, 0.8).gap(1).disc(6, -0.9).gap(1).disc(6, 1).gap(1.2);
  b.checkpoint(6, 13);
  // Toplu yokuş
  const z0 = b.z, y0 = b.y;
  b.floor(5, 14).ramp(26, 14, 6).floor(8, 14);
  b.balls([[b.z - 1, y0 + 6], [z0 + 31, y0 + 6], [z0 + 5, y0], [z0 + 0.5, y0]], 3, { speed: 7.5, period: 6.6, lanes: [-5, -2.5, 0, 2.5, 5] });
  b.checkpoint(6, 13);
  b.gap(1.2).disc(5.5, 1.1).sweeper(5.5, 5, -1).gap(1.2).disc(5.5, -1.2).gap(1.2).mover(5, 6, 'x', 3, 5).gap(1.4);
  b.checkpoint(6, 13);
  const z1 = b.z, y1 = b.y;
  b.floor(4, 13).ramp(22, 13, 6).floor(6, 13);
  b.balls([[b.z - 1, y1 + 6], [z1 + 26, y1 + 6], [z1 + 4, y1], [z1 + 0.5, y1]], 3, { speed: 8.5, period: 5.2, lanes: [-4.5, -1.5, 1.5, 4.5] });
  b.gap(1.2).disc(6, -1.2).gap(1.2);
  b.finish();
  return b.build({ id: 'tepe', name: 'Dönen Tepeler', theme: 'dusk', kind: 'race', level: 1, goal: 'Dönen diskleri aş, toplardan kaç' });
}

export function sarkacGecidi(seed) {
  const b = new Builder(seed).start();
  b.floor(30, 7);
  for (let i = 0; i < 4; i++) b.pendulum(25 - i * 7, { period: 3.2, phase: i * 1.3, amp: 0.95 });
  b.checkpoint(6, 11);
  b.gap(2).floor(20, 11).sweeper(14, 5.2, 1.6).sweeper(5, 5.2, -1.8, { phase: 1 });
  b.gap(2).mover(4.5, 5, 'x', 3.4, 5).gap(2).mover(4.5, 5, 'x', 3.4, 5, 2.4).gap(2);
  b.checkpoint(6, 11);
  // Dar köprü
  b.floor(32, 4.6);
  for (let i = 0; i < 4; i++) b.pendulum(27 - i * 7.5, { period: 2.8, phase: i * 2.1, amp: 1, rad: 1.05 });
  b.checkpoint(6, 11);
  b.floor(8, 9).pad(7, 17, 13).gap(9).up(1.5).floor(24, 9).pendulum(12, { period: 2.6, x: -2 }).pendulum(5, { period: 2.6, x: 2, phase: 1.5 });
  b.checkpoint(6, 11);
  b.gap(1.4).disc(5.5, 1.2).gap(1.4).floor(16, 8).pendulum(11, { period: 2.4 }).pendulum(5, { period: 2.4, phase: 1.6 });
  b.finish();
  return b.build({ id: 'sarkac', name: 'Sarkaç Geçidi', theme: 'night', kind: 'race', level: 2, goal: 'Sallanan toplara çarpma' });
}

export function meyveFirtinasi(seed) {
  const b = new Builder(seed).start();
  const lane = (len, w, v, count, o) => {
    const z = b.z;
    b.belt(len, w, v);
    b.balls([[z + len - 1, b.y], [z + 0.5, b.y]], count, { mat: 'fruit', hop: 1.6, lanes: [-5, -3, -1, 1, 3, 5], ...o });
    for (let i = 1; i < len / 11; i++) b.box(i % 2 ? -3.4 : 3.4, b.y + 1, z + i * 11 - 2, 1.4, 3, 1, { mat: 'block' });
  };
  b.floor(3, 14); lane(40, 14, -2.6, 4, { speed: 9, period: 6.4 });
  b.checkpoint(6, 14);
  b.gap(2).mover(5, 7, 'x', 2.4, 5.5).gap(2);
  b.floor(3, 14); lane(38, 14, -3, 5, { speed: 10, period: 6 });
  b.checkpoint(6, 14);
  b.floor(24, 15).doorRow(17, 5, 3).doorRow(6, 5, 2);
  b.checkpoint(6, 14);
  lane(36, 12, -3.4, 5, { speed: 11, period: 5.4, lanes: [-4.5, -2.2, 0, 2.2, 4.5], rad: 1 });
  b.checkpoint(6, 14);
  b.belt(18, 9, 4).gap(4).floor(5, 12);
  b.finish();
  return b.build({ id: 'meyve', name: 'Meyve Fırtınası', theme: 'day', kind: 'race', level: 2, goal: 'Banda karşı koş, meyvelerden kaç' });
}

export function balcikTirmanisi(seed) {
  const b = new Builder(seed).start();
  const steps = (n, w, rise) => { for (let i = 0; i < n; i++) b.gap(1.4).up(rise).floor(3.4, w, { mat: 'block' }); };
  b.ramp(18, 12, 5); steps(3, 9, 1);
  b.gap(1.4).checkpoint(5, 11);
  b.floor(16, 8).pendulum(11, { period: 3 }).pendulum(5, { period: 3, phase: 1.5 });
  b.ramp(16, 8, 6);
  b.checkpoint(5, 11);
  b.gap(1.6).mover(4.5, 6, 'y', 1.1, 4).gap(1.6).up(1).mover(4.5, 6, 'x', 2.6, 4.6).gap(1.6);
  steps(3, 7, 1.1);
  b.gap(1.4).checkpoint(5, 11);
  const z = b.z, y = b.y;
  b.floor(3, 11).ramp(24, 11, 9).floor(5, 11);
  b.balls([[b.z - 0.5, y + 9], [z + 27, y + 9], [z + 3, y], [z + 0.5, y]], 3, { speed: 8, period: 5.4, lanes: [-3.8, -1.3, 1.3, 3.8] });
  b.checkpoint(5, 11);
  b.floor(16, 9).sweeper(11, 4.4, 1.9).sweeper(4, 4.4, -2.1);
  steps(4, 7, 1.1);
  b.gap(1.4).ramp(14, 9, 5);
  b.finish();
  return b.build({
    noTwist: ['ay'], id: 'balcik', name: 'Balçık Tırmanışı', theme: 'swamp', kind: 'race', level: 3, goal: 'Balçık yetişmeden tepeye çık',
    climb: true, slime: { from: -9, delay: 6, speed: 0.46, max: b.y - 2.5 },
  });
}

export function buzPisti(seed) {
  const b = new Builder(seed).start();
  // Isınma: geniş pistte iki buz bloğu
  b.gap(1.6).rink(30, 14).sweeper(21, 5.6, 1.05).sweeper(8, 5.6, -1.25, { phase: 1 });
  b.checkpoint(6, 13);
  // Kaygan iniş ve sallanan toplar
  b.ramp(24, 12, -7, { slide: 14, mat: 'ice', grip: 0.3 }).rink(22, 11).pendulum(15, { period: 3.2 }).pendulum(6, { period: 3.2, phase: 1.6 });
  b.checkpoint(6, 13);
  // Buz parçaları: sağlı sollu
  for (let i = 0; i < 5; i++) { b.gap(1.5); b.box(i % 2 ? 1.9 : -1.9, b.y, b.z, 6, 6.4, 1, { mat: 'rink', grip: 0.2 }); b.z += 6; }
  b.gap(1.6).checkpoint(6, 13);
  b.gap(1.4).disc(6, 0.8).gap(1.4).disc(6, -0.9).gap(1.4);
  b.checkpoint(6, 13);
  // Dönemeçli kayak
  b.ramp(22, 11, -6, { slide: 14, mat: 'ice', grip: 0.3 }).rink(28, 12).doorRow(20, 3, 2).sweeper(8, 4.8, 1.5);
  b.finish();
  return b.build({ noTwist: ['buz'], id: 'pist', name: 'Buz Pisti', theme: 'winter', kind: 'race', level: 2, goal: 'Zemin kayıyor, dönmeden önce yavaşla' });
}

export function ruzgarKoprusu(seed) {
  const b = new Builder(seed).start();
  b.gap(1.6).floor(26, 9).wind(24, 9, 5, { period: 4 }).wind(12, 9, -5, { period: 4, phase: 2 });
  b.checkpoint(6, 11);
  // Rüzgâra karşı atlama
  for (let i = 0; i < 4; i++) { b.gap(1.9).floor(5.5, 7, { mat: 'block' }); b.wind(6.5, 5, i % 2 ? -4 : 4, { period: 3.6, phase: i * 0.9 }); }
  b.gap(1.9).checkpoint(6, 11);
  // Dar köprü: esinti dinince geç
  b.floor(30, 5).wind(28, 7, -5.5, { period: 3.8, open: 1.9 }).wind(18, 7, 5.5, { period: 3.8, open: 1.9, phase: 1.3 }).wind(8, 7, -5.5, { period: 3.8, open: 1.9, phase: 2.6 });
  b.checkpoint(6, 11);
  b.gap(2).mover(5, 6, 'x', 2.6, 5).gap(2).mover(5, 6, 'x', 2.6, 5, 2.2).gap(2);
  b.checkpoint(6, 11);
  b.floor(24, 9).sweeper(16, 4.2, 1.5).wind(12, 10, 4.5, { period: 3.6 }).sweeper(4, 4.2, -1.6, { phase: 1 });
  b.finish();
  return b.build({ noTwist: ['ay'], id: 'ruzgar', name: 'Rüzgâr Köprüsü', theme: 'dusk', kind: 'race', level: 2, goal: 'Pervaneler iter, esinti dinince geç' });
}

export function yayliKule(seed) {
  const b = new Builder(seed).start();
  // Her yay bir kat yukarı atar
  const hop = (len, w, rise = 4) => { b.pad(Math.min(w, 5), 17, 8.5).gap(4.2).up(rise).floor(len, w); };
  b.floor(8, 10); hop(11, 11); hop(20, 9); b.sweeper(12, 4.3, 1.5);
  hop(5, 12); b.checkpoint(6, 12);
  b.gap(1.6).mover(5, 6, 'y', 1, 4).gap(1.6).floor(9, 8);
  hop(18, 9); b.pendulum(11, { period: 2.9 });
  hop(5, 12); b.checkpoint(6, 12);
  b.gap(1.3).disc(5.5, 1).gap(1.3).floor(8, 9);
  hop(10, 8); hop(17, 8); b.sweeper(10, 3.9, -1.7);
  hop(5, 12); b.checkpoint(6, 12).floor(6, 9);
  hop(10, 9);
  b.finish();
  return b.build({ noTwist: ['ay'], id: 'yayli', name: 'Yaylı Kule', theme: 'day', kind: 'race', level: 2, climb: true, goal: 'Yaylara bas, kat kat yukarı çık' });
}

export function trenGari(seed) {
  const b = new Builder(seed).start();
  // Isınma: tek ray, sonra ters yönde ikinci
  b.floor(6, 14).track({ v: 8, period: 6 }).floor(6, 14).track({ v: 8, period: 6, phase: 2.4, dir: -1 }).floor(4, 14);
  b.checkpoint(6, 14);
  // Çift hat
  b.floor(5, 14).track({ v: 9, period: 5.6, cars: 3 }).track({ v: 9, period: 5.6, phase: 2.8, dir: -1 }).floor(9, 14).sweeper(4.5, 6, 1.3);
  b.gap(1.8).mover(5, 7, 'x', 2.6, 5).gap(1.8);
  b.checkpoint(6, 14);
  // Bariyerler ve hızlı tren
  b.floor(12, 16).slabRow(5, 4, 4, { period: 3.6, open: 2 }).track({ v: 12, period: 4.6, phase: 1 }).floor(9, 16).slabRow(4, 4, 4, { period: 3.4, open: 1.8, phase: 0.8 });
  b.track({ v: 12, period: 4.6, phase: 3.1, dir: -1 }).floor(4, 14);
  b.checkpoint(6, 14);
  // Köprü ayağı: dar peron, sarkaç ve iki yönden tren
  b.gap(1.8).floor(18, 9).pendulum(13, { period: 3.2 }).pendulum(6, { period: 3.2, phase: 1.6 }).gap(1.8).floor(5, 14);
  b.track({ v: 10, period: 5, cars: 3, phase: 0.6 }).track({ v: 10, period: 5, cars: 3, phase: 3.1, dir: -1 }).floor(6, 14).ramp(9, 12, 2.6).floor(5, 12);
  b.checkpoint(6, 14);
  // Üç hat arka arkaya
  b.floor(4, 14).track({ v: 10, period: 5.2 }).floor(2.4, 14).track({ v: 10, period: 5.2, phase: 1.7, dir: -1 }).floor(2.4, 14).track({ v: 10, period: 5.2, phase: 3.4 }).floor(7, 14);
  b.finish();
  return b.build({ id: 'tren', name: 'Tren Garı', theme: 'dusk', kind: 'race', level: 1, goal: 'Trenin önünden kaç ya da vagonun üstünden atla' });
}

export function devLangirt(seed) {
  const b = new Builder(seed).start();
  const field = (len, w, rows, o) => { b.floor(len, w); rows.forEach((xs, i) => xs.forEach((x) => b.bumper(len - 4 - i * ((len - 7) / Math.max(1, rows.length - 1)), x, o))); };
  field(28, 15, [[-4.5, 0, 4.5], [-2.3, 2.3], [-5, 0, 5], [-2.6, 2.6]]);
  b.checkpoint(6, 14);
  // Dönen kollar ve toplar
  const z = b.z, y = b.y;
  b.floor(5, 14).ramp(24, 14, 6).floor(8, 14);
  b.balls([[b.z - 1, y + 6], [z + 29, y + 6], [z + 5, y], [z + 0.5, y]], 3, { speed: 8, period: 6, lanes: [-5, -2.5, 0, 2.5, 5] });
  b.floor(14, 15); for (const s of [-1, 1]) b.sweeper(7, 2.9, 1.7 * s, { x: s * 3.9, phase: s * 0.6 }).bumper(12.4, s * 6);
  b.checkpoint(6, 14);
  // Dar köprüde tamponlar
  b.gap(1.8).floor(22, 8).bumper(18, -2.4).bumper(13, 2.4).bumper(8, -2.4).bumper(3.4, 2.4);
  b.gap(1.6).disc(5.5, 1.1).bumper(5.5, 0, { r: 1.2, power: 12 }).gap(1.6);
  b.checkpoint(6, 14);
  field(24, 13, [[-3.6, 3.6], [0], [-4.4, 4.4]], { r: 1.15 });
  b.sweeper(8, 5.4, 1.5);
  b.finish();
  return b.build({ id: 'langirt', name: 'Dev Langırt', theme: 'night', kind: 'race', level: 2, goal: 'Tamponlar fırlatır, aralarından süzül' });
}

export function kaydirakVadisi(seed) {
  const b = new Builder(seed).start();
  /** Kenarları camlı kaydırak; rocks: [ileri, x] dikilen kayalar. */
  const slide = (len, w, drop, rocks = []) => {
    const z = b.z, y = b.y, a = Math.atan2(drop, len), at = (d) => y - (drop * d) / len;
    b.ramp(len, w, -drop, { slide: 19, mat: 'ice', grip: 0.45 });
    for (const s of [-1, 1]) b.add({ type: 'box', x: s * (w / 2 + 0.15), y: y - drop / 2 + 0.9, z: z + len / 2, w: 0.3, h: 2, d: len / Math.cos(a), rx: a, mat: 'glass' });
    for (const [d, x] of rocks) b.box(x, at(d) + 1.6, z + d - 0.7, 1.4, 2.4, 3, { mat: 'block' });
  };
  b.floor(3, 14); slide(34, 13, 11, [[10, -3], [17, 3], [25, -1]]);
  b.floor(4, 13).gap(3.4).up(-1).floor(5, 13);
  b.checkpoint(6, 13);
  slide(30, 10, 10, [[9, 2.6], [17, -2.6], [24, 1.6]]);
  b.floor(3, 10).gap(4).up(-1.4); slide(24, 10, 8, [[13, 0]]);
  b.floor(5, 12);
  b.checkpoint(6, 13);
  // Çatal: iki dar kaydırak, ortası boş
  const z = b.z, y = b.y, len = 30, drop = 10;
  for (const x of [-4, 4]) { b.z = z; b.y = y; b.ramp(len, 5, -drop, { x, slide: 19, mat: 'ice', grip: 0.45 }); }
  for (const [d, x] of [[11, -5], [20, -3], [15, 5]]) b.box(x, y - (drop * d) / len + 1.6, z + d - 0.6, 1.2, 1.7, 3, { mat: 'block' });
  b.floor(12, 14).bumper(6, -3.2).bumper(6, 3.2);
  b.checkpoint(6, 13);
  slide(36, 11, 13, [[8, 0], [15, -3.6], [15, 3.6], [24, 0]]);
  b.floor(3, 11).gap(4.4).up(-1.6).floor(8, 14);
  b.finish();
  return b.build({ noTwist: ['ay', 'buz'], id: 'kaydirak', name: 'Kaydırak Vadisi', theme: 'swamp', kind: 'race', level: 2, goal: 'Kay, kayalardan kaç, boşluktan atla' });
}
