package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// TrashDays is how long something deleted stays restorable.
const TrashDays = 30

// What a trash item is.
const (
	TrashTask     = "task"
	TrashMemo     = "memo"
	TrashDayNote  = "day_note"
	TrashProject  = "project"
	TrashTemplate = "template"
)

// TrashItem is something deleted, as it was when deleted: the field its kind names is set.
type TrashItem struct {
	ID        int64           `json:"id"`
	Kind      string          `json:"kind"`
	DeletedAt string          `json:"deleted_at"`
	Task      *Task           `json:"task,omitempty"`
	Memo      *Memo           `json:"memo,omitempty"`
	DayNote   *DayNote        `json:"day_note,omitempty"`
	Project   *DeletedProject `json:"project,omitempty"`
	Template  *Template       `json:"template,omitempty"`
}

// DeletedProject is a project with its topics and what belonged to it. Tasks, notes, series and
// templates outlive their project, so their ids are enough to join them to it again.
type DeletedProject struct {
	Project
	Topics      []Topic       `json:"topics"`
	Memos       []DeletedLink `json:"memos"`
	Tasks       []int64       `json:"tasks"`
	Recurrences []int64       `json:"recurrences"`
	Templates   []int64       `json:"templates"`
}

// DeletedLink is a note of a deleted project and the topic it was under.
type DeletedLink struct {
	ID      int64  `json:"id"`
	TopicID *int64 `json:"topic_id"`
}

// readItem fills the item's field for its kind from the stored snapshot.
func (it *TrashItem) readItem(snapshot string) error {
	var v any
	switch it.Kind {
	case TrashTask:
		it.Task = &Task{}
		v = it.Task
	case TrashMemo:
		it.Memo = &Memo{}
		v = it.Memo
	case TrashDayNote:
		it.DayNote = &DayNote{}
		v = it.DayNote
	case TrashProject:
		it.Project = &DeletedProject{}
		v = it.Project
	case TrashTemplate:
		it.Template = &Template{}
		v = it.Template
	default:
		return fmt.Errorf("unknown trash kind %q", it.Kind)
	}
	return json.Unmarshal([]byte(snapshot), v)
}

// putInTrash stores a snapshot and returns the trash item's id; the caller deletes the row.
func putInTrash(ctx context.Context, q querier, kind string, id int64, item any, subtasks string) (int64, error) {
	b, err := json.Marshal(item)
	if err != nil {
		return 0, err
	}
	res, err := q.ExecContext(ctx, `INSERT INTO trash (kind, task_id, task, subtasks, deleted_at) VALUES (?, ?, ?, ?, ?)`,
		kind, id, string(b), subtasks, nowUTC())
	if err != nil {
		return 0, err
	}
	return res.LastInsertId()
}

// trashRow reads a row, puts it in the trash and deletes it from its table.
func (s *Store) trashRow(ctx context.Context, kind, table string, id int64,
	read func(ctx context.Context, q querier) (any, error)) (int64, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	item, err := read(ctx, tx)
	if err != nil {
		return 0, err
	}
	trashID, err := putInTrash(ctx, tx, kind, id, item, "[]")
	if err != nil {
		return 0, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM `+table+` WHERE id = ?`, id); err != nil {
		return 0, err
	}
	if err := purgeTrash(ctx, tx); err != nil {
		return 0, err
	}
	return trashID, tx.Commit()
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
	sj, err := json.Marshal(subs)
	if err != nil {
		return err
	}
	if _, err := putInTrash(ctx, q, TrashTask, id, t, string(sj)); err != nil {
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
		WHERE task_id NOT IN (SELECT id FROM tasks) AND task_id NOT IN (SELECT task_id FROM trash WHERE kind = 'task')`)
	return err
}

