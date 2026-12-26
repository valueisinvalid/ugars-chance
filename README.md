# Ugar’s Chance

İngilizce bir yazı okurken kelimelerin üstüne Türkçe karşılıklarını yazabilir, kalemle not alabilir ve her kelimeyi geçtiği yazıyla birlikte saklayabilirsin.

Ubuntu üzerinde Docker, Cloudflare Tunnel, otomatik güncelleme ve yedekler için [yayın kılavuzuna](deploy/README.md) bak.

## İlk çalışma

1. **Try the editor** ile örneği aç. Kendi yazın için **Add text** ile metin yapıştır veya bir TXT dosyası seç. Desteklenen bir bağlantıyı ana sayfaya yapıştırıp **Read** düğmesine de basabilirsin.
2. **Type** modunda bir kelime seç ve Türkçe karşılığını yaz. **Enter** notu kapatır, **Shift + Enter** sonraki kelimeyi açar. Kelimeye odaklanmışken sol ve sağ oklarla gezinebilirsin.
3. **Pen** modunda kalemle veya fareyle doğrudan kelimenin üstüne yaz. İlk çizginin altındaki kelime notun kaynağı olur. Çizgi her kalem kaldırışında kaydedilir. Kalem modunda şekli, boyutu ve kelimeye göre konumu korunur. ↶ son çizgiyi geri alır. Parmakla kaydırabilir, kelimeye parmakla dokunarak geniş yazı alanını açabilirsin.
4. Notu değiştirmek veya silmek için aynı kelimeyi tekrar seç. Göz düğmesiyle karşılıkları geçici olarak gizleyebilirsin. **My words** içinde kelime, karşılık ve yazı başlığını arayabilir, tam cümleye dokunarak ilgili bölüme dönebilirsin. **Article** bağlantısı özgün yazıyı, bağlantısı olmayan metinlerde kayıtlı kopyayı açar.
5. **Continue reading** okuma konumunu ve açık kelime notunu, **Resume draft** ise tamamlanmamış metin düzenlemesini geri getirir. Makale silindiğinde bağlı notlar da silinir.

### Yakınlaştırma

Metin üzerinde iki parmağını açıp kapat veya **−** ve **+** düğmelerini kullan. %75 ile %300 arasında metin ve çizgiler birlikte ölçeklenir. Yüzdeye dokunmak %100'e döndürür. Klavye kısayolları **−**, **+**, **0**. Büyütülmüş sayfayı tek parmakla kaydırabilirsin. Kalem modunda satır sonunda sola kaydırarak 240 piksellik ek alan açabilirsin. Notlar üst üste gelirse geri alma düğmesiyle son çizgiyi kaldırabilirsin. Fareyle kalem modunda orta tuşu basılı tutarak sürükle. Ekran genişliği değiştiğinde notlar kelimelerine bağlı kalır.

### Hesap ve cihazlar arası eşitleme

1. Web sürümünde kişi simgesinden **Sign in → Create account** ile e-posta adresine kod iste. Son gelen 8 haneli kodu gir, bir kullanıcı adı ve en az 15 karakterli parola belirle. Kod 10 dakika geçerlidir ve beş hatalı denemede iptal olur. Tarayıcıdaki misafir kitaplığını hesabına taşımak için taşıma seçeneğini açık bırak. Parola sıfırlama e-postası yoktur.
2. Diğer cihazda aynı HTTPS adresini aç, aynı hesapla **Sign in** seç. **Continue reading** veya **Resume draft** ile devam et. İki cihazın aynı sunucuya erişmesi gerekir. Her cihazın kendi localhost adresi farklı bir sunucudur.
3. Açık sekme yazıları, notları, çizimleri, tercihleri, taslakları ve konumu otomatik gönderir. Diğer cihazdaki değişiklikleri dört saniyede bir ve sekme yeniden etkinleştiğinde alır. Hesapta **Synced** görünmesi işlemin tamamlandığını gösterir. Okuma sırasında diğer cihaz sayfayı zorla kaydırmaz. Güncel konum yazıyı yeniden açtığında kullanılır.
4. Bağlantı kesildiğinde açık sayfadaki değişiklikler tarayıcıda sıraya girer. Bağlantı geri gelince gönderilir. Onaylanmamış değişiklikler varken tarayıcı verilerini temizleme. Aynı kaydı iki cihaz aynı anda değiştirirse sunucu önce kabul ettiği sürümü korur. Çakışan yerel yazı, taslak ve notlar hesap menüsünden JSON olarak indirilebilir.

