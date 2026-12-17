package api

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"time"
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
