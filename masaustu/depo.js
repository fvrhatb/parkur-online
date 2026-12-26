'use strict';
// Uygulamanın kendi ayarları: %APPDATA%/Parkur Online/uygulama.json
const fs = require('fs');
const path = require('path');

const DEF = { mode: 'window', screen: '', bounds: null, max: false, tray: false, fps: 0, meter: false, motion: 'on', clips: false, discord: true, dost: false, dostBoy: 'm', dostX: null, dostSus: 0, clipFiles: [] };
/** Sayfanın değiştirebildikleri ve izin verilen değerler. */
const OK = {
  mode: (v) => ['window', 'full'].includes(v), screen: (v) => typeof v === 'string' && v.length < 40, fps: (v) => [-1, 0, 30, 60, 120].includes(v),
  dostBoy: (v) => ['s', 'm', 'l'].includes(v), motion: (v) => ['auto', 'on', 'off'].includes(v), ...Object.fromEntries(['tray', 'meter', 'clips', 'discord', 'dost'].map((k) => [k, (v) => typeof v === 'boolean'])),
};

class Store {
  constructor(dir, first = {}) {
    this.file = path.join(dir, 'uygulama.json'); this.data = { ...DEF, ...first };
    try {
      const old = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const k of Object.keys(OK)) if (OK[k](old[k])) this.data[k] = old[k];
      const b = old.bounds; if (b && ['x', 'y', 'width', 'height'].every((k) => Number.isInteger(b[k]))) this.data.bounds = b;
      for (const k of ['dostX', 'dostSus']) if (Number.isFinite(old[k])) this.data[k] = old[k];
      this.data.max = old.max === true;
      if (Array.isArray(old.clipFiles)) this.data.clipFiles = old.clipFiles.filter((x) => typeof x === 'string').slice(-40);
    } catch { /* ilk açılış ya da bozuk dosya: varsayılan */ }
  }
  save(part) {
    Object.assign(this.data, part);
    try { fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data)); fs.renameSync(this.file + '.tmp', this.file); } catch (e) { console.error('[ayar]', e.message); }
  }
  allowed(k, v) { return Object.hasOwn(OK, k) && OK[k](v); }
}
module.exports = { Store };
