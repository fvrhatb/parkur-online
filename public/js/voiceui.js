// Sesli sohbetin ekranı: konuşanlar listesi, ses çubuğu, kişi penceresi, ses paneli, ayarlar ve kısa tuşlar.
import { prefs, setPref, onPref, keyOf, keyName } from './prefs.js';
import { el, button } from './ui.js';

const NAMES = { room: 'Oda sesi', party: 'Grup sesi', team: 'Takım sesi' };
const FX = ['Korna', 'Alkış', 'Ba dum tıs', 'Üzgün trombon', 'Zafer', 'Cırcır böceği', 'Kahkaha', 'Siren'];
const PATHS = {
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM6 11a6 6 0 0 0 12 0M12 17v4M8.5 21h7',
  ear: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2ZM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2Z',
  fx: 'M9 18V6l10-2v11M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0ZM19 15a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  out: 'M3.5 15.5c0-7 17-7 17 0v1.2a1.3 1.3 0 0 1-1.6 1.3l-2.7-.6a1.3 1.3 0 0 1-1-1.3v-1.6a11 11 0 0 0-6.4 0v1.6a1.3 1.3 0 0 1-1 1.3l-2.7.6a1.3 1.3 0 0 1-1.6-1.3Z',
};
function icon(id, off = false) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
  for (const d of [PATHS[id], off && 'M4 4 20 20'].filter(Boolean)) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}
const typing = () => { const e = document.activeElement; return !!e && (e.tagName === 'TEXTAREA' || e.isContentEditable || e.tagName === 'SELECT' || (e.tagName === 'INPUT' && !/^(checkbox|radio|range|button)$/.test(e.type))); };

export class VoiceUi {
  /** pics(): resim çizici. bean(pid): sahnedeki karakter ya da null. hides(pid): konuştuğu belli olmasın. */
  constructor({ voice, ui, pics, bean, hides, block, me, sound }) {
    Object.assign(this, { voice, ui, pics, bean, hides, block, me, sound });
    this.box = el('ul', ''); this.box.id = 'talkers'; this.box.setAttribute('aria-label', 'Sesli sohbettekiler'); document.body.append(this.box);
    this.bars = new Set(); this.said = new Map(); this.icons = new Map(); this.shots = new Map(); this.fxAt = -1e9;
    onPref((k) => { if (/^v[A-Z]|keys/.test(k)) this.draw(); });
    this.keys(); this.draw();
  }

