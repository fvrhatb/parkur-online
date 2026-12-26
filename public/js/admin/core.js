// Yönetim panelinin ortak parçaları: istekler, pencereler, düğmeler, tablolar ve oyundan alınan resimler.
import { COLORS } from '/shared/constants.js';
import { MAPS } from '/shared/maps.js';
import { ITEM, ITEMS, SETS, SLOTS } from '/shared/cosmetics.js';
import { defaultConfig } from '/shared/progression.js';
import { Pics } from '../portrait.js';

export const $ = (id) => document.getElementById(id);
export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list' && k !== 'style' && k !== 'form') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

// ---- Sözlük ----
export const RANK = { mod: 1, admin: 2, owner: 3 };
export const ROLE = { mod: 'Moderatör', admin: 'Yönetici', owner: 'Kurucu' };
export const STATUS = { online: 'Çevrimiçi', playing: 'Oyunda', offline: 'Çevrimdışı' };
export const STATE = { LOBBY: 'Lobide', COUNTDOWN: 'Geri sayım', RACING: 'Oynanıyor', ROUND_END: 'Tur arası', FINISHED: 'Podyum' };
export const REASON = { name: 'Uygunsuz isim', cheat: 'Hile', abuse: 'Rahatsız etme', voice: 'Seste rahatsızlık', club: 'Uygunsuz kulüp adı' };
export const RESULT = { right: 'Haklı', wrong: 'Haksız', weak: 'Yetersiz' };
export const SOURCE = { race: 'Yarış', level: 'Seviye ödülü', quest: 'Görev', shop: 'Mağaza', admin: 'Yönetim', lesson: 'Alıştırma', trial: 'Süre yarışı', streak: 'Günlük seri', mode: 'Haftalık mod', ach: 'Başarım', season: 'Sezon', league: 'Lig ödülü', cup: 'Turnuva', club: 'Kulüp', mail: 'Hediye', code: 'Promosyon kodu', app: 'Windows uygulaması' };
export const mapName = (id) => MAPS.find((m) => m.id === id)?.name || id;
export const shopName = (ref) => { const [id] = ref.split(':'), s = SETS.find((x) => x.id === id); return s ? `${s.name} paketi` : ITEM[id]?.name || ref; };
export const n = (v) => Number(v).toLocaleString('tr');
export const when = (v) => new Date(v).toLocaleString('tr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', ...(new Date(v).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
export const secs = (ms) => (ms === null || ms === undefined ? 'Bitiremedi' : `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}`);
export const tagOf = (u) => (u.nick ? `${u.nick}#${u.tag}` : 'Takma ad seçmemiş');
/** "3 dk önce" gibi; eskiyse tarih. */
export function ago(v) {
  const s = (Date.now() - new Date(v)) / 1000;
  return s < 60 ? 'Az önce' : s < 3600 ? `${Math.floor(s / 60)} dk önce` : s < 86400 ? `${Math.floor(s / 3600)} sa önce` : when(v);
}

// ---- Sunucu ----
export async function api(method, path, body) {
  let res, data;
  try {
    res = await fetch('/api' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    data = await res.json();
  } catch { throw new Error('Sunucuya ulaşılamadı. Tekrar dene.'); }
  if (!res.ok) throw Object.assign(new Error(data?.error || 'Bir sorun oldu.'), { status: res.status });
  return data;
}
export const get = (p) => api('GET', '/admin' + p);

/** Giriş yapan yetkili ve izinleri; admin.js doldurur. */
export const me = { id: 0, role: null, perms: [] };
export const rank = () => RANK[me.role] || 0;
export const can = (perm) => me.perms.includes(perm);
/** Bu kişiye dokunulabilir mi: rütbesi düşük olmalı; kurucu kendine de dokunabilir. */
export const above = (u) => (u.id === me.id ? rank() === 3 : (RANK[u.role] || 0) < rank());

let toastT;
export function toast(msg, bad) {
  const t = $('toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, bad ? 5000 : 2500);
}
/** Sayfayı yeniden çizer; admin.js bağlar. */
export const page = { render: async () => {} };
export const go = (key, id) => { const to = '#' + key + (id ? '/' + id : ''); if (location.hash === to) page.render(); else location.hash = to; };

/** İşlemi gönderir, ardından bölümü yeniler. Ağ hatasında aynı anahtarla bir kez daha denenir. */
export async function act(action, target, params, reason, { done = 'Kaydedildi', redraw = true } = {}) {
  const body = { action, target, params, reason, key: crypto.randomUUID() };
  try {
    let r;
    try { r = await api('POST', '/admin/act', body); } catch (e) {
      if (e.status) throw e;
      r = await api('POST', '/admin/act', body);
    }
    toast(done);
    if (redraw) await page.render();
    return r;
  } catch (e) { toast(e.message, true); return null; }
}
export const setting = (name, value) => act('setting', null, { name, value });
/** Ayarı ilk haline döndüren düğme; zaten ilk halindeyse hiç görünmez. */
export const resetBtn = (name, cfg, text = 'Varsayılana dön') => {
  const def = defaultConfig()[name], flat = (o) => JSON.stringify(Array.isArray(o) ? [...o].sort() : Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))));
  return flat(cfg[name]) !== flat(def) && btn(text, async () => { if (await ask({ title: `${text}: emin misin?`, text: 'Yaptığın değişiklikler silinir. İşlem kaydından geri alabilirsin.', ok: 'Evet' })) setting(name, def); });
};
/** Birden çok mağaza parçası seçme alanı; boşken `none` yazar. ids canlı listedir. */
export function itemPick(start, none) {
  const o = { ids: [...start] }, chips = h('div', { className: 'words' });
  const add = h('select', { 'aria-label': 'Parça ekle', onchange: () => { if (add.value && !o.ids.includes(add.value)) o.ids.push(add.value); add.value = ''; draw(); } }, h('option', { value: '' }, 'Parça ekle'), Object.entries(SLOTS).map(([k, t]) => h('optgroup', { label: t }, ITEMS.filter((i) => i.slot === k && i.price).map((i) => h('option', { value: i.id }, i.name)))));
  const draw = () => chips.replaceChildren(...(o.ids.length ? o.ids.map((id) => h('button', { type: 'button', 'aria-label': `${ITEM[id].name}, çıkar`, onclick: () => { o.ids.splice(o.ids.indexOf(id), 1); draw(); } }, ITEM[id].name)) : [h('span', { className: 'sub' }, none)]));
  draw();
  o.node = h('div', { className: 'f' }, h('span', {}, 'Hangi parçalar'), add, chips);
  return o;
}

/** Sebep ve gerekirse yazılı onay ister. İptalde null döner. */
export function ask({ title, text, node, reason, confirm, ok = 'Uygula', bad, wide }) {
  return new Promise((done) => {
    const d = $('dlg'), f = h('form', { method: 'dialog' });
    const why = reason && h('input', { type: 'text', maxLength: 200, minLength: 3, required: true, placeholder: 'İşlem kaydında görünür' });
    const sure = confirm && h('input', { type: 'text', required: true, autocomplete: 'off' });
    const go1 = h('button', { className: 'btn ' + (bad ? 'go' : 'buy'), value: 'ok' }, ok);
    f.append(...[h('h2', {}, title), text && h('p', { className: 'sub' }, text), node, why && field('Sebep', why),
      sure && field(`Onaylamak için ${confirm} yaz`, sure),
      h('div', { className: 'acts' }, go1, btn('Vazgeç', () => d.close('')))].filter(Boolean));
    if (sure) { go1.disabled = true; sure.addEventListener('input', () => { go1.disabled = sure.value.trim() !== confirm; }); }
    d.replaceChildren(f); d.classList.toggle('wide', !!wide);
    d.returnValue = '';
    d.onclose = () => done(d.returnValue === 'ok' ? { reason: why ? why.value : undefined } : null);
    d.showModal();
    (f.querySelector('input, select, textarea') || go1).focus();
  });
}
export const askAct = async (q, action, target, params, o) => { const r = await ask(q); return r ? act(action, target, typeof params === 'function' ? params() : params, r.reason, o) : null; };

// ---- Parçalar ----
export const btn = (text, fn, cls = '') => h('button', { className: 'btn small ' + cls, type: 'button', onclick: fn }, text);
export const link = (text, fn) => h('button', { className: 'link', type: 'button', onclick: fn }, text);
export const field = (label, input, note) => h('label', { className: 'f' }, h('span', {}, label), input, note && h('small', {}, note));
export const card = (title, ...kids) => h('section', { className: 'glass card' }, title && (typeof title === 'string' ? h('h2', {}, title) : title), kids);
/** Başlığın sağında düğme olan kutu başlığı. */
export const head = (title, ...right) => h('header', { className: 'chead' }, h('h2', {}, title), right);
export const chip = (text, tone = '') => h('span', { className: 'chip ' + tone }, text);
export const note = (text, tone = '', ...kids) => h('div', { className: 'glass note ' + tone, role: tone === 'bad' ? 'alert' : null }, h('p', {}, text), kids);
export const empty = (text) => h('p', { className: 'empty' }, text);
export const facts = (pairs) => h('dl', { className: 'facts' }, pairs.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));
export const badge = (role) => role && h('span', { className: 'badge ' + role }, ROLE[role]);
export const tags = (u) => [badge(u.role), u.banned && chip('Yasaklı', 'bad')];
export const bean = (color, cls = '') => h('span', { className: 'mini s ' + cls, style: `--c:${COLORS[color] ?? '#b9b2cc'}`, 'aria-hidden': 'true' });
export const person = (u) => h('div', { className: 'person' }, bean(u.color), link(tagOf(u), () => go('oyuncu', u.id)), tags(u));
export const userLink = (id, text) => link(text, () => go('oyuncu', id));
export const status = (s) => chip(STATUS[s], s === 'offline' ? 'dim' : 'ok');
export const mapPic = (id, cls = 'thumb') => h('img', { className: cls, src: `/maps/${id}.webp`, alt: '', loading: 'lazy' });
export const num = (value, min = 0, max = 5000, o = {}) => h('input', { type: 'number', min, max, step: 1, required: true, value, ...o });
export const select = (rows, value, o = {}) => h('select', o, rows.map(([v, t]) => h('option', { value: v, selected: String(v) === String(value) }, t)));
/** Seçmeli düğme sırası. rows: [[değer, yazı]] */
export function seg(rows, value, fn, label) {
  const box = h('div', { className: 'seg', role: 'group', 'aria-label': label });
  const draw = () => box.replaceChildren(...rows.map(([v, t]) => h('button', { type: 'button', className: v === box.value ? 'on' : '', 'aria-pressed': String(v === box.value), onclick: () => { box.value = v; draw(); fn?.(v); } }, t)));
  box.value = value; draw();
  return box;
}
export const tabs = (rows, value, fn) => h('div', { className: 'tabs' }, rows.map(([v, t]) => h('button', { type: 'button', className: 'tab' + (v === value ? ' on' : ''), 'aria-pressed': String(v === value), onclick: () => fn(v) }, t)));
/** Aç/kapat düğmesi. */
export const toggle = (on, label, fn, o = {}) => h('button', { type: 'button', className: 'switch', role: 'switch', 'aria-checked': String(!!on), 'aria-label': label, onclick: () => fn(!on), ...o }, h('i'));
/** Üstte adı ve açıklaması, sağda düğmesi olan satır. */
export const row = (title, text, ...right) => h('div', { className: 'line' }, h('div', {}, h('strong', {}, title), text && h('small', {}, text)), h('div', { className: 'acts' }, right));

