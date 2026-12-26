// Dokunmatik kontroller. Sol yarı: yürüme çubuğu, sağ yarı: bakış, köşede eylem düğmeleri.
// Oyun hiçbir şey bilmez; her şey Input nesnesine yazılır.
import { prefs } from './prefs.js';

const REACH = 52;          // çubuğun tam koşuya ulaştığı uzaklık (px)
const DEAD = 0.16;
const LOOK = 0.0062;

export class Touch {
  constructor(input, canvas, hooks) {
    Object.assign(this, { input, canvas, hooks, stick: null, look: null });
    this.box = document.getElementById('touch');
    this.pad = document.getElementById('stick');
    this.knob = this.pad.firstElementChild;
    if (matchMedia('(pointer: coarse)').matches) this.use(true);
    addEventListener('pointerdown', (e) => this.use(e.pointerType === 'touch'), { capture: true });
    addEventListener('keydown', (e) => { if (!e.repeat && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) this.use(false); }, { capture: true });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      (e.cancelable && e.preventDefault());          // sahte fare olayı ve odak kayması olmasın
      document.activeElement?.blur?.();
      if (!input.enabled) return;
      if (input.wheel) { input.closeWheel(false); return; }
      if (e.clientX < innerWidth * 0.45 && !this.stick) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        this.pad.style.left = e.clientX + 'px'; this.pad.style.top = e.clientY + 'px';
        this.pad.classList.add('on'); this.steer(0, 0);
      } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, at: performance.now() };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
    });
    canvas.addEventListener('touchstart', (e) => (e.cancelable && e.preventDefault()), { passive: false });
    canvas.addEventListener('pointermove', (e) => {
      if (this.stick?.id === e.pointerId) this.steer(e.clientX - this.stick.x, e.clientY - this.stick.y);
      else if (this.look?.id === e.pointerId) {
        input.turn((e.clientX - this.look.x) * LOOK, (e.clientY - this.look.y) * LOOK * 0.8);
        this.look.x = e.clientX; this.look.y = e.clientY;
      }
    });
    const up = (e) => {
      if (this.stick?.id === e.pointerId) this.drop();
      if (this.look?.id === e.pointerId) {
        const L = this.look; this.look = null;
        // Sağ yarıya kısa dokunuş da zıplatır
        if (e.type === 'pointerup' && performance.now() - L.at < 220 && Math.hypot(e.clientX - L.x0, e.clientY - L.y0) < 12) input.jump = true;
      }
    };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, up);

    this.button('tJump', () => { input.jump = true; });
    this.button('tDive', () => { input.dive = true; });
    this.button('tPush', () => { input.push = true; });
    this.button('tGrab', () => { input.keyGrab = true; }, () => { input.keyGrab = false; });
    this.button('tSay', () => this.wheel(false));
    this.button('tStaff', () => this.wheel(true));
    this.button('tTalk', () => hooks.talk?.(true), () => hooks.talk?.(false));
    this.button('held', () => { input.jump = true; });
    addEventListener('blur', () => this.drop());
  }

  /** Ekran dokunmatik düzene geçer ya da çıkar. */
  use(on) {
    if (this.on === on) return;
    this.on = on;
    document.body.dataset.touch = on ? '1' : '';
    if (on) document.body.dataset.pad = '';
    if (!on) this.drop();
    this.hooks.onMode?.(on);
  }
  button(id, down, release) {
    const b = document.getElementById(id);
    let who = null;
    b.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && id === 'held') return;
      (e.cancelable && e.preventDefault()); e.stopPropagation(); this.use(e.pointerType === 'touch' || this.on);
      who = e.pointerId; b.classList.add('on');
      try { b.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
      if (this.input.enabled) down();
    });
    // Parmak kalkınca oluşan tıklama, o sırada altında açılan pencereye gitmesin
    b.addEventListener('touchstart', (e) => (e.cancelable && e.preventDefault()), { passive: false });
    const end = (e) => { if (e.pointerId !== who) return; who = null; b.classList.remove('on'); release?.(); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, end);
    b.addEventListener('contextmenu', (e) => (e.cancelable && e.preventDefault()));
  }
  steer(dx, dy) {
    const l = Math.hypot(dx, dy), k = Math.min(1, l / REACH), v = k < DEAD ? 0 : (k - DEAD) / (1 - DEAD);
    // Hafif itmede yavaş, sonuna yakın tam koşu
    const s = v > 0.8 ? 1 : v / 0.8;
    this.input.stick = v ? { x: (dx / l) * s, y: (-dy / l) * s } : null;
    const m = l > REACH ? REACH / l : 1;
    this.knob.style.transform = `translate(${dx * m}px, ${dy * m}px)`;
  }
  drop() {
    this.stick = null; this.input.stick = null;
    this.pad.classList.remove('on'); this.pad.style.left = this.pad.style.top = ''; this.knob.style.transform = '';
  }
  wheel(staff) {
    const { input } = this;
    if (input.wheel) { input.closeWheel(false); return; }
    input.wheel = { x: 0, y: 0, staff };
    input.onWheel?.(true);
  }
  /** Kısa titreşim (Android). */
  static buzz(ms) { if (prefs.shake) navigator.vibrate?.(ms); }
}
