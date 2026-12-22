# CLAUDE.md

Bu dosya, bu repoda çalışan Claude oturumları için proje rehberidir. Kullanıcıya görünen metinler ve açıklamalar Türkçe; kod, tablo, alan ve değişken adları İngilizce.

## Proje

**jobPlanner**: Tek kullanıcılı, tamamen local çalışan görev planlayıcı. Login, bulut ya da deploy yok; uygulama tek binary olarak `127.0.0.1:8080` üzerinde çalışır. Arayüz Türkçe, tarihler `tr-TR`, hafta pazartesi başlar.

Ekranlar:
- `/` — ana ekran, ay takvimi: her günde ilk 3 görev proje renginde etiket olarak (açıklar önce; taslak çerçeveli, biten soluk ve üstü çizili; fazlası `+N görev daha`), not ikonu. Bugünün kutusu renkli zeminli. Etiket sürüklenip başka güne bırakılınca görev o güne taşınır (geri alınabilir). Başlıkta Ay | Hafta seçici: hafta görünümünde 7 sütun, her günün tüm görevleri (başlık, durum, proje) ve `done/total`; URL `?ay=YYYY-MM` / `?hafta=PAZARTESİ`, parametre yoksa son görünüm (`localStorage` `jobplanner.calendarView`). Günün üzerine gelince çıkan `+` (ya da `N` → bugün) günün yanında hızlı ekleme kutusu açar (`AddPopover`, `QuickAdd` kullanır).
- `/gun/YYYY-MM-DD` — gün sayfası: solda menü (`Layout`), sağda içerik. Geçersiz tarih `/`'e yönlenir.
- `/onay` — tüm taslak görevler (tarihi geçmiş / bugün / yaklaşan / tarihsiz), tek tek veya "Tümünü onayla".
- `/projeler` — proje kartları (ilerleme, onay bekleyen, aktif, teslim rozeti); arşivlenenler ayrı bölümde; başlıkta "Notlara git" → `/notlar`. `/projeler/:id` — proje detayı: "Notlar (N)" → `/notlar/liste?proje=ID`, düzenle, arşivle, sil (görevler silinmez, projesiz kalır); görevler "Onay bekleyen / Aktif / Kapananlar". Başlıkta Liste | Pano seçici (`localStorage` `jobplanner.projectView`, tüm projelerde ortak).
- Pano (`TaskBoard`, proje ve gün sayfasında; seçici `TaskViewSwitch` + `useTaskView(anahtar)`, iki sayfanın seçimi ayrı): Taslak / Onaylandı / Devam ediyor / Tamamlandı sütunları; kart başka sütuna sürüklenince durumu değişir (geri alınabilir; sütun içi sıra yok), üzerine gelince sonraki adım düğmesi, tıklayınca düzenleyici pencerede (`Modal wide` + `TaskEditor`) açılır. Tamamlandı'da projede en yeni 10 kart + "N görev daha göster", günde hepsi; iptaller altta katlanır "İptal edilenler". Seçim ve görev imleci (J/K, sütun sütun) panoda da çalışır. Dokunmatikte basılı tutup sürüklenir; dar ekranda sütunlar yana kayar.
- `/sonra` — tarihsiz görevler ("Sonra"): hızlı ekleme tarih seçicisizdir (tarih yazılmazsa tarihsiz kalır), açıklar ve katlanır Kapananlar, toplu işlem. Takvim başlığındaki "Sonra (N)" düğmesi (`lg` ve üstü, `localStorage` `jobplanner.calendarLater`) yanda panel açar; oradan görev bir güne sürüklenince planlanır (geri alınabilir). Düzenleyicide "Sonraya bırak" ve toplu işlemde Taşı → "Sonraya (tarihsiz)" tarihi kaldırır.
- `/notlar` — genel bakış: proje varsa her proje için proje renginde kare (not sayısıyla; arşivli olan yalnızca notu varsa), altında başlıklar (`TopicSquares`) ve başlıksız her not küçük bir kare ("Günün notu" kareleri dahil), sıralama seçici. "Not ekle" ile eklenen notlar `memos` tablosunda (günde istenen kadar, isteğe bağlı proje, tarih = yazıldığı gün; `NoteComposer`/`MemoCard`, yeni notun taslağı `localStorage` `jobplanner.noteDraft`; düzenlenir, silinir (onaylı); gün sayfasında listelenmez); "Günün notu" günde tek (`day_notes`).
- Not başlıkları (`topics` tablosu): projenin içinde notları toplar, not `topic_id` ile bağlanır (isteğe bağlı; başlık notun projesine ait olmalı). Proje sayfasında "Başlık ekle" (`TopicDialog`) ya da not kutusunda "+ Yeni başlık…"; "Hepsini bir başlığa al" projedeki başlıksız notları yeni bir başlığa taşır. Aynı projede aynı ad (katlanmış) ikinci kez açılmaz. Başlık silinince notlar projede başlıksız kalır; proje silinince başlıkları da silinir, notlar projesiz kalır.
- `/notlar/liste` — notların tam hali alt alta (zaman çizgisi). `?proje=ID` proje: başlık kareleri + başlıksız notlar, `?proje=ID&baslik=ID` o başlığın notları (yeniden adlandır, sil), `?not=ID` / `?gun=YYYY-MM-DD` o nota kaydırır (kare ve arama sonuçları buraya gelir). Sıralama (`lib/notes.ts`): yeniden eskiye, eskiden yeniye, projeye göre (tek proje listesinde yok); seçim iki sayfada ortak, `localStorage` `jobplanner.noteSort`.
- Gün sayfası düzeni: başlıkta Liste | Pano (`localStorage` `jobplanner.dayView`), "Not ekle", "Notlara git", gün gezinme; altında tam genişlikte hafta şeridi, ilerleme, günü kapat, hızlı ekleme, Gecikenler; en altta Yapılacaklar ile Kapananlar aynı hizada yan yana (dar ekranda alt alta; biri boşsa diğeri tam genişlik) ya da pano.
- Gün notu: başlıktaki "Not ekle" düğmesi (not varsa "Günün notu" + nokta) hafta şeridinin altında not alanını açar/kapatır; varsayılan kapalı, `#gunun-notu` bağlantısı açık ve yazmaya hazır getirir. Otomatik kaydedilir, boş not silinir; notu olan günler takvimde ikonla işaretlenir.
- `/ara?q=` — görev, proje ve notlarda arama (komut paletindeki "tüm sonuçlar"dan açılır). Türkçe harf ve aksan duyarsız (Go'da `store.Fold`, frontend'de `lib/search.ts` aynı katlamayı yapar); tüm kelimeler eşleşmeli.
- `/yedek` — yedekler: son yedek, otomatik yedek bilgisi, klasör, yedek listesi (indir, "Bu yedeğe dön"), "Şimdi yedekle", JSON ve CSV dışa aktarma. Yedeğe dönmek (`backup.Restore`): yedek klasörde geçici kopyaya alınır ve `db.Open` ile güncel şemaya yükseltilir (bilinmeyen migration = daha yeni sürüm → 409), sonra mevcut halin yedeği alınır, ardından tek işlemde tüm tablolar (schema_migrations hariç, ortak sütunlar) ve `sqlite_sequence` değiştirilir. Bildirimdeki "Geri al" o güvenlik yedeğine döner (15 sn); arayüz tüm sorguları yeniler. CSV: `;` ayraçlı, BOM'lu UTF-8, Türkçe başlık/durum.
- `/haftalik?hafta=PAZARTESİ` — haftalık değerlendirme (`ReviewPage`); parametresiz pazartesi geçen haftayı, diğer günler bu haftayı açar, ileri haftalara gidilmez. Kutular: tamamlanan (+ eklenen), plana uyum (haftaya planlanan / biteni; hafta başladıktan sonra haftanın dışına ertelenenler de planda sayılır, `postponements` tablosu), biten süre / planlanan süre, açık kalan. "Açık kalanlar" (haftanın son gününe kadar planlı açık görevler; seçim + "Hepsini pazartesiye taşı" → incelenen haftadan sonraki, ama geçmişte kalmayan pazartesi), "Sık ertelenenler" (≥2), tamamlananlar gün gün; yanda planlanan haftanın günleri (görev sayısı, süre, kapasite aşımı kırmızı) ve projelerde bu hafta tamamlananlar + ilerleme.
- `/istatistik` — sayı kutuları (bu hafta tamamlanan, açık, onay bekleyen, tarihi geçmiş), son 30 günde tamamlananlar grafiği, durum dağılımı, proje ilerlemeleri.
- Gün sayfasının üstünde hafta şeridi (`WeekStrip`, Pzt–Paz, gün başına `done/total`). Bugünün sayfasında "Gecikenler": önceki günlerden açık kalan görevler + "Hepsini bugüne taşı".
- Hızlı ekleme yazılan kelimeleri anlar (`lib/quickParse.ts`): `bugün`, `yarın`, `öbür gün`, gün adları, `15.01`, `15 ocak` → tarih; `14:00`, `saat 9`, `saat 9:30` → saat; `30dk`, `2sa`, `1,5 saat`, `45 dakika` → süre; `#proje` → proje; `@etiket` → etiket (birden çok; yazılırken var olanlar önerilir); `!yüksek`/`!orta`/`!düşük` (`!3/!2/!1`) → öncelik; `+şablon` → görev şablondan eklenir (adın başı yeter, boşluksuz; yazılırken eşleşen şablonlar öneri olarak çıkar; kalan metin başlığa eklenir: "Fatura kes – ACME", yazılan tarih/saat/proje/öncelik şablonunkini ezer). Algılananlar altta etiket olarak görünür, × ile yok sayılır.
- Tekrarlayan görevler: düzenleyicide "Tekrar" (`RepeatField`): görevin gününe göre hazır seçenekler (her gün, hafta içi, her pazartesi, 2 haftada bir, ayın 21. günü, ayın 3./son pazartesisi, her yıl) ve "Özel…": her N gün/hafta/ay/yıl, haftada seçilen günler, ayda ayın günü ya da haftanın günü (1–4. ya da son). Kural `freq` + `interval` + `weekdays` (ISO 1–7, boşsa ilk günün günü) + `month_week` (1–4, -1 = son; NULL = ayın günü); haftalar ilk haftanın pazartesisinden, aylar ilk aydan sayılır, 31 kısa aylarda son güne düşer. Metne çeviren `describeRule` (`lib/tasks.ts`), tekrar `store.occurs`. Kural `recurrences` tablosunda, örnekler `tasks.recurrence_id` ile bağlı; GET `/api/tasks`, `/api/calendar`, `/api/stats` önce `GenerateRecurring` ile bugünden itibaren 28 gün (ya da istenen `to`/`date`, en fazla 366 gün) ileriye kadar örnek üretir. Örnekler onaylı gelir, günün sonuna eklenir; geçmiş günler için üretilmez, silinen örnek geri gelmez. Değiştirmek/durdurmak o görevden sonraki başlanmamış (taslak/onaylı) örnekleri siler; kullanıcının değiştirdikleri (metin, alt adım, erteleme…) çöp kutusuna gider. Başlanmış ya da kapanmış örneğin gününe ikincisi üretilmez.
- Alt adımlar: düzenleyicide kontrol listesi (`SubtaskList`; ekle Enter, metne tıkla düzenle, işaretle, sil). `subtasks` tablosu (görev silinince silinir); görev JSON'u `subtasks_done/subtasks_total` taşır, satırda ve hafta görünümünde `2/4`. Tekrarlayan görevin örneklerine alt adımlar kopyalanmaz.
- Günü kapat (`DayClose`): bugünün sayfasında 17:00'den sonra, geçmiş günde her zaman, açık görev varsa öneri bandı; bant kapatılırsa (`localStorage` `jobplanner.dayClosed.GÜN`) yerine küçük "Günü kapat" düğmesi. Pencerede özet + açık görevler seçilir, bugününkiler yarına, geçmiş günün görevleri bugüne taşınır (geri alınabilir).
- Kutlama (`Celebration`): günün son açık görevi o sayfada tamamlanınca birkaç saniye "Günü tamamladın" bandı ve konfeti (hareketi azalt tercihinde konfeti yok); ilerleme %100'de "Hepsi tamamlandı ✓".
- Teslim tarihi: projede isteğe bağlı `due_date` (proje penceresinde). `DueBadge` kartta ve proje sayfasında "Teslim 24 Ara · 3 gün kaldı" (`lib/projects.ts` `dueInfo`: 7 gün kala amber, bugün/geçince kırmızı, görevlerin hepsi bitince yeşil). Takvimde teslim günü proje renginde bayrak (`DueFlags`); bugünün sayfasında `DueSoon` şeridi: 7 gün içinde teslimi olan ya da gecikmiş, açık işi kalan aktif projeler.
- Toplu işlem (`Selection.tsx`): gün, proje ve onay sayfalarında `SelectionProvider` (sayfadaki görev id'leri sırayla). Liste başlığındaki "Seç" ya da satırda ⌘/Ctrl+tık seçim kipini açar (Shift+tık aralık seçer); satırlarda kare kutu, altta `BulkBar`: Tümü, Tamamla, Onayla (taslak varsa), Taşı (bugün/yarın/tarih), Proje, Öncelik, Sil. Hepsi tek geri alınabilir bildirimle; işlemden sonra ya da Esc ile seçim kapanır. Çubuk açıkken bildirimler (`.toaster`) yukarı kayar.
- Saat ve süre: görevde isteğe bağlı `plan_time` (`HH:MM`, yalnızca tarihli görevde anlamlı) ve `estimate_minutes` (1–1440). Düzenleyicide "Saat" ve "Süre" (`lib/time.ts` `ESTIMATES`); satırda, takvim etiketinde ve hafta görünümünde gösterilir (takvimde kısa biçim `formatHours`: "1,5 sa"). Gün sayfasında `DayLoad`: açık görevlerin toplam süresi, günlük kapasite seçici (`localStorage` `jobplanner.dayCapacity`, varsayılan 8 sa), aşınca kırmızı uyarı; hafta görünümünde gün başlığında toplam. Tekrar kuralı saat ve süreyi örneklere taşır.
- Hatırlatıcı (`Reminders`, `main.tsx`'te tek): bugünün açık saatli görevleri dakikada bir yenilenir, 20 sn'de bir bakılır; saat gelince (10 dk tolerans) 30 sn'lik bildirim, izin varsa ve sekme arka plandaysa masaüstü bildirimi. Her görev/gün/saat bir kez (`localStorage` `jobplanner.reminded`). Bugünün sayfasında saatli görev varsa ve izin sorulmadıysa "Saat gelince bildir" düğmesi (`lib/reminders.ts`). Uygulama açık değilken hatırlatma yok.
- Öncelik: açık görev satırında Orta (amber) ve Yüksek (kırmızı) için sol çizgi (`PRIORITY_BAR`).
- Ertelenme: açık görev daha ileri bir güne ya da Sonraya (tarihsiz) taşınınca `postpone_count` artar (store `UpdateTask`; öne almak, tarihsiz görevi planlamak ya da kapalı görevi taşımak saymaz). Satırda 2'den itibaren "N kez ertelendi", 4'ten itibaren amber (`POSTPONE_SHOW/WARN`, `lib/tasks.ts`). Tarih değiştiren geri alma sayacı da eski değerine döndürür (`useUpdateWithUndo`, PATCH `postpone_count`).
- Şablonlar (`/sablonlar`, `TemplatesPage`, `TemplateDialog`): hazır görev (başlık, açıklama, proje, öncelik, saat, süre) + alt adım başlıkları (`templates.subtasks` JSON). Kartta "Bugüne ekle" / Sonraya ekle, düzenle, sil (onaylı; eklenmiş görevler kalır). Görev düzenleyicisinde "Şablon olarak kaydet" (editördeki başlık/açıklama + alt adımlar). Hızlı eklemede ve komut paletinde `+ad`; palette şablonlar ayrıca listelenir (Enter → bugüne). Şablondan gelen görev taslaktır; şablonun projesi silinince şablon projesiz kalır.
- Etiketler: görevde en fazla 10 etiket (`task_tags` tablosu; `store.NormalizeTag` = `lib/tags.ts` `normalizeTag`: baştaki @/# atılır, Türkçe küçük harf, boşluk `-`, yalnızca harf/rakam/`-_.`, en çok 32). Hızlı eklemede ve palette `@ad`, düzenleyicide ve şablon penceresinde `TagInput`, toplu işlemde "Etiket" (hepsinde varsa kaldırır, yoksa ekler; tek geri alma). Satırdaki `@ad` → `/etiketler/:tag` (açık ve kapanan görevler; oradaki hızlı ekleme etiketi ekler). `/etiketler`: sayaçlar, "Yeni etiket" (`tags` tablosu: oradan oluşturulan etiket hiçbir görevde olmasa da listede kalır; yalnızca göreve yazılan etiket son görevle birlikte listeden düşer), yeniden adlandır (var olan ada çevirmek birleştirir), kaldır (onaylı, görevler kalır); görev, tekrar kuralı ve şablonlarda birden uygulanır. Tekrar örnekleri, şablondan eklenen ve çöpten geri gelen görev etiketleri taşır; arama `@ad` ile bulur, CSV'de "Etiketler" sütunu.
- Çöp kutusu (`/cop`): silinen görev, alt adımlarıyla birlikte `trash` tablosuna JSON anlık görüntü olarak taşınır ve `tasks`'tan çıkar (diğer sorgular onu hiç görmez). 30 gün (`store.TrashDays`) saklanır; süresi dolanlar silme ve listeleme sırasında temizlenir. "Geri getir" aynı id, gün, sıra ve alt adımlarla geri koyar (arada silinen proje/tekrar kuralı boş kalır); tek tek ya da tümü kalıcı silinir (onaylı).
- Geri al: tamamla, iptal, onayla (tek ve "Tümünü onayla"), taşı, sil ve proje arşivle işlemleri alttaki bildirimden 5 sn içinde geri alınabilir (`lib/toast.ts`, `Toaster`). Silme ertelenir: görev hemen gizlenir, sunucudan bildirim kapanınca (ya da sayfa kapanırken) çöp kutusuna taşınır.
- Bildirimler (`toast`, isteğe bağlı `undo` ve `action: {label, onClick}` düğmesi, örn. "Aç"/"Şablonlar"): proje oluştur/güncelle/sil ve aramadan görev ekleme kısa bildirim gösterir. Başarısız her değişiklik `main.tsx`'teki `MutationCache.onError` ile "Kaydedilemedi: …" bildirimi verir; hatayı kendisi gösteren mutation'lar `meta: { showsOwnError: true }` taşır (hızlı ekleme, not, proje formu, yedek, tekrar).
- Boş durumlar (`EmptyState`): küçük çizim (görev kartı + ikon rozeti; `tone="success"` yeşil) + başlık + açıklama + eylem düğmesi. Gün sayfasında bugün / ileri / geçmiş gün için farklı metin; aramada sonuç yoksa aranan metni bugüne görev olarak ekleme düğmesi; notlar boşsa `/gun/BUGÜN#gunun-notu` (not alanına odaklanır).
- Gün sayfasında açık görevler sürükle-bırak ile sıralanır (tutamaç satırın solunda, üzerine gelince görünür; klavyeyle Boşluk + ↑/↓).
- Sol menü (`Layout`) tüm iç sayfalarda ortak: Ara, Takvim, Günün planı, Sonra (açık tarihsiz sayısı), Onay bekleyenler (sayaçlı), Notlar, Etiketler, Şablonlar, Haftalık değerlendirme, İstatistikler, Yedekler, Çöp kutusu, Projeler + aktif proje listesi. Takvim başlığında da Onay bekleyenler ve Projeler bağlantısı var.
- Dar ekran: menü üstteki düğmeyle daraltılır (yalnızca ikonlar, `localStorage` `jobplanner.sidebarCollapsed`); `md` (768 px) altında menü gizlenir, üstte menü düğmeli çubuk çıkar ve menü soldan çekmece olarak açılır (bağlantıya basınca ya da Esc ile kapanır). Layout `--sidebar-w` CSS değişkenini verir (toplu işlem çubuğu buna göre ortalanır). Takvimde `sm` altında etiketler yerine renkli noktalar, hafta görünümü `md` altında günleri alt alta dizer; toplu işlem çubuğunda `sm` altında yalnızca ikonlar.
- Gün sayfasında görevler: hızlı ekleme (Enter), satırda tıklanabilir durum etiketi (`StatusMenu`, tüm durumlardan seçilir) + tek tıkla sonraki adım (Onayla → Başla → Tamamla), daire ile tamamla/geri al, satıra tıklayınca satır içi düzenleyici (başlık, açıklama, durum, öncelik, tarih, yarına taşı, iptal, sil). Tamamlanan/iptal edilenler "Kapananlar" bölümünde.
- Klavye: takvimde ← → ay/hafta, `A`/`H` ay/hafta görünümü, `N` bugüne hızlı ekleme, gün sayfasında ← → gün, `N` yeni görev kutusu; ikisinde de `T` bugüne gider. Kısayollar input/textarea/select içindeyken ve açık bir dialog varken çalışmaz (`lib/palette.ts` `isTypingTarget`).
- Komut paleti (`CommandPalette`, `main.tsx`'te tek; `⌘K`/`Ctrl+K` her yerden, `/` yazı alanı dışından): boşken sayfalar (Git), eylemler (bugüne görev ekle, yeni proje, tema, şimdi yedekle, kısayollar) ve aktif projeler; yazınca bunlar katlanmış metinle süzülür, `/api/search`'ten görevler (6) ve notlar (3), tek başına tarih ("yarın", "15 ocak") → o güne git, metin hızlı ekleme gibi okunup "Görev ekle" (tarih yoksa bugün) ve "tüm sonuçlar". ↑↓/Ctrl+N/P, Enter. Palet kapandıktan sonra biten ekleme `mutateAsync` sözüyle beklenir (bileşen gidince `mutate` geri çağrıları çalışmaz). Görev sonucu `taskHref` → `/gun/GÜN?gorev=ID` ya da `/sonra?gorev=ID`; sayfa (`useOpenTaskFromUrl`) satırı açar, imleci koyar, parametreyi siler. `?` kısayol listesini açar (`ShortcutsHelp`); açık olan katman `lib/palette.ts`'te (`openOverlay`).
- Görev imleci (`TaskCursor.tsx`): gün, Sonra, onay ve proje sayfalarında `TaskCursorProvider`; satırlar `data-task-row` taşır, `J`/`K` DOM sırasıyla gezer (satır listeden çıkınca kaldığı yerden devam), satıra tıklamak da imleci oraya koyar, `Esc` bırakır. İmlecin olduğu satır ya da pano kartı tuşları kendisi karşılar (`useTaskRow`): `Enter`/`O` aç-kapat, `X`/Boşluk tamamla-geri al, `A` sonraki adım, `Y` yarına (gelecekteki görevde sonraki güne, tarihsizde bugüne), `S` Sonraya, `0`–`3` öncelik, `Del`/`Backspace` sil (geri alınabilir).
- Yapıştırma (`lib/paste.ts` `pasteFormatted`; günün notu, eklenen not, görev açıklaması): panodaki HTML'de yapı varsa (tablo, başlık, liste, kalın, bağlantı…) Markdown'a çevrilir, sekmeli düz metin tabloya döner; gerisi ve ⇧⌘V tarayıcının düz yapıştırmasıdır. Tablo varken düzenleme kutusunun altında önizleme çıkar.
- Markdown (`lib/markdown.tsx`, bağımlılık yok, doğrudan React öğesi üretir; HTML yorumlanmaz, yalnızca http(s)/mailto bağlantıları tıklanır, yeni sekmede): `#`–`###` başlık, `-`/`*`/`1.` liste, `- [ ]`/`- [x]` onay listesi, `>` alıntı, `|` tablo, girintili liste, ``` kod, `---`, satır içi kalın/italik/üstü çizili/kod/bağlantı ve çıplak URL. `MarkdownField`: içerik varken işlenmiş görünüm, tıklayınca (bağlantı/kutu dışında) metin kutusu, Esc/odak kaybı görünüme döner; kutular görünümde işaretlenir (`toggleChecklistLine`, sahibin otomatik kaydıyla saklanır). Günün notu ve görev açıklamasında kullanılır; satırdaki açıklama önizlemesi `plainText`; notlar sayfası işlenmiş gösterir (bağlantılar düz, uzun not solar). Stiller `index.css` `.md`.

Veri modeli: görev bir **güne** (`plan_date`, NULL = tarihsiz) ve isteğe bağlı bir **projeye** (`project_id`) bağlıdır. Proje: ad, açıklama, renk (`#rrggbb`), `archived`. Durumlar: `draft → approved → in_progress → done` (+ `cancelled`). `approved_at` draft'tan çıkınca, `completed_at` done olunca store tarafından otomatik set edilir; geri dönünce temizlenir. Öncelik 0–3 (Yok/Düşük/Orta/Yüksek).

## Yol haritası

1. ✅ İskelet + takvim ana ekranı + gün sayfası iskeleti
2. ✅ Gün sayfasında görevler: ekle, düzenle, sil, durum değiştir
3. ✅ Projeler ve onay akışı
4. ✅ Notlar, sürükle-bırak sıralama, arama, istatistikler

## Komutlar (repo kökünden)

| Komut | İş |
|---|---|
| `make install` | `frontend/` bağımlılıklarını kurar |
| `make dev` | Go API `:8080` + Vite `:5173` (proxy `/api` → `:8080`). Geliştirmede http://localhost:5173 |
| `make build` | Frontend'i `backend/internal/web/dist`'e derler, ardından `bin/jobplanner` |
| `make run` | `build` + binary'yi başlatır (http://127.0.0.1:8080) |
| `make app` | `build` + `bin/jobPlanner.app` (Mac uygulaması, `swiftc` gerekir) |
| `make install-app` | `app` + `~/Applications/jobPlanner.app`'e kurar/günceller (uygulama kapalı olmalı) |
| `make check` | `go vet` + `go test` + `go build` + frontend build (tip kontrolü dahil) |

Go Homebrew ile kurulu: `/opt/homebrew/bin/go` (Makefile PATH'e ekler). Veritabanı varsayılan olarak repo kökünde `jobplanner.db`, yedekleri `backups/` klasöründe (ikisi de gitignore'da).

## Mac uygulaması (`macos/`)

Kullanıcının günlük kullandığı hali `~/Applications/jobPlanner.app`'tir; **gerçek verisi** `~/Library/Application Support/jobPlanner/` altında (`jobplanner.db`, `backups/`). Repo kökündeki `jobplanner.db` yalnızca geliştirme kopyasıdır; ikisi eşitlenmez. Kurulum veriyi yalnızca ilk seferde kopyalar, sonraki kurulumlar veriye dokunmaz.

- `main.swift`: tek pencere (WKWebView) + Go sunucusu çocuk süreç (`Contents/MacOS/jobplanner-server -with-parent`, port 48620, doluysa sonraki 4). Pencere kapanınca her şey kapanır: odak bırakılır, `pagehide` ile bekleyen silmeler gönderilir, süren istekler beklenir, sonra sunucu durur. `-with-parent`: dinlemeye başlayınca stdout'a `ready` yazar, stdin kapanınca (uygulama çökse de) düzgün kapanır.
- macOS'un akıllı tire ve tırnak dönüştürmesi kapalıdır (`---` uzun tireye dönüp tabloyu bozmasın); Markdown tablo çizgisi yine de `—`/`–` kabul eder.
- Dış bağlantılar varsayılan tarayıcıda açılır, indirmeler kayıt penceresi sorar. Masaüstü bildirimi yok (`window.Notification` silinir), hatırlatmalar uygulama içi bildirimdir.
- Günlük: `~/Library/Logs/jobPlanner.log`. Deneme için `JOBPLANNER_DB` ve `JOBPLANNER_PORT` ortam değişkenleri. `icon.swift` simgeyi çizer, `install.sh` kurar.

## Mimari

```
backend/  (Go modülü: jobplanner, SQLite: modernc.org/sqlite — cgo yok)
  cmd/jobplanner/main.go     flag'ler: -addr (JOBPLANNER_ADDR), -db (JOBPLANNER_DB), -backup-dir (JOBPLANNER_BACKUP_DIR; varsayılan db'nin yanında backups/), -backup-keep (14), -with-parent (Mac uygulaması)
  internal/backup/           VACUUM INTO ile tutarlı yedek; restore.go yedeğe dönme; açılışta ve saatte bir kontrol, son yedek 24 saatten eskiyse yenisi; en yeni N tutulur
  internal/db/               SQLite açma + gömülü migration'lar (migrations/NNN_*.sql, schema_migrations tablosu)
  internal/store/            tüm SQL; ValidationError → 400, ErrNotFound → 404
  internal/api/              net/http, Go 1.22+ desenleri ("GET /api/calendar")
  internal/web/              //go:embed all:dist; SPA fallback. dist/.gitkeep commit'lidir, go build onsuz derlenmez
frontend/ (Vite + React 19 + TS + Tailwind v4 + TanStack Query + react-router)
  src/lib/dates.ts           local YYYY-MM-DD yardımcıları (toISOString KULLANMA: UTC'ye çevirip günü kaydırır)
  src/lib/api.ts             tipler + fetch istemcisi
  src/lib/hooks.ts           TanStack Query hook'ları + query key'leri (qk). Görev listeleri ['tasks', filtre] ile cache'lenir;
                             güncelleme/silme tüm açık listelere optimistic uygulanır ve filtreye uymayan görev listeden düşer
  src/lib/tasks.ts           durum/öncelik etiketleri, renkler, NEXT_STEP akışı
  src/pages/                 CalendarPage, DayPage, LaterPage, ReviewPage, TagsPage, TagPage, TemplatesPage, TrashPage, BackupPage, ApprovalPage, ProjectsPage, ProjectPage, NotesPage, SearchPage, StatsPage
  src/components/ui.tsx      ortak UI parçaları: cn, Button/IconButton (buttonClass), fieldClass/labelClass, Page, PageHeader,
                             Card, EmptyState, Spinner, ProgressBar, Kbd, ViewSwitch (Ay | Hafta, Liste | Pano), Columns (geniş sayfada ana + yan sütun; gün ve proje sayfasında Kapananlar yanda, `Page split`) — yeni sayfa/bileşen bunları kullanır
  src/components/Layout.tsx  sol menü + içerik düzeni; Logo.tsx uygulama logosu
  src/components/TaskItem.tsx    görev satırı + satır içi düzenleyici; context ('day'|'project'|'approval') hangi etiketlerin gösterileceğini belirler
  src/components/TaskBoard.tsx   projenin panosu (kanban); useTaskRow.ts satır ve kartın ortak işlemleri + tuşları, TaskMeta (TaskItem.tsx) ortak ayrıntı satırı
  src/components/TaskSection.tsx başlıklı görev listesi; QuickAdd.tsx (date/projectId verilmezse seçici gösterir); DayTasks, Progress
  src/components/Modal.tsx       native <dialog> + ConfirmModal; ProjectDialog.tsx proje oluştur/düzenle
  src/components/SortableTaskItem.tsx  @dnd-kit ile sürüklenebilir satır (TaskSection'a onReorder verilince)
                             Takvimde günler arası sürükleme CalendarPage'de (useDraggable/useDroppable, pointerWithin). dnd-kit
                             bırakmadan sonraki tıklamanın yayılmasını durdurur ama varsayılanını değil: window capture dinleyicisi engeller
  src/components/DayNote.tsx, CompletedChart.tsx, Highlight.tsx, GlobalShortcuts.tsx (⌘K, /, ?), CommandPalette.tsx, TaskCursor.tsx, MarkdownField.tsx, RepeatField.tsx, TemplateDialog.tsx, TagInput.tsx
```

API:
- `GET /api/health`
- `GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` → `[{date,total,done}]` (iptal edilenler sayılmaz, boş günler dönmez)
- `GET /api/tasks?date=&from=&to=&overdue=&project_id=&status=&undated=1&tag=` → en az bir filtre zorunlu (`undated` = `plan_date IS NULL`) (`from`/`to` birlikte, plan_date aralığı; `overdue=GÜN` o günden önce planlanmış açık görevler); sıralama: tarihliler gün sırasıyla, sonra tarihsizler
- `POST /api/tasks` `{title, plan_date, project_id?, description?, status?, priority?, plan_time?, estimate_minutes?, tags?}` → 201
- `GET|PATCH|DELETE /api/tasks/{id}` — PATCH kısmi: `project_id, title, description, status, priority, plan_date, plan_time, estimate_minutes, postpone_count, tags` (`null` temizler; `postpone_count` verilmezse ileri taşıma kendisi sayar); bilinmeyen alan 400
- `PUT /api/tasks/{id}/repeat` `{repeat: "daily"|"weekdays"|"weekly"|"monthly"|null, interval?: 1–99, weekdays?: [1–7], month_week?: 1–4|-1|null}` → görev; tarihsiz görev tekrarlanamaz. Görev JSON'u `recurrence_id, repeat, repeat_start, repeat_interval, repeat_weekdays, repeat_month_week` taşır
- `GET /api/tags` → `[{tag,total,open}]`, `POST /api/tags` `{name}` (var olan ad o etiketi döner), `PATCH /api/tags/{tag}` `{name}` (yeniden adlandır/birleştir), `DELETE /api/tags/{tag}` → `{changed}`. Şablonlar `tags` taşır; `apply` `tags?` şablonunkine eklenir
- `GET|POST /api/templates`, `PUT|DELETE /api/templates/{id}` (`{name, title, description, project_id, priority, plan_time, estimate_minutes, subtasks: [başlık]}`; ad boşsa başlık), `POST /api/templates/{id}/apply` `{plan_date, title?, project_id?, priority?, plan_time?, estimate_minutes?}` → yeni görev (201, alt adımlarıyla; tarihsizde saat düşer), `POST /api/tasks/{id}/template` `{name?}` → görevden şablon
- `GET|POST /api/tasks/{id}/subtasks` `{title}`, `PATCH /api/subtasks/{id}` `{title?, done?}`, `DELETE /api/subtasks/{id}`
- `PUT /api/tasks/order` `{date, ids}` → o günün sırası (listelenmeyenler sonra gelir). Gün listesi en yeni görev üstte olacak şekilde sıralıdır: yeni görev ve başka güne taşınan görev günün en üstüne eklenir (`firstSortOrder`).
- `GET /api/trash` → `{days, items:[{id, deleted_at, task}]}` (yeni silinen önce), `POST /api/trash/{id}/restore` → görev, `DELETE /api/trash/{id}`, `DELETE /api/trash` (boşalt) → `{deleted}`
- `GET /api/notes`, `GET|PUT /api/notes/{date}` `{body}` (boş body notu siler). Takvim özeti `has_note` da döner.
- `GET|POST /api/topics` `{project_id, name}` (var olan ad o başlığı döner), `PATCH /api/topics/{id}` `{name}`, `DELETE /api/topics/{id}`
- `GET|POST /api/memos` `{date, project_id?, topic_id?, body}`, `PUT /api/memos/{id}` `{project_id, topic_id, body}` (tarih değişmez), `DELETE /api/memos/{id}`. Takvimin `has_note`'u, arama (`memos`) ve JSON dışa aktarma bunları da içerir; proje silinince not projesiz kalır
- `GET /api/backups` → `{dir, keep, backups:[{name,size,created_at}]}` (yeniden eskiye), `POST /api/backups` şimdi yedek alır, `GET /api/backups/{name}` dosyayı indirir (yalnızca `jobplanner-YYYY-MM-DD-HHMMSS.db` adları)
- `POST /api/backups/{name}/restore` → `{restored, safety}` (safety: dönmeden önce alınan yedek); bilinmeyen ad 404, daha yeni sürüm yedeği 409
- `GET /api/export.csv` → tüm görevler CSV
- `GET /api/review?from=&to=` → `{completed, open, postponed, planned_count, planned_done, planned_minutes, done_minutes, created, projects:[{project_id, done}]}` (tamamlanma günü `date(completed_at,'localtime')`)
- `GET /api/export` → tüm proje, görev, alt adım, not, tekrar kuralı ve şablonlar JSON olarak (indirme)
- `GET /api/search?q=` → `{tasks, projects, notes}` (görevlerde başlık eşleşmeleri önce, en fazla 100)
- `GET /api/stats?today=YYYY-MM-DD&days=30` → `{by_status, overdue, due_today, completed_by_day, created_in_range}`; `today` istemcinin local tarihi
- `GET|POST /api/projects`, `GET|PATCH|DELETE /api/projects/{id}` — liste `stats {total, done, draft, open}` ile döner (iptaller sayılmaz); PATCH: `name, description, color, archived, due_date` (`null` temizler)

## Tasarım dili

Sade ve nötr: renkler `zinc` tonları, tek vurgu rengi `accent` (indigo, `index.css` `@theme`'de) ve az kullanılır. Birincil buton koyu (`zinc-900`). Kartlar `rounded-xl border-zinc-200/80 shadow-card`; görev listeleri tek kart içinde `divide-y` satırlar. Durumlar renkli nokta + metin (`STATUS_DOT`); bölüm başlıkları küçük, büyük harfli `zinc-400`. Yazı tipi Inter.

Açık/koyu tema: sol alttaki kayan göstergeli Light | Dark seçici (`ThemeToggle`; takvimde de sol altta) `<html>`'e `dark` sınıfı koyar, seçim `localStorage`'da (`lib/theme.ts`), kayıt yoksa sistem tercihi; `index.html`'deki küçük betik ilk boyamadan önce uygular. Koyu tema `index.css`'teki `.dark` bloğunda renk değişkenlerini yeniden tanımlayarak çalışır (zinc ölçeği ters, `white` = yüzey, açık tonlar yarı saydam), bu yüzden bileşenlere `dark:` sınıfı yazmaya gerek yok: yalnızca zinc/white ve tanımlı tonları kullan. Renkli zemin üstündeki beyaz yazı için `text-white` değil `text-on-color` kullan.

## Kurallar

- Yeni şema değişikliği = yeni migration dosyası; mevcut migration'ları değiştirme.
- Store'da okuyup sonra yazan değişiklik tek işlemde (tx) yapılır; yoksa aynı anda gelen iki PATCH birbirini ezer. Tek bağlantı olduğundan tx içinde `s.db` kullanma (kilitlenir), `querier` alan yardımcıları kullan.
- Seçilince hemen uygulanan tarih alanı için `DateInput` kullan (`<input type="date">` yazarken yarım tarihleri de bildirir).
- Tarihler veritabanında ve API'de her zaman local `YYYY-MM-DD` metni.
- Zaman damgaları (`created_at`, `approved_at`, `completed_at`) UTC; güne çevirirken SQLite'ta `date(x, 'localtime')` (sunucu kullanıcının makinesinde çalışır).
- Güvenlik: login olmadığı için sunucu `web.Guard` ile sarılıdır: `Host` yalnızca `localhost`/`127.0.0.1`/`::1` olabilir, başka kaynaktan gelen değiştirme istekleri ve iframe'e gömme reddedilir. Ağdan erişim (telefon) istenirse önce giriş ekranı gerekir.
- Git: bu repoda doğrudan `main` üzerinde çalışılır, dal açılmaz.
- Frontend `dist`'i binary'ye gömülüdür: `make build` sonrası çalışan binary'yi yeniden başlatmadan yeni arayüz görünmez.
