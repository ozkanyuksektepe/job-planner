package store

import (
	"context"

	"time"
)

// Repeat frequencies. Weekly repeats on the series' first weekday, monthly on its day of
// the month (the month's last day when that month is shorter).
const (
	RepeatDaily    = "daily"
	RepeatWeekdays = "weekdays" // Monday to Friday
	RepeatWeekly   = "weekly"
	RepeatMonthly  = "monthly"
)

// MaxRepeatAhead caps how far ahead occurrences are created.
const MaxRepeatAhead = 366

func validRepeat(freq string) bool {
	switch freq {
	case RepeatDaily, RepeatWeekdays, RepeatWeekly, RepeatMonthly:
		return true
	}
	return false
}

// Recurrence is a repeating task's rule and template.
type Recurrence struct {
	ID               int64   `json:"id"`
	Freq             string  `json:"freq"`
	StartDate        string  `json:"start_date"`
	GeneratedThrough string  `json:"generated_through"`
	ProjectID        *int64  `json:"project_id"`
	Title            string  `json:"title"`
	Description      string  `json:"description"`
	Priority         int     `json:"priority"`
	PlanTime         *string `json:"plan_time"`
	Estimate         *int    `json:"estimate_minutes"`
}

// occurs reports whether a series of freq that started on start has an occurrence on d.
func occurs(freq string, start, d time.Time) bool {
	switch freq {
	case RepeatDaily:
		return true
	case RepeatWeekdays:
		return d.Weekday() != time.Saturday && d.Weekday() != time.Sunday
	case RepeatWeekly:
		return d.Weekday() == start.Weekday()
	case RepeatMonthly:
		day := start.Day()
		if last := time.Date(d.Year(), d.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day(); day > last {
			day = last
		}
		return d.Day() == day
	}
	return false
}

func parseDay(s string) time.Time {
	d, _ := time.Parse(DateLayout, s)
	return d
}

// SetRepeat makes task id repeat with freq from its day on, changes its series to freq, or,
// with freq "", ends its series. The task itself is the series' first occurrence and keeps
// its fields; the series uses them as its template. On a change or an end, occurrences after
// this task that were not started yet (draft or approved) are removed. New occurrences are
// created by GenerateRecurring.
func (s *Store) SetRepeat(ctx context.Context, id int64, freq string) (Task, error) {
	if freq != "" && !validRepeat(freq) {
		return Task{}, &ValidationError{"invalid repeat: " + freq}
	}
	t, err := s.GetTask(ctx, id)
	if err != nil {
		return Task{}, err
	}
	if freq != "" && t.PlanDate == nil {
		return Task{}, &ValidationError{"an undated task cannot repeat"}
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Task{}, err
	}
	defer tx.Rollback()
	now := nowUTC()

	if t.RecurrenceID != nil {
		day := ""
		if t.PlanDate != nil {
			day = *t.PlanDate
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM tasks WHERE recurrence_id = ? AND id != ?
			AND plan_date > ? AND status IN ('draft', 'approved')`, *t.RecurrenceID, id, day); err != nil {
			return Task{}, err
		}
	}
	switch {
	case freq == "" && t.RecurrenceID != nil:
		// Earlier occurrences stay, as plain tasks (ON DELETE SET NULL).
		if _, err := tx.ExecContext(ctx, `DELETE FROM recurrences WHERE id = ?`, *t.RecurrenceID); err != nil {
			return Task{}, err
		}
	case freq != "" && t.RecurrenceID != nil:
		if _, err := tx.ExecContext(ctx, `UPDATE recurrences SET freq = ?, start_date = ?, generated_through = ?,
			project_id = ?, title = ?, description = ?, priority = ?, plan_time = ?, estimate_minutes = ?,
			updated_at = ? WHERE id = ?`,
			freq, *t.PlanDate, *t.PlanDate, t.ProjectID, t.Title, t.Description, t.Priority, t.PlanTime, t.Estimate, now,
			*t.RecurrenceID); err != nil {
			return Task{}, err
		}
	case freq != "":
		res, err := tx.ExecContext(ctx, `INSERT INTO recurrences (freq, start_date, generated_through,
			project_id, title, description, priority, plan_time, estimate_minutes, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			freq, *t.PlanDate, *t.PlanDate, t.ProjectID, t.Title, t.Description, t.Priority, t.PlanTime, t.Estimate,
			now, now)
		if err != nil {
			return Task{}, err
		}
		rid, err := res.LastInsertId()
		if err != nil {
			return Task{}, err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE tasks SET recurrence_id = ?, updated_at = ? WHERE id = ?`,
			rid, now, id); err != nil {
			return Task{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, id)
}

// GenerateRecurring creates the occurrences of every series up to and including through
// (at most MaxRepeatAhead days after today). Occurrences are never created before today:
// days the app was not opened are skipped rather than piling up as overdue tasks. Each day
// is generated once, so a deleted or moved occurrence does not come back. New occurrences
// are approved and go to the bottom of their day.
func (s *Store) GenerateRecurring(ctx context.Context, today, through string) error {
	if err := validDate(today); err != nil {
		return err
	}
	if err := validDate(through); err != nil {
		return err
	}
	if limit := parseDay(today).AddDate(0, 0, MaxRepeatAhead).Format(DateLayout); through > limit {
		through = limit
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	rows, err := tx.QueryContext(ctx, `SELECT `+recurrenceColumns+` FROM recurrences WHERE generated_through < ?`, through)
	if err != nil {
		return err
	}
	var due []Recurrence
	for rows.Next() {
		var r Recurrence
		r, err := scanRecurrence(rows)
		if err != nil {
			rows.Close()
			return err
		}
		due = append(due, r)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	if len(due) == 0 {
		return nil
	}

	now := nowUTC()
	end := parseDay(through)
	for _, r := range due {
		start := parseDay(r.StartDate)
		d := parseDay(r.GeneratedThrough).AddDate(0, 0, 1)
		if t := parseDay(today); d.Before(t) {
			d = t
		}
		for ; !d.After(end); d = d.AddDate(0, 0, 1) {
			if !occurs(r.Freq, start, d) {
				continue
			}
			day := d.Format(DateLayout)
			if _, err := tx.ExecContext(ctx, `
				INSERT INTO tasks (project_id, title, description, status, priority, plan_date, plan_time,
				                   estimate_minutes, sort_order, approved_at, created_at, updated_at, recurrence_id)
				VALUES (?, ?, ?, 'approved', ?, ?, ?, ?,
				        (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tasks WHERE plan_date = ?),
				        ?, ?, ?, ?)`,
				r.ProjectID, r.Title, r.Description, r.Priority, day, r.PlanTime, r.Estimate, day, now, now, now,
				r.ID); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx, `UPDATE recurrences SET generated_through = ? WHERE id = ?`,
			through, r.ID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

const recurrenceColumns = `id, freq, start_date, generated_through, project_id, title, description,
	priority, plan_time, estimate_minutes`

func scanRecurrence(row interface{ Scan(...any) error }) (Recurrence, error) {
	var r Recurrence
	err := row.Scan(&r.ID, &r.Freq, &r.StartDate, &r.GeneratedThrough, &r.ProjectID, &r.Title,
		&r.Description, &r.Priority, &r.PlanTime, &r.Estimate)
	return r, err
}

// ListRecurrences returns every series, oldest first.
func (s *Store) ListRecurrences(ctx context.Context) ([]Recurrence, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+recurrenceColumns+` FROM recurrences ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Recurrence{}
	for rows.Next() {
		r, err := scanRecurrence(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
