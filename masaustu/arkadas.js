'use strict';
// Masaüstü arkadaşı: görev çubuğunun üstünde yaşayan karakter. Ayrı, saydam ve küçük bir penceredir; karakterin dışındaki tıklamalar alttaki programa geçer.
const { BrowserWindow, Menu, ipcMain, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const { Brain } = require('./beyin');
const { fullscreen } = require('./tamekran');

const MAX = 6 * 1024 * 1024, ACTS = ['walk', 'idle', 'look', 'sit', 'sleep', 'yawn', 'held', 'fall', 'hit', 'wave', 'pwalk', 'pidle'], U = 58, TALK = 104;
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, num = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
/** Sayfadan gelen kare düzeni: yalnızca beklenen sayılar alınır. */
function cleanMeta(m) {
  if (!m || !int(m.cell, 32, 512) || !int(m.cols, 1, 32) || !num(m.view, 1, 9) || !num(m.foot, 0, 3) || !m.acts) return null;
  const acts = {};
  for (const k of ACTS) { const a = m.acts[k]; if (!Array.isArray(a) || !int(a[0], 0, 400) || !int(a[1], 1, 64) || !num(a[2], 0.1, 30)) return null; acts[k] = [a[0], a[1], a[2], a[3] ? 1 : 0]; }
  return { cell: m.cell, cols: m.cols, view: m.view, foot: m.foot, acts, pet: m.pet === true };
}

class Pal {
  /** front(): oyun penceresi önde mi. open(): oyunu aç. go(istek). off(): ayardan kapat. saved(): ayar değişti */
  constructor({ dir, store, front, open, go, off, saved }) {
    Object.assign(this, { store, front, open, go, off, saved, win: null, brain: null, timer: null, slow: null, queue: [], note: null, sheet: null });
    this.file = path.join(dir, 'arkadas.webp'); this.info = path.join(dir, 'arkadas.json');
    try { const j = JSON.parse(fs.readFileSync(this.info, 'utf8')); this.meta = cleanMeta(j.meta); this.key = this.meta && fs.existsSync(this.file) ? String(j.key) : ''; } catch { this.meta = null; this.key = ''; }
    const on = (ch, fn) => ipcMain.on('dost:' + ch, (e, ...a) => { if (this.win && e.senderFrame === this.win.webContents.mainFrame) fn(...a); });
    on('hazir', () => { this.up = true; this.send('kur', { data: this.sheet, meta: this.meta, size: this.size, talk: TALK, unit: U }); this.last = {}; if (this.note) this.show(); });
    on('tut', () => { if (this.brain) { this.brain.grab(screen.getCursorScreenPoint()); this.beat(); } });
    on('birak', () => { if (this.brain) { this.brain.drop(screen.getCursorScreenPoint()); this.beat(); } });
    on('ac', () => this.open());
    on('menu', () => this.menu());
    on('haber', (yes) => { const n = this.note; this.hush(); if (yes === true && n) { if (n.go && n.go.do !== 'ac') this.go({ do: String(n.go.do), kod: String(n.go.kod || '') }); else this.open(); } });
  }
  get size() { return { s: 0.75, m: 1, l: 1.35 }[this.store.data.dostBoy] || 1; }
  get dims() { const k = this.size; return { w: Math.round(Math.max(290, 330 * k)), h: Math.round(this.meta.view * U * k + TALK), foot: this.meta.foot * U * k }; }
  get want() { return this.store.data.dost && !!this.key && !!this.meta && Date.now() >= (this.store.data.dostSus || 0); }
  /** Şu an ekranda ve haber verebilir mi. */
  get here() { return !!this.win && this.up && this.seen; }
  send(ch, d) { if (this.win && !this.win.isDestroyed()) this.win.webContents.send('dost:' + ch, d); }

  /** Sayfanın çizdiği yeni kareler. */
  save(data, meta, key) {
    const buf = data instanceof ArrayBuffer ? Buffer.from(data) : null, m = cleanMeta(meta);
    if (!m || !buf || buf.length < 500 || buf.length > MAX || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP' || typeof key !== 'string' || key.length > 600) return false;
    fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.file, buf); fs.writeFileSync(this.info, JSON.stringify({ key, meta: m }));
    this.meta = m; this.key = key; this.sheet = buf;
    if (this.win) { this.place(); this.send('kur', { data: buf, meta: m, size: this.size, talk: TALK, unit: U }); this.last = {}; } else this.check();
    return true;
  }

  start() { this.slow ||= setInterval(() => this.check(), 1500); this.check(); }
  stop() { clearInterval(this.slow); this.slow = null; this.close(); }
  close() {
    clearTimeout(this.timer); this.timer = null; this.seen = this.up = false; this.sheet = null;
    if (this.brain) this.store.data.dostX = Math.round(this.brain.x);
    this.brain = null; const w = this.win; this.win = null; if (w && !w.isDestroyed()) w.destroy();
  }
  /** Görünmesi gerekiyorsa açar, gerekmiyorsa gizler. */
  check() {
    if (!this.slow) return;
    if (!this.want) { if (this.win) this.close(); return; }
    const see = !this.front() && !this.covered();
    if (see && !this.win) return this.make();
    // Başka bir üstte duran pencere öne geçmiş olabilir
    if (this.win && see && !this.win.isAlwaysOnTop()) { this.win.setAlwaysOnTop(false); this.win.setAlwaysOnTop(true, 'screen-saver'); }
    if (!this.win || see === this.seen) return;
    this.seen = see;
    if (see) { this.win.showInactive(); this.beat(); } else { clearTimeout(this.timer); if (this.brain.held) this.brain.drop({ x: this.brain.x0, y: this.brain.y0 }); this.win.hide(); }
  }
  /** Karakterin durduğu ekranı başka bir program kaplıyor mu. */
  covered() {
    const p = fullscreen(); if (!p) return false;
    const b = this.brain, x = b ? b.x : this.at().x, mine = x === null ? screen.getPrimaryDisplay() : screen.getDisplayNearestPoint({ x: Math.round(x), y: b ? Math.round(b.y - 5) : 0 });
    return screen.getDisplayNearestPoint(screen.screenToDipPoint(p)).id === mine.id;
  }
  make() {
    try { this.sheet ||= fs.readFileSync(this.file); } catch { this.key = ''; return; }
    const { x } = this.at(), d = this.dims;
    this.win = new BrowserWindow({
      width: d.w, height: d.h, x: 0, y: 0, show: false, frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, title: 'Parkur Online arkadaşın',
      webPreferences: { preload: path.join(__dirname, 'arkadas-on.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, devTools: false, spellcheck: false, backgroundThrottling: false, partition: 'arkadas' },
    });
    const w = this.win, c = w.webContents; w.setIgnoreMouseEvents(true); w.setAlwaysOnTop(true, 'screen-saver');
    c.on('will-navigate', (e) => e.preventDefault()); c.setWindowOpenHandler(() => ({ action: 'deny' }));
    c.session.setPermissionRequestHandler((_, p, cb) => cb(false));
    c.on('render-process-gone', () => { if (this.win === w) this.close(); });
    this.brain = new Brain({ area: (px, py) => this.area(px, py), size: this.size, calm: this.store.data.motion === 'off', x });
    this.solid = false; this.last = {}; this.seen = true;
    w.loadFile(path.join(__dirname, 'yerel', 'arkadas.html')).then(() => { if (this.win === w && this.seen) { this.place(); w.showInactive(); this.beat(); } }, () => {});
  }
  at() { const x = this.store.data.dostX; return { x: Number.isFinite(x) ? x : null }; }
  area(x, y) {
    const p = { x: Math.round(x), y: Math.round(y) }, s = screen.getDisplayNearestPoint(p), { workArea: a } = s;
    const side = (px) => screen.getDisplayNearestPoint({ x: px, y: p.y }).id !== s.id;
    return { left: a.x, right: a.x + a.width, top: a.y, floor: a.y + a.height, openL: side(a.x - 20), openR: side(a.x + a.width + 20) };
  }
  place() {
    const b = this.brain, d = this.dims, x = Math.round(b.x - d.w / 2), y = Math.round(b.y - d.h + d.foot);
    if (this.px === x && this.py === y && this.ph === d.h) return;
    this.px = x; this.py = y; this.ph = d.h;
    this.win.setBounds({ x, y, width: d.w, height: d.h });   // boyut her seferinde verilir: ölçekli ekranda pencere büyümesin
  }
  /** Fare karakterin ya da baloncuğun üstünde mi. */
  over(c) {
    const b = this.brain, k = this.size, d = this.dims;
    if (b.held) return true;
    const dx = (c.x - b.x) / (0.62 * U * k), dy = (b.y - c.y) / (U * k);
    if (Math.abs(dx) < 1 && dy > -0.05 && dy < 2.05) return true;
    return !!this.note && c.x > this.px && c.x < this.px + d.w && c.y > this.py && c.y < this.py + TALK;
  }
  beat() {
    clearTimeout(this.timer);
    if (!this.win || !this.seen) return;
    const now = Date.now(), dt = Math.min(0.1, (now - (this.t || now)) / 1000), c = screen.getCursorScreenPoint(), b = this.brain; this.t = now;
    b.size = this.size;
    if (!(this.note && b.act !== 'wave' && !b.held && !b.air) ) b.step(dt, c); else if (b.act !== 'idle') b.set('idle', 2);
    this.place();
    const solid = this.over(c); if (solid !== this.solid) { this.solid = solid; this.win.setIgnoreMouseEvents(!solid); }
    const near = Math.hypot(c.x - b.x, c.y - b.y + 60);
    // Dururken fareye bakar
    const look = b.act === 'idle' && near < 520 ? Math.max(0, Math.min(6, 3 + Math.round((c.x - b.x) / 90))) : -1, L = this.last;
    if (L.act !== b.act || L.dir !== b.dir || L.look !== look) { this.last = { act: b.act, dir: b.dir, look }; this.send('hal', this.last); }
    this.timer = setTimeout(() => this.beat(), b.held || b.air ? 16 : b.act === 'walk' ? 40 : near < 260 ? 80 : 250);
  }

  /** Baloncukla haber verir. Ekranda değilse false: normal bildirim gösterilir. */
  say(m) {
    if (!this.here) return false;
    if (this.queue.length < 4) this.queue.push({ title: String(m.title ?? '').slice(0, 80), body: String(m.body ?? '').slice(0, 120), go: m.go && typeof m.go === 'object' ? m.go : null, tag: String(m.tag) });
    if (!this.note) this.show();
    return true;
  }
  show() {
    this.note = this.queue.shift() || null;
    if (!this.note) { this.send('baloncuk', null); return; }
    const n = this.note, a = this.area(this.brain.x, this.brain.y - 5), w = this.dims.w / 2, x = this.brain.x;
    // Ekranın kenarında baloncuk içeri kayar
    const shift = x - w < a.left ? a.left - (x - w) : x + w > a.right ? a.right - (x + w) : 0;
    this.brain.attend(); this.send('baloncuk', { title: n.title, body: n.body, act: n.go?.do === 'oda' ? 'Katıl' : 'Aç', shift: Math.round(Math.max(-60, Math.min(60, shift))) });
    clearTimeout(this.noteT); this.noteT = setTimeout(() => this.hush(), n.go?.do === 'oda' ? 20000 : 9000); this.beat();
  }
  hush() { clearTimeout(this.noteT); this.note = null; this.show(); }
  menu() {
    const pick = (v) => () => { this.store.save({ dostBoy: v }); this.resize(); this.saved(); }, now = this.store.data.dostBoy;
    Menu.buildFromTemplate([
      { label: 'Oyunu aç', click: () => this.open() }, { type: 'separator' },
      this.brain?.act === 'sleep' ? { label: 'Uyandır', click: () => this.brain?.attend() } : { label: 'Uyu', click: () => { this.brain?.sleep(); this.beat(); } },
      { label: '1 saat gizle', click: () => { this.store.save({ dostSus: Date.now() + 3600e3 }); this.check(); } },
      { label: 'Boyut', submenu: [['s', 'Küçük'], ['m', 'Orta'], ['l', 'Büyük']].map(([v, label]) => ({ label, type: 'radio', checked: now === v, click: pick(v) })) },
      { type: 'separator' }, { label: 'Kapat', click: () => this.off() },
    ]).popup({ window: this.win });
  }
  resize() { if (!this.win) return; this.place(); this.send('kur', { data: this.sheet, meta: this.meta, size: this.size, talk: TALK, unit: U }); this.last = {}; this.beat(); }
}
module.exports = { Pal, cleanMeta };
