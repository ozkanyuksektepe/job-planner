package api

import "net/http"

type memoInput struct {
	Date      string `json:"date"` // create only: the client's local date
	ProjectID *int64 `json:"project_id"`
	TopicID   *int64 `json:"topic_id"`
	Body      string `json:"body"`
}

func (a *API) listMemos(w http.ResponseWriter, r *http.Request) {
	memos, err := a.store.ListMemos(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, memos)
}

// POST /api/memos {date, project_id?, topic_id?, body}
func (a *API) createMemo(w http.ResponseWriter, r *http.Request) {
	var in memoInput
	if !decode(w, r, &in) {
		return
	}
	m, err := a.store.CreateMemo(r.Context(), in.Date, in.ProjectID, in.TopicID, in.Body)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, m)
}

// PUT /api/memos/{id} {project_id, topic_id, body}
func (a *API) updateMemo(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var in memoInput
	if !decode(w, r, &in) {
		return
	}
	m, err := a.store.UpdateMemo(r.Context(), id, in.ProjectID, in.TopicID, in.Body)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, m)
}

func (a *API) deleteMemo(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	trashID, err := a.store.DeleteMemo(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"trash_id": trashID})
}
