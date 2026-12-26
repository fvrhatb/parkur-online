'use strict';
// Kurulum ve kaldırma ekranlarını derler: Windows'la gelen C# derleyicisi yeter, ek program istemez.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const at = (...p) => path.join(__dirname, ...p);

/** main: kaynak dosya, scenes: gömülen sahneler, res: [dosya, ad] ya da { ad: metin }, test: ekran resmi alabilen deneme derlemesi */
function compile({ main, title, version, out, scenes, files = [], texts, test }) {
  const net = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319'), csc = path.join(net, 'csc.exe');
  if (!fs.existsSync(csc)) throw new Error('C# derleyicisi yok: ' + csc);
  const tmp = path.join(path.dirname(out), '.' + main); fs.mkdirSync(tmp, { recursive: true });
  const put = (n, t) => { const f = path.join(tmp, n); fs.writeFileSync(f, t); return f; };
  const res = [...files, ...Object.entries(texts).map(([k, v]) => [put(k, String(v)), k]), ...fs.readdirSync(at('yazi')).map((f) => [at('yazi', f), f]),
    ...fs.readdirSync(at('kare')).filter((f) => f.endsWith('.jpg') && scenes.includes(f.split('-')[0])).map((f) => [at('kare', f), f.slice(0, -4)])];
  const info = put('bilgi.cs', `using System.Reflection;[assembly:AssemblyTitle("${title}")][assembly:AssemblyProduct("Parkur Online")][assembly:AssemblyCompany("Parkur Online")][assembly:AssemblyVersion("${version}.0")][assembly:AssemblyFileVersion("${version}.0")][assembly:System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.6.2")]`);
  const args = ['/nologo', ...(test ? ['/define:DENEME'] : []), '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001', `/out:"${out}"`, `/win32icon:"${at('simge.ico')}"`, `/win32manifest:"${at('kur.manifest')}"`,
    ...['PresentationCore', 'PresentationFramework', 'WindowsBase'].map((d) => `/r:"${path.join(net, 'WPF', d + '.dll')}"`), '/r:System.Xaml.dll', '/r:System.dll', '/r:System.Core.dll',
    ...res.map(([f, n]) => `/resource:"${f}",${n}`), `"${at(main)}"`, `"${at('Ortak.cs')}"`, `"${info}"`];
  const rsp = put('kur.rsp', '\ufeff' + args.join('\r\n'));
  try { execFileSync(csc, ['/noconfig', '@' + rsp], { stdio: 'pipe' }); } catch (e) { throw new Error(`${main} derlenemedi:\n` + e.stdout); }
  fs.rmSync(tmp, { recursive: true, force: true });
  return out;
}
/** folder ve name: kurulu klasörün ve exe'nin adı. paket: NSIS exe, acik: kurulu klasörün boyutu (bayt) */
const installer = ({ paket, acik, site, folder, name, ...o }) => compile({ ...o, main: 'Kur.cs', title: 'Parkur Online Kurulumu', scenes: ['bekle', 'kos', 'son'], files: [[paket, 'paket']], texts: { surum: o.version, boyut: acik, site, klasor: folder, ad: name } });
/** Uygulamayla birlikte kurulan kaldırma ekranı. */
const remover = ({ site, folder, name, ...o }) => compile({ ...o, main: 'Kaldir.cs', title: 'Parkur Online Kaldırma', scenes: ['uzgun', 'veda'], texts: { site, klasor: folder, ad: name } });
module.exports = { installer, remover };
