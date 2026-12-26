# Ubuntu üzerinde yayınlama

Bu adımlar, desteklenen bir Ubuntu sürümüne yükseltilmiş, yedeği kontrol edilmiş bir sunucu içindir. Kurulum mevcut web sitelerinin Nginx veya HTTPS ayarlarını değiştirmez. Uygulama yalnızca yerel 3000 portunu dinler. Aynı projede çalışan tünel uygulamaya Docker ağı üzerinden bağlanır.

## İlk kurulum

1. [Docker Engine ve Compose eklentisini](https://docs.docker.com/engine/install/ubuntu/) kur. Git, curl, Python 3, flock ve systemd gerekir. Uygulama deposunu `feature/reading-editor` dalında aç. Aşağıdaki örnek adresi gerçek alan adınla değiştir.
2. Bu dalın son push işleminde **Check** tamamlanınca proje kökünde çalıştır.

```sh
sudo bash deploy/install.sh https://reader.example.org
curl -fsS http://127.0.0.1:3000/status
sudo systemctl list-timers 'ugars-*'
```

3. [Resend'de gönderici alan adını doğrula](https://resend.com/docs/dashboard/domains/introduction). DNS kayıtları için sağlayıcının verdiği tam değerleri kullan. Yalnızca gönderim yetkili bir anahtar oluştur. `sudoedit /etc/ugars-chance/app.env` ile mevcut PUBLIC_ORIGIN satırının altına RESEND_API_KEY ve MAIL_FROM değerlerini ekle. Anahtarı Git'e, terminal geçmişine veya sohbete koyma. Dosyayı root erişimiyle sınırla. Hesap oluşturma bu iki ayar olmadan kapalıdır. Yarım kalan doğrulama kodları sunucu yeniden başladığında geçersiz olur.

```sh
cd /opt/ugars-chance
sudo env RELEASE="$(sudo cat /var/lib/ugars-chance/current)" docker compose up -d --no-build --wait --force-recreate reader
curl -fsS http://127.0.0.1:3000/api/session
```

## Cloudflare Tunnel

[Cloudflare panelinde](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) Networking → Tunnels üzerinden bu uygulama için ayrı bir tünel oluştur. Bağlayıcının yalnızca token değerini aşağıdaki gizli girişe yapıştır. Dosya üst dizini root'a özeldir. Konteynerin token dosyasını okuyabilmesi için UID 65532 kullanılır.

```sh
cd /opt/ugars-chance
sudo bash -c 'umask 077; read -rsp "Tunnel token " token && test -n "$token" && printf "%s" "$token" > /etc/ugars-chance/tunnel.token && chown 65532:65532 /etc/ugars-chance/tunnel.token && chmod 400 /etc/ugars-chance/tunnel.token'
sudo docker compose --profile public up -d tunnel
```

Bağlayıcı Healthy olunca Routes → Add route → Published application ile ana alan adını seç. Service URL olarak **http://reader:3000** kullan. PUBLIC_ORIGIN tam HTTPS adresiyle aynı olmalı. Tünel devreye girince site herkese açılır. API uçlarını ve /fetch yolunu önbelleğe alma. Doğrulama e-postasını, kayıt işlemini ve iki cihazda senkronizasyonu kontrol et. Yalnızca tünelin erişimini durdurmak için `sudo docker compose --profile public stop tunnel` yeterlidir.

## Yayın ve yedekler

- Sunucu her beş dakikada bu herkese açık deponun `feature/reading-editor` dalını sorgular. Sadece o dalın güncel commit'i için başarılı push kontrolü varsa Docker imajı oluşturur. Sunucu SSH anahtarı GitHub'a iletilmez. Bu dala yazabilenler canlı uygulamayı değiştirebilir. Dal koruması ve inceleme kullan. Dal değiştirilecekse kurulu update.sh dosyasını da güncelle.
- Yeni imajı başlatmadan önce SQLite yedeği alınır. Sağlık kontrolü başarısız olursa varsa önceki imaj yeniden başlatılır. Veritabanı otomatik geri sarılmaz. Geriye uyumsuz şema değişiklikleri elle planlanmalıdır. Uygulama dağıtımı sunucudaki yönetim betiklerini değiştirmez.
- Günlük yedek saati İstanbul saatiyle 03.15. Canlı dosya `/var/lib/ugars-chance/data/library.sqlite`, kontrol edilmiş kopyalar `/var/backups/ugars-chance` altında. Saklama süresi 14 gün. Yedekler kayıtlı e-posta adreslerini, parola özetlerini ve özel notları içerir. Aynı diskin kaybına karşı ayrı, şifreli bir yedek hedefi ayarla. Bunlar tüm Ubuntu sunucusunun yedeği değildir.
- Bakım için güncelleme zamanlayıcısını durdur ve çalışan güncellemenin bitmesini bekle. Geri yüklemeden önce okuyucuyu ve yedekleme zamanlayıcısını durdur. Mevcut veri dizinini WAL ve SHM dosyalarıyla ayrı bir konuma taşı. Temiz dizine doğrulanmış yedeği library.sqlite adıyla UID 1000 ve 0600 izinleriyle yerleştir. Okuyucuyu güncel imaj etiketiyle başlat, oturumları ve notları doğrula, zamanlayıcıları yeniden etkinleştir. Disk kullanımını ve başarısız yedekleri düzenli kontrol et.

```sh
sudo systemctl start ugars-backup.service
sudo journalctl -u ugars-backup.service -u ugars-update.service -n 50
```