/** cols: [başlık, tür (1 sayı, 'when' tarih, 0 yazı), hücre(satır)]. Telefonda her satır kart olur. */
export const table = (rows, cols, none = 'Kayıt yok.') => (rows.length ? h('div', { className: 'paper' }, h('table', {},
  h('thead', {}, h('tr', {}, cols.map(([t, k]) => h('th', { className: k === 1 ? 'num' : '', scope: 'col' }, t)))),
  h('tbody', {}, rows.map((r) => h('tr', {}, cols.map(([t, k, f]) => { const v = f(r); return h('td', { className: (k === 1 ? 'num' : k === 'when' ? 'when' : '') + (v === '' || v === null || v === undefined || v === false ? ' none' : ''), 'data-t': t }, v); })))))) : empty(none));

/** Sayı alanlarından oluşan ayar formu. fields: [[anahtar, yazı]], values: { anahtar: sayı } */
export function numbers(name, fields, values, { min = 0, max = 5000, sub = () => '' } = {}) {
  const inputs = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, num(v, min, max)]));
  return h('form', { className: 'numbers', onsubmit: (e) => { e.preventDefault(); setting(name, Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, Number(i.value)]))); } },
    h('div', { className: 'cells' }, fields.map(([k, t]) => field(t, inputs[k], sub(k)))), h('div', { className: 'acts' }, h('button', { className: 'btn small buy' }, 'Kaydet'), resetBtn(name, { [name]: values })));
}

const pics = new Pics({ color: () => 0, name: () => 'Oyuncu' });
export const itemPic = (id) => { const i = h('img', { className: ITEM[id]?.slot === 'plate' ? 'wide' : '', alt: '' }); pics.pic(i, id); return i; };
export const outfitPic = (color, look) => pics.outfit({ color, look });
/** Mağazadaki gibi eşya kartı. foot: altındaki düğmeler. */
export const itemCard = (id, small, cls, ...foot) => h('div', { className: 'item flat ' + cls }, itemPic(id), h('span', { className: 'nm' }, ITEM[id]?.name || SETS.find((s) => s.id === id)?.name || id), small && h('small', {}, small), foot);
export const SLOT_TABS = [...Object.entries(SLOTS), ['emote', 'İfade']];
export const DURS = [[1, '1 saat'], [3, '3 saat'], [24, '1 gün'], [48, '2 gün'], [168, '7 gün']];
