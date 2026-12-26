// Sistem testi (Windows uygulaması): bilgisayarın parçalarını gösterir, gerçek oyun sahnesini her kalitede çizer, ayarı kendisi seçer.
// Ekranın yenileme hızı burada sınır değildir: bir ekran karesinde sığdığı kadar çizilir ve her çizimin bitmesi beklenir.
import { decide, gpuName, cpuName, NOTES } from '/shared/sinama.js';
import { MAPS } from '/shared/maps.js';
import { SETS } from '/shared/cosmetics.js';
import { Bean, ANIM } from './player.js';
import { el, button } from './ui.js';
import { setPref } from './prefs.js';
import { play } from './audio.js';

const KEY = 'parkur.test', VER = 1, WARM = 350, RUN = 1500, SLICE = 24;
const STEPS = ['low', 'mid', 'high', 'ultra'];
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* gizli mod */ } };
export const lastTest = () => { const t = read(); return t?.v === VER && t.quality ? t : null; };
const gpuOf = (game) => { const gl = game.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return gpuName(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); };
/** İlk açılışta ve ekran kartı değişince gerekir. Yarıda kalan (çöken) test en fazla bir kez daha denenir. */
export function testDue(game) { const t = read(); return !t || t.v !== VER || (t.quality ? t.gpu !== gpuOf(game) : t.tries < 2); }

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Sahne: engelli bir harita, 19 kostümlü koşan karakter, baştan sona uçan kamera. */
function build(game) {
  game.loadMap(Math.max(0, MAPS.findIndex((m) => m.id === 'meyve')), 7);
  const beans = [], looks = SETS.filter((s) => !s.rank).map((s) => s.look);
  for (let i = 0; i < 19; i++) {
    const b = new Bean(i % 10); b.setLook(looks[i % looks.length]); game.scene.add(b.root); beans.push(b);
  }
  const len = game.map.endZ || 80; let t = 0;
  const step = (dt) => {
    t += dt;
    const z = 4 + (t * 5) % Math.max(20, len - 30), cam = game.camera, sway = Math.sin(t * 0.5);
    beans.forEach((b, i) => {
      b.root.position.set(((i % 5) - 2) * 1.7, Math.max(0, Math.sin(t * 5 + i * 1.7)) * 0.7, z + 3 + Math.floor(i / 5) * 2.4); b.root.rotation.y = Math.PI + sway * 0.3;
      b.lite(game.quality.lite); b.update(dt, i % 3 ? ANIM.RUN : ANIM.AIR, true);
    });
    cam.position.set(sway * 5, 4.6, z - 5); cam.lookAt(0, 1, z + 6);
    game.course.update(t, dt, cam.position.z, game.far);
    game.sky.position.copy(cam.position);
    game.sun.target.position.set(0, 0, z + 8); game.sun.position.set(-14, 38, z - 8);
    game.renderer.render(game.scene, cam);
  };
  return { step, end() { for (const b of beans) { b.root.removeFromParent(); b.dispose(); } } };
}
/** Bir kalitede ölçüm: kare/sn. */
function measure(game, scene, level, tell) {
  game.quality.force(level);
  const gl = game.renderer.getContext(), px = new Uint8Array(4); let n = 0, spent = 0, from = 0, told = 0, batch = 1;
  return new Promise((done) => {
    game.probe = (now) => {
      from ||= now;
      const warm = now - from < WARM, t0 = performance.now(), k = batch;
      // Kareler oyundaki gibi art arda yollanır; sondaki readPixels ekran kartının hepsini bitirmesini bekletir
      for (let i = 0; i < k; i++) { scene.step(1 / 60); gl.flush(); }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const d = performance.now() - t0;
      batch = Math.max(1, Math.min(40, Math.round((k * SLICE) / d)));
      if (warm) return;
      n += k; spent += d;
      if (now - told > 120) { told = now; tell((n * 1000) / spent, Math.min(1, (now - from - WARM) / RUN)); }
      if (now - from > WARM + RUN) { game.probe = null; done((n * 1000) / spent); }
    };
  });
}

