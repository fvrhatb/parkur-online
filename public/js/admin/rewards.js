// Ödüller: şov coinleri, görevler ve 2x etkinlik.
import { QUESTS, WEEKLY } from '/shared/progression.js';
import { h, get, setting, card, btn, numbers, select, when, DURS } from './core.js';

export default {
  title: 'Ödüller',
  async draw() {
    const { cfg } = await get('/overview'), on = cfg.event.until > Date.now(), dur = select(DURS, 3, { 'aria-label': 'Etkinlik süresi' }), text = Object.fromEntries([...QUESTS, ...WEEKLY].map((q) => [q.id, q.text]));
    return [
      h('section', { className: 'glass card event' + (on ? ' on' : '') }, h('strong', { className: 'x2', 'aria-hidden': 'true' }, '2x'), h('div', {}, h('h2', {}, '2x coin etkinliği'), h('p', { className: 'sub' }, on ? `${when(cfg.event.until)} tarihine kadar açık.` : 'Kapalı. Açıkken yarış coini ve günlük sınır iki katına çıkar.')),
        h('div', { className: 'acts' }, dur, btn(on ? 'Süreyi yeniden başlat' : 'Başlat', () => setting('event', { until: Date.now() + dur.value * 3600e3 }), 'buy'), on && btn('Bitir', () => setting('event', { until: 0 }), 'danger'))),
      card('Şov coinleri', numbers('race', [['advance', 'Tur geçme'], ['first', 'Final birincisi'], ['second', 'Final ikincisi'], ['third', 'Final üçüncüsü'], ['dnf', 'Elenen'], ['cap', 'Günlük sınır']], cfg.race)),
      card('Görev ödülleri', h('p', { className: 'sub' }, `İlk ${QUESTS.length} görev günlük, kalanlar haftalıktır.`), numbers('quests', Object.keys(cfg.quests).map((k) => [k, text[k]]), cfg.quests)),
    ];
  },
};
