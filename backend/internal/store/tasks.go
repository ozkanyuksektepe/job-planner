package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
)

// Task statuses. A task starts as a draft; approving it moves it to approved.
const (
	StatusDraft      = "draft"
	StatusApproved   = "approved"
	StatusInProgress = "in_progress"
	StatusDone       = "done"
	StatusCancelled  = "cancelled"
)

const (
	MaxPriority   = 3 // 0 none, 1 low, 2 medium, 3 high
	maxTitleLen   = 500
	maxDescLength = 20000
)

type Task struct {
	ID          int64   `json:"id"`
	ProjectID   *int64  `json:"project_id"`
	Title       string  `json:"title"`
	Description string  `json:"description"`
	Status      string  `json:"status"`
	Priority    int     `json:"priority"`
	PlanDate    *string `json:"plan_date"`
	SortOrder   int     `json:"sort_order"`
	ApprovedAt  *string `json:"approved_at"`
	CompletedAt *string `json:"completed_at"`
	CreatedAt   string  `json:"created_at"`
	UpdatedAt   string  `json:"updated_at"`
}

// TaskPatch lists the fields to change; nil means "leave as is".
// PlanDate uses SetPlanDate so that it can be cleared (set to NULL).
type TaskPatch struct {
	Title       *string
	Description *string
	Status      *string
	Priority    *int
	SetPlanDate bool
	PlanDate    *string
}

// NewTask is the input for CreateTask.
type NewTask struct {
	Title       string
	Description string
	Status      string // empty means draft
	Priority    int
	PlanDate    *string
}

const taskColumns = `id, project_id, title, description, status, priority, plan_date,
	sort_order, approved_at, completed_at, created_at, updated_at`

func scanTask(row interface{ Scan(...any) error }) (Task, error) {
	var t Task
	err := row.Scan(&t.ID, &t.ProjectID, &t.Title, &t.Description, &t.Status, &t.Priority, &t.PlanDate,
		&t.SortOrder, &t.ApprovedAt, &t.CompletedAt, &t.CreatedAt, &t.UpdatedAt)
	return t, err
}

// TasksByDate returns the tasks planned for one day, in creation order.
func (s *Store) TasksByDate(ctx context.Context, date string) ([]Task, error) {
	if err := validDate(date); err != nil {
		return nil, err
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+taskColumns+` FROM tasks WHERE plan_date = ? ORDER BY sort_order, id`, date)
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

func (s *Store) GetTask(ctx context.Context, id int64) (Task, error) {
	t, err := scanTask(s.db.QueryRowContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, ErrNotFound
	}
	return t, err
}

func (s *Store) CreateTask(ctx context.Context, in NewTask) (Task, error) {
	t := Task{
		Title:       strings.TrimSpace(in.Title),
		Description: in.Description,
		Status:      in.Status,
		Priority:    in.Priority,
		PlanDate:    in.PlanDate,
	}
	if t.Status == "" {
		t.Status = StatusDraft
	}
	if err := validateTask(&t); err != nil {
		return Task{}, err
	}
	now := nowUTC()
	applyStatusTimestamps(&t, now)

	res, err := s.db.ExecContext(ctx, `
		INSERT INTO tasks (title, description, status, priority, plan_date, approved_at, completed_at, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		t.Title, t.Description, t.Status, t.Priority, t.PlanDate, t.ApprovedAt, t.CompletedAt, now, now)
	if err != nil {
		return Task{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, id)
}

func (s *Store) UpdateTask(ctx context.Context, id int64, p TaskPatch) (Task, error) {
	t, err := s.GetTask(ctx, id)
	if err != nil {
		return Task{}, err
	}
	if p.Title != nil {
		t.Title = strings.TrimSpace(*p.Title)
	}
	if p.Description != nil {
		t.Description = *p.Description
	}
	if p.Status != nil {
		t.Status = *p.Status
	}
	if p.Priority != nil {
		t.Priority = *p.Priority
	}
	if p.SetPlanDate {
		t.PlanDate = p.PlanDate
	}
	if err := validateTask(&t); err != nil {
		return Task{}, err
	}
	now := nowUTC()
	applyStatusTimestamps(&t, now)

	_, err = s.db.ExecContext(ctx, `
		UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, plan_date = ?,
		       approved_at = ?, completed_at = ?, updated_at = ?
		WHERE id = ?`,
		t.Title, t.Description, t.Status, t.Priority, t.PlanDate, t.ApprovedAt, t.CompletedAt, now, id)
	if err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, id)
}

func (s *Store) DeleteTask(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM tasks WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

func validateTask(t *Task) error {
	if t.Title == "" {
		return &ValidationError{"title is required"}
	}
	if len([]rune(t.Title)) > maxTitleLen {
		return &ValidationError{"title is too long"}
	}
	if len(t.Description) > maxDescLength {
		return &ValidationError{"description is too long"}
	}
	switch t.Status {
	case StatusDraft, StatusApproved, StatusInProgress, StatusDone, StatusCancelled:
	default:
		return &ValidationError{"invalid status: " + t.Status}
	}
	if t.Priority < 0 || t.Priority > MaxPriority {
		return &ValidationError{"priority must be between 0 and 3"}
	}
	if t.PlanDate != nil {
		if err := validDate(*t.PlanDate); err != nil {
			return err
		}
	}
	return nil
}

// applyStatusTimestamps keeps approved_at / completed_at in step with status:
// leaving draft records the approval time, reaching done records completion;
// going back clears them.
func applyStatusTimestamps(t *Task, now string) {
	if t.Status == StatusDraft {
		t.ApprovedAt = nil
	} else if t.ApprovedAt == nil && t.Status != StatusCancelled {
		t.ApprovedAt = &now
	}
	if t.Status == StatusDone {
		if t.CompletedAt == nil {
			t.CompletedAt = &now
		}
	} else {
		t.CompletedAt = nil
	}
}

func nowUTC() string { return time.Now().UTC().Format("2006-01-02T15:04:05Z") }
