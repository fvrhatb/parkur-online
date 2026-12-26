// Kare ölçer: gerçekten çizilen kareleri, aralarındaki en uzun boşluğu ve bir karenin bilgisayara yükünü ölçer.
export class Meter {
  constructor(gl) { Object.assign(this, { gl, ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), q: null, wait: null, gpu: 0, cpu: 0, last: 0, n: 0, worst: 0, from: performance.now(), t0: 0 }); }
  begin(now) {
    if (this.last) this.worst = Math.max(this.worst, now - this.last);
    this.last = this.t0 = now; this.n++;
    const { gl, ext } = this; if (!ext) return;
    // Ekran kartı süresi birkaç kare sonra okunur; aynı anda tek ölçüm
    if (this.wait && gl.getQueryParameter(this.wait, gl.QUERY_RESULT_AVAILABLE)) {
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) { const v = gl.getQueryParameter(this.wait, gl.QUERY_RESULT) / 1e6; this.gpu = this.gpu ? this.gpu * 0.9 + v * 0.1 : v; }
      gl.deleteQuery(this.wait); this.wait = null;
    }
    if (!this.wait && !this.q) { this.q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, this.q); }
  }
  end() {
    if (this.q) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.wait = this.q; this.q = null; }
    const v = performance.now() - this.t0; this.cpu = this.cpu ? this.cpu * 0.9 + v * 0.1 : v;
  }
  /** Son okumadan beri: { fps, worst (ms), work (ms; işlemci ve ekran kartından uzun süreni) } */
  read() {
    const t = performance.now(), d = t - this.from; if (d < 200) return null;
    const r = { fps: Math.round((this.n * 1000) / d), worst: this.worst, work: Math.max(this.cpu, this.gpu), cpu: this.cpu, gpu: this.gpu };
    this.n = this.worst = 0; this.from = t; return r;
  }
}