let busy = false;
/** Testi çalıştırır; pencere kapanınca biter. app: masaustu köprüsü. hold: sonuç ekranında bekle. */
export async function runTest({ app, game, onDone = () => {} }) {
  if (busy) return;
  busy = true; document.body.dataset.test = '1';
  const old = read(); write({ v: VER, tries: (old?.quality ? 0 : old?.tries || 0) + 1 });
  const sys = await app.system?.().catch(() => null) || {}, gpu = gpuOf(game), hz = sys.hz || 60;
  const root = el('div'), card = el('div', 'glass'); root.id = 'sinama'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Sistem testi'); root.append(card);
  const title = el('h2', '', 'Bilgisayarını tanıyorum'), sub = el('p', 'sub', 'Oyunu sana göre ayarlıyorum. Yaklaşık 10 saniye sürer.');
  const parts = el('div', 'parts');
  for (const [k, v] of [['Ekran kartı', gpu], ['İşlemci', sys.cpu ? `${cpuName(sys.cpu)}, ${sys.cores} iş parçacığı` : 'Bilinmiyor'], ['Bellek', sys.ram ? `${sys.ram} GB` : 'Bilinmiyor'], ['Ekran', `${sys.width || screen.width}×${sys.height || screen.height}, ${hz} Hz`]]) {
    const d = el('div'); d.append(el('small', '', k), el('strong', '', v)); parts.append(d);
  }
  const bars = el('div', 'bars'), rows = {};
  for (const q of STEPS) { const d = el('div'), i = el('i'), v = el('b', '', ''), rail = el('span'); rail.append(i); d.append(el('em', '', NOTES[q].name), rail, v); bars.append(d); rows[q] = { d, i, v }; }
  const live = el('p', 'live'); live.append(el('b', '', '0'), el('span', '', ' kare/sn')); const num = live.firstChild;
  card.append(title, sub, parts, live, bars);
  if (sys.battery) card.append(el('p', 'sub', 'Şarja takılı değilsin. Pilde bilgisayar kendini kısar, sonuç düşük çıkabilir.'));
  document.body.append(root);
  let scene = null; const fps = {}, width = (f) => `${Math.min(100, (Math.log2(1 + f / 15) / Math.log2(1 + 1000 / 15)) * 100)}%`;
  try {
    await wait(1100);   // parçalar okunsun
    scene = build(game);
    const one = async (q) => {
      const r = rows[q]; if (r) { r.d.className = 'on'; sub.textContent = `${NOTES[q].name} görüntü deneniyor`; }
      fps[q] = await measure(game, scene, q, (f) => { num.textContent = Math.round(f); if (r) { r.i.style.width = width(f); r.v.textContent = Math.round(f); } });
      if (r) { r.d.className = 'ok'; r.v.textContent = Math.round(fps[q]); r.i.style.width = width(fps[q]); play('checkpoint'); }
      return fps[q];
    };
    for (const q of STEPS) {
      // Bu kademe zorluyorsa daha ağırını denemenin anlamı yok
      if (await one(q) < 45) { for (const x of STEPS.slice(STEPS.indexOf(q) + 1)) { rows[x].d.className = 'no'; rows[x].v.textContent = 'Ağır'; } break; }
    }
    if (fps.low < 45) await one('min');
  } finally { game.probe = null; scene?.end(); game.quality.force(null); }
  const R = decide(fps, hz);
  setPref('best', R.quality); setPref('quality', 'auto');
  await app.set('fps', R.cap); const now = await app.state(); onDone(now);
  write({ v: VER, gpu, hz, quality: R.quality, score: R.score, got: R.got, at: Date.now() });
  // Arkada kalan sahne: seçilen ayarla ana ekran
  game.map = null; game.loadMap(0, 0); game.resetWorld();
  const medal = el('div', 'medal', R.note); medal.dataset.note = R.note;
  const list = el('ul');
  for (const s of [`Görüntü: ${R.name}. Bu ayarda bilgisayarın ${R.got} kare/sn çizebiliyor.`,
    R.cap ? 'Kare hızı: 30, sabit ve takılmasız.' : R.got >= hz ? `Kare hızı: ekranının sınırı olan ${hz}.` : `Kare hızı: ${hz} Hz ekranında yaklaşık ${R.got}.`, ...(now.motionNow === 'on' ? ['Animasyonlar açık.'] : []), 'Oyun ağırlaşırsa görüntü kendiliğinden sadeleşir.']) list.append(el('li', '', s));
  const head = el('div', 'head'), txt = el('div'); txt.append(el('h2', '', `${R.score.toLocaleString('tr-TR')} puan`), el('p', '', R.text)); head.append(medal, txt);
  await new Promise((close) => {
    const go = button('btn big', 'Hadi oynayalım', close);
    card.classList.add('done'); card.replaceChildren(head, parts, bars, list, go, el('p', 'sub', 'İstediğin zaman Ayarlar\'dan değiştirebilir ya da testi yeniden çalıştırabilirsin. Bu bilgiler yalnızca bilgisayarında kalır.'));
    play('finish'); go.focus();
  });
  root.remove(); delete document.body.dataset.test; busy = false;
}
