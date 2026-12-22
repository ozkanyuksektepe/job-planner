// Package api exposes the store over JSON HTTP endpoints under /api.
package api

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"

	"jobplanner/internal/backup"
	"jobplanner/internal/store"
)

type API struct {
	store   *store.Store
	backups *backup.Manager
}

func New(s *store.Store, b *backup.Manager) *API { return &API{store: s, backups: b} }

// Register mounts all /api routes on mux.
func (a *API) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/health", a.health)
	mux.HandleFunc("GET /api/calendar", a.withRepeats(a.calendar))

	mux.HandleFunc("GET /api/tasks", a.withRepeats(a.listTasks))
	mux.HandleFunc("POST /api/tasks", a.createTask)
	mux.HandleFunc("PUT /api/tasks/order", a.reorderTasks)
	mux.HandleFunc("GET /api/tasks/{id}", a.getTask)
	mux.HandleFunc("PATCH /api/tasks/{id}", a.updateTask)
	mux.HandleFunc("DELETE /api/tasks/{id}", a.deleteTask)
	mux.HandleFunc("PUT /api/tasks/{id}/repeat", a.setRepeat)
	mux.HandleFunc("GET /api/tasks/{id}/series", a.seriesState)
	mux.HandleFunc("POST /api/tasks/{id}/series", a.applyToSeries)
	mux.HandleFunc("GET /api/tasks/{id}/subtasks", a.listSubtasks)
	mux.HandleFunc("POST /api/tasks/{id}/subtasks", a.createSubtask)
	mux.HandleFunc("PATCH /api/subtasks/{id}", a.updateSubtask)
	mux.HandleFunc("DELETE /api/subtasks/{id}", a.deleteSubtask)

	mux.HandleFunc("GET /api/tags", a.listTags)
	mux.HandleFunc("POST /api/tags", a.createTag)
	mux.HandleFunc("PATCH /api/tags/{tag}", a.renameTag)
	mux.HandleFunc("DELETE /api/tags/{tag}", a.deleteTag)

	mux.HandleFunc("GET /api/templates", a.listTemplates)
	mux.HandleFunc("POST /api/templates", a.createTemplate)
	mux.HandleFunc("PUT /api/templates/{id}", a.updateTemplate)
	mux.HandleFunc("DELETE /api/templates/{id}", a.deleteTemplate)
	mux.HandleFunc("POST /api/templates/{id}/apply", a.applyTemplate)
	mux.HandleFunc("POST /api/tasks/{id}/template", a.templateFromTask)

	mux.HandleFunc("GET /api/trash", a.listTrash)
	mux.HandleFunc("DELETE /api/trash", a.emptyTrash)
	mux.HandleFunc("POST /api/trash/{id}/restore", a.restoreTrash)
	mux.HandleFunc("DELETE /api/trash/{id}", a.deleteTrash)

	mux.HandleFunc("GET /api/search", a.search)
	mux.HandleFunc("GET /api/stats", a.withRepeats(a.stats))
	mux.HandleFunc("GET /api/review", a.review)

	mux.HandleFunc("GET /api/notes", a.listNotes)
	mux.HandleFunc("GET /api/notes/{date}", a.getNote)
	mux.HandleFunc("PUT /api/notes/{date}", a.putNote)
	mux.HandleFunc("GET /api/topics", a.listTopics)
	mux.HandleFunc("POST /api/topics", a.createTopic)
	mux.HandleFunc("PATCH /api/topics/{id}", a.renameTopic)
	mux.HandleFunc("DELETE /api/topics/{id}", a.deleteTopic)
	mux.HandleFunc("GET /api/memos", a.listMemos)
	mux.HandleFunc("POST /api/memos", a.createMemo)
	mux.HandleFunc("PUT /api/memos/{id}", a.updateMemo)
	mux.HandleFunc("DELETE /api/memos/{id}", a.deleteMemo)

	mux.HandleFunc("GET /api/projects", a.listProjects)
	mux.HandleFunc("POST /api/projects", a.createProject)
	mux.HandleFunc("GET /api/projects/{id}", a.getProject)
	mux.HandleFunc("PATCH /api/projects/{id}", a.updateProject)
	mux.HandleFunc("DELETE /api/projects/{id}", a.deleteProject)
	mux.HandleFunc("GET /api/backups", a.listBackups)
	mux.HandleFunc("POST /api/backups", a.createBackup)
	mux.HandleFunc("PUT /api/backups/mirror", a.setMirror)
	mux.HandleFunc("GET /api/backups/{name}", a.downloadBackup)
	mux.HandleFunc("GET /api/export", a.export)
	mux.HandleFunc("GET /api/export.csv", a.exportCSV)
	mux.HandleFunc("POST /api/backups/{name}/restore", a.restoreBackup)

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

// GET /api/tasks?date=YYYY-MM-DD&from=&to=&overdue=&project_id=N&status=draft (at least one; from and to together)
func (a *API) listTasks(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	var f store.TaskFilter
	if v := q.Get("date"); v != "" {
		f.Date = &v
	}
	if v := q.Get("overdue"); v != "" {
		f.OverdueOn = &v
	}
	if from, to := q.Get("from"), q.Get("to"); from != "" || to != "" {
		f.From, f.To = &from, &to
	}
	if v := q.Get("status"); v != "" {
		f.Status = &v
	}
	if v := q.Get("tag"); v != "" {
		f.Tag = &v
	}
	f.Undated = q.Get("undated") == "1" || q.Get("undated") == "true"
	if v := q.Get("project_id"); v != "" {
		id, err := strconv.ParseInt(v, 10, 64)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid project_id")
			return
		}
		f.ProjectID = &id
	}
	tasks, err := a.store.ListTasks(r.Context(), f)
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

