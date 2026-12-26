// İşlem kaydı ve değişikliklerin okunur yazısı.
import { ITEM } from '/shared/cosmetics.js';
import { MAPS, TWISTS } from '/shared/maps.js';
import { QUESTS as DAILY, WEEKLY, defaultConfig } from '/shared/progression.js';
import { seasonOf } from '/shared/seasons.js';
import { SETTING_PERM } from '/shared/staff.js';
import { h, get, ask, setting, btn, table, userLink, can, note, toast, go, ROLE, when } from './core.js';

export const ACTION = {
  coins: 'Coin', level: 'Seviye ve taç', item: 'Parça', quests: 'Görev sıfırlama', best: 'Süre silme', rename: 'Ad ve etiket', nick: 'Ad sıfırlama', ban: 'Yasak', unban: 'Yasak kaldırma',
  warn: 'Uyarı', voice: 'Ses', note: 'Not', noteDelete: 'Not silme', perms: 'İzinler', kick: 'Odadan atma', kickPlayer: 'Odadan atma', report: 'Şikâyet kapatma', feedbackDone: 'Sorun kapatma', mail: 'Mektup', mailRevoke: 'Mektup geri çekme', codeCreate: 'Kod oluşturma', codeClose: 'Kod kapatma', delete: 'Hesap silme', role: 'Rol', setting: 'Ayar', announce: 'Duyuru', cupCreate: 'Turnuva kurma', cupCancel: 'Turnuva iptali', clubRename: 'Kulüp adı', clubClose: 'Kulüp kapatma', closeRoom: 'Oda kapatma', room: 'Oda işlemi', planSave: 'Takvime ekleme', planCancel: 'Takvimden silme', errorDone: 'Hata çözüldü',
};
const SETTING = { voice: 'Sesli sohbet', yard: 'Lobi alanı', squads: 'Takım şovu', weekly: 'Haftalık mod', hide: 'Saklambaç', boss: 'Patron savaşı', night: 'Mini oyunlar', clubs: 'Kulüpler', twists: 'Sürprizler', ranked: 'Dereceli mod', season: 'Sezon', points: 'Sezon puanları', race: 'Şov coinleri', quests: 'Görev ödülleri', prices: 'Fiyatlar', hidden: 'Satıştan kaldırılanlar', mapsOff: 'Kapalı haritalar', maintenance: 'Bakım', event: '2x etkinlik', words: 'Kelime süzgeci', news: 'Haber kutusu', mapRate: 'Harita sıklığı', rules: 'Oyun kuralları', pins: 'Vitrin', sale: 'İndirim', app: 'Windows uygulaması', whatsnew: 'Yenilikler' };
const FIELD = { bots: 'Bot sınırı', raceSec: 'Yarış süresi', advance: 'Tur geçme', first: 'Final birincisi', second: 'Final ikincisi', third: 'Final üçüncüsü', dnf: 'Elenen', cap: 'Günlük sınır', round: 'Tur oynama', pass: 'Turu geçme', win: 'Şov kazanma', daily: 'Günlük görev', weekly: 'Haftalık görev' };
const FREQ = { low: 'az', normal: 'normal', high: 'çok' };
const label = (k) => ITEM[k]?.name || [...DAILY, ...WEEKLY].find((q) => q.id === k)?.text || MAPS.find((m) => m.id === k)?.name || FIELD[k] || k;

/** Dar yerde kullanılan kısa kayıt listesi. */
export const logLines = (rows) => rows.map((r) => h('div', { className: 'line' }, h('div', {}, h('strong', {}, [ACTION[r.action] || r.action, change(r)].filter(Boolean).join(': ')), r.reason && h('span', {}, r.reason), h('small', {}, `${r.actor_name || 'Silinmiş hesap'}, ${when(r.created_at)}`))));

