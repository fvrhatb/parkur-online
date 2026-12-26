'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const net = require('net');
const path = require('path');
const { pathToFileURL } = require('url');
const express = require('express');
const { Server } = require('socket.io');
const { openDoor } = require('../server/wsdoor');
const { createStream } = require('../server/akis');
const { clientIp } = require('../server/guard');

const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (fn) => { for (let i = 0; i < 100; i++) { if (fn()) return true; await new Promise((r) => setTimeout(r, 30)); } return false; };

test('akış: oyuna bağlanır, sıra bozulmaz, kimlik ve adres geçer, kapanınca iki taraf da temizlenir', async () => {
  const app = express(), server = http.createServer(app), io = new Server(server, { maxHttpBufferSize: 1e4 }), port = await free();
  const streams = createStream(app, port), got = []; let posts = 0, info = null, gone = null;
  app.use((q, s) => s.status(404).end());
  server.on('request', (q) => { if (q.method === 'POST') posts++; });
  io.on('connection', (s) => {
    info = { cookie: s.handshake.headers.cookie, ip: clientIp(s.request) };
    s.on('m', (n) => { got.push(n); s.emit('s', n); }); s.on('disconnect', (w) => { gone = w; });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const door = openDoor(server, port), base = `http://127.0.0.1:${server.address().port}`, real = globalThis.fetch;
  globalThis.fetch = (u, o = {}) => real(base + u, { ...o, headers: { ...o.headers, cookie: 'oturum=abc', 'x-forwarded-for': '8.8.4.4' } });
  await import(pathToFileURL(path.join(__dirname, '..', 'public', 'js', 'akis.js')));
  const w = new globalThis.WebSocket(base.replace('http', 'ws') + '/socket.io/?EIO=4&transport=websocket'), back = [];
  let closed = 0;
  w.onclose = () => closed++;
  w.onmessage = ({ data }) => { if (data[0] === '0') w.send('40'); else if (data === '2') w.send('3'); else back.push(data); };
  assert.ok(await until(() => back.length), 'bağlandı');
  assert.deepEqual(info, { cookie: 'oturum=abc', ip: '8.8.4.4' });
  posts = 0;
  for (let i = 0; i < 60; i++) { w.send(`42["m",${i}]`); await new Promise((r) => setTimeout(r, 10)); }
  assert.ok(await until(() => back.length === 61));
  assert.deepEqual(got, [...Array(60).keys()]);
  assert.ok(posts <= 25, `gönderiler birleşti: ${posts}`);
  const bad = await fetch('/akis/yanlis', { method: 'POST', body: '[]' });
  assert.equal(bad.status, 410);
  assert.equal(streams.size, 1);
  w.close();
  assert.ok(await until(() => gone && streams.size === 0)); assert.equal(await until(() => closed === 1), true);
  // Sunucu kapatırsa oyuncu haber alır
  const w2 = new globalThis.WebSocket(base + '/socket.io/?EIO=4&transport=websocket'); let end = 0; w2.onclose = () => end++;
  await until(() => streams.size === 1);
  io.disconnectSockets(true); io.engine.close();
  assert.ok(await until(() => end === 1));
  globalThis.fetch = real; door.close(); server.closeAllConnections(); await io.close();
});

test('akış: kapı kapalıysa bağlantı hata verip kapanır', async () => {
  const app = express(), server = http.createServer(app); createStream(app, await free());
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const res = await fetch(`http://127.0.0.1:${server.address().port}/akis?EIO=4&transport=websocket`);
  assert.equal(res.status, 502);
  server.closeAllConnections(); server.close();
});
