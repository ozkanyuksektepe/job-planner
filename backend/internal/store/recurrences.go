package store

import (
	"context"
	"encoding/json"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Repeat frequencies. Weekly repeats on the series' first weekday (or the rule's weekdays),
// monthly on its day of the month (the month's last day when that month is shorter) or on
// its weekday in a given week of the month. Every frequency but weekdays takes an interval.
const (
	RepeatDaily    = "daily"
	RepeatWeekdays = "weekdays" // Monday to Friday
	RepeatWeekly   = "weekly"
	RepeatMonthly  = "monthly"
)

// MaxRepeatAhead caps how far ahead occurrences are created.
const MaxRepeatAhead = 366

// MaxRepeatInterval caps "every N …".
const MaxRepeatInterval = 99

// RepeatRule is how a series repeats. Freq "" means no repeat.
type RepeatRule struct {
	Freq     string `json:"repeat"`
	Interval int    `json:"interval"` // every N days/weeks/months; 0 is taken as 1
	Weekdays []int  `json:"weekdays"` // weekly: ISO weekdays (Mon=1 … Sun=7); empty = the first day's
	// monthly: the first day's weekday in week 1–4 of the month, or -1 for the last one;
	// nil = the first day's day of the month
	MonthWeek *int `json:"month_week"`
}

// normalize checks the rule and drops what does not apply to its frequency.
func (r *RepeatRule) normalize() error {
	if r.Freq == "" {
		*r = RepeatRule{}
		return nil
	}
	if !validRepeat(r.Freq) {
		return &ValidationError{"invalid repeat: " + r.Freq}
	}
	if r.Interval == 0 {
		r.Interval = 1
	}
	if r.Interval < 1 || r.Interval > MaxRepeatInterval {
		return &ValidationError{"interval must be 1–99"}
	}
	if r.Freq == RepeatWeekdays {
		r.Interval = 1
	}
	if r.Freq != RepeatWeekly {
		r.Weekdays = nil
	}
	if r.Freq != RepeatMonthly {
		r.MonthWeek = nil
	}
	seen := map[int]bool{}
	days := []int{}
	for _, d := range r.Weekdays {
		if d < 1 || d > 7 {
			return &ValidationError{"weekdays are 1 (Monday) to 7 (Sunday)"}
		}
		if !seen[d] {
			seen[d] = true
			days = append(days, d)
		}
	}
	sort.Ints(days)
	r.Weekdays = days
	if r.MonthWeek != nil {
		if w := *r.MonthWeek; w != -1 && (w < 1 || w > 4) {
			return &ValidationError{"month_week is 1–4 or -1 (last)"}
		}
	}
	return nil
}

func formatWeekdays(days []int) string {
	parts := make([]string, len(days))
	for i, d := range days {
		parts[i] = strconv.Itoa(d)
	}
	return strings.Join(parts, ",")
}

func parseWeekdays(s string) []int {
	out := []int{}
	for _, p := range strings.Split(s, ",") {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil {
			out = append(out, n)
		}
	}
	return out
}

func isoWeekday(d time.Time) int {
	if d.Weekday() == time.Sunday {
		return 7
	}
	return int(d.Weekday())
}

func validRepeat(freq string) bool {
	switch freq {
	case RepeatDaily, RepeatWeekdays, RepeatWeekly, RepeatMonthly:
		return true
	}
	return false
}

// Recurrence is a repeating task's rule and template.
type Recurrence struct {
	ID               int64    `json:"id"`
	Freq             string   `json:"freq"`
	StartDate        string   `json:"start_date"`
	GeneratedThrough string   `json:"generated_through"`
	ProjectID        *int64   `json:"project_id"`
	Title            string   `json:"title"`
	Description      string   `json:"description"`
	Priority         int      `json:"priority"`
	PlanTime         *string  `json:"plan_time"`
	Estimate         *int     `json:"estimate_minutes"`
	Interval         int      `json:"interval"`
	Weekdays         []int    `json:"weekdays"`
	MonthWeek        *int     `json:"month_week"`
	Tags             []string `json:"tags"`
	Subtasks         []string `json:"subtasks"`
	SkipDays         []string `json:"skip_days"` // see pauseSeries
}

func (r Recurrence) rule() RepeatRule {
	return RepeatRule{Freq: r.Freq, Interval: r.Interval, Weekdays: r.Weekdays, MonthWeek: r.MonthWeek}
}

