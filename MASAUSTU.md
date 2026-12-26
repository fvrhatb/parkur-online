# Windows uygulaması

Uygulama, oyunu senin sitenden açan kendi penceresidir. Haritalar, kostümler ve panel **sitede** durur: siteyi güncelleyince uygulamadaki oyuncular da yeni halini görür, hiçbir şey indirmez. Bu belge yalnızca uygulamanın kendisi içindir.

## İlk kez
1. Site yayında ve adresi `https://` ile açılıyor olmalı.
2. `masaustu/ayar.json` içindeki `site` değerine gerçek adresi yaz (örnek: `https://parkur.alanadin.com`). Adres exe'nin içine yazılır; sonradan değişirse eski adres yenisine yönlendirmeli.
3. PowerShell ile proje klasöründe:

```powershell
cd masaustu; npm install
```

## Yeni sürüm çıkarmak
1. `masaustu/package.json` içindeki `version` değerini yükselt (1.1.0 → 1.1.1). Aynı sürüm ikinci kez üretilmez.
2. `masaustu` klasöründe:

```powershell
npm run yayin
```

3. `masaustu/cikti/yukle` içindekileri cPanel'de `app.js` ile aynı yerdeki `indir` klasörüne yükle. İki exe vardır: `ParkurOnlineKur-*.exe` oyuncuların `/indir` sayfasından aldığı özel kurulum ekranıdır, `ParkurOnline-*.exe` kurulu uygulamaların kendini güncellediği pakettir; ikisi de yüklenir. Sıra önemli: önce `.exe` ve `.blockmap`, en son `latest.yml` ve `surum.json`. Restart gerekmez.
4. `indir` klasöründeki eski `.blockmap` dosyalarını **silme**. Oyuncular onlar sayesinde yaklaşık 110 MB yerine 1 MB indirir. Eski `.exe` silinebilir.

Uygulama açılınca ve 4 saatte bir yeni sürüme bakar, arkada indirir, oyun kapanınca kurar. Oyuncu "Şimdi kur" da diyebilir.

**Ne zaman gerekir?** Uygulamanın kendisi değişince ve yılda 3-4 kez Chromium'u yenilemek için (`npm install electron@latest --save-exact`, dene, sürüm çıkar). Eski uygulama artık çalışamıyorsa panelde **Sistem > Windows uygulaması** bölümünden en düşük sürümü yükselt.

## Kurulum ekranı
`masaustu/kurulum/Kur.cs`: karakterlerin koştuğu kurulum penceresi. İçinde asıl paketi taşır, onu sessizce çalıştırır ve çubuğu yazılan dosyalardan ilerletir. Windows'la gelen C# derleyicisiyle `npm run yayin` sırasında derlenir, ek program istemez. `kare/` oyunun motoruyla çizilmiş sahnelerdir, `yazi/` oyunun harfleridir. Kurulumu denemek için `node yayin.js --deneme --site http://localhost:3000 --surum 9.9.9`: "Parkur Deneme" adıyla ayrı kurulur, gerçek uygulamaya dokunmaz.

## Kaldırma ekranı
Windows Ayarlar'dan "Kaldır" denince kurulumdaki pencerenin üzgün hali açılır (`masaustu/kurulum/Kaldir.cs`, ortak parçaları `Ortak.cs`). Asıl işi yine düz kaldırıcı sessizce yapar; ekran yalnızca onu çağırır, güncelleyicinin sakladığı dosyayı da siler. `/S` ile sessiz kaldırma aynen çalışır. Ekran görüntüleri ve videolar hiçbir durumda silinmez.

Güncelleme, eski sürümü Windows'taki kaldırma kaydından bulur. Bu yüzden `kur.nsh` kurulum başlarken kaydı düz kaldırıcıya döndürür, bitince ekrana çevirir; bu iki parçayı ayrı ayrı değiştirme.

Oyuncu isterse nedenini seçer (yavaş, sıkıldım, yer açıyorum, tarayıcıda oynayacağım). Yalnızca bu dört değerden biri `POST /api/ayrilis` ile sayılır, panelde **İstatistik** bölümünde görünür. Microsoft Store sürümünü Windows kendisi kaldırır, orada bu ekran çıkmaz.

## Masaüstü arkadaşı
Oyuncu isterse karakteri görev çubuğunun üstünde gezer (`masaustu/arkadas.js`, `masaustu/yerel/arkadas.*`). Ekran kartı kullanılmaz: hareket kareleri oyun açıkken `public/js/masaustu-kare.js` ile çizilip diske yazılır, kostüm değişince yenilenir. Kapalı gelir, Windows'la birlikte başlamaz. Oyun öndeyken ve başka bir program tam ekranken gizlenir; bunun için `koffi` ile yalnızca öndeki pencerenin boyutu sorulur, adı okunmaz ve tuş dinlenmez.

