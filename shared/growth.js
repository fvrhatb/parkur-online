// Uzun vadeli hedefler: başarımlar ve giriş serisi. Saf veri ve fonksiyonlar.

/** Art arda oynanan günlerin coini; 7. günden sonra en üstte kalır. */
export const STREAK_COINS = [20, 30, 40, 60, 80, 110, 150];
/** Yeni seri basamağı. missed: arada oynanmayan gün sayısı; her biri bir basamak düşürür. */
export const nextStreak = (old, missed) => Math.min(STREAK_COINS.length, Math.max(1, missed > 0 ? old - missed : old + 1));
export const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3);

/** Kademelerin coini: bronz, gümüş, altın. */
export const TIER_COINS = [50, 150, 400];
export const TIER_NAMES = ['Bronz', 'Gümüş', 'Altın'];
/** abs: sayaç artmaz, hesaptaki toplamdan okunur. text içindeki # hedef sayısıdır. */
export const ACHIEVEMENTS = [
  { id: 'round', name: 'Sahne senin', text: '# tur oyna', goals: [10, 100, 500] },
  { id: 'pass', name: 'Geçtim bile', text: '# tur geç', goals: [5, 50, 250] },
  { id: 'win', name: 'Şampiyon', text: '# şov kazan', goals: [1, 10, 50], abs: true },
  { id: 'podium', name: 'Kürsü', text: 'Finalde # kez ilk üçe gir', goals: [3, 25, 100], abs: true },
  { id: 'first', name: 'Herkes arkamda', text: 'Yarış turunu # kez birinci bitir', goals: [1, 15, 75] },
  { id: 'close', name: 'Kıl payı', text: 'Son sıradan # kez geç', goals: [1, 10, 40] },
  { id: 'clean', name: 'Tertemiz', text: 'Hiç düşmeden # kez bitir', goals: [3, 25, 100] },
  { id: 'survive', name: 'Son ana kadar', text: '# hayatta kalma turu geç', goals: [5, 30, 120] },
  { id: 'push', name: 'Omuz omuza', text: '# isabetli itme yap', goals: [25, 150, 600] },
  { id: 'grab', name: 'Kurtulamazsın', text: 'Rakiplerini # kez tut', goals: [10, 100, 500] },
  { id: 'escape', name: 'Elimden kaydı', text: '# kez tutulmaktan kurtul', goals: [10, 75, 300] },
  { id: 'tail', name: 'Kuyruk avcısı', text: '# kuyruk kap', goals: [5, 40, 150] },
  { id: 'crown', name: 'Havada kaptım', text: '# uçan taç kap', goals: [1, 5, 20] },
  { id: 'dive', name: 'Uçuşa geç', text: '# kez dal', goals: [50, 300, 1500] },
  { id: 'door', name: 'Doğru kapı', text: '# gerçek kapı aç', goals: [5, 40, 150] },
  { id: 'friend', name: 'Takım ruhu', text: 'Arkadaşınla # tur oyna', goals: [3, 25, 100] },
  { id: 'maps', name: 'Gezgin', text: '# farklı harita oyna', goals: [5, 10, 14], abs: true },
  { id: 'best', name: 'Kendini geç', text: 'En iyi süreni # kez kır', goals: [3, 20, 60] },
  { id: 'quest', name: 'Görev adamı', text: '# görev tamamla', goals: [5, 50, 200] },
  { id: 'boss_hamur', name: 'Hamur açıcı', text: 'Hamur Kral\'ı # kez yen', goals: [1, 10, 40] },
  { id: 'boss_usta', name: 'Usta söken', text: 'Demir Usta\'yı # kez yen', goals: [1, 10, 40] },
  { id: 'boss_ejder', name: 'Ejder avcısı', text: 'Fırtına Ejderi\'ni # kez yen', goals: [1, 10, 40] },
  { id: 'night', name: 'Gecenin yıldızı', text: '# mini oyun gecesi kazan', goals: [1, 10, 50] },
  { id: 'day', name: 'Müdavim', text: '# farklı günde oyna', goals: [3, 20, 60] },
];
/** Ulaşılan kademe sayısı (0-3). */
export const tierOf = (a, n) => a.goals.filter((g) => n >= g).length;
