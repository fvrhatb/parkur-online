'use strict';
// cPanel (Passenger) giriş dosyası. CommonJS olmalı; ortak ESM modülleri
// dinamik import() ile yüklenir.
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const compression = require('compression');
const { Server } = require('socket.io');
const { RoomManager, LOBBY, tidyName } = require('./server/RoomManager');
const { loadEnv } = require('./server/env');
const { Db, UserError, configFromEnv } = require('./server/db');
const { Auth } = require('./server/auth');
const { Members } = require('./server/members');
const { Mail } = require('./server/mail');
const { Rewards } = require('./server/rewards');
const { Trials } = require('./server/trials');
const { Presence, Hello, Friends } = require('./server/social');
const { Clubs } = require('./server/clubs');
const { Parties } = require('./server/party');
const { createApi } = require('./server/api');
const { Settings } = require('./server/settings');
const { Admin } = require('./server/admin');
const { Crew } = require('./server/bots');
const { Guard, clientIp, trustProxy, flood } = require('./server/guard');
const { Release, buildCode, appOf } = require('./server/release');
const { ErrorLog } = require('./server/errors');
const { Reports, Feedback, REASONS } = require('./server/reports');
const { Stats } = require('./server/stats');
const { Voice, Ice } = require('./server/voice');
const { Watch } = require('./server/watch');
const { Schedule } = require('./server/schedule');
const { Ranked } = require('./server/ranked');
const { Cups } = require('./server/cups');
const { Health } = require('./server/health');
const { onShutdown } = require('./server/lifecycle');
const { openDoor } = require('./server/wsdoor');
const { createStream } = require('./server/akis');

loadEnv();

const DEV = process.argv.includes('--dev-tools');
const PORT = process.env.PORT || 3000;
const MAX_ROOMS = 200;
const startedAt = Date.now();
const errors = new ErrorLog(), health = new Health();
errors.watchConsole();

