// Üyelik durumu ve sunucu istekleri.
export class Account {
  constructor(onChange) { this.me = null; this.ban = null; this.config = { members: false }; this.onChange = onChange; }

  async api(method, path, body) {
    let res, data = null;
    try {
      res = await fetch('/api' + path, {
        method, credentials: 'same-origin', signal: AbortSignal.timeout(12000),
        headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined,
      });
      data = await res.json();
    } catch { throw new Error('Sunucuya ulaşılamadı. Tekrar dene.'); }
    if (!res.ok) {
      if (res.status === 401 && this.me) { this.me = null; this.onChange(true); }
      throw new Error(data?.error || 'Bir sorun oldu. Tekrar dene.');
    }
    return data;
  }
  /** Sunucu yanıtını işler; yasaklı hesapta me boş kalır. */
  take(d) { this.ban = d?.banned || null; this.me = d && !d.banned ? d : null; }
  async loadConfig() { try { this.config = await this.api('GET', '/config'); this.onChange(false); } catch { /* eskisi kalır */ } }
  async init(relog = false) {
    try {
      this.config = await this.api('GET', '/config');
      if (this.config.members) this.take(await this.api('GET', '/me'));
    } catch (e) { console.warn('Üyelik kapalı:', e.message); }
    this.onChange(relog);
  }
  /** Üye bilgisini değiştiren istek. relog: soket yeniden bağlanmalı mı. */
  async act(path, body, relog = false) {
    this.take(await this.api('POST', path, body));
    this.onChange(relog);
  }
  async refresh() { if (this.me) { this.take(await this.api('GET', '/me')); this.onChange(false); } }
  async logout() { await this.api('POST', '/auth/logout'); window.google?.accounts?.id?.disableAutoSelect(); this.take(null); this.onChange(true); }
  async remove() { await this.api('DELETE', '/me'); this.me = null; this.onChange(true); }

  /** Google ayarlanmamış kurulumda: hesap bu tarayıcıdaki anahtara bağlıdır. */
  localButton(box, onError) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn buy'; b.textContent = 'Yerel hesapla gir'; b.title = 'Hesabın bu tarayıcıda saklanır';
    b.addEventListener('click', () => {
      let key;
      try {
        key = localStorage.getItem('parkur.yerel');
        if (!key) localStorage.setItem('parkur.yerel', key = [...crypto.getRandomValues(new Uint8Array(32))].map((n) => n.toString(16).padStart(2, '0')).join(''));
      } catch { return onError('Tarayıcın kayda izin vermiyor, yerel hesap açılamadı.'); }
      b.disabled = true;
      this.act('/auth/yerel', { key }, true).catch((e) => { b.disabled = false; onError(e.message); });
    });
    box.replaceChildren(b);
    return true;
  }

  /** Google düğmesini verilen kutuya çizer. */
  async googleButton(box, onError) {
    const id = this.config.clientId;
    if (!id) return this.config.local ? this.localButton(box, onError) : false;
    this.gsi ||= new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = ok; s.onerror = () => { this.gsi = null; no(new Error('Google yüklenemedi. Reklam engelleyicini kontrol et.')); };
      document.head.append(s);
    });
    try {
      await this.gsi;
      google.accounts.id.initialize({
        client_id: id,
        callback: (r) => this.act('/auth/google', { credential: r.credential }, true).catch((e) => onError(e.message)),
      });
      box.replaceChildren();
      google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', shape: 'pill', text: 'signin_with', locale: 'tr' });
    } catch (e) { onError(e.message); }
    return true;
  }
}
