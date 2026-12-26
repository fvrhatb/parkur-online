# Geliştirme notları

Neyin nerede olduğunu ve yeni harita, kostüm, mod eklerken nereye dokunulacağını anlatır. Kurulum için [README](../README.md).

```
npm run dev      # dosya değişince yeniden başlar
npm test         # Node.js 22 veya üstü
npm run bots 6   # hızlı oyuna 6 bot sokar
node scripts/bots.js 6 --host --open   # herkese açık oda kurup başlatır (--single=petek: tek harita)
```

Bir odaya bot eklemek için: `node scripts/bots.js 6 --code=ODAKODU` (`--lazy=2` ile ikisi hiç oynamaz)

Üyelik (Google girişi, taç, coin, mağaza, görevler, sıralama, arkadaşlar, kulüpler) MySQL ister: `.env.example` dosyasını `.env` adıyla kopyalayıp doldur. Boşsa oyun misafir modunda çalışır.
Otomatik tarayıcı denemeleri için `node app.js --dev-tools`, Google olmadan test üyesi açan `/api/auth/dev` adresini yalnızca bu bilgisayara açar; normal kullanımda gerekmez.
Veritabanı testleri `TEST_DB_*` tanımlıysa koşar ve o veritabanındaki üyeleri siler; bu yüzden adı `_test` ile bitmek zorundadır.

Kontroller: WASD koş, Boşluk zıpla, F ya da sol tık dal, Q ya da sağ tık (basılı) tut, E it, T (basılı) ifade tekerleği, X (basılı) yetkililerin özel ifadeleri, 1–4 ifade, 5–0 hazır mesaj, fare ile bak (tıklayınca fare kilitlenir, Esc bırakır), R hazır. Tutulan zıplayarak kurtulur; havada tutmaya basılıysa kenara asılır.

Botların gelip gelmeyeceğini ve oyunun kendiliğinden mi yoksa sahibinin düğmesiyle mi başlayacağını odayı kuran seçer (`opts.bots`, `opts.auto`): hızlı oyun, haftalık mod ve Saklambaç için ana ekrandan, kurulan odada Oda kur sayfasından, ikisinde de lobiden. Botlu hızlı oyun 10 kişiye tamamlanır; botsuz odada geri sayım yeterli kişi gelince başlar. `BOTS=0` ile bütünüyle kapanır. Yukarıdaki `scripts/bots.js` ise dışarıdan bağlanan deneme istemcisidir.

