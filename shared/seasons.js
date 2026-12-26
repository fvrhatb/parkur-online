// Sezonlar. Yenisini açmak için listeye bir kayıt eklemek yeter; başlatma ve bitirme
// yönetim panelindedir. steps: her STEP_POINTS puanda sırayla verilen ödüller.
export const STEP_POINTS = 100;
/** Turlardan bir günde gelebilecek en çok puan; botlu turların payı ayrıca sınırlıdır. */
export const DAY_POINTS = 100;
export const DAY_BOT_POINTS = 30;

const c = (coins) => ({ coins }), i = (item) => ({ item });
export const SEASONS = [
  {
    id: 'uzay', name: 'Uzay', weeks: 6, map: 'seker', theme: 'space',
    text: 'Oyna, puan topla, uzay parçalarını aç. Hepsi bedava.',
    steps: [
      i('pat_space'), c(50), i('plate_orbit'), c(50), c(75), i('hat_saturn'), c(50), c(75), i('emo_moonwalk'), c(75),
      c(100), i('face_alien'), c(75), c(75), i('trail_dust'), c(100), c(75), i('pat_moon'), c(75), c(100),
      i('back_rocket'), c(100), c(100), i('plate_nova'), c(100), i('emo_launch'), c(150), i('trail_comet'), c(150), i('hat_astro'),
    ],
  },
  {
    id: 'kis', name: 'Kış', weeks: 6, map: 'seker', theme: 'winter', look: 'ice',
    text: 'Oyna, puan topla, kış parçalarını aç. Hepsi bedava.',
    // Sezon sürerken her hafta normal haftalık görevlere eklenir
    quests: [
      { id: 'k_buz', text: 'Buzlu turu 2 kez geç', metric: 'iced', goal: 2, coins: 250, twist: true },
      { id: 'k_pist', text: "Buz Pisti'ni bir kez bitir", metric: 'pist', goal: 1, coins: 200, map: 'pist' },
      { id: 'k_kulup', text: 'Kulüp üyenle 5 tur oyna', metric: 'club', goal: 5, coins: 250, club: true },
    ],
    steps: [
      i('plate_frost'), c(50), i('pat_snow'), c(50), c(75), i('hat_beanie'), c(50), c(75), i('emo_snowball'), c(75),
      c(100), i('face_snowman'), c(75), c(75), i('trail_snow'), c(100), c(75), i('pat_ice'), c(75), c(100),
      i('back_sled'), c(100), c(100), i('plate_blizzard'), c(100), i('emo_skate'), c(150), i('trail_ice'), c(150), i('hat_penguin'),
    ],
  },
  {
    id: 'masal', name: 'Masal', weeks: 6, map: 'seker', theme: 'castle', look: 'tale',
    text: 'Oyna, puan topla, masal parçalarını aç. Hepsi bedava.',
    quests: [
      { id: 'm_yakala', text: "Saklambaç'ta 5 kişi yakala", metric: 'catch', goal: 5, coins: 250, mode: 'hide' },
      { id: 'm_hafta', text: 'Haftanın modunda 3 tur oyna', metric: 'weekly', goal: 3, coins: 200, mode: 'weekly' },
      { id: 'm_kutla', text: 'Arkadaşınla ortak kutlama yapıp bir tur oyna', metric: 'duo', goal: 1, coins: 200 },
    ],
    steps: [
      i('plate_scroll'), c(50), i('pat_zirh'), c(50), c(75), i('hat_tower'), c(50), c(75), i('emo_salute'), c(75),
      c(100), i('face_migfer'), c(75), c(75), i('trail_fairy'), c(100), c(75), i('pat_pul'), c(75), c(100),
      i('back_ejder'), c(100), c(100), i('plate_castle'), c(100), i('emo_spell'), c(150), i('trail_ember'), c(150), i('hat_ejder'),
    ],
  },
];
export const seasonOf = (id) => SEASONS.find((s) => s.id === id) || null;
/** Ayardaki sezon bu anda sürüyorsa kaydı, yoksa null. */
export const liveSeason = (cfg, now) => (cfg?.season && cfg.season.until > now ? seasonOf(cfg.season.id) : null);
/** Süren sezonun bu haftaki görevleri. Yapılamayacak olan verilmez: kapalı harita, kapalı sürpriz, kulüpsüz oyuncu. */
export const seasonQuests = (cfg, now, inClub) => (liveSeason(cfg, now)?.quests || [])
  .filter((q) => (!q.club || (inClub && cfg.clubs.on)) && (!q.twist || (cfg.twists.on && !cfg.twists.off?.includes(q.twist))) && (!q.map || !cfg.mapsOff.includes(q.map)) && (!q.mode || cfg[q.mode]?.on !== false))
  .map(({ id, text, metric, goal, coins }) => ({ id, text, metric, goal, coins }));
export const stepOf = (season, points) => Math.min(season.steps.length, Math.floor(points / STEP_POINTS));
/** Bir turun sezon puanı. */
export const roundPoints = (row, p) => p.round + (row.qualified ? p.pass : 0) + (row.won ? p.win : 0);
