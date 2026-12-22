package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
)

const (
	maxTemplateName     = 100
	maxTemplateSubtasks = 50
)

// Template is a ready task to add in one step: its fields and its checklist.
type Template struct {
	ID          int64    `json:"id"`
	Name        string   `json:"name"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	ProjectID   *int64   `json:"project_id"`
	Priority    int      `json:"priority"`
	PlanTime    *string  `json:"plan_time"`
	Estimate    *int     `json:"estimate_minutes"`
	Subtasks    []string `json:"subtasks"`
	Tags        []string `json:"tags"`
	CreatedAt   string   `json:"created_at"`
	UpdatedAt   string   `json:"updated_at"`
}

// TemplateInput is what creating or replacing a template takes.
type TemplateInput struct {
	Name        string   `json:"name"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	ProjectID   *int64   `json:"project_id"`
	Priority    int      `json:"priority"`
	PlanTime    *string  `json:"plan_time"`
	Estimate    *int     `json:"estimate_minutes"`
	Subtasks    []string `json:"subtasks"`
	Tags        []string `json:"tags"`
}

// ApplyInput is the day of the new task and what to use instead of the template's fields.
type ApplyInput struct {
	PlanDate     *string
	Title        *string
	SetProjectID bool
	ProjectID    *int64
	Priority     *int
	PlanTime     *string
	Estimate     *int
	Tags         []string // added to the template's
}

const templateColumns = `id, name, title, description, project_id, priority, plan_time, estimate_minutes,
	subtasks, tags, created_at, updated_at`

func scanTemplate(row interface{ Scan(...any) error }) (Template, error) {
	var t Template
	var subs, tags string
	err := row.Scan(&t.ID, &t.Name, &t.Title, &t.Description, &t.ProjectID, &t.Priority, &t.PlanTime,
		&t.Estimate, &subs, &tags, &t.CreatedAt, &t.UpdatedAt)
	if err != nil {
		return t, err
	}
	t.Tags = splitTags(tags)
	t.Subtasks = []string{}
	err = json.Unmarshal([]byte(subs), &t.Subtasks)
	return t, err
}

// ListTemplates returns all templates by name.
func (s *Store) ListTemplates(ctx context.Context) ([]Template, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+templateColumns+` FROM templates ORDER BY name COLLATE NOCASE, id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Template{}
	for rows.Next() {
		t, err := scanTemplate(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Store) GetTemplate(ctx context.Context, id int64) (Template, error) {
	return getTemplate(ctx, s.db, id)
}

func getTemplate(ctx context.Context, q querier, id int64) (Template, error) {
	t, err := scanTemplate(q.QueryRowContext(ctx, `SELECT `+templateColumns+` FROM templates WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Template{}, ErrNotFound
	}
	return t, err
}

// cleanTemplate checks the input the way a task is checked and returns its checklist as JSON.
func (s *Store) cleanTemplate(ctx context.Context, in *TemplateInput) (string, error) {
	in.Name = strings.TrimSpace(in.Name)
	in.Title = strings.TrimSpace(in.Title)
	if in.Name == "" {
		in.Name = in.Title
	}
	if in.Name == "" {
		return "", &ValidationError{"name is required"}
	}
	if len([]rune(in.Name)) > maxTemplateName {
		return "", &ValidationError{"name is too long"}
	}
	probe := Task{Title: in.Title, Description: in.Description, Status: StatusDraft, Priority: in.Priority,
		ProjectID: in.ProjectID, PlanTime: in.PlanTime, Estimate: in.Estimate}
	if err := validateTask(ctx, s.db, &probe); err != nil {
		return "", err
	}
	in.PlanTime, in.Estimate = probe.PlanTime, probe.Estimate
	if len(in.Subtasks) > maxTemplateSubtasks {
		return "", &ValidationError{"too many subtasks"}
	}
	subs := []string{}
	for _, st := range in.Subtasks {
		if strings.TrimSpace(st) == "" {
			continue
		}
		title, err := cleanSubtaskTitle(st)
		if err != nil {
			return "", err
		}
		subs = append(subs, title)
	}
	in.Subtasks = subs
	tags, err := cleanTags(in.Tags)
	if err != nil {
		return "", err
	}
	in.Tags = tags
	b, err := json.Marshal(subs)
	return string(b), err
}

