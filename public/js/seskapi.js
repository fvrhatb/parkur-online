// Mikrofon kapısı: seviyeyi ölçer, konuşunca ya da tuşa basılınca açılır. Ses iş parçacığında çalışır.
const db = (x) => (x > 1e-6 ? 20 * Math.log10(x) : -120);
class Kapi extends AudioWorkletProcessor {
  constructor() {
    super();
    // İlk hece kesilmesin diye ses 20 ms geriden gelir, kapı ise anında karar verir
    this.ring = new Float32Array(Math.round(sampleRate * 0.02)); this.at = 0;
    this.o = { ptt: false, auto: true, thr: -50, gain: 1, mute: false }; this.down = false;
    this.level = -120; this.floor = -65; this.g = 0; this.hold = 0; this.n = 0; this.peak = -120;
    this.port.onmessage = ({ data }) => { if ('down' in data) this.down = data.down; else Object.assign(this.o, data); };
  }
  process([input], [output]) {
    const x = input[0], y = output[0], n = y.length, { o, ring } = this;
    let sum = 0;
    if (x) for (let i = 0; i < n; i++) sum += x[i] * x[i];
    const now = db(Math.sqrt(sum / n) * o.gain), dt = n / sampleRate;
    this.level = now > this.level ? now : Math.max(now, this.level - 120 * dt);
    // Gürültü tabanı: sessizlikte hızla iner, konuşurken çok yavaş çıkar
    if (now > -100) this.floor += (this.level < this.floor ? 6 : 0.12) * dt * (this.level - this.floor);
    const thr = o.auto ? Math.min(-32, Math.max(-56, this.floor + 11)) : o.thr;
    if (this.level > (this.g > 0.5 ? thr - 5 : thr)) this.hold = 0.3; else this.hold -= dt;
    const open = !o.mute && (o.ptt ? this.down : this.hold > 0), step = 1 / (sampleRate * (open ? 0.004 : 0.03));
    for (let i = 0; i < n; i++) {
      const v = ring[this.at]; ring[this.at] = x ? x[i] : 0; this.at = (this.at + 1) % ring.length;
      this.g = open ? Math.min(1, this.g + step) : Math.max(0, this.g - step);
      y[i] = Math.max(-1, Math.min(1, v * o.gain * this.g));
    }
    this.peak = Math.max(this.peak, now); this.n += n;
    if (this.n > sampleRate / 20) { this.port.postMessage({ db: this.peak, thr, open }); this.n = 0; this.peak = -120; }
    return true;
  }
}
registerProcessor('kapi', Kapi);
