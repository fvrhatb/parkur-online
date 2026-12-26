// Sesli sohbet motoru: mikrofon, kişi başına bir WebRTC bağlantısı, ses seviyeleri. Ekranı voiceui.js çizer.
import { prefs, setPref, onPref } from './prefs.js';
import { setDuck } from './audio.js';

const VENDOR = '/vendor/ses/';
const TALK_DB = -52;       // gelen ses bunun üstündeyse kişi konuşuyor sayılır
const rms = (an, buf) => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return s ? 20 * Math.log10(Math.sqrt(s / buf.length)) : -120; };
/** Karşı tarafın bize yollayacağı ses: konuşma için yeterli kalite, susunca veri yok, kayıp paket onarımı. */
const tune = (sdp) => {
  const pt = /a=rtpmap:(\d+) opus\//i.exec(sdp)?.[1];
  return pt ? sdp.replace(new RegExp(`a=fmtp:${pt} .*`), `a=fmtp:${pt} minptime=10;useinbandfec=1;usedtx=1;stereo=0;maxaveragebitrate=32000`) : sdp;
};

class Peer {
  constructor(v, p) {
    Object.assign(this, { v, vid: p.vid, talking: false, quietAt: 0, tries: 0, state: 'yeni', ice: [], buf: new Float32Array(512) });
    this.gain = v.ctx.createGain(); this.an = v.ctx.createAnalyser(); this.an.fftSize = 512;
    this.an.connect(this.gain).connect(v.out);
    this.open(p.relay);
  }
  /** Kanala sonradan giren arar. */
  get caller() { return this.v.me > this.vid; }
  open(relay) {
    this.relay = relay;
    const pc = this.pc = new RTCPeerConnection({ iceServers: this.v.ice, iceTransportPolicy: relay ? 'relay' : 'all', bundlePolicy: 'max-bundle' });
    pc.addTrack(this.v.track, this.v.stream);
    pc.onicecandidate = ({ candidate: c }) => { if (c?.candidate) this.send({ ice: { candidate: c.candidate, sdpMid: c.sdpMid, sdpMLineIndex: c.sdpMLineIndex } }); };
    pc.ontrack = ({ track, streams }) => this.hear(streams[0] || new MediaStream([track]));
    pc.onconnectionstatechange = () => this.changed();
    this.at = performance.now();
    if (this.caller) this.call();
  }
  send(d) { this.v.net.send('vs', this.vid, d); }
  async call(restart = false) {
    const { pc } = this;
    try { await pc.setLocalDescription(await pc.createOffer({ iceRestart: restart })); this.sdp(); } catch (e) { if (pc.signalingState !== 'closed') console.warn('[ses]', e.message); }
  }
  sdp() { const { type, sdp } = this.pc.localDescription; this.send({ sdp: { type, sdp: tune(sdp) } }); }
  async take(d) {
    const { pc } = this;
    try {
      if (d.again) { if (this.caller) await this.call(true); return; }
      if (d.sdp) {
        if (d.sdp.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(d.sdp);
        for (const c of this.ice.splice(0)) await pc.addIceCandidate(c);
        if (d.sdp.type === 'offer') { await pc.setLocalDescription(); this.sdp(); }
      } else if (d.ice) { if (pc.remoteDescription) await pc.addIceCandidate(d.ice); else if (this.ice.length < 60) this.ice.push(d.ice); }
    } catch (e) { if (pc.signalingState !== 'closed') console.warn('[ses]', e.message); }
  }
  hear(stream) {
    this.src?.disconnect();
    // Chrome, uzaktan gelen sesi ancak bir <audio> çalarken Web Audio'ya verir
    if (!this.tag) { this.tag = new Audio(); this.tag.muted = true; }
    this.tag.srcObject = stream; this.tag.play().catch(() => {});
    this.src = this.v.ctx.createMediaStreamSource(stream); this.src.connect(this.an);
  }
  changed() {
    const s = this.pc.connectionState;
    if (s === 'connected') { this.state = 'var'; this.tries = 0; } else if (s === 'failed') this.state = this.tries > 1 ? 'yok' : 'arıyor'; else if (this.state !== 'yok') this.state = 'arıyor';
    this.at = performance.now(); this.v.changed();
  }
  /** Kopan bağlantı yeniden aranır; uzun süre kurulamazsa ekranda belirtilir. */
  care(now) {
    if (this.pc.connectionState === 'connected') return;
    const wait = this.state === 'yok' ? 15000 : (this.pc.connectionState === 'disconnected' ? 5000 : 9000) * (1 + this.tries);
    if (now - this.at < wait) return;
    this.at = now;
    if (++this.tries > 1 && this.state !== 'yok') { this.state = 'yok'; this.v.changed(); }
    if (this.caller) this.call(true); else this.send({ again: 1 });
  }
  async stats() {
    const out = { rtt: null, loss: 0, relay: false }; let pair = null; const by = new Map();
    for (const r of (await this.pc.getStats()).values()) { by.set(r.id, r); if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; if (r.type === 'inbound-rtp') { const all = r.packetsLost + r.packetsReceived; out.loss = all > 0 ? Math.max(0, r.packetsLost / all) : 0; } }
    if (pair) { out.rtt = Math.round(pair.currentRoundTripTime * 1000); out.relay = [pair.localCandidateId, pair.remoteCandidateId].some((i) => by.get(i)?.candidateType === 'relay'); }
    return out;
  }
  close() { this.pc.onconnectionstatechange = null; this.pc.close(); this.src?.disconnect(); this.an.disconnect(); this.gain.disconnect(); if (this.tag) this.tag.srcObject = null; }
}

export class Voice {
  /** onChange(): ekran yenilensin. onTalk(vid, konuşuyor): vid 0 kendisidir. */
  constructor({ net, toast, sound, color, onChange, onTalk }) {
    Object.assign(this, { net, toast, sound, color, onChange, onTalk });
    this.on = false; this.busy = false; this.view = { opts: [], at: null, peers: [] }; this.want = 'auto'; this.me = 0;
    this.peers = new Map(); this.ice = null; this.micErr = null; this.talking = false; this.level = { db: -120, thr: -50, open: false }; this.testing = false; this.down = false;
    net.on('vc', (v) => this.take(v));
    net.on('vs', ({ from, d }) => this.peers.get(from)?.take(d));
    net.on('vfx', ({ from, n }) => { if (prefs.vFx && !prefs.vDeaf && !this.mutedFor(this.info(from))) this.sound('fx' + n); });
    net.on('vcOut', ({ msg }) => { if (this.on) { this.stop(); this.toast(msg); } });
    net.on('connect', () => { if (this.on) { this.clear(); this.view = { ...this.view, at: null, peers: [] }; this.enter(true).catch(() => {}); } });
    navigator.mediaDevices?.addEventListener?.('devicechange', () => { this.onChange(); });
    onPref((k) => this.pref(k));
    setInterval(() => this.tick(), 60);
  }
  info(vid) { return this.view.peers.find((p) => p.vid === vid) || null; }
  get list() { return this.on && this.view.at ? this.view.peers : []; }

