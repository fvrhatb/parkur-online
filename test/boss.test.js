// Patron savaşı: alanlar, bomba, hasar, ortak can, kilit, ödül ve botlarla tam savaş.
const test = require('node:test');
const assert = require('node:assert');
const { modeRig } = require('./modeRig');

test('alanlar: doğuş yerleri boş, patrondan uzak ve birbirinden ayrı', async () => {
  const { S } = await modeRig('boss', 1);
  assert.equal(S.BOSS_MAPS.length, 3); assert.ok(S.MAPS.every((m) => m.kind !== 'boss' && m.kind !== 'mini'));
  for (const m of [...S.BOSS_MAPS, ...S.MINI_MAPS]) {
    const map = S.mapFor(m.index, 5), at = [];
    for (let i = 0; i < 8; i++) {
      const p = S.spawnPoint(map, 0, i, 0), w = new S.World(map), b = S.createBody(p); w.live = true;
      for (let k = 0; k < 60; k++) S.stepBody(w, b, { x: 0, z: 0, jump: false }, k / 60, 1 / 60, []);
      assert.ok(Math.hypot(b.x - p.x, b.z - p.z) < 0.05 && b.y > -0.1, `${m.id} ${i}. yer: ${JSON.stringify([p, b.x, b.y, b.z])}`);
      assert.ok(at.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > 0.8), `${m.id} ${i}`); at.push(p);
      if (m.kind === 'boss') { const B = S.BOSSES[map.boss]; assert.ok(Math.hypot(p.x - B.at[0], p.z - B.at[1]) > B.r + 3); }
    }
  }
});

test('can: kişi arttıkça artar, evreler üçe bölünür', async () => {
  const { S } = await modeRig('boss', 1);
  for (const b of S.BOSSES) for (let n = 1; n < 8; n++) { assert.ok(S.bossHp(b, n + 1) > S.bossHp(b, n)); assert.ok(S.bossLives(b, n + 1) > S.bossLives(b, n)); }
  assert.deepEqual([100, 67, 60, 34, 33, 1].map((h) => S.phaseOf(h, 100)), [0, 0, 1, 1, 2, 2]);
});

test('bomba: alınır, fırlatılır; açıkken dört, kapalıyken bir vurur, ters yöne atılan yere düşer', async () => {
  const g = await modeRig('boss', 2); g.go(); const { room } = g, G = room.game, p = g.ps[0];
  const put = (x, z) => { const b = { i: ++G.seq, x, z, by: 0, at: 0 }; G.bombs.push(b); return b; };
  const calm = () => { G.nextAt = 1e9; G.atks = []; G.dropAt = 1e9; };
  calm(); G.bombs = [];
  Object.assign(p, { x: 0, y: 0, z: -8, ry: 0 });
  assert.equal(G.take(p), false, 'yerde bomba yokken alınmaz');
  put(0.5, -8); assert.equal(G.take(p), true); put(0, -8); assert.equal(G.take(p), false, 'iki bomba taşınmaz'); G.bombs.pop();
  const hp = G.hp; G.hit(p.id); calm(); g.step(700); assert.equal(G.hp, hp - 1); assert.equal(G.bombs.length, 0);
  put(0, -8); G.take(p); G.openTo = G.t + 5; G.hit(p.id); g.step(700); assert.equal(G.hp, hp - 5); assert.equal(G.done.get(p.id).dmg, 5);
  G.openTo = 0; calm(); put(0, -8); G.take(p); p.ry = Math.PI; G.hit(p.id); g.step(700); assert.equal(G.hp, hp - 5); assert.equal(G.bombs.length, 1); assert.equal(G.bombs[0].by, 0);
  // Elinde bomba yokken itme tuşu bir şey yapmaz
  G.hit(p.id); g.step(700); assert.equal(G.hp, hp - 5);
});

