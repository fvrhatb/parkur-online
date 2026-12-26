import { DUOS } from './duo.js';
export * from './duo.js';
// Kozmetik kataloğu. price: coin ile alınır, level: taç seviyesiyle açılır,
// season: sezon yolunda kazanılır, tintOf: o parçanın başka rengidir ve yalnızca asıl parçası olana satılır,
// app: Windows uygulamasıyla ilk girişte verilir, boss: o patronu ilk yenişte verilir,
// rank: yalnızca o yetkide (ve üstünde) olan kullanır; satılmaz, verilmez, envantere yazılmaz.
export const SLOTS = {
  hat: 'Şapka', pattern: 'Desen', face: 'Yüz', pet: 'Yol arkadaşı', plate: 'İsim plakası',
  back: 'Sırt', trail: 'Koşu izi', aura: 'Aura', party: 'Kutlama',
};
/** Herkesin kullandığı ifadeler. Coinle alınanlar ITEMS içinde, yeri 'emote' olan parçalardır. */
export const FREE_EMOTES = [
  { id: 'emo_wave', name: 'El salla' }, { id: 'emo_clap', name: 'Alkış' }, { id: 'emo_laugh', name: 'Kahkaha' }, { id: 'emo_dance', name: 'Dans' },
];
/** Yetki sırası; server/admin.js ile aynıdır (testte karşılaştırılır). */
export const RANK = { mod: 1, admin: 2, owner: 3 };
export const RANK_NAMES = { owner: 'Kurucu', admin: 'Yönetici', mod: 'Moderatör' };

/** En sevilen parçaların başka renkleri; renk eşleşmeleri public/js/shopcosmetics.js TINTS içindedir. */
export const TINT_PRICE = 100;
const COLORED = [
  ['hat_cap', 'Kep', 'mavi', 'yeşil', 'siyah'], ['hat_bunny', 'Tavşan kulağı', 'gece', 'pembe', 'kahve'], ['hat_viking', 'Viking miğferi', 'karanlık', 'altın', 'buz'],
  ['hat_cowboy', 'Kovboy şapkası', 'siyah', 'beyaz', 'pembe'], ['hat_propeller', 'Pervaneli kep', 'mor', 'neon', 'pastel'], ['hat_wizard', 'Büyücü şapkası', 'zümrüt', 'yakut', 'gece'],
  ['back_bag', 'Sırt çantası', 'mavi', 'yeşil', 'mor'], ['back_butterfly', 'Kelebek kanatları', 'mavi', 'pembe', 'yeşil'],
];
const tints = COLORED.flatMap(([id, name, ...colors]) => colors.map((c, i) => ({ id: `${id}_${i + 1}`, slot: id.startsWith('hat') ? 'hat' : 'back', name: `${name} (${c})`, price: TINT_PRICE, tintOf: id, tint: i })));