// POST /api/tasks {title, description?, status?, priority?, plan_date?, plan_time?, estimate_minutes?}
func (a *API) createTask(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ProjectID   *int64   `json:"project_id"`
		Title       string   `json:"title"`
		Description string   `json:"description"`
		Status      string   `json:"status"`
		Priority    int      `json:"priority"`
		PlanDate    *string  `json:"plan_date"`
		PlanTime    *string  `json:"plan_time"`
		Estimate    *int     `json:"estimate_minutes"`
		Tags        []string `json:"tags"`
	}
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.CreateTask(r.Context(), store.NewTask{
		ProjectID: in.ProjectID, Title: in.Title, Description: in.Description, Status: in.Status,
		Priority: in.Priority, PlanDate: in.PlanDate, PlanTime: in.PlanTime, Estimate: in.Estimate,
		Tags: in.Tags,
	})
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// PATCH /api/tasks/{id} with any of: project_id (null clears it), title, description, status, priority, plan_date, plan_time, estimate_minutes (null clears these).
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
		case "project_id":
			p.SetProjectID = true
			err = json.Unmarshal(val, &p.ProjectID)
		case "title":
			err = json.Unmarshal(val, &p.Title)
		case "description":
			err = json.Unmarshal(val, &p.Description)
		case "status":
			err = json.Unmarshal(val, &p.Status)
		case "priority":
			err = json.Unmarshal(val, &p.Priority)
		case "tags":
			var tags []string
			err = json.Unmarshal(val, &tags)
			p.Tags = &tags
		case "plan_date":
			p.SetPlanDate = true
			err = json.Unmarshal(val, &p.PlanDate)
		case "plan_time":
			p.SetPlanTime = true
			err = json.Unmarshal(val, &p.PlanTime)
		case "estimate_minutes":
			p.SetEstimate = true
			err = json.Unmarshal(val, &p.Estimate)
		case "postpone_count":
			err = json.Unmarshal(val, &p.PostponeCount)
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

// PUT /api/tasks/order {date, ids} — ids in their new order within that day.
func (a *API) reorderTasks(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Date string  `json:"date"`
		IDs  []int64 `json:"ids"`
	}
	if !decode(w, r, &in) {
		return
	}
	if err := a.store.ReorderTasks(r.Context(), in.Date, in.IDs); err != nil {
		handleErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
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

// GET /api/review?from=&to= → the weekly review of that span
func (a *API) review(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	rv, err := a.store.WeeklyReview(r.Context(), q.Get("from"), q.Get("to"))
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rv)
}

func (a *API) listTrash(w http.ResponseWriter, r *http.Request) {
	items, err := a.store.ListTrash(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"days": store.TrashDays, "items": items})
}

func (a *API) restoreTrash(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	t, err := a.store.RestoreTrash(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (a *API) deleteTrash(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.store.DeleteTrash(r.Context(), id); err != nil {
		handleErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (a *API) emptyTrash(w http.ResponseWriter, r *http.Request) {
	n, err := a.store.EmptyTrash(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"deleted": n})
}

func (a *API) listProjects(w http.ResponseWriter, r *http.Request) {
	ps, err := a.store.ListProjects(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ps)
}

func (a *API) getProject(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	p, err := a.store.GetProject(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

// POST /api/projects {name, description?, color?, due_date?}
func (a *API) createProject(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name        string  `json:"name"`
		Description string  `json:"description"`
		Color       string  `json:"color"`
		DueDate     *string `json:"due_date"`
	}
	if !decode(w, r, &in) {
		return
	}
	p, err := a.store.CreateProject(r.Context(), in.Name, in.Description, in.Color, in.DueDate)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, p)
}

// PATCH /api/projects/{id} with any of: name, description, color, archived, due_date (null clears).
func (a *API) updateProject(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var raw map[string]json.RawMessage
	if !decode(w, r, &raw) {
		return
	}
	var p store.ProjectPatch
	for key, val := range raw {
		var err error
		switch key {
		case "name":
			err = json.Unmarshal(val, &p.Name)
		case "description":
			err = json.Unmarshal(val, &p.Description)
		case "color":
			err = json.Unmarshal(val, &p.Color)
		case "archived":
			err = json.Unmarshal(val, &p.Archived)
		case "due_date":
			p.SetDueDate = true
			err = json.Unmarshal(val, &p.DueDate)
		default:
			writeError(w, http.StatusBadRequest, "unknown field: "+key)
			return
		}
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid value for "+key)
			return
		}
	}
	proj, err := a.store.UpdateProject(r.Context(), id, p)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, proj)
}

func (a *API) deleteProject(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	trashID, err := a.store.DeleteProject(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"trash_id": trashID})
}

// GET /api/search?q=words — tasks, projects and notes containing every word.
func (a *API) search(w http.ResponseWriter, r *http.Request) {
	res, err := a.store.Search(r.Context(), r.URL.Query().Get("q"))
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

// GET /api/stats?today=YYYY-MM-DD&days=30 — today is the client's local date.
func (a *API) stats(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	days := 30
	if v := q.Get("days"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid days")
			return
		}
		days = n
	}
	st, err := a.store.Stats(r.Context(), q.Get("today"), days)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (a *API) listNotes(w http.ResponseWriter, r *http.Request) {
	notes, err := a.store.ListDayNotes(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, notes)
}

func (a *API) getNote(w http.ResponseWriter, r *http.Request) {
	n, err := a.store.GetDayNote(r.Context(), r.PathValue("date"))
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, n)
}

// PUT /api/notes/{date} {body} — a blank body deletes the note.
func (a *API) putNote(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Body string `json:"body"`
	}
	if !decode(w, r, &in) {
		return
	}
	n, err := a.store.PutDayNote(r.Context(), r.PathValue("date"), in.Body)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, n)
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
