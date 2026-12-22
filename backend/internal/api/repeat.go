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

// setRepeat: PUT /api/tasks/{id}/repeat
// {"repeat": "daily"|"weekdays"|"weekly"|"monthly"|null, "interval"?: N, "weekdays"?: [1..7],
//
//	"month_week"?: 1..4|-1|null}
func (a *API) setRepeat(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	var body struct {
		Repeat    *string `json:"repeat"`
		Interval  int     `json:"interval"`
		Weekdays  []int   `json:"weekdays"`
		MonthWeek *int    `json:"month_week"`
	}
	if !decode(w, r, &body) {
		return
	}
	rule := store.RepeatRule{Interval: body.Interval, Weekdays: body.Weekdays, MonthWeek: body.MonthWeek}
	if body.Repeat != nil {
		rule.Freq = *body.Repeat
	}
	t, err := a.store.SetRepeatRule(r.Context(), id, rule)
	if err != nil {
		handleErr(w, err)
		return
	}
	if rule.Freq != "" {
		if err := a.generate(r.Context(), ""); err != nil {
			handleErr(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, t)
}

// seriesState: GET /api/tasks/{id}/series → {changed: [field], upcoming}
func (a *API) seriesState(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	st, err := a.store.GetSeriesState(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

// applyToSeries: POST /api/tasks/{id}/series → {updated}: the later occurrences take over
// what was changed in this one.
func (a *API) applyToSeries(w http.ResponseWriter, r *http.Request) {
	id, ok := pathID(w, r)
	if !ok {
		return
	}
	n, err := a.store.ApplyToSeries(r.Context(), id)
	if err != nil {
		handleErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int{"updated": n})
}
