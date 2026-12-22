package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
)

// SeriesState tells how an occurrence compares with what its series creates.
type SeriesState struct {
	// Changed names the task fields (and "subtasks") that differ from the series.
	Changed []string `json:"changed"`
	// Upcoming counts the series' later occurrences that were not started yet.
	Upcoming int `json:"upcoming"`
}

func getRecurrence(ctx context.Context, q querier, id int64) (Recurrence, error) {
	r, err := scanRecurrence(q.QueryRowContext(ctx, `SELECT `+recurrenceColumns+` FROM recurrences WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return r, ErrNotFound
	}
	return r, err
}

func subtaskTitles(subs []Subtask) []string {
	out := []string{}
	for _, s := range subs {
		out = append(out, s.Title)
	}
	return out
}

func jsonText(v any) (string, error) {
	b, err := json.Marshal(v)
	return string(b), err
}

// seriesDiff names what differs between an occurrence (with its checklist titles) and its series.
func seriesDiff(t Task, titles []string, r Recurrence) []string {
	out := []string{}
	add := func(differs bool, name string) {
		if differs {
			out = append(out, name)
		}
	}
	add(t.Title != r.Title, "title")
	add(t.Description != r.Description, "description")
	add(!slices.Equal(titles, r.Subtasks), "subtasks")
	add(joinTags(t.Tags) != joinTags(r.Tags), "tags")
	add(t.Priority != r.Priority, "priority")
	add(!samePtr(t.ProjectID, r.ProjectID), "project_id")
	add(!samePtr(t.PlanTime, r.PlanTime), "plan_time")
	add(!samePtr(t.Estimate, r.Estimate), "estimate_minutes")
	return out
}

// upcomingOf returns a series' occurrences after day that were not started, except task keep.
func upcomingOf(ctx context.Context, q querier, seriesID, keep int64, day string) ([]Task, error) {
	return queryTasks(ctx, q, `recurrence_id = ? AND id != ?
		AND plan_date > ? AND status IN ('draft', 'approved')`, seriesID, keep, day)
}

// occurrence reads a dated task of a series, its checklist and the series.
func occurrence(ctx context.Context, q querier, id int64) (t Task, subs []Subtask, r Recurrence, err error) {
	if t, err = getTask(ctx, q, id); err != nil {
		return
	}
	if t.RecurrenceID == nil || t.PlanDate == nil {
		err = &ValidationError{"not a dated task of a repeating series"}
		return
	}
	if subs, err = listSubtasks(ctx, q, id); err != nil {
		return
	}
	r, err = getRecurrence(ctx, q, *t.RecurrenceID)
	return
}

// GetSeriesState compares task id with its series.
func (s *Store) GetSeriesState(ctx context.Context, id int64) (SeriesState, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SeriesState{}, err
	}
	defer tx.Rollback()
	t, subs, r, err := occurrence(ctx, tx, id)
	if err != nil {
		return SeriesState{}, err
	}
	later, err := upcomingOf(ctx, tx, r.ID, id, *t.PlanDate)
	if err != nil {
		return SeriesState{}, err
	}
	return SeriesState{Changed: seriesDiff(t, subtaskTitles(subs), r), Upcoming: len(later)}, nil
}

// ApplyToSeries makes the series create its occurrences like task id from now on, and brings
// the later ones that were not started in line. Only what differs from the series changes, and
// only where the later task still has the series' value: what the user changed in one of them
// stays. It returns how many tasks changed.
func (s *Store) ApplyToSeries(ctx context.Context, id int64) (int, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	t, subs, r, err := occurrence(ctx, tx, id)
	if err != nil {
		return 0, err
	}
	titles := subtaskTitles(subs)
	changed := seriesDiff(t, titles, r)
	if len(changed) == 0 {
		return 0, nil
	}
	later, err := upcomingOf(ctx, tx, r.ID, id, *t.PlanDate)
	if err != nil {
		return 0, err
	}
	now := nowUTC()
	updated := 0
	for _, o := range later {
		oSubs, err := listSubtasks(ctx, tx, o.ID)
		if err != nil {
			return 0, err
		}
		own := seriesDiff(o, subtaskTitles(oSubs), r)
		touched := false
		for _, f := range changed {
			if slices.Contains(own, f) {
				continue
			}
			touched = true
			switch f {
			case "title":
				o.Title = t.Title
			case "description":
				o.Description = t.Description
			case "priority":
				o.Priority = t.Priority
			case "project_id":
				o.ProjectID = t.ProjectID
			case "plan_time":
				o.PlanTime = t.PlanTime
			case "estimate_minutes":
				o.Estimate = t.Estimate
			case "tags":
				err = setTaskTags(ctx, tx, o.ID, t.Tags)
			case "subtasks":
				err = replaceSubtasks(ctx, tx, o.ID, oSubs, titles)
			}
			if err != nil {
				return 0, err
			}
		}
		if !touched {
			continue
		}
		if _, err := tx.ExecContext(ctx, `UPDATE tasks SET title = ?, description = ?, priority = ?, project_id = ?,
			plan_time = ?, estimate_minutes = ?, updated_at = ? WHERE id = ?`,
			o.Title, o.Description, o.Priority, o.ProjectID, o.PlanTime, o.Estimate, now, o.ID); err != nil {
			return 0, err
		}
		updated++
	}
	sj, err := jsonText(titles)
	if err != nil {
		return 0, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE recurrences SET title = ?, description = ?, priority = ?, project_id = ?,
		plan_time = ?, estimate_minutes = ?, tags = ?, subtasks = ?, updated_at = ? WHERE id = ?`,
		t.Title, t.Description, t.Priority, t.ProjectID, t.PlanTime, t.Estimate, joinTags(t.Tags), sj, now,
		r.ID); err != nil {
		return 0, err
	}
	return updated, tx.Commit()
}

// addSubtasks gives a task without a checklist one with these titles.
func addSubtasks(ctx context.Context, q querier, taskID int64, titles []string, done map[string]bool) error {
	for i, title := range titles {
		if _, err := q.ExecContext(ctx, `INSERT INTO subtasks (task_id, title, done, sort_order, created_at)
			VALUES (?, ?, ?, ?, ?)`, taskID, title, done[title], i, nowUTC()); err != nil {
			return err
		}
	}
	return nil
}

// replaceSubtasks gives a task a new checklist; steps that were in the old one stay checked.
func replaceSubtasks(ctx context.Context, q querier, taskID int64, old []Subtask, titles []string) error {
	done := map[string]bool{}
	for _, s := range old {
		done[s.Title] = done[s.Title] || s.Done
	}
	if _, err := q.ExecContext(ctx, `DELETE FROM subtasks WHERE task_id = ?`, taskID); err != nil {
		return err
	}
	return addSubtasks(ctx, q, taskID, titles, done)
}

// pauseSeries is for a project being archived: the untouched occurrences of its series after
// today are removed, and GenerateRecurring creates none until the project is active again.
// Days whose occurrence the user had deleted, moved, started or changed are remembered, so
// that they do not get a second one then.
func pauseSeries(ctx context.Context, q querier, projectID int64, today string) error {
	ids, err := idsOfProject(ctx, q, "recurrences", projectID)
	if err != nil {
		return err
	}
	for _, id := range ids {
		r, err := getRecurrence(ctx, q, id)
		if err != nil {
			return err
		}
		// The first occurrence is the user's own task; it stays even when it is ahead.
		from := max(today, r.StartDate)
		later, err := upcomingOf(ctx, q, id, 0, from)
		if err != nil {
			return err
		}
		removed := map[string]bool{}
		for _, t := range later {
			changed, err := changedByUser(ctx, q, t, r)
			if err != nil {
				return err
			}
			if changed || t.Status != StatusApproved {
				continue
			}
			if _, err := q.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, t.ID); err != nil {
				return err
			}
			removed[*t.PlanDate] = true
		}
		skip := []string{}
		for _, d := range r.SkipDays {
			if d > from {
				skip = append(skip, d)
			}
		}
		start := parseDay(r.StartDate)
		for d := parseDay(from).AddDate(0, 0, 1); d.Format(DateLayout) <= r.GeneratedThrough; d = d.AddDate(0, 0, 1) {
			day := d.Format(DateLayout)
			if occurs(r.rule(), start, d) && !removed[day] && !slices.Contains(skip, day) {
				skip = append(skip, day)
			}
		}
		sj, err := jsonText(skip)
		if err != nil {
			return err
		}
		if _, err := q.ExecContext(ctx, `UPDATE recurrences SET generated_through = ?, skip_days = ? WHERE id = ?`,
			min(from, r.GeneratedThrough), sj, id); err != nil {
			return err
		}
	}
	return nil
}
