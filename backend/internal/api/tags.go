package api

import (
	"net/http"
)

// listTags: GET /api/tags → [{tag, total, open}]
func (a *API) listTags(w http.ResponseWriter, r *http.Request) {
	tags, err := a.store.ListTags(r.Context())
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tags)
}

// renameTag: PATCH /api/tags/{tag} {"name": "..."} renames (or merges into) another tag
// everywhere → {"changed": N}.
func (a *API) renameTag(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Name string `json:"name"`
	}
	if !decode(w, r, &body) {
		return
	}
	if body.Name == "" {
		writeError(w, http.StatusBadRequest, "name is required")
		return
	}
	n, err := a.store.RenameTag(r.Context(), r.PathValue("tag"), body.Name)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"changed": n})
}

// deleteTag: DELETE /api/tags/{tag} takes the tag off every task, series and template
// (the tasks stay) → {"changed": N}.
func (a *API) deleteTag(w http.ResponseWriter, r *http.Request) {
	n, err := a.store.RenameTag(r.Context(), r.PathValue("tag"), "")
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"changed": n})
}
