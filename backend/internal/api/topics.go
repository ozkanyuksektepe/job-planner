package api

import "net/http"

func (a *API) listTopics(w http.ResponseWriter, r *http.Request) {
	topics, err := a.store.ListTopics(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, topics)
}

// POST /api/topics {project_id, name}
func (a *API) createTopic(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ProjectID int64  `json:"project_id"`
		Name      string `json:"name"`
	}
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.CreateTopic(r.Context(), in.ProjectID, in.Name)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, t)
}

// PATCH /api/topics/{id} {name}
func (a *API) renameTopic(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in struct {
		Name string `json:"name"`
	}
	if !decode(w, r, &in) {
		return
	}
	t, err := a.store.RenameTopic(r.Context(), id, in.Name)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, t)
}

func (a *API) deleteTopic(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	if err := a.store.DeleteTopic(r.Context(), id); err != nil {
		handleErr(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
