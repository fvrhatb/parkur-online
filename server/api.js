'use strict';
const express = require('express');
const { COOKIE } = require('./auth');
const { UserError } = require('./db');
const { createAdminApi } = require('./adminApi');
const { browserOf } = require('./errors');
const { appOf } = require('./release');
const { Limits, clientIp, Guard } = require('./guard');

const { BYE } = require('./stats');

const LOOPBACK = /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** m: üyelik servisleri; m.db.ready değilse üyelik kapalıdır, oyun sürer. */
function createApi({ m, dev, release = null, publicOrigin, onChange, onDelete }) {
  const r = express.Router();
  // Aynı mobil şebekedeki oyuncular tek IP'den gelebilir; sınırlar bu yüzden geniş
  const limits = new Limits(), within = (what, max) => (req) => { const ip = clientIp(req); return !ip || limits.take(what + ip, max, 60000); };
  const general = within('g', 600), logins = within('l', 40), crashes = within('c', 20), guard = new Guard();
  const local = (req) => !req.headers['x-forwarded-for'] && LOOPBACK.test(req.socket.remoteAddress || '') && LOCAL_HOST.test(req.headers.host || '');

  r.use(express.json({ limit: '10kb' }));
  r.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!general(req)) throw new UserError('Çok hızlı gidiyorsun, biraz bekle.', 429);
    if (req.method !== 'GET') {
      // Başka siteden gelen yazma isteklerini reddet
      const own = `${req.protocol}://${req.headers.host}`;
      if (req.headers.origin !== own && (!publicOrigin || req.headers.origin !== publicOrigin)) throw new UserError('İstek reddedildi.', 403);
    }
    next();
  });
  r.get('/config', (req, res) => res.json({
    members: !!m.db?.ready, clientId: m.auth?.clientId || null, local: !!m.auth?.local,
    shop: m.settings ? m.settings.view() : null, cup: m.cups?.view() || null, app: release?.view() || null,
  }));
  // Tarayıcıda oluşan hatalar yönetim panelinde görünür
  r.post('/error', (req, res) => {
    const b = req.body || {};
    if (crashes(req) && typeof b.text === 'string') m.errors?.add('tarayıcı', b.text, typeof b.where === 'string' ? b.where : '', browserOf(req.headers['user-agent']));
    res.json({ ok: true });
  });
  r.use((req, res, next) => { if (!m.db?.ready) throw new UserError('Üyelik şu an kullanılamıyor, misafir olarak oynayabilirsin.', 503); next(); });

  const enter = async (req, res, token, extra = {}) => {
    m.auth.setCookie(req, res, token);
    const s = await m.auth.session(`${COOKIE}=${token}`);
    res.json(s.ban ? { banned: s.ban } : { ...await m.members.me(s.userId), ...extra });
  };
  // Sorun bildirimi; misafir de gönderebilir
  r.post('/feedback', async (req, res) => {
    const s = await m.auth.session(req.headers.cookie), ip = clientIp(req);
    if (s?.ban) throw new UserError('Hesabın yasaklı.', 403);
    if (!guard.allow('feedback', s ? 'u' + s.userId : ip || 'yerel', ip)) throw new UserError('Çok fazla bildirim gönderdin. Biraz sonra tekrar dene.', 429);
    await m.feedback.add({ userId: s?.userId || null, text: req.body?.text, info: req.body?.info });
    res.json({ ok: true });
  });
  // Windows uygulaması kaldırılırken istenirse seçilen neden; yalnızca sayılır, kimden geldiği yazılmaz
  r.post('/ayrilis', (req, res) => {
    const ip = clientIp(req), why = req.body?.neden;
    if (!BYE.includes(why)) throw new UserError('Geçersiz neden.');
    if (guard.allow('bye', ip || 'yerel', ip)) m.stats?.add('bye:' + why);
    res.json({ ok: true });
  });
  const signIn = async (req, res, sub, owner) => {
    const { token, demoted } = await m.auth.login(sub, owner);
    for (const id of demoted) await onChange(id);
    await enter(req, res, token);
  };
  r.post('/auth/google', async (req, res) => {
    if (!logins(req)) throw new UserError('Çok fazla giriş denemesi. Bir dakika bekle.', 429);
    const { sub, owner } = await m.auth.verifyGoogle(req.body?.credential);
    await signIn(req, res, sub, owner);
  });
  // Google ayarlamadan kuranlar için (YEREL_GIRIS=1)
  r.post('/auth/yerel', async (req, res) => {
    if (!logins(req)) throw new UserError('Çok fazla giriş denemesi. Bir dakika bekle.', 429);
    const { token, demoted } = await m.auth.loginLocal(req.body?.key);
    for (const id of demoted) await onChange(id);
    await enter(req, res, token);
  });
  // Google olmadan yerel deneme: yalnızca --dev-tools ve yalnızca bu bilgisayar
  r.post('/auth/dev', async (req, res) => {
    if (!dev || !local(req)) throw new UserError('Bulunamadı.', 404);
    const n = Number(req.body?.n);
    if (!Number.isInteger(n) || n < 1 || n > 50) throw new UserError('Geçersiz test üyesi.');
    await signIn(req, res, 'dev-' + n, false);
  });
  // Windows uygulaması tarayıcıda alınan kodu ve kendi gizli anahtarını getirir
  r.post('/auth/app', async (req, res) => {
    if (!logins(req)) throw new UserError('Çok fazla giriş denemesi. Bir dakika bekle.', 429);
    const { userId, days } = m.auth.codes.use(req.body?.code, req.body?.secret);
    await enter(req, res, await m.auth.issue(userId), { days });
  });
  r.post('/auth/logout', async (req, res) => {
    await m.auth.logout(req.headers.cookie);
    m.auth.setCookie(req, res, null);
    res.json({ ok: true });
  });

  r.use(async (req, res, next) => {
    req.session = await m.auth.session(req.headers.cookie);
    req.userId = req.session && !req.session.ban ? req.session.userId : null;
    next();
  });
  r.get('/leaderboard', async (req, res) => res.json(await m.members.leaderboard(String(req.query.board || 'week'), req.userId)));
  r.get('/trials', async (req, res) => res.json(await m.trials.list(req.userId)));
  r.get('/trials/:map', async (req, res) => res.json(await m.trials.board(req.params.map, req.userId)));
  r.get('/trials/:map/ghost', async (req, res) => res.json(await m.trials.ghost(req.params.map, String(req.query.of || ''), req.userId)));
  r.get('/cup', async (req, res) => res.json(await m.cups.table(req.userId)));
  r.get('/me', async (req, res) => res.json(req.session?.ban ? { banned: req.session.ban } : req.userId ? await m.members.me(req.userId) : null));

  r.use((req, res, next) => { if (req.session?.ban) throw new UserError('Hesabın yasaklı.', 403); if (!req.userId) throw new UserError('Önce giriş yap.', 401); next(); });
  r.use('/admin', createAdminApi(m));
  const change = (fn) => async (req, res) => {
    await fn(req);
    await onChange(req.userId);
    res.json(await m.members.me(req.userId));
  };
  r.post('/me/appcode', async (req, res) => {
    if (!logins(req)) throw new UserError('Çok fazla giriş denemesi. Bir dakika bekle.', 429);
    res.json({ code: m.auth.codes.make(req.userId, req.body?.key, req.body?.days) });
  });
  r.post('/me/prefs', async (req, res) => { await m.members.setPrefs(req.userId, req.body?.prefs); res.json({ ok: true }); });
  r.post('/me/app', change(async (req) => { if (!appOf(req.headers['user-agent'])) throw new UserError('Bu hediye Windows uygulamasında verilir.'); await m.members.appGift(req.userId); }));
  r.post('/me/nick', change((req) => m.members.setNick(req.userId, req.body?.nick)));
  r.post('/me/look', change((req) => m.members.setLook(req.userId, req.body)));
  r.post('/me/outfit', change((req) => m.members.saveOutfit(req.userId, req.body || {})));
  r.post('/me/incognito', change((req) => m.members.setIncognito(req.userId, req.body?.on)));
  r.post('/me/warning', change((req) => m.members.readWarning(req.userId, req.body?.id)));
  r.post('/shop/buy', change((req) => m.members.buy(req.userId, req.body?.item, req.body?.price)));
  r.post('/shop/set', change((req) => m.members.buySet(req.userId, req.body?.set, req.body?.price)));
  r.delete('/me', async (req, res) => {
    await m.members.remove(req.userId);
    m.auth.setCookie(req, res, null);
    onDelete(req.userId);
    res.json({ ok: true });
  });
  // Posta kutusu ve promosyon kodu
  r.get('/mail', async (req, res) => { const list = await m.mail.inbox(req.userId); await m.mail.read(req.userId); res.json(list); });
  r.post('/mail/hide', change((req) => m.mail.hide(req.userId, req.body?.id)));
  const got = (fn) => async (req, res) => { const g = await fn(req); await onChange(req.userId); res.json({ got: g, me: await m.members.me(req.userId) }); };
  r.post('/mail/claim', got((req) => m.mail.claim(req.userId, req.body?.id)));
  // Kod tahminine karşı: yalnızca yanlış denemeler sayılır
  r.post('/code', got(async (req) => {
    const who = 'u' + req.userId, ip = clientIp(req);
    if (guard.blocked('code', who, ip)) throw new UserError('Çok fazla yanlış kod denedin. On dakika sonra tekrar dene.', 429);
    try { return await m.mail.redeem(req.userId, req.body?.code); } catch (e) { if (e.status === 404) guard.allow('code', who, ip); throw e; }
  }));
  r.get('/quests', async (req, res) => res.json(await m.members.quests(req.userId)));

  r.use('/friends', async (req, res, next) => {
    if (!(await m.members.brief(req.userId))) throw new UserError('Önce takma ad seç.');
    next();
  });
  r.get('/friends', async (req, res) => res.json(await m.friends.list(req.userId)));
  const social = (fn) => async (req, res) => { await fn(req.userId, req.body || {}); res.json(await m.friends.list(req.userId)); };
  r.post('/friends/add', social(async (id, b) => m.friends.request(id, await m.friends.byTag(b.tag))));
  for (const act of ['accept', 'remove', 'block']) r.post('/friends/' + act, social((id, b) => m.friends[act](id, b.id)));

  // Kulüpler
  const makes = within('k', 5);
  r.get('/club', async (req, res) => res.json(await m.clubs.view(req.userId)));
  r.get('/club/search', async (req, res) => res.json(await m.clubs.search(String(req.query.q || ''))));
  r.get('/club/top', async (req, res) => res.json(await m.clubs.board(req.userId)));
  r.get('/club/:id', async (req, res) => res.json(await m.clubs.info(Number(req.params.id))));
  const club = (path, fn) => r.post('/club/' + path, async (req, res) => { const out = await fn(req.userId, req.body || {}, req); res.json({ ok: true, out }); });
  club('create', (id, b, req) => { if (!makes(req)) throw new UserError('Çok hızlı gidiyorsun, biraz bekle.', 429); return m.clubs.create(id, b); });
  club('join', (id, b) => m.clubs.join(id, b.id));
  club('leave', (id) => m.clubs.leave(id));
  club('answer', (id, b) => m.clubs.answer(id, b));
  club('invite', async (id, b) => m.clubs.invite(id, b.tag ? await m.friends.byTag(b.tag) : b.user));
  club('uninvite', (id, b) => m.clubs.uninvite(id, b.user));
  club('decline', (id, b) => m.clubs.decline(id, b.id));
  club('kick', (id, b) => m.clubs.kick(id, b.user));
  club('role', (id, b) => m.clubs.role(id, b));
  club('edit', (id, b) => m.clubs.edit(id, b));
  club('report', (id, b, req) => { if (!makes(req)) throw new UserError('Çok fazla bildirim gönderdin. Biraz sonra tekrar dene.', 429); return m.clubs.report(id, b.id, m.reports); });

  r.use((req, res) => res.status(404).json({ error: 'Bulunamadı.' }));
  r.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
    if (err.type) return res.status(400).json({ error: 'Geçersiz istek.' });
    console.error('[api]', req.method, req.path, err.code || err);
    res.status(500).json({ error: 'Sunucuda bir sorun oldu. Tekrar dene.' });
  });
  return r;
}
module.exports = { createApi };
