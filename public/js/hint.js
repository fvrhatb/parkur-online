// Ekrandaki tuş ipuçları: klavye, dokunmatik ya da oyun kolu, hangisi kullanılıyorsa.
import { keyOf, keyName } from './prefs.js';

const PAD = {
  xbox: { move: 'Sol çubuk', look: 'Sağ çubuk', jump: 'A', dive: 'X', push: 'B', grab: 'RT', wheel: 'Y', ready: 'Menü' },
  ps: { move: 'Sol çubuk', look: 'Sağ çubuk', jump: '✕', dive: '□', push: '○', grab: 'R2', wheel: '△', ready: 'Options' },
};
const TOUCH = { move: 'Sol parmağın', look: 'Sağ parmağın', jump: 'Zıpla', dive: 'Dal', push: 'İt', grab: 'Tut', wheel: 'İfade' };
export function hint(act) {
  const d = document.body.dataset;
  if (d.touch) return TOUCH[act] || '';
  if (d.pad) return PAD[d.pad][act] || '';
  if (act === 'look') return 'Fare';
  if (act !== 'move') return keyName(keyOf(act));
  const k = ['forward', 'left', 'back', 'right'].map((a) => keyName(keyOf(a)));
  return k.join(k.every((x) => x.length === 1) ? '' : ' ');
}
/** Sayfadaki bütün [data-key] yazılarını yeniler. */
export function drawHints() { for (const k of document.querySelectorAll('[data-key]')) k.textContent = hint(k.dataset.key); }
