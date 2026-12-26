// Yetkililerin izinleri. Rol hazır başlangıçtır; kurucu her yetkili için izinleri ayrıca açıp kapatır.
// min: izni kendiliğinden alan en düşük yetki (server/admin.js RANK); 3 ise yalnızca kurucuda açıktır.
export const PERMS = [
  { id: 'ban', group: 'Oyuncular', name: 'Yasaklama', text: 'En fazla 7 gün yasaklar, kendi yasağını kaldırır', min: 1 },
  { id: 'banLong', group: 'Oyuncular', name: 'Uzun yasak', text: '30 gün ve kalıcı yasak, başkasının yasağını kaldırma', min: 2 },
  { id: 'warn', group: 'Oyuncular', name: 'Uyarı ve not', text: 'Uyarı gönderir, sesli sohbeti durdurur, not yazar', min: 1 },
  { id: 'nick', group: 'Oyuncular', name: 'Ad sıfırlama', text: 'Uygunsuz takma adı ve kulüp adını değiştirir', min: 1 },
  { id: 'rename', group: 'Oyuncular', name: 'Ad ve etiket', text: 'Takma adı ve etiketi istediği gibi yazar', min: 2 },
  { id: 'eco', group: 'Oyuncular', name: 'Coin ve seviye', text: 'Coin, seviye ve taç verir ya da alır', min: 2 },
  { id: 'item', group: 'Oyuncular', name: 'Parça', text: 'Parça verir ya da geri alır', min: 2 },
  { id: 'reset', group: 'Oyuncular', name: 'Görev ve süre', text: 'Görev sıfırlar, hileli süreyi siler', min: 2 },
  { id: 'report', group: 'Denetim', name: 'Şikâyetler', text: 'Şikâyetleri görür ve sonuçlandırır', min: 1 },
  { id: 'words', group: 'Denetim', name: 'Kelime süzgeci', text: 'Yasaklı ve izinli kelimeleri düzenler', min: 2 },
  { id: 'clubs', group: 'Denetim', name: 'Kulüpler ve ses', text: 'Kulüp kapatır, kulüpleri ve sesli sohbeti açıp kapatır', min: 2 },
  { id: 'room', group: 'Canlı', name: 'Odalar', text: 'Odaları izler ve yönetir, oyuncu atar', min: 1 },
  { id: 'say', group: 'Canlı', name: 'Duyuru', text: 'Herkese duyuru yapar', min: 1 },
  { id: 'mail', group: 'Canlı', name: 'Mektup', text: 'Tek kişiye ya da seçtiği kişilere mektup yazar', min: 2 },
  { id: 'gift', group: 'Canlı', name: 'Toplu hediye ve kod', text: 'Herkese hediye gönderir, promosyon kodu oluşturur', min: 3 },
  { id: 'plan', group: 'Canlı', name: 'Takvim', text: 'İşleri ileri tarihe kurar', min: 2 },
  { id: 'maps', group: 'Oyun', name: 'Haritalar ve kurallar', text: 'Harita, sürpriz ve oyun kurallarını değiştirir', min: 2 },
  { id: 'shop', group: 'Oyun', name: 'Mağaza', text: 'Fiyat, satış ve vitrini değiştirir', min: 2 },
  { id: 'rewards', group: 'Oyun', name: 'Ödüller', text: 'Coin ödüllerini ve 2x etkinliği yönetir', min: 2 },
  { id: 'season', group: 'Oyun', name: 'Sezon', text: 'Sezonu başlatır ve bitirir', min: 2 },
  { id: 'comp', group: 'Oyun', name: 'Dereceli ve turnuva', text: 'Dereceli modu açar, turnuva kurar', min: 2 },
  { id: 'stats', group: 'Yönetim', name: 'İstatistik', text: 'İstatistikleri görür', min: 2 },
  { id: 'log', group: 'Yönetim', name: 'Bütün kayıt', text: 'Herkesin işlem kaydını görür', min: 2 },
  { id: 'system', group: 'Yönetim', name: 'Bakım ve hatalar', text: 'Bakım modunu ve hata listesini yönetir', min: 2 },
];
export const PERM = Object.fromEntries(PERMS.map((p) => [p.id, p]));
const RANK = { mod: 1, admin: 2, owner: 3 };
/** Panelden değişen her ayarın istediği izin. */
export const SETTING_PERM = { mapsOff: 'maps', twists: 'maps', yard: 'maps', squads: 'maps', weekly: 'maps', hide: 'maps', boss: 'maps', night: 'maps', mapRate: 'maps', rules: 'maps', pins: 'shop', sale: 'shop', prices: 'shop', hidden: 'shop', race: 'rewards', quests: 'rewards', event: 'rewards', season: 'season', points: 'season', ranked: 'comp', clubs: 'clubs', voice: 'clubs', maintenance: 'system', words: 'words', news: 'say', whatsnew: 'say', app: 'system' };
/** Yöneticinin günlük coin verme sınırı; kurucu kişi başına değiştirebilir. */
export const DAILY_GRANT = 20000;

/** Kişinin geçerli izinleri. extra: { on: [], off: [] }, rolün üstüne eklenen ve çıkarılanlar. */
export function permsOf(role, extra = null) {
  const rank = RANK[role] || 0;
  if (!rank) return [];
  return PERMS.filter((p) => rank === 3 || (extra?.on?.includes(p.id) || (rank >= p.min && !extra?.off?.includes(p.id)))).map((p) => p.id);
}
