// Oyuncunun ayarları. Bu cihazda saklanır; hesapla taşınanlar shared/prefs.js içindedir.
import { KEYS, SYNCED, cleanPrefs } from '/shared/prefs.js';
export { KEYS };
const KEY = 'parkur.ayar';
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };   // gizli modda erişim kapalı olabilir

const DEF = { sfx: 0.8, music: 0.35, muted: false, sens: 1, invert: false, quality: 'auto', best: null, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, quiet: false, replay: true, voices: true, crowd: true, hello: true, wheel: null, keys: {},
  vMode: 'voice', vAuto: true, vThr: -50, vRel: 200, vIn: 1, vOut: 1, vNoise: 'std', vEcho: true, vGain: true, vDuck: 0.3, vFx: true, vHide: false, vSize: 'm', vNames: 'always', vWho: 'always', vSide: 'left', vMax: 8, vPeople: {},
  qBots: true, qAuto: true, cBots: false, cAuto: false,
  vMuted: false, vDeaf: false, vMic: '', vSpk: '' };

export const prefs = { ...DEF };
{
  // Eski sürümün iki ayarı taşınır
  prefs.muted = read('parkur.muted') === '1'; prefs.quiet = read('parkur.quiet') === '1';
  let old = null;
  try { old = JSON.parse(read(KEY)); } catch { /* bozuk kayıt: varsayılan */ }
  if (old && typeof old === 'object') {
    Object.assign(prefs, cleanPrefs(old));
    for (const k of ['muted', 'shake', 'vMuted', 'vDeaf']) if (typeof old[k] === 'boolean') prefs[k] = old[k];
    for (const k of ['vMic', 'vSpk']) if (typeof old[k] === 'string') prefs[k] = old[k];
    if (['auto', 'low', 'mid', 'high', 'ultra'].includes(old.quality)) prefs.quality = old.quality;
    if (['min', 'low', 'mid', 'high', 'ultra'].includes(old.best)) prefs.best = old.best;
  }
}
const subs = new Set();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* gizli mod */ } };
/** fn(ad, değer): bir ayar değişince çağrılır. */
export const onPref = (fn) => { subs.add(fn); };
export function setPref(name, value) {
  prefs[name] = value; save();
  for (const fn of subs) fn(name, value);
  if (SYNCED.includes(name)) later();
}

// ---- Hesapla taşıma: üye girişinde hesaptaki ayarlar gelir, değişiklikler birkaç saniye içinde hesaba yazılır ----
let push = null, timer = 0;
const mine = () => cleanPrefs(prefs);
const later = () => { if (!push) return; clearTimeout(timer); timer = setTimeout(flush, 1500); };
function flush() { if (!timer) return; clearTimeout(timer); timer = 0; push?.(mine()); }
addEventListener('pagehide', flush);
/** saved: hesaptaki ayarlar (yoksa null, o zaman bu cihazdakiler hesaba yazılır). send(ayarlar). Üye çıkınca send null verilir. */
export function syncPrefs(send, saved = null) {
  if (!send) { clearTimeout(timer); timer = 0; push = null; return false; }
  const first = !push;
  push = send;
  if (!first) return false;
  if (!saved) { later(); return false; }
  for (const k of SYNCED) {
    const v = k in saved ? saved[k] : DEF[k];
    if (JSON.stringify(v) === JSON.stringify(prefs[k])) continue;
    prefs[k] = v;
    for (const fn of subs) fn(k, v);
  }
  save();
  return true;
}
/** İlk tuşunu başka bir eylem aldıysa eylem tuşsuz kalır. */
export const keyOf = (act) => prefs.keys[act] || (Object.values(prefs.keys).includes(KEYS[act][1]) ? 'None' : KEYS[act][1]);
/** Tuşun ekrandaki adı. */
export function keyName(code) {
  const N = { None: 'Yok', Mouse3: 'Orta tık', Mouse4: 'Fare 4', Mouse5: 'Fare 5', Space: 'Boşluk', ShiftLeft: 'Sol Shift', ShiftRight: 'Sağ Shift', ControlLeft: 'Sol Ctrl', ControlRight: 'Sağ Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', Enter: 'Enter', Tab: 'Tab', Backspace: 'Silme', CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return N[code] || code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