  // ---- Katılma ve ayrılma ----
  async join(want = 'auto') {
    if (this.busy) return;
    this.want = want; this.lone = 0;
    if (this.on) { this.state(); return; }
    this.busy = true; this.onChange();
    try {
      await this.ready();
      this.on = true; await this.mic();
      if (!(await this.enter())) return;
      this.sound('vIn');
      if (this.micErr) this.toast(this.micErr);
    } catch (e) { console.error('[ses]', e); this.stop(); this.toast('Sesli sohbet bu tarayıcıda açılamadı.'); } finally { this.busy = false; this.onChange(); }
  }
  /** back: bağlantı koptuktan sonra dönüş. */
  async enter(back = false) {
    const r = await this.net.request('vjoin', { want: this.want, muted: this.quiet, deaf: prefs.vDeaf, hideIp: prefs.vHide, back, color: this.color() });
    if (!this.on) return false;
    if (r.error) { this.stop(); this.toast(r.error); return false; }
    this.ice = r.ice; this.sync(); return true;
  }
  leave() { if (!this.on) return; this.net.send('vleave'); this.sound('vOut'); this.stop(); }
  stop() {
    this.on = false; this.ice = null; this.clear(); this.view = { ...this.view, at: null, peers: [] };
    if (!this.testing) this.closeMic();
    this.duck(false); this.onChange();
  }
  clear() { for (const [vid, p] of this.peers) { if (p.talking) this.onTalk(vid, false); p.close(); } this.peers.clear(); }
  /** Ses bağlamı ve işleme zinciri: mikrofon -> gürültü azaltma -> kapı -> gönderilen ses. */
  async ready() {
    if (!this.ctx) {
      const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 48000, latencyHint: 'interactive' });
      await ctx.audioWorklet.addModule('/js/seskapi.js');
      this.gate = new AudioWorkletNode(ctx, 'kapi', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
      this.gate.port.onmessage = ({ data }) => { this.level = data; };
      const dest = ctx.createMediaStreamDestination(); dest.channelCount = 1;
      this.gate.connect(dest); this.stream = dest.stream; [this.track] = dest.stream.getAudioTracks();
      this.out = ctx.createGain(); this.echo = ctx.createGain(); this.echo.gain.value = 0;
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.003; lim.release.value = 0.12;
      this.gate.connect(this.echo).connect(ctx.destination); this.out.connect(lim).connect(ctx.destination);
      this.ctx = ctx; this.setGate(); this.volumes(); this.sink();
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }
  async mic() {
    this.closeMic(); this.micErr = null;
    if (!navigator.mediaDevices?.getUserMedia) { this.micErr = isSecureContext ? 'Bu tarayıcı mikrofonu açamıyor, yalnızca dinliyorsun.' : 'Mikrofon yalnızca güvenli (https) adreste açılır, yalnızca dinliyorsun.'; return; }
    const id = this.micJob = {};
    try {
      const want = { echoCancellation: prefs.vEcho, noiseSuppression: prefs.vNoise === 'std', autoGainControl: prefs.vGain, channelCount: 1 };
      let s;
      try { s = await navigator.mediaDevices.getUserMedia({ audio: { ...want, ...(prefs.vMic ? { deviceId: { exact: prefs.vMic } } : {}) } }); } catch (e) { if (!prefs.vMic || !['OverconstrainedError', 'NotFoundError'].includes(e.name)) throw e; s = await navigator.mediaDevices.getUserMedia({ audio: want }); }
      if (this.micJob !== id || (!this.on && !this.testing)) { for (const t of s.getTracks()) t.stop(); return; }
      this.micStream = s; this.micSrc = this.ctx.createMediaStreamSource(s);
      s.getAudioTracks()[0].onended = () => { if (this.micStream === s) { this.toast('Mikrofon bağlantısı kesildi'); this.mic().then(() => this.onChange()); } };
      const strong = prefs.vNoise === 'max' && await this.denoise();
      if (this.micStream !== s) return;
      if (strong) this.micSrc.connect(this.rnn).connect(this.gate); else this.micSrc.connect(this.gate);
    } catch (e) {
      this.micErr = e.name === 'NotAllowedError' ? 'Mikrofon izni verilmedi, yalnızca dinliyorsun.' : e.name === 'NotFoundError' ? 'Mikrofon bulunamadı, yalnızca dinliyorsun.' : 'Mikrofon açılamadı, başka bir program kullanıyor olabilir.';
    }
    this.state(); this.onChange();
  }
  closeMic() {
    this.micJob = null;
    if (this.micStream) { const s = this.micStream; this.micStream = null; for (const t of s.getTracks()) { t.onended = null; t.stop(); } this.micSrc.disconnect(); this.rnn?.disconnect(); }
    this.level = { db: -120, thr: this.level.thr, open: false };
  }
  /** Güçlü gürültü azaltma (RNNoise); ilk kullanımda indirilir. */
  async denoise() {
    if (this.rnn) return true;
    try {
      const { RnnoiseWorkletNode, loadRnnoise } = await import(VENDOR + 'index.js');
      const [wasmBinary] = await Promise.all([loadRnnoise({ url: VENDOR + 'rnnoise.wasm', simdUrl: VENDOR + 'rnnoise_simd.wasm' }), this.ctx.audioWorklet.addModule(VENDOR + 'rnnoise/workletProcessor.js')]);
      this.rnn = new RnnoiseWorkletNode(this.ctx, { maxChannels: 1, wasmBinary }); return true;
    } catch (e) { console.warn('[ses] güçlü gürültü azaltma açılamadı', e); this.toast('Güçlü gürültü azaltma açılamadı, standart kullanılıyor'); setPref('vNoise', 'std'); return false; }
  }

