// Şovdan ayrı oynanan modlar: kişi sınırları ve adları. Kuralları kendi dosyalarındadır (hide.js, boss.js, party.js).
/** FILL: botların tamamladığı kişi sayısı. OK: panelde bu modu açıp kapatan ayar. */
export const EXTRA = {
  hide: { name: 'Saklambaç', icon: '🙈', text: 'Eşya kılığına gir, ebeden saklan.', MIN: 2, MAX: 16, FILL: 8 },
  boss: { name: 'Patron savaşı', icon: '👑', text: 'Birlikte dev patronu yenin.', MIN: 1, MAX: 8, FILL: 4 },
  night: { name: 'Mini oyunlar', icon: '🎉', text: 'Arka arkaya kısa oyunlar, elenme yok.', MIN: 2, MAX: 8, FILL: 6 },
};
export const EXTRA_IDS = Object.keys(EXTRA);
/** Mod şu an oynanabilir mi (panel ayarı). */
export const extraOn = (id, cfg) => Object.hasOwn(EXTRA, id) && cfg?.[id]?.on !== false;
