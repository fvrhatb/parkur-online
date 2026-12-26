'use strict';
// Parkur Online Windows uygulaması: siteyi kendi penceresinde açan ince kabuk. Oyunun kodu burada değildir.
const { app, BrowserWindow, Menu, Notification, Tray, ipcMain, nativeImage, net, powerMonitor, screen, session, shell } = require('electron');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const { Store } = require('./depo');
const { Discord } = require('./discord');
const { Pal } = require('./arkadas');
const { Updater } = require('./guncelle');
const save = require('./kayit');
const conf = require('./ayar.json');

const DEV = !app.isPackaged;
// Paketlenmemiş denemede başka sunucu ve klasör kullanılabilir; kurulu uygulamada adres değiştirilemez
if (DEV && process.env.PARKUR_VERI) app.setPath('userData', process.env.PARKUR_VERI);
const SITE = new URL((DEV && process.env.PARKUR_SITE) || conf.site).origin, STORE = !!process.windowsStore, NAME = conf.deneme ? 'Parkur Deneme' : 'Parkur Online', SCHEME = conf.deneme ? 'parkurdeneme' : 'parkuronline', WISH = /^(--istek=|parkur(online|deneme):\/\/)/;
const VERSION = app.getVersion(), LOCAL = path.join(__dirname, 'yerel', 'acilis.html'), ICON = path.join(__dirname, 'simge', 'simge.png');
/** Tarayıcıda açar; denemede yalnızca yazar. */
const external = (url) => (DEV && process.env.PARKUR_DENEME ? console.log('DIŞ ' + url) : shell.openExternal(url));
app.setName(NAME);   // ayar.deneme: kurulum denemesi, gerçek uygulamanın verisine ve bağlantılarına dokunmaz
app.setAppUserModelId(DEV ? process.execPath : conf.deneme ? 'online.parkur.deneme' : 'online.parkur.app');
Menu.setApplicationMenu(null);

// Store kuralı 10.5: başka hizmete bilgi vermeyi oyuncu kendisi açmalı
const store = new Store(app.getPath('userData'), STORE ? { discord: false } : {}), motionNow = store.data.motion;
// Kare hızı normalde ekranın yenileme hızıyla sınırlıdır; "Sınırsız" bu sınırı kaldırır, yeniden açınca geçerli olur
const fpsNow = store.data.fps === -1 ? -1 : 0;
if (fpsNow === -1) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
if (motionNow === 'on') app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
if (motionNow === 'off') app.commandLine.appendSwitch('force-prefers-reduced-motion');
// Saat yanında bekleme ayrı ve hafif bir kiptir: ekran kartı hiç kullanılmaz, yalnızca davet ve mektup dinlenir.
// Oyundan beklemeye ve geri dönüşte uygulama kendini yeniden başlatır; ekran kartı belleği ancak böyle boşalır.
const waiting = process.argv.includes('--bekle');
if (waiting) app.disableHardwareAcceleration(); else app.commandLine.appendSwitch('force_high_performance_gpu');

if (!app.requestSingleInstanceLock()) app.quit(); else main();

