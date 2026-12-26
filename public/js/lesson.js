// Alıştırma parkurunun ekrandaki anlatımı. Adımların yeri haritadadır (map.lesson).
import { $, el } from './ui.js';
import { hint } from './hint.js';
import { play } from './audio.js';

// [başlık, açıklama, kullanılan eylemler]; {…} yerine tuş adı gelir
const STEPS = {
  run: ['Koş', '{move} ile ilerle, {look} ile etrafına bak.'],
  jump: ['Zıpla', 'Kenara gelince {jump}. Erken değil, tam kenarda.'],
  dive: ['Zıpla ve dal', 'Bu boşluk geniş. Önce {jump}, en tepedeyken {dive}.'],
  hang: ['Kenara tutun', '{grab} basılı kalsın, duvara koşup {jump}. Karakter kendini yukarı çeker.'],
  grab: ['Tut', 'Çırağın yanına git, ona dön ve {grab} düğmesini basılı tut.'],
  push: ['İt', 'Şimdi bırak ve {push} ile it.'],
  sweep: ['Engelden kaç', 'Çubuk yaklaşınca üstünden {jump}. Çarparsa savrulursun.'],
  end: ['Bitişe koş', 'Çizgiyi geçince alıştırma biter.'],
};
const TOUCH = { move: '#stick', jump: '#tJump', dive: '#tDive', grab: '#tGrab', push: '#tPush' };

export class Lesson {
  constructor(game) { this.game = game; this.on = false; this.last = ''; }
  start() { this.on = true; this.done = new Set(); this.shown = ''; $('lesson').hidden = false; }
  stop() { if (!this.on) return; this.on = false; $('lesson').hidden = true; this.glow([]); }
  /** Oyundan gelen olay: 'dive', 'hang', 'grab', 'push'. */
  did(what) {
    if (!this.on || this.done.has(what) || (what !== this.step && !(what === 'push' && this.step === 'grab'))) return;
    this.done.add(what); play('checkpoint');
    $('lesson').classList.remove('ok'); void $('lesson').offsetWidth; $('lesson').classList.add('ok');
  }
  get step() {
    const map = this.game.map, z = this.game.body.z;
    let id = map.lesson.findLast((s) => z >= s.z - 0.5)?.id || 'run';
    if (id === 'grab' && this.done.has('grab')) id = this.done.has('push') ? 'sweep' : 'push';
    return id;
  }
  glow(list) { for (const e of document.querySelectorAll('#touch .glow')) e.classList.remove('glow'); for (const q of list) document.querySelector(q)?.classList.add('glow'); }
  tick() {
    if (!this.on || !this.game.map.lesson) return;
    const id = this.step, mode = document.body.dataset.touch + '|' + document.body.dataset.pad, key = id + mode + this.done.has(id);
    if (key === this.shown) return;
    if (this.last && this.last !== id && id !== 'run') play('tick');
    this.shown = key; this.last = id;
    const [title, text] = STEPS[id], p = el('p'), used = [];
    for (const part of text.split(/(\{\w+\})/)) {
      const m = part.match(/^\{(\w+)\}$/);
      if (m) { p.append(el('kbd', '', hint(m[1]))); used.push(m[1]); } else p.append(part);
    }
    const order = Object.keys(STEPS), dots = el('span', 'dots');
    for (const s of order) dots.append(el('i', s === id ? 'on' : order.indexOf(s) < order.indexOf(id) ? 'past' : ''));
    $('lessonText').replaceChildren(el('strong', '', title), p, dots);
    this.glow(used.map((u) => TOUCH[u]).filter(Boolean));
  }
}
