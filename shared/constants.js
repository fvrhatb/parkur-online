// İstemci ve sunucunun ortak kullandığı sabitler.
export const STEP = 1 / 60;          // fizik adımı (sn)
export const GRAVITY = 26;
export const RUN_SPEED = 7.5;
export const JUMP_SPEED = 10;
export const MAX_FALL = 28;
export const RADIUS = 0.45;          // kapsül yarıçapı
export const HEIGHT = 1.5;           // kapsül boyu
export const COYOTE = 0.1;           // kenardan düştükten sonra zıplama payı
export const JUMP_BUFFER = 0.13;     // erken basılan zıplamayı hatırlama

export const MAX_PLAYERS = 20;
export const NAME_MAX = 14;
export const CODE_LEN = 5;
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // karışan 0/O, 1/I/L yok

export const NET_TICK_MS = 50;       // 20 Hz
export const INTERP_MS = 120;

export const QUICK_LOBBY_MS = 20000;
export const JOIN_LOBBY_MS = 10000;   // tek kişilik denemeye biri katılınca
export const HOST_WARN_MS = 45000;    // başkaları beklerken dalan oda sahibi
export const HOST_IDLE_MS = 60000;
export const SHOW_MS = 8000;            // odada iki yetkili gösterisi arası
export const ENTRY_MS = 30000;          // aynı yetkilinin iki gösterişli girişi arası
export const COUNTDOWN_MS = 6000;    // harita tanıtımı + 3, 2, 1
export const ROUND_END_MS = 7500;    // önce tekrar, sonra sonuçlar
export const PODIUM_MS = 14000;
export const LESSON_COUNT_MS = 3200;  // alıştırmada tanıtım kartı yok
export const LESSON_END_MS = 90000;
export const LESSON_COINS = 100;      // alıştırmayı ilk kez bitiren üyeye

// Boş bekleme (yarış)
export const IDLE_WARN_MS = 10000;
export const IDLE_DROP_MS = 13000;
export const IDLE_FALLS = 2;         // bu kadar düşen elenir
export const AFK_ROUNDS = 2;         // üst üste hiç oynamadığı tur sayısı: odadan çıkar
export const SILENT_MS = 5000;       // hayatta kalmada veri göndermeyen elenir
export const TILE_BREAK_S = 0.7;     // peteğe basma ile kırılma arası

// Dalış: atılma hızı, yerden ve havadan yükselme, yerde toparlanma süresi
export const DIVE_SPEED = 10;
export const DIVE_UP = 4;
export const DIVE_AIR_UP = 2;
export const DIVE_REST = 0.45;
/** Tutunulabilen kenarın ayaktan en fazla yüksekliği; 3 m'lik duvar zıplayarak da aşılamaz. */
export const LEDGE = 0.95;
export const HANG_S = 0.22;

// Tutma. max: en uzun tutuş (ms), held/hold: tutulanın ve tutanın hız çarpanı, cut: her
// zıplama basışının kısalttığı süre, again: bırakılanın yeniden tutulamadığı süre, pull: çekiş (m/sn)
export const GRABS = {
  off: null,
  soft: { max: 1500, held: 0.45, hold: 0.6, cut: 300, again: 3000, pull: 1.5 },
  hard: { max: 3000, held: 0.2, hold: 0.6, cut: 200, again: 1000, pull: 4 },
};
export const GRAB_RANGE = 1.9;
export const EGG_SLOW = 0.8;         // yumurta taşıyanın hızı
export const KEEP_SLOW = 0.92;       // Tacı Koru: tacı taşıyanın hızı
export const GRAB_LOSE = 2.9;         // bu kadar uzaklaşınca kopar
export const SPAWN_SHIELD_MS = 1500;  // yeni doğan tutulamaz, kuyruğu alınamaz
// Bomba Kimde: taşıyan biraz hızlıdır, değdiğine verir; verdiği kişi hemen geri veremez
export const BOMB_FAST = 1.1;
export const BOMB_RANGE = 1.35;
export const BOMB_BACK_MS = 1300;
export const TAIL_SAFE_MS = 1000;     // yeni kapılan kuyruk korunur

// Botlar
export const BOT_FILL = 10;           // oda bu kişi sayısına tamamlanır
export const SQUAD_FILL = 16;         // dörtlü şovda: dört tam takım
export const BOT_LEAD_MS = 8000;      // hızlı oyunda başlamaya bu kadar kala gelirler
export const BOT_MAX = 40;            // sunucudaki toplam bot

// İfade ve hazır mesaj: SAY_MS içinde en çok SAY_MAX
export const SAY_MS = 5000;
export const SAY_MAX = 3;
export const PHRASES = ['Özür dilerim!', 'Bilerek yaptım', 'Bekle beni!', 'Kıl payı!', 'Tebrikler', 'Bir daha?'];

export const PUSH_RANGE = 2.6;
export const PUSH_COOLDOWN_MS = 900;
export const BUMP_COOLDOWN_MS = 700;

// Sunucu hız denetimi: yatay yol bütçesi
export const MOVE_RATE = 18;         // m/sn
export const MOVE_CAP = 25;          // gecikme sonrası en fazla birikme (m)

export const COLORS = [
  '#ff5d8f', '#ff9f1c', '#ffd93d', '#6bcb77', '#2ec4b6',
  '#4d96ff', '#9b5de5', '#f15bb5', '#e63946', '#f8f4e3',
];
