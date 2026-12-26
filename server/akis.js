'use strict';
// WebSocket geçirmeyen hosting (Apache + Passenger) için: sunucudan oyuncuya sürekli açık tek bir HTTP yanıtı,
// oyuncudan sunucuya kısa POST'lar. Burada her akış, uygulamanın kendi yan kapısına açılan gerçek bir WebSocket'e bağlanır;
// yani giriş, sınırlar ve oyun kodu aynen çalışır. Tarayıcı tarafı: public/js/akis.js
const crypto = require('crypto');
const { WebSocket } = require(require.resolve('ws', { paths: [require.resolve('socket.io')] }));
const MAX = 400, BODY = 64 * 1024, BACKLOG = 1024 * 1024;

function createStream(app, port) {
  const open = new Map();
  app.get('/akis', (req, res) => {
    if (open.size >= MAX) return res.status(503).end();
    const q = req.originalUrl.split('?')[1] || '', key = crypto.randomBytes(18).toString('base64url');
    const headers = { 'x-forwarded-for': [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ') };
    for (const h of ['cookie', 'user-agent', 'accept-language', 'origin']) if (req.headers[h]) headers[h] = req.headers[h];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?${q}`, { headers, perMessageDeflate: false, handshakeTimeout: 5000 });
    let ended = false;
    const end = () => { if (ended) return; ended = true; open.delete(key); ws.on('error', () => {}); ws.close(); res.end(); };
    // Yavaş kalan oyuncunun verisi bellekte birikmesin
    const line = (o) => { if (ended) return; res.write(JSON.stringify(o) + '\n'); if (res.writableLength > BACKLOG) { res.destroy(); end(); } };
    ws.on('open', () => {
      open.set(key, ws);
      res.set({ 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
      line([key]);
    });
    ws.on('message', (d, bin) => { if (!bin) line(d.toString()); });
    ws.on('close', end);
    ws.on('error', () => { if (!res.headersSent) res.status(502); end(); });
    res.on('close', end);
  });
  app.post('/akis/:key', (req, res) => {
    const ws = open.get(req.params.key);
    if (!ws) { res.status(410).end(); return req.resume(); }
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > BODY) { ws.close(); req.destroy(); } else parts.push(c); });
    req.on('end', () => {
      let list; try { list = JSON.parse(Buffer.concat(parts).toString()); } catch { list = null; }
      if (!Array.isArray(list) || !list.every((x) => typeof x === 'string')) return res.status(400).end();
      if (ws.readyState === WebSocket.OPEN) for (const x of list) ws.send(x);
      res.status(204).end();
    });
  });
  return { get size() { return open.size; } };
}
module.exports = { createStream };
