// İfade tekerleğinde duranlar: en çok 8 ifade. Oyuncu mağazadan seçer, seçmediyse ilk sekizi gelir.
import { EMOTES, DUOS } from '/shared/cosmetics.js';
import { prefs, setPref } from './prefs.js';

export const WHEEL_MAX = 8;
export const usable = (own) => EMOTES.filter((e) => (!e.price && !e.season) || own.includes(e.id));
/** Ortak kutlamalar kendi tekerleğindedir (B). */
export const duoList = (own = []) => DUOS.filter((d) => !d.price || own.includes(d.id));
export function wheelList(own = []) {
  const all = usable(own), picked = prefs.wheel && all.filter((e) => prefs.wheel.includes(e.id));
  return picked?.length ? picked : all.slice(0, WHEEL_MAX);
}
/** Koyar ya da çıkarır; yer yoksa false döner. */
export function toggleWheel(id, own) {
  const now = wheelList(own).map((e) => e.id), on = now.includes(id);
  if (on ? now.length === 1 : now.length >= WHEEL_MAX) return false;
  setPref('wheel', on ? now.filter((x) => x !== id) : [...now, id]);
  return true;
}
