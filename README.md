# StreamerChatHub

**StreamerChatHub**, Kick ve YouTube canlı yayın sohbetlerini tek bir yerel kontrol panelinde toplayan, seçtiğiniz izleyici sorularını ve şeffaf sohbet akışını **OBS Studio Browser Source** üzerinden yayına yansıtan hafif, açık kaynaklı bir yayın stüdyosudur.

Tamamen kendi bilgisayarınızda (`http://localhost:3000`) çalışır; herhangi bir bulut servisi, üçüncü taraf hesap veya yapay zeka API anahtarı gerektirmez.

---

## Öne Çıkan Özellikler

- **Genel Yayın Görünümü ve Çoklu Sekme:**
  - **Genel:** Solda birleşik sohbet, sağ üstte Super Chat & Hediyeler, sağ altta Abonelikler & Üyelikler bölmeleri tek ekranda.
  - **Tüm Sohbet / Kick / YouTube / Etkinlikler / OBS Önizleme:** Platform bazlı filtreleme, destek geçmişi ve tüm OBS kaynaklarının canlı önizlemesi.
  - **Gizlenebilir Kontrol Paneli:** Sol bağlantı ve ayar paneli tek tıkla (`⋮`) daraltılabilir; geniş ekran alanı bırakır.
- **Soru Kartı ve Soru Kuyruğu (`/overlay`):**
  - Sohbetteki herhangi bir mesajı tek tıkla yayın ekranına sabitleyin veya sıraya (`Sıra` / `Sonraki`) alarak arka arkaya yanıtlayın.
  - Konum, tema, yazı tipi, vurgu rengi, kart genişliği, arka plan opaklığı ve giriş animasyonunu canlı özelleştirin.
- **Kayan Şeffaf Sohbet (`/chat-overlay`):**
  - Birleşik (`/chat-overlay`) veya platforma özel (`/chat-overlay/kick`, `/chat-overlay/youtube`) ayrı OBS kaynakları.
  - Kick abone rozetleri, Kurucu/VIP/Mod/Sub Gifter simgeleri, özel emote'lar ve YouTube üyelik rozetleri desteklenir.
- **Canlı İzleyici & Beğeni Sayacı (`/stats-overlay`):**
  - Sağ üst panelde ve isteğe bağlı OBS sayacında gerçek zamanlı izleyici ve YouTube beğeni sayısı (`/stats-overlay`, `/stats-overlay/kick`, `/stats-overlay/youtube`).
- **Akış ve Gürültü Kontrolü:**
  - `!` komutlarını ve popüler sohbet botlarını (Nightbot, BotRix vb.) OBS sohbetinden veya panelden gizleme, `?` / `@kanal` içeren soruları panelde vurgulama.
- **Panel İçi Hafif Ses Bildirimi:**
  - Abonelik veya destek geldiğinde yalnızca kontrol paneli sekmesinde hafif bir ses uyarısı çalar. Yayın ekranına bağış pop-up'ı çıkarılmaz ve metin okuma (TTS) yapılmaz.
- **Kalıcı Yerel Ayarlar:**
  - Bağlantı adresleri, tüm OBS görünüm ayarları, filtre tercihleri ve panel düzeni yerel olarak (`streamerchathub-config.json` ve tarayıcı `localStorage`) saklanır.

---

## Gereksinimler

- [Node.js LTS (v20 veya v22+)](https://nodejs.org/)
- OBS Studio (Tarayıcı / Browser Source özelliği için)

---

## Kurulum ve Çalıştırma

### Windows 10 / 11 (Hızlı Başlatma)

1. Projeyi indirin veya klonlayın:
   ```bash
   git clone https://github.com/<kullanici-adin>/StreamerChatHub.git
   cd StreamerChatHub
   ```
2. Klasördeki **`baslat.bat`** dosyasına çift tıklayın.
   - İlk çalıştırmada bağımlılıkları kurar (`npm install`), uygulamayı derler (`npm run build`) ve tarayıcıda `http://localhost:3000` adresini otomatik açar.
   - Sonraki açılışlarda doğrudan üretim modunda (`--prod`) saniyeler içinde başlar.

### Manuel Kurulum (Windows / macOS / Linux)

```bash
npm install
npm run build
npm start
```

Sunucu varsayılan olarak `http://localhost:3000` adresinde başlar. Farklı bir port kullanmak isterseniz `.env.example` dosyasını `.env` adıyla kopyalayıp `PORT` değerini değiştirebilirsiniz.

Geliştirme modunda çalıştırmak için:

```bash
npm run dev
```

---

## OBS Studio Kurulumu

OBS Studio'da **Kaynaklar (+) → Tarayıcı (Browser)** ekleyin. Aşağıdaki önerilen ayarları kullanın:

- **Yerel dosya:** İşaretli **olmasın**
- **Genişlik:** `1920` (İsteğe bağlı olarak küçültülebilir)
- **Yükseklik:** `1080`
- **Özel CSS:** Boş bırakın (arka plan şeffaftır)

### Kullanılabilir Overlay URL'leri

| Overlay Türü | Birleşik Adres | Sadece Kick | Sadece YouTube |
| --- | --- | --- | --- |
| **Seçili Soru Kartı** | `http://localhost:3000/overlay` | — | — |
| **Kayan Şeffaf Sohbet** | `http://localhost:3000/chat-overlay` | `http://localhost:3000/chat-overlay/kick` | `http://localhost:3000/chat-overlay/youtube` |
| **İzleyici & Beğeni Sayacı** | `http://localhost:3000/stats-overlay` | `http://localhost:3000/stats-overlay/kick` | `http://localhost:3000/stats-overlay/youtube` |

---

## Proje Yapısı

```text
├── baslat.bat                  # Windows tek tıkla kurulum ve başlatma betiği
├── server.ts                   # Express + WebSocket sunucusu ve REST API uçları
├── src/
│   ├── server/
│   │   ├── hubState.ts         # Bellek içi durum, mesaj geçmişi ve yerel ayar kalıcılığı
│   │   ├── kick.ts             # Kick Pusher WebSocket ve canlı izleyici/rozet okuyucu
│   │   └── youtube.ts          # YouTube canlı sohbet ve istatistik akışı
│   ├── shared/
│   │   └── types.ts            # Ortak TypeScript tip tanımları ve mesaj filtreleme
│   ├── components/             # Overlay kartı, kayan sohbet, rozetler ve sayaç bileşenleri
│   ├── pages/                  # Kontrol paneli ve OBS overlay sayfaları
│   ├── utils/                  # Tema yardımcıları ve panel içi web ses uyarısı
│   └── hooks/                  # Gerçek zamanlı WebSocket istemci kancası
└── .env.example                # İsteğe bağlı yerel port yapılandırması
```

---

## Gizlilik ve Yerel Çalışma Notu

- StreamerChatHub herhangi bir harici sunucuya telemetri veya sohbet verisi göndermez.
- Çalışma sırasında son bağlandığınız kanal adları ve görsel ayarlar proje kökünde oluşturulan `streamerchathub-config.json` dosyasına kaydedilir. Bu dosya `.gitignore` içinde yer aldığı için Git deponuza gönderilmez.

---

## Lisans

Bu proje [MIT Lisansı](LICENSE) ile lisanslanmıştır.
By B1rKral with 💖