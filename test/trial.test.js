const test = require('node:test');
const assert = require('node:assert');
const { cfg, load, openDb } = require('./helper');
const { RoomManager } = require('../server/RoomManager');
const { Rewards } = require('../server/rewards');
const { Members } = require('../server/members');
const { Friends, Presence } = require('../server/social');
const { Trials } = require('../server/trials');

/** Botu odada gerçek oyuncu gibi koşturur; konumlar yalnızca move() ile gider. */
function runner(S, P, room, p, clock, m) {
  return () => {
    const map = room.map, w = new P.World(map), b = P.createBody(S.spawnPoint(map, 0, 2)), ai = new P.Autopilot(w, { interval: 0.1 }), ev = [];
    w.gateOpen = w.live = true;
    room.realDoors.forEach((set, r) => { for (const i of set) w.openDoors.add(r + ':' + i); });
    let cp = 0, k = 0;
    while (room.state === 'COUNTDOWN') { clock.t += 50; m.tick(); }
    while (room.state === 'RACING') {
      const t = room.t;
      for (let i = 0; i < 3; i++) P.stepBody(w, b, ai.input(b, t + i * P.STEP), t + (i + 1) * P.STEP, P.STEP, ev);
      ev.length = 0; cp = S.nextCheckpoint(map, cp, b);
      if (b.y < S.fallY(map, cp)) P.placeBody(b, S.spawnPoint(map, cp, 2, t));
      clock.t += 50; room.move(p.id, [b.x, b.y, b.z, b.ry, (b.grounded ? 1 : 2) + 8]); m.tick();
      if (++k > 3000) break;
    }
  };
}

test('kurallar: madalya sınırları ve hayalet biçimi', async () => {
  const S = await load();
  assert.equal(S.TRIAL_MAPS.length, 13); assert.deepEqual(Object.keys(S.TRIAL_TIMES).sort(), S.TRIAL_MAPS.map((m) => m.id).sort());
  for (const m of S.TRIAL_MAPS) { const [b, s, g] = S.TRIAL_TIMES[m.id]; assert.ok(b > s && s > g && g * 1000 > S.minRaceTime(m), m.id); assert.deepEqual([b * 1000 + 1, b * 1000, s * 1000, g * 1000].map((x) => S.trialMedal(m.id, x)), [0, 1, 2, 3]); }
  assert.equal(S.trialMedal('zirve', 1), 0);
  const list = [[0, 1.25, 0.05, -3.5, 3.1, 1], [100, 1.3, 0.5, -2.5, -3.1, 2], [200, 0, 0, 40, 0, 0], [260, 0, 0, 40.4, 0, 1]], back = S.unpackGhost(S.packGhost(list));
  back.forEach((r, i) => r.forEach((v, j) => assert.ok(Math.abs(v - list[i][j]) < 0.02)));
  const mid = S.ghostAt(back, 50); assert.ok(Math.abs(mid.z + 3) < 0.02 && Math.abs(Math.abs(mid.ry) - Math.PI) < 0.05, 'dönüş kısa yoldan');
  assert.equal(S.ghostAt(back, 150).z, -2.5, 'ışınlanmanın arası çizilmez'); assert.equal(S.ghostAt(back, 9999).z.toFixed(1), '40.4'); assert.equal(S.ghostAt(back, 0, 3).i, 0, 'başa sarabilir');
  assert.ok(S.packGhost(Array(9999).fill(list[0])).length <= 14000);
});

