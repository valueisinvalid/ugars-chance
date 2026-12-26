# Ugar’s Chance

İngilizce bir yazı okurken kelimelerin üstüne Türkçe karşılıklarını yazabilir, kalemle not alabilir ve her kelimeyi geçtiği yazıyla birlikte saklayabilirsin.

## İlk çalışma

1. **Try the editor** ile örneği aç. Kendi yazın için **Add text** ile metin yapıştır veya bir TXT dosyası seç. Desteklenen bir bağlantıyı ana sayfaya yapıştırıp **Read** düğmesine de basabilirsin.
2. **Type** modunda bir kelime seç ve Türkçe karşılığını yaz. **Enter** notu kapatır, **Shift + Enter** sonraki kelimeyi açar. Kelimeye odaklanmışken sol ve sağ oklarla gezinebilirsin.
3. **Pen** modunda kelimeye dokun ve açılan alana yaz. **Undo stroke** son çizgiyi siler. **Done** ile metne dön. El yazısı çizim olarak saklanır. Türkçe aramada bulabilmek için aynı nota metin de ekleyebilirsin.
4. Notu değiştirmek veya silmek için aynı kelimeyi tekrar seç. Göz düğmesiyle karşılıkları geçici olarak gizleyebilirsin. **My words** içinde kelime, karşılık ve yazı başlığını arayabilir, bir kayda dokunarak ilgili bölüme dönebilirsin.
5. **Continue reading** okuma konumunu ve açık kelime notunu, **Resume draft** ise tamamlanmamış metin düzenlemesini geri getirir. Makale silindiğinde bağlı notlar da silinir.

### Saklama ve cihaz değiştirme

Kayıtlar tarayıcıda otomatik tutulur. Site, yerel sürüm ve Chrome eklentisinin depoları ayrıdır. Hesap veya bulut eşitlemesi yoktur. Tarayıcı verilerini silmek kayıtları kaldırır. Depolama alanı dolarsa uygulama uyarı gösterir.

**My words → Back up library** ile yazıları, notları, çizimleri, okuma konumlarını ve taslakları tek bir JSON dosyasında indir. Diğer cihazda **My words → Import backup** ile dosyayı aç. İçe aktarma yazıları yeni kopyalar olarak ekler. Yedek şifrelenmez. PDF ve TXT indirmeleri özgün metni içerir.

## Alan adında yayınlama

Canlı yayıncı isteklerini aynı adresteki Node.js servisi karşılar. Alan adını HTTPS ile uygulamanın kök yoluna yönlendir. `/fetch` ve `/status` istekleri aynı servise ulaşmalı. Salt statik barındırmada bağlantıdan yazı alma ve canlı öneriler çalışmaz.

| Ayar | Değer |
| --- | --- |
| Node.js | 24 önerilir |
| Derleme | `npm ci --include=dev && npm run build` |
| Başlatma | `npm run serve` |
| `PUBLIC_ORIGIN` | Sitenin tam HTTPS adresi, örneğin `https://oku.example.com` |
| `PORT` | Platformun verdiği port, varsayılan `3000` |
| Sağlık kontrolü | `GET /status` |

Docker kullanan bir serviste deponun kökündeki `Dockerfile` yeterli. `PUBLIC_ORIGIN` değerini çalışma ortamında tanımla. Alan adı değişince bu değeri güncelle ve servisi yeniden başlat. Yerelde web sürümünü denemek için aşağıdaki komutlardan sonra [localhost:3000](http://localhost:3000/) adresini aç.

```sh
npm ci
npm run build
npm run serve
```

Docker ile aynı deneme için aşağıdaki komutları kullan.

```sh
docker build -t ugars-chance .
docker run --rm -p 127.0.0.1:3000:3000 -e PUBLIC_ORIGIN=http://localhost:3000 ugars-chance
```

Sunucu yalnızca `dist/web` içindeki web dosyalarını sunar. Okuma kayıtlarını sunucuya göndermez. Desteklenen yayıncılar için makale ve akış bağlantılarını alır. Akışları 15 dakika bellekte tutar. Her sunucu işlemi dakikada 180 istek ve aynı anda 12 yayıncı isteğiyle sınırlıdır. Yoğun kullanımda ön proxy üzerinde istemci bazlı sınırlandırma uygula. Yayıncının erişim vermediği yazıları **Add text** ile ekleyebilirsin.

## Yerel Mac sürümü

Node.js 20 veya üstü, npm ve Python 3.9 veya üstü gerekir.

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
- `npm run test:browser` yüklü Google Chrome ile klavye, simüle edilmiş kalem girişi, taslak, okuma konumu, PDF indirme ve cihazlar arası dosya aktarımını sınar.
- GitHub Actions her push ve pull request için testleri çalıştırır ve Docker imajını derler.
- `npm run build` bağımsız HTML dosyasını, eklentiyi ve yerel yardımcıyı `dist/` altında oluşturur. Her derlemede yeni bir yerel anahtar üretilir. Derlemeden sonra çalışan sunucuyu yeniden başlat.
- `src/scores.json` yalnızca herkese açık başlık, bağlantı, kaynak ve sayısal ölçümler içerir. Okuma listesi tarayıcıda saklanır. Makaleler ve indirilen PDF'ler Git'e eklenmez.
- Yerel sunucu yalnızca 127.0.0.1 üzerinde çalışır ve yalnızca öneri kaynaklarıyla Gates Notes’un HTTPS adreslerine bağlanır. Önbellek bellekte tutulur.
- Derlenen bağımlılıkların lisansları `dist/Readmark/LICENSES.txt` dosyasındadır.
