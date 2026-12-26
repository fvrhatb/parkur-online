'use strict';
// Yeni sürüm üretir: npm run yayin          → cikti/yukle içindekiler sitedeki indir klasörüne yüklenir
//                    Oyunculara verilen dosya ParkurOnlineKur-*.exe, güncellemelerin indirdiği ParkurOnline-*.exe
//                    npm run magaza         → Microsoft Store paketi
// Denemede: node yayin.js --deneme --site http://localhost:3112 --surum 1.0.1  (kurulu gerçek uygulamaya dokunmaz)
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { signed, digest } = require('./guncelle');

const at = (...p) => path.join(__dirname, ...p), arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const KEY = process.env.PARKUR_ANAHTAR || path.join(os.homedir(), '.parkur-online', 'imza-anahtari.pem'), STORE = process.argv.includes('--magaza');
const sizeOf = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? sizeOf(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
const stop = (m) => { console.error('\nDURDU: ' + m); process.exit(1); };

/** İmza anahtarı ilk seferde üretilir. Uygulamalara açık yarısı girer; gizli yarısı bu bilgisayardan çıkmaz. */
function key(conf) {
  if (!fs.existsSync(KEY)) {
    if (conf.anahtar) stop(`İmza anahtarı bulunamadı: ${KEY}\nYedeğini bu adrese koy. Yeni anahtar üretilirse kurulu uygulamalar güncellenemez.`);
    fs.mkdirSync(path.dirname(KEY), { recursive: true });
    fs.writeFileSync(KEY, crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
    console.log(`Yeni imza anahtarı: ${KEY}\nBU DOSYANIN YEDEĞİNİ AL (USB bellek gibi) ve kimseyle paylaşma.`);
  }
  const priv = crypto.createPrivateKey(fs.readFileSync(KEY)), pub = crypto.createPublicKey(priv).export({ type: 'spki', format: 'der' }).toString('base64');
  if (!conf.anahtar) { conf.anahtar = pub; if (!process.env.PARKUR_ANAHTAR) fs.writeFileSync(at('ayar.json'), JSON.stringify(conf, null, 2) + '\n'); }
  if (conf.anahtar !== pub) stop('Bu anahtar, uygulamadaki açık anahtarla eşleşmiyor.');
  return priv;
}

async function main() {
  const conf = JSON.parse(fs.readFileSync(at('ayar.json'), 'utf8')), version = arg('surum') || require('./package.json').version, test = arg('site');
  if (process.env.PARKUR_ANAHTAR) conf.anahtar = '';
  if (test) conf.site = test;
  if (!/^\d+\.\d+\.\d+$/.test(version)) stop('Sürüm 1.2.3 biçiminde olmalı.');
  const u = new URL(conf.site);
  if (u.protocol !== 'https:' && !test && !process.argv.includes('--yerel')) stop(`ayar.json içindeki site adresi ${conf.site}. Oyunculara verilecek sürüm için https:// ile başlayan gerçek adresi yaz.`);
  const TRY = process.argv.includes('--deneme'), folder = TRY ? 'parkur-deneme' : 'parkur-online', name = TRY ? 'Parkur Deneme' : 'Parkur Online';
  const priv = STORE ? null : key(conf), out = at(TRY ? 'cikti/deneme' : 'cikti'), feed = path.join(out, 'yukle');
  const old = path.join(feed, 'surum.json');
  if (!STORE && !test && fs.existsSync(old) && JSON.parse(fs.readFileSync(old)).version === version) stop(`${version} zaten üretilmiş. package.json içindeki sürümü yükselt.`);
  require('./hazirla');
  if (TRY) conf.deneme = true;
  fs.mkdirSync(at('cikti', 'ayar'), { recursive: true }); fs.writeFileSync(at('cikti', 'ayar', 'ayar.json'), JSON.stringify(conf));
  // Kaldırma ekranı uygulamanın içinde gider (paket.yml extraResources)
  if (!STORE) require('./kurulum/yap').remover({ version, site: u.origin, folder, name, test: TRY, out: at('cikti', 'ayar', 'Kaldir.exe') });
  const { build, Platform, Arch } = require('electron-builder');
  const base = require('js-yaml').load(fs.readFileSync(at('paket.yml'), 'utf8'));
  const config = { ...base, directories: { output: path.join(out, STORE ? 'magaza' : 'paket') }, extraMetadata: { version }, publish: STORE ? null : [{ provider: 'generic', url: u.origin + '/indir' }] };
  if (STORE) delete config.extraResources;
  if (TRY) { Object.assign(config, { appId: 'online.parkur.deneme', productName: name, protocols: [] }); config.extraMetadata.name = folder; config.extraMetadata.productName = name; config.win = { ...config.win, executableName: name }; config.nsis = { ...config.nsis, shortcutName: name, uninstallDisplayName: name }; }
  const files = await build({ targets: Platform.WINDOWS.createTarget(STORE ? 'appx' : 'nsis', Arch.x64), config, publish: 'never', projectDir: __dirname });
  // Yerel modülün eksik paketlenmesi uygulamada hata vermeden özelliği söndürür; burada yakalansın
  const asar = path.join(out, STORE ? 'magaza' : 'paket', 'win-unpacked', 'resources', 'app.asar');
  const probe = require('child_process').spawnSync(require('electron'), ['-e', "require(process.argv[1] + '/node_modules/koffi').load('user32.dll')", asar], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' });
  if (probe.status !== 0) stop('Paketteki koffi çalışmıyor:\n' + (probe.stderr || probe.error));
  if (STORE) { console.log('\nStore paketi:', files.filter((f) => f.endsWith('.appx')).join('\n')); return; }
  const exe = files.find((f) => f.endsWith('.exe')), file = path.basename(exe), m = { version, file, size: fs.statSync(exe).size, sha256: await digest(exe) };
  // Özel kurulum ekranı: aynı paketi içinde taşır
  const setup = require('./kurulum/yap').installer({ paket: exe, acik: sizeOf(path.join(path.dirname(exe), 'win-unpacked')), version, site: u.origin, out: path.join(path.dirname(exe), `ParkurOnlineKur-${version}.exe`), folder, name, test: TRY });
  m.sig = crypto.sign(null, signed(m), priv).toString('base64');
  m.setup = { file: path.basename(setup), size: fs.statSync(setup).size, sha256: await digest(setup) };
  if (conf.store) m.store = conf.store;
  // Eski sürümlerin .blockmap dosyaları kalmalı: yalnızca değişen parçaların inmesi onlara bağlıdır
  fs.mkdirSync(feed, { recursive: true });
  for (const f of fs.readdirSync(feed)) if (f.endsWith('.exe') && f !== file && f !== m.setup.file) fs.rmSync(path.join(feed, f));
  for (const f of [setup, exe, exe + '.blockmap', path.join(path.dirname(exe), 'latest.yml')]) fs.copyFileSync(f, path.join(feed, path.basename(f)));
  fs.writeFileSync(old, JSON.stringify(m, null, 2) + '\n');
  console.log(`\nHAZIR ${version}: ${feed}\n${(m.size / 1048576).toFixed(0)} MB, adres ${u.origin}\nÖnce .exe ve .blockmap, en son latest.yml ve surum.json yüklenmeli.`);
}
main().catch((e) => stop(e.stack || e.message));