// ListTrash returns what was deleted, most recently deleted first (expired ones are purged first).
func (s *Store) ListTrash(ctx context.Context) ([]TrashItem, error) {
	if err := purgeTrash(ctx, s.db); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx, `SELECT id, kind, deleted_at, task FROM trash ORDER BY deleted_at DESC, id DESC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TrashItem{}
	for rows.Next() {
		var it TrashItem
		var tj string
		if err := rows.Scan(&it.ID, &it.Kind, &it.DeletedAt, &tj); err != nil {
			return nil, err
		}
		if err := it.readItem(tj); err != nil {
			return nil, err
		}
		out = append(out, it)
	}
	return out, rows.Err()
}

// RestoreTrash puts something deleted back with its id and returns it as it is now. Links to a
// project, topic or repeat series deleted in the meantime are dropped.
func (s *Store) RestoreTrash(ctx context.Context, trashID int64) (TrashItem, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return TrashItem{}, err
	}
	defer tx.Rollback()

	it := TrashItem{ID: trashID}
	var snapshot, subtasks string
	err = tx.QueryRowContext(ctx, `SELECT kind, deleted_at, task, subtasks FROM trash WHERE id = ?`, trashID).
		Scan(&it.Kind, &it.DeletedAt, &snapshot, &subtasks)
	if errors.Is(err, sql.ErrNoRows) {
		return TrashItem{}, ErrNotFound
	}
	if err != nil {
		return TrashItem{}, err
	}
	if err := it.readItem(snapshot); err != nil {
		return TrashItem{}, err
	}
	switch it.Kind {
	case TrashTask:
		var subs []Subtask
		if err := json.Unmarshal([]byte(subtasks), &subs); err != nil {
			return TrashItem{}, err
		}
		if err := restoreTask(ctx, tx, *it.Task, subs); err != nil {
			return TrashItem{}, err
		}
		*it.Task, err = getTask(ctx, tx, it.Task.ID)
	case TrashMemo:
		*it.Memo, err = restoreMemo(ctx, tx, *it.Memo)
	case TrashDayNote:
		*it.DayNote, err = restoreDayNote(ctx, tx, *it.DayNote)
	case TrashProject:
		if err := restoreProject(ctx, tx, *it.Project); err != nil {
			return TrashItem{}, err
		}
		it.Project.Project, err = getProject(ctx, tx, it.Project.ID)
	case TrashTemplate:
		err = restoreTemplate(ctx, tx, *it.Template)
	}
	if err != nil {
		return TrashItem{}, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM trash WHERE id = ?`, trashID); err != nil {
		return TrashItem{}, err
	}
	return it, tx.Commit()
}

