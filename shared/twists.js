// Sürprizler: haritanın o turluk değişimi. applyTwist, yeni kurulmuş harita verisini
// yerinde değiştirir; fizik map.gravity ve map.grip alanlarını okur (yoksa olağan değer).
import { GRAVITY } from './constants.js';

/** theme: görünüm, yoksa haritanınki kalır. plain: süre rekoru sayılır. */
export const TWISTS = {
  hizli: { name: 'Hızlı', icon: '⚡', text: 'Engeller daha hızlı' },
  buz: { name: 'Buzlu', icon: '❄️', text: 'Zemin kayıyor, erken fren yap', theme: 'winter' },
  ay: { name: 'Ay', icon: '🌙', text: 'Yerçekimi az, uzun zıplarsın', theme: 'space' },
  ayna: { name: 'Ayna', icon: '🔁', text: 'Parkurun sağı solu yer değişti' },
  gece: { name: 'Gece', icon: '🔦', text: 'Karanlıkta engeller parlıyor', theme: 'neon', plain: true },
};
/** Sürprizin parçaları: 'buz+gece' iki sürpriz birdendir. */
export const twistList = (id) => String(id || '').split('+').filter((t) => TWISTS[t]).map((t) => ({ id: t, ...TWISTS[t] }));
export const twistTheme = (id) => twistList(id).findLast((t) => t.theme)?.theme;
export const TWIST_MODES = ['off', 'some', 'all'];
export const TWIST_CHANCE = 0.35;
const FAST = 1.25, MOON = 17, ICE = 0.2;

/** Yarış dışındaki haritalarda anlamlı ve oynanabilir olanlar. */
const ARENA = {
  cubuk: ['hizli', 'buz', 'ayna', 'gece'], duvar: ['ayna', 'gece'], esles: ['buz', 'ay', 'gece'], kuyruk: ['hizli', 'buz', 'ay', 'gece'],
  meteor: ['ay', 'gece'], bant: ['ayna', 'gece'], lav: ['gece'], tacikoru: ['hizli', 'buz', 'ay', 'gece'],
  petek: ['gece'], ucantac: ['gece'], zirve: ['ayna', 'gece'], varil: ['ayna', 'gece'], bomba: ['hizli', 'buz', 'ay', 'gece'], yildiz: ['ayna', 'gece'],
};
/** Bu haritada gelebilecek sürprizler. */
export const twistsFor = (map) => (map.kind === 'race' ? Object.keys(TWISTS).filter((t) => !map.noTwist?.includes(t)) : ARENA[map.id] || []);

/**
 * Turun sürprizi ya da null. stage: şovun kaçıncı turu (0 ilk).
 * 'some' ilk tura dokunmaz; tek haritada her tur şansa bağlıdır.
 */
export function pickTwist(map, { mode = 'some', stage = 0, single = false, off = [], random = Math.random }) {
  const list = twistsFor(map).filter((t) => !off.includes(t));
  if (mode === 'off' || !list.length) return null;
  if (mode === 'some' && ((!single && stage === 0) || random() >= TWIST_CHANCE)) return null;
  return list[Math.floor(random() * list.length)];
}

/** İki farklı sürpriz birden; haritaya uyan tekse o, hiç yoksa null. */
export function pickTwo(map, { off = [], random = Math.random }) {
  const list = twistsFor(map).filter((t) => !off.includes(t)), out = [];
  while (list.length && out.length < 2) out.push(list.splice(Math.floor(random() * list.length), 1)[0]);
  return out.length ? out.sort((a, b) => Object.keys(TWISTS).indexOf(a) - Object.keys(TWISTS).indexOf(b)).join('+') : null;
}

function fast(el) {
  if (el.type === 'sweeper' || el.type === 'disc') { el.speed *= FAST; if (el.accel) el.accel *= FAST; }
  else if (el.type === 'ball') { el.speed *= FAST; el.period /= FAST; }
  else if (el.type === 'train') { el.v *= FAST; el.period /= FAST; el.phase /= FAST; }
  else if (el.type === 'slab') { el.period /= FAST; el.open /= FAST; el.phase /= FAST; }
  else if (el.type === 'mover' || el.type === 'pendulum' || el.type === 'wind') el.period /= FAST;
}
function mirror(el) {
  el.x = -el.x;
  if (el.rz) el.rz = -el.rz;
  if (el.type === 'sweeper' || el.type === 'disc') { el.speed = -el.speed; el.phase = -el.phase; if (el.accel) el.accel = -el.accel; }
  else if (el.type === 'pendulum' || (el.type === 'mover' && el.axis === 'x')) el.phase += Math.PI;
  else if (el.type === 'ball') el.lanes = el.lanes.map((x) => -x);
  else if (el.type === 'wind') el.v = -el.v;
  else if (el.type === 'train') el.dir = -el.dir;
  if (el.belt?.x) el.belt = { ...el.belt, x: -el.belt.x };
}

export function applyTwist(map, id) {
  const list = twistList(id);
  if (!list.length) return map;
  for (const t of list) one(map, t.id);
  map.twist = list.map((t) => t.id).join('+');
  return map;
}
function one(map, id) {
  if (id === 'hizli') map.els.forEach(fast);
  else if (id === 'buz') map.grip = ICE;
  else if (id === 'ay') {
    map.gravity = MOON;
    // Ped aynı yüksekliğe ve aynı uzaklığa atsın
    const k = Math.sqrt(MOON / GRAVITY);
    for (const el of map.els) if (el.type === 'pad') { el.vy *= k; el.vz *= k; }
  } else if (id === 'ayna') {
    map.els.forEach(mirror);
    map.doors.forEach((d) => { d.xs = d.xs.map((x) => -x); });
    map.waves?.forEach((w) => w.row.reverse());
  }
}
