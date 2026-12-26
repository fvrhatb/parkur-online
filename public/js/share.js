// Paylaşma: tekrar videosu ve kazanan kartı. Dosyalar tarayıcıda üretilir, sunucuya gitmez.
import * as THREE from 'three';
import { Bean, ANIM } from './player.js';
import { MOMENTS, videoTypes } from './replay.js';
import { mapAt } from '/shared/maps.js';

const INK = '#2b1b4d';
const link = () => `${location.origin}/?k=p`;
export function text(g, s, x, y, size, max, { fill = '#fff', edge = INK, w = size * 0.2, align = 'center' } = {}) {
  g.textAlign = align; g.textBaseline = 'middle'; g.lineJoin = 'round';
  do { g.font = `800 ${size}px "Baloo 2", sans-serif`; size -= 2; } while (g.measureText(s).width > max && size > 18);
  if (edge) { g.lineWidth = w; g.strokeStyle = edge; g.strokeText(s, x, y); }
  g.fillStyle = fill; g.fillText(s, x, y);
}
function pill(g, s, x, y, size) {
  g.font = `700 ${size}px "Baloo 2", sans-serif`;
  const w = g.measureText(s).width + size * 1.4;
  g.fillStyle = '#ffd93d'; g.beginPath(); g.roundRect(x - w / 2, y - size * 0.8, w, size * 1.6, size * 0.8); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText(s, x, y + size * 0.06);
}
/** Videonun üstündeki yazılar. */
export const overlay = (clip, name) => (g, w, h) => {
  const u = Math.min(w, h) / 720;
  text(g, MOMENTS[clip.kind][0], w / 2, 84 * u, 70 * u, w - 60 * u);
  text(g, name, w / 2, 146 * u, 34 * u, w - 80 * u);
  text(g, 'Parkur Online', w / 2, h - 96 * u, 42 * u, w - 60 * u);
  pill(g, location.host, w / 2, h - 44 * u, 26 * u);
};

/** Kare kart: karakter, başlık ve oyunun adresi. */
export async function makeCard({ look, color, name, title, sub }) {
  await document.fonts.load('800 60px "Baloo 2"', 'AıİşğĞ').catch(() => {});
  const N = 1080, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    r.setSize(N, N, false);
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50), sun = new THREE.DirectionalLight('#fff', 2.2);
    sun.position.set(-3, 6, -5); sc.add(new THREE.HemisphereLight('#ffffff', '#b7a5e0', 2.1), sun);
    const b = new Bean(color, '', look); sc.add(b.root);
    b.emote('emo_clap');
    for (let i = 0; i < 9; i++) b.update(0.05, ANIM.IDLE);
    b.root.rotation.y = Math.PI + 0.35;
    cam.position.set(0, 1.35, -5.3); cam.lookAt(0, 0.95, 0);
    r.render(sc, cam);
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), sky = g.createLinearGradient(0, 0, 0, N);
    sky.addColorStop(0, '#6f5be0'); sky.addColorStop(0.55, '#ff7fb0'); sky.addColorStop(1, '#ffd08a');
    g.fillStyle = sky; g.fillRect(0, 0, N, N);
    g.save(); g.translate(N / 2, 600); g.fillStyle = 'rgba(255,255,255,.16)';
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(-110, -1100); g.lineTo(110, -1100); g.fill(); }
    g.restore();
    const C = ['#ffd93d', '#5cc6e8', '#8be04e', '#fff', '#ff5d8f'];
    for (let i = 0; i < 70; i++) { g.save(); g.translate((i * 397) % N, (i * 211) % 820); g.rotate(i); g.fillStyle = C[i % 5]; g.fillRect(-11, -6, 22, 12); g.restore(); }
    g.fillStyle = 'rgba(43,27,77,.25)'; g.beginPath(); g.ellipse(N / 2, 838, 210, 34, 0, 0, 7); g.fill();
    g.drawImage(r.domElement, 130, 190, 820, 820);
    text(g, title, N / 2, 112, 112, N - 90); text(g, name, N / 2, 210, 58, N - 160, { fill: '#ffd93d' });
    g.fillStyle = INK; g.fillRect(0, 900, N, 180);
    text(g, 'Parkur Online', 52, 968, 72, 520, { align: 'left', edge: null });
    text(g, sub, 54, 1032, 32, 560, { align: 'left', edge: null, fill: '#d9ccff' });
    pill(g, location.host, 836, 990, 34);
    b.dispose();
    return await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  } finally { r.dispose(); r.forceContextLoss(); }
}

