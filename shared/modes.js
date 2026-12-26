// Haftalık özel modlar: şovun bütün turlarına uygulanan tek kural. Her pazartesi 00.00'da (Türkiye) sıradaki gelir.
// applyRule haritaya alan yazar; fizik, sunucu ve çizim o alanları okur.
export const RULES = {
  minik: { name: 'Minikler', icon: '🐜', text: 'Herkes yarı boyda, engeller dev gibi' },
  itis: { name: 'İtiş kakış', icon: '🥊', text: 'İtmek çok daha güçlü ve daha sık' },
  kanguru: { name: 'Kanguru', icon: '🦘', text: 'Havadayken bir kez daha zıpla' },
  sis: { name: 'Sis', icon: '☁️', text: 'Yalnızca birkaç metre önünü görürsün' },
  tekcan: { name: 'Tek can', icon: '💔', text: 'Düşen elenir, geri dönüş yok' },
  cifte: { name: 'Çifte sürpriz', icon: '🎲', text: 'Her turda iki sürpriz birden' },
};
export const RULE_IDS = Object.keys(RULES);
/** O haftaki modu ilk kez oynayan üyeye. */
export const WEEKLY_COINS = 100;
const WEEK = 7 * 86400e3, FIRST = 4 * 86400e3 - 3 * 3600e3;   // 5 Ocak 1970 pazartesi, 00.00 TR
const weekNo = (now) => Math.floor((now - FIRST) / WEEK);
/** Haftalık modun değişeceği an. */
export const ruleEnds = (now) => FIRST + (weekNo(now) + 1) * WEEK;
/** Bu haftanın modu; panelden kapatıldıysa null. pick: panelden elle seçilen. */
export function weeklyRule(cfg, now) {
  const w = cfg?.weekly;
  if (w?.on === false) return null;
  return w?.pick && RULES[w.pick] ? w.pick : RULE_IDS[weekNo(now) % RULE_IDS.length];
}

export function applyRule(map, id) {
  if (!id || !RULES[id]) return map;
  map.rule = id;
  if (id === 'minik') map.size = 0.5;
  else if (id === 'itis') map.push = 1.7;
  else if (id === 'kanguru') map.jumps = 2;
  else if (id === 'sis') map.fog = map.yard ? null : [8, 21];
  else if (id === 'tekcan') map.oneLife = !map.arena;
  return map;
}
