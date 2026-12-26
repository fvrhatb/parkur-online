'use strict';
// Panelden değişen oyun ayarları. Etkin ayarlar S.cfg içindedir; her değişiklikte
// yeni nesne konur, böylece süren tur kendi başlangıç ayarını tutabilir.
const { UserError } = require('./db');
const { setWords, plainWord } = require('./names');

const int = (v, min, max, what) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new UserError(`${what} ${min} ile ${max} arasında tam sayı olmalı.`);
  return v;
};
const obj = (v) => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new UserError('Geçersiz ayar.'); return v; };

function validators(S) {
  const def = S.defaultConfig();
  const numbers = (group, max, min, label) => (v) => {
    obj(v);
    return Object.fromEntries(Object.keys(def[group]).map((k) => [k, int(v[k], min, max, label(k))]));
  };
  /** Bitiş zamanı: gelecekte ve en çok `days` gün sonra. Kayıttan okurken geçmiş zaman hata değildir. */
  const ends = (v, now, days, what, loading) => {
    const until = Math.round(Number(v) || 0);
    if (!loading && !(until > now && until <= now + days * 86400e3)) throw new UserError(`${what} bitişi gelecekte ve en fazla ${days} gün sonra olmalı.`);
    return until;
  };
  const subset = (ids) => (v) => {
    if (!Array.isArray(v) || v.some((x) => !ids.includes(x))) throw new UserError('Geçersiz ayar.');
    return [...new Set(v)];
  };
  const sold = subset(Object.keys(def.prices));
  return {
    points: numbers('points', 1000, 0, () => 'Sezon puanı'),
    season: (v, now) => {
      const { id } = obj(v), until = Number(v.until);
      if (!id) return { id: '', until: 0 };
      if (!S.seasonOf(id)) throw new UserError('Böyle bir sezon yok.');
      if (!(until > now && until <= now + 120 * 86400e3)) throw new UserError('Sezon bitişi gelecekte ve en fazla 120 gün sonra olmalı.');
      return { id, until: Math.round(until) };
    },
    race: numbers('race', 5000, 0, () => 'Yarış coini'),
    quests: numbers('quests', 5000, 0, () => 'Görev ödülü'),
    prices: numbers('prices', 1000000, 1, (k) => S.ITEM[k].name + ' fiyatı'),
    hidden: subset(Object.keys(def.prices)),
    mapsOff: (v) => {
      const off = subset(S.MAPS.map((m) => m.id))(v);
      for (const [kind, t] of [['race', 'yarış'], ['final', 'final']]) if (S.MAPS.every((m) => m.kind !== kind || off.includes(m.id))) throw new UserError(`En az bir ${t} haritası açık kalmalı.`);
      return off;
    },
    twists: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on, off: subset(Object.keys(S.TWISTS))(v.off ?? []) }; },
    mapRate: (v) => {
      for (const [k, r] of Object.entries(obj(v))) if (!S.MAPS.some((m) => m.id === k) || !['low', 'normal', 'high'].includes(r)) throw new UserError('Geçersiz ayar.');
      return Object.fromEntries(Object.entries(v).filter(([, r]) => r !== 'normal'));
    },
    rules: (v) => ({ bots: int(obj(v).bots, 0, 60, 'Bot sınırı'), raceSec: int(v.raceSec, 60, 240, 'Tur süresi (saniye)') }),
    pins: (v, now, loading) => {
      const items = sold(obj(v).items);
      if (!items.length) return { items: [], until: 0 };
      if (items.length > S.SHOWCASE_N) throw new UserError(`Vitrine en çok ${S.SHOWCASE_N} parça sabitlenir.`);
      if (items.some((i) => S.ITEM[i].tintOf)) throw new UserError('Renk seçenekleri vitrine konmaz.');
      return { items, until: ends(v.until, now, 60, 'Vitrin', loading) };
    },
    sale: (v, now, loading) => {
      if (!obj(v).pct) return { pct: 0, items: [], until: 0 };
      return { pct: int(v.pct, 5, 80, 'İndirim'), items: sold(v.items ?? []), until: ends(v.until, now, 30, 'İndirim', loading) };
    },
    clubs: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    voice: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    yard: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    weekly: (v) => { if (typeof obj(v).on !== 'boolean' || !(v.pick === '' || S.RULE_IDS.includes(v.pick))) throw new UserError('Geçersiz ayar.'); return { on: v.on, pick: v.pick }; },
    hide: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    boss: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    night: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    squads: (v) => { if (typeof obj(v).duo !== 'boolean' || typeof v.quad !== 'boolean') throw new UserError('Geçersiz ayar.'); return { duo: v.duo, quad: v.quad }; },
    ranked: (v) => { if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.'); return { on: v.on }; },
    maintenance: (v, now, loading) => {
      if (typeof obj(v).on !== 'boolean') throw new UserError('Geçersiz ayar.');
      return { on: v.on, text: String(v.text || '').replace(/\p{C}/gu, '').trim().slice(0, 160), until: v.on && v.until ? ends(v.until, now, 2, 'Bakım', loading) : 0 };
    },
    news: (v, now) => {
      const text = String(obj(v).text || '').replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200), until = Number(v.until) || 0;
      if (!text) return { text: '', until: 0 };
      if (!(until > now && until <= now + 90 * 86400e3)) throw new UserError('Haberin bitişi gelecekte ve en fazla 90 gün sonra olmalı.');
      return { text, until: Math.round(until) };
    },
    app: (v) => { if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(obj(v).min)) throw new UserError('Sürüm 1.0.0 biçiminde olmalı.'); return { min: v.min }; },
    whatsnew: (v, now, loading) => {
      const title = String(obj(v).title || '').replace(/\p{C}/gu, ' ').trim().slice(0, 60), text = String(v.text || '').split('\n').map((l) => l.replace(/\p{C}/gu, ' ').trim()).filter(Boolean).slice(0, 12).join('\n').slice(0, 900);
      if (!title && !text) return { id: 0, title: '', text: '' };
      if (!title || !text) throw new UserError('Başlık ve en az bir madde yaz.');
      return { id: loading ? Number(v.id) || 0 : now, title, text };
    },
    words: (v) => {
      const list = (a) => {
        if (!Array.isArray(a) || a.length > 200) throw new UserError('Bir listede en çok 200 kelime olabilir.');
        return [...new Set(a.map((w) => { const t = String(w).trim().toLocaleLowerCase('tr'), p = plainWord(t); if (p.length < 3 || t.length > 20) throw new UserError(`"${t.slice(0, 20)}" 3 ile 20 harf arasında olmalı.`); return t; }))];
      };
      const bad = list(obj(v).bad), ok = list(v.ok), both = bad.find((w) => ok.includes(w));
      if (both) throw new UserError(`"${both}" iki listede birden olamaz.`);
      return { bad, ok };
    },
    event: (v, now) => {
      const until = Number(obj(v).until);
      if (until !== 0 && !(until > now && until <= now + 30 * 86400e3)) throw new UserError('Etkinlik bitişi gelecekte ve en fazla 30 gün sonra olmalı.');
      return { until: Math.round(until) };
    },
  };
}

