# Perakende laboratuvarı

[Altı deneyi aç](https://navycoder70.github.io/retail-ai-engineering/)

Denge tek ürünün 500 mağazaya dağıtımını planlar. 104 haftalık sentetik veriden talep öğrenir. OR-Tools önce tahmini açığı, sonra dağıtılan miktarı en aza indirir. Eşit dağıtım da asgari stok ve kapasite sınırlarına uyar. 105. haftanın gerçek talebi sadece testte kullanılır. Tarayıcıdaki senaryo farklı bir açgözlü algoritmadır.

Gözcü, Atlas'ın 100 soru üzerindeki dört yöntemini karşılaştırır. FastAPI ile yerel OpenTelemetry kayıtları oluşturulabilir. Damga'nın eğitim ve ölçüm sınırları [model kartında](MODEL_CARD.md) yer alır.

Görü, seçilen fotoğrafı göndermeden hücrelerde kenar yoğunluğunu ölçer. Akış, Isolation Forest skorlarını oynatır. Terazi, anahtar sözcükle yönlendirmeyi ve tam eşleşme önbelleğini gösterir.

Yerel API için `docker compose up --build` çalıştırın. http://127.0.0.1:8000/docs adresindeki örneklerden ilerleyin. Tarayıcı arayüzü kayıtlı deneyleri kullanır. Ücretli servis, müşteri veya işveren verisi yoktur.

## Gözcü

[Paneli aç](https://navycoder70.github.io/retail-ai-engineering/gozcu/?lang=tr) · [Yerel kurulum ve API](README.md#gozcu)

**İki dakikalık inceleme**

1. Sentetik deneyde 144 örnek istek var. Son 36 istekte giriş metinleri uzuyor. Model filtresinden Swift S seçip P95 süresine ve maliyet toplamına bak.
2. Atlas testini seç. BM25 ile hibrit aramayı karşılaştır. Yalnızca başarısız kontrolleri göster ve bir işlem koduna dokun. Beklenen belgeyi ilk üç sonuçla karşılaştır.
3. Denge’de canlı API’den gelen süreleri kontrol et. Yüzdelikler en fazla 100 isteği, grafik son sekiz kaydı kapsar.
4. Kendi kayıtlarını JSON olarak yükleyebilirsin. Dosya bu sekmede işlenir. Kişisel bilgi, müşteri içeriği ve anahtar paylaşma.

Yerel kayıt servisi için proje klasöründe `docker compose up --build` çalıştır ve [yerel paneli](http://127.0.0.1:8000/gozcu/) aç. Kimlik doğrulaması olmayan bu servisi internete açma. Uyarılar ekranda görünür. Bütçe sınırı harcamayı durdurmaz. Giriş uzunluğundaki değişim tek başına model kalitesinin düştüğünü göstermez.