test('süre yarışı odası: kapalı, tek kişilik, hep aynı düzen, sunucu kaydeder, yeniden başlar', async () => {
  const S = await load(), P = { ...(await import('../shared/constants.js')), ...(await import('../shared/physics.js')), ...(await import('../shared/autopilot.js')) }, clock = { t: 1e6 }, races = [];
  let m; const kicked = [];
  m = new RoomManager({ S, now: () => clock.t, onRace: (r, x) => races.push(x), makeOut: () => ({ room() {}, player() {}, kick: (id) => { kicked.push(id); m.leave(m.r, id); } }) });
  const doors = [];
  for (let i = 0; i < 2; i++) { const r = m.create({ trial: 'kapi' }); r.add(m.profile({ name: 'K' })); assert.equal(r.seed, S.TRIAL_SEED); doors.push(JSON.stringify(r.realDoors.map((s) => [...s].sort()))); m.close(r.code); }
  assert.equal(doors[0], doors[1], 'doğru kapılar herkese aynı');
  const room = m.r = m.create({ trial: 'seker' }), p = room.add(m.profile({ name: 'A' })), go = runner(S, P, room, p, clock, m);
  assert.ok(room.view().trial && room.state === 'COUNTDOWN' && room.map.id === 'seker' && !room.map.twist);
  assert.equal(room.add(m.profile({ name: 'B' })), null, 'başkası giremez'); assert.notEqual(m.findQuick({}), room); assert.ok(!m.listOpen().length);
  go(); assert.equal(room.state, 'FINISHED');
  const [r] = races, run = r.trial; assert.equal(races.length, 1); assert.equal(r.rows[0].time, p.finish); assert.ok(p.finish > S.minRaceTime(room.map));
  assert.equal(run.at(-1)[0], p.finish); assert.ok(run.length > p.finish / 110 && run.length < p.finish / 90, `örnek ${run.length}`);
  assert.equal(S.ghostSplits(room.map, run, S.nextCheckpoint).length, room.map.checkpoints.length + 1);
  assert.equal(room.again(p.id), null); assert.equal(room.state, 'COUNTDOWN'); assert.equal(p.finish, null); assert.equal(room.run.length, 0); assert.equal(run.at(-1)[0], r.rows[0].time, 'eski kayıt bozulmaz');
  while (room.state === 'COUNTDOWN') { clock.t += 50; m.tick(); }
  clock.t += 3000; m.tick(); assert.equal(room.again(p.id), null, 'koşarken de baştan alınır'); go(); assert.equal(races.length, 2);
  assert.ok(Math.abs(races[1].rows[0].time - r.rows[0].time) < 200, 'aynı düzen aynı süre');
  room.again(p.id); while (room.state === 'COUNTDOWN') { clock.t += 50; m.tick(); }
  clock.t += 60000; m.tick(); assert.equal(room.state, 'RACING', 'boş bekleyen elenmez');
  clock.t = room.endsAt; m.tick(); assert.equal(room.state, 'FINISHED'); assert.equal(races[2].rows[0].time, null);
  clock.t += S.TRIAL_IDLE_MS + 100; m.tick(); assert.deepEqual(kicked, [p.id]); assert.ok(!m.rooms.has(room.code));
  const plain = m.create({ open: true }); plain.add(m.profile({ name: 'C' })); assert.ok(plain.again(1), 'başka odada çalışmaz');
});

