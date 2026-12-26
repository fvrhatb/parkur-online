'use strict';
// Öndeki program ekranı tamamen kaplıyor mu. Windows'a yalnızca pencerenin yeri ve biçimi sorulur; adı ve içeriği okunmaz.
// Saydam, tıklama geçiren katmanlar (başka masaüstü süsleri) tam ekran sayılmaz; "kullanıcı meşgul mü" sorusu onları ayıramıyor.
let api;
function load() {
  const koffi = require('koffi'), u = koffi.load('user32.dll');
  koffi.struct('RECT', { left: 'int', top: 'int', right: 'int', bottom: 'int' }); koffi.struct('MONITORINFO', { cbSize: 'uint32', rcMonitor: 'RECT', rcWork: 'RECT', dwFlags: 'uint32' });
  const f = (s) => u.func(s);
  return {
    size: koffi.sizeof('MONITORINFO'), front: f('intptr_t __stdcall GetForegroundWindow()'), shell: f('intptr_t __stdcall GetShellWindow()'), owner: f('uint32 __stdcall GetWindowThreadProcessId(intptr_t w, _Out_ uint32 *pid)'),
    rect: f('bool __stdcall GetWindowRect(intptr_t w, _Out_ RECT *r)'), long: f('int __stdcall GetWindowLongW(intptr_t w, int i)'), zoomed: f('bool __stdcall IsZoomed(intptr_t w)'),
    monitor: f('intptr_t __stdcall MonitorFromWindow(intptr_t w, uint32 f)'), info: f('bool __stdcall GetMonitorInfoW(intptr_t m, _Inout_ MONITORINFO *i)'),
  };
}
const STYLE = -16, EX = -20, CAPTION = 0xc00000, THROUGH = 0x20, NOACTIVATE = 0x8000000;
/** Ekranı kaplayan pencerenin ortası (fiziksel piksel) ya da null. */
function fullscreen() {
  if (api === undefined) { try { api = load(); } catch (e) { api = null; console.error('[arkadaş] tam ekran bilgisi alınamıyor:', e.message); } }
  if (!api) return null;
  try {
    const w = api.front(); if (!w || w === api.shell()) return null;
    // Masaüstü bazen kabuğun başka bir penceresinde durur
    const a = [0], b = [0]; api.owner(w, a); api.owner(api.shell(), b); if (a[0] === b[0]) return null;
    if (api.long(w, EX) & (THROUGH | NOACTIVATE) || (api.zoomed(w) && api.long(w, STYLE) & CAPTION)) return null;
    const r = {}, i = { cbSize: api.size, rcMonitor: { left: 0, top: 0, right: 0, bottom: 0 }, rcWork: { left: 0, top: 0, right: 0, bottom: 0 }, dwFlags: 0 };
    if (!api.rect(w, r) || !api.info(api.monitor(w, 2), i)) return null;
    const m = i.rcMonitor;
    return r.left <= m.left && r.top <= m.top && r.right >= m.right && r.bottom >= m.bottom ? { x: (m.left + m.right) >> 1, y: (m.top + m.bottom) >> 1 } : null;
  } catch { return null; }
}
module.exports = { fullscreen };
