// Taç seviyeleri, yarış coini ve günlük görevler. Saf fonksiyonlar.
import { ITEMS, SHOP_SETS, setItems } from './cosmetics.js';
import { MAPS, RACE_LIMIT_MS } from './maps.js';
import { BOT_MAX } from './constants.js';

/** Yönetim panelinden değiştirilebilen ayarların varsayılanları. */
export const defaultConfig = () => ({
  race: { advance: 15, first: 60, second: 35, third: 25, dnf: 5, cap: DAILY_RACE_COINS },
  quests: Object.fromEntries([...QUESTS, ...WEEKLY].map((q) => [q.id, q.coins])),
  prices: Object.fromEntries(ITEMS.filter((i) => i.price).map((i) => [i.id, i.price])),
  hidden: [],                              // satıştan kaldırılan parçalar
  mapsOff: [],
  mapRate: {},                             // harita -> 'low' | 'high'; yazılmayan normal sıklıkta
  rules: { bots: BOT_MAX, raceSec: RACE_LIMIT_MS / 1000 },   // sunucudaki en çok bot, yarış turunun süresi
  pins: { items: [], until: 0 },           // vitrine sabitlenen parçalar
  sale: { pct: 0, items: [], until: 0 },   // süreli indirim; items boşsa bütün mağaza
  twists: { on: true, off: [] },           // tur sürprizleri; off tek tek kapatılanlar
  voice: { on: true },                     // sesli sohbet
  yard: { on: true },                      // lobide oyun alanı; kapalıyken sıradaki haritanın başlangıcında beklenir
  weekly: { on: true, pick: '' },          // haftalık özel mod; pick boşsa her hafta kendiliğinden değişir
  hide: { on: true },                      // Saklambaç
  boss: { on: true },                      // Patron savaşı
  night: { on: true },                     // Mini oyunlar
  squads: { duo: true, quad: true },       // ikili ve dörtlü şov
  clubs: { on: true },
  maintenance: { on: false, text: '', until: 0 },   // until 0: elle bitirilir
  ranked: { on: false },                   // dereceli mod; kalabalık olunca panelden açılır
  season: { id: '', until: 0 },            // süren sezon; boşsa kapalı
  points: { round: 5, pass: 10, win: 30, daily: 25, weekly: 100 },   // sezon puanları
  news: { text: '', until: 0 },            // ana ekrandaki haber kutusu
  app: { min: '1.0.0' },                   // bundan eski Windows uygulaması "Güncelle" ekranına düşer
  whatsnew: { id: 0, title: '', text: '' },   // güncelleme sonrası bir kez açılan Yenilikler penceresi; her satır bir madde
  words: { bad: [], ok: [] },              // isim süzgecine panelden eklenenler
  event: { until: 0 },                     // bu ana kadar yarış coini 2 kat
});

export const MAX_LEVEL = 20;
export const DAILY_RACE_COINS = 600;
export const MIN_RACERS = 3;
export const MIN_MEMBERS = 2;
export const NICK_MIN = 3;
export const NICK_COOLDOWN_DAYS = 7;
export const MAX_FRIENDS = 100;

export const TR_OFFSET = 3 * 3600e3;   // Türkiye saati sabit UTC+3
const DAY = 86400e3;

/** n. seviyeye ulaşmak için gereken toplam taç: 1, 3, 6, 10... */
export const crownsFor = (n) => (n * (n + 1)) / 2;
export function levelOf(crowns) {
  let n = 0;
  while (n < MAX_LEVEL && crowns >= crownsFor(n + 1)) n++;
  return n;
}
/** Seviye ödülü: özel kozmetik ya da coin. */
export function levelReward(n) {
  const item = ITEMS.find((i) => i.level === n);
  return item ? { item: item.id } : { coins: 50 + n * 25 };
}

