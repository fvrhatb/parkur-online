<p align="center">
  <img src="docs/gorseller/kapak.jpg" alt="Parkur Online: renkli karakterler engelli parkurda koşuyor" width="860">
</p>

<p align="center">
  Tarayıcıda arkadaşlarla oynanan 3D parkur oyunu. Yarışın, patronu birlikte yenin, mini oyunlarda kapışın.
</p>

<p align="center">
  <a href="https://fallguys.ferhatb.com"><b>Hemen oyna</b></a> ·
  <a href="#kurulum">Kendi bilgisayarına kur</a> ·
  <a href="docs/GELISTIRME.md">Geliştirme notları</a> ·
  <a href="LICENSE">MIT lisansı</a>
</p>

<p align="center">
  <img src="docs/gorseller/oynanis.webp" alt="Bir yarışın ilk saniyeleri" width="720">
</p>

## Oyunda neler var?

- **Eleme şovu:** 20 kişiye kadar, her turda birileri elenir, finali kazanan tacı alır. Tek, ikili ya da dörtlü oynanır.
- **31 harita:** yarış, hayatta kalma, takım ve final turları.
- **Patron savaşı:** 1-8 kişi üç dev patrona karşı aynı takımda.
- **Mini oyunlar:** 2-8 kişi, elenme yok, sekiz kısa oyun arka arkaya.
- **Saklambaç:** 2-16 kişi, saklananlar eşya kılığına girer.
- **Botlar:** kimse yokken de oynanır.
- **Üyelik:** taç, coin, kostüm mağazası, görevler, sıralama, arkadaşlar ve kulüpler.
- **Sesli sohbet:** oda, grup ve takım kanalları.
- **Yönetim paneli:** oyuncular, odalar, etkinlikler, mağaza ve istatistikler tek yerde.
- **Her yerde çalışır:** bilgisayar, telefon ve oyun kolu. İsteyene Windows uygulaması.

<table>
  <tr>
    <td width="50%"><img src="docs/gorseller/patron.jpg" alt="Fırtına Ejderi'ne karşı patron savaşı"><br><sub>Patron savaşı: Fırtına Ejderi</sub></td>
    <td width="50%"><img src="docs/gorseller/mini-oyun.jpg" alt="Işıkta Kal mini oyunu"><br><sub>Mini oyunlar: Işıkta Kal</sub></td>
  </tr>
  <tr>
    <td><img src="docs/gorseller/lav.jpg" alt="Yükselen lavın üstündeki platformlar"><br><sub>Lav haritası</sub></td>
    <td><img src="docs/gorseller/meteor.jpg" alt="Meteorların düştüğü zemin"><br><sub>Meteor haritası</sub></td>
  </tr>
  <tr>
    <td><img src="docs/gorseller/saklambac.jpg" alt="Eşyalarla dolu saklambaç alanı"><br><sub>Saklambaç</sub></td>
    <td><img src="docs/gorseller/yaris.jpg" alt="Tren Garı haritasında yarış"><br><sub>Tren Garı</sub></td>
  </tr>
  <tr>
    <td><img src="docs/gorseller/magaza.jpg" alt="Kostüm mağazası"><br><sub>Mağaza</sub></td>
    <td><img src="docs/gorseller/panel.jpg" alt="Yönetim panelinin istatistik sayfası"><br><sub>Yönetim paneli (örnek verilerle)</sub></td>
  </tr>
</table>

## Kurulum

Üç yol var. Hangisini seçersen seç, sonunda oyun <http://localhost:3000> adresinde açılır.

### 1. Docker ile, her şey hazır (önerilen)

