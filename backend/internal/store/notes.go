package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

type DayNote struct {
	Date      string `json:"date"`
	Body      string `json:"body"`
	UpdatedAt string `json:"updated_at"`
}

// GetDayNote returns the note for date; a day without a note gives an empty body.
func (s *Store) GetDayNote(ctx context.Context, date string) (DayNote, error) {
	if err := validDate(date); err != nil {
		return DayNote{}, err
	}
	n := DayNote{Date: date}
	err := s.db.QueryRowContext(ctx, `SELECT body, updated_at FROM day_notes WHERE date = ?`, date).
		Scan(&n.Body, &n.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return n, nil
	}
	return n, err
}

// PutDayNote saves the note for date; a blank body deletes it.
func (s *Store) PutDayNote(ctx context.Context, date, body string) (DayNote, error) {
	if err := validDate(date); err != nil {
		return DayNote{}, err
	}
	if len(body) > maxDescLength*5 {
		return DayNote{}, &ValidationError{"note is too long"}
	}
	if strings.TrimSpace(body) == "" {
		if _, err := s.db.ExecContext(ctx, `DELETE FROM day_notes WHERE date = ?`, date); err != nil {
			return DayNote{}, err
		}
		return DayNote{Date: date}, nil
	}
	now := nowUTC()
	_, err := s.db.ExecContext(ctx, `
		INSERT INTO day_notes (date, body, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(date) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
		date, body, now)
	if err != nil {
		return DayNote{}, err
	}
	return DayNote{Date: date, Body: body, UpdatedAt: now}, nil
}

// ListDayNotes returns all notes, newest day first.
func (s *Store) ListDayNotes(ctx context.Context) ([]DayNote, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT date, body, updated_at FROM day_notes ORDER BY date DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []DayNote{}
	for rows.Next() {
		var n DayNote
		if err := rows.Scan(&n.Date, &n.Body, &n.UpdatedAt); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}