## Sistem testi ve kare hızı
İlk açılışta 9 saniyelik test oyunu dört kalitede çizer, bilgisayara not verir (S, A, B, C, D) ve görüntü ile kare hızını seçer. Oyuncu Ayarlar'dan yeniden çalıştırabilir. "Ekran" seçeneği kare hızını ekranın yenileme hızında tutar; "Sınırsız" bu sınırı kaldırır, uygulama yeniden açılır, ekran kartı daha çok ısınır. Köşedeki sayaç gerçekten çizilen kareleri sayar.

## İmza anahtarı
İlk `npm run yayin` komutu `C:\Users\<adın>\.parkur-online\imza-anahtari.pem` dosyasını üretir. Uygulama, bu anahtarla imzalanmamış hiçbir güncellemeyi kurmaz; site ele geçirilse bile sahte sürüm yayılamaz.

- **Yedeğini al** (USB bellek gibi). Kaybolursa kurulu uygulamalar bir daha kendisi güncellenemez, herkes elle yeniden kurar.
- Kimseyle paylaşma, siteye ya da git'e yükleme.

## "Windows bilgisayarınızı korudu" uyarısı
Exe'de ücretli bir Windows sertifikası yok. SmartScreen uyarısında **Ek bilgi > Yine de çalıştır** denir; `/indir` sayfası bunu anlatır. Akıllı Uygulama Denetimi açık bilgisayarlar exe'yi tamamen engelleyebilir, o oyuncular için Store sürümü gerekir.

## Microsoft Store
1. [Partner Center](https://partner.microsoft.com/dashboard) üzerinden bireysel geliştirici hesabı aç, **Parkur Online** adını ayırt.
2. **Ürün kimliği** sayfasındaki üç değeri `masaustu/paket.yml` içindeki `appx` bölümüne yaz: `identityName`, `publisher` (`CN=...`), `publisherDisplayName`.
3. `masaustu` klasöründe:

```powershell
npm run magaza
```

4. `masaustu/cikti/magaza` içindeki `.appx` dosyasını Partner Center'a yükle. Yayınlanınca mağaza adresini `ayar.json` içine `"store": "https://apps.microsoft.com/..."` olarak ekle; sonraki `npm run yayin` indirme sayfasına Store düğmesini koyar.

Store sürümünde kendi güncelleyicimiz kapalıdır (kural 10.2.5), Discord durumu kapalı gelir (kural 10.5, oyuncu kendisi açmalı). Kural 10.2.1 Chromium'un en fazla iki ana sürüm eski olmasını ister; bu yüzden Store paketi siteden inene göre daha sık, yaklaşık iki ayda bir yenilenmeli.

**Başvuruda yaz**
- Kategori: Oyun. Gizlilik adresi: `https://ALANADIN/gizlilik`.
- Sertifika notu: "The game content is loaded from our own website and needs an internet connection. No account is needed: enter a name and press Hızlı oyna (Quick play); bots fill the match. Google sign-in is optional and opens in the system browser. There are no real-money purchases." İnceleme süresince site açık kalmalı.
- Yaş anketi: hafif, kansız çizgi film itişmesi var; oyuncular birbiriyle oynar; serbest yazılı sohbet yok; oyuncuların seçtiği takma ad, kulüp adı ve hazır mesajlar görünür; bildirme ve engelleme var; konum paylaşımı, kumar ve gerçek parayla satış yok.

## Discord
[Developer Portal](https://discord.com/developers/applications) üzerinde uygulamanın adı tam olarak `Parkur Online` olmalı; Discord bu adı gösterir. **Rich Presence > Art Assets** bölümüne `public/simge-512.png` dosyasını `logo` adıyla yükle. Bot token'ı ve client secret kullanılmaz, kimseyle paylaşma.

## Dosyalar
`main.js` pencere, bildirim, bağlantılar; `preload.js` sayfaya açılan dar kapı; `depo.js` ayarlar; `kayit.js` ekran görüntüsü ve video; `discord.js`; `guncelle.js` güncelleme ve imza; `kurulum/` kurulum ekranı; `hazirla.js` yükleme ekranını sitedekinden üretir; `yayin.js` ve `paket.yml` paketleme. Denemek için `npm run baslat`.
