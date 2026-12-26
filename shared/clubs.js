// Kulüp kuralları. Saf değerler ve hesaplar; işlemler server/clubs.js içindedir.
export const CLUB = {
  LEVEL: 5, COST: 500, MAX: 20, NAME_MIN: 3, NAME_MAX: 18, TAG_MIN: 2, TAG_MAX: 4,
  ROUND_CAP: 40,      // bir üyenin haftada sayılan en çok turu; tek kişi kulübü taşıyamaz
  MIN_ROUNDS: 5,      // ödül için üyenin kendi geçtiği tur
  ASKS: 5, INVITES: 30,
};
export const CLUB_MODES = { open: 'Herkese açık', ask: 'İstekle', invite: 'Yalnızca davetle' };
export const CLUB_ROLES = { lead: 'Başkan', vice: 'Yardımcı', member: 'Üye' };
/** Simgeler; çizimleri public/js/clubs.js içindedir. */
export const CLUB_ICONS = ['star', 'crown', 'bolt', 'heart', 'shield', 'flame', 'moon', 'gem', 'paw', 'wave'];
/** Haftalık hedefin basamakları: kişi başı geçilen tur ve üyeye verilen coin. */
export const CLUB_STEPS = [{ per: 6, coins: 100 }, { per: 14, coins: 200 }, { per: 24, coins: 300 }];
/** Kulübün o haftaki en yüksek üye sayısına göre hedefler. */
export const clubGoals = (peak) => CLUB_STEPS.map((s) => ({ goal: s.per * Math.max(3, peak), coins: s.coins }));
/** Adın önüne kulüp kısaltmasını koyar. */
export const withClub = (name, tag) => (tag ? `[${tag}] ${name}` : name);
