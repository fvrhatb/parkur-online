// Girdi katmanı. Oyun yalnızca move(), takeJump(), takeDive(), takePush(), grab ve
// yaw/pitch kullanır. Klavye ve fare burada; dokunmatik touch.js'te, oyun kolu pad.js'te.
import { prefs, keyOf } from './prefs.js';

const ARROWS = { ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right' };
const WAY = { forward: [0, 1], back: [0, -1], left: [-1, 0], right: [1, 0] };
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');

let freed = false;
/** Fareyi oyun kendisi bırakır. Oyuncunun Esc'e basmasından böyle ayrılır. */
export function freeMouse() { if (document.pointerLockElement) { freed = true; document.exitPointerLock(); } }

export class Input {
  constructor(canvas) {
    this.down = new Set();         // basılı yön eylemleri (tuş kodu -> eylem)
    this.codes = new Map();
    this.stick = null;             // dokunmatik çubuk ya da kol: { x, y }, uzunluk en çok 1
    this.yaw = 0; this.pitch = 0.32;
    this.jump = false; this.push = false; this.dive = false; this.enabled = false;
    this.keyGrab = false; this.mouseGrab = false; this.padGrab = false;
    this.wheel = null;             // açık ifade tekerleği: { x, y } fare yönü
    this.onWheel = null; this.onNumber = null;
    this.onReady = null; this.onSide = null; this.onShow = null; this.onEsc = null;
    let dragging = false;
    // Fare kilitliyken basılan Esc'i tarayıcı sayfaya iletmez, yalnızca kilidi açar. Pencere değiştirmek Esc sayılmaz
    document.addEventListener('pointerlockchange', () => {
      const own = freed; freed = false;
      if (document.pointerLockElement || own) return;
      setTimeout(() => { if (this.enabled && document.hasFocus() && !document.pointerLockElement) this.onEsc?.(); }, 80);
    });

    addEventListener('keydown', (e) => {
      if (!this.enabled || document.body.dataset.pause || typing() || e.ctrlKey || e.metaKey || e.altKey) return;
      const act = this.actOf(e.code);
      if (WAY[act] || act === 'jump' || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (act) this.codes.set(e.code, act);
      if (WAY[act]) this.down.add(e.code);
      if (act === 'jump') this.jump = true;
      if (act === 'push') this.push = true;
      if (act === 'dive') this.dive = true;
      if (act === 'grab') this.keyGrab = true;
      const staff = !act && e.code === 'KeyX';
      const duo = !act && e.code === 'KeyB';
      if ((act === 'wheel' || staff || duo) && this.onWheel && !this.wheel) { this.wheel = { x: 0, y: 0, staff, duo, code: e.code }; this.onWheel(true); }
      if (/^Digit\d$/.test(e.code) && !act && this.onNumber) this.onNumber(Number(e.code[5]));
      if (this.onSide && WAY[act]?.[0]) this.onSide(WAY[act][0]);
      if (e.code === 'KeyG' && !act && this.onShow) this.onShow();
      if (act === 'ready' && this.onReady) this.onReady();
    });
    addEventListener('keyup', (e) => {
      if (this.codes.get(e.code) === 'grab') this.keyGrab = false;
      this.codes.delete(e.code); this.down.delete(e.code);
      if (this.wheel?.code === e.code) this.closeWheel(true);
    });
    addEventListener('blur', () => { this.release(); this.closeWheel(false); });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Dokunuştan sonra tarayıcının ürettiği sahte fare olayları sayılmaz
    let touchAt = -1e9;
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') touchAt = performance.now(); }, { capture: true });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || performance.now() - touchAt < 1000) return;
      if (e.button === 2) this.mouseGrab = true;
      // İlk tık fareyi kilitler; kilitliyken sol tık dalıştır
      else if (e.button === 0 && document.pointerLockElement === canvas) this.dive = true;
      document.activeElement?.blur?.();
      dragging = true;
      // Kilit reddedilirse sürükleyerek döndürme çalışmaya devam eder
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()?.catch?.(() => {});
    });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.mouseGrab = false; else dragging = false; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || !(dragging || document.pointerLockElement === canvas)) return;
      if (this.wheel) { this.wheel.x += e.movementX; this.wheel.y += e.movementY; this.onWheel(true); return; }
      this.turn(e.movementX * 0.0026, e.movementY * 0.0022);
    });
  }
  /** Tuşun eylemi. Ok tuşları, başka bir eyleme atanmadıkça hep yöndür. */
  actOf(code) {
    for (const a of ['forward', 'back', 'left', 'right', 'jump', 'dive', 'grab', 'push', 'wheel', 'ready']) if (keyOf(a) === code) return a;
    return ARROWS[code] || null;
  }
  /** Bakışı çevirir (radyan); hassasiyet ve ters bakış burada uygulanır. */
  turn(dx, dy) {
    this.yaw -= dx * prefs.sens;
    this.pitch = Math.max(-0.25, Math.min(1.1, this.pitch + dy * prefs.sens * (prefs.invert ? -1 : 1)));
  }
  release() { this.down.clear(); this.codes.clear(); this.stick = null; this.keyGrab = this.mouseGrab = this.padGrab = false; }
  setEnabled(v) {
    this.enabled = v;
    if (!v) { this.release(); this.jump = this.push = this.dive = false; this.closeWheel(false); freeMouse(); }
  }
  /** Kameraya göre dünya yönü; uzunluğu en çok 1. */
  move(out) {
    let sx = 0, sz = 0;
    for (const c of this.down) { const m = WAY[this.codes.get(c)]; if (m) { sx += m[0]; sz += m[1]; } }
    if (!sx && !sz && this.stick) { sx = this.stick.x; sz = this.stick.y; }
    const l = Math.hypot(sx, sz);
    if (!l) { out.x = out.z = 0; return out; }
    if (l > 1) { sx /= l; sz /= l; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    out.x = s * sz - c * sx;       // ileri=(s,c), sağ=(-c,s)
    out.z = c * sz + s * sx;
    return out;
  }
  get grab() { return this.keyGrab || this.mouseGrab || this.padGrab; }
  /** send: seçili ifade gönderilsin mi. */
  closeWheel(send) { if (!this.wheel) return; this.wheel = null; this.onWheel?.(false, send); }
  takeDive() { const d = this.dive; this.dive = false; return d; }
  takeJump() { const j = this.jump; this.jump = false; return j; }
  takePush() { const p = this.push; this.push = false; return p; }
}
