// Kulüp penceresi: arama, kurma, üyeler, haftalık hedef ve sıralama. Sohbet yoktur.
import { COLORS } from '/shared/constants.js';
import { CLUB, CLUB_ICONS, CLUB_MODES, CLUB_ROLES, CLUB_STEPS } from '/shared/clubs.js';
import { el } from './ui.js';

const ICON = {
  star: ['Yıldız', '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17l-5.4 3 1.1-6.1-4.5-4.3 6.1-.8z"/>'],
  crown: ['Taç', '<path d="M3.5 8l4.4 3.4L12 4.5l4.1 6.9L20.5 8l-1.7 11H5.2z"/>'],
  bolt: ['Şimşek', '<path d="M13.5 2.5L5 13.6h5.4L9 21.5l9-11.6h-5.6z"/>'],
  heart: ['Kalp', '<path d="M12 20.5C5 15.6 3 12.3 3 8.9 3 6.2 5 4.3 7.5 4.300c1.9 0 3.5 1 4.5 2.7 1-1.7 2.6-2.7 4.5-2.700C19 4.3 21 6.2 21 8.900c0 3.4-2 6.7-9 11.600z"/>'],
  shield: ['Kalkan', '<path d="M12 2.800l8 2.700v6c0 5-3.2 8.2-8 9.9-4.8-1.7-8-4.9-8-9.900v-6z"/>'],
  flame: ['Alev', '<path d="M12.5 2.500c.6 3.6 5.9 6 5.9 11.500a6.4 6.4 0 0 1-12.8 0c0-2.7 1.5-4.3 2.5-6 .7 1 1.2 1.9 2 2.3.3-2.8.7-5.5 2.4-7.800z"/>'],
  moon: ['Ay', '<path d="M15.5 3.500a9 9 0 1 0 5 12.500A8 8 0 0 1 15.5 3.500z"/>'],
  gem: ['Elmas', '<path d="M7 4h10l4 5.500L12 21 3 9.500z"/>'],
  paw: ['Pati', '<ellipse cx="12" cy="16" rx="5.2" ry="4.4"/><circle cx="5.5" cy="10.5" r="2.3"/><circle cx="9.5" cy="6.5" r="2.4"/><circle cx="14.5" cy="6.5" r="2.4"/><circle cx="18.5" cy="10.5" r="2.3"/>'],
  wave: ['Dalga', '<path d="M2.5 18.500C4 10 8 5 13.5 5c4 0 6.5 2.6 6.5 5.6 0 2.5-1.8 4-3.7 4-1.7 0-2.9-1.2-2.9-2.6 0-.8.4-1.4.9-1.8-2.3.2-4 2-4 4.5 0 1.7 1 3 2.7 3.800z"/>'],
};
const button = (text, cls, fn) => { const b = el('button', 'btn small ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };
/** Kulüp amblemi: kulübün renginde kare içinde simge. */
export function emblem(c, big = false) {
  const s = el('span', 'emblem' + (big ? ' big' : ''));
  s.style.background = COLORS[c.color]; s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<svg viewBox="0 0 24 24">${(ICON[c.icon] || ICON.star)[1]}</svg>`;
  return s;
}
const title = (c) => { const n = el('span', 'n'); n.append(el('strong', '', c.name), el('small', '', ` [${c.tag}]`)); return n; };
const turns = (n) => `${n} tur`;

export class ClubPage {
  /** p: Panels. */
  constructor(p) { this.p = p; this.home(); }
  home() { this.view = { at: 'home' }; }
  api(method, path, body) { return this.p.account.api(method, '/club' + path, body); }
  go(view) { this.view = view; this.p.render(); }
  /** İşlemi yapar; üye bilgisi yenilenince pencere kendiliğinden yeniden çizilir. */
  async act(path, body, msg) {
    const done = await this.p.run(() => this.api('POST', '/' + path, body), msg);
    if (done) { if (this.view.at !== 'home') this.home(); await this.p.account.refresh().catch(() => {}); this.p.render(); }
    return done;
  }
  /** İlk basışta sorar, ikincide yapar. */
  sure(text, fn, ask = 'Emin misin?') { const b = button(text, '', () => { if (b.dataset.sure) fn(); else { b.dataset.sure = '1'; b.textContent = ask; } }); return b; }
  back() { return button('‹ Geri', 'back', () => { this.home(); this.p.render(); }); }

  /** Satır: amblem, ad, alt bilgi; basınca kulübün sayfası açılır. */
  line(c, sub, right = [], place = null) {
    const li = el('li', 'club' + (c.me ? ' me' : '')), b = el('button', 'open'), t = el('span', 'txt');
    b.type = 'button'; t.append(title(c), el('small', '', sub));
    b.append(...(place ? [el('b', '', String(place))] : []), emblem(c), t);
    b.addEventListener('click', () => this.go({ at: 'info', id: c.id }));
    li.append(b, ...right);
    return li;
  }
  list(rows) { const ul = el('ul', 'people clubs'); ul.append(...rows); return ul; }

  async draw() {
    if (this.view.at === 'info') return this.info(this.view.id);
    if (this.view.at === 'top') return this.top();
    if (this.view.at === 'make') return this.form(null);
    const d = await this.api('GET', '');
    if (this.view.at === 'edit' && d.club) return this.form(d.club);
    return d.club ? this.mine(d) : this.none(d);
  }

  // ---- Kulübü olmayan ----
  async none(d) {
    const out = [], { me } = this.p.account, q = this.query || '';
    const found = await this.api('GET', '/search?q=' + encodeURIComponent(q));
    if (d.invites.length) out.push(el('h3', '', 'Davetlerin'), this.list(d.invites.map((c) => this.line(c, `${c.members}/${CLUB.MAX} üye`, [button('Katıl', 'buy', () => this.act('join', { id: c.id }, `${c.name} kulübüne katıldın`)), button('Sil', '', () => this.act('decline', { id: c.id }))]))));
    const why = me.level < CLUB.LEVEL ? `Kendi kulübünü ${CLUB.LEVEL}. seviyede kurabilirsin.` : me.coins < CLUB.COST ? `Kulüp kurmak ${CLUB.COST} coin. ${CLUB.COST - me.coins} coin daha gerekiyor.` : '';
    const make = button(`Kulüp kur (${CLUB.COST} coin)`, 'buy', () => this.go({ at: 'make' })); make.disabled = !!why;
    const intro = el('p', 'sub', `Kulüptekilerin geçtiği turlar toplanır; haftalık hedefe ulaşınca 5 tur geçen herkes ${CLUB_STEPS.map((s) => s.coins).join(', ')} coin alır.${why ? ' ' + why : ''}`);
    const tools = el('div', 'club-tools'); tools.append(make, button('Kulüp sıralaması', '', () => this.go({ at: 'top' })));
    out.push(intro, tools);
    const f = el('form', 'row'), i = el('input');
    i.type = 'text'; i.enterKeyHint = 'search'; i.maxLength = CLUB.NAME_MAX; i.value = q; i.placeholder = 'Kulüp adı ya da kısaltması'; i.setAttribute('aria-label', 'Kulüp ara'); i.autocomplete = 'off';
    f.append(i, el('button', 'btn', 'Ara'));
    f.addEventListener('submit', (e) => { e.preventDefault(); this.query = i.value.trim(); this.p.render(); });
    out.push(f, el('h3', '', q ? 'Bulunanlar' : 'Önerilenler'));
    const asked = new Set(d.asks.map((c) => c.id));
    out.push(found.rows.length ? this.list(found.rows.map((c) => this.line(c, `${c.members}/${CLUB.MAX} üye, bu hafta ${turns(c.total)}`, [this.joinButton(c, asked.has(c.id))]))) : el('p', 'empty', q ? 'Bu adda kulüp yok.' : 'Henüz kulüp yok. İlkini sen kur.'));
    return out;
  }
  joinButton(c, asked) {
    if (asked) return button('İsteği geri al', '', () => this.act('decline', { id: c.id }));
    const full = c.members >= CLUB.MAX, b = button(full ? 'Dolu' : { open: 'Katıl', ask: 'İstek gönder', invite: 'Davetle' }[c.mode], full || c.mode === 'invite' ? '' : 'buy', () => { b.disabled = true; this.act('join', { id: c.id }, c.mode === 'open' ? `${c.name} kulübüne katıldın` : 'İsteğin iletildi').then((ok) => { b.disabled = ok; }); });
    b.disabled = full || c.mode === 'invite';
    return b;
  }

  // ---- Kurma ve düzenleme ----
  form(c) {
    const D = (c ? this.view : this).draft ||= c ? { icon: c.icon, color: c.color, mode: c.mode } : { name: '', tag: '', icon: CLUB_ICONS[0], color: 5, mode: 'open' };
    const f = el('form', 'club-form'), show = el('div', 'club-head'), text = el('div');
    const paint = () => { text.replaceChildren(el('strong', '', c?.name || D.name || 'Kulübün'), el('span', '', `[${c?.tag || D.tag.toLocaleUpperCase('tr') || 'KISA'}]`)); show.replaceChildren(emblem(D, true), text); };
    f.append(show);
    if (!c) for (const [k, label, min, max] of [['name', 'Kulüp adı', CLUB.NAME_MIN, CLUB.NAME_MAX], ['tag', `Kısaltma (${CLUB.TAG_MIN}-${CLUB.TAG_MAX} harf, adının önünde görünür)`, CLUB.TAG_MIN, CLUB.TAG_MAX]]) {
      const l = el('label', 'field', label), i = el('input');
      i.type = 'text'; i.required = true; i.minLength = min; i.maxLength = max; i.value = D[k]; i.autocomplete = 'off';
      i.addEventListener('input', () => { D[k] = i.value; paint(); });
      l.append(i); f.append(l);
    }
    const choose = (label, cls, list, key, make) => {
      const g = el('div', 'choose ' + cls); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label);
      list.forEach((v) => { const b = make(v); b.type = 'button'; b.setAttribute('aria-pressed', D[key] === v); b.addEventListener('click', () => { D[key] = v; [...g.children].forEach((x) => x.setAttribute('aria-pressed', x === b)); paint(); icons(); }); g.append(b); });
      f.append(el('h3', '', label), g);
      return g;
    };
    const icons = () => ig && [...ig.children].forEach((b, i) => b.replaceChildren(emblem({ icon: CLUB_ICONS[i], color: D.color })));
    const ig = choose('Simge', 'icons', CLUB_ICONS, 'icon', (v) => { const b = el('button'); b.append(emblem({ icon: v, color: D.color })); b.setAttribute('aria-label', ICON[v][0]); return b; });
    choose('Renk', 'colors', COLORS.map((x, i) => i), 'color', (v) => { const b = el('button'); b.style.background = COLORS[v]; b.setAttribute('aria-label', `Renk ${v + 1}`); return b; });
    choose('Kimler girebilir?', 'modes', Object.keys(CLUB_MODES), 'mode', (v) => el('button', 'tab', CLUB_MODES[v]));
    const go = el('button', 'btn', c ? 'Kaydet' : `Kulübü kur (${CLUB.COST} coin)`), foot = el('div', 'club-tools');
    foot.append(go, this.back()); f.append(foot); paint();
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); go.disabled = true;
      if (await this.act(c ? 'edit' : 'create', { ...D }, c ? 'Kaydedildi' : 'Kulübün kuruldu')) this.draft = null; else go.disabled = false;
    });
    return [f];
  }

  // ---- Kulübüm ----
  goal(w) {
    const box = el('div', 'club-goal'), next = w.goals.find((g) => g.goal > w.total), last = w.goals.at(-1).goal, bar = el('div', 'bar'), i = el('i'), marks = el('div', 'marks');
    i.style.width = `${Math.min(100, (w.total / last) * 100)}%`; bar.append(i);
    for (const g of w.goals) { const m = el('span', w.total >= g.goal ? 'got' : ''); m.style.left = `${(g.goal / last) * 100}%`; m.append(el('b', '', `${g.coins} coin`), el('small', '', turns(g.goal))); marks.append(m); }
    box.append(el('strong', '', next ? `Haftalık hedef: ${w.total}/${next.goal} tur` : `Haftalık hedef tamam: ${turns(w.total)}`), bar, marks);
    const left = CLUB.MIN_ROUNDS - w.mine;
    box.append(el('p', 'sub', `Sen ${turns(w.mine)} geçtin. ${left > 0 ? `Ödül almak için ${left} tur daha geç.` : 'Kulüp basamağa ulaşınca ödülün gelir.'} Botlu turlar sayılmaz, hafta pazartesi 00.00'da yenilenir.`));
    return box;
  }
  async mine({ club: c, week, asks, invited }) {
    const { p } = this, lead = c.role === 'lead', staff = c.role !== 'member', out = [], head = el('div', 'club-head'), t = el('div');
    t.append(el('strong', '', c.name), el('span', '', `[${c.tag}] ${c.members.length}/${CLUB.MAX} üye, ${CLUB_MODES[c.mode].toLocaleLowerCase('tr')}`));
    head.append(emblem(c, true), t); out.push(head, this.goal(week));
    if (asks.length) out.push(el('h3', '', 'Katılmak isteyenler'), this.list(asks.map((u) => this.person(u, `Sv ${u.level}`, [button('Kabul et', 'buy', () => this.act('answer', { user: u.id, ok: true }, `${u.nick} kulübe katıldı`)), button('Sil', '', () => this.act('answer', { user: u.id, ok: false }))]))));
    out.push(el('h3', '', 'Üyeler'));
    const S = { online: 'Çevrimiçi', playing: 'Oyunda', offline: 'Çevrimdışı' };
    out.push(this.list(c.members.map((m) => {
      const right = [], under = lead ? !m.me : c.role === 'vice' && m.role === 'member' && !m.me;
      if (!m.me && m.status !== 'offline') {
        const g = p.group?.members.some((x) => x.id === m.id), b = button(g ? 'Grupta' : 'Gruba al', '', async () => { b.disabled = true; const r = await p.net.request('partyAdd', m.id); p.toast(r.error || 'Grup daveti gönderildi'); });
        b.disabled = !!g; right.push(b);
      }
      const li = this.person(m, `${m.role === 'member' ? '' : CLUB_ROLES[m.role] + ', '}${turns(m.rounds)}, ${S[m.status].toLocaleLowerCase('tr')}`, right, m.status + (m.me ? ' me' : ''));
      if (under) {
        const opts = el('div', 'opts'); opts.hidden = this.openRow !== m.id;
        if (lead) opts.append(button(m.role === 'vice' ? 'Yardımcılığı al' : 'Yardımcı yap', '', () => this.act('role', { user: m.id, role: m.role === 'vice' ? 'member' : 'vice' }, 'Rolü değişti')), this.sure('Başkanlığı devret', () => this.act('role', { user: m.id, role: 'lead' }, `Yeni başkan ${m.nick}`)));
        opts.append(this.sure('Çıkar', () => this.act('kick', { user: m.id }, `${m.nick} çıkarıldı`)));
        const more = button('⋯', '', () => { opts.hidden = !opts.hidden; this.openRow = opts.hidden ? null : m.id; more.setAttribute('aria-expanded', !opts.hidden); });
        more.setAttribute('aria-label', `${m.nick} için seçenekler`); more.setAttribute('aria-expanded', !opts.hidden);
        li.append(more, opts);
      }
      return li;
    })));
    if (staff && c.members.length < CLUB.MAX) {
      const f = el('form', 'row'), i = el('input');
      i.type = 'text'; i.required = true; i.placeholder = 'Takma ad#1234'; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Davet edilecek oyuncu');
      f.append(i, el('button', 'btn', 'Davet et')); f.addEventListener('submit', (e) => { e.preventDefault(); this.act('invite', { tag: i.value }, 'Davet gönderildi'); });
      out.push(el('h3', '', 'Davet et'), f);
      const seen = new Set([...c.members, ...invited, ...asks].map((x) => x.id)), free = await p.account.api('GET', '/friends').then((d) => d.friends.filter((x) => !seen.has(x.id)).slice(0, 12), () => []);
      if (free.length) { const box = el('div', 'club-tools'); box.append(...free.map((x) => button('+ ' + x.nick, '', () => this.act('invite', { user: x.id }, 'Davet gönderildi')))); out.push(el('p', 'sub', 'Arkadaşlarından:'), box); }
    }
    if (invited.length) out.push(el('h3', '', 'Bekleyen davetler'), this.list(invited.map((u) => this.person(u, `Sv ${u.level}`, [button('Geri al', '', () => this.act('uninvite', { user: u.id }))]))));
    const foot = el('div', 'club-tools end');
    foot.append(button('Kulüp sıralaması', '', () => this.go({ at: 'top' })));
    if (lead) foot.append(button('Kulübü düzenle', '', () => this.go({ at: 'edit' })));
    foot.append(this.sure('Kulüpten ayrıl', () => this.act('leave', {}, 'Kulüpten ayrıldın'), c.members.length === 1 ? 'Kulüp silinir, emin misin?' : 'Emin misin?'));
    out.push(foot);
    return out;
  }
  person(u, sub, right, cls = '') {
    const li = el('li', cls), t = el('span', 'txt'), n = el('span', 'n');
    n.append(el('strong', '', u.nick), el('small', '', '#' + u.tag)); t.append(n, el('small', 'st', sub)); li.append(t, ...right);
    return li;
  }

  // ---- Başka kulüp ve sıralama ----
  async info(id) {
    const c = await this.api('GET', '/' + id), mine = this.p.account.me.club, head = el('div', 'club-head'), t = el('div');
    t.append(el('strong', '', c.name), el('span', '', `[${c.tag}] ${c.members.length}/${CLUB.MAX} üye, bu hafta ${turns(c.total)}`)); head.append(emblem(c, true), t);
    const foot = el('div', 'club-tools end');
    if (!mine) foot.append(this.joinButton({ ...c, members: c.members.length }, false));
    foot.append(this.back());
    if (mine?.id !== c.id) foot.append(this.sure('Adını bildir', () => this.p.run(() => this.api('POST', '/report', { id }), 'Teşekkürler, bildirimin iletildi'), 'Uygunsuz mu? Bildir'));
    return [head, this.list(c.members.map((m) => this.person(m, `${m.role === 'member' ? '' : CLUB_ROLES[m.role] + ', '}Sv ${m.level}, ${turns(m.rounds)}`, []))), foot];
  }
  async top() {
    const d = await this.api('GET', '/top'), out = [this.back()], ol = el('ol', 'people clubs');
    d.rows.forEach((c, i) => ol.append(this.line({ ...c, me: c.id === d.mine }, `${c.members} üye`, [el('span', 'v', turns(c.total))], i + 1)));
    out.push(d.rows.length ? ol : el('p', 'empty', 'Bu hafta henüz tur geçen kulüp yok.'));
    if (d.mine && !d.rows.some((c) => c.id === d.mine)) out.push(el('p', 'sub', d.place ? `Kulübün ${d.place}. sırada: ${turns(d.total)}` : 'Kulübün bu hafta henüz tur geçmedi.'));
    out.push(el('p', 'sub', `Her üyenin haftada ilk ${CLUB.ROUND_CAP} turu sayılır. Sıralama pazartesi 00.00'da sıfırlanır.`));
    return out;
  }
}
