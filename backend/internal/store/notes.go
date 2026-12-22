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

const maxNoteLength = maxDescLength * 5

// GetDayNote returns the note for date; a day without a note gives an empty body.
func (s *Store) GetDayNote(ctx context.Context, date string) (DayNote, error) {
	if err := validDate(date); err != nil {
		return DayNote{}, err
	}
	return getDayNote(ctx, s.db, date)
}

func getDayNote(ctx context.Context, q querier, date string) (DayNote, error) {
	n := DayNote{Date: date}
	err := q.QueryRowContext(ctx, `SELECT body, updated_at FROM day_notes WHERE date = ?`, date).
		Scan(&n.Body, &n.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return n, nil
	}
	return n, err
}

// saveDayNote writes n and stamps it.
func saveDayNote(ctx context.Context, q querier, n *DayNote) error {
	n.UpdatedAt = nowUTC()
	_, err := q.ExecContext(ctx, `
		INSERT INTO day_notes (date, body, updated_at) VALUES (?, ?, ?)
		ON CONFLICT(date) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
		n.Date, n.Body, n.UpdatedAt)
	return err
}

// PutDayNote saves the note for date; a blank body moves the note to the trash.
func (s *Store) PutDayNote(ctx context.Context, date, body string) (DayNote, error) {
	if err := validDate(date); err != nil {
		return DayNote{}, err
	}
	if len(body) > maxNoteLength {
		return DayNote{}, &ValidationError{"note is too long"}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return DayNote{}, err
	}
	defer tx.Rollback()
	n := DayNote{Date: date}
	if strings.TrimSpace(body) == "" {
		old, err := getDayNote(ctx, tx, date)
		if err != nil {
			return DayNote{}, err
		}
		if old.Body != "" {
			if _, err := putInTrash(ctx, tx, TrashDayNote, 0, old, "[]"); err != nil {
				return DayNote{}, err
			}
			if _, err := tx.ExecContext(ctx, `DELETE FROM day_notes WHERE date = ?`, date); err != nil {
				return DayNote{}, err
			}
			if err := purgeTrash(ctx, tx); err != nil {
				return DayNote{}, err
			}
		}
		return n, tx.Commit()
	}
	n.Body = body
	if err := saveDayNote(ctx, tx, &n); err != nil {
		return DayNote{}, err
	}
	// The same text back again (undone in the text box, say): it was not deleted after all.
	if _, err := tx.ExecContext(ctx, `DELETE FROM trash WHERE kind = ? AND json_extract(task, '$.date') = ?
		AND json_extract(task, '$.body') = ?`, TrashDayNote, date, body); err != nil {
		return DayNote{}, err
	}
	return n, tx.Commit()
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
