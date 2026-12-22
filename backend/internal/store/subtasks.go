package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

// Subtask is one step of a task's checklist.
type Subtask struct {
	ID        int64  `json:"id"`
	TaskID    int64  `json:"task_id"`
	Title     string `json:"title"`
	Done      bool   `json:"done"`
	SortOrder int    `json:"sort_order"`
	CreatedAt string `json:"created_at"`
}

// SubtaskPatch lists the fields to change; nil means "leave as is".
type SubtaskPatch struct {
	Title *string
	Done  *bool
}

const subtaskColumns = `id, task_id, title, done, sort_order, created_at`

func scanSubtask(row interface{ Scan(...any) error }) (Subtask, error) {
	var s Subtask
	err := row.Scan(&s.ID, &s.TaskID, &s.Title, &s.Done, &s.SortOrder, &s.CreatedAt)
	return s, err
}

func cleanSubtaskTitle(title string) (string, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return "", &ValidationError{"title is required"}
	}
	if len([]rune(title)) > maxTitleLen {
		return "", &ValidationError{"title is too long"}
	}
	return title, nil
}

// ListSubtasks returns a task's checklist in order.
func (s *Store) ListSubtasks(ctx context.Context, taskID int64) ([]Subtask, error) {
	return listSubtasks(ctx, s.db, taskID)
}

func listSubtasks(ctx context.Context, q querier, taskID int64) ([]Subtask, error) {
	if _, err := getTask(ctx, q, taskID); err != nil {
		return nil, err
	}
	rows, err := q.QueryContext(ctx, `SELECT `+subtaskColumns+` FROM subtasks WHERE task_id = ?
		ORDER BY sort_order, id`, taskID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Subtask{}
	for rows.Next() {
		st, err := scanSubtask(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, st)
	}
	return out, rows.Err()
}

func getSubtask(ctx context.Context, q querier, id int64) (Subtask, error) {
	st, err := scanSubtask(q.QueryRowContext(ctx, `SELECT `+subtaskColumns+` FROM subtasks WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Subtask{}, ErrNotFound
	}
	return st, err
}

// CreateSubtask adds a step at the end of a task's checklist.
func (s *Store) CreateSubtask(ctx context.Context, taskID int64, title string) (Subtask, error) {
	title, err := cleanSubtaskTitle(title)
	if err != nil {
		return Subtask{}, err
	}
	if _, err := s.GetTask(ctx, taskID); err != nil {
		return Subtask{}, err
	}
	res, err := s.db.ExecContext(ctx, `INSERT INTO subtasks (task_id, title, sort_order, created_at)
		VALUES (?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM subtasks WHERE task_id = ?), ?)`,
		taskID, title, taskID, nowUTC())
	if err != nil {
		return Subtask{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Subtask{}, err
	}
	return getSubtask(ctx, s.db, id)
}

func (s *Store) UpdateSubtask(ctx context.Context, id int64, p SubtaskPatch) (Subtask, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Subtask{}, err
	}
	defer tx.Rollback()
	st, err := getSubtask(ctx, tx, id)
	if err != nil {
		return Subtask{}, err
	}
	if p.Title != nil {
		if st.Title, err = cleanSubtaskTitle(*p.Title); err != nil {
			return Subtask{}, err
		}
	}
	if p.Done != nil {
		st.Done = *p.Done
	}
	if _, err := tx.ExecContext(ctx, `UPDATE subtasks SET title = ?, done = ? WHERE id = ?`,
		st.Title, st.Done, id); err != nil {
		return Subtask{}, err
	}
	return st, tx.Commit()
}

func (s *Store) DeleteSubtask(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM subtasks WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// AllSubtasks returns every subtask, for the export.
func (s *Store) AllSubtasks(ctx context.Context) ([]Subtask, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+subtaskColumns+` FROM subtasks ORDER BY task_id, sort_order, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Subtask{}
	for rows.Next() {
		st, err := scanSubtask(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, st)
	}
	return out, rows.Err()
}
