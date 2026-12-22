package api

import (
	"encoding/json"
	"net/http"

	"jobplanner/internal/store"
)

// listTemplates: GET /api/templates
func (a *API) listTemplates(w http.ResponseWriter, r *http.Request) {
	ts, err := a.store.ListTemplates(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ts)
}

// createTemplate: POST /api/templates {name, title, description, project_id, priority,
// plan_time, estimate_minutes, subtasks: [titles]}
func (a *API) createTemplate(w http.ResponseWriter, r *http.Request) {
	var in store.TemplateInput
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.CreateTemplate(r.Context(), in)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// updateTemplate: PUT /api/templates/{id}, the whole template as in createTemplate.
func (a *API) updateTemplate(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in store.TemplateInput
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.UpdateTemplate(r.Context(), id, in)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

// deleteTemplate: DELETE /api/templates/{id}
func (a *API) deleteTemplate(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	trashID, err := a.store.DeleteTemplate(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"trash_id": trashID})
}

// applyTemplate: POST /api/templates/{id}/apply {plan_date (null: undated), title?,
// project_id? (null: none), priority?, plan_time?, estimate_minutes?} → the new task (201).
func (a *API) applyTemplate(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		PlanDate  *string         `json:"plan_date"`
		Title     *string         `json:"title"`
		ProjectID json.RawMessage `json:"project_id"`
		Priority  *int            `json:"priority"`
		PlanTime  *string         `json:"plan_time"`
		Estimate  *int            `json:"estimate_minutes"`
		Tags      []string        `json:"tags"`
	}
	if !decode(w, r, &body) {
		return
	}
	in := store.ApplyInput{PlanDate: body.PlanDate, Title: body.Title, Priority: body.Priority,
		PlanTime: body.PlanTime, Estimate: body.Estimate, Tags: body.Tags}
	if len(body.ProjectID) > 0 {
		in.SetProjectID = true
		if err := json.Unmarshal(body.ProjectID, &in.ProjectID); err != nil {
			writeError(w, http.StatusBadRequest, "invalid project_id")
			return
		}
	}
	t, err := a.store.ApplyTemplate(r.Context(), id, in)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// templateFromTask: POST /api/tasks/{id}/template {name?} → the new template (201).
func (a *API) templateFromTask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		Name string `json:"name"`
	}
	if !decode(w, r, &body) {
		return
	}
	t, err := a.store.TemplateFromTask(r.Context(), id, body.Name)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}
