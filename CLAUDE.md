# CLAUDE.md

Bu dosya, bu repoda çalışan Claude oturumları için proje rehberidir. Kullanıcıya görünen metinler ve açıklamalar Türkçe; kod, tablo, alan ve değişken adları İngilizce.

## Proje

**jobPlanner**: Tek kullanıcılı, tamamen local çalışan görev planlayıcı. Login, bulut ya da deploy yok; uygulama tek binary olarak `127.0.0.1:8080` üzerinde çalışır. Arayüz Türkçe, tarihler `tr-TR`, hafta pazartesi başlar.

Ekranlar:
- `/` — ana ekran, ay takvimi. Bugün vurgulu, günlerde görev sayacı (`done/total`). Gösterilen ay `?ay=YYYY-MM` ile adreste tutulur (yoksa içinde bulunulan ay).
- `/gun/YYYY-MM-DD` — gün sayfası: solda menü (`Layout`), sağda içerik. Geçersiz tarih `/`'e yönlenir.
- Gün sayfasında görevler: hızlı ekleme (Enter), satırda durum rozeti + tek tıkla sonraki adım (Onayla → Başla → Tamamla), daire ile tamamla/geri al, satıra tıklayınca satır içi düzenleyici (başlık, açıklama, durum, öncelik, tarih, yarına taşı, iptal, sil). Tamamlanan/iptal edilenler "Kapananlar" bölümünde.
- Klavye: takvimde ← → ay, gün sayfasında ← → gün, `N` yeni görev kutusu; ikisinde de `T` bugüne gider. Kısayollar input/textarea/select içindeyken çalışmaz.

Veri modeli: görev bir **güne** (`plan_date`, NULL = planlanmamış) ve isteğe bağlı bir **projeye** bağlıdır. Durumlar: `draft → approved → in_progress → done` (+ `cancelled`). `approved_at` draft'tan çıkınca, `completed_at` done olunca store tarafından otomatik set edilir; geri dönünce temizlenir. Öncelik 0–3 (Yok/Düşük/Orta/Yüksek).

## Yol haritası

1. ✅ İskelet + takvim ana ekranı + gün sayfası iskeleti
2. ✅ Gün sayfasında görevler: ekle, düzenle, sil, durum değiştir
3. Projeler ve onay akışı ("Onay bekleyenler", "Projeler" menüleri şu an `soon`)
4. Sonrası: notlar, sürükle-bırak, arama, istatistik

## Komutlar (repo kökünden)

| Komut | İş |
|---|---|
| `make install` | `frontend/` bağımlılıklarını kurar |
| `make dev` | Go API `:8080` + Vite `:5173` (proxy `/api` → `:8080`). Geliştirmede http://localhost:5173 |
| `make build` | Frontend'i `backend/internal/web/dist`'e derler, ardından `bin/jobplanner` |
| `make run` | `build` + binary'yi başlatır (http://127.0.0.1:8080) |
| `make check` | `go vet` + `go build` + frontend build (tip kontrolü dahil) |

Go Homebrew ile kurulu: `/opt/homebrew/bin/go` (Makefile PATH'e ekler). Veritabanı varsayılan olarak repo kökünde `jobplanner.db` (gitignore'da).

## Mimari

```
backend/  (Go modülü: jobplanner, SQLite: modernc.org/sqlite — cgo yok)
  cmd/jobplanner/main.go     flag'ler: -addr (JOBPLANNER_ADDR), -db (JOBPLANNER_DB)
  internal/db/               SQLite açma + gömülü migration'lar (migrations/NNN_*.sql, schema_migrations tablosu)
  internal/store/            tüm SQL; ValidationError → 400, ErrNotFound → 404
  internal/api/              net/http, Go 1.22+ desenleri ("GET /api/calendar")
  internal/web/              //go:embed all:dist; SPA fallback. dist/.gitkeep commit'lidir, go build onsuz derlenmez
frontend/ (Vite + React 19 + TS + Tailwind v4 + TanStack Query + react-router)
  src/lib/dates.ts           local YYYY-MM-DD yardımcıları (toISOString KULLANMA: UTC'ye çevirip günü kaydırır)
  src/lib/api.ts             tipler + fetch istemcisi
  src/lib/hooks.ts           TanStack Query hook'ları + query key'leri (qk); görev güncelleme/silme optimistic
  src/lib/tasks.ts           durum/öncelik etiketleri, renkler, NEXT_STEP akışı
  src/pages/                 CalendarPage, DayPage
  src/components/Layout.tsx  sol menü + içerik düzeni (DAY_NAV)
  src/components/DayTasks.tsx, TaskItem.tsx, QuickAdd.tsx   gün sayfasının görev listesi
```

API:
- `GET /api/health`
- `GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` → `[{date,total,done}]` (iptal edilenler sayılmaz, boş günler dönmez)
- `GET /api/tasks?date=YYYY-MM-DD` → o günün görevleri (`sort_order, id`)
- `POST /api/tasks` `{title, plan_date, description?, status?, priority?}` → 201
- `GET|PATCH|DELETE /api/tasks/{id}` — PATCH kısmi: `title, description, status, priority, plan_date` (`null` tarihi temizler); bilinmeyen alan 400

## Kurallar

- Yeni şema değişikliği = yeni migration dosyası; mevcut migration'ları değiştirme.
- Tarihler veritabanında ve API'de her zaman local `YYYY-MM-DD` metni.
- Frontend `dist`'i binary'ye gömülüdür: `make build` sonrası çalışan binary'yi yeniden başlatmadan yeni arayüz görünmez.
