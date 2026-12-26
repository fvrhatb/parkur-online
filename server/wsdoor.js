'use strict';
// Apache + Passenger WebSocket'te oyuncudan gelen veriyi iletmez. WS_PORT verilirse uygulama yalnızca bu
// bilgisayardan erişilen ikinci bir kapı açar; akış bağlantıları (server/akis.js) oyuna buradan girer.
const http = require('http');
const net = require('net');
const RETRY_MS = 2000;

/** server: asıl http sunucusu. Kapı yalnızca WebSocket yükseltmesini ona geçirir, diğer her şeye 404 der. */
function openDoor(server, port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return { close() {} };
  const inner = http.createServer((req, res) => { res.writeHead(404, { Connection: 'close' }); res.end(); });
  inner.on('upgrade', (req, socket, head) => { if (!server.emit('upgrade', req, socket, head)) socket.destroy(); });
  // http.Server.listen Passenger'a aittir ve bir kez çağrılabilir; bu yüzden net.Server dinler
  const door = net.createServer((c) => inner.emit('connection', c));
  let timer = null, closed = false;
  const listen = () => { if (!closed) door.listen(port, '127.0.0.1'); };
  door.on('listening', () => console.log('WebSocket kapısı açık.'));
  door.on('error', (e) => {   // Yeniden başlarken eski süreç kapıyı birkaç saniye tutabilir
    if (e.code !== 'EADDRINUSE') console.error('WebSocket kapısı açılamadı:', e.code || e.message);
    timer = setTimeout(listen, RETRY_MS); timer.unref();
  });
  listen();
  return { close() { closed = true; clearTimeout(timer); if (door.listening) door.close(); } };
}
module.exports = { openDoor };