func (s *Store) CreateTemplate(ctx context.Context, in TemplateInput) (Template, error) {
	subs, err := s.cleanTemplate(ctx, &in)
	if err != nil {
		return Template{}, err
	}
	now := nowUTC()
	res, err := s.db.ExecContext(ctx, `INSERT INTO templates (name, title, description, project_id, priority,
		plan_time, estimate_minutes, subtasks, tags, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		in.Name, in.Title, in.Description, in.ProjectID, in.Priority, in.PlanTime, in.Estimate, subs,
		joinTags(in.Tags), now, now)
	if err != nil {
		return Template{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Template{}, err
	}
	return s.GetTemplate(ctx, id)
}

// UpdateTemplate replaces a template's fields.
func (s *Store) UpdateTemplate(ctx context.Context, id int64, in TemplateInput) (Template, error) {
	subs, err := s.cleanTemplate(ctx, &in)
	if err != nil {
		return Template{}, err
	}
	res, err := s.db.ExecContext(ctx, `UPDATE templates SET name = ?, title = ?, description = ?, project_id = ?,
		priority = ?, plan_time = ?, estimate_minutes = ?, subtasks = ?, tags = ?, updated_at = ? WHERE id = ?`,
		in.Name, in.Title, in.Description, in.ProjectID, in.Priority, in.PlanTime, in.Estimate, subs,
		joinTags(in.Tags), nowUTC(), id)
	if err != nil {
		return Template{}, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return Template{}, ErrNotFound
	}
	return s.GetTemplate(ctx, id)
}

// DeleteTemplate moves a template to the trash and returns the trash item's id.
func (s *Store) DeleteTemplate(ctx context.Context, id int64) (int64, error) {
	return s.trashRow(ctx, TrashTemplate, "templates", id, func(ctx context.Context, q querier) (any, error) {
		return getTemplate(ctx, q, id)
	})
}

// TemplateFromTask saves a task (its fields and checklist titles, not its day or status) as a
// template named name (the task's title when empty).
func (s *Store) TemplateFromTask(ctx context.Context, taskID int64, name string) (Template, error) {
	t, err := s.GetTask(ctx, taskID)
	if err != nil {
		return Template{}, err
	}
	subs, err := s.ListSubtasks(ctx, taskID)
	if err != nil {
		return Template{}, err
	}
	in := TemplateInput{Name: name, Title: t.Title, Description: t.Description, ProjectID: t.ProjectID,
		Priority: t.Priority, PlanTime: t.PlanTime, Estimate: t.Estimate, Tags: t.Tags}
	for _, st := range subs {
		in.Subtasks = append(in.Subtasks, st.Title)
	}
	return s.CreateTemplate(ctx, in)
}

// ApplyTemplate adds a task from a template, with its checklist, to the given day (nil: undated).
func (s *Store) ApplyTemplate(ctx context.Context, id int64, in ApplyInput) (Task, error) {
	tpl, err := s.GetTemplate(ctx, id)
	if err != nil {
		return Task{}, err
	}
	nt := NewTask{Title: tpl.Title, Description: tpl.Description, ProjectID: tpl.ProjectID,
		Priority: tpl.Priority, PlanDate: in.PlanDate, PlanTime: tpl.PlanTime, Estimate: tpl.Estimate,
		Tags: append(append([]string{}, tpl.Tags...), in.Tags...)}
	if in.Title != nil && strings.TrimSpace(*in.Title) != "" {
		nt.Title = *in.Title
	}
	if in.SetProjectID {
		nt.ProjectID = in.ProjectID
	}
	if in.Priority != nil {
		nt.Priority = *in.Priority
	}
	if in.PlanTime != nil {
		nt.PlanTime = in.PlanTime
	}
	if in.Estimate != nil {
		nt.Estimate = in.Estimate
	}
	if nt.PlanDate == nil {
		nt.PlanTime = nil // a time only means something on a day
	}
	t, err := s.CreateTask(ctx, nt)
	if err != nil {
		return Task{}, err
	}
	for _, title := range tpl.Subtasks {
		if _, err := s.CreateSubtask(ctx, t.ID, title); err != nil {
			return Task{}, err
		}
	}
	return s.GetTask(ctx, t.ID)
}
