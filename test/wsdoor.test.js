'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const net = require('net');
const { Server } = require('socket.io');
const { io: connect } = require('socket.io-client');
const { openDoor } = require('../server/wsdoor');

const free = () => new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });
const until = async (fn) => { for (let i = 0; i < 100; i++) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 50)); } return false; };
const status = (port) => new Promise((r) => http.get({ port, host: '127.0.0.1', path: '/health' }, (res) => { res.resume(); r(res.statusCode); }).on('error', () => r(0)));

test('yan kapı yalnızca WebSocket geçirir ve oyunla aynı sunucuya bağlar', async () => {
  const server = http.createServer((q, s) => s.end('oyun')), io = new Server(server), port = await free();
  io.on('connection', (s) => s.on('time', (ack) => ack(42)));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const door = openDoor(server, port);
  assert.ok(await until(async () => (await status(port)) === 404), 'http isteğine 404');
  const c = connect(`http://127.0.0.1:${port}`, { transports: ['websocket'], reconnection: false });
  assert.equal(await new Promise((r, j) => { c.on('connect_error', j); c.emit('time', r); }), 42);
  c.close(); door.close(); await io.close();
  assert.equal(await until(async () => (await status(port)) === 0), true);
});

test('kapı doluysa bekler, boşalınca açılır; port verilmezse hiç açılmaz', async () => {
  const port = await free(), old = net.createServer((c) => c.destroy());
  await new Promise((r) => old.listen(port, '127.0.0.1', r));
  const server = http.createServer(), door = openDoor(server, port);
  await new Promise((r) => setTimeout(r, 200));
  await new Promise((r) => old.close(r));
  assert.ok(await until(async () => (await status(port)) === 404));
  door.close();
  for (const bad of [0, NaN, 80, 70000]) openDoor(server, bad).close();
});
