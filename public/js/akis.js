// WebSocket geçirmeyen hosting için aynı arayüzle çalışan bağlantı (sunucu: server/akis.js).
// Gelen veri tek bir açık yanıttan akar; gidenler, yoldaki istek dönene kadar biriktirilip birlikte yollanır.
const GAP = 60;   // ms: iki gönderim arası en az bekleme

class Akis {
  static CONNECTING = 0; static OPEN = 1; static CLOSING = 2; static CLOSED = 3;
  constructor(url) {
    this.readyState = 0; this.binaryType = 'arraybuffer'; this.queue = []; this.stop = new AbortController();
    this.run(new URL(url).search).catch(() => {}).finally(() => this.end());
  }
  async run(search) {
    const res = await fetch('/akis' + search, { cache: 'no-store', signal: this.stop.signal });
    if (!res.ok) throw new Error('akış açılmadı');
    const read = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = '';
    for (;;) {
      const { value, done } = await read.read();
      if (done) return;
      const lines = (rest + value).split('\n'); rest = lines.pop();
      for (const l of lines) {
        const d = JSON.parse(l);
        if (Array.isArray(d)) { this.key = d[0]; this.readyState = 1; this.onopen?.({}); } else if (this.readyState === 1) this.onmessage?.({ data: d });
      }
    }
  }
  send(d) { if (this.readyState === 1) { this.queue.push(d); this.flush(); } }
  async flush() {
    if (this.busy) return;
    this.busy = true;
    // Aynı anda gelenler tek istekte gitsin
    await null;
    while (this.queue.length && this.readyState === 1) {
      const at = performance.now(), body = JSON.stringify(this.queue.splice(0, 200));
      try {
        const r = await fetch('/akis/' + this.key, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, signal: this.stop.signal });
        if (!r.ok) throw new Error('gönderilemedi');
      } catch { this.end(); break; }
      const wait = GAP - (performance.now() - at);
      if (wait > 0) await new Promise((f) => setTimeout(f, wait));
    }
    this.busy = false;
  }
  close() { this.end(); }
  end() {
    if (this.readyState === 3) return;
    const was = this.readyState; this.readyState = 3; this.stop.abort();
    setTimeout(() => { if (!was) this.onerror?.({}); this.onclose?.({ code: 1006, reason: '' }); });
  }
}
// socket.io bu adı yüklenirken okur; bu yüzden baglanti.js ondan önce gelir
globalThis.WebSocket = Akis;