async function main() {
  const S = {
    ...(await import('./shared/constants.js')),
    ...(await import('./shared/maps.js')),
    ...(await import('./shared/obstacles.js')),
    ...(await import('./shared/ball.js')),
    ...(await import('./shared/show.js')),
    ...(await import('./shared/cosmetics.js')),
    ...(await import('./shared/progression.js')),
    ...(await import('./shared/growth.js')),
    ...(await import('./shared/seasons.js')),
    ...(await import('./shared/league.js')),
    ...(await import('./shared/clubs.js')),
    ...(await import('./shared/trials.js')),
    ...(await import('./shared/staff.js')),
    ...(await import('./shared/plan.js')), ...(await import('./shared/prefs.js')),
  };

  // Üyelik servisleri. Veritabanı yoksa ya da kapalıysa oyun misafirlerle sürer.
  const presence = new Presence(), guard = new Guard(), m = { db: null, errors };
  let closing = false;
  const dbCfg = configFromEnv();
  if (dbCfg) {
    const db = new Db(dbCfg);
    m.auth = new Auth({ db, clientId: process.env.GOOGLE_CLIENT_ID || '', ownerEmail: process.env.OWNER_EMAIL || '', local: process.env.YEREL_GIRIS === '1' });
    m.mail = new Mail({ db, S });
    m.members = new Members({ db, S, mail: m.mail });
    m.clubs = new Clubs({ db, S, presence, onChange: async (id, msg) => { await refresh(id); presence.emit(id, 'account', { msg }); } });
    m.trials = new Trials({ db, S });
    m.rewards = new Rewards({ db, S, clubs: m.clubs, trials: m.trials });
    m.friends = new Friends({ db, S, presence });
    m.hello = new Hello({ presence, friends: (id) => m.friends.ids(id), hidden: (id) => m.friends.shy(id) });
    m.settings = new Settings({ db, S });
    m.reports = new Reports({ db });
    m.feedback = new Feedback({ db });
    m.stats = new Stats({ db, S });
    m.ranked = new Ranked({ db, S, rewards: m.rewards });
    m.cups = new Cups({ db, S, rewards: m.rewards });
    m.plan = new Schedule({ db, S, settings: m.settings, cups: m.cups, mail: m.mail });
    m.db = errors.db = db;
    const connect = () => db.migrate()
      .then(async (a) => { await m.settings.load(); await m.cups.load(); db.ready = true; console.log('Veritabanı hazır.' + (a.length ? ' Uygulandı: ' + a.join(', ') : '')); })
      .catch((e) => { console.error('Veritabanına bağlanılamadı, 30 sn sonra tekrar denenecek:', e.code || e.message); setTimeout(connect, 30000).unref(); });
    connect();
  } else {
    console.log('Veritabanı ayarlı değil: üyelik kapalı, misafir modu açık.');
  }

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 1e4, pingInterval: 10000, pingTimeout: 15000 });

  // BOTS=0 botları kapatır; başka bir sayı sunucudaki en fazla bot sayısıdır
  const botMax = process.env.BOTS === undefined || process.env.BOTS === '' ? S.BOT_MAX : Number(process.env.BOTS) || 0;
  const crew = botMax > 0 ? new Crew({ S, max: botMax }) : null;
  const manager = new RoomManager({
    S, crew,
    makeOut: (code) => ({
      room: (ev, data) => io.to(code).emit(ev, data),
      player: (id, ev, data) => io.to(code + '#' + id).emit(ev, data),
      kick: (id, msg) => expelAll(code + '#' + id, msg),
    }),
    partyOf: (uid) => parties.get(uid),
    // Yarışmalı şov bitti. Sunucu kapanırken oyuncular mecburen çıkar, puan işlenmez.
    onDuo: async (room, p, q) => {
      try { if (m.friends && await m.friends.areFriends(p.member.id, q.member.id)) for (const x of [p, q]) x.duos = (x.duos || 0) + 1; } catch (e) { console.error('[kutlama]', e.code || e.message); }
    },
    onShow: (room, show) => {
      if (closing || !m.db?.ready) return;
      const { kind, id } = room.comp;
      (kind === 'cup' ? m.cups.settle(id, show) : m.ranked.settle(show)).then(async (rows) => {
        for (const { userId, pid, ...r } of rows || []) {
          presence.emit(userId, 'comp', { kind, ...r });
          if (kind === 'ranked') await refresh(userId);
        }
      }).catch((e) => console.error('[yarışma]', e.code || e.message));
    },
    onQuit: (room) => m.stats?.quit(room),
    onRace: (room, race) => {
      m.stats?.race(race, room);
      if (!m.db?.ready) return;
      m.rewards.settle(race, (row, reward) => {
        room.out.player(row.pid, 'reward', reward);
        if (row.userId && (reward.crowns || reward.boss)) refresh(row.userId).catch((e) => console.error('[üye]', e.code || e.message));
      }).catch((e) => console.error('[ödül]', e.code || e));
    },
  });

  if (crew) crew.manager = manager;
  const parties = new Parties({ presence, brief: (uid) => { const b = presence.sockets(uid)[0]?.data.member; return b ? { nick: b.nick, tag: b.tag, level: b.level } : names.get(uid) || null; } });
  const voice = new Voice({
    parties, ice: new Ice(), on: () => S.cfg?.voice?.on !== false && !closing,
    blocks: async (id, others) => (m.friends && m.db?.ready ? m.friends.blocks(id, others) : []), friends: async (a, b) => !!m.friends && m.friends.areFriends(a, b),
  });
  if (m.friends) m.friends.onBlock = (a, b) => voice.block(a, b);
  // Kısa süre kopan grup üyesinin adı listede boş kalmasın
  const names = new Map();

  /** Üyenin adı, seviyesi veya görünümü değişince açık bağlantılarını günceller. */
  const refresh = async (userId) => {
    const brief = await m.members.brief(userId);
    for (const s of presence.sockets(userId)) s.data.setMember(brief);
  };

  const expelAll = (channel, msg) => {
    for (const sid of [...(io.sockets.adapter.rooms.get(channel) || [])]) io.sockets.sockets.get(sid)?.data.expel(msg);
  };
  const closeRoom = (code, msg = 'Oda bir yetkili tarafından kapatıldı.') => { const r = manager.rooms.get(code); if (r) r.void = true; expelAll(code, msg); manager.close(code); };
  /** Yönetim panelinin canlı oyuna etkisi. */
  if (m.members) {
    m.admin = new Admin({
      db: m.db, S, members: m.members, settings: m.settings, cups: m.cups, clubs: m.clubs, mail: m.mail, plan: m.plan,
      live: {
        changed: async (id, msg) => { watch.check(id); await refresh(id); presence.emit(id, 'account', { msg }); },
        drop: (id, msg) => { watch.check(id); for (const s of presence.sockets(id)) { s.data.expel(msg); s.emit('account', { relog: true }); s.disconnect(true); } },
        permsChanged: (id) => { watch.check(id); },
        kick: (id) => { for (const s of presence.sockets(id)) s.data.expel('Bir yetkili seni odadan çıkardı.'); },
        status: (id) => presence.status(id),
        onlineIds: () => [...presence.map.keys()],
        /** users null: bütün üyeler. quiet: geri çekildi, yalnızca sayaç yenilensin. */
        mailed: (users, quiet = false) => { for (const id of users || presence.map.keys()) presence.emit(id, 'mail', { quiet, all: !users }); },
        announce: (text) => io.emit('announce', { text }),
        configChanged: () => io.emit('config'),
        cupsChanged: async (cancelled) => {
          await m.cups.load(); io.emit('config');
          if (cancelled) for (const r of [...manager.rooms.values()]) if (r.comp?.id === cancelled) closeRoom(r.code, 'Turnuva iptal edildi.');
        },
        system: async () => ({ ...await health.view(m.db, crew), app: release.view() }),
        room: (code) => manager.rooms.get(code),
        closeRoom: (code) => closeRoom(code),
        // Atılan aynı odaya geri giremez
        kickPlayer: (code, pid) => { const r = manager.rooms.get(code), k = r?.players.get(pid)?.key; if (k) r.banned.add(k); expelAll(code + '#' + pid, 'Bir yetkili seni odadan çıkardı.'); },
        stats: () => ({ online: io.engine.clientsCount, onlineMembers: presence.map.size, rooms: manager.rooms.size, bots: crew ? crew.count : 0, uptime: Math.round((Date.now() - startedAt) / 1000) }),
        rooms: () => [...manager.rooms.values()].map((r) => ({
          code: r.code, comp: r.comp ? r.comp.name || 'Dereceli' : null, solo: !!(r.lesson || r.trial), quick: r.quick, open: r.open, single: r.single, state: r.state, left: r.endsAt ? Math.max(0, r.endsAt - Date.now()) : null, map: r.map.name, mapId: r.map.id, round: r.round,
          stage: r.stage + 1, stages: r.practice ? 1 : r.plan.length, alive: r.running ? r.alive.length : null,
          players: [...r.players.values()].map((p) => ({ pid: p.id, host: p.id === r.hostId, bot: !!p.bot, color: p.color, name: p.name, userId: p.member ? p.member.id : null, level: p.member ? p.member.level : null, racer: p.racer })),
        })),
      },
    });
  }

  // Panelden canlı izleme: ayrı kanal, yalnızca oda izni olan yetkililer. Oyuncu olarak çevrimiçi sayılmazlar.
  const watch = new Watch({
    rooms: manager.rooms,
    may: async (socket) => {
      if (!m.db?.ready || !m.admin) return null;
      const s = await m.auth.session(socket.handshake.headers.cookie);
      return s && !s.ban && m.admin.perms(s).includes('room') ? s.userId : null;
    },
  });
  const izle = io.of('/izle');
  izle.use(async (socket, next) => {
    const ip = clientIp(socket.request);
    if (closing || !guard.connect(ip)) return next(new Error('bağlanılamadı'));
    socket.conn.once('close', () => guard.disconnect(ip));
    flood(socket, 10, 60);
    try { if (await watch.may(socket)) return next(); } catch (e) { console.error('[izleme]', e.code || e.message); }
    next(new Error('yetkin yok'));
  });
  izle.on('connection', (socket) => {
    socket.on('watch', async (code, ack) => {
      if (typeof ack !== 'function') return;
      try { const error = await watch.open(socket, code); ack(error ? { error } : { ok: true }); } catch (e) { console.error('[izleme]', e.code || e.message); ack({ error: 'Sunucuda bir sorun oldu.' }); }
    });
    socket.on('disconnect', () => watch.close(socket));
  });

  /** Yarışmalı sıra: oda bilgisi ya da girilememe sebebi. */
  const compOf = (queue) => {
    if (!m.db?.ready) return 'Üyelik şu an kullanılamıyor.';
    if (queue === 'ranked') return m.ranked.on ? { key: 'ranked', kind: 'ranked', id: 0, name: '' } : 'Dereceli mod şu an kapalı.';
    const c = queue === 'cup' ? m.cups.live : null;
    return c ? { key: 'cup' + c.id, kind: 'cup', id: c.id, name: c.name, endsAt: c.endsAt } : 'Şu an süren bir turnuva yok.';
  };
  /** Dakikada bir: süresi dolan turnuva ve biten ayın lig ödülleri. */
  let sweeping = false;
  const sweep = async () => {
    if (sweeping || closing || !m.db?.ready) return;
    sweeping = true;
    try {
      for (const c of await m.cups.finish((id) => [...manager.rooms.values()].some((r) => r.comp?.id === id && r.running) || m.rewards.pending.size > 0)) {
        io.emit('config');
        const [w] = c.paid;
        if (w) io.emit('announce', { text: `${w.nick}, "${c.name}" turnuvasını kazandı!` });
        for (const z of c.paid) { await refresh(z.userId); presence.emit(z.userId, 'account', { msg: `Turnuvada ${z.place}. oldun${z.coins ? `: +${z.coins} coin` : ''}` }); }
      }
      for (const z of await m.ranked.months()) { await refresh(z.userId); presence.emit(z.userId, 'account', { msg: `${z.league} lig ödülün geldi: +${z.coins} coin ve ${z.item} plakası` }); }
      for (const z of await m.clubs.payDue()) { await refresh(z.userId); presence.emit(z.userId, 'account', { msg: `Kulüp hedefi ${z.step}. basamak: +${z.coins} coin` }); }
    } catch (e) { console.error('[yarışma]', e.code || e.message); } finally { sweeping = false; }
  };
  setInterval(sweep, DEV ? 5000 : 60000).unref();
  if (m.db) setInterval(() => errors.save(), 30000).unref();
  if (m.plan) { m.plan.onChange = () => io.emit('config'); setInterval(() => { if (!closing) m.plan.tick(); }, DEV ? 1000 : 5000).unref(); }

  // Açık kalan sayfalar, site güncellenince bu kodla eski kaldıklarını anlar
  const build = buildCode(__dirname);
  const threeAt = '/vendor/three-' + JSON.parse(fs.readFileSync(path.join(__dirname, 'node_modules', 'three', 'package.json'), 'utf8')).version;
  const release = new Release(path.join(__dirname, 'indir'));
  const fill = (html) => html.replaceAll('%SURUM%', build).replaceAll('/vendor/three/', threeAt + '/').replaceAll('/vendor/three-addons/', threeAt + '-addons/');
  /** public içindeki bir sayfa; geliştirirken her istekte yeniden okunur. */
  const sheet = (name) => { const read = () => fill(fs.readFileSync(path.join(__dirname, 'public', name), 'utf8')), ready = read(); return () => (DEV ? read() : ready); };

  const wsPort = Number(process.env.WS_PORT) || 0;
  if (wsPort) {
    createStream(app, wsPort);
    app.get('/js/baglanti.js', (req, res) => res.type('js').set('Cache-Control', 'no-cache')
      .send("import './akis.js';\nexport const options = { transports: ['websocket', 'polling'], tryAllTransports: true };\nexport const tunnel = true;\n"));
  }
  app.use(compression());
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });
  app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store').json({
      ok: true, pid: process.pid, uptime: Math.round((Date.now() - startedAt) / 1000),
      node: process.version, rooms: manager.rooms.size, players: io.engine.clientsCount, bots: crew ? crew.count : 0,
      members: !dbCfg ? 'kapalı' : m.db.ready ? 'hazır' : 'bağlanamadı',
    });
  });
  app.use('/api', createApi({
    m, dev: DEV, release, publicOrigin: process.env.PUBLIC_ORIGIN || '', onChange: refresh,
    onDelete: (userId) => { for (const s of presence.sockets(userId)) s.disconnect(true); },
  }));
  const closed = { 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-cache' };
  for (const [url, name] of [['/yonetim', 'yonetim.html'], ['/masaustu-giris', 'masaustu-giris.html'], ['/bekle', 'bekle.html']]) {
    const html = sheet(name);
    app.get(url, (req, res) => res.set(closed).type('html').send(html()));
  }
  // Windows uygulaması: tanıtım sayfası ve kurulum dosyaları (indir/ klasörü, bkz. MASAUSTU.md)
  app.get('/indir', (req, res) => res.sendFile(path.join(__dirname, 'public', 'indir.html')));
  app.use('/indir', express.static(path.join(__dirname, 'indir'), { index: false, redirect: false, setHeaders: (res, f) => { if (/\.(yml|json)$/.test(f)) res.set('Cache-Control', 'no-cache'); } }));
  app.get('/gizlilik', (req, res) => res.sendFile(path.join(__dirname, 'public', 'gizlilik.html')));
  app.get('/iletisim.json', (req, res) => res.json({ email: process.env.CONTACT_EMAIL || '' }));
  const lib = (name) => path.join(__dirname, 'node_modules', name);
  const longCache = { maxAge: '7d' };
  app.use(['/vendor/three', threeAt], express.static(path.join(lib('three'), 'build'), longCache));
  app.use(['/vendor/three-addons', threeAt + '-addons'], express.static(path.join(lib('three'), 'examples', 'jsm'), longCache));
  app.use('/vendor/ses', express.static(path.join(__dirname, 'node_modules', '@sapphi-red', 'web-noise-suppressor', 'dist'), longCache));
  app.use('/vendor/font', express.static(path.join(lib('@fontsource-variable/baloo-2'), 'files'), longCache));
  app.use('/shared', express.static(path.join(__dirname, 'shared')));
  if (DEV) app.use('/scripts', express.static(path.join(__dirname, 'scripts')));
  // Paylaşım kartı tam adres ister; ana sayfaya sitenin kendi adresi yazılır
  const page = sheet('index.html');
  app.get(['/', '/index.html'], (req, res) => {
    const own = process.env.PUBLIC_ORIGIN || `${req.protocol}://${/^[\w.:[\]-]+$/.test(req.headers.host || '') ? req.headers.host : 'localhost'}`;
    res.set('Cache-Control', 'no-cache').type('html').send(page().replaceAll('%ADRES%', own));
  });
  app.use(express.static(path.join(__dirname, 'public'), { index: false }));

  io.use(async (socket, next) => {
    socket.data.member = null;
    const ip = socket.data.ip = clientIp(socket.request);
    if (closing) return next(new Error('kapanıyor'));
    if (!guard.connect(ip)) return next(new Error('çok fazla bağlantı'));
    // Bağlantı kurulurken de kopabilir; sayaç her durumda geri alınır
    socket.conn.once('close', () => guard.disconnect(ip));
    flood(socket);
    if (m.db?.ready) {
      try {
        const s = await m.auth.session(socket.handshake.headers.cookie);
        if (s && !s.ban) socket.data.member = await m.members.brief(s.userId);
      } catch (e) { console.error('[bağlantı]', e.code || e.message); }
    }
    next();
  });

  io.on('connection', (socket) => {
    let room = null, id = 0, color = 0, since = 0;
    const userId = socket.data.member?.id || null, app = appOf(socket.request.headers['user-agent']);
    socket.emit('build', build);
    const playing = userId && socket.handshake.query.bekle !== '1';   // saat yanında bekleyen uygulama oyunda sayılmaz
    if (playing && !presence.sockets(userId).some((s) => s.data.game)) m.hello?.came(userId, socket.data.member.nick).catch((e) => console.error('[haber]', e.code || e.message));
    socket.data.game = !!playing;
    if (userId) { presence.add(userId, socket); parties.hello(userId); }
    socket.data.setMember = (brief) => {
      if (!brief) return;
      socket.data.member = brief;
      if (room) room.updateMember(id, manager.profile({ color }, brief));
    };

    /** Lider odaya girerken gruba yer ayırır ve onları çağırır. */
    const callParty = (target) => {
      const p = userId && parties.get(userId);
      if (!p || p.leader !== userId) return;
      const others = [...p.members].filter((x) => x !== userId && presence.status(x) !== 'offline');
      target.hold(others.map((x) => 'u' + x), 15000);
      for (const x of others) presence.emit(x, 'partyGo', { code: target.code, from: socket.data.member.nick });
    };
    const leave = () => {
      if (!room) return;
      socket.leave(room.code);
      socket.leave(room.code + '#' + id);
      m.stats?.spent(Date.now() - since);
      manager.leave(room, id);
      room = null; socket.data.room = null;
      socket.data.inRoom = false;
    };
    socket.data.expel = (msg) => { if (room) { leave(); socket.emit('kicked', { msg }); } };
    socket.data.evict = () => { if (room) { leave(); socket.emit('evicted'); } };
    // Sahibin attığı oyuncu: üyeyse hesabıyla, misafirse bağlantısıyla tanınır
    const key = userId ? 'u' + userId : socket.id;
    const enter = (target, data, ack) => {
      leave();
      if (target.banned.has(key)) return ack({ error: 'Bu odadan çıkarıldın, geri giremezsin.' });
      // Aynı üye aynı anda tek odada olabilir
      if (userId) for (const s of presence.sockets(userId)) if (s !== socket) s.data.evict();
      // Kanala önce girilir ki ilk 'room' yayını da ulaşsın
      socket.join(target.code);
      const p = target.add({ ...manager.profile(data, socket.data.member), key });
      if (!p) {
        socket.leave(target.code);
        return ack({ error: 'Bu oda dolu.' });
      }
      room = target; id = p.id; color = p.color; since = Date.now();
      socket.data.inRoom = true; socket.data.room = target;
      socket.join(room.code + '#' + id);
      ack({ id, room: room.view(), renamed: !socket.data.member && p.name === 'Oyuncu' && !['', 'Oyuncu'].includes(tidyName(data && data.name, S.NAME_MAX)) });
    };
    const on = (ev, fn) => socket.on(ev, (...args) => {
      try { fn(...args); } catch (e) { console.error(`[${ev}]`, e); }
    });
    const allow = (rule, ack) => {
      if (guard.allow(rule, key, socket.data.ip)) return true;
      ack?.({ error: 'Çok hızlı gidiyorsun, biraz bekleyip tekrar dene.' });
      return false;
    };
    const closed = (ack) => {
      if (closing) { ack({ error: 'Sunucu yenileniyor, birkaç saniye sonra tekrar dene.' }); return true; }
      const mt = S.cfg?.maintenance;
      if (mt?.on) ack({ error: mt.text || 'Oyun bakımda. Biraz sonra tekrar dene.' });
      return mt?.on;
    };
    const extraOf = (d) => (typeof d?.extra === 'string' && Object.hasOwn(S.EXTRA, d.extra) ? d.extra : null);
    const withAck = (fn) => (data, ack) => { if (typeof ack === 'function') fn(data, ack); };

    on('time', (ack) => { if (typeof ack === 'function' && allow('time')) ack(Date.now()); });
    on('create', withAck((data, ack) => {
      if (closed(ack) || !allow('create', ack)) return;
      if (manager.rooms.size >= MAX_ROOMS) return ack({ error: 'Sunucu dolu, biraz sonra tekrar dene.' });
      const lesson = !!data && data.lesson === true;
      const trial = !lesson && data && data.trial !== undefined ? S.TRIAL_MAPS.find((x) => x.id === data.trial)?.id : null;
      if (trial === undefined || (trial && S.cfg?.mapsOff.includes(trial))) return ack({ error: 'Bu harita şu an oynanamıyor.' });
      const free = !lesson && !trial;
      const created = manager.create({ bots: free && data?.bots === true && !!crew, auto: free && data?.auto === true, open: !lesson && !trial && !!data && data.open === true, lesson, trial, extra: free ? extraOf(data) : null, squad: !lesson && !trial && S.SQUAD_SIZES.includes(data?.squad) ? data.squad : 1 });
      if (!lesson && !trial) callParty(created);
      if (DEV && (S.MAPS[data && data.map] || (extraOf(data) && S.EXTRA_MAPS.some((x) => x.index === data.map)))) { created.forced = data.map; created.forcedTwist = data.twist; created.enterLobby(); }
      enter(created, data, ack);
      if ((lesson || trial) && room === created) m.stats?.add(lesson ? 'lesson' : 'trial');
    }));
    on('quick', withAck((data, ack) => {
      if (closed(ack) || !allow('quick', ack)) return;
      if (manager.rooms.size >= MAX_ROOMS) return ack({ error: 'Sunucu dolu, biraz sonra tekrar dene.' });
      if (data && data.queue) {
        const comp = compOf(data.queue);
        if (typeof comp === 'string') return ack({ error: comp });
        if (!userId || !socket.data.member) return ack({ error: 'Bunun için giriş yapmalısın.' });
        return enter(manager.findComp(comp, key), data, ack);
      }
      const weekly = data?.weekly === true;
      if (weekly && !S.weeklyRule(S.cfg, Date.now())) return ack({ error: 'Haftalık mod şu an kapalı.' });
      const extra = weekly ? null : extraOf(data);
      if (extra && !S.extraOn(extra, S.cfg)) return ack({ error: `${S.EXTRA[extra].name} şu an kapalı.` });
      const p = userId && parties.get(userId);
      // Gruptaki üye tek başına oynarsa grup dağılmaz; liderin odasında yer varsa oraya gider
      if (p && p.leader !== userId) {
        const at = presence.sockets(p.leader).map((s) => s.data.room).find((r) => r && !r.comp && r !== room && (r.quick || r.open) && !r.full && !(r.running && !r.practice));
        if (at) return enter(at, data, ack);
      }
      const keys = p && p.leader === userId ? [...p.members].filter((x) => presence.status(x) !== 'offline').map((x) => 'u' + x) : [key];
      const target = manager.findQuick({ key, not: room, need: keys.length, keys, squad: data?.squad, weekly, extra, bots: data?.bots !== false, auto: data?.auto !== false });
      if (keys.length > 1) callParty(target);
      enter(target, data, ack);
    }));
    on('join', withAck((data, ack) => {
      if (guard.blocked('wrong', key, socket.data.ip)) return ack({ error: 'Çok fazla yanlış kod denedin. Bir dakika bekle.' });
      if (!allow('join', ack)) return;
      const target = manager.find(data && data.code);
      if ((!target || target.state === LOBBY) && closed(ack)) return;
      if (!target) { guard.allow('wrong', key, socket.data.ip); return ack({ error: 'Bu kodla açık bir oda yok.' }); }
      // Yarışmalı odaya kodla girilmez; kopan oyuncu ve taşınanlar dönebilir
      if (target.comp && !target.known.has(key) && !target.held().includes(key)) return ack({ error: 'Bu odaya kodla girilemez.' });
      enter(target, data, ack);
    }));
    on('rooms', withAck((data, ack) => { if (allow('rooms', ack)) ack({ rooms: manager.listOpen() }); }));
    // Oda sahibinin işlemleri; yetkiyi ve lobi şartını Room denetler
    const host = (fn) => withAck((data, ack) => {
      if (!room) return ack({ error: 'Önce bir odaya gir.' });
      const now = Date.now();
      if (now - (socket.data.hostAt || 0) < 120) return ack({ error: 'Biraz yavaşla.' });
      socket.data.hostAt = now;
      const error = fn(data);
      ack(error ? { error } : { ok: true });
    });
    on('opt', host((o) => room.setOption(id, o)));
    on('start', host(() => room.start(id)));
    on('again', host(() => room.again(id)));
    on('skip', host(() => room.skip(id)));
    on('kick', host((pid) => room.kick(id, pid)));
    on('host', host((pid) => room.giveHost(id, pid)));
    on('show', withAck((data, ack) => {
      const error = room ? room.show(id) : 'Önce bir odaya gir.';
      ack(error ? { error } : { ok: true });
    }));
    on('vote', (mapId) => room && room.vote(id, mapId));
    on('team', (t) => room && room.pickTeam(id, t));
    if (DEV) on('devend', () => { if (room && room.state === 'RACING') room.endsAt = Date.now(); });   // yalnızca yerel deneme: turu bitirir
    on('act', () => room && room.touch(id));
    on('leave', leave);
    on('ready', (v) => room && room.setReady(id, v));
    on('m', (m) => room && room.move(id, m));
    on('push', () => room && room.push(id));
    on('swap', (kind) => room?.hide?.swap(id, kind));
    on('taunt', () => room?.hide?.taunt(id));
    on('tap', (t) => room?.game?.tap?.(id, t));
    on('grab', (v) => room && room.contact.grab(id, v));
    on('struggle', () => room && room.contact.struggle(id));
    on('say', async (what) => {
      if (!room) return;
      if (typeof what !== 'string' || !what.startsWith('duo_')) return room.contact.say(id, what);
      // Ortak kutlamaya davet: aralarında engel olanlar daveti görmez
      const r = room, me = socket.data.userId, others = me && m.friends ? [...r.players.values()].map((p) => p.member?.id).filter((x) => x && x !== me) : [];
      let no = others;
      try { no = others.length ? await m.friends.blocks(me, others) : []; } catch (e) { console.error('[kutlama]', e.code || e.message); }
      if (room === r) r.contact.ask(id, what, no);
    });
    on('duo', (to) => room && room.contact.join(id, to));
    on('bump', (t) => room && room.bump(id, t));
    on('door', (row, idx) => room && room.door(id, row, idx));
    // Kimliksiz istatistik: günün ilk oyunu ve birkaç olay (bkz. server/stats.js)
    const said = new Set();
    on('today', withAck((data, ack) => { if (m.stats && room && !said.has('today')) { said.add('today'); ack(m.stats.player({ ...(data && typeof data === 'object' ? data : {}), app })); } }));
    on('stat', (k) => { if (m.stats && typeof k === 'string' && !said.has(k) && said.size < 20) { said.add(k); m.stats.told(k); } });
    // Oyuncu şikâyeti: misafir de bildirebilir
    const told = new Set();
    on('report', async (data, ack) => {
      if (typeof ack !== 'function') return;
      try {
        const p = room && data && room.players.get(data.pid);
        if (!p || p.bot || p.id === id) throw new UserError('Bu oyuncu artık odada değil.');
        if (!m.db?.ready) throw new UserError('Şikâyetler şu an alınamıyor.');
        if (!REASONS.includes(data.reason)) throw new UserError('Bir sebep seç.');
        const who = room.code + '#' + p.id;
        if (told.has(who)) throw new UserError('Bu oyuncuyu zaten bildirdin, inceleniyor.');
        if (!guard.allow('report', key, socket.data.ip)) throw new UserError('Çok fazla bildirim gönderdin. Biraz sonra tekrar dene.');
        told.add(who);
        const me = room.players.get(id), tag = (x) => (x.member ? `${x.name}#${x.member.tag}` : `${x.name} (misafir)`);
        try {
          await m.reports.add({
            from: { id: userId, name: tag(me) }, to: { id: p.member ? p.member.id : null, name: tag(p) }, reason: data.reason, code: room.code, map: room.map.id,
            info: `${p.fixes} konum düzeltmesi, ${p.wins} şov kazandı`,
          });
        } catch (e) { if (!(e instanceof UserError)) told.delete(who); throw e; }
        ack({ ok: true });
      } catch (e) {
        if (!(e instanceof UserError)) console.error('[şikâyet]', e.code || e);
        ack({ error: e instanceof UserError ? e.message : 'Sunucuda bir sorun oldu.' });
      }
    });
    // Sesli sohbet: yalnızca tanıştırma, ses tarayıcılar arasında akar (server/voice.js)
    const talk = {
      key, userId, emit: (ev, d) => socket.emit(ev, d), room: () => room, pid: () => id, banned: () => (socket.data.member?.voiceUntil || 0) > Date.now(),
      info: () => { const p = room?.players.get(id), b = socket.data.member; return { uid: userId, name: b?.nick || p?.name || 'Oyuncu', color: p ? p.color : color, look: b?.look || null }; },
    };
    voice.add(talk);
    on('vjoin', async (d, ack) => {
      if (typeof ack !== 'function') return;
      if (!guard.allow('voice', key, socket.data.ip)) return ack({ error: 'Çok hızlı gidiyorsun, biraz bekleyip tekrar dene.' });
      if (Number.isInteger(d?.color) && !room) color = manager.profile({ color: d.color }, socket.data.member).color;
      try { ack(await voice.join(talk, d && typeof d === 'object' ? d : {})); } catch (e) { console.error('[ses]', e); ack({ error: 'Sunucuda bir sorun oldu.' }); }
    });
    on('vleave', () => voice.out(talk));
    on('vstate', (d) => voice.state(talk, d));
    on('vs', (to, d) => voice.signal(talk, to, d));
    on('vfx', (n) => voice.fx(talk, n));
    on('vhush', withAck((d, ack) => { const error = voice.hush(talk, d?.vid, !!d?.on); ack(error ? { error } : { ok: true }); }));
    // Oda içinden arkadaş ekleme ve davet
    const social = (fn) => async (arg, ack) => {
      if (typeof ack !== 'function') return;
      try {
        if (!userId || !m.db?.ready) throw new UserError('Önce giriş yap.');
        if (Date.now() - (socket.data.socialAt || 0) < 700) throw new UserError('Biraz yavaşla.');
        socket.data.socialAt = Date.now();
        ack(await fn(arg));
      } catch (e) {
        if (!(e instanceof UserError)) console.error('[sosyal]', e.code || e);
        ack({ error: e instanceof UserError ? e.message : 'Sunucuda bir sorun oldu.' });
      }
    };
    on('befriend', social(async (pid) => {
      const p = room && room.players.get(pid);
      if (!p || !p.member) throw new UserError('Bu oyuncu misafir, eklenemez.');
      return { status: await m.friends.request(userId, p.member.id) };
    }));
    const near = async (other) => (await m.friends.areFriends(userId, other)) || m.clubs.sameClub(userId, other);
    on('invite', social(async (friendId) => {
      if (!room) throw new UserError('Davet için önce bir odaya gir.');
      if (room.comp) throw new UserError('Bu odaya davet edilemez, herkes tek başına girer.');
      if (!Number.isInteger(friendId) || !(await near(friendId))) throw new UserError('Bu oyuncu arkadaşın ya da kulüp üyen değil.');
      if (presence.status(friendId) === 'offline') throw new UserError('Bu oyuncu çevrimdışı.');
      if (!room) throw new UserError('Davet için önce bir odaya gir.');
      presence.emit(friendId, 'invited', { from: socket.data.member.nick, code: room.code });
      return { ok: true };
    }));
    on('partyAdd', social(async (friendId) => {
      if (!Number.isInteger(friendId) || !(await near(friendId))) throw new UserError('Bu oyuncu arkadaşın ya da kulüp üyen değil.');
      parties.invite(userId, friendId);
      return { ok: true };
    }));
    on('partyJoin', social((from) => { parties.accept(userId, from); return { ok: true }; }));
    on('partyKick', social((id2) => { parties.kick(userId, id2); return { ok: true }; }));
    on('partyLeave', () => userId && parties.leave(userId));
    on('disconnect', () => {
      voice.drop(talk);
      leave();
      if (!userId) return;
      const b = socket.data.member;
      if (parties.get(userId) && b) names.set(userId, { nick: b.nick, tag: b.tag, level: b.level });
      presence.remove(userId, socket); parties.offline(userId);
      if (playing && !presence.sockets(userId).some((s) => s.data.game)) m.hello?.left(userId);
    });
  });

  const ticker = setInterval(() => {
    manager.tick(); parties.tick();
    m.stats?.tick(() => [...manager.rooms.values()].reduce((a, r) => a + r.humans.length, 0));
    if (!parties.of.size && names.size) names.clear();
    for (const r of [...manager.rooms.values()]) if (r.comp && r.state === LOBBY && (r.comp.kind === 'cup' ? Date.now() >= r.comp.endsAt : !m.ranked.on)) closeRoom(r.code, r.comp.kind === 'cup' ? 'Turnuva süresi doldu. Sonuçlar birazdan ana ekranda.' : 'Dereceli mod kapatıldı.');
    // Bakımda süren turlar biter, lobiye dönen odalar kapanır
    if (S.cfg?.maintenance.on) for (const r of [...manager.rooms.values()]) if (r.state === LOBBY) closeRoom(r.code, S.cfg.maintenance.text || 'Oyun bakıma alındı.');
  }, S.NET_TICK_MS);
  const voiceTick = setInterval(() => voice.tick(), 500);
  onShutdown({
    // Yeni oda açılmaz, oyunculara haber verilir, yazılmamış ödüller beklenir
    begin: () => { closing = true; io.emit('announce', { text: 'Sunucu yenileniyor. Birkaç saniye sonra yeniden bağlanacaksın.' }); },
    finish: async () => {
      const left = m.rewards ? await m.rewards.flush() : 0;
      if (left) console.error(`[kapanış] ${left} turun ödülü yazılamadı`);
      clearInterval(ticker); clearInterval(voiceTick);
      io.disconnectSockets(true);
      await Promise.all([m.stats?.save().catch(() => {}), errors.save()]);
      door.close(); server.close();
      await crew?.stop();
      await m.db?.close().catch(() => {});
    },
  });
  const door = openDoor(server, wsPort);
  server.on('error', (e) => { console.error('Sunucu açılamadı:', e.message); process.exit(1); });
  server.listen(PORT, () => console.log(`Parkur Online hazır: http://localhost:${PORT}`));
}

main().catch((e) => { console.error(e); process.exit(1); });
