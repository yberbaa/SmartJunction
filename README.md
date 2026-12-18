# SmartJunction: YOLOv8 ile Trafik Yoğunluğu Analizi

Trafik görüntülerinden araç türlerini (otomobil, kamyon, minibüs, otobüs) tespit eden ve kavşak yoğunluğunu hesaplayan derin öğrenme projesi.

## Neler yapıldı
- YOLOv8 modeli fine-tuning ile eğitildi (mAP50: 0.141 → 0.745)
- Veri seti video dizilerine göre eğitim/doğrulama/test olarak dengeli bölündü, hatalı etiketler temizlendi
- ByteTrack ile araç takibi yapıldı
- Kare bazında trafik yoğunluğu (düşük/orta/yüksek) hesaplandı

## Sonuçlar
| Metrik | Değer |
|---|---|
| Precision | 0.839 |
| Recall | 0.79 |
| mAP50 | 0.745 |
| mAP50-95 | 0.323 |
| Çıkarım hızı | ~22 ms/görüntü (Tesla T4) |

## Teknolojiler
Python, PyTorch, Ultralytics YOLOv8, OpenCV, ByteTrack, Google Colab

## Veri setleri
- Eğitim: [Hugging Face - traffic-vehicle-detection](https://huggingface.co/datasets/thundarstrom/traffic-vehicle-detection)
- Test videosu: [Kaggle - Real-time Traffic Video Dataset](https://www.kaggle.com/datasets/unidpro/real-time-traffic-video-dataset)

## Çalıştırma
`SmartJunction_Project.ipynb` dosyasını Google Colab'da (GPU açık) sırayla çalıştırın.
