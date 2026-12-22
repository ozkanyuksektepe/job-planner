package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"time"
)

// TrashDays is how long a deleted task stays restorable.
const TrashDays = 30

// TrashItem is a deleted task as it was when deleted.
type TrashItem struct {
	ID        int64  `json:"id"`
	DeletedAt string `json:"deleted_at"`
	Task      Task   `json:"task"`
}

// trashTask snapshots the task and its subtasks into the trash and removes it.
func trashTask(ctx context.Context, q querier, id int64) error {
	t, err := getTask(ctx, q, id)
	if err != nil {
		return err
	}
	subs, err := listSubtasks(ctx, q, id)
	if err != nil {
		return err
	}
	tj, err := json.Marshal(t)
	if err != nil {
		return err
	}
	sj, err := json.Marshal(subs)
	if err != nil {
		return err
	}
	if _, err := q.ExecContext(ctx, `INSERT INTO trash (task_id, task, subtasks, deleted_at) VALUES (?, ?, ?, ?)`,
		id, string(tj), string(sj), nowUTC()); err != nil {
		return err
	}
	_, err = q.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, id)
	return err
}

type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// purgeTrash drops what has been in the trash longer than TrashDays, and the postponement
// history of tasks that are gone for good.
func purgeTrash(ctx context.Context, db execer) error {
	cutoff := time.Now().UTC().AddDate(0, 0, -TrashDays).Format(time.RFC3339)
	if _, err := db.ExecContext(ctx, `DELETE FROM trash WHERE deleted_at < ?`, cutoff); err != nil {
		return err
	}
	_, err := db.ExecContext(ctx, `DELETE FROM postponements
		WHERE task_id NOT IN (SELECT id FROM tasks) AND task_id NOT IN (SELECT task_id FROM trash)`)
	return err
}

// ListTrash returns deleted tasks, most recently deleted first (expired ones are purged first).
func (s *Store) ListTrash(ctx context.Context) ([]TrashItem, error) {
	if err := purgeTrash(ctx, s.db); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT id, deleted_at, task FROM trash ORDER BY deleted_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TrashItem{}
	for rows.Next() {
		var it TrashItem
		var tj string
		if err := rows.Scan(&it.ID, &it.DeletedAt, &tj); err != nil {
			return nil, err
		}
		if err := json.Unmarshal([]byte(tj), &it.Task); err != nil {
			return nil, err
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

// RestoreTrash puts a deleted task back with its id, day, order and checklist. A project or
// repeat series deleted in the meantime is dropped from it.
func (s *Store) RestoreTrash(ctx context.Context, trashID int64) (Task, error) {
	var tj, sj string
	err := s.db.QueryRowContext(ctx, `SELECT task, subtasks FROM trash WHERE id = ?`, trashID).Scan(&tj, &sj)
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, ErrNotFound
	}
	if err != nil {
		return Task{}, err
	}
	var t Task
	if err := json.Unmarshal([]byte(tj), &t); err != nil {
		return Task{}, err
	}
	var subs []Subtask
	if err := json.Unmarshal([]byte(sj), &subs); err != nil {
		return Task{}, err
	}

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Task{}, err
	}
	defer tx.Rollback()
	// Ids are AUTOINCREMENT, so the deleted task's id is still free.
	if _, err := tx.ExecContext(ctx, `
		INSERT INTO tasks (id, project_id, title, description, status, priority, plan_date, plan_time,
		                   estimate_minutes, sort_order, postpone_count, approved_at, completed_at,
		                   created_at, updated_at, recurrence_id)
		VALUES (?, (SELECT id FROM projects WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
		        (SELECT id FROM recurrences WHERE id = ?))`,
		t.ID, t.ProjectID, t.Title, t.Description, t.Status, t.Priority, t.PlanDate, t.PlanTime,
		t.Estimate, t.SortOrder, t.PostponeCount, t.ApprovedAt, t.CompletedAt, t.CreatedAt, nowUTC(),
		t.RecurrenceID); err != nil {
		return Task{}, err
	}
	if err := setTaskTags(ctx, tx, t.ID, t.Tags); err != nil {
		return Task{}, err
	}
	for _, st := range subs {
		if _, err := tx.ExecContext(ctx, `
			INSERT INTO subtasks (id, task_id, title, done, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
			st.ID, t.ID, st.Title, st.Done, st.SortOrder, st.CreatedAt); err != nil {
			return Task{}, err
		}
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM trash WHERE id = ?`, trashID); err != nil {
		return Task{}, err
	}
	if err := tx.Commit(); err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, t.ID)
}

// DeleteTrash removes one item for good.
func (s *Store) DeleteTrash(ctx context.Context, trashID int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM trash WHERE id = ?`, trashID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// EmptyTrash removes everything in the trash for good and returns how many there were.
func (s *Store) EmptyTrash(ctx context.Context) (int64, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM trash`)
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
