package api

import (
	"net/http"

	"jobplanner/internal/store"
)

func (a *API) listSubtasks(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	list, err := a.store.ListSubtasks(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

// createSubtask: POST /api/tasks/{id}/subtasks {"title"}
func (a *API) createSubtask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		Title string `json:"title"`
	}
	if !decode(w, r, &body) {
		return
	}
	st, err := a.store.CreateSubtask(r.Context(), id, body.Title)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, st)
}

// updateSubtask: PATCH /api/subtasks/{id} {"title"?, "done"?}
func (a *API) updateSubtask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		Title *string `json:"title"`
		Done  *bool   `json:"done"`
	}
	if !decode(w, r, &body) {
		return
	}
	st, err := a.store.UpdateSubtask(r.Context(), id, store.SubtaskPatch{Title: body.Title, Done: body.Done})
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func (a *API) deleteSubtask(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.store.DeleteSubtask(r.Context(), id); err != nil {
		handleErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
