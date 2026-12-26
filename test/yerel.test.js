// Google kurmadan üyelik (YEREL_GIRIS): anahtar denetimi, ilk girenin yetkisi, Google açıkken kapalı olması.
const test = require('node:test'), assert = require('node:assert');
const { Auth } = require('../server/auth');
const { cfg, openDb } = require('./helper');
const key = (c) => c.repeat(64);

test('kapalıyken ve Google ayarlıyken yerel hesap açılmaz', async () => {
  for (const o of [{ local: false }, { local: true, clientId: 'x' }]) await assert.rejects(new Auth({ db: null, ...o }).loginLocal(key('a')), { status: 404 });
  for (const k of [undefined, 5, '', key('g'), 'a'.repeat(63), { a: 1 }]) await assert.rejects(new Auth({ db: null, local: true }).loginLocal(k), /geçersiz/);
});
test('ilk giren yönetici olur, aynı anahtar aynı hesabı açar', { skip: !cfg }, async (t) => {
  const db = await openDb(t), auth = new Auth({ db, local: true });
  const a = await auth.loginLocal(key('a')), b = await auth.loginLocal(key('b')), a2 = await auth.loginLocal(key('a'));
  assert.equal(a.userId, a2.userId); assert.notEqual(a.userId, b.userId);
  const rows = await db.q('SELECT id, role FROM users ORDER BY id');
  assert.deepEqual(rows.map((r) => r.role), ['owner', null]);
});
