// Oyuncu listesi.
import { h, get, btn, tabs, table, person, status, select, n, ago, page } from './core.js';

const state = { q: '', sort: 'seen', page: 0, only: '' };
export default {
  title: 'Oyuncular',
  async draw() {
    const s = state, d = await get(`/users?${new URLSearchParams(s)}`);
    const again = (o) => { Object.assign(s, { page: 0 }, o); page.render(); };
    const inp = h('input', { type: 'search', value: s.q, placeholder: 'Takma ad ya da Ad#1234', 'aria-label': 'Oyuncu ara' });
    const sort = select([['seen', 'Son giren önce'], ['created', 'Yeni üye önce'], ['coins', 'Çok coin önce'], ['crowns', 'Çok taç önce']], s.sort, { 'aria-label': 'Sıralama', onchange: () => again({ sort: sort.value }) });
    return [
      h('div', { className: 'glass card tools' },
        h('form', { className: 'inline', onsubmit: (e) => { e.preventDefault(); again({ q: inp.value }); } }, inp, h('button', { className: 'btn small buy' }, 'Ara'), sort),
        tabs([['', 'Hepsi'], ['online', 'Çevrimiçi'], ['new', 'Bu hafta gelen'], ['banned', 'Yasaklı'], ['staff', 'Yetkili']], s.only, (only) => again({ only }))),
      table(d.rows, [
        ['Oyuncu', 0, person], ['Durum', 0, (u) => status(u.status)], ['Seviye', 1, (u) => u.level], ['Taç', 1, (u) => n(u.crowns)], ['Coin', 1, (u) => n(u.coins)], ['Son giriş', 'when', (u) => ago(u.seen)],
      ], s.q || s.only ? 'Buna uyan oyuncu yok.' : 'Henüz üye yok.'),
      (s.page > 0 || d.more) && h('div', { className: 'pager' }, btn('Önceki', () => again({ page: s.page - 1 }), s.page ? '' : 'off'), h('span', {}, `Sayfa ${s.page + 1}`), btn('Sonraki', () => again({ page: s.page + 1 }), d.more ? '' : 'off')),
    ];
  },
};
