# AetherAR Haftalık Otonom Geliştirme Takvimi

Bu takvim, oyunu kullanıcıya sormadan her gün otonom olarak bir adım ileri taşımak üzere hazırlanmıştır.
Her gün ilgili görev tamamlandığında durum `[x]` olarak güncellenir.

- [x] **Gün 1 (13 Kasım) — Taktik Güçlendirme Paketleri (Power-Up Drops) & 2x Hasar Modu**
  - Düşman imhalarında (ağır/titan %100, diğerleri %35 şans) ve sokak yürüyüşünde havada süzülen 3D güçlendirme çekirdekleri (`shield`, `energy`, `overcharge`).
  - Oyuncu çekirdeğe ateş ederek uzaktan veya yürüyerek yaklaşıp toplayabilir (`+25% Kalkan`, `+45% Enerji`, `10 sn 2x Hasar`).
  - `ARAudioSynth.playPowerUp()`, `CombatEffectManager` toplama parlaması/şok dalgası ve HUD üzerinde aktif `2X HASAR` sayacı.

- [ ] **Gün 2 (14 Kasım) — Boss Dalga Sistemi & "Aegis Mothership" Boss Düşmanı**
  - Her 3. dalgada özel boss uyarısı ve çok parçalı dönen kalkan plakalarına sahip `drone_mothership` 3D boss modeli.
  - Çoklu plazma yaylımı + keşif dronu çağırma fazları ve üst HUD'da özel Boss Zırh/Can barı.

- [ ] **Gün 3 (15 Kasım) — Sokak İçi Dinamik Geo-Görev (Street Mission) Sistemi**
  - `ARWalkingRadarMap` ve `GoogleStreetViewLayer` ile entegre canlı sokak görevleri ("Yarık Mühürle", "Sinyal Düğümüne Ulaş", "Bölgeyi Savun").
  - Tamamlanan sokak görevlerinden ekstra skor çarpanı, ücretsiz taret ve kalkan yenilemesi.

- [ ] **Gün 4 (16 Kasım) — 3. Silah (Kriyo-Dağıtıcı) & Dalga Arası Taktik Yükseltme (Perk) Seçimi**
  - Düşmanları yavaşlatan ve yakın mesafede çoklu şarapnel atan 3. silah (`cryo` / `3`).
  - Dalga geçişlerinde otomatik sunulan 3 taktik yükseltme seçeneği (Delici Işın, Hızlı Soğuma, Güçlendirilmiş Taret, Geniş EMP).

- [ ] **Gün 5 (17 Kasım) — Dinamik Web Audio Tehdit Müziği & Mobil Ergonomi İyileştirmeleri**
  - Dalga yoğunluğuna ve Aşırı Yük durumuna göre tepki veren prosedürel synth bas/ritim katmanı (`ARAudioSynth`).
  - Mobil dokunmatik cihazlar için gelişmiş nişan destek hassasiyeti ve başparmak dostu kontrol yerleşimi.

- [ ] **Gün 6 (18 Kasım) — Pilot Profili, Madalyalar & Savaş İstatistikleri**
  - `localStorage` tabanlı kalıcı pilot rütbesi, isabet oranı, imha edilen düşman dağılımı ve oyun içi madalya bildirimleri.
  - Oyun sonu ve duraklatma ekranında detaylı performans özeti.

- [ ] **Gün 7 (19 Kasım) — "Zamana Karşı Baskın" Modu & Görsel/Performans Cilası**
  - 90 saniyelik yüksek tempolu "Zamana Karşı Baskın (Time Attack)" oyun modu.
  - Render/partikül optimizasyonu, dokunsal geri bildirim cilası ve haftalık sürüm kapanışı.
