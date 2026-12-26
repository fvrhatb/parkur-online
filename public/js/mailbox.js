// Posta kutusu: mektuplar, hediyeler ve promosyon kodu.
import { ITEM } from '/shared/cosmetics.js';
import { el } from './ui.js';

const btn = (text, cls, fn) => { const b = el('button', 'btn small ' + (cls || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };

/** P: Panels. Mektup listesi ve kod alanı. */
export async function mailNodes(P) {
  const { account } = P, list = await account.api('GET', '/mail');
  account.me.mail = list.filter((m) => !m.claimed && (m.coins || m.item)).length;   // açılınca hepsi okunmuş sayılır
  P.card();
  const take = async (path, body) => {
    const r = await account.api('POST', path, body);
    account.take(r.me); account.onChange(false);
    const g = r.got, parts = [g.coins && `${g.coins.toLocaleString('tr')} coin`, g.item && !g.had && ITEM[g.item]?.name].filter(Boolean);
    P.sound('enter');
    P.toast(parts.length ? `Aldın: ${parts.join(' ve ')}` : 'Bu parça sende zaten vardı');
  };
  const cards = list.map((m) => {
    const li = el('li', 'letter' + (m.read ? '' : ' new')), head = el('header'), gift = m.coins || m.item;
    head.append(el('strong', '', m.title), el('small', '', new Date(m.at).toLocaleDateString('tr', { day: 'numeric', month: 'long' })));
    li.append(head, el('p', '', m.body));
    if (gift) {
      const row = el('div', 'gift'), what = el('div', 'what');
      if (m.item) { const img = el('img', ITEM[m.item]?.slot === 'plate' ? 'wide' : ''); img.alt = ''; P.pic(img, m.item); what.append(img); }
      what.append(el('strong', '', [m.coins && `${m.coins.toLocaleString('tr')} coin`, m.item && ITEM[m.item]?.name].filter(Boolean).join(' + ')));
      row.append(what);
      if (m.claimed) row.append(el('span', 'state', 'Alındı'));
      else { const b = btn('Al', 'buy', () => { b.disabled = true; P.run(() => take('/mail/claim', { id: m.id })).then((ok) => { if (!ok) { b.disabled = false; P.render(); } }); }); row.append(b); }
      li.append(row);
    }
    const foot = el('footer');
    if (gift && !m.claimed) foot.append(el('small', '', `Son gün ${new Date(m.until).toLocaleDateString('tr', { day: 'numeric', month: 'long' })}`));
    else { const x = el('button', 'link', 'Sil'); x.type = 'button'; x.setAttribute('aria-label', `${m.title} mektubunu sil`); x.addEventListener('click', () => P.run(() => account.act('/mail/hide', { id: m.id }))); foot.append(x); }
    li.append(foot);
    return li;
  });
  const ul = el('ul', 'letters'); ul.append(...cards);
  const f = el('form', 'row code'), i = el('input'), go = el('button', 'btn', 'Kullan');
  i.type = 'text'; i.maxLength = 20; i.minLength = 4; i.required = true; i.autocomplete = 'off'; i.spellcheck = false; i.placeholder = 'Promosyon kodu'; i.setAttribute('aria-label', 'Promosyon kodu');
  f.append(i, go);
  f.addEventListener('submit', async (e) => { e.preventDefault(); go.disabled = true; await P.run(() => take('/code', { code: i.value })); go.disabled = false; });
  return [f, cards.length ? ul : el('p', 'empty', 'Kutun boş. Sana gelen mektup ve hediyeler burada durur.')];
}
