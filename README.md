# Ugar’s Chance

Ugar’s Chance, Aeon, The Conversation, Quanta Magazine ve The Marginalian yazılarını seçmeyi, okumayı ve PDF veya düz metin olarak kaydetmeyi kolaylaştıran yerel bir uygulamadır.

## Başlangıç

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
- **PDF ↓** seçtiğin yazıyı listeden çıkmadan indirir. **Original ↗** yazıyı yayıncının sitesinde açar. Metni alınamayan arşiv kayıtlarında yalnızca özgün bağlantı gösterilir.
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

- `npm test` filtreleri, dil puanını ve önerilerde tekrarları kontrol eder.
- `npm run build` bağımsız HTML dosyasını, eklentiyi ve yerel yardımcıyı `dist/` altında oluşturur. Her derlemede yeni bir yerel anahtar üretilir. Derlemeden sonra çalışan sunucuyu yeniden başlat.
- `src/scores.json` yalnızca herkese açık başlık, bağlantı, kaynak ve sayısal ölçümler içerir. Okuma listesi tarayıcıda saklanır. Makaleler ve indirilen PDF'ler Git'e eklenmez.
- Yerel sunucu yalnızca 127.0.0.1 üzerinde çalışır ve yalnızca öneri kaynaklarıyla Gates Notes’un HTTPS adreslerine bağlanır. Önbellek bellekte tutulur.
- Derlenen bağımlılıkların lisansları `dist/Readmark/LICENSES.txt` dosyasındadır.
