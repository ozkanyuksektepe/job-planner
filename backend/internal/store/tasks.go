package store

import (
	"context"
	"database/sql"
	"errors"
	"regexp"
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
	MaxPriority   = 3       // 0 none, 1 low, 2 medium, 3 high
	MaxEstimate   = 24 * 60 // minutes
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
	PlanTime    *string `json:"plan_time"`        // local HH:MM, nil when the task has no time
	Estimate    *int    `json:"estimate_minutes"` // estimated duration in minutes, nil when unknown
	SortOrder   int     `json:"sort_order"`
	// How many times the task, while open, was moved to a later day or out of its day.
	PostponeCount int     `json:"postpone_count"`
	ApprovedAt    *string `json:"approved_at"`
	CompletedAt   *string `json:"completed_at"`
	CreatedAt     string  `json:"created_at"`
	UpdatedAt     string  `json:"updated_at"`
	// Set when the task belongs to a repeating series: its rule and the series' first day.
	RecurrenceID *int64  `json:"recurrence_id"`
	Repeat       *string `json:"repeat"`
	RepeatStart  *string `json:"repeat_start"`
	// The rest of the rule (see RepeatRule); empty when the task does not repeat.
	RepeatInterval  *int  `json:"repeat_interval"`
	RepeatWeekdays  []int `json:"repeat_weekdays"`
	RepeatMonthWeek *int  `json:"repeat_month_week"`
	// Checklist progress.
	SubtasksDone  int `json:"subtasks_done"`
	SubtasksTotal int `json:"subtasks_total"`
	// Tags, sorted (see tags.go).
	Tags []string `json:"tags"`
	// Search results only: the checklist steps that made the task match.
	MatchedSteps []string `json:"matched_steps,omitempty"`
}

// TaskPatch lists the fields to change; nil means "leave as is".
// PlanDate, PlanTime and Estimate use Set* so that they can be cleared (set to NULL).
type TaskPatch struct {
	SetProjectID bool
	ProjectID    *int64
	Title        *string
	Description  *string
	Status       *string
	Priority     *int
	SetPlanDate  bool
	PlanDate     *string
	SetPlanTime  bool
	PlanTime     *string
	SetEstimate  bool
	Estimate     *int
	// Sets the count outright (undo restores it); otherwise moving the task later counts itself.
	PostponeCount *int
	// Replaces the task's tags.
	Tags *[]string
}

// NewTask is the input for CreateTask.
type NewTask struct {
	ProjectID   *int64
	Title       string
	Description string
	Status      string // empty means draft
	Priority    int
	PlanDate    *string
	PlanTime    *string
	Estimate    *int
	Tags        []string
}

// taskColumns is selected FROM tasks (unaliased): the repeat fields come from its recurrence.
const taskColumns = `id, project_id, title, description, status, priority, plan_date,
	plan_time, estimate_minutes, sort_order, postpone_count, approved_at, completed_at, created_at, updated_at, recurrence_id,
	(SELECT freq FROM recurrences r WHERE r.id = tasks.recurrence_id),
	(SELECT start_date FROM recurrences r WHERE r.id = tasks.recurrence_id),
	(SELECT interval FROM recurrences r WHERE r.id = tasks.recurrence_id),
	(SELECT weekdays FROM recurrences r WHERE r.id = tasks.recurrence_id),
	(SELECT month_week FROM recurrences r WHERE r.id = tasks.recurrence_id),
	(SELECT COUNT(*) FROM subtasks s WHERE s.task_id = tasks.id AND s.done),
	(SELECT COUNT(*) FROM subtasks s WHERE s.task_id = tasks.id),
	(SELECT GROUP_CONCAT(tag, ',') FROM task_tags tt WHERE tt.task_id = tasks.id)`