Oyunu ve veritabanını birlikte kurar. Yalnızca [Docker Desktop](https://www.docker.com/products/docker-desktop/) gerekir.

```bash
git clone https://github.com/fvrhatb/parkur-online.git
cd parkur-online
docker compose up -d
```

Oyunu aç, sağ üstten **Yerel hesapla gir** de ve bir takma ad seç. **İlk giren hesap ana yönetici olur**, bu yüzden adresi paylaşmadan önce kendin gir. Panel <http://localhost:3000/yonetim> adresinde.

Durdurmak için `docker compose down`. Hesaplar silinmez.

### 2. Docker'sız, veritabanıyla

[Node.js](https://nodejs.org) 20 veya üstü ve çalışan bir MySQL ya da MariaDB gerekir. XAMPP'taki MySQL de olur.

```bash
git clone https://github.com/fvrhatb/parkur-online.git
cd parkur-online
npm install
npm run kur
npm start
```

`npm run kur` veritabanını ve `.env` dosyasını senin için oluşturur. MySQL kök kullanıcının şifresi varsa önce `MYSQL_ROOT_PASSWORD` ortam değişkenine yaz.

### 3. Yalnızca oyna, veritabanı yok

Hesap ve mağaza olmaz; yarışlar, botlar ve bütün modlar çalışır.

```bash
npm install
npm start
```

### Arkadaşlarınla oyna

Aynı Wi-Fi'daysanız bilgisayarının yerel adresini gönder, örneğin `http://192.168.1.20:3000`. Bağlanamazlarsa Windows Güvenlik Duvarı'nda izin ver. Tarayıcılar mikrofonu yalnızca `https` adreslerde ve `localhost`'ta açtığı için bu yolla sesli sohbet çalışmaz.

İnternete açmak için: [DEPLOY.md](DEPLOY.md).

## Ayarlar

`.env.example` dosyasını `.env` adıyla kopyalayıp doldur. Hepsi isteğe bağlıdır.

| Ayar | Ne işe yarar |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Veritabanı. Tabloları oyun açılırken kendisi kurar |
| `YEREL_GIRIS` | `1` ise Google olmadan hesap açılır. Hesap o tarayıcıda saklanır, tarayıcı verisi silinirse kaybolur |
| `GOOGLE_CLIENT_ID` | Google ile giriş. Doldurulunca yerel hesap kapanır |
| `OWNER_EMAIL` | Google ile girişte ana yönetici olacak adres |
| `PUBLIC_ORIGIN` | Yayındaki site adresi |
| `CF_TURN_KEY_ID`, `CF_TURN_KEY_TOKEN` | Doğrudan bağlanamayan oyuncular için ses aktarması (Cloudflare) |

Yöneticiyi sonradan değiştirmek için: `npm run yonetici -- "TakmaAd#1234"` (Docker'da `docker compose exec oyun npm run yonetici -- "TakmaAd#1234"`).

## Tuşlar

| Tuş | Hareket |
|---|---|
| `W` `A` `S` `D` | Koş |
| Fare | Etrafa bak |
| `Boşluk` | Zıpla |
| `F` ya da sol tık | Dal |
| `Q` ya da sağ tık (basılı) | Tut |
| `E` | İt |
| `T` (basılı) | İfadeler |

Telefonda ekran düğmeleri çıkar, oyun kolu takınca kendiliğinden tanınır.

## Nasıl çalışıyor?

```mermaid
flowchart LR
  A[Tarayıcı<br>Three.js] <-->|Socket.IO| B[Node.js<br>odalar, turlar, botlar]
  B --> C[(MySQL<br>hesaplar, ilerleme)]
  A <-->|WebRTC ses| D[Diğer oyuncular]
```

- **Engeller ağdan gelmez.** Konumları turun başlangıç anından ve ortak bir sayıdan hesaplanır, herkes aynısını görür.
- **Fizik ortaktır.** `shared/` altındaki kod hem tarayıcıda hem sunucuda çalışır, botlar da aynı kuralları kullanır.
- **Sesler kodla üretilir.** Repoda müzik ya da efekt dosyası yoktur.
- **Derleme adımı yoktur.** Kaynak kod olduğu gibi çalışır.

| Klasör | İçinde |
|---|---|
| `public/` | Oyunun ekranı, 3D sahne, yönetim paneli |
| `server/` | Odalar, üyelik, botlar, veritabanı göçleri |
| `shared/` | Ortak fizik, haritalar, kurallar |
| `masaustu/` | Windows uygulaması (Electron) |
| `test/` | Otomatik testler (`npm test`) |

Yeni harita, kostüm ya da mod eklemek için [geliştirme notlarına](docs/GELISTIRME.md) bak.

## Kendi sürümünü yayınlarken

`masaustu/ayar.json` içindeki site adresi, Discord kimliği ve imza anahtarı bu projenin yayındaki sürümüne aittir. Kendi Windows uygulamanı üretmeden önce değiştir: [MASAUSTU.md](MASAUSTU.md).

## Katkı ve lisans

Hata bildirimi ve önerilere **Issues**, değişikliklere **Pull requests** bölümü açık. Kod ve görseller [MIT lisansıyla](LICENSE) paylaşılıyor: kullanabilir, değiştirebilir ve yayınlayabilirsin. Kurulumda inen paketlerin kendi lisansları vardır.
