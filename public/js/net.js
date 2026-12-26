import { options, tunnel } from './baglanti.js';
import { io } from '/socket.io/socket.io.esm.min.js';

export class Net {
  constructor() {
    // ?transport=polling: WebSocket'siz hosting davranışını denemek için
    const force = new URLSearchParams(location.search).get('transport');
    this.socket = io(force === 'polling' ? { transports: ['polling'] } : options);
    this.offset = 0; this.rtt = 0; this.samples = [];
    this.socket.on('connect', () => { this.samples = []; this.burst(); });
    setInterval(() => this.sync(), 2500);
  }
  burst() { for (let i = 0; i < 5; i++) setTimeout(() => this.sync(), i * 120); }
  sync() {
    if (!this.socket.connected) return;
    const a = performance.now();
    this.socket.emit('time', (server) => {
      const b = performance.now(), rtt = b - a;
      this.samples.push({ rtt, offset: server + rtt / 2 - b });
      if (this.samples.length > 10) this.samples.shift();
      const best = this.samples.reduce((m, s) => (s.rtt < m.rtt ? s : m));
      this.offset = best.offset;
      this.rtt = Math.round(rtt);
    });
  }
  /** Sunucu saati (ms). */
  now() { return performance.now() + this.offset; }
  get tunnel() { return tunnel; }
  get transport() { return this.socket.connected ? this.socket.io.engine.transport.name : null; }
  /** Giriş/çıkıştan sonra yeni çerezle bağlanır. */
  reconnect() { this.socket.disconnect().connect(); }
  on(ev, fn) { this.socket.on(ev, fn); }
  send(ev, ...args) { if (this.socket.connected) this.socket.emit(ev, ...args); }
  request(ev, data) {
    return new Promise((resolve) => {
      this.socket.timeout(7000).emit(ev, data, (err, res) => resolve(err ? { error: 'Sunucuya ulaşılamadı. Tekrar dene.' } : res));
    });
  }
}
