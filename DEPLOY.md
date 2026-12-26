# Yayınlama: Turkticaret.net cPanel

Oyun, cPanel'deki **Setup Node.js App** ile çalışır. Derleme adımı yoktur.
Menü adları temaya ve cPanel sürümüne göre biraz değişebilir.

## 0. Yayından önce
1. Veritabanı şifren uzun ve yalnızca bu oyuna özel olsun. `.env` dosyasını kimseyle paylaşma.
2. Google Cloud Console'daki istemcide **client secret** varsa oyun onu kullanmaz; hiçbir yere yazma.
3. cPanel **Remote MySQL** listesinde `%` varsa kaldır.
4. `YEREL_GIRIS` ayarını boş bırak. Yayındaki sitede üyelik Google ile olmalı.

## 1. Paketi hazırla
Proje klasöründe PowerShell ile:

```powershell
tar.exe -a -c -f parkur-online.zip app.js package.json package-lock.json server shared public
```

`Compress-Archive` kullanma: Windows PowerShell 5.1 zip içine `server\Room.js` gibi yollar yazar ve klasörler Linux'ta bozulur.

`node_modules` klasörünü **yükleme**. cPanel paketleri kendisi kurar ve bu klasörü kendi bağlantısıyla oluşturur.

## 2. Alt alan adı ve SSL
1. **Domains** bölümünden alt alan adını oluştur (örnek: `parkur.ornek.com`).
2. **SSL/TLS Status** bölümünden bu ad için sertifika çalıştır (AutoSSL). Adres `https://` ile açılmalı.

## 3. Dosyaları yükle
1. **File Manager** ile ana dizinde (`public_html` dışında) `parkur-online` klasörü aç.
2. Zip dosyasını buraya yükleyip çıkar. `app.js` doğrudan bu klasörde olmalı.

## 4. Uygulamayı oluştur
**Setup Node.js App > Create Application:**

| Alan | Değer |
|---|---|
| Node.js version | 20 veya üstü |
| Application mode | Production |
| Application root | `parkur-online` |
| Application URL | alt alan adın, yol kısmı boş |
| Application startup file | `app.js` |

Kaydet, **Run NPM Install** düğmesine bas, bitince **Restart** de. Port ayarı gerekmez.

Oyun alan adının kökünde çalışır; `alanadi.com/parkur` gibi bir alt yola kurma.

## 5. Üyelik
Bu bölümü atlarsan oyun yalnızca misafirlerle çalışır.

### Veritabanı
1. **MySQL Databases** bölümünde bir veritabanı ve kullanıcı oluştur, kullanıcıya bu veritabanında **ALL PRIVILEGES** ver.
2. Yayındaki oyun aynı sunucudan bağlandığı için **Remote MySQL** gerekmez. Kendi bilgisayarından bağlanacaksan yalnızca kendi IP adresini ekle, `%` kullanma.

Tabloları oyun ilk açılışta kendisi kurar.

