package store

import (
	"context"
	"time"
)

type DayCount struct {
	Date  string `json:"date"`
	Count int    `json:"count"`
}

type Stats struct {
	// Every status with its task count (zero included).
	ByStatus map[string]int `json:"by_status"`
	// Open (draft/approved/in_progress) tasks planned before today.
	Overdue int `json:"overdue"`
	// Open tasks planned for today.
	DueToday int `json:"due_today"`
	// Tasks completed on each of the last N days (oldest first, every day present).
	CompletedByDay []DayCount `json:"completed_by_day"`
	// Tasks created in the same window.
	CreatedInRange int `json:"created_in_range"`
}

// Stats summarizes tasks as of today (the client's local date), with a window of `days` days ending today.
func (s *Store) Stats(ctx context.Context, today string, days int) (Stats, error) {
	if err := validDate(today); err != nil {
		return Stats{}, err
	}
	if days < 1 || days > 366 {
		return Stats{}, &ValidationError{"days must be between 1 and 366"}
	}
	end, _ := time.Parse(DateLayout, today)
	from := end.AddDate(0, 0, -(days - 1)).Format(DateLayout)

	st := Stats{ByStatus: map[string]int{}}
	for _, status := range []string{StatusDraft, StatusApproved, StatusInProgress, StatusDone, StatusCancelled} {
		st.ByStatus[status] = 0
	}

	rows, err := s.db.QueryContext(ctx, `SELECT status, COUNT(*) FROM tasks GROUP BY status`)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var status string
		var n int
		if err := rows.Scan(&status, &n); err != nil {
			rows.Close()
			return st, err
		}
		st.ByStatus[status] = n
	}
	rows.Close()

	err = s.db.QueryRowContext(ctx, `
		SELECT COALESCE(SUM(plan_date < ?), 0), COALESCE(SUM(plan_date = ?), 0)
		FROM tasks WHERE status IN ('draft', 'approved', 'in_progress') AND plan_date IS NOT NULL`,
		today, today).Scan(&st.Overdue, &st.DueToday)
	if err != nil {
		return st, err
	}

	// Timestamps are stored in UTC; the server runs on the user's machine, so 'localtime' is their day.
	counts := map[string]int{}
	rows, err = s.db.QueryContext(ctx, `
		SELECT date(completed_at, 'localtime') AS d, COUNT(*)
		FROM tasks
		WHERE status = 'done' AND completed_at IS NOT NULL
		  AND date(completed_at, 'localtime') BETWEEN ? AND ?
		GROUP BY d`, from, today)
	if err != nil {
		return st, err
	}
	for rows.Next() {
		var d string
		var n int
		if err := rows.Scan(&d, &n); err != nil {
			rows.Close()
			return st, err
		}
		counts[d] = n
	}
	rows.Close()

	for i := 0; i < days; i++ {
		d := end.AddDate(0, 0, -(days - 1 - i)).Format(DateLayout)
		st.CompletedByDay = append(st.CompletedByDay, DayCount{Date: d, Count: counts[d]})
	}

	err = s.db.QueryRowContext(ctx, `
		SELECT COUNT(*) FROM tasks WHERE date(created_at, 'localtime') BETWEEN ? AND ?`, from, today).
		Scan(&st.CreatedInRange)
	return st, err
}