/** Paylaşma penceresi. ctx: { ui, game, el, button, toast, count } */
export class Share {
  constructor(ctx) { Object.assign(this, ctx); this.url = null; }
  get clip() { return this.game.replay.best; }
  drop() { if (this.url) URL.revokeObjectURL(this.url); this.url = null; }
  open(card) {
    const { ui, el, button } = this, opt = (t, s, fn, cls) => ui.option(t, s, fn, cls);
    if (!this.clip && card) { this.card(card); return; }
    ui.sheet('share', 'Paylaş', [
      this.clip && opt('Tekrar videosu', `${MOMENTS[this.clip.kind][0].replace('!', '')}, ${mapAt(this.clip.map).name}. Beş saniyede hazırlanır.`, () => this.video(), 'main'),
      card && opt('Kart', 'Karakterin ve sonucun, kare resim olarak.', () => this.card(card)),
      el('p', 'sub', 'Diğer oyuncuların isimleri görünmez. Dosya cihazında hazırlanır, hiçbir yere yüklenmez.'),
      button('btn', 'Oyun bağlantısını kopyala', () => this.copy()),
    ].filter(Boolean));
  }
  async copy() {
    try { await navigator.clipboard.writeText(link()); this.toast('Bağlantı kopyalandı'); this.count(); } catch { this.toast(link()); }
  }
  async video() {
    const { ui, el, game } = this, clip = this.clip, tall = innerHeight > innerWidth, cv = el('canvas', 'film');
    if (!clip || this.busy) return;
    Object.assign(cv, tall ? { width: 720, height: 1280 } : { width: 1280, height: 720 });
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Tekrar kaydediliyor');
    ui.sheet('share', 'Video hazırlanıyor', [cv, el('p', 'sub', 'Tekrar oynarken kaydediliyor, birkaç saniye sürer.')]);
    this.busy = true;
    await document.fonts.load('800 60px "Baloo 2"', 'AıİşğĞ').catch(() => {});
    let blob = null;
    this.types ||= videoTypes();
    for (let i = 0; i < 3 && this.types.length && ui.sheetId === 'share'; i++) {
      try { blob = await game.replay.film(clip, cv, overlay(clip, ui.shareName), this.types[0]); } catch (e) { console.warn('[paylaş]', e); }
      if (blob?.size > 20000 || !game.room) break;
      this.types.shift();
    }
    this.busy = false;
    if (ui.sheetId !== 'share') return;
    if (blob?.size > 20000) { this.ready(blob, `parkur-online.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`); return; }
    // Video kaydı olmayan tarayıcıda son kare resim olarak verilir
    cv.toBlob((b) => { if (b) this.ready(b, 'parkur-online.png', 'Bu tarayıcı video kaydedemiyor, anın resmini hazırladım.'); }, 'image/png');
  }
  async card(card) {
    const { ui, el } = this;
    ui.sheet('share', 'Kart hazırlanıyor', [el('p', 'empty', 'Bir saniye…')]);
    const blob = await makeCard(card).catch((e) => { console.warn('[kart]', e); return null; });
    if (ui.sheetId !== 'share') return;
    if (blob) this.ready(blob, 'parkur-online.png'); else ui.sheet('share', 'Paylaş', [el('p', 'empty', 'Kart bu tarayıcıda hazırlanamadı.')]);
  }
  /** Dosya hazır. Paylaşma penceresi yeni bir dokunuş ister, o yüzden ayrı düğmedir. */
  ready(blob, name, note = '') {
    const { ui, el, button } = this, film = blob.type.startsWith('video'), file = new File([blob], name, { type: blob.type });
    this.drop(); this.url = URL.createObjectURL(blob);
    const v = el(film ? 'video' : 'img', 'film');
    if (film) Object.assign(v, { src: this.url, loop: true, muted: true, autoplay: true, playsInline: true, controls: false }); else Object.assign(v, { src: this.url, alt: 'Paylaşılacak resim' });
    const save = () => { const a = el('a'); a.href = this.url; a.download = name; a.click(); this.count(); };
    const can = navigator.canShare?.({ files: [file] });
    ui.sheet('share', film ? 'Videon hazır' : 'Resmin hazır', [
      v, note && el('p', 'sub', note),
      can && button('btn', 'Gönder', async () => {
        try { await navigator.share({ files: [file], text: `Parkur Online oynuyorum, sen de gel: ${link()}` }); this.count(); } catch (e) { if (e.name !== 'AbortError') { this.toast('Paylaşılamadı, dosya indiriliyor'); save(); } }
      }),
      button(can ? 'btn alt' : 'btn', 'Cihaza kaydet', save), button('btn small', 'Bağlantıyı kopyala', () => this.copy()),
    ].filter(Boolean));
  }
}
