'use strict';
// Kendini güncelleme. Yeni sürüm arkada iner; ancak uygulamadaki açık anahtarla doğrulanırsa kurulur.
const crypto = require('crypto');
const fs = require('fs');

/** İmzalanan metin; yayin.js aynısını kullanır. */
const signed = ({ version, file, size, sha256 }) => Buffer.from(['parkur-online', version, file, size, sha256].join('\n'));
const digest = (file) => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(file).on('data', (d) => h.update(d)).on('error', no).on('end', () => ok(h.digest('hex'))); });
/** İndirilen dosya, bu sürüm için benim imzaladığım dosya mı? */
async function genuine(key, m, version, file) {
  try {
    if (!key || !m || m.version !== version || !/^[0-9a-f]{64}$/.test(m.sha256) || typeof m.sig !== 'string') return false;
    const pub = crypto.createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' });
    if (pub.asymmetricKeyType !== 'ed25519' || !crypto.verify(null, signed(m), pub, Buffer.from(m.sig, 'base64'))) return false;
    return fs.statSync(file).size === m.size && await digest(file) === m.sha256;
  } catch (e) { console.error('[güncelleme]', e.message); return false; }
}

class Updater {
  /** tell(durum): sayfaya haber verir. fetchJson(url) */
  constructor({ site, key, tell, fetchJson, log = () => {} }) {
    Object.assign(this, { site, key, tell, fetchJson, log, ready: null });
    const { autoUpdater } = require('electron-updater');
    this.up = autoUpdater;
    Object.assign(autoUpdater, { autoDownload: true, autoInstallOnAppQuit: false, allowDowngrade: false, logger: { info: log, warn: log, error: log, debug() {} } });
    autoUpdater.setFeedURL({ provider: 'generic', url: site + '/indir', useMultipleRangeRequest: false });
    autoUpdater.on('error', (e) => log('hata ' + e.message));
    autoUpdater.on('update-downloaded', (i) => this.check(i));
  }
  start() { this.look(); this.t = setInterval(() => this.look(), 4 * 3600e3); }
  look() { return this.up.checkForUpdates().catch((e) => this.log('bakılamadı ' + e.message)); }
  async check({ version, downloadedFile }) {
    const m = await this.fetchJson(this.site + '/indir/surum.json').catch(() => null);
    if (!await genuine(this.key, m, version, downloadedFile)) { this.log('imza tutmadı, kurulmayacak: ' + version); return; }
    this.log('hazır ' + version);
    this.ready = version; this.tell({ ready: version });
    if (this.wanted) this.now();
  }
  /** Oyuncu "Şimdi kur" dedi. */
  now() { if (this.ready) { this.up.quitAndInstall(false, true); return true; } this.wanted = true; this.look(); return false; }
  /** Uygulama kapanırken sessizce kurar. */
  onQuit() { if (this.ready && !this.up.quitAndInstallCalled) this.up.install(true, false); }
}
module.exports = { Updater, signed, digest, genuine };