  // ---- Kısa tuşlar ----
  keys() {
    const v = this.voice;
    // Farenin yan ve orta tuşu klavye tuşu gibi davranır; böylece her eyleme atanabilir
    const mouse = (type) => (e) => {
      const code = { 1: 'Mouse3', 3: 'Mouse4', 4: 'Mouse5' }[e.button];
      if (!code) return;
      if (e.button > 2 || Object.values(prefs.keys).includes(code)) e.preventDefault();
      document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true }));
    };
    addEventListener('mousedown', mouse('keydown'), true); addEventListener('mouseup', mouse('keyup'), true);
    let held = null;
    addEventListener('keydown', (e) => {
      if (!v.on && !v.testing) return;
      if (e.repeat || typing()) return;
      if (e.code === keyOf('talk')) { held = e.code; v.press(true); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === keyOf('mic')) v.toggleMute(); else if (e.code === keyOf('deaf')) v.toggleDeaf();
    });
    addEventListener('keyup', (e) => { if (e.code === held) { held = null; v.press(false); } });
    addEventListener('blur', () => { if (held) { held = null; v.press(false); } });
  }
  /** Telefondaki konuşma düğmesi: bas konuşta basılı tutulur, değilse mikrofonu açıp kapatır. */
  touch(down) { if (prefs.vMode === 'ptt') this.voice.press(down); else if (down) this.voice.toggleMute(); }

  // ---- Çizim ----
  draw() {
    if (this.wait) return;
    this.wait = true;
    setTimeout(() => { this.wait = false; this.paint(); }, 40);
  }
  /** Karakter resmi; oyun takılmasın diye boş anda çizilir ve saklanır. */
  face(p) {
    const img = el('img', 'face'), key = JSON.stringify([p.color, p.look]); img.alt = '';
    if (this.shots.has(key)) { img.src = this.shots.get(key); return img; }
    const work = () => { try { if (!this.shots.has(key)) this.shots.set(key, this.pics().outfit(p)); img.src = this.shots.get(key); } catch (e) { console.error(e); } };
    if (window.requestIdleCallback) requestIdleCallback(work, { timeout: 1500 }); else setTimeout(work, 60);
    return img;
  }
  marks(p) {
    const out = [];
    if (p.hush) out.push(el('small', 'bad', 'susturuldu')); else if (p.vid && this.voice.volOf(p).off) out.push(el('small', 'bad', 'sende kapalı'));
    if (p.deaf) out.push(icon('ear', true)); else if (p.muted) out.push(icon('mic', true));
    const x = p.vid && this.voice.peers.get(p.vid);
    if (x && x.state !== 'var') out.push(el('small', 'bad', x.state === 'yok' ? 'bağlanamadı' : 'bağlanıyor'));
    return out;
  }
  self() { return { vid: 0, ...this.me(), name: 'Sen', muted: this.voice.quiet, deaf: prefs.vDeaf, hush: this.voice.view.hushed }; }
  isTalking(vid) { return vid ? !!this.voice.peers.get(vid)?.talking : this.voice.talking; }
  paint() {
    const v = this.voice, live = v.on && !!v.view.at;
    document.body.dataset.voice = live ? '1' : '';
    Object.assign(this.box.dataset, { size: prefs.vSize, names: prefs.vNames, who: prefs.vWho, side: prefs.vSide });
    this.box.hidden = !live;
    let all = live ? [this.self(), ...v.list] : [];
    const more = Math.max(0, all.length - prefs.vMax);
    if (more) { const last = (p) => (this.isTalking(p.vid) ? Infinity : this.said.get(p.vid) || 0), keep = new Set([...all].sort((a, b) => last(b) - last(a)).slice(0, prefs.vMax)); all = all.filter((p) => keep.has(p)); }
    const items = all.map((p) => {
      const li = el('li', this.isTalking(p.vid) ? 'talk' : ''), n = el('span', '', p.name);
      li.dataset.vid = p.vid; li.append(this.face(p), n); n.append(...this.marks(p));
      if (p.vid) li.addEventListener('click', () => this.person(p.vid));
      return li;
    });
    if (more) items.push(el('li', 'more', `+${more}`));
    this.box.replaceChildren(...items);
    for (const b of this.bars) if (b.isConnected) this.fill(b); else if (performance.now() - b.born > 2000) this.bars.delete(b);
    const t = document.getElementById('tTalk');
    if (t) { t.textContent = prefs.vMode === 'ptt' ? 'Konuş' : v.quiet ? 'Sesin kapalı' : 'Sesin açık'; t.classList.toggle('off', prefs.vMode !== 'ptt' && v.quiet); }
    const lob = document.getElementById('lobbyVoice');
    if (lob) { if (!lob.firstChild) lob.append(this.bar()); lob.hidden = !v.on && !v.view.opts.length; }
    if (this.ui.sheetId === 'voicep' && this.pid) this.person(this.pid, true);
    this.heads();
  }
  talk(vid, on) {
    for (const e of document.querySelectorAll(`[data-vid="${vid}"]`)) e.classList.toggle('talk', on);
    if (on) { this.said.set(vid, performance.now()); if (this.voice.list.length + 1 > prefs.vMax) this.draw(); }
    if (!on) this.said.set(vid, performance.now());
    this.heads();
  }
  /** Konuşanın başının üstündeki simge. Saklananda gösterilmez. */
  heads() {
    const now = new Set();
    for (const p of this.voice.list) if (p.pid && this.isTalking(p.vid) && !this.voice.mutedFor(p) && !this.hides(p.pid)) { const b = this.bean(p.pid); if (b) now.add(b); }
    for (const b of this.icons.keys()) if (!now.has(b)) { b.setTalk(false); this.icons.delete(b); }
    for (const b of now) { b.setTalk(true); this.icons.set(b, true); }
  }

  // ---- Ses çubuğu: ana ekranda, lobide ve menüde ----
  bar() { const b = el('div', 'voice'); b.born = performance.now(); this.bars.add(b); this.fill(b); return b; }
  fill(box) {
    const v = this.voice, { opts, at } = v.view;
    const ib = (ic, off, label, fn, cls = '') => { const b = button('vbtn ' + (off ? 'off ' : '') + cls, '', (e) => { e.currentTarget.blur(); fn(); }); b.append(icon(ic, off)); b.title = label; b.setAttribute('aria-label', label); return b; };
    box.classList.toggle('on', v.on); box.hidden = v.view.no === 'off';
    if (!v.on) {
      if (v.view.no === 'ban') { box.replaceChildren(el('p', 'sub', 'Sesli sohbeti kullanman bir yetkili tarafından süreli olarak durduruldu.')); return; }
      if (!opts.length) { box.replaceChildren(el('p', 'sub', 'Sesli konuşmak için arkadaşlarınla grup kur ya da özel odaya gir.')); return; }
      const who = [...new Set(opts.flatMap((o) => o.who))], b = button('btn talkin', '', () => v.join(opts[0].k === 'team' ? 'team' : 'auto'));
      b.append(icon('mic'), el('span', '', v.busy ? 'Bağlanıyor…' : 'Sese katıl')); b.disabled = v.busy;
      box.replaceChildren(b, el('p', 'sub', who.length ? `Şu an seste: ${who.slice(0, 4).join(', ')}${who.length > 4 ? ` ve ${who.length - 4} kişi daha` : ''}` : 'Mikrofonun sen basınca açılır, istediğin an kapatırsın.'));
      return;
    }
    const lost = v.list.filter((p) => v.peers.get(p.vid)?.state === 'yok'), wait = v.list.some((p) => ['yeni', 'arıyor'].includes(v.peers.get(p.vid)?.state));
    const [k, text] = !at ? ['wait', 'Konuşacak kanal bekleniyor'] : lost.length ? ['bad', `${lost.map((p) => p.name).join(', ')} ile bağlantı kurulamadı`] : wait ? ['wait', 'Bağlanıyor'] : v.micErr ? ['wait', 'Yalnızca dinliyorsun'] : v.list.length ? ['ok', 'Bağlı'] : ['ok', 'Bağlı, henüz kimse yok'];
    const head = el('div', 'vhead'), t = el('div', 'vt');
    t.append(el('strong', '', at ? NAMES[at] : 'Sesli sohbet'), el('span', k, text));
    head.append(t, ib('mic', v.quiet || v.view.hushed, prefs.vMuted || prefs.vDeaf ? 'Mikrofonu aç' : 'Mikrofonu sustur', () => v.toggleMute()), ib('ear', prefs.vDeaf, prefs.vDeaf ? 'Sesleri aç' : 'Sesleri kapat', () => v.toggleDeaf()), ib('fx', false, 'Ses paneli', () => this.fxSheet()), ib('out', false, 'Sesten ayrıl', () => v.leave(), 'leave'));
    const nodes = [head];
    if (opts.length > 1) {
      const s = el('div', 'seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Ses kanalı');
      for (const o of opts) { const b = button(o.k === at ? 'on' : '', NAMES[o.k].split(' ')[0], () => v.join(o.k)); b.setAttribute('aria-pressed', o.k === at); s.append(b); }
      nodes.push(s);
    }
    if (v.view.hushed) nodes.push(el('p', 'sub', 'Oda sahibi sesini kapattı. Diğerleri seni duymuyor.')); else if (v.micErr) nodes.push(el('p', 'sub', v.micErr)); else if (prefs.vMode === 'ptt' && !document.body.dataset.touch) nodes.push(el('p', 'sub', `Konuşurken ${keyName(keyOf('talk'))} tuşuna basılı tut.`));
    if (v.list.length) {
      const ul = el('ul', 'vlist');
      ul.append(...v.list.map((p) => { const li = el('li', this.isTalking(p.vid) ? 'talk' : ''), b = button('', '', () => this.person(p.vid)), vol = v.volOf(p).v; li.dataset.vid = p.vid; b.append(this.face(p), el('span', 'nm', p.name), ...this.marks(p), ...(vol !== 1 ? [el('small', '', `%${Math.round(vol * 100)}`)] : [])); b.setAttribute('aria-label', `${p.name}: ses ayarı`); li.append(b); return li; }));
      nodes.push(ul);
    }
    box.replaceChildren(...nodes);
  }

  // ---- Kişi penceresi ----
  person(vid, again = false) {
    const v = this.voice, p = v.info(vid), ui = this.ui;
    if (!p) { if (again) ui.closeSheet(); return; }
    this.pid = vid;
    // Çubuk sürüklenirken pencere yeniden çizilmesin
    if (again && document.activeElement?.type === 'range') return;
    const set = v.volOf(p), row = el('label', 'set'), i = el('input'), o = el('output', '', `%${Math.round(set.v * 100)}`);
    i.type = 'range'; Object.assign(i, { min: 0, max: 200, step: 5, value: set.v * 100 });
    i.addEventListener('input', () => { o.textContent = `%${i.value}`; v.setVol(p, { v: i.value / 100, off: v.volOf(p).off }); });
    row.append(el('span', '', 'Sesi'), i, o);
    const info = el('p', 'sub vinfo', this.lastInfo?.vid === vid ? this.lastInfo.text : 'Bağlantı ölçülüyor…');
    const go = (title, text, fn, cls) => ui.option(title, text, fn, cls);
    ui.sheet('voicep', p.name, [
      row,
      go(set.off ? 'Sesini aç' : 'Benim için sustur', set.off ? 'Onu yeniden duyarsın.' : 'Yalnızca sen duymazsın, ona haber verilmez.', () => { v.setVol(p, { v: v.volOf(p).v, off: !set.off }); this.person(vid); }),
      v.view.boss && go(p.hush ? 'Odada sesini aç' : 'Odada sustur', p.hush ? 'Herkes onu yeniden duyar.' : 'Bu odadaki kimse onu duymaz.', () => v.hush(p)),
      p.uid && this.me().member && go('Engelle', 'Seste ve oyunda birbirinize ulaşamazsınız.', async () => { if (await this.block(p.uid)) ui.closeSheet(); }, 'danger'),
      p.pid && ui.membersOpen && go('Bildir', 'Küfür, hakaret ya da sürekli gürültü. Ses kaydedilmez.', async () => { if (await ui.actions.report(p.pid, 'voice')) ui.closeSheet(); }, 'danger'),
      info,
    ].filter(Boolean));
    clearTimeout(this.infoT);
    const look = async () => {
      const x = v.peers.get(vid);
      if (!info.isConnected || !x) return;
      const s = await x.stats().catch(() => null);
      if (s && info.isConnected) info.textContent = x.state === 'yok' ? 'Bağlantı kurulamadı. İnternet bağlantılarınız doğrudan konuşmaya izin vermiyor olabilir, denemeye devam ediyoruz.' : s.rtt === null ? 'Bağlanıyor…' : `Gecikme ${s.rtt} ms, kayıp %${Math.round(s.loss * 100)}, ${s.relay ? 'aktarma üzerinden' : 'doğrudan bağlantı'}.`;
      this.lastInfo = { vid, text: info.textContent };
      this.infoT = setTimeout(look, 1500);
    };
    look();
  }
  fxSheet() {
    const g = el('div', 'fxgrid'), all = FX.map((t, n) => button('btn', t, () => {
      const left = this.fxAt + 5000 - performance.now();
      if (left > 0) return;
      if (this.voice.quiet || this.voice.view.hushed) { this.ui.toast('Önce mikrofonunu aç'); return; }
      this.fxAt = performance.now(); this.voice.fx(n); this.sound('fx' + n);
      for (const b of all) b.disabled = true;
      setTimeout(() => { for (const b of all) b.disabled = false; }, 5000);
    }));
    if (performance.now() - this.fxAt < 5000) { for (const b of all) b.disabled = true; setTimeout(() => { for (const b of all) b.disabled = false; }, 5000 - (performance.now() - this.fxAt)); }
    g.append(...all);
    this.ui.sheet('voicefx', 'Ses paneli', [g, el('p', 'sub', 'Kanaldaki herkes duyar. Beş saniyede bir ses çalabilirsin. İstemeyen Ayarlar bölümünden kapatır.')]);
  }

  // ---- Ayarlar ----
  options({ row, slider, check, redraw }) {
    const v = this.voice, pct = (x) => `%${Math.round(x * 100)}`, touch = document.body.dataset.touch;
    const seg = (name, label, list) => {
      const s = el('div', 'seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label);
      for (const [val, t] of list) { const on = prefs[name] === val, b = button(on ? 'on' : '', t, () => { setPref(name, val); redraw(); }); b.setAttribute('aria-pressed', on); s.append(b); }
      const d = el('div', 'vopt'); d.append(el('span', '', label), s); return d;
    };
    // Tarayıcı, cihaz adlarını ancak mikrofon izni verilince söyler
    const fills = [], find = button('btn small buy', 'Mikrofon ve kulaklıklarımı göster', () => load(true)), note = el('p', 'sub', 'Tarayıcı, takılı cihazlarını görmek için mikrofon izni ister. Ses kaydedilmez.');
    const load = async (ask) => {
      const md = navigator.mediaDevices;
      if (!md?.enumerateDevices) { find.hidden = true; note.textContent = isSecureContext ? 'Bu tarayıcı cihaz seçmeye izin vermiyor.' : 'Cihazların yalnızca güvenli (https) adreste görünür.'; return; }
      find.disabled = true;
      try {
        let all = await md.enumerateDevices();
        const named = () => all.some((x) => x.label && x.kind.startsWith('audio'));
        if (!named() && !ask) ask = !!window.parkurApp || (await navigator.permissions?.query({ name: 'microphone' }).catch(() => null))?.state === 'granted';
        if (!named() && ask) {
          const s = await md.getUserMedia({ audio: true });
          all = await md.enumerateDevices();   // Firefox adları yalnızca mikrofon açıkken verir
          for (const t of s.getTracks()) t.stop();
        }
        for (const f of fills) f(all);
        find.hidden = note.hidden = named();
      } catch (e) {
        note.hidden = false;
        note.textContent = e.name === 'NotAllowedError' ? 'Mikrofon izni kapalı. Adres çubuğunun solundaki simgeden mikrofona izin ver, sonra yeniden dene.' : e.name === 'NotFoundError' ? 'Takılı bir mikrofon bulunamadı. Mikrofonunu ya da kulaklığını takıp yeniden dene.' : 'Mikrofon açılamadı, başka bir program kullanıyor olabilir.';
      } finally { find.disabled = false; }
    };
    // Kulaklık takılıp çıkarılınca liste kendini yeniler
    const plugged = () => { if (find.isConnected) load(false); else navigator.mediaDevices.removeEventListener('devicechange', plugged); };
    navigator.mediaDevices?.addEventListener?.('devicechange', plugged);
    const device = (name, kind, label) => {
      const s = el('select'), d = el('label', 'vopt dev'); s.append(new Option('Sistemin seçtiği', '')); d.append(el('span', '', label), s);
      fills.push((all) => {
        const list = all.filter((x) => x.kind === kind && x.label), std = list.find((x) => x.deviceId === 'default'), real = list.filter((x) => x.deviceId && !['default', 'communications'].includes(x.deviceId));
        const now = std && (real.find((x) => x.groupId === std.groupId && std.label.endsWith(x.label)) || real.find((x) => std.label.endsWith(x.label)))?.label;
        s.replaceChildren(new Option(now ? `Sistemin seçtiği: ${now}` : 'Sistemin seçtiği', ''), ...real.map((x) => new Option(x.label, x.deviceId)));
        if (prefs[name] && real.length && !real.some((x) => x.deviceId === prefs[name])) s.append(new Option('Seçtiğin cihaz takılı değil', prefs[name]));
        s.value = prefs[name]; if (s.selectedIndex < 0) s.value = '';
      });
      s.addEventListener('change', () => { setPref(name, s.value); s.blur(); });
      return d;
    };
    const meter = el('div', 'meter'), fill = el('i'), mark = el('b'); meter.append(fill, mark); meter.setAttribute('aria-hidden', 'true');
    const at = (db) => Math.max(0, Math.min(100, ((db + 90) / 80) * 100));
    let seen = false;
    const loop = () => {
      if (!meter.isConnected) { if (!seen) { seen = true; setTimeout(loop, 100); } else setTimeout(() => { if (!document.querySelector('.meter') && v.testing) v.test(false); }, 200); return; }
      seen = true;
      const live = !!v.micStream; fill.style.width = `${live ? at(v.level.db) : 0}%`; fill.className = v.level.open ? 'open' : ''; mark.style.left = `${at(prefs.vAuto ? v.level.thr : prefs.vThr)}%`; mark.hidden = prefs.vMode === 'ptt' || (prefs.vAuto && !live);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    const test = button('btn small', v.testing ? 'Denemeyi bitir' : 'Kendini dinle', async () => { test.disabled = true; await v.test(!v.testing); redraw(); });
    const out = [
      el('h3', '', 'Sesli sohbet'), note, find, device('vMic', 'audioinput', 'Mikrofon'), slider('vIn', 'Giriş sesi', 0, 2, 0.05, pct)];
    if (window.AudioContext && 'setSinkId' in AudioContext.prototype) out.push(device('vSpk', 'audiooutput', 'Hoparlör')); else out.push(el('p', 'sub', 'Bu tarayıcıda hoparlör seçilemiyor, bilgisayarının ses ayarındaki kullanılır.'));
    load(false);
    out.push(slider('vOut', 'Gelen ses', 0, 2, 0.05, pct), meter, test,
      el('p', 'sub', v.testing ? `Kendini duyuyorsun, arkadaşların şu an seni duymuyor.${prefs.vMode === 'ptt' ? ` ${keyName(keyOf('talk'))} tuşuna basılı tutup konuş.` : ''}` : 'Kulaklıkla dene, hoparlörde ses kendini tekrarlayabilir.'),
      seg('vMode', 'Mikrofon ne zaman açılsın', [['voice', 'Konuşunca'], ['ptt', 'Bas konuş']]));
    if (prefs.vMode === 'voice') {
      out.push(check('vAuto', 'Hassasiyeti kendisi ayarlasın', 'Odandaki gürültüyü ölçer, sesin onu geçince açılır.', (x) => { setPref('vAuto', x); redraw(); }));
      if (!prefs.vAuto) out.push(slider('vThr', 'Hassasiyet', -90, -10, 1, (x) => `${x} dB`), el('p', 'sub', 'Çubuktaki çizgiyi, sustuğundaki seviyenin biraz üstüne getir.'));
    } else out.push(slider('vRel', 'Bırakınca', 0, 2000, 50, (x) => `${(x / 1000).toFixed(2).replace('.', ',')} sn`), el('p', 'sub', touch ? 'Oyunda Konuş düğmesine basılı tut.' : `Tuş: ${keyName(keyOf('talk'))}. Aşağıdaki Tuşlar bölümünden değiştirebilirsin, farenin yan tuşları da olur.`));
    out.push(seg('vNoise', 'Gürültü azaltma', [['off', 'Kapalı'], ['std', 'Standart'], ['max', 'Güçlü']]),
      check('vEcho', 'Yankıyı engelle', 'Hoparlör kullanıyorsan açık kalsın.'),
      check('vGain', 'Ses seviyemi dengele', 'Kısık sesi yükseltir, bağırmayı yumuşatır.'),
      slider('vDuck', 'Oyunu kıs', 0, 1, 0.05, pct), el('p', 'sub', 'Biri konuşurken oyunun müziği ve efektleri bu kadar kısılır.'),
      check('vFx', 'Ses paneli sesleri', 'Arkadaşlarının çaldığı kısa sesleri duyarsın.'));
    if (v.view.relay) out.push(check('vHide', 'IP adresimi gizle', 'Ses aktarma sunucusundan geçer, gecikme biraz artabilir. Kapalıyken seninle konuşanlar IP adresini öğrenebilir.'));
    out.push(el('h3', '', 'Oyunda konuşanlar listesi'), seg('vWho', 'Kimler görünsün', [['always', 'Herkes'], ['talk', 'Konuşan']]), seg('vNames', 'Adlar', [['always', 'Her zaman'], ['talk', 'Konuşurken']]),
      seg('vSize', 'Boyut', [['s', 'Küçük'], ['m', 'Orta'], ['l', 'Büyük']]), seg('vMax', 'En çok kişi', [[4, '4'], [8, '8'], [13, 'Hepsi']]), ...(touch ? [] : [seg('vSide', 'Yeri', [['left', 'Sol'], ['right', 'Sağ']])]));
    return out;
  }
}