/** Ayar kaydında yalnızca değişen alanları gösterir. */
function change(r) {
  if (r.action === 'role') return `${ROLE[r.old_value] || 'Üye'} → ${ROLE[r.new_value] || 'Üye'}`;
  if (r.action === 'unban' && r.old_value) return r.old_value === 'kalıcı' ? 'Kalıcı yasaktı' : `${when(r.old_value)} tarihine kadardı`;
  if (r.action === 'ban' && r.new_value !== 'kalıcı') return `${when(r.new_value)} tarihine kadar`;
  if (r.action === 'voice') return r.new_value === 'açıldı' ? 'yeniden açıldı' : `${when(r.new_value)} tarihine kadar durduruldu`;
  if (r.action !== 'setting') return [r.old_value, r.new_value].filter(Boolean).join(' → ');
  try {
    const a = JSON.parse(r.old_value), b = JSON.parse(r.new_value), key = Object.keys(b)[0], x = a[key], y = b[key];
    let d;
    if (key === 'event') d = y.until ? `${when(y.until)} tarihine kadar açık` : 'kapatıldı';
    else if (key === 'season') d = y.id ? `${seasonOf(y.id)?.name || y.id}, ${when(y.until)} tarihine kadar` : 'kapatıldı';
    else if (key === 'maintenance') d = y.on ? `açıldı${y.text ? ': ' + y.text : ''}` : 'kapatıldı';
    else if (key === 'news') d = y.text ? `${y.text} (${when(y.until)} tarihine kadar)` : 'kaldırıldı';
    else if (key === 'app') d = `en düşük sürüm ${x.min} → ${y.min}`;
    else if (key === 'whatsnew') d = y.id ? y.title : 'kaldırıldı';
    else if (key === 'pins') d = y.items.length ? `${y.items.map(label).join(', ')} (${when(y.until)} tarihine kadar)` : 'sabitleme kaldırıldı';
    else if (key === 'sale') d = y.pct ? `%${y.pct}, ${y.items.length ? y.items.map(label).join(', ') : 'bütün mağaza'} (${when(y.until)} tarihine kadar)` : 'bitirildi';
    else if (key === 'mapRate') d = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]).map((k) => `${label(k)} ${FREQ[x[k]] || 'normal'} → ${FREQ[y[k]] || 'normal'}`).join(', ') || 'değişiklik yok';
    else if (key === 'twists' && x.on === y.on) d = [...new Set([...(x.off || []), ...(y.off || [])])].filter((k) => !!x.off?.includes(k) !== !!y.off?.includes(k)).map((k) => `${TWISTS[k]?.name || k} ${y.off?.includes(k) ? 'kapatıldı' : 'açıldı'}`).join(', ') || 'değişiklik yok';
    else if (key === 'words') d = [['bad', 'yasaklı'], ['ok', 'izinli']].map(([k, t]) => { const more = y[k].filter((w) => !x[k].includes(w)), less = x[k].filter((w) => !y[k].includes(w)); return [more.length && `${t} eklendi: ${more.join(', ')}`, less.length && `${t} çıkarıldı: ${less.join(', ')}`]; }).flat().filter(Boolean).join('; ') || 'değişiklik yok';
    else if (Array.isArray(y)) {
      const more = y.filter((k) => !x.includes(k)), less = x.filter((k) => !y.includes(k));
      d = [more.length && `eklendi: ${more.map(label).join(', ')}`, less.length && `çıkarıldı: ${less.map(label).join(', ')}`].filter(Boolean).join('; ') || 'değişiklik yok';
    } else if (typeof y.on === 'boolean' && x.on !== y.on) d = y.on ? 'açıldı' : 'kapatıldı';
    else d = Object.keys(y).filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k])).map((k) => `${label(k)} ${x[k]} → ${y[k]}`).join(', ') || 'değişiklik yok';
    return `${SETTING[key] || key}: ${d}`;
  } catch { return r.new_value || ''; }
}
/** Ayar değişikliğini eski değerine döndürür. Süresi geçmiş eski değer kapalı sayılır. */
function undo(r) {
  if (r.action !== 'setting' || !r.old_value) return null;
  let name, old;
  try { [[name, old]] = Object.entries(JSON.parse(r.old_value)); } catch { return null; }
  if (!can(SETTING_PERM[name])) return null;
  return btn('Geri al', async () => {
    const { cfg } = await get('/overview'), later = JSON.stringify(cfg[name]) !== JSON.stringify(Object.values(JSON.parse(r.new_value))[0]), dead = old.until && old.until < Date.now();
    if (await ask({ title: `${SETTING[name] || name} eski haline dönsün mü?`, text: `${when(r.created_at)} tarihindeki değişiklikten önceki değer yazılır.${later ? ' Bu ayar o günden sonra yeniden değişmiş, sonraki değişiklikler de silinir.' : ''}${dead ? ' Eski değerin süresi dolduğu için kapalı olarak yazılır.' : ''}`, ok: 'Geri al' })) setting(name, dead ? defaultConfig()[name] : old);
  });
}
export const logTable = (rows, withTarget) => table(rows, [
  ['Zaman', 'when', (r) => when(r.created_at)], ['Yapan', 0, (r) => h('span', { className: 'nw' }, r.actor_name || 'Silinmiş hesap')], ['İşlem', 0, (r) => h('strong', {}, ACTION[r.action] || r.action)],
  ...(withTarget ? [['Kime', 0, (r) => (r.target_name ? userLink(r.target_id, r.target_name) : r.target_id ? 'Silinmiş hesap' : '')]] : []),
  ['Değişiklik', 0, change], ['Sebep', 0, (r) => r.reason || ''], ['', 0, undo],
], 'Kayıt yok.');

export default {
  title: 'İşlem kaydı',
  async draw(by) {
    const holder = h('div'), rows = [];
    const more = btn('Daha eski', async () => { try { await load(); } catch (e) { toast(e.message, true); } });
    const load = async () => {
      const part = await get(`/log?before=${rows.at(-1)?.id || 0}&by=${by || 0}`);
      rows.push(...part); holder.replaceChildren(logTable(rows, true)); more.hidden = part.length < 40;
    };
    await load();
    return [by > 0 && note('Yalnızca bir yetkilinin işlemleri görünüyor.', '', btn('Hepsini göster', () => go('kayit'))), !can('log') && note('Yalnızca kendi işlemlerin görünür.'), holder, h('div', { className: 'pager' }, more)];
  },
};
