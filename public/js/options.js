// Ayarlar penceresi.
import { prefs, setPref, KEYS, keyOf, keyName } from './prefs.js';
import { el } from './ui.js';
import { drawHints } from './hint.js';
import { app, appNodes } from './masaustu.js';
import { NOTES } from '/shared/sinama.js';

export function optionNodes({ quiet, problem, redraw, voice }) {
  const row = (text, node, cls = '') => { const d = el('label', 'set ' + cls); d.append(el('span', '', text), node); return d; };
  const slider = (name, text, min, max, step, show) => {
    const i = el('input'), v = el('output', '', show(prefs[name])), d = row(text, i);
    i.type = 'range'; Object.assign(i, { min, max, step, value: prefs[name] });
    i.addEventListener('input', () => { setPref(name, Number(i.value)); v.textContent = show(prefs[name]); });
    d.append(v);
    return d;
  };
  const check = (name, text, small, fn = (v) => setPref(name, v)) => {
    const i = el('input'), d = el('label', 'incog'), t = el('span');
    i.type = 'checkbox'; i.checked = prefs[name];
    t.append(el('strong', '', text), el('small', '', small));
    i.addEventListener('change', () => fn(i.checked));
    d.append(i, t);
    return d;
  };
  const pct = (v) => `%${Math.round(v * 100)}`, touch = document.body.dataset.touch;
  const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Görüntü kalitesi');
  for (const [v, t] of [['auto', 'Otomatik'], ['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek'], ...(app ? [['ultra', 'Ultra']] : [])]) {
    const b = el('button', v === prefs.quality ? 'on' : '', t); b.type = 'button'; b.setAttribute('aria-pressed', v === prefs.quality);
    b.addEventListener('click', () => { setPref('quality', v); redraw(); });
    seg.append(b);
  }
  const out = [
    el('h3', '', 'Ses'), slider('music', 'Müzik', 0, 1, 0.05, pct), slider('sfx', 'Efektler', 0, 1, 0.05, pct),
    check('voices', 'Karakter sesleri', 'Zıplayan, çarpan ve düşen karakterler ses çıkarır.'),
    check('crowd', 'Seyirci', 'Bitirene alkış, taca tezahürat.'),
    check('hello', 'Girdiğimi arkadaşlarıma haber ver', 'Oyunu açınca, Windows uygulaması olan arkadaşlarının masaüstünde kısa bir haber çıkar.'),
    ...(voice?.({ row, slider, check, redraw }) || []),
    el('h3', '', 'Kontrol'), slider('sens', 'Bakış hızı', 0.3, 3, 0.1, (v) => v.toFixed(1).replace('.', ',')),
    check('invert', 'Ters bakış', 'Yukarı çekince aşağı bakar.'),
    el('h3', '', 'Görüntü'), seg,
    el('p', 'sub', prefs.quality === 'ultra' ? 'Güçlü ekran kartı ister. Oyun ağırlaşırsa Yüksek\'e dön.' : prefs.quality === 'auto' && app && prefs.best ? `Sistem testi bu bilgisayar için ${NOTES[prefs.best].name} görüntüyü seçti. Oyun ağırlaşırsa kendiliğinden sadeleşir.` : prefs.quality === 'auto' ? 'Oyun takılırsa gölge ve efektler azalır, görüntü net kalır.' : 'Seçtiğin kalite sabit kalır.'),
    check('shake', 'Ekran sarsıntısı ve titreşim', 'Çarpınca ekran ya da telefon titrer.'),
    check('replay', 'Tur sonunda tekrar', 'En iyi anın birkaç saniye ağır çekim oynar.'),
    check('quiet', 'İfadeleri gizle', 'Diğer oyuncuların ifade ve mesajları görünmez.', quiet),
  ];
  out.push(...appNodes({ row, redraw }));
  const bug = el('button', 'btn small', 'Sorun bildir'); bug.type = 'button'; bug.addEventListener('click', problem);
  if (touch) { out.push(bug); return out; }
  out.push(el('h3', '', 'Tuşlar'));
  const grid = el('div', 'keygrid');
  for (const [act, [name]] of Object.entries(KEYS)) {
    const b = el('button', 'keybtn', keyName(keyOf(act))); b.type = 'button';
    b.setAttribute('aria-label', `${name} tuşunu değiştir, şu an ${keyName(keyOf(act))}`);
    b.addEventListener('click', () => {
      b.textContent = 'Tuşa bas'; b.classList.add('wait');
      const stop = (ev) => { if (ev && [1, 3, 4].includes(ev.button)) return; removeEventListener('keydown', get, true); removeEventListener('pointerdown', stop, true); redraw(); };
      const get = (e) => {
        e.preventDefault(); e.stopImmediatePropagation();
        if (e.code !== 'Escape' && !/^(Meta|F\d|Tab)/.test(e.code) && e.code) {
          // Tuş başka eylemdeyse ikisi yer değiştirir
          const keys = { ...prefs.keys }, other = Object.keys(KEYS).find((a) => a !== act && keyOf(a) === e.code);
          if (other) keys[other] = keyOf(act);
          keys[act] = e.code;
          setPref('keys', keys); drawHints();
        }
        stop();
      };
      addEventListener('keydown', get, true); setTimeout(() => addEventListener('pointerdown', stop, true));
    });
    grid.append(row(name, b));
  }
  const reset = el('button', 'btn small', 'Tuşları sıfırla'); reset.type = 'button';
  reset.addEventListener('click', () => { setPref('keys', {}); drawHints(); redraw(); });
  out.push(grid, reset, el('p', 'sub', 'Ortak kutlamalar B, yetkili ifadeleri X, gösteri G ile açılır. Xbox ve PlayStation kolu takınca kendiliğinden çalışır.'), bug);
  return out;
}
