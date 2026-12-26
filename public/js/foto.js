// Fotoğraf modu: karakterin çevresinde serbest kamera, poz, filtre, çerçeve ve boy.
// Fotoğraf cihazda hazırlanır, sunucuya gitmez. Oyun arkada sürer.
import { raycast } from '/shared/physics.js';
import { mapAt } from '/shared/maps.js';
import { play } from './audio.js';
import { text } from './share.js';

const INK = '#2b1b4d', FAR = 9, PAN = 1.7;   // en uzak uzaklık + kaydırma karakterden 12 m'yi geçmez
const SIZES = { yatay: ['Yatay', 1920, 1080], kare: ['Kare', 1440, 1440], dikey: ['Dikey', 1080, 1920] };
const FILTERS = {
  dogal: ['Doğal', []], canli: ['Canlı', [['saturate', 1.5], ['contrast', 1.08]]], sicak: ['Sıcak', [['sepia', 0.35], ['saturate', 1.4], ['brightness', 1.03]]],
  soguk: ['Soğuk', [['hue-rotate', 14], ['saturate', 0.8], ['brightness', 1.05]]], ruya: ['Rüya', [['contrast', 0.82], ['brightness', 1.16], ['saturate', 1.1]]],
  eski: ['Eski film', [['sepia', 0.8], ['contrast', 0.95]]], gri: ['Siyah beyaz', [['grayscale', 1], ['contrast', 1.18]]],
};
export const cssFilter = (id) => FILTERS[id][1].map(([f, v]) => `${f}(${v}${f === 'hue-rotate' ? 'deg' : ''})`).join(' ') || 'none';
/** Tarayıcının filtre işlevlerinin karşılığı olan 3×4 renk dizeyi; her tarayıcıda aynı sonuç çıksın diye elle uygulanır. */
function matrix(id) {
  let M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  for (const [f, v] of FILTERS[id][1]) {
    let N;
    if (f === 'brightness') N = [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
    else if (f === 'contrast') { const o = 127.5 * (1 - v); N = [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o]; }
    else if (f === 'sepia') { const k = 1 - v; N = [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0]; }
    else if (f === 'hue-rotate') {
      const a = (v * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      N = [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0];
    } else { const s = f === 'grayscale' ? 1 - v : v; N = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0]; }
    M = [0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => N[r * 4] * M[c] + N[r * 4 + 1] * M[4 + c] + N[r * 4 + 2] * M[8 + c] + (c === 3 ? N[r * 4 + 3] : 0)));
  }
  return M;
}
export function applyFilter(g, w, h, id) {
  if (!FILTERS[id][1].length) return;
  const img = g.getImageData(0, 0, w, h), d = img.data, m = matrix(id);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], a = d[i + 1], b = d[i + 2];
    d[i] = m[0] * r + m[1] * a + m[2] * b + m[3]; d[i + 1] = m[4] * r + m[5] * a + m[6] * b + m[7]; d[i + 2] = m[8] * r + m[9] * a + m[10] * b + m[11];
  }
  g.putImageData(img, 0, 0);
}
function crownPath(g, x, y, s) {
  g.beginPath(); g.moveTo(x - s, y + s * 0.55); g.lineTo(x - s * 1.1, y - s * 0.5); g.lineTo(x - s * 0.45, y); g.lineTo(x, y - s * 0.85); g.lineTo(x + s * 0.45, y); g.lineTo(x + s * 1.1, y - s * 0.5); g.lineTo(x + s, y + s * 0.55); g.closePath();
}
const border = (g, w, h, t, r = 0) => { g.beginPath(); g.rect(0, 0, w, h); if (r) g.roundRect(t, t, w - 2 * t, h - 2 * t, r); else g.rect(t, t, w - 2 * t, h - 2 * t); g.fill('evenodd'); };
// Çerçeveler: (g, genişlik, yükseklik, birim, harita adı)
const FRAMES = {
  yok: ['Yok', () => {}],
  kart: ['Fotoğraf kartı', (g, w, h, u) => { g.fillStyle = '#fffdf8'; border(g, w, h, 34 * u); g.fillRect(0, h - 128 * u, w, 128 * u); text(g, 'Parkur Online', w / 2, h - 64 * u, 58 * u, w - 80 * u, { fill: INK, edge: null }); }],
  film: ['Film şeridi', (g, w, h, u) => {
    const s = 78 * u, tall = h > w; g.fillStyle = '#17121f';
    if (tall) { g.fillRect(0, 0, s, h); g.fillRect(w - s, 0, s, h); } else { g.fillRect(0, 0, w, s); g.fillRect(0, h - s, w, s); }
    g.fillStyle = '#f4efe6'; const n = Math.round((tall ? h : w) / (84 * u)), k = (tall ? h : w) / n;
    for (let i = 0; i < n; i++) for (const e of [0, 1]) { g.beginPath(); const p = (i + 0.5) * k, q = e ? (tall ? w : h) - s / 2 : s / 2; if (tall) g.roundRect(q - 17 * u, p - 23 * u, 34 * u, 46 * u, 8 * u); else g.roundRect(p - 23 * u, q - 17 * u, 46 * u, 34 * u, 8 * u); g.fill(); }
  }],
  konfeti: ['Konfeti', (g, w, h, u) => {
    const C = ['#ffd93d', '#5cc6e8', '#8be04e', '#ffffff', '#ff5d8f', '#8f5fe0']; g.fillStyle = '#ffffff'; border(g, w, h, 14 * u, 34 * u);
    for (let i = 0; i < 90; i++) { const a = ((i * 0.618) % 1) * 2 * (w + h), r = ((i * 0.377) % 1) ** 2 * 170 * u + 8 * u, x = a < w ? a : a < w + h ? w - r : a < 2 * w + h ? a - w - h : r, y = a < w ? r : a < w + h ? a - w : a < 2 * w + h ? h - r : a - 2 * w - h; g.save(); g.translate(x, y); g.rotate(i * 1.7); g.fillStyle = C[i % 6]; g.fillRect(-13 * u, -7 * u, 26 * u, 14 * u); g.restore(); }
  }],
  tac: ['Şampiyon', (g, w, h, u) => {
    const t = 30 * u, p = g.createLinearGradient(0, 0, w, h); for (const [k, c] of [[0, '#ffe27a'], [0.3, '#f0a800'], [0.5, '#fff0b0'], [0.7, '#f0a800'], [1, '#ffe27a']]) p.addColorStop(k, c);
    g.fillStyle = p; border(g, w, h, t, 26 * u); g.fillStyle = INK; g.beginPath(); g.arc(w / 2, 74 * u, 66 * u, 0, 7); g.fill(); crownPath(g, w / 2, 80 * u, 34 * u); g.fillStyle = '#ffd93d'; g.fill();
  }],
  afis: ['Afiş', (g, w, h, u, map) => {
    const p = g.createLinearGradient(0, h - 330 * u, 0, h); p.addColorStop(0, 'rgba(43,27,77,0)'); p.addColorStop(1, 'rgba(43,27,77,.9)'); g.fillStyle = p; g.fillRect(0, h - 330 * u, w, 330 * u);
    text(g, map, w / 2, h - 128 * u, 104 * u, w - 90 * u); text(g, 'Parkur Online', w / 2, h - 48 * u, 42 * u, w - 90 * u, { fill: '#ffd93d', edge: null });
  }],
};
export const PHOTO = { SIZES, FILTERS, FRAMES };