const S_ID = (v) => (typeof v === 'string' ? v : '');

class Settings {
  constructor({ db, S, now = Date.now }) {
    Object.assign(this, { db, S, now, checks: validators(S) });
    S.cfg = S.defaultConfig();
  }
  async load() {
    const cfg = this.S.defaultConfig();
    for (const r of await this.db.q('SELECT name, value FROM settings')) {
      if (!Object.hasOwn(cfg, r.name)) continue;
      try {
        const v = JSON.parse(r.value);
        // Sonradan eklenen parça ve görevlerde varsayılan geçerli kalsın
        const merged = Array.isArray(v) ? v : { ...cfg[r.name], ...v };
        cfg[r.name] = r.name === 'season' ? { id: S_ID(v.id), until: Number(v.until) || 0 } : r.name === 'news' ? { text: S_ID(v.text), until: Number(v.until) || 0 } : r.name === 'event' ? { until: Number(v.until) || 0 } : this.checks[r.name](merged, this.now(), true);
      } catch (e) { console.error('[ayar] okunamadı, varsayılan kullanılıyor:', r.name, e.message); }
    }
    this.S.cfg = cfg;
    setWords(cfg.words);
  }
  /** Denetler ve verilen işlem içinde yazar. Commit'ten sonra apply() çağrılmalı. */
  async write(q, name, value, actorId) {
    if (typeof name !== 'string' || !Object.hasOwn(this.checks, name)) throw new UserError('Bilinmeyen ayar.');
    const next = this.checks[name](value, this.now());
    await q('REPLACE INTO settings VALUES (?, ?, ?, ?)', [name, JSON.stringify(next), actorId, new Date(this.now())]);
    return { before: this.S.cfg[name], after: next };
  }
  apply(name, value) { this.S.cfg = { ...this.S.cfg, [name]: value }; if (name === 'words') setWords(value); }
  /** Herkesin görebileceği kısım. */
  view() {
    const { prices, hidden, event, maintenance, season, points, ranked, clubs, squads, weekly, hide, boss, night, mapsOff, news, pins, sale, app, whatsnew } = this.S.cfg, now = this.now();
    return { app, whatsnew: whatsnew.id ? whatsnew : null, pins: pins.until > now ? pins : { items: [], until: 0 }, sale: sale.until > now ? sale : { pct: 0, items: [], until: 0 }, prices, hidden, event, maintenance, points, ranked, clubs, squads, weekly, hide, boss, night, mapsOff, news: news.until > this.now() ? news : { text: '', until: 0 }, season: season.until > this.now() ? season : { id: '', until: 0 } };
  }
}
module.exports = { Settings };