// occurs reports whether a series with rule r that started on start has an occurrence on d
// (d is not before start).
func occurs(r RepeatRule, start, d time.Time) bool {
	n := r.Interval
	if n < 1 {
		n = 1
	}
	switch r.Freq {
	case RepeatDaily:
		return daysBetween(start, d)%n == 0
	case RepeatWeekdays:
		return d.Weekday() != time.Saturday && d.Weekday() != time.Sunday
	case RepeatWeekly:
		// Weeks count from the Monday of the first week, so "every 2 weeks on Mon and Thu" works.
		weeks := daysBetween(mondayOf(start), mondayOf(d)) / 7
		if weeks%n != 0 {
			return false
		}
		if len(r.Weekdays) == 0 {
			return d.Weekday() == start.Weekday()
		}
		for _, w := range r.Weekdays {
			if isoWeekday(d) == w {
				return true
			}
		}
		return false
	case RepeatMonthly:
		months := (d.Year()-start.Year())*12 + int(d.Month()-start.Month())
		if months%n != 0 {
			return false
		}
		last := time.Date(d.Year(), d.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
		if r.MonthWeek != nil {
			if d.Weekday() != start.Weekday() {
				return false
			}
			if *r.MonthWeek == -1 {
				return d.Day()+7 > last
			}
			return (d.Day()-1)/7+1 == *r.MonthWeek
		}
		day := start.Day()
		if day > last {
			day = last
		}
		return d.Day() == day
	}
	return false
}

func daysBetween(a, b time.Time) int {
	return int(b.Sub(a).Hours()/24 + 0.5)
}

func mondayOf(d time.Time) time.Time {
	return d.AddDate(0, 0, -(isoWeekday(d) - 1))
}

func parseDay(s string) time.Time {
	d, _ := time.Parse(DateLayout, s)
	return d
}

// SetRepeat makes task id repeat with freq from its day on, changes its series to freq, or,
// with freq "", ends its series. The task itself is the series' first occurrence and keeps
// its fields; the series uses them as its template. On a change or an end, occurrences after
// this task that were not started yet (draft or approved) are removed; those the user had
// changed go to the trash. New occurrences are
// created by GenerateRecurring.
func (s *Store) SetRepeat(ctx context.Context, id int64, freq string) (Task, error) {
	return s.SetRepeatRule(ctx, id, RepeatRule{Freq: freq})
}

// SetRepeatRule is SetRepeat with a full rule (interval, weekdays, week of the month).
func (s *Store) SetRepeatRule(ctx context.Context, id int64, rule RepeatRule) (Task, error) {
	if err := rule.normalize(); err != nil {
		return Task{}, err
	}
	freq := rule.Freq
	wd := formatWeekdays(rule.Weekdays)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Task{}, err
	}
	defer tx.Rollback()
	t, err := getTask(ctx, tx, id)
	if err != nil {
		return Task{}, err
	}
	if freq != "" && t.PlanDate == nil {
		return Task{}, &ValidationError{"an undated task cannot repeat"}
	}
	now := nowUTC()
	subs, err := listSubtasks(ctx, tx, id)
	if err != nil {
		return Task{}, err
	}
	sj, err := jsonText(subtaskTitles(subs))
	if err != nil {
		return Task{}, err
	}

	if t.RecurrenceID != nil {
		day := ""
		if t.PlanDate != nil {
			day = *t.PlanDate
		}
		if err := removeUpcoming(ctx, tx, *t.RecurrenceID, id, day); err != nil {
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
		if _, err := tx.ExecContext(ctx, `UPDATE recurrences SET freq = ?, interval = ?, weekdays = ?, month_week = ?,
			start_date = ?, generated_through = ?,
			project_id = ?, title = ?, description = ?, priority = ?, plan_time = ?, estimate_minutes = ?,
			tags = ?, subtasks = ?, skip_days = '[]', updated_at = ? WHERE id = ?`,
			freq, rule.Interval, wd, rule.MonthWeek,
			*t.PlanDate, *t.PlanDate, t.ProjectID, t.Title, t.Description, t.Priority, t.PlanTime, t.Estimate,
			joinTags(t.Tags), sj, now,
			*t.RecurrenceID); err != nil {
			return Task{}, err
		}
	case freq != "":
		res, err := tx.ExecContext(ctx, `INSERT INTO recurrences (freq, interval, weekdays, month_week,
			start_date, generated_through,
			project_id, title, description, priority, plan_time, estimate_minutes, tags, subtasks, created_at, updated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			freq, rule.Interval, wd, rule.MonthWeek,
			*t.PlanDate, *t.PlanDate, t.ProjectID, t.Title, t.Description, t.Priority, t.PlanTime, t.Estimate,
			joinTags(t.Tags), sj, now, now)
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

// removeUpcoming removes a series' occurrences after day that were not started, except task
// keep. Ones the user changed (text, checklist, day…) are moved to the trash; the rest are
// plain copies of the template and are simply deleted.
func removeUpcoming(ctx context.Context, q querier, seriesID, keep int64, day string) error {
	r, err := getRecurrence(ctx, q, seriesID)
	if err != nil {
		return err
	}
	upcoming, err := upcomingOf(ctx, q, seriesID, keep, day)
	if err != nil {
		return err
	}
	for _, t := range upcoming {
		changed, err := changedByUser(ctx, q, t, r)
		if err != nil {
			return err
		}
		if changed {
			err = trashTask(ctx, q, t.ID)
		} else {
			_, err = q.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, t.ID)
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// changedByUser reports whether an occurrence differs from what its series created.
func changedByUser(ctx context.Context, q querier, t Task, r Recurrence) (bool, error) {
	subs, err := listSubtasks(ctx, q, t.ID)
	if err != nil {
		return false, err
	}
	moved := t.PlanDate == nil || !occurs(r.rule(), parseDay(r.StartDate), parseDay(*t.PlanDate))
	return moved || t.PostponeCount > 0 || t.SubtasksDone > 0 ||
		len(seriesDiff(t, subtaskTitles(subs), r)) > 0, nil
}

func samePtr[T comparable](a, b *T) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// GenerateRecurring creates the occurrences of every series up to and including through
// (at most MaxRepeatAhead days after today). Occurrences are never created before today:
// days the app was not opened are skipped rather than piling up as overdue tasks. Each day
// is generated once, so a deleted or moved occurrence does not come back. New occurrences
// are approved and go to the bottom of their day. Series of an archived project are paused.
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

	rows, err := tx.QueryContext(ctx, `SELECT `+recurrenceColumns+` FROM recurrences WHERE generated_through < ?
		AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.id = recurrences.project_id AND p.archived)`, through)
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
			if !occurs(r.rule(), start, d) {
				continue
			}
			day := d.Format(DateLayout)
			if slices.Contains(r.SkipDays, day) {
				continue
			}
			// After a rule change the days ahead are generated anew; one whose occurrence was
			// already started or closed (and so was kept) must not get a second one.
			var kept bool
			if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM tasks WHERE recurrence_id = ?
				AND plan_date = ? AND status NOT IN ('draft', 'approved'))`, r.ID, day).Scan(&kept); err != nil {
				return err
			}
			if kept {
				continue
			}
			res, err := tx.ExecContext(ctx, `
				INSERT INTO tasks (project_id, title, description, status, priority, plan_date, plan_time,
				                   estimate_minutes, sort_order, approved_at, created_at, updated_at, recurrence_id)
				VALUES (?, ?, ?, 'approved', ?, ?, ?, ?,
				        (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tasks WHERE plan_date = ?),
				        ?, ?, ?, ?)`,
				r.ProjectID, r.Title, r.Description, r.Priority, day, r.PlanTime, r.Estimate, day, now, now, now,
				r.ID)
			if err != nil {
				return err
			}
			tid, err := res.LastInsertId()
			if err != nil {
				return err
			}
			if err := setTaskTags(ctx, tx, tid, r.Tags); err != nil {
				return err
			}
			if err := addSubtasks(ctx, tx, tid, r.Subtasks, nil); err != nil {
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
	priority, plan_time, estimate_minutes, interval, weekdays, month_week, tags, subtasks, skip_days`

func scanRecurrence(row interface{ Scan(...any) error }) (Recurrence, error) {
	var r Recurrence
	var wd, tags, subs, skip string
	err := row.Scan(&r.ID, &r.Freq, &r.StartDate, &r.GeneratedThrough, &r.ProjectID, &r.Title,
		&r.Description, &r.Priority, &r.PlanTime, &r.Estimate, &r.Interval, &wd, &r.MonthWeek, &tags, &subs, &skip)
	if err != nil {
		return r, err
	}
	r.Weekdays = parseWeekdays(wd)
	r.Tags = splitTags(tags)
	if err := json.Unmarshal([]byte(subs), &r.Subtasks); err != nil {
		return r, err
	}
	return r, json.Unmarshal([]byte(skip), &r.SkipDays)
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