func scanTask(row interface{ Scan(...any) error }) (Task, error) {
	var t Task
	var wd, tags *string
	err := row.Scan(&t.ID, &t.ProjectID, &t.Title, &t.Description, &t.Status, &t.Priority, &t.PlanDate,
		&t.PlanTime, &t.Estimate, &t.SortOrder, &t.PostponeCount, &t.ApprovedAt, &t.CompletedAt, &t.CreatedAt, &t.UpdatedAt,
		&t.RecurrenceID, &t.Repeat, &t.RepeatStart, &t.RepeatInterval, &wd, &t.RepeatMonthWeek,
		&t.SubtasksDone, &t.SubtasksTotal, &tags)
	t.Tags = []string{}
	if tags != nil {
		t.Tags = splitTags(*tags)
	}
	t.RepeatWeekdays = []int{}
	if wd != nil {
		t.RepeatWeekdays = parseWeekdays(*wd)
	}
	return t, err
}

// TaskFilter narrows ListTasks; at least one field must be set.
type TaskFilter struct {
	Date      *string // plan_date equals
	From, To  *string // plan_date within [From, To]; both or neither
	OverdueOn *string // open (draft/approved/in_progress) and planned before this day
	Undated   bool    // no plan_date
	ProjectID *int64
	Status    *string
	Tag       *string // carries this tag
}

// ListTasks returns matching tasks: dated ones by day, then undated; within a day by sort_order
// (newest first unless reordered).
func (s *Store) ListTasks(ctx context.Context, f TaskFilter) ([]Task, error) {
	var where []string
	var args []any
	if f.Date != nil {
		if err := validDate(*f.Date); err != nil {
			return nil, err
		}
		where = append(where, "plan_date = ?")
		args = append(args, *f.Date)
	}
	if f.From != nil || f.To != nil {
		if f.From == nil || f.To == nil {
			return nil, &ValidationError{"from and to go together"}
		}
		if err := validDate(*f.From); err != nil {
			return nil, err
		}
		if err := validDate(*f.To); err != nil {
			return nil, err
		}
		if *f.To < *f.From {
			return nil, &ValidationError{"to is before from"}
		}
		where = append(where, "plan_date BETWEEN ? AND ?")
		args = append(args, *f.From, *f.To)
	}
	if f.OverdueOn != nil {
		if err := validDate(*f.OverdueOn); err != nil {
			return nil, err
		}
		where = append(where, "plan_date < ? AND status IN ('draft', 'approved', 'in_progress')")
		args = append(args, *f.OverdueOn)
	}
	if f.Undated {
		where = append(where, "plan_date IS NULL")
	}
	if f.ProjectID != nil {
		where = append(where, "project_id = ?")
		args = append(args, *f.ProjectID)
	}
	if f.Status != nil {
		if !validStatus(*f.Status) {
			return nil, &ValidationError{"invalid status: " + *f.Status}
		}
		where = append(where, "status = ?")
		args = append(args, *f.Status)
	}
	if f.Tag != nil {
		where = append(where, "EXISTS (SELECT 1 FROM task_tags tt WHERE tt.task_id = tasks.id AND tt.tag = ?)")
		args = append(args, NormalizeTag(*f.Tag))
	}
	if len(where) == 0 {
		return nil, &ValidationError{"give at least one filter: date, from/to, overdue, undated, project_id, status or tag"}
	}

	rows, err := s.db.QueryContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE `+strings.Join(where, " AND ")+`
		ORDER BY plan_date IS NULL, plan_date, sort_order, id`, args...)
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

func (s *Store) GetTask(ctx context.Context, id int64) (Task, error) { return getTask(ctx, s.db, id) }

func getTask(ctx context.Context, q querier, id int64) (Task, error) {
	t, err := scanTask(q.QueryRowContext(ctx, `SELECT `+taskColumns+` FROM tasks WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Task{}, ErrNotFound
	}
	return t, err
}

