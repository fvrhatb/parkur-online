// Yetkili uyarısı: oyuncu "Okudum" diyene kadar kapanmaz; yarış sırasında bekler, tur bitince açılır.
import { freeMouse } from './input.js';

export class Warning {
  /** busy(): oyuncu şu an yarışıyor mu. */
  constructor(account, { busy, sound, toast }) {
    Object.assign(this, { account, busy, sound, toast });
    this.box = document.getElementById('warning');
    this.box.addEventListener('cancel', (e) => e.preventDefault());
    // Tarayıcı ikinci Esc'te pencereyi zorla kapatabilir
    this.box.addEventListener('close', () => { this.id = 0; setTimeout(() => this.sync(), 300); });
    document.getElementById('warningOk').addEventListener('click', () => this.read());
  }
  get next() { return this.account.me?.nick ? this.account.me.warnings?.[0] : null; }
  sync() {
    const w = this.next;
    if (!w) { if (this.box.open) this.box.close(); return; }
    if (this.busy() || this.id === w.id) return;
    this.id = w.id;
    document.getElementById('warningText').textContent = w.text;
    document.getElementById('warningAt').textContent = new Date(w.at).toLocaleString('tr', { dateStyle: 'long', timeStyle: 'short' });
    freeMouse();
    if (!this.box.open) this.box.showModal();
    this.sound('out');
  }
  async read() {
    const b = document.getElementById('warningOk');
    b.disabled = true;
    try { await this.account.act('/me/warning', { id: this.id }); } catch (e) { this.toast(e.message); }
    b.disabled = false;
  }
}