  // ---- Kanal ve kişiler ----
  take(v) {
    v = { peers: [], opts: [], ...v };
    const was = this.view, known = new Set(was.peers.map((p) => p.vid));
    this.view = v; this.me = v.me || 0;
    if (this.on && v.at && was.at && v.at !== was.at) { this.sound('vIn'); this.toast({ room: 'Oda sesine geçtin', party: 'Grup sesine geçtin', team: 'Takım sesine geçtin' }[v.at]); } else if (this.on && this.peers.size && v.me === was.me) {
      if (v.peers.some((p) => !known.has(p.vid))) this.sound('vIn'); else if (v.peers.length < was.peers.length) this.sound('vOut');
    }
    if (this.on && v.hushed && !was.hushed) this.toast('Oda sahibi sesini kapattı');
    this.sync(); this.setGate(); this.onChange();
  }
  sync() {
    if (!this.on || !this.ice) return;
    const want = new Map(this.view.at ? this.view.peers.map((p) => [p.vid, p]) : []);
    for (const [vid, p] of this.peers) if (!want.has(vid) || want.get(vid).relay !== p.relay || p.my !== this.me) { if (p.talking) this.onTalk(vid, false); p.close(); this.peers.delete(vid); }
    for (const [vid, p] of want) if (!this.peers.has(vid)) { const x = new Peer(this, p); x.my = this.me; this.peers.set(vid, x); }
    this.volumes();
  }
  changed() { this.onChange(); }

