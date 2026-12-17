// Package store holds all SQL access for jobPlanner.
package store

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// ValidationError is returned for bad input; the API maps it to 400.
type ValidationError struct{ Msg string }

func (e *ValidationError) Error() string { return e.Msg }

// ErrNotFound is returned when a row does not exist; the API maps it to 404.
var ErrNotFound = errors.New("not found")

const DateLayout = "2006-01-02"

type Store struct{ db *sql.DB }

func New(db *sql.DB) *Store { return &Store{db: db} }

// DaySummary is the per-day task count shown on the calendar.
type DaySummary struct {
	Date  string `json:"date"`
	Total int    `json:"total"`
	Done  int    `json:"done"`
}

// CalendarSummary returns task counts for every day in [from, to] that has at least one task.
// Cancelled tasks are not counted.
func (s *Store) CalendarSummary(ctx context.Context, from, to string) ([]DaySummary, error) {
	if err := validDate(from); err != nil {
		return nil, err
	}
	if err := validDate(to); err != nil {
		return nil, err
	}
	if from > to {
		return nil, &ValidationError{"'from' must not be after 'to'"}
	}

	rows, err := s.db.QueryContext(ctx, `
		SELECT plan_date,
		       COUNT(*),
		       SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END)
		FROM tasks
		WHERE plan_date BETWEEN ? AND ? AND status != 'cancelled'
		GROUP BY plan_date
		ORDER BY plan_date`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []DaySummary{}
	for rows.Next() {
		var d DaySummary
		if err := rows.Scan(&d.Date, &d.Total, &d.Done); err != nil {
			return nil, err
		}
		out = append(out, d)
	}
	return out, rows.Err()
}

func validDate(s string) error {
	if _, err := time.Parse(DateLayout, s); err != nil {
		return &ValidationError{"invalid date, expected YYYY-MM-DD: " + s}
	}
	return nil
}