- `shared/`: sunucu ve istemcinin ortak kullandığı fizik, haritalar, sabitler
- `server/`: odalar ve şov akışı (`server/Room.js`)
- Oda türleri: sistem odası (Hızlı oyna, süreyle başlar), herkese açık ve özel oda (sahibi yönetir ve başlatır). Hızlı oyna sırası `server/RoomManager.js` içindeki `findQuick`
- Tur sayısı, kontenjan ve harita seçimi: `shared/show.js`; süreler ve boş bekleme sınırları: `shared/constants.js`
- Engeller: konumları yalnızca tur zamanına ve `seed` değerine bağlıdır (`shared/obstacles.js`); böylece herkes aynı şeyi görür ve ek ağ trafiği gerekmez
- `public/`: istemci
- Yönetim paneli `/yonetim`: sayfaları `public/js/admin/` altında (bölüm başına bir dosya, ortak parçalar `core.js`), görünümü `public/admin.css` ve oyunla ortak `public/ortak.css`; işlemler `server/admin.js`, okuma adresleri `server/adminApi.js`, izin adları ve rol başlangıçları `shared/staff.js`
- Yeni ayar eklemek: varsayılanı `shared/progression.js` `defaultConfig`, denetimi `server/settings.js`, izni `shared/staff.js` `SETTING_PERM`, kayıttaki adı `public/js/admin/log.js`
- Takvim: iş türleri ve çakışma kuralı `shared/plan.js`, çalıştırma `server/schedule.js`. İş, kuranın izniyle çalışır; izni kalkmışsa yapılmaz
- Posta, hediye ve promosyon kodları: `server/mail.js`, oyundaki kutusu `public/js/mailbox.js`. Canlı oda görüntüsü: `server/watch.js` ve `public/js/admin/birdview.js`
- İstatistik `server/stats.js`, sunucu durumu `server/health.js`, 14 gün saklanan hatalar `server/errors.js`
- Ödül, seviye ve görev kuralları: `shared/progression.js`; kozmetik fiyatları: `shared/cosmetics.js`, 3D parçaları: `public/js/cosmetics.js`
- Mağaza: vitrin ve indirim `shared/progression.js` içinde `showcase`; sonradan eklenen parçaların modelleri ve renk seçenekleri `public/js/shopcosmetics.js` (`tintOf` alanı olan parça, asıl parçanın renginden ibarettir); kayıtlı kostümler `outfits` tablosu; tekerlekteki ifadeler `public/js/wheel.js`
- Tur sürprizleri (Hızlı, Buzlu, Ay, Ayna, Gece): `shared/twists.js`; bir haritada istemiyorsan haritanın `noTwist` listesine ekle. Panelden kapatılabilir, oda sahibi de seçer
- Karakter paketleri: `shared/cosmetics.js` içinde `SETS` (`rank` olan satılmaz); paket fiyatı `shared/progression.js` `setOffer` (eksik parçaların toplamından %25 ucuz), satışı `server/members.js` `buySet`; modelleri `public/js/charcosmetics.js`, ifadeleri `public/js/charshows.js` (Büyücü ve Peri `talecosmetics.js` içinde). Yeni karakter: parçalarını `ITEMS`'a, paketini `SETS`'e, ifadenin küçük resmini `panels.js` `SCENES`'e yaz
- Yetkililere özel parçalar: `shared/cosmetics.js` içinde `rank` alanı olanlar (`owner`, `admin`, `mod`), modelleri `public/js/staffcosmetics.js`, iz ve kutlamaları `public/js/effects.js`; satılmaz ve panelden verilmez, hak yalnızca yetkiden gelir
- Takım oyunları: kurallar `server/teams.js`, haritalar `shared/maps/team.js`, topun fiziği `shared/ball.js`, ekrandaki yüzü `public/js/teamplay.js`; `MAC=20 node --test test/team.test.js` botlarla uzun deneme yapar
- Takım şovu: takım kurma, geçme ve puan `server/squads.js`; oda ayarı `squad` (1, 2, 4), kontenjan takım sayısıyla hesaplanır. Dereceli ve turnuvada yoktur. Panelde **Haritalar ve kurallar** bölümünden ikili ve dörtlü ayrı ayrı kapatılır
- Haftalık özel modlar: liste ve kurallar `shared/modes.js` (`RULES`), her pazartesi sıradaki gelir; panelde **Haritalar ve kurallar** bölümünden elle seçilir ya da kapatılır. Rekorlara ve süre yarışına yazılmaz
- Ayrı modlar (Saklambaç, Patron savaşı, Mini oyunlar): kişi sınırları ve adları `shared/extra.js`. Oda üçünü de aynı arayüzle yürütür (`room.game`: `begin, tick, fell, hit, left, tell, end, view`); yeni mod `server/Room.js` içindeki `MODES` listesine eklenir. Oyun içi olaylar tek kanaldan gider: `gm`. Panelden ayrı ayrı kapatılır.
- Patron savaşı: patronların canı, saldırı biçimleri ve zamanları `shared/boss.js` (`BOSSES`, `makeAttack`, `danger`), kurallar `server/boss.js`, botlar `server/bossBot.js`, görünüş `public/js/boss.js`. Zorluk için `hp`, `lives`, `warn`, `gap` sayıları değişir.
- Mini oyunlar: oyun listesi, süre ve puan `shared/party.js`, alanlar `shared/maps/mini.js`, kurallar `server/night.js` (`RULES`), botlar `server/nightBot.js`, görünüş `public/js/night.js`. Gizli anlar (müziğin susması, ışığın yanması, renk sırası) gerçekleşmeden tarayıcıya gönderilmez.
- Saklambaç: eşyalar, süreler ve dizilim `shared/hide.js`, haritalar `shared/maps/hide.js` (`HIDE_MAPS`, şovda ve oylamada çıkmaz), roller ve yakalama `server/hide.js`, botlar `server/hideBot.js`, ekranı `public/js/hide.js`. Ebeye saklananın kim ve nerede olduğu gönderilmez; yeni bir alan eklerken `test/hide.test.js` gizlilik testini de çalıştır
- Ortak kutlamalar: liste `shared/duo.js`, davet ve katılma `server/contact.js` (`ask`, `join`), duruşlar ve ekran `public/js/duo.js`. Lobide, tur sonunda ve podyumda çalışır; aralarında engel olanlara davet gitmez
- Fotoğraf modu: `public/js/foto.js` (kamera, poz, filtre, çerçeve). Yeni filtre `FILTERS`, yeni çerçeve `FRAMES` listesine yazılır; resim cihazda hazırlanır, sunucuya gitmez
- Tekrar: `public/js/replay.js` son saniyelerin konumlarını tutar ve en iyi anı yeniden çizer; video ve kart `public/js/share.js` içinde, yalnızca tarayıcıda üretilir
- Dereceli mod ve turnuva: kurallar `shared/league.js`, lig kaydı ve ay sonu ödülü `server/ranked.js`, turnuvalar `server/cups.js`, ekranları `public/js/league.js`. İkisi de `server/Room.js` içindeki `comp` odasını kullanır: üye şart, bot yok, en az 4 kişi. Dereceli kapalı gelir; panelde **Dereceli ve turnuva** bölümünden açılır
- Yeni harita: `shared/maps/` altında `race.js`, `survival.js`, `team.js` ya da `final.js` içine yaz, `shared/maps.js` içindeki `MAPS` dizisine ekle, kimliğini `test/race-*.test.js` ya da `test/arena-*.test.js` listesine koy; kart görselini `public/maps/<kimlik>.webp` (480×270) olarak ekle; `npm test` otomatik sürücüyle oynar
- Tutma, kuyruk, taç ve ifade kuralları: `server/contact.js`; tutma ayarlarının sayıları `shared/constants.js` içindeki `GRABS`
- Lav: yüksekliği `slimeY` (`shared/obstacles.js`), elenme sınırı `fallY` hesaplar. Tacı Koru: harita `keep` saniyesi, kural `server/contact.js`. Meteor ve bant düzeni tohumdan gelir (`shared/maps/survival.js`). Boya Savaşı: kareler `server/teams.js` içinde tutulur, değişenler `paint` olayıyla gider
- Botlar: `server/bots.js` ayrı iş parçacığını (`server/botWorker.js`) yönetir, hareketleri `shared/autopilot.js` seçer; harita testleri de aynı sürücüyü kullanır
- İfadeler: listesi `shared/cosmetics.js`, duruşları `public/js/moves.js`; yetkililere özel olanların sahne ve efektleri `public/js/staffemotes.js`
- Süre yarışı: kurallar, madalya süreleri ve hayalet biçimi `shared/trials.js`, kayıt `server/trials.js`, ekranlar `public/js/trial.js`. `TRIAL_SEED` ya da bir yarış haritasının yerleşimi değişirse eski süreler geçersizleşir; o haritanın `trial_bests` kayıtlarını sil
- Lobi alanı: haritası `shared/maps/yard.js` (`YARD`; şovda ve oylamada çıkmaz), topu `server/yard.js`. Lobide geçerli zemini `server/Room.js` `ground` verir, sıradaki harita `map` olarak kalır. Panelden **Haritalar** bölümünden kapatılır
- Yol arkadaşları: `shared/cosmetics.js` içinde yeri `pet` olan parçalar, modelleri ve hareketleri `public/js/pets.js`; yalnızca görüntüdür, sunucu konumlarını bilmez
- Alıştırma parkuru: haritası `shared/maps/lesson.js`, çalışma botu `server/lesson.js`, ekrandaki anlatımı `public/js/lesson.js`
- Kontroller: `public/js/input.js` (klavye, fare), `touch.js` (telefon), `pad.js` (oyun kolu); ayarlar `prefs.js` ve `options.js`
- Ses: hepsi kodla üretilir, dosya yoktur. Parçalar ve hangi haritada hangisinin çalacağı `public/js/music.js` (`SONGS`, `songFor`); karakter, seyirci ve yaklaşan engel sesleri `public/js/sesler.js` (aynı anda en çok `MAX_NEAR` engel); kısa efektler `public/js/audio.js`
- Seri ve başarımlar: `shared/growth.js`, işlenmesi `server/growth.js`; haftalık görevler `shared/progression.js`; gruplar `server/party.js`
- Kulüpler: sayılar ve basamaklar `shared/clubs.js`, işlemler, haftalık hedef ve ödül `server/clubs.js`, ekranı `public/js/clubs.js`. Turlar ödülle aynı işlemde sayılır, hedef ödülünü dakikada bir çalışan `payDue` dağıtır. Panelde **Kulüpler** bölümünden ad değiştirilir, kulüp kapatılır ya da özellik kapatılır
- Yeni sezon: `shared/seasons.js` listesine kayıt ekle (30 basamak), parçalarını `shared/cosmetics.js` içine `season` alanıyla yaz, modellerini `public/js/spacecosmetics.js`, `wintercosmetics.js` ya da `talecosmetics.js` gibi bir dosyada kur; panelden başlat. Kayıttaki `quests` sezon sürerken haftalık görevlere eklenir
- Sistem testi: `shared/sinama.js` (not ve ayar kararı), `public/js/sinama.js` (ölçüm ve sonuç ekranı); kare hızı sayacı `public/js/olcer.js`; kurulum ekranı `masaustu/kurulum/`.
- Windows uygulaması: `masaustu/` (siteyi kendi penceresinde açan Electron kabuğu), sayfadaki karşılığı `public/js/masaustu.js`, indirme sayfası `public/indir.html`, giriş kodu `server/auth.js` `AppCodes`. Sürüm çıkarma: [MASAUSTU.md](../MASAUSTU.md)
- Sürüm denetimi: `server/release.js` `buildCode`. Sunucu yenilenince ana ekrandaki sayfa kendini yeniler, odadaki oyuncu bölünmez
- Ana ekrandaki uygulama kartı: `public/js/appcard.js`; kapatınca beklenen günler `REST` (7, 14, 30), resmi `public/uygulama-kart.webp`. Yalnızca Windows'ta ve tarayıcıda, uygulama yayındaysa çıkar
- Sesli sohbet: kanallar ve tanıştırma `server/voice.js` (ses sunucudan geçmez, tarayıcılar arasında akar; kanalda en çok 12 kişi), bağlantı ve ses işleme `public/js/voice.js`, mikrofon kapısı `public/js/seskapi.js`, ekranı `public/js/voiceui.js`, kısa sesler `public/js/audio.js` içinde `fx0`-`fx7`. Takım kanalı yalnızca aktarma sunucusu tanımlıyken açılır, çünkü tanımadıkların IP adresini görmemeli
- Üyenin ayarları hesabında taşınır: listesi `shared/prefs.js`
- Yayınlama: [DEPLOY.md](../DEPLOY.md)