  // ---- Ses seviyeleri ----
  /** Kişinin kayıtlı sesi: { v: 0-2, off }. Üyelerde hatırlanır. */
  volOf(p) { const x = p?.uid ? prefs.vPeople?.[p.uid] : this.guests?.get(p?.vid); return x === undefined || x === null ? { v: 1, off: false } : { v: Math.min(200, Math.abs(x) - 1) / 100, off: x < 0 }; }
  setVol(p, { v, off }) {
    const x = (Math.round(v * 100) + 1) * (off ? -1 : 1);
    if (!p.uid) { (this.guests ||= new Map()).set(p.vid, x); } else {
      const all = { ...prefs.vPeople }; delete all[p.uid]; if (x !== 101) all[p.uid] = x;
      setPref('vPeople', Object.fromEntries(Object.entries(all).slice(-40)));
    }
    this.volumes(); this.onChange();
  }
  mutedFor(p) { return !p || p.hush || this.volOf(p).off; }
  volumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.out.gain.setTargetAtTime(prefs.vDeaf || this.testing ? 0 : prefs.vOut, t, 0.02);
    for (const [vid, x] of this.peers) { const p = this.info(vid); x.gain.gain.setTargetAtTime(this.mutedFor(p) ? 0 : this.volOf(p).v, t, 0.02); }
  }
  sink() { this.ctx?.setSinkId?.(prefs.vSpk || '').catch(() => {}); }
  /** Karşı tarafa susmuş mu görünüyor. */
  get quiet() { return this.testing || prefs.vMuted || prefs.vDeaf || !this.micStream; }
  setGate() { if (this.track) this.track.enabled = !this.testing && !prefs.vMuted && !prefs.vDeaf && !this.view.hushed; this.gate?.port.postMessage({ ptt: prefs.vMode === 'ptt', auto: prefs.vAuto, thr: prefs.vThr, gain: prefs.vIn, mute: !this.testing && (prefs.vMuted || prefs.vDeaf || !!this.view.hushed) }); }
  state() { if (this.on) this.net.send('vstate', { muted: this.quiet, deaf: prefs.vDeaf, want: this.want }); }
  toggleMute() {
    if (prefs.vDeaf) { setPref('vDeaf', false); setPref('vMuted', false); } else setPref('vMuted', !prefs.vMuted);
    this.sound(prefs.vMuted ? 'vMute' : 'vUnmute');
    if (!prefs.vMuted && this.on && !this.micStream) this.mic().then(() => { if (this.micErr) this.toast(this.micErr); });
  }
  toggleDeaf() { setPref('vDeaf', !prefs.vDeaf); this.sound(prefs.vDeaf ? 'vMute' : 'vUnmute'); }
  /** Bas konuş tuşu. Bırakınca ayarlanan süre kadar açık kalır. */
  press(on) {
    clearTimeout(this.upT);
    if (on) { if (!this.down) this.gate?.port.postMessage({ down: true }); this.down = true; return; }
    if (!this.down) return;
    this.upT = setTimeout(() => { this.down = false; this.gate?.port.postMessage({ down: false }); }, prefs.vRel);
  }
  fx(n) { this.net.send('vfx', n); }
  async hush(p) { const r = await this.net.request('vhush', { vid: p.vid, on: !p.hush }); if (r.error) this.toast(r.error); }
  /** Ayarlardaki "Kendini dinle". */
  async test(on) {
    if (this.testing === on) return;
    this.testing = on;
    if (on) { await this.ready(); if (!this.micStream) await this.mic(); if (this.micErr) { this.testing = false; this.toast(this.micErr); } } else if (!this.on) this.closeMic();
    if (!this.ctx) return;
    this.echo.gain.value = this.testing ? 1 : 0; this.setGate(); this.volumes(); this.state(); this.onChange();
  }
  pref(k) {
    if (!/^v[A-Z]/.test(k)) return;
    if (['vMic', 'vNoise', 'vEcho', 'vGain'].includes(k)) { if (this.micStream) { clearTimeout(this.micT); this.micT = setTimeout(() => this.mic(), 50); } }
    if (k === 'vSpk') this.sink();
    if (k === 'vHide' && this.on) { this.clear(); this.enter(); }
    this.setGate(); this.volumes();
    if (k === 'vMuted' || k === 'vDeaf') this.state();
    this.onChange();
  }
  duck(on) { setDuck(on ? 1 - prefs.vDuck : 1); }
  tick() {
    if (!this.on) return;
    const now = performance.now(); let any = false;
    // Kanalı kalmayanın mikrofonu açık unutulmasın
    if (this.view.at) this.lone = now; else if (now - (this.lone ||= now) > 45000) { this.lone = 0; this.leave(); this.toast('Konuşacak kimse kalmadığı için sesten ayrıldın'); return; }
    for (const [vid, p] of this.peers) {
      p.care(now);
      const i = this.info(vid), loud = !i?.muted && !i?.hush && rms(p.an, p.buf) > TALK_DB;
      if (loud) p.quietAt = now + 260;
      const t = loud || now < p.quietAt;
      if (t !== p.talking) { p.talking = t; this.onTalk(vid, t); }
      any ||= t && !prefs.vDeaf && !this.mutedFor(i);
    }
    const mine = !!this.micStream && this.level.open && this.level.db > -70;
    if (mine) this.mineAt = now + 200;
    const t = mine || now < (this.mineAt || 0);
    if (t !== this.talking) { this.talking = t; this.onTalk(0, t); }
    if (any !== this.ducked) { this.ducked = any; this.duck(any); }
  }
}
