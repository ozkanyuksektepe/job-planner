package api

import (
	"context"
	"net/http"
	"time"

	"jobplanner/internal/store"
)

// RepeatAhead is how far ahead occurrences of repeating tasks exist before any read,
// so the coming weeks always show them.
const RepeatAhead = 28

// generate creates repeating tasks' occurrences up to through (a YYYY-MM-DD day the
// request looks at; "" or an invalid day means only the default horizon).
func (a *API) generate(ctx context.Context, through string) error {
	today := time.Now()
	upTo := today.AddDate(0, 0, RepeatAhead).Format(store.DateLayout)
	if _, err := time.Parse(store.DateLayout, through); err == nil && through > upTo {
		upTo = through
	}
	return a.store.GenerateRecurring(ctx, today.Format(store.DateLayout), upTo)
}

// withRepeats runs generate before a read handler; the day it reads up to is taken from
// the "to" or "date" query parameter.
func (a *API) withRepeats(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		through := q.Get("to")
		if through == "" {
			through = q.Get("date")
		}
		if err := a.generate(r.Context(), through); err != nil {
			handleErr(w, err)
			return
		}
		h(w, r)
	}
}

// setRepeat: PUT /api/tasks/{id}/repeat {"repeat": "daily"|"weekdays"|"weekly"|"monthly"|null}
func (a *API) setRepeat(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		Repeat *string `json:"repeat"`
	}
	if !decode(w, r, &body) {
		return
	}
	freq := ""
	if body.Repeat != nil {
		freq = *body.Repeat
	}
	t, err := a.store.SetRepeat(r.Context(), id, freq)
	if err != nil {
		handleErr(w, err)
		return
	}
	if freq != "" {
		if err := a.generate(r.Context(), ""); err != nil {
			handleErr(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, t)
}