export const ITEMS = [
  { id: 'hat_party', slot: 'hat', name: 'Parti külahı', price: 150 },
  { id: 'hat_cap', slot: 'hat', name: 'Kep', price: 250 },
  { id: 'hat_daisy', slot: 'hat', name: 'Papatya', price: 300 },
  { id: 'hat_chef', slot: 'hat', name: 'Aşçı şapkası', price: 450 },
  { id: 'hat_bunny', slot: 'hat', name: 'Tavşan kulağı', price: 600 },
  { id: 'hat_viking', slot: 'hat', name: 'Viking miğferi', price: 900 },
  { id: 'hat_top', slot: 'hat', name: 'Silindir şapka', price: 1200 },
  { id: 'hat_crown', slot: 'hat', name: 'Kral tacı', level: 10 },
  { id: 'emo_robot', slot: 'emote', name: 'Kol makinesi dansı', price: 300 },
  { id: 'emo_flip', slot: 'emote', name: 'Takla', price: 450 },
  ...DUOS.filter((d) => d.price),
  { id: 'emo_sleep', slot: 'emote', name: 'Uyuklama', price: 250 },
  { id: 'emo_taunt', slot: 'emote', name: 'Hadi gel', price: 700 },
  { id: 'pat_stripes', slot: 'pattern', name: 'Çizgili', price: 200 },
  { id: 'pat_dots', slot: 'pattern', name: 'Puantiyeli', price: 250 },
  { id: 'pat_half', slot: 'pattern', name: 'İki ton', price: 300 },
  { id: 'pat_stars', slot: 'pattern', name: 'Yıldızlı', price: 500 },
  { id: 'pat_zebra', slot: 'pattern', name: 'Zebra', price: 800 },
  { id: 'pat_gold', slot: 'pattern', name: 'Altın kaplama', level: 15 },
  { id: 'face_happy', slot: 'face', name: 'Güleç', price: 150 },
  { id: 'face_sleepy', slot: 'face', name: 'Uykulu', price: 200 },
  { id: 'face_shades', slot: 'face', name: 'Güneş gözlüğü', price: 600 },
  { id: 'face_cyclops', slot: 'face', name: 'Tepegöz', price: 1500 },
  { id: 'face_robot', slot: 'face', name: 'Robot', level: 5 },
  { id: 'plate_rose', slot: 'plate', name: 'Gül', price: 150 },
  { id: 'plate_ocean', slot: 'plate', name: 'Okyanus', price: 200 },
  { id: 'plate_night', slot: 'plate', name: 'Gece', price: 450 },
  { id: 'plate_champion', slot: 'plate', name: 'Şampiyon', level: 3 },
  { id: 'plate_rainbow', slot: 'plate', name: 'Gökkuşağı', level: 20 },

  // İkinci dalga; modelleri public/js/shopcosmetics.js içinde
  { id: 'hat_cowboy', slot: 'hat', name: 'Kovboy şapkası', price: 500 },
  { id: 'hat_mushroom', slot: 'hat', name: 'Mantar', price: 600 },
  { id: 'hat_frog', slot: 'hat', name: 'Kurbağa', price: 700 },
  { id: 'hat_sombrero', slot: 'hat', name: 'Sombrero', price: 750 },
  { id: 'hat_propeller', slot: 'hat', name: 'Pervaneli kep', price: 900 },
  { id: 'hat_cake', slot: 'hat', name: 'Doğum günü pastası', price: 1100 },
  { id: 'hat_pirate', slot: 'hat', name: 'Korsan şapkası', price: 1400 },
  { id: 'hat_wizard', slot: 'hat', name: 'Büyücü şapkası', price: 1800 },
  { id: 'hat_unicorn', slot: 'hat', name: 'Tek boynuz', price: 2200 },
  { id: 'hat_samurai', slot: 'hat', name: 'Samuray miğferi', price: 2600 },
  { id: 'pat_check', slot: 'pattern', name: 'Damalı', price: 400 },
  { id: 'pat_hearts', slot: 'pattern', name: 'Kalpli', price: 450 },
  { id: 'pat_camo', slot: 'pattern', name: 'Kamuflaj', price: 600 },
  { id: 'pat_cow', slot: 'pattern', name: 'İnek', price: 700 },
  { id: 'pat_tiger', slot: 'pattern', name: 'Kaplan', price: 900 },
  { id: 'pat_candy', slot: 'pattern', name: 'Şekerleme', price: 1000 },
  { id: 'pat_melon', slot: 'pattern', name: 'Karpuz', price: 1200 },
  { id: 'pat_fade', slot: 'pattern', name: 'Gün batımı', price: 1500 },
  { id: 'face_wink', slot: 'face', name: 'Göz kırpan', price: 250 },
  { id: 'face_angry', slot: 'face', name: 'Kızgın', price: 300 },
  { id: 'face_mustache', slot: 'face', name: 'Bıyıklı', price: 500 },
  { id: 'face_star', slot: 'face', name: 'Yıldız gözlü', price: 700 },
  { id: 'face_panda', slot: 'face', name: 'Panda', price: 1000 },
  { id: 'face_ninja', slot: 'face', name: 'Ninja', price: 1300 },
  { id: 'plate_forest', slot: 'plate', name: 'Orman', price: 200 },
  { id: 'plate_sunset', slot: 'plate', name: 'Akşamüstü', price: 300 },
  { id: 'plate_candy', slot: 'plate', name: 'Pamuk şeker', price: 400 },
  { id: 'plate_neon', slot: 'plate', name: 'Neon', price: 800 },
  { id: 'plate_aurora', slot: 'plate', name: 'Kutup ışığı', price: 1200 },
  { id: 'back_bag', slot: 'back', name: 'Sırt çantası', price: 800 },
  { id: 'back_shell', slot: 'back', name: 'Kaplumbağa kabuğu', price: 1500 },
  { id: 'back_guitar', slot: 'back', name: 'Gitar', price: 2000 },
  { id: 'back_butterfly', slot: 'back', name: 'Kelebek kanatları', price: 3000 },
  { id: 'pet_chick', slot: 'pet', name: 'Civciv', price: 800 },
  { id: 'pet_turtle', slot: 'pet', name: 'Kaplumbağa', price: 1200 },
  { id: 'pet_cat', slot: 'pet', name: 'Kedi', price: 1600 },
  { id: 'pet_octopus', slot: 'pet', name: 'Ahtapot', price: 2000 },
  { id: 'pet_ghost', slot: 'pet', name: 'Hayalet', price: 2500 },
  { id: 'pet_balloon', slot: 'pet', name: 'Balon köpek', price: 3200 },
  { id: 'pet_robot', slot: 'pet', name: 'Mini robot', price: 4000 },
  { id: 'pet_dragon', slot: 'pet', name: 'Minik ejderha', level: 12 },
  { id: 'trail_bubble', slot: 'trail', name: 'Baloncuklar', price: 1000 },
  { id: 'trail_leaf', slot: 'trail', name: 'Yapraklar', price: 1200 },
  { id: 'trail_heart', slot: 'trail', name: 'Kalpler', price: 1800 },
  { id: 'trail_rainbow', slot: 'trail', name: 'Gökkuşağı izi', price: 4000 },
  { id: 'emo_bow', slot: 'emote', name: 'Reverans', price: 400 },
  { id: 'emo_spin', slot: 'emote', name: 'Fırıldak', price: 500 },
  { id: 'emo_pushup', slot: 'emote', name: 'Şınav', price: 600 },

  // Karakter paketleri; modelleri public/js/charcosmetics.js, ifadeleri charshows.js içinde
  { id: 'face_kor', slot: 'face', name: 'Kızıl sakal', price: 600 },
  { id: 'pat_kor', slot: 'pattern', name: 'Çizgili korsan gömleği', price: 600 },
  { id: 'plate_kor', slot: 'plate', name: 'Kara bayrak', price: 250 },
  { id: 'back_kor', slot: 'back', name: 'Pala', price: 800 },
  { id: 'emo_kor', slot: 'emote', name: 'Hazine sandığı', price: 450 },
  { id: 'hat_nin', slot: 'hat', name: 'Ninja bandanası', price: 500 },
  { id: 'face_nin', slot: 'face', name: 'Gölge maskesi', price: 650 },
  { id: 'pat_nin', slot: 'pattern', name: 'Gölge kıyafeti', price: 700 },
  { id: 'plate_nin', slot: 'plate', name: 'Gölge', price: 300 },
  { id: 'back_nin', slot: 'back', name: 'Çifte katana', price: 900 },
  { id: 'emo_nin', slot: 'emote', name: 'Duman bombası', price: 500 },
  { id: 'hat_din', slot: 'hat', name: 'Dinozor kapüşonu', price: 900 },
  { id: 'face_din', slot: 'face', name: 'Dinozor kostümü yüzü', price: 700 },
  { id: 'pat_din', slot: 'pattern', name: 'Dinozor karnı', price: 800 },
  { id: 'plate_din', slot: 'plate', name: 'Yağmur ormanı', price: 300 },
  { id: 'back_din', slot: 'back', name: 'Dikenli kuyruk', price: 1100 },
  { id: 'emo_din', slot: 'emote', name: 'Kükreme', price: 500 },
  { id: 'hat_sov', slot: 'hat', name: 'Sorguçlu miğfer', price: 1100 },
  { id: 'face_sov', slot: 'face', name: 'Demir siperlik', price: 800 },
  { id: 'pat_sov', slot: 'pattern', name: 'Aslan zırhı', price: 900 },
  { id: 'plate_sov', slot: 'plate', name: 'Şövalye arması', price: 350 },
  { id: 'back_sov', slot: 'back', name: 'Kalkan', price: 1200 },
  { id: 'emo_sov', slot: 'emote', name: 'Işığın kılıcı', price: 600 },
  { id: 'face_asc', slot: 'face', name: 'Usta bıyığı', price: 400 },
  { id: 'pat_asc', slot: 'pattern', name: 'Aşçı önlüğü', price: 400 },
  { id: 'plate_asc', slot: 'plate', name: 'Kareli masa', price: 150 },
  { id: 'back_asc', slot: 'back', name: 'Sahanda yumurta', price: 500 },
  { id: 'emo_asc', slot: 'emote', name: 'Alevli tava', price: 300 },
  { id: 'hat_rob', slot: 'hat', name: 'Anten', price: 1000 },
  { id: 'face_rob', slot: 'face', name: 'Ekran yüz', price: 850 },
  { id: 'pat_rob', slot: 'pattern', name: 'Metal gövde', price: 900 },
  { id: 'plate_rob', slot: 'plate', name: 'Devre kartı', price: 350 },
  { id: 'back_rob', slot: 'back', name: 'Kurma anahtarı', price: 1300 },
  { id: 'emo_rob', slot: 'emote', name: 'Yeniden başlat', price: 700 },
  // Büyücü ve Peri: modelleri ve ifadeleri talecosmetics.js içinde
  { id: 'face_buy', slot: 'face', name: 'Ak sakal', price: 650 },
  { id: 'pat_buy', slot: 'pattern', name: 'Yıldızlı cübbe', price: 600 },
  { id: 'plate_buy', slot: 'plate', name: 'Hilal', price: 250 },
  { id: 'back_buy', slot: 'back', name: 'Kristal asa', price: 1000 },
  { id: 'emo_buy', slot: 'emote', name: 'Gezegenleri çağır', price: 600 },
  { id: 'hat_per', slot: 'hat', name: 'Çiçek tacı', price: 1000 },
  { id: 'face_per', slot: 'face', name: 'Çilli peri', price: 700 },
  { id: 'pat_per', slot: 'pattern', name: 'Taç yaprağı elbise', price: 800 },
  { id: 'plate_per', slot: 'plate', name: 'Peri çiçeği', price: 300 },
  { id: 'back_per', slot: 'back', name: 'Peri kanatları', price: 1400 },
  { id: 'emo_per', slot: 'emote', name: 'Çiçek açtır', price: 700 },

  ...tints,

  // Sezon yolunda açılır; satılmaz, sezon bitince sahibinde kalır
  { id: 'hat_saturn', slot: 'hat', name: 'Satürn halkası', season: 'uzay' },
  { id: 'hat_astro', slot: 'hat', name: 'Astronot kaskı', season: 'uzay' },
  { id: 'face_alien', slot: 'face', name: 'Uzaylı', season: 'uzay' },
  { id: 'pat_space', slot: 'pattern', name: 'Uzay', season: 'uzay' },
  { id: 'pat_moon', slot: 'pattern', name: 'Ay yüzeyi', season: 'uzay' },
  { id: 'plate_orbit', slot: 'plate', name: 'Yörünge', season: 'uzay' },
  { id: 'plate_nova', slot: 'plate', name: 'Nova', season: 'uzay' },
  { id: 'back_rocket', slot: 'back', name: 'Roket sırtlığı', season: 'uzay' },
  { id: 'trail_dust', slot: 'trail', name: 'Yıldız tozu', season: 'uzay' },
  { id: 'trail_comet', slot: 'trail', name: 'Kuyruklu yıldız', season: 'uzay' },
  { id: 'emo_moonwalk', slot: 'emote', name: 'Ay yürüyüşü', season: 'uzay' },
  { id: 'emo_launch', slot: 'emote', name: 'Roket kalkışı', season: 'uzay' },
  { id: 'hat_beanie', slot: 'hat', name: 'Ponponlu bere', season: 'kis' },
  { id: 'hat_penguin', slot: 'hat', name: 'Penguen başlığı', season: 'kis' },
  { id: 'face_snowman', slot: 'face', name: 'Kardan adam', season: 'kis' },
  { id: 'pat_snow', slot: 'pattern', name: 'Kar taneleri', season: 'kis' },
  { id: 'pat_ice', slot: 'pattern', name: 'Buz', season: 'kis' },
  { id: 'plate_frost', slot: 'plate', name: 'Kırağı', season: 'kis' },
  { id: 'plate_blizzard', slot: 'plate', name: 'Kar fırtınası', season: 'kis' },
  { id: 'back_sled', slot: 'back', name: 'Kızak', season: 'kis' },
  { id: 'trail_snow', slot: 'trail', name: 'Kar izi', season: 'kis' },
  { id: 'trail_ice', slot: 'trail', name: 'Buz kırıkları', season: 'kis' },
  { id: 'emo_snowball', slot: 'emote', name: 'Kartopu', season: 'kis' },
  { id: 'emo_skate', slot: 'emote', name: 'Buz pateni', season: 'kis' },
  { id: 'hat_tower', slot: 'hat', name: 'Kale kulesi', season: 'masal' },
  { id: 'hat_ejder', slot: 'hat', name: 'Ejderha başlığı', season: 'masal' },
  { id: 'face_migfer', slot: 'face', name: 'Kova miğfer', season: 'masal' },
  { id: 'pat_zirh', slot: 'pattern', name: 'Levha zırh', season: 'masal' },
  { id: 'pat_pul', slot: 'pattern', name: 'Ejderha pulu', season: 'masal' },
  { id: 'plate_scroll', slot: 'plate', name: 'Sihirli parşömen', season: 'masal' },
  { id: 'plate_castle', slot: 'plate', name: 'Şato', season: 'masal' },
  { id: 'back_ejder', slot: 'back', name: 'Ejderha kanadı', season: 'masal' },
  { id: 'trail_fairy', slot: 'trail', name: 'Peri tozu', season: 'masal' },
  { id: 'trail_ember', slot: 'trail', name: 'Ejderha alevi', season: 'masal' },
  { id: 'emo_spell', slot: 'emote', name: 'Büyü yap', season: 'masal' },
  { id: 'emo_salute', slot: 'emote', name: 'Kılıç selamı', season: 'masal' },

  // Dereceli dönemin sonunda, bitirilen lige göre
  { id: 'plate_bronz', slot: 'plate', name: 'Bronz lig', league: 'Bronz' },
  { id: 'plate_gumus', slot: 'plate', name: 'Gümüş lig', league: 'Gümüş' },
  { id: 'plate_altin', slot: 'plate', name: 'Altın lig', league: 'Altın' },
  { id: 'plate_platin', slot: 'plate', name: 'Platin lig', league: 'Platin' },
  { id: 'plate_elmas', slot: 'plate', name: 'Elmas lig', league: 'Elmas' },
  // Turnuva şampiyonunda 30 gün kalır
  { id: 'plate_cup', slot: 'plate', name: 'Turnuva şampiyonu', cup: true },
  // Süre yarışında bütün altın madalyaları toplayana
  { id: 'plate_trial', slot: 'plate', name: 'Zamanın ustası', trial: true },
  // Patronu ilk kez yenene
  { id: 'hat_dough', slot: 'hat', name: 'Hamur tacı', boss: 'Hamur Kral' },
  { id: 'back_gauntlet', slot: 'back', name: 'Demir eldiven', boss: 'Demir Usta' },
  { id: 'back_dragonwing', slot: 'back', name: 'Ejder kanadı', boss: 'Fırtına Ejderi' },
  { id: 'hat_dj', slot: 'hat', name: 'DJ kulaklığı', app: true },   // Windows uygulamasıyla ilk giriş hediyesi

  { id: 'hat_founder', slot: 'hat', name: 'Kurucu tacı', rank: 'owner' },
  { id: 'hat_dragon', slot: 'hat', name: 'Ejder boynuzları', rank: 'owner' },
  { id: 'face_gold', slot: 'face', name: 'Altın maske', rank: 'owner' },
  { id: 'face_laser', slot: 'face', name: 'Lazer bakış', rank: 'owner' },
  { id: 'pat_galaxy', slot: 'pattern', name: 'Galaksi', rank: 'owner' },
  { id: 'pat_lava', slot: 'pattern', name: 'Lav', rank: 'owner' },
  { id: 'plate_founder', slot: 'plate', name: 'Kurucu plakası', rank: 'owner' },
  { id: 'plate_nightking', slot: 'plate', name: 'Gece kralı', rank: 'owner' },
  { id: 'back_wings', slot: 'back', name: 'Işıltılı kanatlar', rank: 'owner' },
  { id: 'back_cape', slot: 'back', name: 'Kral pelerini', rank: 'owner' },
  { id: 'trail_stars', slot: 'trail', name: 'Altın yıldızlar', rank: 'owner' },
  { id: 'trail_fire', slot: 'trail', name: 'Alev izi', rank: 'owner' },
  { id: 'aura_crowns', slot: 'aura', name: 'Dönen taçlar', rank: 'owner' },
  { id: 'party_royal', slot: 'party', name: 'Kraliyet havai fişeği', rank: 'owner' },

  { id: 'emo_throne', slot: 'emote', name: 'Altın taht', rank: 'owner' },
  { id: 'emo_dragon', slot: 'emote', name: 'Ejder nefesi', rank: 'owner' },
  { id: 'emo_meteor', slot: 'emote', name: 'Meteor', rank: 'owner' },

  // Patron Bebek paketi (parçaları public/js/bosscosmetics.js)
  { id: 'hat_boss', slot: 'hat', name: 'Patron buklesi', rank: 'owner' },
  { id: 'hat_bossfedora', slot: 'hat', name: 'Patron fötrü', rank: 'owner' },
  { id: 'face_boss', slot: 'face', name: 'Patron bebek', rank: 'owner' },
  { id: 'face_bosschill', slot: 'face', name: 'Emzikli patron', rank: 'owner' },
  { id: 'pat_boss', slot: 'pattern', name: 'Patron takımı', rank: 'owner' },
  { id: 'pat_bossgold', slot: 'pattern', name: 'Altın smokin', rank: 'owner' },
  { id: 'plate_boss', slot: 'plate', name: 'Patron plakası', rank: 'owner' },
  { id: 'back_case', slot: 'back', name: 'Para çantası', rank: 'owner' },
  { id: 'back_bottle', slot: 'back', name: 'Biberon jeti', rank: 'owner' },
  { id: 'trail_cash', slot: 'trail', name: 'Para izi', rank: 'owner' },
  { id: 'aura_boss', slot: 'aura', name: 'Biberon ve altın', rank: 'owner' },
  { id: 'party_boss', slot: 'party', name: 'Para yağmuru', rank: 'owner' },
  { id: 'emo_boss', slot: 'emote', name: 'Kovuldun!', rank: 'owner' },
  { id: 'emo_cash', slot: 'emote', name: 'Para saç', rank: 'owner' },
  { id: 'emo_tantrum', slot: 'emote', name: 'Mızmızlan', rank: 'owner' },

  { id: 'hat_beret', slot: 'hat', name: 'Komutan beresi', rank: 'admin' },
  { id: 'face_visor', slot: 'face', name: 'Holo vizör', rank: 'admin' },
  { id: 'pat_circuit', slot: 'pattern', name: 'Neon devre', rank: 'admin' },
  { id: 'plate_admin', slot: 'plate', name: 'Yönetici plakası', rank: 'admin' },
  { id: 'back_jet', slot: 'back', name: 'Jet çantası', rank: 'admin' },
  { id: 'trail_spark', slot: 'trail', name: 'Elektrik izi', rank: 'admin' },
  { id: 'aura_rings', slot: 'aura', name: 'Neon halkalar', rank: 'admin' },
  { id: 'party_storm', slot: 'party', name: 'Elektrik fırtınası', rank: 'admin' },

  { id: 'emo_storm', slot: 'emote', name: 'Yıldırım çağır', rank: 'admin' },
  { id: 'emo_zerog', slot: 'emote', name: 'Sıfır yer çekimi', rank: 'admin' },

  // Gizli Ajan
  { id: 'hat_ajan', slot: 'hat', name: 'Ajan saçı', rank: 'admin' },
  { id: 'face_ajan', slot: 'face', name: 'Taramalı gözlük', rank: 'admin' },
  { id: 'pat_ajan', slot: 'pattern', name: 'Ajan smokini', rank: 'admin' },
  { id: 'plate_ajan', slot: 'plate', name: 'Çok gizli', rank: 'admin' },
  { id: 'back_ajan', slot: 'back', name: 'Şifreli çanta', rank: 'admin' },
  { id: 'emo_ajan', slot: 'emote', name: 'Lazer tuzağı', rank: 'admin' },

  { id: 'hat_headset', slot: 'hat', name: 'Telsizli kulaklık', rank: 'mod' },
  { id: 'face_shield', slot: 'face', name: 'Kalkan maskesi', rank: 'mod' },
  { id: 'pat_armor', slot: 'pattern', name: 'Zırh', rank: 'mod' },
  { id: 'plate_mod', slot: 'plate', name: 'Moderatör plakası', rank: 'mod' },
  { id: 'back_shield', slot: 'back', name: 'Sırt kalkanı', rank: 'mod' },
  { id: 'trail_green', slot: 'trail', name: 'Yeşil kıvılcım', rank: 'mod' },
  { id: 'aura_fireflies', slot: 'aura', name: 'Ateş böcekleri', rank: 'mod' },
  { id: 'party_emerald', slot: 'party', name: 'Zümrüt konfeti', rank: 'mod' },
  { id: 'emo_dome', slot: 'emote', name: 'Kalkan kubbesi', rank: 'mod' },
  { id: 'emo_gavel', slot: 'emote', name: 'Adalet tokmağı', rank: 'mod' },
  // Şerif
  { id: 'hat_serif', slot: 'hat', name: 'Şerif şapkası', rank: 'mod' },
  { id: 'face_serif', slot: 'face', name: 'Pos bıyık', rank: 'mod' },
  { id: 'pat_serif', slot: 'pattern', name: 'Şerif yeleği', rank: 'mod' },
  { id: 'plate_serif', slot: 'plate', name: 'Şerif yıldızı', rank: 'mod' },
  { id: 'back_serif', slot: 'back', name: 'Kement', rank: 'mod' },
  { id: 'emo_serif', slot: 'emote', name: 'Kement at', rank: 'mod' },
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

/** Karakter paketleri: tek dokunuşla giyilir. rank olan satılmaz, o yetkinindir. more: aynı pakete ait diğer parçalar. */
export const SETS = [
  { id: 'set_kor', name: 'Korsan', slogan: 'Kızıl sakallı deniz kurdu, elinde palası.', look: { hat: 'hat_pirate', pattern: 'pat_kor', face: 'face_kor', plate: 'plate_kor', back: 'back_kor' }, more: ['emo_kor'] },
  { id: 'set_nin', name: 'Ninja', slogan: 'Sessiz, hızlı ve bir duman bulutu kadar uzak.', look: { hat: 'hat_nin', pattern: 'pat_nin', face: 'face_nin', plate: 'plate_nin', back: 'back_nin' }, more: ['emo_nin'] },
  { id: 'set_din', name: 'Dinozor', slogan: 'Küçük kollar, kocaman kükreme.', look: { hat: 'hat_din', pattern: 'pat_din', face: 'face_din', plate: 'plate_din', back: 'back_din' }, more: ['emo_din'] },
  { id: 'set_sov', name: 'Şövalye', slogan: 'Parlak zırh, kızıl sorguç, sarsılmaz kalkan.', look: { hat: 'hat_sov', pattern: 'pat_sov', face: 'face_sov', plate: 'plate_sov', back: 'back_sov' }, more: ['emo_sov'] },
  { id: 'set_asc', name: 'Aşçı', slogan: 'Koşarken bile yumurtayı düşürmez.', look: { hat: 'hat_chef', pattern: 'pat_asc', face: 'face_asc', plate: 'plate_asc', back: 'back_asc' }, more: ['emo_asc'] },
  { id: 'set_rob', name: 'Robot', slogan: 'Pili dolu, anahtarı kurulu.', look: { hat: 'hat_rob', pattern: 'pat_rob', face: 'face_rob', plate: 'plate_rob', back: 'back_rob' }, more: ['emo_rob'] },
  { id: 'set_buy', name: 'Büyücü', slogan: 'Ak sakalı uzun, asası her derde deva.', look: { hat: 'hat_wizard', pattern: 'pat_buy', face: 'face_buy', plate: 'plate_buy', back: 'back_buy' }, more: ['emo_buy'] },
  { id: 'set_per', name: 'Peri', slogan: 'Bastığı yerde çiçek açar.', look: { hat: 'hat_per', pattern: 'pat_per', face: 'face_per', plate: 'plate_per', back: 'back_per' }, more: ['emo_per'] },
  { id: 'set_ajan', name: 'Gizli Ajan', rank: 'admin', slogan: 'Smokin, kulaklık ve çok gizli bir çanta.', look: { hat: 'hat_ajan', pattern: 'pat_ajan', face: 'face_ajan', plate: 'plate_ajan', back: 'back_ajan', trail: 'trail_spark', aura: 'aura_rings', party: 'party_storm' }, more: ['emo_ajan'] },
  { id: 'set_serif', name: 'Şerif', rank: 'mod', slogan: 'Kasabanın düzeni bu bıyıktan sorulur.', look: { hat: 'hat_serif', pattern: 'pat_serif', face: 'face_serif', plate: 'plate_serif', back: 'back_serif', trail: 'trail_green', aura: 'aura_fireflies', party: 'party_emerald' }, more: ['emo_serif'] },
  {
  id: 'set_boss', name: 'Patron Bebek', rank: 'owner', slogan: 'Takım elbise, biberon ve bir çanta para.',
  look: { hat: 'hat_boss', pattern: 'pat_boss', face: 'face_boss', plate: 'plate_boss', back: 'back_case', trail: 'trail_cash', aura: 'aura_boss', party: 'party_boss' },
  more: ['hat_bossfedora', 'face_bosschill', 'pat_bossgold', 'back_bottle', 'emo_boss', 'emo_cash', 'emo_tantrum'],
}];
export const STAFF_SETS = SETS.filter((s) => s.rank), SHOP_SETS = SETS.filter((s) => !s.rank);
export const setItems = (s) => [...Object.values(s.look), ...s.more];

const PAID_EMOTES = ITEMS.filter((i) => i.slot === 'emote' && !i.rank && !i.duo);
/** Yetkililerin ayrı tekerleğindeki (X) ifadeler; satılmaz, hakkı yetkiden gelir. */
export const STAFF_EMOTES = ITEMS.filter((i) => i.slot === 'emote' && i.rank);
/** Herkesin tekerleğindeki (T) sırasıyla ifadeler. */
export const EMOTES = [...FREE_EMOTES, ...PAID_EMOTES];
export const EMOTE = Object.fromEntries([...EMOTES, ...DUOS, ...STAFF_EMOTES].map((e) => [e.id, e]));
export const isFreeEmote = (id) => FREE_EMOTES.some((e) => e.id === id);

/** Bu yetki bu özel parçayı kullanabilir mi? Özel olmayan parçada sahiplik ayrıca bakılır. */
export const canWear = (item, role) => !item.rank || (RANK[role] || 0) >= RANK[item.rank];
/** Üye bu ifadeyi yapabilir mi? member: { role, emotes } ya da misafirde null. */
export const canEmote = (id, member) => isFreeEmote(id) || !!member?.emotes?.includes(id) || STAFF_EMOTES.some((e) => e.id === id && canWear(e, member?.role));
/** Yetkinin izin vermediği özel parçaları görünümden çıkarır. */
export const cleanLook = (look, role) => Object.fromEntries(Object.entries(look || {}).map(([slot, id]) => [slot, id && ITEM[id] && canWear(ITEM[id], role) ? id : null]));
/** Yetkinin gösteride kullandığı varsayılan kutlama. */
export const partyOf = (role) => ITEMS.find((i) => i.slot === 'party' && i.rank === role)?.id || null;