func (s *Store) CreateTask(ctx context.Context, in NewTask) (Task, error) {
	t := Task{
		ProjectID:   in.ProjectID,
		Title:       strings.TrimSpace(in.Title),
		Description: in.Description,
		Status:      in.Status,
		Priority:    in.Priority,
		PlanDate:    in.PlanDate,
		PlanTime:    in.PlanTime,
		Estimate:    in.Estimate,
	}
	if t.Status == "" {
		t.Status = StatusDraft
	}
	if err := validateTask(ctx, s.db, &t); err != nil {
		return Task{}, err
	}
	tags, err := cleanTags(in.Tags)
	if err != nil {
		return Task{}, err
	}
	now := nowUTC()
	applyStatusTimestamps(&t, now)

	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Task{}, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `
		INSERT INTO tasks (project_id, title, description, status, priority, plan_date, plan_time,
		                   estimate_minutes, sort_order, approved_at, completed_at, created_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, (`+firstSortOrder+`), ?, ?, ?, ?)`,
		t.ProjectID, t.Title, t.Description, t.Status, t.Priority, t.PlanDate, t.PlanTime, t.Estimate, t.PlanDate,
		t.ApprovedAt, t.CompletedAt, now, now)
	if err != nil {
		return Task{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Task{}, err
	}
	if err := setTaskTags(ctx, tx, id, tags); err != nil {
		return Task{}, err
	}
	if err := tx.Commit(); err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, id)
}

func (s *Store) UpdateTask(ctx context.Context, id int64, p TaskPatch) (Task, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Task{}, err
	}
	defer tx.Rollback()
	t, err := getTask(ctx, tx, id)
	if err != nil {
		return Task{}, err
	}
	if p.SetProjectID {
		t.ProjectID = p.ProjectID
	}
	if p.Title != nil {
		t.Title = strings.TrimSpace(*p.Title)
	}
	if p.Description != nil {
		t.Description = *p.Description
	}
	wasOpen := isOpenStatus(t.Status)
	if p.Status != nil {
		t.Status = *p.Status
	}
	if p.Priority != nil {
		t.Priority = *p.Priority
	}
	oldDate := t.PlanDate
	if p.SetPlanDate {
		t.PlanDate = p.PlanDate
	}
	dateChanged := !sameDate(oldDate, t.PlanDate)
	putOff, undone := false, 0
	if p.PostponeCount != nil {
		if *p.PostponeCount < 0 {
			return Task{}, &ValidationError{"postpone_count must not be negative"}
		}
		undone = t.PostponeCount - *p.PostponeCount
		t.PostponeCount = *p.PostponeCount
	} else if wasOpen && isOpenStatus(t.Status) && postponed(oldDate, t.PlanDate) {
		putOff = true
		t.PostponeCount++
	}
	if p.SetPlanTime {
		t.PlanTime = p.PlanTime
	}
	if p.SetEstimate {
		t.Estimate = p.Estimate
	}
	if err := validateTask(ctx, tx, &t); err != nil {
		return Task{}, err
	}
	var tags []string
	if p.Tags != nil {
		if tags, err = cleanTags(*p.Tags); err != nil {
			return Task{}, err
		}
	}
	now := nowUTC()
	applyStatusTimestamps(&t, now)

	_, err = tx.ExecContext(ctx, `
		UPDATE tasks SET project_id = ?, title = ?, description = ?, status = ?, priority = ?, plan_date = ?,
		       plan_time = ?, estimate_minutes = ?, postpone_count = ?,
		       sort_order = CASE WHEN ? THEN (`+firstSortOrder+`) ELSE sort_order END,
		       approved_at = ?, completed_at = ?, updated_at = ?
		WHERE id = ?`,
		t.ProjectID, t.Title, t.Description, t.Status, t.Priority, t.PlanDate,
		t.PlanTime, t.Estimate, t.PostponeCount,
		dateChanged, t.PlanDate,
		t.ApprovedAt, t.CompletedAt, now, id)
	if err != nil {
		return Task{}, err
	}
	if putOff {
		if _, err := tx.ExecContext(ctx, `INSERT INTO postponements (task_id, from_date, to_date, moved_at)
			VALUES (?, ?, ?, ?)`, id, oldDate, t.PlanDate, now); err != nil {
			return Task{}, err
		}
	} else if undone > 0 {
		// An undone move was no postponement.
		if _, err := tx.ExecContext(ctx, `DELETE FROM postponements WHERE id IN (
			SELECT id FROM postponements WHERE task_id = ? ORDER BY id DESC LIMIT ?)`, id, undone); err != nil {
			return Task{}, err
		}
	}
	if p.Tags != nil {
		if err := setTaskTags(ctx, tx, id, tags); err != nil {
			return Task{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return Task{}, err
	}
	return s.GetTask(ctx, id)
}

// firstSortOrder puts a task at the top of its day, so a day lists its newest task first
// (one bound parameter: plan_date, may be NULL).
const firstSortOrder = `SELECT COALESCE(MIN(sort_order), 1) - 1 FROM tasks WHERE plan_date IS ?`

// postponed reports whether a move from one day to another puts the task off: to a later day,
// or out of its day into "later" (no date). Planning an undated task or moving it earlier does not.
func postponed(from, to *string) bool {
	if from == nil {
		return false
	}
	return to == nil || *to > *from
}

func isOpenStatus(s string) bool {
	return s == StatusDraft || s == StatusApproved || s == StatusInProgress
}

func sameDate(a, b *string) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// ReorderTasks sets the order of tasks within one day; ids must all be planned for that day.
// Tasks of the day that are not listed keep their relative order after the listed ones.
func (s *Store) ReorderTasks(ctx context.Context, date string, ids []int64) error {
	if err := validDate(date); err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	for i, id := range ids {
		res, err := tx.ExecContext(ctx, `UPDATE tasks SET sort_order = ? WHERE id = ? AND plan_date = ?`, i+1, id, date)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return &ValidationError{"task is not planned for this day"}
		}
	}
	if len(ids) > 0 {
		// Unlisted tasks of the day go after the listed ones, keeping their order.
		if _, err := tx.ExecContext(ctx, `
			UPDATE tasks SET sort_order = sort_order + ?
			WHERE plan_date = ? AND id NOT IN (`+placeholders(len(ids))+`)`,
			append([]any{len(ids)}, append([]any{date}, int64sToAny(ids)...)...)...); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func placeholders(n int) string {
	return strings.TrimSuffix(strings.Repeat("?,", n), ",")
}

func int64sToAny(ids []int64) []any {
	out := make([]any, len(ids))
	for i, id := range ids {
		out[i] = id
	}
	return out
}

// DeleteTask moves a task, with its checklist, to the trash (see trash.go).
func (s *Store) DeleteTask(ctx context.Context, id int64) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := trashTask(ctx, tx, id); err != nil {
		return err
	}
	if err := purgeTrash(ctx, tx); err != nil {
		return err
	}
	return tx.Commit()
}

var timeRe = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)

