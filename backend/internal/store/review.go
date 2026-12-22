package store

import "context"

// Review sums up one span of days (normally a week) for the weekly review.
type Review struct {
	From string `json:"from"`
	To   string `json:"to"`
	// Tasks completed in the span (by local completion day), in completion order.
	Completed []Task `json:"completed"`
	// Open tasks planned on or before the span's last day: what slipped.
	Open []Task `json:"open"`
	// Open tasks put off at least twice, most postponed first.
	Postponed []Task `json:"postponed"`
	// The span's plan and how much of it got done, with estimates in minutes: tasks planned in
	// the span plus those put off out of it once it had begun, so moving a task on does not make
	// the plan look kept. One put off counts as done only if it was still done by the span's end.
	// Cancelled tasks are left out.
	PlannedCount   int `json:"planned_count"`
	PlannedDone    int `json:"planned_done"`
	PlannedMinutes int `json:"planned_minutes"`
	DoneMinutes    int `json:"done_minutes"`
	// Tasks created in the span.
	Created int `json:"created"`
	// Tasks completed in the span per project (projectless ones are left out).
	Projects []ProjectCount `json:"projects"`
}

type ProjectCount struct {
	ProjectID int64 `json:"project_id"`
	Done      int   `json:"done"`
}

const reviewPostponedMin = 2

// WeeklyReview gathers the review of [from, to].
func (s *Store) WeeklyReview(ctx context.Context, from, to string) (Review, error) {
	r := Review{From: from, To: to}
	if err := validDate(from); err != nil {
		return r, err
	}
	if err := validDate(to); err != nil {
		return r, err
	}
	if to < from {
		return r, &ValidationError{"to is before from"}
	}
	var err error
	if r.Completed, err = queryTasks(ctx, s.db, `status = 'done' AND completed_at IS NOT NULL
		AND date(completed_at, 'localtime') BETWEEN ? AND ? ORDER BY completed_at`, from, to); err != nil {
		return r, err
	}
	if r.Open, err = queryTasks(ctx, s.db, `status IN ('draft', 'approved', 'in_progress') AND plan_date <= ?
		ORDER BY plan_date, sort_order, id`, to); err != nil {
		return r, err
	}
	if r.Postponed, err = queryTasks(ctx, s.db, `status IN ('draft', 'approved', 'in_progress') AND postpone_count >= ?
		ORDER BY postpone_count DESC, plan_date IS NULL, plan_date LIMIT 8`, reviewPostponedMin); err != nil {
		return r, err
	}

	if err := s.db.QueryRowContext(ctx, `
		SELECT COUNT(*), COALESCE(SUM(done), 0),
		       COALESCE(SUM(estimate_minutes), 0), COALESCE(SUM(CASE WHEN done THEN estimate_minutes END), 0)
		FROM (
			SELECT estimate_minutes, status = 'done' AND (COALESCE(plan_date BETWEEN ?1 AND ?2, 0)
			       OR date(completed_at, 'localtime') <= ?2) AS done
			FROM tasks
			WHERE status != 'cancelled' AND (plan_date BETWEEN ?1 AND ?2 OR EXISTS (
				SELECT 1 FROM postponements p
				WHERE p.task_id = tasks.id AND p.from_date BETWEEN ?1 AND ?2
				  AND (p.to_date IS NULL OR p.to_date > ?2)
				  AND date(p.moved_at, 'localtime') >= ?1))
		)`, from, to).
		Scan(&r.PlannedCount, &r.PlannedDone, &r.PlannedMinutes, &r.DoneMinutes); err != nil {
		return r, err
	}
	if err := s.db.QueryRowContext(ctx, `
		SELECT COUNT(*) FROM tasks WHERE date(created_at, 'localtime') BETWEEN ? AND ?`, from, to).
		Scan(&r.Created); err != nil {
		return r, err
	}

	rows, err := s.db.QueryContext(ctx, `
		SELECT project_id, COUNT(*) FROM tasks
		WHERE project_id IS NOT NULL AND status = 'done' AND completed_at IS NOT NULL
		  AND date(completed_at, 'localtime') BETWEEN ? AND ?
		GROUP BY project_id ORDER BY COUNT(*) DESC`, from, to)
	if err != nil {
		return r, err
	}
	defer rows.Close()
	r.Projects = []ProjectCount{}
	for rows.Next() {
		var pc ProjectCount
		if err := rows.Scan(&pc.ProjectID, &pc.Done); err != nil {
			return r, err
		}
		r.Projects = append(r.Projects, pc)
	}
	return r, rows.Err()
}

// queryTasks returns the tasks matching a WHERE clause (which may end in ORDER BY / LIMIT).
func queryTasks(ctx context.Context, q querier, where string, args ...any) ([]Task, error) {
	rows, err := q.QueryContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE `+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Task{}
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}