func restoreTask(ctx context.Context, q querier, t Task, subs []Subtask) error {
	// Ids are AUTOINCREMENT, so the deleted task's id is still free.
	if _, err := q.ExecContext(ctx, `
		INSERT INTO tasks (id, project_id, title, description, status, priority, plan_date, plan_time,
		                   estimate_minutes, sort_order, postpone_count, approved_at, completed_at,
		                   created_at, updated_at, recurrence_id)
		VALUES (?, (SELECT id FROM projects WHERE id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
		        (SELECT id FROM recurrences WHERE id = ?))`,
		t.ID, t.ProjectID, t.Title, t.Description, t.Status, t.Priority, t.PlanDate, t.PlanTime,
		t.Estimate, t.SortOrder, t.PostponeCount, t.ApprovedAt, t.CompletedAt, t.CreatedAt, nowUTC(),
		t.RecurrenceID); err != nil {
		return err
	}
	if err := setTaskTags(ctx, q, t.ID, t.Tags); err != nil {
		return err
	}
	for _, st := range subs {
		if _, err := q.ExecContext(ctx, `
			INSERT INTO subtasks (id, task_id, title, done, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
			st.ID, t.ID, st.Title, st.Done, st.SortOrder, st.CreatedAt); err != nil {
			return err
		}
	}
	return nil
}

func restoreMemo(ctx context.Context, q querier, m Memo) (Memo, error) {
	_, err := q.ExecContext(ctx, `
		INSERT INTO memos (id, date, project_id, topic_id, body, created_at, updated_at)
		VALUES (?, ?, (SELECT id FROM projects WHERE id = ?),
		        (SELECT id FROM topics WHERE id = ? AND project_id = ?), ?, ?, ?)`,
		m.ID, m.Date, m.ProjectID, m.TopicID, m.ProjectID, m.Body, m.CreatedAt, m.UpdatedAt)
	if err != nil {
		return m, err
	}
	return getMemo(ctx, q, m.ID)
}

// restoreDayNote puts a day's note back; if the day has another one by now, the old text goes
// below it, so neither is lost.
func restoreDayNote(ctx context.Context, q querier, n DayNote) (DayNote, error) {
	cur, err := getDayNote(ctx, q, n.Date)
	if err != nil {
		return n, err
	}
	switch {
	case strings.Contains(cur.Body, n.Body):
		return cur, nil
	case cur.Body != "":
		n.Body = strings.TrimRight(cur.Body, "\n") + "\n\n" + n.Body
	}
	if len(n.Body) > maxNoteLength {
		return n, &ValidationError{"note is too long"}
	}
	return n, saveDayNote(ctx, q, &n)
}

// restoreProject puts a project back with its topics, and joins to it again whatever belonged
// to it and has not been given another project since.
func restoreProject(ctx context.Context, q querier, p DeletedProject) error {
	if _, err := q.ExecContext(ctx, `
		INSERT INTO projects (id, name, description, color, archived, due_date, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		p.ID, p.Name, p.Description, p.Color, p.Archived, p.DueDate, p.CreatedAt, nowUTC()); err != nil {
		return err
	}
	for _, t := range p.Topics {
		if _, err := q.ExecContext(ctx, `INSERT INTO topics (id, project_id, name, created_at) VALUES (?, ?, ?, ?)`,
			t.ID, p.ID, t.Name, t.CreatedAt); err != nil {
			return err
		}
	}
	for _, m := range p.Memos {
		if _, err := q.ExecContext(ctx, `UPDATE memos SET project_id = ?,
			topic_id = (SELECT id FROM topics WHERE id = ?) WHERE id = ? AND project_id IS NULL`,
			p.ID, m.TopicID, m.ID); err != nil {
			return err
		}
		if err := rejoinTrashed(ctx, q, TrashMemo, m.ID, p.ID, m.TopicID); err != nil {
			return err
		}
	}
	for _, l := range []struct {
		table, kind string
		ids         []int64
	}{{"tasks", TrashTask, p.Tasks}, {"recurrences", "", p.Recurrences}, {"templates", TrashTemplate, p.Templates}} {
		for _, id := range l.ids {
			if _, err := q.ExecContext(ctx, `UPDATE `+l.table+` SET project_id = ? WHERE id = ? AND project_id IS NULL`,
				p.ID, id); err != nil {
				return err
			}
			if err := rejoinTrashed(ctx, q, l.kind, id, p.ID, nil); err != nil {
				return err
			}
		}
	}
	return nil
}

// rejoinTrashed does the same for what was deleted while its project was in the trash, so that
// it comes back to the project too.
func rejoinTrashed(ctx context.Context, q querier, kind string, id, projectID int64, topicID *int64) error {
	_, err := q.ExecContext(ctx, `UPDATE trash SET task = json_set(task, '$.project_id', ?)
		WHERE kind = ? AND task_id = ? AND json_extract(task, '$.project_id') IS NULL`, projectID, kind, id)
	if err != nil || topicID == nil {
		return err
	}
	_, err = q.ExecContext(ctx, `UPDATE trash SET task = json_set(task, '$.topic_id', ?)
		WHERE kind = ? AND task_id = ? AND json_extract(task, '$.project_id') = ?`, *topicID, kind, id, projectID)
	return err
}

func restoreTemplate(ctx context.Context, q querier, t Template) error {
	subs, err := json.Marshal(t.Subtasks)
	if err != nil {
		return err
	}
	_, err = q.ExecContext(ctx, `INSERT INTO templates (id, name, title, description, project_id, priority,
		plan_time, estimate_minutes, subtasks, tags, created_at, updated_at)
		VALUES (?, ?, ?, ?, (SELECT id FROM projects WHERE id = ?), ?, ?, ?, ?, ?, ?, ?)`,
		t.ID, t.Name, t.Title, t.Description, t.ProjectID, t.Priority, t.PlanTime, t.Estimate, string(subs),
		joinTags(t.Tags), t.CreatedAt, t.UpdatedAt)
	return err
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