func validStatus(s string) bool {
	switch s {
	case StatusDraft, StatusApproved, StatusInProgress, StatusDone, StatusCancelled:
		return true
	}
	return false
}

func validateTask(ctx context.Context, q querier, t *Task) error {
	if t.Title == "" {
		return &ValidationError{"title is required"}
	}
	if len([]rune(t.Title)) > maxTitleLen {
		return &ValidationError{"title is too long"}
	}
	if len(t.Description) > maxDescLength {
		return &ValidationError{"description is too long"}
	}
	if !validStatus(t.Status) {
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
	if t.PlanTime != nil && *t.PlanTime == "" {
		t.PlanTime = nil
	}
	if t.PlanTime != nil && !timeRe.MatchString(*t.PlanTime) {
		return &ValidationError{"invalid time, expected HH:MM: " + *t.PlanTime}
	}
	if t.Estimate != nil && *t.Estimate == 0 {
		t.Estimate = nil
	}
	if t.Estimate != nil && (*t.Estimate < 0 || *t.Estimate > MaxEstimate) {
		return &ValidationError{"estimate_minutes must be between 1 and 1440"}
	}
	if t.ProjectID != nil {
		ok, err := projectExists(ctx, q, *t.ProjectID)
		if err != nil {
			return err
		}
		if !ok {
			return &ValidationError{"project does not exist"}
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
