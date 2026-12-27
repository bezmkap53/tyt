# TYT / AYT Sonuç ve Analiz Portalı

Supabase ve Vercel/GitHub Pages uyumlu, modüler ES Modules yapısına ayrılmış eğitim portalı.

## Klasör Yapısı
```
index.html
css/portal.css
js/config.js      # Supabase istemci, sabitler ve ders/puan ayarları
js/state.js       # Uygulama genel durumu (state)
js/utils.js       # Yardımcı fonksiyonlar (tarih, puan, oturum, tema)
js/auth.js        # Giriş/çıkış ve rol arayüzü yönetimi
js/app.js         # Eğitim yılı, sınav, cevap anahtarı, kullanıcı ve sonuç yönetimi
js/analysis.js    # Filtreleme, ders ortalamaları, ilçe/okul/öğrenci sıralaması
js/reportCard.js  # Öğrenci karnesi yazdırma şablonu
js/main.js        # Uygulama başlatıcı ve sekme/olay yönlendirme
```

## GitHub'a Yükleme
1. ZIP dosyasını açın.
2. Tüm dosya ve klasörleri (`index.html`, `css/`, `js/`, `README.md`) GitHub deponuzun ana dizinine yükleyin.
3. Vercel veya GitHub Pages üzerinden doğrudan yayınlayabilirsiniz.
