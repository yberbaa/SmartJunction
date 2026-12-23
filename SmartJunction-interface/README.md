# SmartJunction

SmartJunction, yüklediğin kavşak videosunda araçları tespit eder. Analiz ilerlerken araç sayısını, yoğunluk seviyesini ve önerilen yeşil ışık süresini ekranda gösterir.

## Windows’ta çalıştırma

1. ZIP dosyasına sağ tıkla, **Tümünü ayıkla** seçeneğiyle bir klasöre çıkar ve içindeki `SmartJunction` klasörünü aç.
2. Bilgisayarında 64 bit Python 3.12 kuruluysa bu adımı geç. Kurulum gerekiyorsa [Python 3.12.10 indirme sayfası](https://www.python.org/downloads/release/python-31210/) üzerinden **Windows installer (64-bit)** seçeneğini indir. Kurulumda **Add python.exe to PATH** kutusunu işaretle.
3. `launch_panel.cmd` dosyasına çift tıkla. İlk açılışta Python paketleri internetten indirilir. Bu adım bağlantı hızına göre birkaç dakika sürebilir. Kurulum tamamlanınca panel tarayıcıda açılır.

Tarayıcı otomatik açılmazsa komut penceresinde **Panel hazır** yazısını gördüğünde [SmartJunction panelini aç](http://127.0.0.1:8765). Paneli kullanırken komut penceresini açık tut. Kapatmak için o pencerede `Ctrl+C` tuşlarına bas.

Next.js arayüzü pakete derlenmiş olarak eklendi. Paneli çalıştırmak için Python yeterli. Model bilgisayarının işlemcisini kullanır ve video yerel olarak işlenir.

## Arayüzü örnek videoyla deneme

1. Paneldeki video seçim alanına tıkla ve `panel/data/sunum-klibi.mp4` dosyasını seç.
2. **Sayım bölgesi** listesinden **Sağ alt köşe hariç** seçeneğini seç. Kendi videonda **Tüm görüntü** ile de deneyebilirsin.
3. **Analiz et** düğmesine bas. Panel videonun her saniyesinden üç kareyi işler. Araç kutuları, sayım grafiği ve yeşil süre önerisi sonuçlar geldikçe güncellenir. İşlem süresi bilgisayara ve videonun uzunluğuna göre değişir.
4. Örnek klipte analiz 75 kare işler. Trafik azaldıkça yoğunluk **Orta** seviyeden **Düşük** seviyeye, öneri de **40 saniyeden 20 saniyeye** iner.

Öneri, seçili kamera görüntüsündeki araç yoğunluğu için hesaplanır. Düşük, orta ve yüksek yoğunluğa sırasıyla 20, 40 ve 60 saniye atanır.

## Kaynak kodunu inceleme

- `frontend/app/` altında Next.js arayüzü bulunur.
- `serve_panel.py` yerel paneli açar ve video analizini arayüze aktarır.
- `live_analysis.py` kareleri işler ve `best-ft.pt` modelini kullanır.

Arayüzü düzenlemek istersen Python sunucusu açıkken ayrı bir terminalde `frontend` klasörüne geç, Node.js 24 ile `npm ci` ve `npm run dev` komutlarını çalıştır. Geliştirme arayüzünü [yerel Next.js adresinden aç](http://127.0.0.1:3000). Paylaşım paketindeki derlemeyi güncellemek için `npm run build` komutunu çalıştır.
