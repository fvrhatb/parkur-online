'use strict';
// İsim süzgeci: küfür ve yetkili taklidi. Kaçış yollarını (4→a, uzatılan harf, araya nokta,
// benzer Kiril harfi) çözmek için isim sadeleştirilir; zararsız kelimeler önce ayıklanır.

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '€': 'e' };
const CYRILLIC = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ѕ: 's' };

// İsmin herhangi bir yerinde geçmesi yeten kökler
const ROOTS = ['siktir', 'sikey', 'sikerim', 'sikis', 'sikik', 'sikim', 'sokam', 'orospu', 'orosbu', 'oruspu', 'pezevenk', 'ibne', 'kahpe', 'kaltak', 'surtuk', 'gavat',
  'yavsak', 'amcik', 'aminako', 'aminaku', 'amkoy', 'dalyarak', 'gotveren', 'gotlek', 'tassak', 'porno', 'penis', 'vajina', 'mastur', 'tecavuz', 'pedofil', 'hitler',
  'fuck', 'fuhrer', 'bitch', 'cunt', 'pussy', 'whore', 'nigger', 'nigga', 'faggot', 'hentai', 'motherf', 'asshole', 'blowjob'];
// Yalnızca tek başına bir kelimeyse sayılanlar
const WORDS = ['sik', 'amk', 'amq', 'aq', 'awk', 'got', 'pic', 'oc', 'pust', 'yarak', 'yarram', 'yaram', 'shit', 'dick', 'cock', 'slut', 'rape', 'anal', 'anus', 'sex', 'seks', 'nazi', 'pedo', 'porn',
  'pkk', 'ypg', 'feto', 'isid', 'daes', 'isis'];
// İçinde kök gibi görünen parça bulunan zararsız kelimeler
const SAFE = ['klasik', 'eksik', 'asik', 'kasik', 'basik', 'bisiklet', 'sikke', 'fizik', 'muzik', 'nigar', 'niger', 'badminton', 'scunthorpe', 'cocktail'];

const RESERVED = ['yonetici', 'moderator', 'kurucu', 'yetkili', 'parkuronline', 'administrator', 'admin'];
const RESERVED_WORDS = ['mod', 'owner', 'sistem', 'system', 'destek', 'support', 'bot', 'sahip'];

const squeeze = (s) => s.replace(/(.)\1+/gu, '$1');
/** Küçük harf, işaretsiz, Latin; rakamlar aynen kalır. */
function fold(name) {
  // "sıkı", "sıkıcı" gibi noktasız ı ile yazılan zararsız kelimeler
  const s = name.normalize('NFC').replace(/sıkı[a-zçğıöşü]*/gu, ' ').replace(/[ıIİ]/g, 'i').toLowerCase();
  return s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[а-яіѕ]/g, (c) => CYRILLIC[c] || c);
}
const strip = (s) => SAFE.reduce((t, w) => t.replaceAll(w, ' '), s);
const roots = (list) => list.map(squeeze);
/** Panelden eklenen yasaklı ve izinli kelimeler. Dört harften kısa yasaklı kelime yalnızca tek başına sayılır. */
let extra = { roots: [], words: new Set(), ok: [] };
const plainWord = (w) => fold(String(w)).replace(/[^a-z]/g, '');
function setWords({ bad = [], ok = [] } = {}) {
  const list = bad.map((w) => squeeze(plainWord(w))).filter(Boolean);
  extra = { roots: list.filter((w) => w.length >= 4), words: new Set(list), ok: ok.map(plainWord).filter(Boolean) };
}
const BAD = roots(ROOTS), BAD_WORDS = new Set(roots(WORDS)), RES = roots(RESERVED), RES_WORDS = new Set(roots(RESERVED_WORDS));

function hits(name, list, words, ok = []) {
  const base = fold(name);
  // Rakamlar hem harf yerine (s1k) hem süs olarak (amk61) kullanılır
  for (const v of [base.replace(/[0134578@$!|€]/g, (c) => LEET[c]), base.replace(/[\d@$!|€]/g, ' ')]) {
    const clean = ok.reduce((t, w) => t.replaceAll(w, ' '), strip(v)), tokens = clean.split(/[^a-z]+/).filter(Boolean).map(squeeze);
    if (tokens.some((t) => words.has(t))) return true;
    // Araya konan nokta ve boşluk atılınca kalan
    const whole = squeeze(clean.replace(/[^a-z]/g, ''));
    if (words.has(whole) && tokens.every((t) => t.length <= 2)) return true;
    if (list.some((r) => tokens.some((t) => t.includes(r)) || whole.includes(r))) return true;
  }
  return false;
}
/** 'bad': küfür, 'reserved': yetkiliyi andırıyor, null: uygun. */
const checkName = (name) => (hits(name, BAD, BAD_WORDS, extra.ok) || hits(name, extra.roots, extra.words, extra.ok) ? 'bad' : hits(name, RES, RES_WORDS) ? 'reserved' : null);

module.exports = { checkName, setWords, plainWord };
