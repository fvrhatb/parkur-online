'use strict';
// Discord durumu. Bilgisayarda açık olan Discord'a yerel kanaldan yazılır; internete bir şey gönderilmez, şifre ya da jeton gerekmez.
const net = require('net');
const crypto = require('crypto');

const HELLO = 0, FRAME = 1, CLOSE = 2, PING = 3, PONG = 4;
const pack = (op, data) => { const b = Buffer.from(JSON.stringify(data)), h = Buffer.alloc(8); h.writeUInt32LE(op, 0); h.writeUInt32LE(b.length, 4); return Buffer.concat([h, b]); };

class Discord {
  /** base: kanal adının başı (deneme için değiştirilebilir) */
  constructor(id, { base = '\\\\?\\pipe\\discord-ipc-', retry = 30000 } = {}) { Object.assign(this, { id, base, retry, on: false, act: null, sock: null, ready: false, sentAt: 0, timer: null, again: null }); }
  enable(v) { v = v && !!this.id; if (v === this.on) return; this.on = v; if (v) this.find(0); else this.stop(); }
  stop() {
    clearTimeout(this.timer); clearTimeout(this.again); this.timer = null;
    if (this.sock && this.ready) { try { this.sock.write(this.frame(null)); } catch { /* kapanmış */ } }
    this.sock?.end(); this.sock = null; this.ready = false;
  }
  later() { clearTimeout(this.again); if (this.on) { this.again = setTimeout(() => this.find(0), this.retry); this.again.unref?.(); } }
  find(i) {
    if (!this.on || this.sock) return;
    if (i > 9) { this.later(); return; }
    const s = net.connect(this.base + i); let buf = Buffer.alloc(0), open = false;
    s.once('connect', () => { if (!this.on || this.sock) { s.destroy(); return; } open = true; this.sock = s; s.write(pack(HELLO, { v: 1, client_id: this.id })); });
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      while (buf.length >= 8) {
        const op = buf.readUInt32LE(0), n = buf.readUInt32LE(4);
        if (n > 1e6) { s.destroy(); return; }
        if (buf.length < 8 + n) break;
        const body = buf.subarray(8, 8 + n); buf = buf.subarray(8 + n);
        if (op === PING) { const h = Buffer.alloc(8); h.writeUInt32LE(PONG, 0); h.writeUInt32LE(n, 4); s.write(Buffer.concat([h, body])); continue; }
        if (op === CLOSE) { s.destroy(); return; }
        let m = null; try { m = JSON.parse(body); } catch { continue; }
        if (m.evt === 'READY') { clearTimeout(this.timer); this.timer = null; this.ready = true; this.sentAt = 0; this.push(); }
        if (m.evt === 'ERROR') this.error = m.data?.message;
      }
    });
    s.on('error', () => {});
    s.once('close', () => { if (open) { if (this.sock === s) { this.sock = null; this.ready = false; this.later(); } } else this.find(i + 1); });
  }
  frame(activity) { return pack(FRAME, { cmd: 'SET_ACTIVITY', nonce: crypto.randomUUID(), args: { pid: process.pid, activity } }); }
  /** Oyuncunun ne yaptığı: { details, state, start } */
  set(a) {
    const t = (v) => { const s = String(v ?? '').slice(0, 100); return s.length >= 2 ? s : undefined; };
    this.act = a && { details: t(a.details), state: t(a.state), timestamps: Number.isFinite(a.start) ? { start: Math.round(a.start) } : undefined, assets: { large_image: 'logo', large_text: 'Parkur Online' }, instance: false };
    this.push();
  }
  /** Discord 20 saniyede en çok 5 değişiklik kabul eder. */
  push() {
    if (!this.ready || !this.act || this.timer) return;
    const wait = this.sentAt + 4500 - Date.now();
    if (wait > 0) { this.timer = setTimeout(() => { this.timer = null; this.push(); }, wait); return; }
    this.sentAt = Date.now(); this.sock.write(this.frame(this.act));
  }
}
module.exports = { Discord };
