// Yönetim paneli: menü, arama ve sayfa geçişleri. Yetkiyi sunucu denetler; burada yalnızca yapılamayacaklar gizlenir.
import { h, $, api, get, me, can, page, go, bean, badge, tagOf, note, btn, ROLE } from './admin/core.js';
import ozet from './admin/home.js';
import oyuncular from './admin/players.js';
import oyuncu from './admin/player.js';
import denetim from './admin/reports.js';
import kulupler from './admin/clubs.js';
import odalar from './admin/rooms.js';
import oda from './admin/room.js';
import posta from './admin/post.js';
import takvim from './admin/plan.js';
import haritalar from './admin/maps.js';
import magaza from './admin/shop.js';
import oduller from './admin/rewards.js';
import sezon from './admin/season.js';
import yarisma from './admin/comp.js';
import istatistik from './admin/stats.js';
import yetkililer from './admin/staff.js';
import kayit from './admin/log.js';
import sistem from './admin/system.js';

const PAGES = { ozet, oyuncular, oyuncu, denetim, kulupler, odalar, oda, posta, takvim, haritalar, magaza, oduller, sezon, yarisma, istatistik, yetkililer, kayit, sistem };
/** Sayfayı açmak için gereken izinlerden biri; yoksa herkese açık. */
const NEED = { denetim: ['report', 'words'], odalar: ['room'], oda: ['room'], posta: ['say', 'mail', 'gift'], takvim: ['plan'], haritalar: ['maps'], magaza: ['shop'], oduller: ['rewards'], sezon: ['season'], yarisma: ['comp'], istatistik: ['stats'], sistem: ['system'] };
const GROUPS = [['Kontrol', ['ozet']], ['Oyuncular', ['oyuncular', 'denetim', 'kulupler']], ['Canlı', ['odalar', 'posta', 'takvim']], ['Oyun', ['haritalar', 'magaza', 'oduller', 'sezon', 'yarisma']], ['Yönetim', ['istatistik', 'yetkililer', 'kayit', 'sistem']]];
const open = (k) => !!PAGES[k] && (!PAGES[k].owner || me.role === 'owner') && (!NEED[k] || NEED[k].some(can));

// ---- Çizim: #bolum veya #oyuncu/12 ----
let turn = 0, timer = 0, shown = '', left = null;
async function render({ quiet = false } = {}) {
  const hash = location.hash.slice(1), [key, id] = hash.split('/'), k = open(key) ? key : 'ozet', P = PAGES[k], mine = ++turn, main = $('main');
  const home = P.parent || k;
  for (const b of document.querySelectorAll('#nav [data-p]')) b.toggleAttribute('aria-current', b.dataset.p === home);
  for (const g of document.querySelectorAll('#nav .grp')) g.classList.toggle('here', !!g.querySelector('[aria-current]'));
  if (!quiet) main.setAttribute('aria-busy', 'true');
  // Canlı bağlantısı olan sayfa, başka sayfaya geçince bırakılır
  if (shown !== hash) { left?.(); left = null; }
  let nodes;
  try { nodes = await P.draw(P.text ? id || '' : Number(id)); } catch (e) {
    // İzin değişmiş olabilir: menü yeni izinlere göre kurulur
    if (e.status === 403) { try { Object.assign(me, await api('GET', '/admin/me')); menu(); if (!open(k)) return go('ozet'); } catch { /* aşağıdaki uyarı kalır */ } }
    if (quiet) return plan(P);
    nodes = [note(e.message, 'bad', btn('Tekrar dene', () => render()))];
  }
  if (mine !== turn) { if (location.hash.slice(1) !== hash) P.leave?.(); return; }
  left = P.leave || null;
  document.title = `${P.title || 'Oyuncu'} | Parkur Online yönetim`;
  // Aynı sayfa yenilenince kaydırma ve açık ayrıntılar yerinde kalsın
  const same = shown === hash, y = scrollY, details = same ? [...main.querySelectorAll('details')].map((d) => d.open) : [];
  main.replaceChildren(...[P.title && !P.own && h('h1', {}, P.title), ...nodes.flat(Infinity)].filter(Boolean));
  main.removeAttribute('aria-busy');
  if (same) { main.querySelectorAll('details').forEach((d, i) => { d.open = !!details[i]; }); scrollTo(0, y); }
  shown = hash;
  plan(P);
}
/** Canlı sayfalar kendini yeniler; pencere açıkken, yazı yazılırken ve sekme arkadayken beklenir. */
function plan(P) {
  clearTimeout(timer);
  if (!P.every) return;
  timer = setTimeout(() => {
    const at = document.activeElement;
    if (document.hidden || $('dlg').open || ($('main').contains(at) && /INPUT|SELECT|TEXTAREA/.test(at.tagName))) return plan(P);
    render({ quiet: true });
  }, P.every);
}
page.render = render;