Misafir verileri yalnızca kullanılan tarayıcıda tutulur. Bağımsız HTML dosyası, Python yardımcısı ve Chrome eklentisi yerel çalışır. Bu sürümlerdeki yazıları hesaba geçirmek için yedeği web sürümünde oturum açtıktan sonra içe aktar.

### Özel ağ önizlemesi

Tailscale Serve ile erişilen geçici sürümde adresin sonu `/ugars-chance` olur. Kişisel Tailscale hesabı otomatik tanınır. Aynı kimlikle bağlanan cihazlar bir kitaplığı paylaşır. Ayrı kitaplıklar için ayrı Tailscale hesapları gerekir. Farklı sunucuların kitaplıkları otomatik taşınmaz. Eski tarayıcıdaki misafir notlarını aşağıdaki yedekleme adımlarıyla kopyalayabilirsin.

Bu mod yalnızca özel Serve bağlantısında `TAILSCALE_AUTH=1` ve HTTPS `PUBLIC_ORIGIN` ile açılır. Sunucuda `SERVE_SOCKET` ile erişimi kısıtlı bir Unix soketi kullan. Tek kullanıcılı yerel denemelerde `HOST=127.0.0.1` de desteklenir. Yerel servise doğrudan erişen süreçler kimlik başlığı gönderebildiği için bu modu genel web sunucusunda etkinleştirme. Standart dağıtımda e-posta doğrulaması geçerlidir.

**My words → Back up library** ile yazıları, notları, çizimleri, okuma konumlarını ve taslakları tek bir JSON dosyasında indir. Diğer cihazda **My words → Import backup** ile dosyayı aç. İçe aktarma yazıları yeni kopyalar olarak ekler. Yedek şifrelenmez. PDF ve TXT indirmeleri özgün metni içerir.

### Türkçe el yazısı tanıma

