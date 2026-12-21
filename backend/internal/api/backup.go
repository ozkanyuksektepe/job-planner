package api

import (
	"encoding/csv"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"time"

	"jobplanner/internal/backup"
	"jobplanner/internal/store"
)

// GET /api/backups → {dir, keep, backups: [{name, size, created_at}]} newest first
func (a *API) listBackups(w http.ResponseWriter, r *http.Request) {
	list, err := a.backups.List()
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"dir": a.backups.Dir, "keep": a.backups.Keep, "backups": list})
}

// POST /api/backups → makes a backup now
func (a *API) createBackup(w http.ResponseWriter, r *http.Request) {
	info, err := a.backups.Create(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	log.Printf("backup: %s", info.Name)
	writeJSON(w, http.StatusCreated, info)
}

// GET /api/backups/{name} → the .db file as a download
func (a *API) downloadBackup(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	p, ok := a.backups.Path(name)
	if !ok {
		writeError(w, http.StatusNotFound, "not found")
		return
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, name))
	w.Header().Set("Content-Type", "application/vnd.sqlite3")
	http.ServeFile(w, r, p)
}

// GET /api/export → all projects, tasks and notes as a JSON download
func (a *API) export(w http.ResponseWriter, r *http.Request) {
	data, err := a.store.Export(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	name := "jobplanner-export-" + time.Now().Format("2006-01-02") + ".json"
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, name))
	w.Header().Set("Content-Type", "application/json")
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ") // readable when opened by hand
	enc.Encode(data)
}

// POST /api/backups/{name}/restore → replaces all data with the backup's; returns the backup
// made of the data just before ({restored, safety}), from which the restore can be undone.
func (a *API) restoreBackup(w http.ResponseWriter, r *http.Request) {
	name := r.PathValue("name")
	safety, err := a.backups.Restore(r.Context(), name)
	switch {
	case errors.Is(err, backup.ErrNotFound):
		writeError(w, http.StatusNotFound, "not found")
		return
	case errors.Is(err, backup.ErrNewer):
		writeError(w, http.StatusConflict, "Bu yedek uygulamanın daha yeni bir sürümüyle alınmış.")
		return
	case err != nil:
		handleErr(w, err)
		return
	}
	log.Printf("backup: restored %s (previous data saved as %s)", name, safety.Name)
	writeJSON(w, http.StatusOK, map[string]any{"restored": name, "safety": safety})
}

var statusCSV = map[string]string{
	store.StatusDraft:      "Taslak",
	store.StatusApproved:   "Onaylandı",
	store.StatusInProgress: "Devam ediyor",
	store.StatusDone:       "Tamamlandı",
	store.StatusCancelled:  "İptal",
}

var priorityCSV = []string{"", "Düşük", "Orta", "Yüksek"}

var repeatCSV = map[string]string{"daily": "Her gün", "weekdays": "Hafta içi", "weekly": "Her hafta", "monthly": "Her ay"}

// GET /api/export.csv → every task as a spreadsheet (UTF-8 with BOM and ";" so Excel in
// Turkish opens it as columns).
func (a *API) exportCSV(w http.ResponseWriter, r *http.Request) {
	data, err := a.store.Export(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	projects := map[int64]string{}
	for _, p := range data.Projects {
		projects[p.ID] = p.Name
	}
	str := func(p *string) string {
		if p == nil {
			return ""
		}
		return *p
	}
	local := func(ts *string) string { // UTC timestamp → local "YYYY-MM-DD HH:MM"
		if ts == nil {
			return ""
		}
		t, err := time.Parse(time.RFC3339, *ts)
		if err != nil {
			return *ts
		}
		return t.Local().Format("2006-01-02 15:04")
	}

	name := "jobplanner-gorevler-" + time.Now().Format("2006-01-02") + ".csv"
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, name))
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Write([]byte("\uFEFF"))
	cw := csv.NewWriter(w)
	cw.Comma = ';'
	cw.Write([]string{"ID", "Başlık", "Durum", "Öncelik", "Gün", "Saat", "Süre (dk)", "Proje", "Tekrar",
		"Alt adımlar", "Ertelenme", "Açıklama", "Oluşturuldu", "Tamamlandı"})
	for _, t := range data.Tasks {
		var est, project, subs string
		if t.Estimate != nil {
			est = strconv.Itoa(*t.Estimate)
		}
		if t.ProjectID != nil {
			project = projects[*t.ProjectID]
		}
		if t.SubtasksTotal > 0 {
			subs = fmt.Sprintf("%d/%d", t.SubtasksDone, t.SubtasksTotal)
		}
		cw.Write([]string{strconv.FormatInt(t.ID, 10), t.Title, statusCSV[t.Status], priorityCSV[t.Priority],
			str(t.PlanDate), str(t.PlanTime), est, project, repeatCSV[str(t.Repeat)], subs, strconv.Itoa(t.PostponeCount),
			t.Description, local(&t.CreatedAt), local(t.CompletedAt)})
	}
	cw.Flush()
}
