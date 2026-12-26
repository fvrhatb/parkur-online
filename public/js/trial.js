// Süre yarışı: harita seçimi, yarı saydam hayalet, kontrol noktası farkları ve sonuç kartı.
import { COLORS } from '/shared/constants.js';
import { MAPS, mapAt, nextCheckpoint, progressOf } from '/shared/maps.js';
import { GHOST_MS, TRIAL_COINS, TRIAL_MAPS, TRIAL_MEDALS, TRIAL_TIMES, ghostAt, ghostSplits, trialMedal, unpackGhost } from '/shared/trials.js';
import { Bean } from './player.js';
import { button, el } from './ui.js';

const read = () => { try { return localStorage.getItem('parkur.hayalet') || 'me'; } catch { return 'me'; } };
/** Yüzde bir saniyeyle süre: 0:31.42 */
export const fine = (ms) => { const t = Math.round(ms / 10), s = Math.floor(t / 100); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${String(t % 100).padStart(2, '0')}`; };
const gap = (ms) => `${ms < 0 ? '−' : '+'}${(Math.abs(ms) / 1000).toFixed(2)}`;
const goal = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const medalMark = (tier, got) => { const m = el('span', `tmedal t${tier}${got ? '' : ' no'}`); m.setAttribute('aria-hidden', 'true'); return m; };

/** Yarı saydam rakip. Çarpmaz; oyuncuya yaklaşınca iyice silikleşir ki önünü kapatmasın. */
class Ghost {
  constructor(game, { list, name, color, look, ms }) {
    Object.assign(this, { game, list, ms, name, color, at: 0, splits: null });
    this.bean = new Bean(color, name, { ...look, aura: null, pet: null, trail: null, party: null });
    const seen = new Map(), copy = (m) => {
      if (!seen.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.transparent = true; c.userData.base = m.opacity; seen.set(m, c); }
      return seen.get(m);
    };
    this.bean.tilt.traverse((o) => { if (!o.material) return; o.castShadow = o.receiveShadow = false; o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material); });
    this.mats = [...seen.values()];
    this.bean.root.visible = false;
    game.scene.add(this.bean.root);
  }
  frame(t, dt) {
    const { room, map, camera, bean: b } = this.game, R = b.root, on = room?.trial && (room.state === 'RACING' || room.state === 'COUNTDOWN') && t * 1000 < this.ms + 1500;
    R.visible = !!on;
    if (!on) return;
    this.splits ||= ghostSplits(map, this.list, nextCheckpoint);
    const p = ghostAt(this.list, Math.max(0, t * 1000), this.at), G = this.bean.root;
    this.at = p.i; this.z = p.z;
    G.position.set(p.x, p.y, p.z); G.rotation.y = p.ry;
    const near = G.position.distanceTo(R.position), a = Math.max(0.1, Math.min(0.42, (near - 0.4) * 0.16)) * Math.min(1, Math.max(0, (this.ms + 1500 - t * 1000) / 1200));
    for (const m of this.mats) m.opacity = m.userData.base * a;
    if (this.bean.label) { this.bean.label.material.opacity = Math.min(0.8, near * 0.2); this.bean.label.visible = near > 2.5; }
    G.visible = camera.position.distanceTo(G.position) > 1.6;
    this.bean.update(dt, p.a, p.run);
  }
  get progress() { return this.z === undefined ? 0 : progressOf(this.game.map, this.z); }
  dispose() { this.bean.dispose(); for (const m of this.mats) m.dispose(); }
}

export class Trial {
  /** ui, game, api(yol), enter(harita), again(), leave(), me(): üye ya da null, off(): kapalı haritalar */
  constructor(o) { Object.assign(this, o); this.choice = read(); this.own = new Map(); this.ghost = null; this.run = []; this.map = null; }

  // ---- Harita seçimi ----
  sheet(title, nodes) { this.ui.sheet('trial', title, nodes); document.getElementById('sheet').classList.add('wide'); }
  get open() { return this.ui.sheetId === 'trial'; }
  mine(id) { const a = this.data?.mine[id] || Infinity, b = this.own.get(id)?.ms || Infinity, m = Math.min(a, b); return m === Infinity ? 0 : m; }
  async pick() {
    this.sheet('Süre yarışı', [el('p', 'empty', 'Haritalar yükleniyor…')]);
    this.data = await this.api('/trials').catch(() => ({ first: {}, mine: {} }));
    if (this.open) this.drawList();
  }
  drawList() {
    const off = this.off(), grid = el('div', 'mapgrid'), maps = TRIAL_MAPS.filter((m) => !off.includes(m.id)), gold = TRIAL_MAPS.filter((m) => trialMedal(m.id, this.mine(m.id)) === 3).length;
    for (const m of maps) {
      const best = this.mine(m.id), got = trialMedal(m.id, best), first = this.data.first[m.id];
      const b = this.ui.option(m.name, best ? `Rekorun ${fine(best)}` : 'Henüz koşmadın', () => this.detail(m.id), 'mapc'), row = el('span', 'tmedals');
      for (const k of [1, 2, 3]) row.append(medalMark(k, got >= k));
      b.setAttribute('aria-label', `${m.name}. ${best ? `Rekorun ${fine(best)}, ${got ? TRIAL_MEDALS[got - 1] + ' madalya' : 'madalya yok'}` : 'Henüz koşmadın'}`);
      b.prepend(this.pic(m.id)); b.append(row);
      if (first) b.append(el('span', 'tfirst', `1. ${first.nick} ${fine(first.ms)}`));
      grid.append(b);
    }
    this.sheet('Süre yarışı', [el('p', 'sub', `Tek başına koş, süreni geliştir. Herkes aynı engel düzeninde yarışır.${this.me() ? ` Altın madalyan: ${gold}/${TRIAL_MAPS.length}.` : ' Giriş yaparsan sürelerin kaydedilir.'}`), grid]);
  }
  pic(id) { const i = el('img', 'pic'); i.src = `maps/${id}.webp`; i.alt = ''; i.width = 480; i.height = 270; return i; }

  async detail(id) {
    this.map = id;
    const m = MAPS.find((x) => x.id === id);
    this.sheet(m.name, [el('p', 'empty', 'Yükleniyor…')]);
    const d = await this.api('/trials/' + id).catch(() => ({ mine: null, rank: null, friends: [], rows: [] }));
    if (!this.open || this.map !== id) return;
    const best = this.mine(id), got = trialMedal(id, best), left = el('div'), right = el('div'), box = el('div', 'tdetail'), goals = el('div', 'tgoals');
    TRIAL_TIMES[id].forEach((s, i) => {
      const g = el('div', got > i ? 'on' : '');
      g.append(medalMark(i + 1, got > i), el('strong', '', goal(s)), el('small', '', got > i ? 'Kazandın' : `${TRIAL_COINS[i]} coin`));
      g.title = TRIAL_MEDALS[i]; goals.append(g);
    });
    // Hayalet seçenekleri: yalnızca kaydı olanlar
    this.options = [best && ['me', 'Rekorun'], d.rows[0] && !d.rows[0].me && ['first', `Birinci: ${d.rows[0].nick}`], ...d.friends.filter((f) => f.nick !== d.rows[0]?.nick).map((f) => [String(f.id), f.nick]), ['off', 'Hayalet yok']].filter(Boolean);
    const seg = el('div', 'seg tghost');
    seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Hayalet rakip');
    const draw = () => seg.replaceChildren(...this.options.map(([v, text]) => {
      const b = button(v === this.rival ? 'on' : '', text, () => { this.setChoice(v); draw(); });
      b.setAttribute('aria-pressed', v === this.rival); return b;
    }));
    draw();
    const go = button('btn big', 'Başla', () => this.start(id));
    left.append(this.pic(id), el('p', 'sub', m.goal), goals, el('h3', '', 'Hayalet rakip'), seg, go);
    const ol = el('ol', 'rank');
    d.rows.forEach((r, i) => {
      const li = el('li', r.me ? 'me' : ''), n = el('span', 'n');
      n.append(el('strong', '', r.nick), el('small', '', '#' + r.tag));
      li.append(el('b', '', String(i + 1)), n, el('span', 'v', fine(r.ms))); ol.append(li);
    });
    right.append(el('h3', '', 'En hızlılar'), d.rows.length ? ol : el('p', 'empty', 'Henüz kimse koşmadı. İlk sen ol.'));
    if (d.rank && !d.rows.some((r) => r.me)) right.append(el('p', 'sub', `Sen ${d.rank}. sıradasın: ${fine(d.mine)}`));
    box.append(left, right);
    this.sheet(m.name, [button('btn small tback', '‹ Haritalar', () => this.drawList()), box]);
    document.getElementById('sheetBody').scrollTop = 0;
  }

  // ---- Hayalet ----
  setChoice(v) { this.choice = v; try { localStorage.setItem('parkur.hayalet', v); } catch { /* gizli mod */ } }
  /** Seçilen hayalet bu haritada yoksa sıradaki uygun olan. */
  get rival() { return (this.options?.some(([v]) => v === this.choice) ? this.choice : this.options?.[0][0]) || 'off'; }
  drop() { this.ghost?.dispose(); this.ghost = this.game.ghost = null; }
  put(g) { this.drop(); this.ghost = this.game.ghost = new Ghost(this.game, g); }
  async load(id) {
    this.drop();
    const of = this.rival, own = this.own.get(id), me = this.me();
    if (of === 'off') return;
    // Bu oturumdaki kendi koşun sunucudakinden iyiyse beklemeden kullanılır
    if (of === 'me' && own && !(this.data?.mine[id] < own.ms)) { this.put(own); return; }
    const g = await this.api(`/trials/${id}/ghost?of=${of}`).catch(() => null);
    if (!g || this.map !== id || this.rival !== of) return;
    const list = unpackGhost(Uint8Array.from(atob(g.data), (c) => c.charCodeAt(0)));
    if (list.length > 2) this.put({ list, ms: g.ms, name: of === 'me' ? 'Rekorun' : g.nick, color: g.color, look: g.look });
    else if (of === 'me' && me) this.drop();
  }
  async start(id) { this.map = id; const wait = this.load(id); await Promise.race([wait, new Promise((r) => setTimeout(r, 1500))]); await this.enter(id); }

  // ---- Koşu ----
  room(r) {
    const now = !!r?.trial;
    if (!now) { if (this.on) { this.on = false; this.drop(); } return; }
    this.on = true;
    if (this.round !== r.code + r.round) { this.round = r.code + r.round; this.run = []; if (this.ghost) this.ghost.at = 0; }
  }
  frame(t, dt) {
    this.ghost?.frame(t, dt);
    const g = this.game, b = g.body, ms = t * 1000;
    if (!this.on || g.room?.state !== 'RACING' || g.finished) return;
    if (!this.run.length || ms - this.run.at(-1)[0] >= GHOST_MS) this.run.push([ms, b.x, b.y, b.z, b.ry, g.anim]);
  }
  /** Kontrol noktası: hayalete göre fark. */
  split(n, total, t) {
    const at = this.ghost?.splits?.[n - 1], d = at === undefined ? null : t * 1000 - at;
    this.ui.flash({ big: d === null ? fine(t * 1000) : gap(d), sub: `Kontrol noktası ${n}/${total}`, tone: d === null ? '' : d <= 0 ? 'good' : 'bad' });
  }
  /** Üst köşede sıradaki hedef. */
  target(ms) {
    const T = TRIAL_TIMES[mapAt(this.game.map.index).id] || [];
    for (let k = 3; k >= 1; k--) if (ms <= T[k - 1] * 1000) return [k, `${TRIAL_MEDALS[k - 1]} ${goal(T[k - 1])}`];
    return [0, ''];
  }
  dot() { return this.ghost && { id: 'hayalet', color: this.ghost.color, mine: false, ghost: true, progress: this.ghost.progress, finish: null }; }

  /** Sonuç: madalya, süre ve sıradaki hedef. ms null ise bitirilemedi. */
  card(ms, look) {
    const id = this.game.map.id, had = this.own.get(id), box = el('div', 'tcard'), k = ms ? trialMedal(id, ms) : 0;
    if (ms && !(had?.ms <= ms)) {
      const b = this.game.body;
      this.own.set(id, { ms, list: [...this.run, [ms, b.x, b.y, b.z, b.ry, 1]], name: 'Rekorun', color: look.color, look: look.look });
      if (!this.options?.some(([v]) => v === 'me')) this.options = [['me', 'Rekorun'], ...(this.options || [['off', 'Hayalet yok']])];
      if (this.rival === 'me' && !(this.data?.mine[id] < ms)) this.put(this.own.get(id));
    }
    if (k) box.append(medalMark(k, true));
    box.append(el('strong', 'ttime', ms ? fine(ms) : 'Bitiremedin'));
    const next = ms ? k + 1 : 1, need = TRIAL_TIMES[id][next - 1];
    box.append(el('p', 'sub', next > 3 ? 'Altın sende. Şimdi rekorunu geliştir.' : ms ? `${TRIAL_MEDALS[next - 1]} madalya için ${((ms - need * 1000) / 1000).toFixed(2)} sn daha hızlı ol` : `Bronz madalya için hedef ${goal(need)}`));
    return { title: k ? `${TRIAL_MEDALS[k - 1]} madalya!` : ms ? 'Bitirdin!' : 'Olmadı, tekrar dene', box };
  }
  /** Sunucunun kaydettiği sonuç; satırlar [sınıf, yazı]. */
  reward(r) {
    const id = this.game.map.id;
    if (r.guest) return this.ui.membersOpen ? [['guest', 'Giriş yaparsan süren, madalyan ve hayaletin kaydedilir.']] : [];
    this.data ||= { first: {}, mine: {} };
    if (r.best) this.data.mine[id] = r.ms;
    const out = [];
    if (r.best) out.push(['level', r.prev ? `Yeni rekor! ${gap(r.ms - r.prev)} sn` : 'İlk süren kaydedildi']);
    else out.push(['', `Rekorun ${fine(r.prev)}`]);
    if (r.coins) out.push(['gain', `${r.won.map((k) => TRIAL_MEDALS[k - 1]).join(', ')} madalya: +${r.coins} coin`]);
    if (r.item) out.push(['level', 'Bütün altınlar sende! Zamanın ustası plakası açıldı']);
    return out;
  }
}