[MyScript iink](https://developer.myscript.com/docs/cloud/4.5/recognition-capabilities/text-languages/) ile [REST tanıma](https://developer.myscript.com/docs/cloud/4.5/rest/legacy-api/) isteğe bağlıdır. [MyScript Cloud uygulamasının](https://developer.myscript.com/support/cloud/registering-myscript-cloud/) anahtarlarını sunucu ortamında `MYSCRIPT_APPLICATION_KEY` ve `MYSCRIPT_HMAC_KEY` olarak ayarla. Anahtarları istemci koduna veya Git'e koyma. İstekler sağlayıcı kotasına ve ücretlendirmesine tabidir.

Hesap menüsünden **Recognize Turkish handwriting** seçeneğini her cihazda ayrı aç. Yalnızca ilgili notun koordinatları Türkçe tanıma için MyScript'e gider. Karşılık **My words** içinde aranabilir ve **Type** ile düzeltilebilir. Orijinal el yazısı kalem modunda değişmez. Anahtarlar eksikse veya tanıma başarısız olursa çizim korunur.

## Alan adında yayınlama

Canlı yayıncı isteklerini aynı adresteki Node.js servisi karşılar. Alan adını HTTPS ile uygulamanın kök yoluna yönlendir. `/api/*`, `/fetch` ve `/status` istekleri aynı servise ulaşmalı. Salt statik barındırmada bağlantıdan yazı alma ve canlı öneriler çalışmaz.

| Ayar | Değer |
| --- | --- |
| Node.js | En az 22.13, 24 önerilir |
| Derleme | `npm ci --include=dev && npm run build` |
| Başlatma | `npm run serve` |
| `PUBLIC_ORIGIN` | Sitenin tam HTTPS adresi, örneğin `https://oku.example.com` |
| `PORT` | Platformun verdiği port, varsayılan `3000` |
| `DATABASE_PATH` | Kalıcı diskte SQLite dosyası. Yerelde `data/library.sqlite`, Docker içinde `/data/library.sqlite` |
| `RESEND_API_KEY` ve `MAIL_FROM` | Sunucu tarafında Resend gönderim anahtarı ve doğrulanmış gönderici. Eksikse yeni kayıtlar kapalıdır. |
| Sağlık kontrolü | `GET /status` |

Docker kullanan bir serviste deponun kökündeki `Dockerfile` ile tek bir uygulama örneği çalıştır. **Kalıcı diski `/data` yoluna bağla** ve `node` kullanıcısına yazma izni ver. Geçici disk üzerinde yeniden dağıtım kullanıcı kayıtlarını silebilir. Veritabanının düzenli SQLite yedeğini al. SQLite WAL kullanırken çalışan sistemin yalnızca ana dosyasını kopyalama. `PUBLIC_ORIGIN` değerini çalışma ortamında tanımla. Alan adı değişince bu değeri güncelle ve servisi yeniden başlat. Yerelde web sürümünü denemek için aşağıdaki komutlardan sonra [localhost:3000](http://localhost:3000/) adresini aç.

```sh
npm ci
npm run build
npm run serve
```

Docker ile aynı deneme için aşağıdaki komutları kullan.

```sh
docker build -t ugars-chance .
docker run --rm -v ugars-data:/data -p 127.0.0.1:3000:3000 -e PUBLIC_ORIGIN=http://localhost:3000 ugars-chance
```

Sunucu yalnızca `dist/web` içindeki web dosyalarını sunar. Hesap kayıtlarını ve eşitlenen içeriği SQLite içinde saklar. Yeni hesaplar için e-posta doğrulaması gereklidir. Mevcut hesaplar kullanıcı adı ve parolayla giriş yapabilir. Genel yayında HTTPS, disk yedekleme ve ters proxy üzerinde kayıt ve tanıma isteklerine sınırlandırma yapılandır. Desteklenen yayıncılar için makale ve akış bağlantılarını alır. Akışları 15 dakika bellekte tutar. Her sunucu işlemi dakikada 180 istek ve aynı anda 12 yayıncı isteğiyle sınırlıdır. Yoğun kullanımda ön proxy üzerinde istemci bazlı sınırlandırma uygula. Yayıncının erişim vermediği yazıları **Add text** ile ekleyebilirsin.

## Yerel Mac sürümü

Bu sürümde hesaplar kapalıdır. Node.js 22.13 veya üstü, npm ve Python 3.9 veya üstü gerekir.

```sh
git clone https://github.com/valueisinvalid/ugars-chance.git
cd ugars-chance
npm ci
npm start
```

Tarayıcıda [Ugar’s Chance](http://127.0.0.1:48321/) açılır. Sunucuyu kapatmak için terminalde Control-C kullan. Sonraki açılışlarda macOS'ta `dist/Start Ugar's Chance.command` dosyasına çift tıklayabilirsin.

Eski Readmark sürümünden geçiyorsan aynı tarayıcı ve adresle kayıtlı yazılarına erişebilirsin. Eklenti klasörünün adı uyumluluk için `Readmark` olarak korunur.

## Yazı seçimi

- **Choose a story** bölümündeki dört kart yayıncıları yeni sekmede açar. **Reading list** üzerinden kaydettiğin yazıları arayabilir ve sıralayabilirsin.
- **Short & easy** kısa ve daha sade yazılara, **Long & complex** uzun ve daha zor yazılara öncelik verir. **Customize** ile sözcük sayısı ve seviye sınırlarını değiştirebilirsin.
- **See 7 recommendations** yayıncıların akış ve liste sayfalarını isteğin üzerine kontrol eder. **Another 7** aynı havuzdan daha önce gösterilmeyen yazıları getirir. Filtreleri değiştirmek veya kaynakları yenilemek yeni bir tur başlatır.
- **Read** yazıyı editörde açar. **PDF ↓** seçtiğin yazıyı listeden çıkmadan indirir. **Original ↗** yazıyı yayıncının sitesinde açar. Metni alınamayan arşiv kayıtlarında yalnızca özgün bağlantı gösterilir.
- **Create PDF** kutusuna doğrudan bir yazı bağlantısı yapıştırabilirsin. Daha önce kaydettiğin bir yazının yerel kopyası varsa onu kullanır.
- **Include close matches** kelime sayısında %15 ve dil seviyesinde bir sınıf esneklik tanır. Yedi eşleşme yoksa sınırın dışındaki alternatifler ayrıca işaretlenir. Kesin filtre istiyorsan bu seçeneği kapat.

## Sözcük sayısı ve dil seviyesi

Yayıncı akışında yeterli metin varsa uygulama sözcükleri sayar ve [Flesch–Kincaid Grade Level](https://support.microsoft.com/en-us/word/get-your-document-s-readability-and-level-statistics-in-microsoft-word) formülünü kullanır. Kaynak sayfasını açmadan önce daha önce yapılmış ölçümler de gösterilebilir. Tahmin ve tam yazının sayımı farklı çıkabilir.

```text
0,39 × cümle başına kelime + 11,8 × kelime başına hece − 15,59
```

Bu sayı yaklaşık ABD okul sınıfı düzeyidir. CEFR karşılığı yoktur. Hece sayısı tahmin edilir. Kısa metinler, isimler ve teknik terimler sonucu etkileyebilir. Hesaplama yerel olarak yapılır ve ücretli bir API gerektirmez.

## Chrome eklentisi

`npm run build` komutundan sonra `chrome://extensions` sayfasında Developer mode ve Load unpacked seçeneklerini kullanarak `dist/Readmark` klasörünü seç. Eklenti ayrıca Python sunucusu çalıştırmadan da kullanılabilir.

Önerilerdeki dördüncü yayıncı [The Marginalian](https://www.themarginalian.org/) kitap ve fikir yazıları yayımlar. Gates Notes yalnızca elle eklenen bağlantılar ve açık sekmeden yakalama için desteklenir. Akış alınamadığında **Archived listing** etiketiyle önceki başlık ve ölçümler gösterilir. Site metni vermiyorsa doğrudan PDF oluşturulamaz. Yazıyı Chrome'da açıp sayfa yüklendikten sonra Ugar’s Chance simgesine tıklayabilirsin.

## Geliştirme

- `npm test` derleme, kelime konumları, yedek doğrulama, sunucu, filtreler ve öneri testlerini çalıştırır.
- `npm run test:browser` yüklü Google Chrome ile klavye, kalem ve iki parmak simülasyonu, çizgi konumu, taslak, PDF indirme, yedek aktarımı ve iki tarayıcı profili arasında çevrimdışı değişikliklerin eşitlenmesini sınar. Tanıma yanıtı bu testte simüle edilir.
- GitHub Actions her push ve pull request için testleri çalıştırır ve Docker imajını derler.
- `npm run build` bağımsız HTML dosyasını, eklentiyi ve yerel yardımcıyı `dist/` altında oluşturur. Her derlemede yeni bir yerel anahtar üretilir. Derlemeden sonra çalışan sunucuyu yeniden başlat.
- `src/scores.json` yalnızca herkese açık başlık, bağlantı, kaynak ve sayısal ölçümler içerir. Veritabanı, makaleler ve indirilen PDF dosyaları Git dışında kalır.
- Yerel Python sunucusu yalnızca 127.0.0.1 üzerinde çalışır ve yalnızca öneri kaynaklarıyla Gates Notes’un HTTPS adreslerine bağlanır. Önbellek bellekte tutulur.
- Derlenen bağımlılıkların lisansları `dist/Readmark/LICENSES.txt` dosyasındadır.
