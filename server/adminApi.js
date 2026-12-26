'use strict';
const express = require('express');
const { UserError } = require('./db');
const { RANK } = require('./admin');

/** /api/admin/* . req.session her istekte veritabanından okunmuş olmalı. */
function createAdminApi(m) {
  const r = express.Router();
  r.use((req, res, next) => {
    if (!RANK[req.session?.role]) throw new UserError('Bulunamadı.', 404);
    next();
  });
  const { admin } = m;
  /** Bölüme girmek için gereken izin; ana ekrandaki genel sayılar herkese açıktır. */
  const need = (perm) => (req, res, next) => { if (!admin.perms(req.session).includes(perm)) throw new UserError('Bu bölüm için iznin yok.', 403); next(); };
  r.get('/me', async (req, res) => res.json(await admin.who(req.session)));
  r.get('/overview', async (req, res) => res.json(await admin.overview()));
  r.get('/users', async (req, res) => res.json(await admin.users(req.query)));
  r.get('/users/:id', async (req, res) => res.json(await admin.user(Number(req.params.id), req.session)));
  r.get('/find', async (req, res) => res.json({ id: await m.friends.byTag(req.query.tag) }));
  r.get('/rooms', need('room'), (req, res) => res.json(admin.live.rooms()));
  r.get('/reports', need('report'), async (req, res) => res.json(await (req.query.state === 'done' ? admin.closedReports(req.session) : admin.reports(req.session))));
  r.get('/feedback', need('report'), async (req, res) => res.json(await m.feedback.list()));
  r.get('/suspects', need('report'), async (req, res) => res.json(await admin.suspects()));
  r.get('/mails', need('mail'), async (req, res) => { const all = admin.perms(req.session).includes('gift'); res.json(await m.mail.list({ all, byId: req.session.userId })); });
  r.get('/codes', need('gift'), async (req, res) => res.json(await m.mail.codes()));
  r.get('/plan', need('plan'), async (req, res) => {
    const L = await admin.plan.list();
    res.json({ ...L, wait: L.wait.map(({ key, ...x }) => x), cups: m.cups.open.map((c) => ({ kind: 'cup', cup: c.id, startsAt: c.startsAt, payload: { name: c.name, minutes: Math.round((c.endsAt - c.startsAt) / 60000) } })) });
  });
  r.get('/sales', need('shop'), async (req, res) => res.json(await m.stats.sales(Date.now() - 30 * 86400e3)));
  r.get('/maps', need('maps'), async (req, res) => res.json((await m.stats.view()).maps));
  r.get('/word', need('words'), (req, res) => res.json(admin.word(req.query.name)));
  r.get('/errors', need('system'), async (req, res) => res.json(m.errors ? await m.errors.list() : []));
  r.get('/system', need('system'), async (req, res) => res.json(await admin.live.system()));
  r.get('/stats', need('stats'), async (req, res) => res.json(await m.stats.full(Number(req.query.days))));
  r.get('/cups', need('comp'), async (req, res) => res.json(await m.cups.list()));
  r.get('/clubs', async (req, res) => res.json(await m.clubs.list(req.query.q)));
  r.get('/staff', async (req, res) => {
    if (req.session.role !== 'owner') throw new UserError('Bu bölüm ana yöneticiye özel.', 403);
    res.json(await admin.staff());
  });
  r.get('/log', async (req, res) => res.json(await admin.log(req.session, req.query)));
  r.post('/act', async (req, res) => res.json(await admin.act(req.session.userId, req.body || {})));
  return r;
}
module.exports = { createAdminApi };