/** ctx: { game, el, button, share, emotes(): [{id,name}], toast } */
export class Photo {
  constructor(ctx) { Object.assign(this, ctx); this.on = false; this.pick = { poz: null, filtre: 'dogal', cerceve: 'yok', boy: null }; this.tab = 'poz'; }
  /** Yarışırken açılmaz: lobi, sonuç ekranı ve izleme. */
  get can() {
    const { room, me } = this.game;
    return !!room && !room.lesson && !room.trial && (['LOBBY', 'ROUND_END', 'FINISHED'].includes(room.state) || (room.state === 'RACING' && (!me.racer || me.finish !== null)));
  }
  open() {
    const { game: G } = this;
    if (this.on) return;
    if (!this.can) { this.toast('Fotoğraf yarışırken çekilemez'); return; }
    play('click');
    this.on = true; G.photo = this; G.replay.stop?.(); G.input.setEnabled(false);
    this.epoch = G.room.epoch; this.was = G.room.state;
    this.yaw = (G.me.racer ? G.body.ry : 0) + Math.PI - 0.5; this.pitch = 0.18; this.dist = 4.6; this.px = 0; this.py = 0; this.aimed = null;
    this.pick.boy ||= innerHeight > innerWidth ? 'dikey' : 'yatay';
    this.build(); document.body.dataset.photo = '1'; this.layout(); this.shutter.focus({ preventScroll: true });
    addEventListener('resize', this.fit = () => this.layout());
    addEventListener('keydown', this.keys = (e) => this.key(e), true);
  }
  close() {
    if (!this.on) return;
    const { game: G } = this;
    this.on = false; G.photo = null; this.box.remove(); delete document.body.dataset.photo;
    removeEventListener('resize', this.fit); removeEventListener('keydown', this.keys, true);
    G.renderer.domElement.style.filter = ''; G.camera.clearViewOffset(); G.bean.emo = null; G.bean.endShow();
    for (const b of this.beans()) this.tags(b, true);
    if (G.room) G.input.setEnabled(!(G.room.state === 'LOBBY' && G.panel));
  }
  /** Oda durumu değişti: yeni tur başlayınca ya da odadan çıkınca kapanır. */
  check() {
    if (!this.on) return;
    const r = this.game.room;
    if (!r || !this.can || (this.was !== 'LOBBY' && r.state === 'LOBBY')) { this.close(); if (r) this.toast(r.state === 'LOBBY' ? 'Lobiye dönüldü' : 'Yeni tur başlıyor'); }
    else this.was = r.state;
  }