### Google girişi
1. [Google Cloud Console](https://console.cloud.google.com/) içinde bir proje aç.
2. **Google Auth Platform** (eski adı OAuth consent screen) bölümünde uygulama adını ve destek e-postasını gir, kitle olarak **External** seç. Gizlilik adresi: `https://ALANADIN/gizlilik`.
3. **Clients > Create client** ile türü **Web application** olan bir istemci oluştur.
4. **Authorized JavaScript origins** alanına şunları ekle: `http://localhost`, `http://localhost:3000`, `https://ALANADIN`. Redirect URI gerekmez.
5. **Client ID** değerini kopyala. Client secret kullanılmaz, hiçbir yere girme.
6. **Audience** bölümünde uygulamayı yayına al (**Publish app**). "Testing" durumunda yalnızca eklediğin test kullanıcıları girebilir.

### Ortam değişkenleri
**Setup Node.js App** içinde uygulamayı düzenle, **Environment variables** bölümüne ekle:

| Ad | Değer |
|---|---|
| `DB_HOST` | `localhost` |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD` | cPanel'de oluşturdukların (hesap önekiyle birlikte) |
| `GOOGLE_CLIENT_ID` | Google'dan aldığın Client ID |
| `OWNER_EMAIL` | Ana yöneticinin Google adresi |
| `PUBLIC_ORIGIN` | `https://ALANADIN` (sonda `/` yok) |
| `CONTACT_EMAIL` | Gizlilik sayfasında görünecek adres |
| `BOTS` | Sunucudaki en fazla bot sayısı. Paylaşımlı hosting için `20` ile başla, rahatsa `40` yap; `0` botları kapatır |

Kaydedip **Restart** de. Kendi bilgisayarında aynı değerleri `.env.example` dosyasını `.env` adıyla kopyalayıp doldurarak kullanırsın. `.env` dosyasını kimseyle paylaşma.

### WebSocket geçirmeyen hosting (Apache + Passenger)
Passenger, Apache'de oyuncudan gelen WebSocket verisini iletmez. Yedek yol (polling) yarışta saniyelerce gecikir. Çözüm: ortam değişkenlerine `WS_PORT` ekle (örnek: `38417`, 1024 ile 65535 arası boş bir numara). Oyun o zaman veriyi sürekli açık bir HTTP yanıtından akıtır ve sol altta "Akış bağlantısı" yazar. `.htaccess` değişmez. WebSocket'i geçiren bir sunucuda (VPS) bu değeri verme.

### Sesli sohbet aktarması (isteğe bağlı, önerilir)
Ses oyuncular arasında doğrudan akar. Bazı internet bağlantıları buna izin vermez; aktarma sunucusu onları da konuşturur, takım sesini ve "IP adresimi gizle" ayarını açar.
1. Cloudflare hesabında **Realtime > TURN** bölümünden bir anahtar oluştur.
2. Verilen iki değeri `CF_TURN_KEY_ID` ve `CF_TURN_KEY_TOKEN` olarak gir, **Restart** de.

Tarayıcılar mikrofonu yalnızca `https://` adreste açar, SSL kurulu olmalı. Sesli sohbeti **Haritalar ve kurallar** bölümünden kapatabilirsin.

### Yönetim paneli
1. `OWNER_EMAIL` değerini gir ve **Restart** de.
2. Oyuna bu Google hesabıyla gir. Zaten girdiysen bir kez çıkıp yeniden gir.
3. Profilindeki **Yönetim paneli** düğmesine bas ya da `https://ALANADIN/yonetim` adresini aç.

Diğer yetkilileri **Yetkililer** bölümünden, `Takma ad#1234` ile eklersin. Her birinin izinlerini tek tek açıp kapatabilir, günlük coin sınırını belirleyebilirsin. Hesap silme, yetki ve izin verme yalnızca sende kalır. `OWNER_EMAIL` değişirse yeni kişinin ilk girişinde eskisinin yetkisi kalkar.

### Takvim ve bakım
2x coin, indirim, turnuva, sezon, bakım, duyuru, haber ve toplu hediye **Takvim** bölümünden ileri tarihe kurulur; istersen her hafta tekrarlanır. Saat, paneli açtığın cihazın saatidir. Hosting uygulamayı uyutursa iş, uygulama uyanınca çalışır; süresi geçmişse "Kaçırıldı" görünür. Bu yüzden önemli bir işten önce oyunun açık olduğuna bak.

Güncelleme yapmadan önce **Sistem > Bakım modu** ile oyunculara haber ver. Bellek, işlemci, veritabanı ve son hatalar da aynı bölümdedir.

### Sezonu başlat
Yayın günü panelde **Sezon > Sezonu başlat** de. Seçtiğin sezon süre sonunda kendiliğinden biter; oyuncuların açtığı parçalar onlarda kalır. Aynı anda tek sezon açık olabilir: önce Uzay'ı, o bitince Kış'ı başlat.

### Dereceli mod ve turnuva
Dereceli mod **kapalı gelir**, çünkü şov ancak 4 üye toplanınca başlar. Panelde **İstatistik** bölümündeki saatlik kalabalığa bak; aynı anda en az 10-15 üye görmeye başlayınca **Dereceli ve turnuva** bölümünden aç. Lig ödülleri ay bitince kendiliğinden dağıtılır.

Az kişiyle başlamak için turnuva daha uygundur: herkesi aynı saatte toplar. Aynı bölümden adını, saatini ve ödülünü yazıp kur; ana ekranda geri sayımı görünür, bitince ödüller kendiliğinden verilir.

### Kulüpler
Kulüpler açık gelir. Uygunsuz kulüp adları **Denetim** bölümüne düşer; **Kulüpler** bölümünden adını değiştir ya da kulübü kapat.

Startup komutuna `--dev-tools` ekleme; o yalnızca yerel deneme içindir.

## 6. Kontrol listesi
- [ ] `https://ALANADIN/health` adresi `"ok": true` gösteriyor.
- [ ] Aynı adres 10-15 kez yenilendiğinde `pid` **hep aynı**. Değişiyorsa aşağıya bak.
- [ ] Oyunun sol altında `WebSocket` ya da `Akış bağlantısı` yazıyor.
- [ ] İki farklı cihaz aynı oda koduyla birbirini görüyor ve iki turluk bir şovu bitiriyor.
- [ ] `/health` içinde `"members": "hazır"` yazıyor.
- [ ] Google ile giriş yapılıyor, takma ad seçiliyor, sayfa yenilenince oturum açık kalıyor.
- [ ] Yalnız başına **Hızlı oyna** de: kısa süre sonra botlar geliyor ve koşuyor (`/health` içinde `bots` artıyor).
- [ ] İki üyeyle kulüp kur: ikinci üye katılınca isimlerin önünde kısaltma görünüyor.
- [ ] Telefondan gir: joystick ve düğmeler çıkıyor, alıştırma bitiyor, yan çevirince ekran düzgün.
- [ ] Telefonda bir şov bitir, **Paylaş > Tekrar videosu > Gönder** de: WhatsApp ve Instagram'ın olduğu paylaşma penceresi açılıyor.
- [ ] Bağlantıyı WhatsApp'ta paylaşınca başlık ve resim görünüyor.
- [ ] `/gizlilik` sayfasında iletişim adresin görünüyor.
- [ ] Panelde **Posta ve kodlar** ile kendine 1 coinlik hediye gönder: oyunda **Posta** düğmesinde sayı çıkıyor, **Al** deyince coin geliyor.
- [ ] Panelde **Odalar** bölümünden açık bir odaya gir: kuşbakışı görüntüde oyuncular hareket ediyor.
- [ ] Oyun ana ekrandayken cPanel'de **Restart** de (dosya değiştiyse): sayfa kendini yeniler.
- [ ] 10 dakika boş bıraktıktan sonra oyun yine açılıyor.

## Güncelleme
Değişen dosyaları yükle ve **Restart** de. Yeni tablo ve sütunları oyun açılışta kendisi ekler. `package.json` değiştiyse önce **Run NPM Install** çalıştır.
Yeniden başlatma açık odaları siler, üyelik verilerine dokunmaz. Güncellemeden önce cPanel **Backup** bölümünden veritabanı yedeği al.

## Windows uygulaması
Uygulamanın dosyaları `app.js` ile aynı yerdeki `indir` klasörüne yüklenir. Üretme ve yükleme: [MASAUSTU.md](MASAUSTU.md). Klasör boşsa oyundaki indirme düğmesi görünmez.

## Sorun giderme
| Belirti | Sebep ve çözüm |
|---|---|
| Sol altta "Yedek bağlantı (polling)" | Hosting WebSocket'i geçirmiyor: `WS_PORT` ayarını ekle (yukarıda). Desteğe de sorabilirsin: "Node.js uygulamam için alt alan adında WebSocket (Upgrade) açılabilir mi?" |
| `pid` değişiyor, "Bu kodla açık bir oda yok", sürekli kopma | Birden çok Node süreci açılıyor. Odalar bellekte tutulduğu için tek süreç şart. Destekten uygulamayı tek süreçle çalıştırmalarını iste. |
| 503 veya "Application error" | Startup file `app.js` mi, Node 18 üstü mü, NPM Install bitti mi? Uygulama klasöründeki `stderr.log` dosyasına bak. |
| Sayfa açılıyor, 3D sahne yok | NPM Install eksik kalmıştır; `/vendor/three/three.module.js` adresi açılmalı. |
| `members` "kapalı" | `DB_NAME` ve `DB_USER` tanımlı değil ya da Restart yapılmadı. |
| `members` "bağlanamadı" | Bilgiler yanlış veya kullanıcının yetkisi yok. Ayrıntı `stderr.log` dosyasında. Oyun 30 saniyede bir yeniden dener. |
| Panel "yöneticilere özel" diyor | `OWNER_EMAIL` yanlış, Restart yapılmadı ya da çıkıp yeniden girilmedi. |
| Google düğmesi yok ya da "origin" hatası veriyor | Client ID yanlış ya da adres **Authorized JavaScript origins** listesinde yok. Değişiklik birkaç dakika sürebilir. |
| Girişte "İstek reddedildi" | `PUBLIC_ORIGIN` tarayıcıdaki adresle birebir aynı olmalı. |
| İlk giriş yavaş, odalar kaybolmuş | Hosting boşta duran uygulamayı uyutmuş. Paketin izin veriyorsa kapattır. |
| Kalabalıkta takılma | cPanel **Resource Usage** bölümünde CPU ve işlem sınırlarına bak, önce `BOTS` sayısını düşür. Denemede 20 oyuncu ve 40 bot, geliştirme bilgisayarında haritaya göre tek çekirdeğin %20 ile %60 arasını ve 150 MB'a yakın bellek kullandı. |
| Botlar gelmiyor | Hosting iş parçacığına (worker thread) izin vermiyor olabilir; `stderr.log` dosyasına bak. Oyun botsuz sürer. |

Bunlar pakette çözülemezse aynı klasör bir VPS'te `npm install --omit=dev` ve `node app.js` ile değişmeden çalışır.
