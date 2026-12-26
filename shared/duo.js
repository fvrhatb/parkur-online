// Ortak kutlamalar: iki kişinin birlikte yaptığı ifadeler. Paralı olanlar mağazada da ITEMS içindedir.
export const DUOS = [
  { id: 'duo_five', slot: 'emote', duo: true, name: 'Beşlik çak' },
  { id: 'duo_dance', slot: 'emote', duo: true, name: 'Birlikte dans' },
  { id: 'duo_hug', slot: 'emote', duo: true, name: 'Sarıl' },
  { id: 'duo_rps', slot: 'emote', duo: true, name: 'Taş kağıt makas', price: 400 },
  { id: 'duo_selfie', slot: 'emote', duo: true, name: 'Selfie', price: 450 },
  { id: 'duo_lift', slot: 'emote', duo: true, name: 'Omuza al', price: 600 },
];
export const DUO = Object.fromEntries(DUOS.map((d) => [d.id, d]));
export const DUO_MS = 6000;       // davetin süresi
export const DUO_RANGE = 2.5;     // katılacak kişinin uzaklığı (m)
/** Hareket sırasında iki karakterin ekrandaki aralığı. */
export const duoGap = (id) => ({ duo_five: 1.25, duo_dance: 1.3, duo_hug: 0.92, duo_rps: 1.7, duo_selfie: 1.05 }[id] || 0);
export const canDuo = (id, member) => Object.hasOwn(DUO, id) && (!DUO[id].price || !!member?.emotes?.includes(id));
