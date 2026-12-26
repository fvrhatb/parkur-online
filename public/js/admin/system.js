// Sunucu durumu, bakım modu ve hatalar.
import { h, get, act, ask, askAct, setting, card, head, btn, chip, field, select, table, n, ago, when, toast } from './core.js';

const long = (s) => (s < 3600 ? `${Math.floor(s / 60)} dakika` : s < 86400 ? `${Math.floor(s / 3600)} saat ${Math.floor(s / 60) % 60} dakika` : `${Math.floor(s / 86400)} gün ${Math.floor(s / 3600) % 24} saat`);
export default {
  title: 'Sistem', every: 15000,
  async draw() {
    const [{ cfg }, errors, sys] = await Promise.all([get('/overview'), get('/errors'), get('/system')]), mt = cfg.maintenance, rel = sys.app;
    const low = h('input', { type: 'text', pattern: '\\d+\\.\\d+\\.\\d+', required: true, value: cfg.app.min, title: '1.0.0 biçiminde' }), over = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number), i = x.findIndex((v, k) => v !== y[k]); return i >= 0 && x[i] > y[i]; };
    const t = h('input', { type: 'text', maxLength: 160, value: mt.text, placeholder: 'Örnek: Güncelleme var, 10 dakika sonra dönüyoruz.' }), dur = select([[0, 'Ben bitirene kadar'], [15, '15 dakika'], [30, '30 dakika'], [60, '1 saat'], [120, '2 saat'], [360, '6 saat']], mt.on ? 0 : 30);
    const save = (on) => setting('maintenance', { on, text: t.value, until: on && dur.value > 0 ? Date.now() + dur.value * 60000 : 0 });
    const tile = (k, v, sub, tone) => h('section', { className: 'glass card tile' }, h('h3', {}, k, tone && chip(...tone)), h('strong', {}, v), h('p', { className: 'sub' }, sub));
    const busy = (v, a, b) => (v >= b ? ['Yüksek', 'bad'] : v >= a ? ['Yoğun', ''] : null), open = errors.filter((e) => !e.done).length;
    return [
      h('div', { className: 'tiles' },
        tile('İşlemci', `%${n(sys.cpu)}`, 'Tek çekirdeğe göre', busy(sys.cpu, 60, 85)), tile('Bellek', `${n(sys.rss)} MB`, `Oyunun kullandığı ${n(sys.heap)} MB`),
        tile('Gecikme', `${n(sys.lag)} ms`, 'Sunucunun en kötü anlardaki beklemesi', busy(sys.lag, 40, 100)), tile('Veritabanı', sys.db.ok ? `${n(sys.db.ms)} ms` : 'Kapalı', sys.db.version || 'Yanıt vermiyor', sys.db.ok ? busy(sys.db.ms, 150, 500) : ['Sorun var', 'bad']),
        sys.bots && tile('Botlar', `${n(sys.bots.n)} / ${n(Math.min(sys.bots.max, cfg.rules.bots))}`, `Bot işlemcisi %${n(sys.bots.busy)}`), tile('Açık kalma', long(sys.uptime), `Sürüm ${sys.version}, Node ${sys.node.slice(1)}`)),
      card(h('header', { className: 'chead' }, h('h2', {}, 'Bakım modu'), chip(mt.on ? 'Açık' : 'Kapalı', mt.on ? 'bad' : 'dim')), h('p', { className: 'sub' }, mt.on ? `Yeni oda açılmıyor, süren yarışlar bitince odalar kapanıyor.${mt.until ? ` ${when(mt.until)} tarihinde kendiliğinden biter.` : ''}` : 'Açılınca bekleyen odalar hemen, yarıştakiler tur bitince kapanır. İleri bir saate kurmak için Takvim bölümünü kullan.'),
        h('div', { className: 'cells' }, field('Oyunculara görünecek yazı', t), field('Ne kadar sürsün', dur)),
        h('div', { className: 'acts' }, mt.on ? [btn('Bakımı bitir', () => save(false), 'buy'), btn('Yazı ve süreyi güncelle', () => save(true))] : btn('Bakımı başlat', async () => { if (await ask({ title: 'Bakım modu açılsın mı?', text: 'Lobideki herkes ana ekrana döner.', ok: 'Bakımı başlat', bad: true })) save(true); }, 'danger'))),
      card(h('header', { className: 'chead' }, h('h2', {}, 'Windows uygulaması'), rel ? chip(`Yayında: ${rel.version}`, 'ok') : chip('Yayında değil', 'dim')),
        h('p', { className: 'sub' }, `En düşük sürüm şu an ${cfg.app.min}. Bundan eski uygulamalar "Güncelle" ekranına düşer; yalnızca eski sürüm artık çalışamıyorsa yükselt.`),
        h('form', { className: 'inline', onsubmit: async (e) => {
          e.preventDefault();
          if (over(low.value, rel?.version || '1.0.0')) return toast('Yayındaki sürümden yüksek olamaz, herkes dışarıda kalır.', true);
          if (await ask({ title: `En düşük sürüm ${low.value} olsun mu?`, text: 'Daha eski uygulama kullananlar güncellemeden oynayamaz.', ok: 'Kaydet' })) setting('app', { min: low.value });
        } }, field('En düşük sürüm', low), h('button', { className: 'btn small buy' }, 'Kaydet'))),
      card(head('Hatalar', chip(open ? `${n(open)} açık` : 'Açık hata yok', open ? 'bad' : 'ok'), open > 1 && btn('Hepsi çözüldü', () => askAct({ title: 'Bütün hatalar çözüldü sayılsın mı?', text: 'Aynı hata yeniden olursa tekrar açılır.', ok: 'Hepsi çözüldü' }, 'errorDone', null, {}))), h('p', { className: 'sub' }, '14 gün saklanır. Çözüldü dediğin hata yeniden olursa kendiliğinden açılır.'), table(errors, [
        ['Son görülme', 'when', (e) => ago(e.at)], ['Kez', 1, (e) => n(e.n)], ['Nerede', 0, (e) => (e.side === 'sunucu' ? 'Sunucu' : e.browser || 'Tarayıcı')], ['Hata', 0, (e) => [h('div', { className: 'err' }, e.text), e.where && h('small', { className: 'err' }, e.where)]],
        ['Durum', 0, (e) => (e.done ? chip('Çözüldü', 'ok') : e.id && btn('Çözüldü', () => act('errorDone', null, { id: e.id })))],
      ], 'Kayıtlı hata yok.')),
    ];
  },
};