function main() {
  let win = null, tray = null, quitting = false, updater = null, secret = null, pageReady = false, pending = null, pal = null, retryT = null, tries = 0;
  const notes = new Map(), discord = new Discord(conf.discord);
  const site = (url) => { try { return new URL(url).origin === SITE; } catch { return false; } };
  const tell = (ev, data) => { if (win && !win.isDestroyed() && site(win.webContents.getURL())) win.webContents.send(ev, data); };
  const hertz = () => Math.round((win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay()).displayFrequency) || 60;
  const state = () => {
    const { mode, tray: t, fps, meter, motion, clips, discord: d, dost, dostBoy } = store.data;
    const screens = screen.getAllDisplays().map((s, i) => ({ id: String(s.id), name: `Ekran ${i + 1}` })), at = win && String(screen.getDisplayMatching(win.getBounds()).id);
    return { mode, screen: at, screens, tray: t, fps, fpsNow, hz: hertz(), meter, motion, motionNow, clips, discord: d, dost, dostBoy, dostKey: pal?.key || '' };
  };

  // ---- Pencere ----
  const visible = (b) => b && screen.getAllDisplays().some(({ workArea: w }) => b.x < w.x + w.width - 80 && b.x + b.width > w.x + 80 && b.y >= w.y - 10 && b.y < w.y + w.height - 60);
  function create() {
    const d = store.data, w = screen.getPrimaryDisplay().workArea, width = Math.min(1280, w.width), height = Math.min(800, w.height);
    const b = visible(d.bounds) ? d.bounds : { width, height, x: Math.round(w.x + (w.width - width) / 2), y: Math.round(w.y + (w.height - height) / 2) };
    const self = win = new BrowserWindow({
      ...b, paintWhenInitiallyHidden: !waiting, minWidth: 820, minHeight: 520, show: false, title: 'Parkur Online', icon: ICON, backgroundColor: '#4db5f7', autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, devTools: DEV, spellcheck: false, autoplayPolicy: 'no-user-gesture-required',
        additionalArguments: [`--surum=${VERSION}`, `--os=Windows ${Number(os.release().split('.')[2]) >= 22000 ? 11 : 10} (${os.release().split('.')[2]})`, `--magaza=${STORE ? 1 : 0}`],
      },
    });
    pageReady = false;
    if (!waiting) { if (d.max) win.maximize(); if (d.mode === 'full') win.setFullScreen(true); }
    self.once('ready-to-show', () => { if (!waiting && !self.isDestroyed()) self.show(); });
    win.on('page-title-updated', (e) => e.preventDefault());
    win.on('focus', () => win.flashFrame(false));
    if (!waiting) for (const ev of ['focus', 'blur', 'minimize', 'restore', 'hide']) win.on(ev, () => setTimeout(() => pal?.check(), 120));
    if (waiting) { events(self.webContents); open(); return; }
    const keep = () => { if (win === self && !win.isFullScreen() && !win.isMinimized() && !win.isDestroyed()) store.save({ max: win.isMaximized(), ...(win.isMaximized() ? {} : { bounds: win.getBounds() }) }); };
    let t = null; for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, () => { clearTimeout(t); t = setTimeout(() => { if (!self.isDestroyed()) keep(); }, 400); });
    win.on('enter-full-screen', () => mode('full')); win.on('leave-full-screen', () => mode('window'));
    win.on('close', (e) => { if (quitting || waiting || !store.data.tray) return; e.preventDefault(); win.hide(); restart(['--bekle']); });
    win.on('closed', () => { if (win !== self) return; win = null; pal?.stop(); });
    events(self.webContents); open();
  }
  function events(c) {
    c.on('will-navigate', (e) => { if (!site(e.url)) { e.preventDefault(); outside(e.url); } });
    c.on('will-redirect', (e) => { if (!site(e.url)) e.preventDefault(); });
    c.on('will-prevent-unload', (e) => e.preventDefault());
    c.on('will-attach-webview', (e) => e.preventDefault());
    c.setWindowOpenHandler(({ url }) => { outside(url); return { action: 'deny' }; });
    c.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) pageReady = false; });
    c.on('did-fail-load', (e, code, text, url, main) => { if (main && code !== -3) offline(); });
    c.on('did-navigate', (e, url, code) => { if (site(url) && code >= 500) offline(); });
    c.on('render-process-gone', (e, d2) => { if (d2.reason !== 'clean-exit' && !quitting) setTimeout(open, 500); });
    c.on('before-input-event', (e, i) => {
      if (i.type !== 'keyDown' || i.isAutoRepeat) return;
      if (i.key === 'F11' || (i.alt && i.key === 'Enter')) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); }
      if (i.key === 'F12' && !i.control) { e.preventDefault(); if (site(c.getURL())) save.shot(c).then((s) => s && tell('shot', s)).catch((x) => console.error('[görüntü]', x.message)); }
    });
  }
  function mode(m) { if (store.data.mode !== m) store.save({ mode: m }); tell('state', state()); }
  function outside(url) { try { const u = new URL(url); if (u.protocol === 'https:' || u.protocol === 'mailto:' || u.origin === SITE) external(u.href); } catch { /* geçersiz adres */ } }

  // ---- Açılış: önce uygulamadaki yükleme ekranı, site yanıt verince oyun ----
  function open() { tries = 0; clearTimeout(retryT); if (!win) return; win.loadFile(LOCAL).catch(() => {}); reach(); }
  function offline() { if (!win) return; clearTimeout(retryT); if (!win.webContents.getURL().startsWith('file:')) win.loadFile(LOCAL).catch(() => {}); tries = Math.max(1, tries); retryT = setTimeout(reach, 4000); }
  async function reach() {
    clearTimeout(retryT);
    let ok = false;
    try { const r = await net.fetch(SITE + '/health', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); ok = r.ok && (await r.json()).ok === true; } catch { /* internet ya da site yok */ }
    if (!win || quitting) return;
    if (ok) { win.loadURL(SITE + (waiting ? '/bekle' : '/')).catch(() => {}); return; }
    tries++;
    win.webContents.send('offline', { online: net.isOnline() });
    retryT = setTimeout(reach, Math.min(30000, 3000 * tries));
  }

  /** Uygulamayı verilen kiple yeniden başlatır. */
  let restarting = false;
  function restart(args) {
    if (restarting) return;
    restarting = quitting = true;
    app.relaunch({ args: [...process.argv.slice(1).filter((a) => a !== '--bekle' && !WISH.test(a)), ...args] }); app.quit();
  }
  // ---- Saat yanındaki simge (yalnızca bekleme kipinde) ----
  function wait() {
    tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 32 }));
    tray.setToolTip('Parkur Online');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Oyunu aç', click: show }, { label: 'Çıkış', click: () => { quitting = true; app.quit(); } }]));
    tray.on('click', show); tray.on('double-click', show);
  }
  function show() {
    if (!win) { create(); return; }
    if (waiting) { if (updater?.ready) updater.now(); else restart([]); return; }
    if (win.isMinimized()) win.restore();
    win.show(); win.focus();
  }
  /** Sayfaya iletilecek istek; sayfa hazır değilse bekletilir. */
  function go(a) { if (waiting) { restart([`--istek=${a.do}:${a.kod || ''}`]); return; } show(); if (pageReady) tell('go', a); else pending = a; }
  function link(argv) {
    const wish = argv.map((x) => /^--istek=([a-z]{2,8}):(\w{0,5})$/.exec(x)).find(Boolean);
    if (wish) return go({ do: wish[1], kod: wish[2] });
    const raw = argv.find((x) => x.startsWith(SCHEME + '://'));
    if (!raw) return show();
    let u; try { u = new URL(raw); } catch { return show(); }
    const code = (u.searchParams.get('kod') || '').toUpperCase().slice(0, 12);
    if (u.hostname === 'giris' && secret && /^[A-Z0-9-]+$/.test(code)) { show(); tell('login', { code, secret }); return; }
    if (u.hostname === 'oda' && /^[A-Z0-9]{5}$/.test(code)) return go({ do: 'oda', kod: code });
    show();
  }

  // ---- Sayfadan gelenler. Yalnızca oyunun kendi sayfası konuşabilir ----
  const mine = (e) => win && e.senderFrame && e.senderFrame === win.webContents.mainFrame && site(e.senderFrame.url);
  const on = (ch, fn) => ipcMain.on(ch, (e, ...a) => { if (mine(e)) fn(...a); });
  const reply = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!mine(e)) throw new Error('izin yok'); return fn(...a); });
  reply('state', state);
  reply('set', (k, v) => {
    if (!store.allowed(k, v)) return state();
    if (k === 'mode') win.setFullScreen(v === 'full');
    else if (k === 'screen') move(v);
    else {
      // Masaüstü arkadaşı oyun kapanınca da yaşasın diye saat yanında bekleme de açılır
      store.save({ [k]: v, ...(k === 'dost' && v ? { tray: true, dostSus: 0 } : {}) });
      if (k === 'discord') discord.enable(v); else if (k === 'dost') pal.check(); else if (k === 'dostBoy') pal.resize();
    }
    return { ...state(), [k]: v };
  });
  reply('secret', () => secret);
  reply('clip', (data, ext, kind) => (store.data.clips && data instanceof ArrayBuffer ? save.clip(store, data, ext, kind) : null));
  reply('pal', (data, meta, key) => pal.save(data, meta, key));
  on('friend', (m) => { if (m) pal.say({ ...m, tag: 'friend' }); });   // arkadaş haberi yalnızca baloncukla verilir
  reply('system', () => {
    const c = os.cpus(), d = screen.getDisplayMatching(win.getBounds()), k = d.scaleFactor;
    return { cpu: c[0]?.model || '', cores: c.length, ram: Math.round(os.totalmem() / 2 ** 30), width: Math.round(d.size.width * k), height: Math.round(d.size.height * k), hz: hertz(), battery: powerMonitor.isOnBatteryPower() };
  });
  // Bağlantı sayfaya da döner: tarayıcı açılmazsa oyuncu kopyalar. Anahtar 15 dakika aynı kalır ki eski bağlantı boşa düşmesin
  let madeAt = 0;
  reply('login', async () => {
    if (!secret || Date.now() - madeAt > 15 * 60e3) { secret = crypto.randomBytes(32).toString('base64url'); madeAt = Date.now(); }
    const url = `${SITE}/masaustu-giris?k=${crypto.createHash('sha256').update(secret).digest('hex')}`;
    const ok = await Promise.race([Promise.resolve(external(url)).then(() => true, () => false), new Promise((r) => setTimeout(r, 4000, false))]);
    return { url, ok };
  });
  on('ready', () => { pageReady = true; if (pending && !waiting) { tell('go', pending); pending = null; } if (updater?.ready && !waiting) tell('update', { ready: updater.ready }); });
  on('activity', (a) => { if (a && typeof a === 'object' && !waiting) discord.set(a); });
  on('badge', (n, png) => {
    const img = typeof png === 'string' && png.length < 30000 && png.startsWith('data:image/png;base64,') ? nativeImage.createFromDataURL(png) : null;
    win.setOverlayIcon(img, img ? `${Number(n) || 0} okunmamış mektup` : '');
  });
  on('flash', () => { if (!win.isFocused()) win.flashFrame(true); });
  on('notify', (m) => {
    if (!m || (!waiting && win.isFocused()) || pal.say(m) || !Notification.isSupported()) return;
    const tag = String(m.tag).slice(0, 20), t = (v, max) => String(v ?? '').slice(0, max), x = new Notification({ title: t(m.title, 80), body: t(m.body, 160), icon: ICON });
    notes.get(tag)?.close(); notes.set(tag, x);
    x.on('click', () => { if (m.go && typeof m.go === 'object' && m.go.do !== 'ac') go({ do: String(m.go.do), kod: String(m.go.kod || '') }); else show(); });
    x.show();
  });
  on('folder', (k) => save.open(k));
  on('update', () => { if (updater) updater.now(); else if (STORE) external('ms-windows-store://downloadsandupdates'); });
  on('relaunch', () => restart([]));
  ipcMain.on('retry', (e) => { if (win && e.senderFrame === win.webContents.mainFrame && e.senderFrame.url.startsWith('file:')) reach(); });

  function move(id) {
    const d = screen.getAllDisplays().find((x) => String(x.id) === id); if (!d) return;
    const full = win.isFullScreen(), { x, y, width: W, height: H } = d.workArea, width = Math.min(W, 1280), height = Math.min(H, 800);
    const place = () => { win.setBounds({ x: Math.round(x + (W - width) / 2), y: Math.round(y + (H - height) / 2), width, height }); if (full) win.setFullScreen(true); };
    if (win.isMaximized()) win.unmaximize();
    if (full) { win.once('leave-full-screen', () => setTimeout(place, 50)); win.setFullScreen(false); } else place();
  }

  // ---- Başlangıç ----
  app.userAgentFallback = app.userAgentFallback.replace(/ (?:parkur-online|Parkur Online|ParkurOnline|Electron)\/[\d.]+/g, '') + ` ParkurOnline/${VERSION}`;
  app.on('second-instance', (e, argv) => link(argv));
  app.on('before-quit', () => { quitting = true; if (pal) { pal.stop(); if (store.data.dost) store.save({}); } discord.stop(); });
  app.on('will-quit', () => { if (!restarting) updater?.onQuit(); });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    const S = session.defaultSession;
    // Sesli sohbet için mikrofon ve hoparlör seçimi; kamera ve ekran kapalı kalır
    const allow = (p, d) => ['pointerLock', 'clipboard-sanitized-write', 'speaker-selection'].includes(p) || (p === 'media' && d?.mediaType !== 'video' && !d?.mediaTypes?.includes('video'));
    S.setPermissionRequestHandler((c, p, cb, d) => cb(allow(p, d) && site(d.requestingUrl)));
    S.setPermissionCheckHandler((c, p, origin, d) => allow(p, d) && site(origin));
    if (!DEV && !STORE) app.setAsDefaultProtocolClient(SCHEME);
    try { app.setUserTasks([['--istek=hizli:', 'Hızlı oyna', 'Hemen bir şova gir'], ['--istek=kur:', 'Oda kur', 'Arkadaşlarınla oyna']].map(([a, title, description]) => ({ program: process.execPath, arguments: DEV ? `"${__dirname}" ${a}` : a, title, description, iconPath: process.execPath, iconIndex: 0 }))); } catch { /* bazı paketlerde yok */ }
    discord.enable(store.data.discord && !waiting);
    pal = new Pal({
      dir: app.getPath('userData'), store, front: () => !!win && !waiting && win.isVisible() && !win.isMinimized() && win.isFocused(), open: show, go,
      off: () => { store.save({ dost: false }); pal.check(); tell('state', state()); }, saved: () => tell('state', state()),
    });
    create(); pal.start();
    if (process.argv.some((a) => WISH.test(a))) link(process.argv);
    if (waiting) wait();
    if (!DEV && !STORE) {
      updater = new Updater({ site: SITE, key: conf.anahtar, tell: (u) => { if (!waiting) tell('update', u); }, fetchJson: async (u) => (await net.fetch(u, { cache: 'no-store' })).json(), log: logLine });
      setTimeout(() => updater.start(), 8000);
    }
  });
  const fs = require('fs');
  function logLine(s) { try { const f = path.join(app.getPath('userData'), 'guncelleme.log'); if (fs.existsSync(f) && fs.statSync(f).size > 200000) fs.rmSync(f); fs.appendFileSync(f, `${new Date().toISOString()} ${s}\n`); } catch { /* önemsiz */ } }
}
