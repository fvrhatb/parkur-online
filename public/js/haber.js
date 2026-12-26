// Turnuvaya az kala bir kez haber verir. Hem oyun hem saat yanındaki bekleme sayfası kullanır.
const told = new Set(), SOON = 10 * 60000;
export function cupSoon(cup, now, app) {
  if (!cup || !(cup.startsAt > now) || cup.startsAt - now > SOON || told.has(cup.id)) return;
  const key = 'parkur.kupa', id = String(cup.id);
  told.add(cup.id);
  try { if (localStorage.getItem(key) === id) return; localStorage.setItem(key, id); } catch { /* gizli mod */ }
  app.notify({ tag: 'cup', title: `${cup.name} başlıyor`, body: `${Math.max(1, Math.round((cup.startsAt - now) / 60000))} dakika kaldı. Katılmak için tıkla.`, go: { do: 'kupa' } });
}