test('süre yarışı kaydı', { skip: !cfg }, async (t) => {
  const db = await openDb(t), S = await load(), clock = { t: Date.parse('2026-12-25T10:00:00Z') }, now = () => clock.t;
  const trials = new Trials({ db, S, now }), rewards = new Rewards({ db, S, trials, now, delays: [] }), members = new Members({ db, S, now }), friends = new Friends({ db, S, presence: new Presence(), now });
  const mk = async (nick) => (await db.q("INSERT INTO users (google_sub, nick, tag, created_at, seen_at) VALUES (?, ?, '0001', NOW(), NOW())", [nick, nick])).insertId;
  const [a, b, c] = [await mk('Ali'), await mk('Bora'), await mk('Can')], path = (ms) => [[0, 0, 0, 0, 0, 1], [100, 0, 0, 1, 0, 1], [ms, 0, 0, 195, 0, 1]];
  const run = async (userId, ms, mapId = 'seker') => { let out = null; await rewards.settle({ raceId: 'x', mapId, practice: true, single: true, trial: path(ms), endedAt: clock.t, rows: [{ pid: 1, userId, bot: false, time: ms, place: 1, active: true }] }, (row, r) => { out = r; }); clock.t += 31000; return out; };
  const coins = async (id) => (await members.me(id)).coins;

  let r = await run(a, 45000); assert.deepEqual([r.best, r.medal, r.coins, r.won], [true, 1, 50, [1]]); assert.ok(r.trial);
  r = await run(a, 44000); assert.deepEqual([r.best, r.coins, r.prev], [true, 0, 45000], 'aynı madalya bir kez ödenir');
  r = await run(a, 48000); assert.deepEqual([r.best, r.coins, r.prev], [false, 0, 44000]); assert.equal((await trials.list(a)).mine.seker, 44000, 'kötü süre rekoru ezmez');
  r = await run(a, 29000); assert.deepEqual([r.coins, r.won], [300, [2, 3]]); assert.equal(await coins(a), 350);
  assert.equal(await run(a, 12000), null, 'imkansız süre reddedilir'); assert.equal((await trials.list(a)).mine.seker, 29000);
  await assert.rejects(trials.save(a, 'zirve', 60000, path(60000)), /Bilinmeyen/);
  const two = await Promise.all([trials.save(b, 'seker', 33000, path(33000)), trials.save(b, 'seker', 32000, path(32000))]); assert.equal(two[0].coins + two[1].coins, 150, 'aynı anda iki kayıt bir kez öder'); assert.equal((await trials.list(b)).mine.seker, 32000);
  r = await run(null, 30000); assert.ok(r.guest && r.medal === 3); assert.equal((await db.q('SELECT COUNT(*) AS n FROM trial_bests'))[0].n, 2);

  // Başka hiçbir şey ilerlemez
  const [u] = await db.q('SELECT races, finishes, wins, crowns, streak FROM users WHERE id = ?', [a]); assert.deepEqual({ ...u }, { races: 0, finishes: 0, wins: 0, crowns: 0, streak: 0 });
  for (const tb of ['race_results', 'map_bests', 'quest_progress', 'season_progress', 'club_points']) { const x = await db.q('SHOW TABLES LIKE ?', [tb]); if (x.length) assert.equal((await db.q('SELECT COUNT(*) AS n FROM ' + tb))[0].n, 0, tb); }

  // Sıralama ve hayalet izinleri
  let d = await trials.board('seker', b); assert.deepEqual(d.rows.map((x) => [x.nick, x.ms, x.me]), [['Ali', 29000, false], ['Bora', 32000, true]]); assert.ok(d.rows.every((x) => x.id === undefined)); assert.deepEqual([d.mine, d.rank, d.friends.length], [32000, 2, 0]);
  const g = await trials.ghost('seker', 'first', null), list = S.unpackGhost(new Uint8Array(Buffer.from(g.data, 'base64'))); assert.equal(g.nick, 'Ali'); assert.equal(list.at(-1)[0], 29000); assert.equal(g.id, undefined);
  assert.equal((await trials.ghost('seker', 'me', b)).ms, 32000); assert.equal(await trials.ghost('seker', String(a), b), null, 'arkadaş olmayanın hayaleti verilmez');
  await assert.rejects(trials.ghost('seker', 'me', null), /açılamıyor/); await assert.rejects(trials.ghost('seker', "1' OR 1", b), /açılamıyor/); assert.equal(await trials.ghost('kapi', 'first', a), null);
  await friends.request(a, b); await friends.request(b, a); assert.equal((await trials.ghost('seker', String(a), b)).ms, 29000); assert.deepEqual((await trials.board('seker', b)).friends.map((f) => f.nick), ['Ali']);

  // Bütün altınlar: plaka bir kez
  for (const m of S.TRIAL_MAPS.slice(1)) { r = await run(a, S.TRIAL_TIMES[m.id][2] * 1000, m.id); assert.equal(r.coins, 350); assert.equal(r.item, m === S.TRIAL_MAPS.at(-1) ? S.TRIAL_ITEM : null); }
  assert.ok((await members.me(a)).items.includes('plate_trial')); await members.setLook(a, { color: 0, look: { plate: 'plate_trial' } }); await assert.rejects(members.setLook(c, { color: 0, look: { plate: 'plate_trial' } }), /sende yok/); await assert.rejects(members.buy(c, 'plate_trial'));

  // Yasaklı görünmez, silinen hesabın kaydı gider
  await db.q('UPDATE users SET banned_until = ? WHERE id = ?', [new Date(clock.t + 86400e3), a]); clock.t += 31000;
  assert.equal((await trials.board('seker', b)).rows[0].nick, 'Bora'); assert.equal((await trials.ghost('seker', 'first', b)).nick, 'Bora');
  await members.remove(a); assert.equal((await db.q('SELECT COUNT(*) AS n FROM trial_bests WHERE user_id = ?', [a]))[0].n, 0);
});
