'use strict';
// Uygulamanın içindeki yükleme ekranını sitedekinden üretir; ikisi hep aynı görünür. Simgeyi de kopyalar.
const fs = require('fs');
const path = require('path');
const at = (...p) => path.join(__dirname, ...p), pub = (...p) => at('..', 'public', ...p);

for (const d of ['yerel', 'simge']) fs.mkdirSync(at(d), { recursive: true });
const html = fs.readFileSync(pub('index.html'), 'utf8'), a = html.indexOf('<div id="boot">'), b = html.indexOf('<script>', a);
if (a < 0 || b < 0) throw new Error('index.html içinde yükleme ekranı bulunamadı');
const scene = html.slice(a, b).replace(/<a href="\/">.*?<\/a>/, '');
const fonts = ['latin-ext', 'latin'].map((k, i) => {
  const f = `baloo-2-${k}-wght-normal.woff2`; fs.copyFileSync(at('..', 'node_modules', '@fontsource-variable', 'baloo-2', 'files', f), at('yerel', f));
  return `@font-face { font-family: "Baloo 2"; font-weight: 400 800; src: url("${f}") format("woff2"); unicode-range: ${i ? 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02DC, U+2000-206F, U+20AC, U+2122' : 'U+0100-02FF, U+1E00-1EFF, U+20A0-20CF'}; }`;
}).join('\n');
fs.writeFileSync(at('yerel', 'acilis.html'), `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>Parkur Online</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src file:; img-src data:; script-src file:">
<style>
${fonts}
:root { --ink: #2b1b4d; --sun: #ffd93d; --sund: #d19a00; --pink: #ff5d8f; --pinkd: #c9305f; } * { box-sizing: border-box; margin: 0; } body { font-family: "Baloo 2", sans-serif; color: var(--ink); overflow: hidden; }
${fs.readFileSync(pub('boot.css'), 'utf8')}
#again { display: none; font: inherit; font-weight: 700; color: var(--ink); cursor: pointer; border: 0; border-radius: 16px; padding: 8px 22px; margin-top: 10px; background: var(--sun); box-shadow: 0 5px 0 var(--sund); }
.off #again { display: inline-block; }
</style></head>
<body>${scene.replace('</p>', '</p><button id="again" type="button">Yeniden dene</button>')}<script src="acilis.js"></script></body></html>
`);
fs.writeFileSync(at('yerel', 'acilis.js'), `// hazirla.js üretir
const app = window.parkurApp, tip = document.getElementById('bootTip'), fill = document.querySelector('#boot .fill');
fill.style.transform = 'translateX(-95%)'; tip.textContent = 'Oyuna bağlanılıyor';
app.on('offline', ({ online }) => { document.body.classList.add('off'); tip.textContent = online ? 'Oyuna şu an ulaşılamıyor. Birkaç saniyede bir yeniden deniyorum.' : 'İnternet bağlantın yok. Bağlanınca oyun kendiliğinden açılır.'; });
document.getElementById('again').addEventListener('click', () => { tip.textContent = 'Yeniden deneniyor'; app.retry(); });
`);
// Masaüstü arkadaşının penceresi
fs.copyFileSync(at('kaynak', 'arkadas.js'), at('yerel', 'arkadas.js'));
fs.writeFileSync(at('yerel', 'arkadas.html'), `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>Parkur Online arkadaşın</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src file:; img-src blob:; script-src file:">
<style>
${fonts}
* { box-sizing: border-box; margin: 0; } html, body { height: 100%; overflow: hidden; background: transparent; user-select: none; font-family: "Baloo 2", sans-serif; }
#c { display: block; width: 100%; cursor: grab; } #c:active { cursor: grabbing; }
#b { position: absolute; left: 0; right: 0; top: 0; margin: 0 auto; width: 270px; height: 92px; padding: 8px 12px; color: #2b1b4d; background: #fff; border: 3px solid #2b1b4d; border-radius: 18px; display: grid; grid-template-columns: 1fr auto; column-gap: 8px; align-items: center; }
#b[hidden] { display: none; }
#b::after { content: ""; position: absolute; left: calc(50% + var(--ok, 0px)); bottom: -10px; width: 14px; height: 14px; margin-left: -7px; background: #fff; border: solid #2b1b4d; border-width: 0 3px 3px 0; transform: rotate(45deg); }
#b div { min-width: 0; } #b strong, #b small { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; line-height: 1.15; } #b strong { font-size: 15px; } #b small { font-size: 13px; -webkit-line-clamp: 1; margin-top: 2px; }
#b button { font: inherit; cursor: pointer; border: 0; } #b .go { font-weight: 700; font-size: 15px; color: #2b1b4d; background: #ffd93d; border-radius: 12px; padding: 5px 13px; box-shadow: 0 3px 0 #d19a00; }
#b .x { position: absolute; right: 5px; top: 3px; width: 22px; height: 22px; font: 700 12px/1 system-ui, sans-serif; background: none; color: #6b5a92; }
</style></head>
<body><div id="b" role="status" hidden><div><strong></strong><small></small></div><button class="go" type="button"></button><button class="x" type="button" aria-label="Kapat">✕</button></div><canvas id="c"></canvas><script src="arkadas.js"></script></body></html>
`);
fs.copyFileSync(pub('simge-512.png'), at('simge', 'simge.png'));
console.log('yerel ekran hazır');