  // ---- Ekran ----
  build() {
    const { el, button } = this, box = this.box = el('section'); box.id = 'photo'; box.setAttribute('aria-label', 'Fotoğraf modu');
    const pad = el('div', 'pad'); this.view = el('canvas', 'view'); this.view.setAttribute('aria-hidden', 'true');
    this.bar = el('div', 'glass tray'); this.tabs = el('div', 'tabs'); this.chips = el('div', 'chips');
    this.shutter = button('btn shoot', 'Çek', () => this.shoot());
    const foot = el('div', 'act'); foot.append(button('btn small', 'Kapat', () => { play('click'); this.close(); }), this.shutter, button('btn small', 'Ortala', () => { this.px = this.py = 0; this.dist = 4.6; this.pitch = 0.18; }));
    this.bar.append(this.tabs, this.chips, foot);
    const tip = el('p', 'tip', document.body.dataset.touch ? 'Sürükle: döndür, iki parmak: yakınlaştır ve kaydır' : 'Sürükle: döndür, tekerlek: yakınlaştır, sağ tık: kaydır');
    box.append(pad, this.view, tip, this.bar); document.body.append(box);
    this.gestures(pad); this.draw();
  }
  options() {
    if (this.tab === 'poz') return [[null, 'Doğal'], ...(this.game.me.racer ? this.emotes().map((e) => [e.id, e.name]) : [])];
    return Object.entries({ filtre: FILTERS, cerceve: FRAMES, boy: SIZES }[this.tab]).map(([k, v]) => [k, v[0]]);
  }
  draw() {
    const { button } = this, keep = this.chips.scrollLeft;
    const chip = (on, name, fn) => { const b = button(on ? 'on' : '', name, fn); b.setAttribute('aria-pressed', on); return b; };
    this.tabs.replaceChildren(...[['poz', 'Poz'], ['filtre', 'Filtre'], ['cerceve', 'Çerçeve'], ['boy', 'Boy']].map(([k, n]) => chip(this.tab === k, n, () => { this.tab = k; this.draw(); this.chips.scrollLeft = 0; this.tabs.children[['poz', 'filtre', 'cerceve', 'boy'].indexOf(k)].focus(); })));
    const list = this.options();
    this.chips.replaceChildren(...list.map(([k, n], i) => chip(this.pick[this.tab] === k, n, () => {
      this.pick[this.tab] = k; play('click');
      if (this.tab === 'poz') { this.game.bean.emo = null; this.game.bean.endShow(); if (k) this.game.bean.emote(k); }
      this.draw(); this.layout(); this.chips.children[i]?.focus();
    })));
    this.chips.scrollLeft = keep;
  }
  /** Kadrajı kalan alana sığdırır; çerçeve önizlemesi aynı işlevle çizilir. */
  layout() {
    const [, W, H] = SIZES[this.pick.boy], bar = this.bar.getBoundingClientRect(), side = innerWidth > innerHeight && innerHeight < 520;
    const aw = (side ? bar.left : innerWidth) - 24, ah = (side ? innerHeight : bar.top) - 24, k = Math.min(aw / W, ah / H), w = Math.round(W * k), h = Math.round(H * k), x = Math.round((aw + 24 - w) / 2), y = Math.round((ah + 24 - h) / 2);
    this.rect = { x, y, w, h };
    const v = this.view, r = Math.min(2, devicePixelRatio || 1); v.width = w * r; v.height = h * r; Object.assign(v.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    this.frame(v.getContext('2d'), v.width, v.height);
    // Kadrajın ortası sahnenin ortası olsun
    this.game.camera.setViewOffset(innerWidth, innerHeight, Math.round(innerWidth / 2 - (x + w / 2)), Math.round(innerHeight / 2 - (y + h / 2)), innerWidth, innerHeight);
    this.game.renderer.domElement.style.filter = cssFilter(this.pick.filtre);
  }
  frame(g, w, h) { FRAMES[this.pick.cerceve][1](g, w, h, Math.min(w, h) / 1080, mapAt(this.game.room.map).name); }

  // ---- Kamera ----
  gestures(pad) {
    const P = new Map(), turn = (x, y) => { this.yaw -= x * 0.007; this.pitch = Math.max(-0.35, Math.min(1.3, this.pitch + y * 0.006)); }, zoom = (k) => { this.dist = Math.max(1.8, Math.min(FAR, this.dist * k)); };
    const pan = (x, y) => { const k = this.dist * 0.0017; this.px = Math.max(-PAN, Math.min(PAN, this.px - x * k)); this.py = Math.max(-0.9, Math.min(PAN, this.py + y * k)); };
    Object.assign(this, { turn, zoom, pan });
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }); });
    pad.addEventListener('pointermove', (e) => {
      const p = P.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, o = [...P].find(([id]) => id !== e.pointerId)?.[1];
      if (o) { const was = Math.hypot(p.x - o.x, p.y - o.y), is = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (was > 10 && is > 10) zoom(was / is); pan(dx / 2, dy / 2); } else if (p.pan) pan(dx, dy); else turn(dx, dy);
      p.x = e.clientX; p.y = e.clientY;
    });
    for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, (e) => P.delete(e.pointerId));
    pad.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(Math.max(-80, Math.min(80, e.deltaY)) * 0.0022)); }, { passive: false });
  }
  key(e) {
    if (!document.getElementById('sheet').hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
    if (this.bar.contains(document.activeElement) && document.activeElement !== this.shutter) return;
    const m = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key];
    if (m) { e.preventDefault(); this.turn(...m); } else if (e.key === '+' || e.key === '-') this.zoom(e.key === '+' ? 0.92 : 1.08);
  }
  beans() { const G = this.game; return [G.bean, ...[...G.remotes.values()].map((r) => r.bean)]; }
  /** İsim, baloncuk ve takım oku fotoğrafta çıkmaz. */
  tags(b, on) { for (const k of ['label', 'bubble', 'mark']) if (b[k]) b[k].visible = on; }
  /** Oyun döngüsünden her karede: p izlenen karakterin yeri. */
  aim(p, dt) {
    const { game: G } = this, A = this.aimed ||= { x: p.x, y: p.y, z: p.z }, k = 1 - Math.exp(-dt * 12);
    if (Math.hypot(A.x - p.x, A.y - p.y, A.z - p.z) > 8) Object.assign(A, { x: p.x, y: p.y, z: p.z });
    A.x += (p.x - A.x) * k; A.y += (p.y - A.y) * k; A.z += (p.z - A.z) * k;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), from = { x: A.x - c * this.px, y: A.y + 0.85 + this.py, z: A.z + s * this.px }, q = Math.cos(this.pitch) * this.dist;
    const to = { x: from.x - s * q, y: from.y + Math.sin(this.pitch) * this.dist, z: from.z - c * q }, f = Math.max(0.15, raycast(G.world, from, to));
    G.camera.position.set(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f, from.z + (to.z - from.z) * f); G.camera.lookAt(from.x, from.y, from.z);
    for (const b of this.beans()) this.tags(b, false);
    if (this.pick.poz && G.me.racer && !G.bean.emo) G.bean.emote(this.pick.poz);
  }

  async shoot() {
    if (this.busy) return;
    this.busy = true; play('shot');
    const { game: G } = this, [, W, H] = SIZES[this.pick.boy], { w, h } = this.rect, R = G.renderer, cam = G.camera, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    this.box.classList.remove('flash'); void this.box.offsetWidth; this.box.classList.add('flash');
    await document.fonts.load('800 60px "Baloo 2"', 'AıİşğĞ').catch(() => {});
    try {
      if (!this.on) return;
      cv.width = W; cv.height = H;
      const ratio = R.getPixelRatio(), max = R.capabilities.maxTextureSize, k = Math.min(1, max / Math.max(W, H));
      // Kadrajın tam içi, seçilen boyda bir kez çizilir; önizleme bir sonraki karede geri gelir
      R.setPixelRatio(1); R.setSize(Math.round(W * k), Math.round(H * k), false);
      cam.setViewOffset(innerWidth, innerHeight, (innerWidth - w) / 2, (innerHeight - h) / 2, w, h);
      for (const b of this.beans()) this.tags(b, false);
      R.render(G.scene, cam); g.drawImage(R.domElement, 0, 0, W, H);
      R.setPixelRatio(ratio); R.setSize(innerWidth, innerHeight, false); this.layout(); R.render(G.scene, cam);
      applyFilter(g, W, H, this.pick.filtre); this.frame(g, W, H);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.93));
      if (blob && this.on) this.share.ready(blob, 'parkur-online.jpg');
    } catch (e) { console.warn('[foto]', e); this.toast('Fotoğraf hazırlanamadı'); } finally { this.busy = false; }
  }
}
