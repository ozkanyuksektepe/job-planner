package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

// Memo is a note written on the notes page. Its date is the day it was written.
type Memo struct {
	ID        int64  `json:"id"`
	Date      string `json:"date"`
	ProjectID *int64 `json:"project_id"`
	Body      string `json:"body"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
}

const memoColumns = `id, date, project_id, body, created_at, updated_at`

func scanMemo(row interface{ Scan(...any) error }) (Memo, error) {
	var m Memo
	err := row.Scan(&m.ID, &m.Date, &m.ProjectID, &m.Body, &m.CreatedAt, &m.UpdatedAt)
	return m, err
}

// ListMemos returns all memos, newest first.
func (s *Store) ListMemos(ctx context.Context) ([]Memo, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+memoColumns+` FROM memos ORDER BY date DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Memo{}
	for rows.Next() {
		m, err := scanMemo(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, rows.Err()
}

func (s *Store) getMemo(ctx context.Context, id int64) (Memo, error) {
	m, err := scanMemo(s.db.QueryRowContext(ctx, `SELECT `+memoColumns+` FROM memos WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Memo{}, ErrNotFound
	}
	return m, err
}

func (s *Store) CreateMemo(ctx context.Context, date string, projectID *int64, body string) (Memo, error) {
	if err := validDate(date); err != nil {
		return Memo{}, err
	}
	if err := s.validateMemo(ctx, projectID, body); err != nil {
		return Memo{}, err
	}
	now := nowUTC()
	res, err := s.db.ExecContext(ctx,
		`INSERT INTO memos (date, project_id, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
		date, projectID, body, now, now)
	if err != nil {
		return Memo{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Memo{}, err
	}
	return s.getMemo(ctx, id)
}

// UpdateMemo replaces the text and project; the date stays the day it was written.
func (s *Store) UpdateMemo(ctx context.Context, id int64, projectID *int64, body string) (Memo, error) {
	if _, err := s.getMemo(ctx, id); err != nil {
		return Memo{}, err
	}
	if err := s.validateMemo(ctx, projectID, body); err != nil {
		return Memo{}, err
	}
	if _, err := s.db.ExecContext(ctx,
		`UPDATE memos SET project_id = ?, body = ?, updated_at = ? WHERE id = ?`,
		projectID, body, nowUTC(), id); err != nil {
		return Memo{}, err
	}
	return s.getMemo(ctx, id)
}

func (s *Store) DeleteMemo(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM memos WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Store) validateMemo(ctx context.Context, projectID *int64, body string) error {
	if strings.TrimSpace(body) == "" {
		return &ValidationError{"note is empty"}
	}
	if len(body) > maxDescLength*5 {
		return &ValidationError{"note is too long"}
	}
	if projectID != nil {
		ok, err := s.projectExists(ctx, *projectID)
		if err != nil {
			return err
		}
		if !ok {
			return &ValidationError{"project does not exist"}
		}
	}
	return nil
}
