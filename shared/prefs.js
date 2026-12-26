// Oyuncu ayarları. SYNCED içindekiler üyenin hesabında saklanır ve her cihazda gelir;
// ses kapalı mı, görüntü kalitesi, sarsıntı gibi cihaza bağlı olanlar yalnızca o cihazda kalır.
export const KEYS = {
  forward: ['İleri', 'KeyW'], back: ['Geri', 'KeyS'], left: ['Sol', 'KeyA'], right: ['Sağ', 'KeyD'],
  jump: ['Zıpla', 'Space'], dive: ['Dal', 'KeyF'], grab: ['Tut', 'KeyQ'], push: ['İt', 'KeyE'], wheel: ['İfade', 'KeyT'], ready: ['Hazır ol', 'KeyR'],
  talk: ['Bas konuş', 'KeyV'], mic: ['Mikrofonu sustur', 'KeyM'], deaf: ['Sesi sağırlaştır', 'KeyN'],
};
export const SYNCED = ['sfx', 'music', 'sens', 'invert', 'quiet', 'replay', 'voices', 'crowd', 'hello', 'wheel', 'keys',
  'vMode', 'vAuto', 'vThr', 'vRel', 'vIn', 'vOut', 'vNoise', 'vEcho', 'vGain', 'vDuck', 'vFx', 'vHide', 'vSize', 'vNames', 'vWho', 'vSide', 'vMax', 'vPeople', 'qBots', 'qAuto', 'cBots', 'cAuto'];
const num = (a, b) => (v) => typeof v === 'number' && v >= a && v <= b, bool = (v) => typeof v === 'boolean', one = (...a) => (v) => a.includes(v);
const OK = { sfx: num(0, 1), music: num(0, 1), sens: num(0.3, 3), invert: bool, quiet: bool, replay: bool, voices: bool, crowd: bool, hello: bool,
  // Bot ve başlatma seçimi: q ana ekrandan girilen, c kurulan oda için
  qBots: bool, qAuto: bool, cBots: bool, cAuto: bool,
  // Sesli sohbet
  vMode: one('voice', 'ptt'), vAuto: bool, vThr: num(-90, -10), vRel: num(0, 2000), vIn: num(0, 2), vOut: num(0, 2), vNoise: one('off', 'std', 'max'), vEcho: bool, vGain: bool, vDuck: num(0, 1),
  vFx: bool, vHide: bool, vSize: one('s', 'm', 'l'), vNames: one('always', 'talk'), vWho: one('always', 'talk'), vSide: one('left', 'right'), vMax: one(4, 8, 13),
};

/** Yalnızca geçerli ve hesapla taşınan ayarları bırakır. */
export function cleanPrefs(raw) {
  const out = {};
  for (const [k, ok] of Object.entries(OK)) if (ok(raw?.[k])) out[k] = raw[k];
  if (Array.isArray(raw?.wheel)) out.wheel = raw.wheel.filter((x) => typeof x === 'string' && /^\w{1,32}$/.test(x)).slice(0, 8);
  if (raw?.keys && typeof raw.keys === 'object') out.keys = Object.fromEntries(Object.entries(raw.keys).filter(([k, v]) => Object.hasOwn(KEYS, k) && typeof v === 'string' && /^\w{1,24}$/.test(v)));
  // Kişiye özel ses: üye -> yüzde + 1, susturulduysa eksi
  if (raw?.vPeople && typeof raw.vPeople === 'object') out.vPeople = Object.fromEntries(Object.entries(raw.vPeople).filter(([k, v]) => /^\d{1,10}$/.test(k) && Number.isInteger(v) && v !== 0 && Math.abs(v) <= 201).slice(-40));
  return out;
}
