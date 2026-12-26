'use strict';
// Ekran görüntüsü ve tekrar videosu. Klasörü ve dosya adını sayfa değil uygulama belirler.
const { app, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const KEEP = 20, MAX = 80 * 1024 * 1024;
const DIRS = { shots: 'pictures', clips: 'videos' };
const dirOf = (k) => path.join(app.getPath(DIRS[k]), 'Parkur Online');
const two = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${two(d.getSeconds())}`;

async function write(kind, name, buf) {
  const dir = dirOf(kind); await fs.promises.mkdir(dir, { recursive: true });
  const { name: base, ext } = path.parse(name); let file = path.join(dir, name);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i})${ext}`);
  await fs.promises.writeFile(file, buf);
  return file;
}
async function shot(contents) {
  const img = await contents.capturePage();
  if (img.isEmpty()) return null;
  const file = await write('shots', `Parkur Online ${stamp()}.png`, img.toPNG());
  return { name: path.basename(file), url: `data:image/jpeg;base64,${img.resize({ width: 240 }).toJPEG(75).toString('base64')}` };
}
/** En çok KEEP video kalır; yalnızca uygulamanın kendi yazdıkları silinir. */
async function clip(store, data, ext, kind) {
  const buf = Buffer.from(data);
  if (!['mp4', 'webm'].includes(ext) || buf.length < 1000 || buf.length > MAX) return null;
  const title = String(kind || 'Tekrar').replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 30) || 'Tekrar';
  const file = await write('clips', `${title} ${stamp()}.${ext}`, buf), list = [...store.data.clipFiles, file];
  while (list.length > KEEP) await fs.promises.rm(list.shift(), { force: true }).catch(() => {});
  store.save({ clipFiles: list });
  return path.basename(file);
}
async function open(kind) { if (!Object.hasOwn(DIRS, kind)) return; const d = dirOf(kind); await fs.promises.mkdir(d, { recursive: true }); shell.openPath(d); }
module.exports = { shot, clip, open };
