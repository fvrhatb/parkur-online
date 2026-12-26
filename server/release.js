'use strict';
// Site sürümü ve yayındaki Windows uygulaması.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/** Oyuncuya giden dosyalardan kısa bir kod; dosyalardan biri değişince kod da değişir. */
function buildCode(root) {
  const h = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f); else if (/\.(js|css|html|json)$/.test(e.name)) h.update(e.name).update(fs.readFileSync(f));
    }
  };
  for (const d of ['public', 'shared']) walk(path.join(root, d));
  return h.digest('hex').slice(0, 12);
}

/** Uygulamanın sürümü, tarayıcıysa null. */
const appOf = (agent) => /\bParkurOnline\/(\d{1,3}\.\d{1,3}\.\d{1,3})\b/.exec(String(agent || ''))?.[1] || null;

/** indir/surum.json: son uygulama sürümü. Yeni sürüm yüklenince yeniden başlatmadan görülür. */
class Release {
  constructor(dir, now = Date.now) { Object.assign(this, { file: path.join(dir, 'surum.json'), dir, now, at: 0, data: null }); }
  view() {
    if (this.now() < this.at) return this.data;
    this.at = this.now() + 30000;
    this.data = null;
    try {
      // Oyuncu özel kurulum ekranını indirir (setup); file, kurulu uygulamaların kendini güncellediği pakettir
      const { version, store, setup, ...pack } = JSON.parse(fs.readFileSync(this.file, 'utf8')), { file, size, sha256 } = setup || pack;
      if (/^\d+\.\d+\.\d+$/.test(version) && /^[\w.-]+\.exe$/.test(file) && fs.existsSync(path.join(this.dir, file))) {
        this.data = { version, file, size: Number(size) || 0, sha256: String(sha256 || ''), store: /^https:\/\/apps\.microsoft\.com\//.test(store) ? store : null };
      }
    } catch { /* uygulama henüz yayınlanmadı */ }
    return this.data;
  }
}
module.exports = { Release, buildCode, appOf };