export const SHOWCASE_N = 6, SALE_N = 2, SALE_CUT = 0.25;
/** Süreli indirim uygulanmış fiyat. */
export function basePrice(id, cfg, now = Date.now()) {
  const { sale } = cfg, full = cfg.prices[id];
  return sale?.until > now && sale.pct && (!sale.items.length || sale.items.includes(id)) ? Math.max(1, Math.floor((full * (100 - sale.pct)) / 100)) : full;
}
/** Günün vitrini: 6 parça, ilk SALE_N tanesi indirimli. Tarihten hesaplanır, herkes aynısını görür. */
export function showcase(day, cfg = defaultConfig(), now = Date.now()) {
  let h = 2166136261;
  for (const ch of `vitrin|${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = ITEMS.filter((i) => i.price && !i.tintOf && !cfg.hidden.includes(i.id)), out = [], used = {};
  const put = (id) => { const full = cfg.prices[id], base = basePrice(id, cfg, now); out.push({ id, full, price: out.length < SALE_N ? Math.min(base, Math.max(1, Math.floor(full * (1 - SALE_CUT)))) : base }); };
  // Panelden sabitlenenler önce gelir
  if (cfg.pins?.until > now) for (const id of cfg.pins.items) { const k = pool.findIndex((i) => i.id === id); if (k >= 0 && out.length < SHOWCASE_N) { pool.splice(k, 1); put(id); } }
  while (out.length < SHOWCASE_N && pool.length) {
    h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    const i = pool.splice(h % pool.length, 1)[0];
    if ((used[i.slot] = (used[i.slot] || 0) + 1) > 2) continue;   // aynı türden en çok iki
    put(i.id);
  }
  return out;
}
/** Parçanın o günkü fiyatı. */
export const priceOf = (id, day, cfg, now = Date.now()) => showcase(day, cfg, now).find((x) => x.id === id)?.price ?? basePrice(id, cfg, now);

/** Karakter paketi tek tek almaktan ucuzdur; sahip olunan parçalar fiyata girmez. Satılmıyorsa null. */
export const SET_CUT = 0.25;
export function setOffer(id, owned, cfg, now = Date.now()) {
  const s = SHOP_SETS.find((x) => x.id === id);
  if (!s || setItems(s).some((i) => cfg.hidden.includes(i) && !owned.includes(i))) return null;
  const items = setItems(s).filter((i) => !owned.includes(i)), sum = (f) => items.reduce((n, i) => n + f(i), 0), full = sum((i) => cfg.prices[i]);
  return { items, full, price: items.length ? Math.max(1, Math.floor(sum((i) => basePrice(i, cfg, now)) * (1 - SET_CUT))) : 0 };
}

/** Turun coini. row: { place, qualified }; final: şovun son turu. */
export function roundCoins(row, final, race = defaultConfig().race) {
  if (final) return [race.first, race.second, race.third][row.place - 1] ?? race.dnf;
  return row.qualified ? race.advance : race.dnf;
}
/** Yeterli gerçek oyuncu olmayan botlu turun coini. */
export const botCoins = (coins) => Math.floor(coins / 2);
/** Ayrı modların coini: patronda herkes aynı, mini oyunlarda gecenin sırasına göre. extra: { mode, level, won, share } */
export const BOSS_COINS = [60, 85, 120], NIGHT_COINS = [70, 50, 40, 30, 25, 20, 20, 20];
export const extraCoins = (x, row) => (x.mode === 'boss' ? (x.won ? BOSS_COINS[x.level] : Math.round(BOSS_COINS[x.level] * 0.4 * x.share)) : NIGHT_COINS[row.place - 1] ?? 20);
export const isEligible = (racers, members) => racers >= MIN_RACERS && members >= MIN_MEMBERS;
/** Hileyi zorlaştırmak için kabul edilen en kısa süre (ms). */
export const minRaceTime = (map) => (map.finishZ / 8.5) * 1000;

export const dayKey = (now) => new Date(now + TR_OFFSET).toISOString().slice(0, 10);
export const dayStart = (now) => Math.floor((now + TR_OFFSET) / DAY) * DAY - TR_OFFSET;
/** Haftanın pazartesi 00.00'ı (Türkiye). */
export function weekStart(now) {
  const d = Math.floor((now + TR_OFFSET) / DAY);
  return (d - ((d + 3) % 7)) * DAY - TR_OFFSET;   // 1970-01-01 perşembe
}

/** needs: görevin yapılabilmesi için açık olması gereken harita özelliği. */
export const QUESTS = [
  { id: 'play6', text: '6 tur oyna', metric: 'round', goal: 6, coins: 50 },
  { id: 'pass3', text: '3 tur geç', metric: 'pass', goal: 3, coins: 60 },
  { id: 'final1', text: 'Bir kez finale kal', metric: 'final', goal: 1, coins: 70 },
  { id: 'show1', text: 'Bir şov kazan', metric: 'win', goal: 1, coins: 100 },
  { id: 'surv1', text: 'Bir hayatta kalma turunu geç', metric: 'survive', goal: 1, coins: 60, needs: (m) => m.kind === 'survival' },
  { id: 'finish3', text: '3 kez bitiş çizgisine var', metric: 'finish', goal: 3, coins: 60 },
  { id: 'push5', text: 'Rakiplerine 5 isabetli itme yap', metric: 'push', goal: 5, coins: 60 },
  { id: 'door2', text: '2 gerçek kapı aç', metric: 'door', goal: 2, coins: 50, needs: (m) => m.doors.length > 0 },
  { id: 'friend2', text: 'Bir arkadaşınla aynı turda oyna', metric: 'friend', goal: 1, coins: 80 },
  { id: 'grab5', text: 'Rakiplerini 5 kez tut', metric: 'grab', goal: 5, coins: 60 },
  { id: 'escape3', text: 'Seni tutan rakipten 3 kez kurtul', metric: 'escape', goal: 3, coins: 60 },
  { id: 'tail2', text: 'Kuyruk Kapmaca\'da 2 kuyruk kap', metric: 'tail', goal: 2, coins: 60, needs: (m) => !!m.tails },
  { id: 'goal1', text: 'Dev Top\'ta bir gol at', metric: 'goal', goal: 1, coins: 70, needs: (m) => m.team === 'ball' },
  { id: 'egg3', text: 'Yuvana 3 yumurta taşı', metric: 'egg', goal: 3, coins: 60, needs: (m) => m.team === 'egg' },
  { id: 'dive15', text: '15 kez dal', metric: 'dive', goal: 15, coins: 50 },
];
/** Haftalık görevler; pazartesi 00.00'da yenilenir. */
export const WEEKLY = [
  { id: 'w_play', text: '30 tur oyna', metric: 'round', goal: 30, coins: 250 },
  { id: 'w_pass', text: '15 tur geç', metric: 'pass', goal: 15, coins: 300 },
  { id: 'w_final', text: '6 kez finale kal', metric: 'final', goal: 6, coins: 300 },
  { id: 'w_win', text: '3 şov kazan', metric: 'win', goal: 3, coins: 400 },
  { id: 'w_grab', text: 'Rakiplerini 25 kez tut', metric: 'grab', goal: 25, coins: 250 },
  { id: 'w_escape', text: '15 kez tutulmaktan kurtul', metric: 'escape', goal: 15, coins: 300 },
  { id: 'w_tail', text: '8 kuyruk kap', metric: 'tail', goal: 8, coins: 300, needs: (m) => !!m.tails },
  { id: 'w_crown', text: 'Uçan tacı bir kez kap', metric: 'crown', goal: 1, coins: 350, needs: (m) => !!m.flying },
  { id: 'w_survive', text: '6 hayatta kalma turu geç', metric: 'survive', goal: 6, coins: 300, needs: (m) => m.kind === 'survival' },
  { id: 'w_team', text: '3 takım oyunu kazan', metric: 'team', goal: 3, coins: 300, needs: (m) => m.kind === 'team' },
  { id: 'w_friend', text: 'Arkadaşınla 10 tur oyna', metric: 'friend', goal: 10, coins: 300 },
];
/** Haftanın anahtarı; quest_progress.day sütununa yazılır (en fazla 10 karakter). */
export const weekKey = (now) => 'w' + dayKey(weekStart(now)).replaceAll('-', '');
/** Kullanıcının o günkü 3 görevi; aynı gün ve kullanıcı için hep aynı. Kapalı haritalarla yapılamayacak görevin yerine sıradaki gelir. */
export const questsFor = (userId, day, cfg) => pick(QUESTS, userId, day, cfg);
export const weeklyFor = (userId, week, cfg) => pick(WEEKLY, userId, week, cfg);
function pick(list, userId, day, cfg = defaultConfig()) {
  let h = 2166136261;
  for (const ch of `${userId}|${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pool = [...list], out = [];
  while (out.length < 3 && pool.length) {
    h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    const q = pool.splice(h % pool.length, 1)[0];
    if (!q.needs || MAPS.some((m) => q.needs(m) && !cfg.mapsOff.includes(m.id))) out.push({ id: q.id, text: q.text, metric: q.metric, goal: q.goal, coins: cfg.quests[q.id] });
  }
  return out;
}
/** Bir turun görev sayaçlarına katkısı. */
export function questMetrics(row, race, withFriend, withClub = false) {
  const m = { round: 1, push: row.pushes || 0, door: row.doors || 0, grab: row.grabs || 0, escape: row.escapes || 0, tail: row.tails || 0, dive: row.dives || 0 };
  if (row.crown) m.crown = 1;
  if (row.time !== null) m.finish = 1;
  if (row.qualified && !race.final) m.pass = 1;
  if (row.qualified && race.kind === 'survival') m.survive = 1;
  if (row.goals) m.goal = row.goals;
  if (row.eggs) m.egg = row.eggs;
  if (row.qualified && race.kind === 'team') m.team = 1;
  if (race.final && !race.extra) m.final = 1;
  if (row.won) m.win = 1;
  if (withFriend) m.friend = 1;
  if (withClub) m.club = 1;
  if (row.qualified && race.twist?.split('+').includes('buz')) m.iced = 1;
  if (row.time !== null && race.mapId === 'pist') m.pist = 1;
  if (race.weekly) m.weekly = 1;
  if (row.catches) m.catch = row.catches;
  if (row.duos) m.duo = row.duos;
  return m;
}
