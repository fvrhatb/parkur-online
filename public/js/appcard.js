// Ana ekrandaki "uygulamamız çıktı" kartı. Yalnızca Windows'ta, tarayıcıdan girenlere görünür.
const KEY = 'parkur.uygkart', DAY = 86400e3;
/** Kapatınca kaç gün beklenir: her kapatışta biraz daha uzar. */
export const REST = [7, 14, 30];
const INSTALLED = 60, SEEN = 1;   // yükleye basınca; hiç dokunmadan oyuna girince
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const save = (n, days) => { try { localStorage.setItem(KEY, JSON.stringify({ n, until: Date.now() + days * DAY })); } catch { /* gizli mod */ } };

export class AppCard {
  /** free(): ekranda başka pencere yokken true. */
  constructor({ free, sound }) {
    this.box = document.getElementById('appCard'); this.free = free; this.done = false;
    const close = () => { const n = Number(load().n) || 0; save(n + 1, REST[Math.min(n, REST.length - 1)]); this.hide(); sound('click'); };
    for (const b of this.box.querySelectorAll('button')) b.addEventListener('click', close);
    this.box.querySelector('a').addEventListener('click', () => { save(Number(load().n) || 0, INSTALLED); this.hide(); });
  }
  /** live: yayındaki uygulama; owned: üye uygulamayı zaten kullanmış. */
  offer(live, owned) {
    this.ok = !!live && !owned && /Windows NT/.test(navigator.userAgent) && !window.parkurApp && !new URLSearchParams(location.search).get('oda');
    if (!this.ok) { this.hide(); return; }
    if (this.done || this.wait) return;
    const look = () => {
      this.wait = 0;
      if (!this.ok || this.done || Number(load().until) > Date.now()) return;
      if (!this.free()) { this.wait = setTimeout(look, 3000); return; }
      this.done = true; save(Number(load().n) || 0, SEEN);
      const img = this.box.querySelector('img'), show = () => { if (this.ok && this.free()) this.box.hidden = false; else this.done = false; };
      img.onload = img.onerror = show; img.src = '/uygulama-kart.webp';
    };
    this.wait = setTimeout(look, 3500);
  }
  hide() { this.box.hidden = true; }
}
