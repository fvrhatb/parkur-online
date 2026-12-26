'use strict';
// Kareleri oynatır. Konumu ve ne yapacağını uygulama belirler (beyin.js).
const cv = document.getElementById('c'), g = cv.getContext('2d'), box = document.getElementById('b'), dpr = Math.min(2, devicePixelRatio || 1);
let M = null, k = 1, side = 0, cells = [], hal = { act: 'idle', dir: 1, look: -1 }, i = 0, t = 0, pi = 0, px = 0, zz = 0;

async function setup({ data, meta, size, talk, unit }) {
  M = meta; k = size; side = Math.round(meta.view * unit * k * dpr);
  document.body.style.paddingTop = talk + 'px'; cv.width = Math.round(innerWidth * dpr); cv.height = side; cv.style.height = side / dpr + 'px';
  // Büyük resim bir kez ekran boyutunda karelere bölünür, sonra bellekten atılır
  const bmp = await createImageBitmap(new Blob([data], { type: 'image/webp' })), n = Math.max(...Object.values(meta.acts).map((a) => a[0] + a[1]));
  const list = [];
  for (let j = 0; j < n; j++) {
    const c = document.createElement('canvas'); c.width = c.height = side; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(bmp, (j % meta.cols) * meta.cell, Math.floor(j / meta.cols) * meta.cell, meta.cell, meta.cell, 0, 0, side, side); list.push(c);
  }
  bmp.close(); cells = list; draw();
}
function put(n, x, flip) {
  g.save(); g.translate(x, 0); if (flip) g.scale(-1, 1); g.drawImage(cells[n], -side / 2, 0); g.restore();
}
function draw() {
  if (!cells.length) return;
  g.clearRect(0, 0, cv.width, cv.height);
  const mid = cv.width / 2, a = M.acts[hal.look >= 0 ? 'look' : hal.act], flip = hal.dir < 0, sit = hal.act === 'held' || hal.act === 'fall';
  // Yol arkadaşı yürürken arkada, dururken yanda; sahibi havadayken aşağıda bekleyemez, onunla gider
  if (M.pet) { const p = M.acts[hal.act === 'walk' || sit ? 'pwalk' : 'pidle'], want = -hal.dir * side * 0.31; px += (want - px) * (px ? 0.3 : 1); put(p[0] + pi % p[1], mid + px, flip); }
  put(a[0] + (hal.look >= 0 ? hal.look : a[3] ? i % a[1] : Math.min(i, a[1] - 1)), mid, flip && hal.look < 0);
  if (hal.act === 'sleep') { // uyku harfleri
    g.fillStyle = '#fff'; g.strokeStyle = '#2b1b4d'; g.lineWidth = 3 * dpr; g.lineJoin = 'round';
    for (let j = 0; j < 3; j++) { const u = ((zz + j) % 3) / 3, s = (10 + u * 9) * k * dpr; g.font = `800 ${s}px "Baloo 2", sans-serif`; g.globalAlpha = 1 - u * 0.7; const x = mid + (24 + u * 22) * k * dpr, y = side * (0.5 - u * 0.24); g.strokeText('z', x, y); g.fillText('z', x, y); }
    g.globalAlpha = 1;
  }
}
/** Her hareket kendi hızında çizilir; dururken saniyede birkaç kare yeter. */
function tick() {
  clearTimeout(t);
  const a = M?.acts[hal.act]; if (!a) { t = setTimeout(tick, 200); return; }
  i++; pi++; if (hal.act === 'sleep') zz = (zz + 0.34) % 3;
  draw(); t = setTimeout(tick, 1000 / (hal.act === 'idle' && hal.look >= 0 && !M.pet ? 1 : a[2]));
}
dost.on('kur', (d) => setup(d).catch((e) => console.error(e)));
dost.on('hal', (h) => { if (h.act !== hal.act) i = -1; hal = h; tick(); });
dost.on('baloncuk', (n) => {
  box.hidden = !n; if (!n) return;
  box.querySelector('strong').textContent = n.title; box.querySelector('small').textContent = n.body; box.querySelector('.go').textContent = n.act;
  box.style.transform = `translateX(${n.shift}px)`; box.style.setProperty('--ok', `${-n.shift}px`);
});
box.querySelector('.go').addEventListener('click', () => dost.answer(true));
box.querySelector('.x').addEventListener('click', () => dost.answer(false));
let down = false;
cv.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; down = true; cv.setPointerCapture(e.pointerId); dost.grab(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, () => { if (!down) return; down = false; dost.drop(); });
cv.addEventListener('dblclick', () => dost.open());
addEventListener('contextmenu', (e) => { e.preventDefault(); dost.menu(); });
document.fonts.load('800 16px "Baloo 2"').finally(() => dost.ready()); tick();
