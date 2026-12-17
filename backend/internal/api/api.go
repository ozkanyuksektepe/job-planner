// Package api exposes the store over JSON HTTP endpoints under /api.
package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"

	"jobplanner/internal/store"
)

type API struct{ store *store.Store }

func New(s *store.Store) *API { return &API{store: s} }

// Register mounts all /api routes on mux.
func (a *API) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/health", a.health)
	mux.HandleFunc("GET /api/calendar", a.calendar)

	mux.HandleFunc("GET /api/tasks", a.listTasks)
	mux.HandleFunc("POST /api/tasks", a.createTask)
	mux.HandleFunc("GET /api/tasks/{id}", a.getTask)
	mux.HandleFunc("PATCH /api/tasks/{id}", a.updateTask)
	mux.HandleFunc("DELETE /api/tasks/{id}", a.deleteTask)
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		writeError(w, http.StatusNotFound, "unknown endpoint")
	})
}

func (a *API) health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// GET /api/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD
func (a *API) calendar(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	days, err := a.store.CalendarSummary(r.Context(), q.Get("from"), q.Get("to"))
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, days)
}

func handleErr(w http.ResponseWriter, err error) {
	var ve *store.ValidationError
	switch {
	case errors.As(err, &ve):
		writeError(w, http.StatusBadRequest, ve.Msg)
	case errors.Is(err, store.ErrNotFound):
		writeError(w, http.StatusNotFound, "not found")
	default:
		log.Printf("api error: %v", err)
		writeError(w, http.StatusInternalServerError, "internal error")
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

// GET /api/tasks?date=YYYY-MM-DD
func (a *API) listTasks(w http.ResponseWriter, r *http.Request) {
	tasks, err := a.store.TasksByDate(r.Context(), r.URL.Query().Get("date"))
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tasks)
}

func (a *API) getTask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	t, err := a.store.GetTask(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

// POST /api/tasks {title, description?, status?, priority?, plan_date?}
func (a *API) createTask(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Title       string  `json:"title"`
		Description string  `json:"description"`
		Status      string  `json:"status"`
		Priority    int     `json:"priority"`
		PlanDate    *string `json:"plan_date"`
	}
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.CreateTask(r.Context(), store.NewTask{
		Title: in.Title, Description: in.Description, Status: in.Status,
		Priority: in.Priority, PlanDate: in.PlanDate,
	})
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// PATCH /api/tasks/{id} with any of: title, description, status, priority, plan_date (null clears it).
func (a *API) updateTask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var raw map[string]json.RawMessage
	if !decode(w, r, &raw) {
		return
	}

	var p store.TaskPatch
	for key, val := range raw {
		var err error
		switch key {
		case "title":
			err = json.Unmarshal(val, &p.Title)
		case "description":
			err = json.Unmarshal(val, &p.Description)
		case "status":
			err = json.Unmarshal(val, &p.Status)
		case "priority":
			err = json.Unmarshal(val, &p.Priority)
		case "plan_date":
			p.SetPlanDate = true
			err = json.Unmarshal(val, &p.PlanDate)
		default:
			writeError(w, http.StatusBadRequest, "unknown field: "+key)
			return
		}
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid value for "+key)
			return
		}
	}

	t, err := a.store.UpdateTask(r.Context(), id, p)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (a *API) deleteTask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.store.DeleteTask(r.Context(), id); err != nil {
		handleErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func pathID(w http.ResponseWriter, r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		writeError(w, http.StatusBadRequest, "invalid id")
		return 0, false
	}
	return id, true
}

func decode(w http.ResponseWriter, r *http.Request, v any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return false
	}
	return true
}