test('vurulan ortak candan bir götürür, bombasını düşürür, sonra korunarak kalkar; can bitince kaybedilir', async () => {
  const g = await modeRig('boss', 2); g.go(); const { room, S } = g, G = room.game, p = g.ps[0];
  G.nextAt = 1e9; G.dropAt = 1e9; G.atks = []; G.bombs = [{ i: 900, x: p.x, z: p.z, by: 0, at: 0 }]; assert.ok(G.take(p));
  const lives = G.lives, hit = () => ({ k: 'circle', x: p.x, z: p.z, r: 3, w: 0, t: 0, e: 1e9 });
  Object.assign(g.ps[1], { x: 12, z: 12 });
  G.atks = [hit()]; g.step(50); assert.equal(G.lives, lives - 1); assert.equal(p.bomb, null); assert.ok(G.frozen(p)); assert.equal(G.take(p), false);
  g.step(S.BOSS.DOWN_S * 1000 - 200); assert.equal(G.lives, lives - 1, 'yerdeyken yeniden vurulmaz');
  g.step(1000); assert.ok(!G.frozen(p)); assert.equal(G.lives, lives - 1, 'kalkınca korunur');
  g.step(S.BOSS.SAFE_S * 1000); assert.equal(G.lives, lives - 2);
  G.lives = 1; g.step(8000); assert.equal(room.state, 'FINISHED'); assert.equal(room.game.won, false); assert.equal(room.view().game.won, false);
  const race = g.races.at(-1); assert.equal(race.extra.won, false); assert.ok(race.extra.share >= 0 && race.extra.share < 1);
});

test('kazanma: herkes kazanır, sıradaki patron açılır, kilitli patron seçilemez', async () => {
  const g = await modeRig('boss', 2); const { room } = g, host = room.hostId;
  assert.equal(room.bossTop, 0); assert.ok(room.setOption(host, { key: 'boss', value: 1 }), 'kilitli seçilmez');
  g.go(); room.game.hp = 1; room.game.nextAt = 1e9; room.game.atks = []; room.game.bombs = [{ i: 901, x: 0, z: -8, by: 0, at: 0 }];
  const p = g.ps[1]; Object.assign(p, { x: 0, y: 0, z: -8, ry: 0 }); room.game.take(p); room.game.hit(p.id); g.step(800);
  assert.equal(room.state, 'FINISHED'); assert.equal(room.game.won, true);
  assert.ok(room.results.every((r) => r.passed)); assert.equal(room.results[0].id, p.id); assert.equal(room.bossTop, 1);
  const race = g.races.at(-1); assert.equal(race.extra.mode, 'boss'); assert.equal(race.extra.level, 0); assert.equal(race.extra.won, true);
});

test('çıkan oyuncunun bombası yere düşer; herkes çıkınca savaş kapanır; bitirme ödülsüzdür', async () => {
  const g = await modeRig('boss', 3); g.go(); const { room } = g, G = room.game, p = g.ps[1];
  G.nextAt = 1e9; G.bombs = [{ i: 902, x: p.x, z: p.z, by: 0, at: 0 }]; G.take(p); room.remove(p.id); assert.equal(G.bombs[0].by, 0); g.step(500); assert.equal(room.state, 'RACING');
  room.remove(g.ps[2].id); g.step(500); assert.equal(room.state, 'RACING', 'tek başına sürer');
  const n = g.races.length; G.end(true); assert.equal(room.state, 'FINISHED'); assert.equal(g.races.length, n);
});

test('süre dolunca biter ve yeniden oynanabilir', async () => {
  const g = await modeRig('boss', 1); g.go(); g.room.game.nextAt = 1e9; g.room.game.dropAt = 1e9;
  g.step(g.S.BOSS.LIMIT_S * 1000 + 2000, 250); assert.equal(g.room.state, 'FINISHED'); assert.equal(g.room.game.won, false);
});

test('botlar: kolay patron sonuna kadar oynanır, hile düzeltmesi olmaz', async () => {
  const g = await modeRig('boss', 4, { bots: true }); g.go();
  for (let i = 0; i < 360 && g.room.state === 'RACING'; i++) g.step(1000);
  assert.equal(g.room.state, 'FINISHED'); const d = [...g.room.game.done.values()];
  assert.ok(d.reduce((a, x) => a + x.dmg, 0) > g.room.game.full * 0.3, JSON.stringify(d));
  assert.equal([...g.got.values()].flat().filter((e) => e.ev === 'correct').length, 0);
});
