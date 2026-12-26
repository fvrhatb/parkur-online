// Dereceli lig simgesi, dereceli penceresi, turnuva paneli ve şov sonu puan yazısı.
import { LEAGUES, RANK_STEP, RANK_STEPS, RANK_MONTH_GAMES, COMP_MIN, CUP_PLATE_DAYS, leagueOf, rankName, rankOf, monthEnd } from '/shared/league.js';
import { ITEM } from '/shared/cosmetics.js';
import { el } from './ui.js';

/** Kalkan içinde basamak numarası; rank null ise boş döner. */
export function leagueMark(rank, big = false) {
  if (rank === null || rank === undefined) return '';
  const L = leagueOf(rank), s = el('span', 'lig' + (big ? ' big' : ''), String((rank % RANK_STEPS) + 1));
  s.style.background = `linear-gradient(${L.colors[0]}, ${L.colors[1]})`;
  s.title = rankName(rank); s.setAttribute('aria-label', rankName(rank)); s.setAttribute('role', 'img');
  return s;
}
const day = (ms) => new Date(ms).toLocaleDateString('tr', { day: 'numeric', month: 'long' });

export function rankedNodes({ me, option, play, board }) {
  const out = [], top = leagueOf(rankOf(1e9));
  if (!me) out.push(el('p', 'empty', 'Dereceli üyelere özel. Önce giriş yap.'));
  else {
    const L = me.league || { points: 0, rank: 0, games: 0, wins: 0 }, head = el('div', 'lig-head'), t = el('div'), bar = el('div', 'bar'), i = el('i');
    const end = (L.rank + 1) * RANK_STEP, last = L.points >= LEAGUES.length * RANK_STEPS * RANK_STEP;
    i.style.width = `${last ? 100 : L.points % RANK_STEP}%`; bar.append(i);
    t.append(el('strong', '', rankName(L.rank)), bar, el('small', '', last ? `${L.points} puan` : `${L.points}/${end} puan`));
    head.append(leagueMark(L.rank, true), t);
    out.push(head, el('p', 'sub', `Bu ay ${L.games} şov, ${L.wins} birincilik.`), option('Rakip bul', `Tek başına girersin. ${COMP_MIN} üye toplanınca başlar.`, play, 'main'));
  }
  out.push(option('Lig sıralaması', 'Bu ayın en iyileri.', board), el('h3', '', 'Nasıl işler?'));
  const ul = el('ul', 'rules');
  for (const x of ['Bot yok, haritalar rastgele gelir.', 'Güçlü rakibi geçmek daha çok puan verir, geride kalmak puan düşürür.', 'Şov bitmeden ayrılan son sırada sayılır.',
    `Dönem ${day(monthEnd(Date.now()) - 1)} gecesi biter. En az ${RANK_MONTH_GAMES} şov oynayan, ligine göre ${LEAGUES[0].coins}-${top.coins} coin ve lig plakası alır.`]) ul.append(el('li', '', x));
  out.push(ul);
  return out;
}

/** Kısa süre yazısı: 2 gün 3 saat, 1 saat 5 dk, 4:09. */
export function span(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return d ? `${d} gün ${h} saat` : h ? `${h} saat ${m} dk` : `${m}:${String(s % 60).padStart(2, '0')}`;
}
export const cupState = (c, now) => (now < c.startsAt ? 'soon' : now < c.endsAt && c.state === 'open' ? 'live' : 'over');
export const cupText = (c, now) => ({ soon: `Başlamasına ${span(c.startsAt - now)}`, live: `Bitmesine ${span(c.endsAt - now)}`, over: c.state === 'done' ? 'Bitti, sonuçlar' : 'Sonuçlar hesaplanıyor' })[cupState(c, now)];

export function cupNodes({ data, now, me, join }) {
  const { cup: c, rows, mine } = data, out = [];
  if (!c) return [el('p', 'empty', 'Şu an turnuva yok. Yenisi kurulunca ana ekranda görünür.')];
  const st = cupState(c, now), head = el('div', 'season-head cup-head');
  const time = el('span', '', cupText(c, now)); time.dataset.cup = '1';
  head.append(el('strong', '', c.name), time);
  out.push(head);
  if (st === 'live') {
    if (me) { const b = el('button', 'btn big', 'Katıl'); b.type = 'button'; b.addEventListener('click', join); out.push(b); } else out.push(el('p', 'sub', 'Katılmak için giriş yap.'));
  } else if (st === 'soon') out.push(el('p', 'sub', `${new Date(c.startsAt).toLocaleString('tr', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}, ${Math.round((c.endsAt - c.startsAt) / 60000)} dakika sürecek.`));
  if (rows.length || st !== 'soon') {
    out.push(el('h3', '', `Sıralama${data.players ? `, ${data.players} oyuncu` : ''}`));
    const ol = el('ol', 'rank');
    const line = (r) => {
      const li = el('li', r.me ? 'me' : ''), n = el('span', 'n');
      n.append(el('strong', '', r.nick), el('small', '', '#' + r.tag));
      li.append(el('b', '', String(r.place)), n, el('small', 'lv', `${r.shows} şov`), el('span', 'v', String(r.value)));
      return li;
    };
    ol.append(...rows.map(line));
    if (mine && !rows.some((r) => r.me)) ol.append(line(mine));
    out.push(rows.length ? ol : el('p', 'empty', st === 'live' ? 'Henüz puan alan yok. İlk sen ol.' : 'Bu turnuvada kimse puan almadı.'));
  }
  const p = c.prizes, ul = el('ul', 'rules');
  const coin = (v) => (v ? `${v.toLocaleString('tr')} coin` : '');
  ul.append(el('li', '', `Birinci: ${[coin(p.first), p.item && ITEM[p.item]?.name, `${CUP_PLATE_DAYS} gün şampiyon plakası`].filter(Boolean).join(', ')}`));
  if (p.second) ul.append(el('li', '', `İkinci: ${coin(p.second)}`));
  if (p.third) ul.append(el('li', '', `Üçüncü: ${coin(p.third)}`));
  if (p.join) ul.append(el('li', '', `Puan alan herkes: ${coin(p.join)}`));
  out.push(el('h3', '', 'Ödüller'), ul, el('h3', '', 'Nasıl işler?'));
  const how = el('ul', 'rules');
  for (const x of [`Süre boyunca istediğin kadar şov oyna, en iyi ${c.best} şovun sayılır.`, `Her şov ${COMP_MIN} üyeyle başlar. Bot yok, haritalar rastgele.`, 'Geçtiğin her rakip puan getirir, ilk üçe ek puan var. Yarıda bırakan puan almaz.']) how.append(el('li', '', x));
  out.push(how);
  return out;
}

/** Şov sonu bildirimi: { kind, delta, from, to, points, place, players, quit } ya da { kind: 'cup', score, ... } */
export function compText(r) {
  if (r.kind === 'cup') return r.quit ? 'Şovu bitirmediğin için turnuva puanı almadın' : `Turnuva: +${r.score} puan (${r.place}/${r.players})`;
  const move = r.to > r.from ? `${rankName(r.to)} oldun!` : r.to < r.from ? `${rankName(r.to)} basamağına düştün` : rankName(r.to);
  return `Dereceli: ${r.delta > 0 ? '+' : ''}${r.delta} puan, ${move}${r.quit ? ' (oyunu bıraktın)' : ''}`;
}