// ---- Menü ----
function menu() {
  const nav = $('nav');
  nav.replaceChildren(...GROUPS.map(([t, keys]) => {
    const mine = keys.filter(open);
    if (!mine.length) return null;
    const box = h('div', { className: 'grp' }), sub = h('div', { className: 'items' }, mine.map((k) => h('button', { type: 'button', 'data-p': k, onclick: () => { close(); go(k); } }, PAGES[k].title)));
    // Telefonda alt çubukta yalnızca grup adı durur; dokununca bölümleri açılır
    box.append(h('button', { type: 'button', className: 'ghead', onclick: () => { const was = box.classList.contains('open'); close(); if (mine.length === 1) go(mine[0]); else if (!was) box.classList.add('open'); } }, t), sub);
    return box;
  }).filter(Boolean));
}
const close = () => document.querySelectorAll('#nav .open').forEach((g) => g.classList.remove('open'));
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('#nav')) close(); if (!e.target.closest('#find')) hits([]); });

// ---- Arama: bölüm, oda kodu ve oyuncu ----
const box = $('q'), list = $('hits');
let ask = 0;
function hits(rows) {
  list.hidden = !rows.length;
  list.replaceChildren(...rows.map(([icon, text, sub, fn]) => h('button', { type: 'button', onclick: () => { box.value = ''; hits([]); fn(); } }, icon, h('strong', {}, text), h('small', {}, sub))));
}
const low = (s) => s.toLocaleLowerCase('tr');
async function search() {
  const q = box.value.trim(), mine = ++ask;
  if (q.length < 2) return hits([]);
  const rows = Object.entries(PAGES).filter(([k, p]) => p.title && open(k) && low(p.title).includes(low(q))).map(([k, p]) => [null, p.title, 'Bölüm', () => go(k)]);
  try {
    const [rooms, users] = await Promise.all([can('room') && /^[a-z0-9]{2,5}$/i.test(q) ? get('/rooms') : [], get('/users?' + new URLSearchParams({ q }))]);
    if (mine !== ask) return;
    rows.push(...rooms.filter((r) => r.code.startsWith(q.toUpperCase())).map((r) => [null, r.code, `Oda, ${r.map}`, () => go('oda', r.code)]), ...users.rows.slice(0, 6).map((u) => [bean(u.color), tagOf(u), u.role ? ROLE[u.role] : `Seviye ${u.level}`, () => go('oyuncu', u.id)]));
  } catch { if (mine !== ask) return; }
  hits(rows.length ? rows : [[null, 'Sonuç yok', 'Başka bir şey dene', () => {}]]);
}
let wait;
box.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(search, 220); });
$('find').addEventListener('submit', async (e) => { e.preventDefault(); clearTimeout(wait); await search(); list.querySelector('button')?.click(); });
$('find').addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { hits([]); box.focus(); }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const all = [box, ...list.children], i = all.indexOf(document.activeElement);
  if (i >= 0) { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
});

try {
  Object.assign(me, await api('GET', '/admin/me'));
  $('who').replaceChildren(bean(me.color), h('span', {}, h('strong', {}, tagOf(me)), badge(me.role)));
  $('who').addEventListener('click', () => go('oyuncu', me.id));
  menu();
  document.body.dataset.ready = '1';
  addEventListener('hashchange', () => { scrollTo(0, 0); render(); });
  await render();
} catch (e) {
  $('main').replaceChildren(h('section', { className: 'glass card gate' }, h('h1', {}, e.status ? 'Bu sayfa yetkililere özel' : 'Panel açılamadı'), h('p', {}, e.status ? 'Oyunda yetkili hesabınla giriş yapıp bu sayfayı yeniden aç.' : e.message), h('a', { className: 'btn', href: '/' }, 'Oyuna dön')));
}
