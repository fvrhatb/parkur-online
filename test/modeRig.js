// Patron ve mini oyun testlerinin ortak kurulumu: sahte saatli oda, isteğe bağlı bot beyni.
const assert = require('node:assert');
const { Room } = require('../server/Room');
const { rig } = require('../server/botWorker');
const { load } = require('./helper');

async function modeRig(extra, n, { bots = false, seed = 7 } = {}) {
  const S = { ...(await load()), ...(await import('../shared/physics.js')) }, clock = { t: 1e6 }, races = [], got = new Map(), pub = [];
  let brain = null, x = seed, room = null;
  const out = {
    room: (ev, d) => { pub.push({ ev, d: JSON.parse(JSON.stringify(d ?? null)), t: room?.t }); brain?.receive({ code: 'A', ev, d }); },
    player: (id, ev, d) => { if (!got.has(id)) got.set(id, []); got.get(id).push({ ev, d }); brain?.receive({ code: 'A', id, ev, d }); }, kick() {},
  };
  room = new Room({ code: 'A', S, now: () => clock.t, out, open: true, extra, random: () => (x = (x * 16807) % 2147483647) / 2147483647, onRace: (r, y) => races.push(y) });
  if (bots) brain = await rig(() => clock.t, ({ id, act, args }) => { if (room.players.has(id)) (room[act] ? room[act](id, ...args) : room.game?.[act] ? room.game[act](id, ...args) : room.contact[act]?.(id, ...args)); });
  const ps = Array.from({ length: n }, (_, i) => { const p = room.add({ key: 'k' + i, name: 'P' + i, color: 0, member: null }); if (bots) brain.receive({ code: 'A', join: p.id, skill: i % 3 }); return p; });
  // Kendi konumunu bildiren gerçek oyuncu gibi bağlantı canlı tutulur
  const step = (ms, tick = 50) => { for (let i = 0; i < ms; i += tick) { clock.t += tick; if (bots) brain.step(); else for (const p of room.players.values()) p.lastAt = clock.t; room.tick(); } };
  return { S, clock, races, got, pub, room, ps, step, go() { assert.equal(room.start(room.hostId), null); step(S.COUNTDOWN_MS + 100); assert.equal(room.state, 'RACING'); } };
}
module.exports = { modeRig };
