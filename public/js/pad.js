// Oyun kolu (Xbox ve PlayStation düzeni). Oyunda Input'u doldurur, menülerde odağı gezdirir.
import { drawHints } from './hint.js';

const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const DEAD = 0.2;
const curve = (x, y) => { const l = Math.hypot(x, y); if (l < DEAD) return null; const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l; return { x: x * k, y: y * k }; };

export class Pad {
  /** hooks: { ready() , busy() } busy: menü ya da pencere açık, yön tuşları odağı gezdirir. */
  constructor(input, hooks) {
    Object.assign(this, { input, hooks, was: [], mine: false, repeat: 0 });
    for (const ev of ['keydown', 'pointerdown', 'mousemove']) addEventListener(ev, (e) => { if (e.isTrusted && !(ev === 'mousemove' && Math.hypot(e.movementX, e.movementY) < 4)) this.use(null); }, { capture: true, passive: true });
    let last = performance.now();
    const loop = (t) => { requestAnimationFrame(loop); this.poll(Math.min(0.05, Math.max(0, t - last) / 1000)); last = t; };
    requestAnimationFrame(loop);
  }
  use(kind) {
    if ((document.body.dataset.pad || null) === kind) return;
    document.body.dataset.pad = kind || '';
    if (kind) document.body.dataset.touch = '';
    drawHints(); this.hooks.changed?.();
  }
  poll(dt) {
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g && g.connected && g.mapping === 'standard'), { input } = this;
    if (!p) { if (this.mine) this.drop(); return; }
    const b = p.buttons.map((x) => x.pressed || x.value > 0.4), hit = (i) => b[i] && !this.was[i];
    const L = curve(p.axes[0], p.axes[1]), R = curve(p.axes[2], p.axes[3]);
    if (b.some(Boolean) || L || R) this.use(/054c|playstation|dualshock|dualsense/i.test(p.id) ? 'ps' : 'xbox');
    if (!document.body.dataset.pad) { this.was = b; if (this.mine) this.drop(); return; }

    if (this.hooks.busy()) {
      if (this.mine) this.drop();
      const dir = b[UP] || L?.y < -0.5 ? 'up' : b[DOWN] || L?.y > 0.5 ? 'down' : b[LEFT] || L?.x < -0.5 ? 'left' : b[RIGHT] || L?.x > 0.5 ? 'right' : null;
      this.repeat -= dt;
      if (!dir) { this.dir = null; this.repeat = 0; } else if (dir !== this.dir || this.repeat <= 0) { this.repeat = dir === this.dir ? 0.13 : 0.38; this.dir = dir; this.step(dir); }
      if (hit(A)) this.press();
      if (hit(B)) this.back();
    } else if (input.enabled) {
      if (input.wheel) {
        const s = R || L;
        if (s) { input.wheel.x = s.x * 120; input.wheel.y = s.y * 120; input.onWheel?.(true); }
        if (!b[Y] && !b[LB] && !b[DOWN]) input.closeWheel(true);
        input.stick = null;
      } else {
        input.stick = L ? { x: L.x, y: -L.y } : null;
        if (R) input.turn(R.x * Math.abs(R.x) * 3.4 * dt, R.y * Math.abs(R.y) * 2.2 * dt);
        if (hit(Y) || hit(LB) || hit(DOWN)) { input.wheel = { x: 0, y: 0, staff: b[LB] && !b[Y], duo: b[DOWN] && !b[Y] && !b[LB], code: 'pad' }; input.onWheel?.(true); }
      }
      this.mine = true;
      input.padGrab = b[RT] || b[LT] || b[RB];
      if (hit(A)) input.jump = true;
      if (hit(X)) input.dive = true;
      if (hit(B)) input.push = true;
      if (hit(LEFT)) input.onSide?.(-1);
      if (hit(RIGHT)) input.onSide?.(1);
    }
    if (hit(START)) this.hooks.start();
    this.was = b;
  }
  drop() { this.mine = false; this.input.stick = null; this.input.padGrab = false; if (this.input.wheel?.code === 'pad') this.input.closeWheel(false); }

  // ---- Menüde gezinme ----
  /** Görünen ve tıklanabilen öğeler; açık pencere varsa yalnızca onun içindekiler. */
  list() {
    const q = 'button, a[href], input, select', box = this.hooks.scope();
    return [...(box ? box.querySelectorAll(q) : document.querySelectorAll(q))].filter((e) => {
      if (e.disabled || e.tabIndex < 0 || !e.getClientRects().length) return false;
      const r = e.getBoundingClientRect();
      return r.width > 2 && getComputedStyle(e).visibility !== 'hidden';
    });
  }
  step(dir) {
    const all = this.list(), at = document.activeElement;
    if (!all.length) return;
    if (!all.includes(at)) { (all.find((e) => e.classList.contains('big') || e.id === 'start' || e.id === 'ready') || all[0]).focus(); return; }
    if (at.type === 'range' && (dir === 'left' || dir === 'right')) { at[dir === 'left' ? 'stepDown' : 'stepUp'](); at.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const c = (e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = c(at);
    const [vx, vy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
    let best = null, score = Infinity;
    for (const e of all) {
      if (e === at) continue;
      const [ex, ey] = c(e), dx = ex - x, dy = ey - y, along = dx * vx + dy * vy, off = Math.abs(dx * vy) + Math.abs(dy * vx);
      if (along < 4) continue;
      const s = along + off * 2.2;
      if (s < score) { score = s; best = e; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
  }
  press() { const e = document.activeElement; if (this.list().includes(e)) { if (e.type === 'checkbox' || e.type === 'radio' || e.tagName === 'BUTTON' || e.tagName === 'A') e.click(); } else this.step('down'); }
  back() { dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape' })); this.hooks.back?.(); }
}
