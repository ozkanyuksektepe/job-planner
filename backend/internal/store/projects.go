package store

import (
	"context"
	"database/sql"
	"errors"
	"regexp"
	"strings"
	"time"
)

type ProjectStats struct {
	Total int `json:"total"` // excludes cancelled
	Done  int `json:"done"`
	Draft int `json:"draft"`
	Open  int `json:"open"` // approved + in_progress
}

type Project struct {
	ID          int64        `json:"id"`
	Name        string       `json:"name"`
	Description string       `json:"description"`
	Color       string       `json:"color"`
	Archived    bool         `json:"archived"`
	DueDate     *string      `json:"due_date"` // local YYYY-MM-DD, nil when the project has none
	CreatedAt   string       `json:"created_at"`
	UpdatedAt   string       `json:"updated_at"`
	Stats       ProjectStats `json:"stats"`
}

type ProjectPatch struct {
	Name        *string
	Description *string
	Color       *string
	Archived    *bool
	// DueDate uses SetDueDate so that it can be cleared (set to NULL).
	SetDueDate bool
	DueDate    *string
}

var colorRe = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

const projectSelect = `
	SELECT p.id, p.name, p.description, p.color, p.archived, p.due_date, p.created_at, p.updated_at,
	       COALESCE(SUM(CASE WHEN t.status != 'cancelled' THEN 1 END), 0),
	       COALESCE(SUM(CASE WHEN t.status = 'done' THEN 1 END), 0),
	       COALESCE(SUM(CASE WHEN t.status = 'draft' THEN 1 END), 0),
	       COALESCE(SUM(CASE WHEN t.status IN ('approved', 'in_progress') THEN 1 END), 0)
	FROM projects p
	LEFT JOIN tasks t ON t.project_id = p.id`

func scanProject(row interface{ Scan(...any) error }) (Project, error) {
	var p Project
	err := row.Scan(&p.ID, &p.Name, &p.Description, &p.Color, &p.Archived, &p.DueDate, &p.CreatedAt, &p.UpdatedAt,
		&p.Stats.Total, &p.Stats.Done, &p.Stats.Draft, &p.Stats.Open)
	return p, err
}

// ListProjects returns all projects, active ones first, then by name.
func (s *Store) ListProjects(ctx context.Context) ([]Project, error) {
	rows, err := s.db.QueryContext(ctx, projectSelect+`
		GROUP BY p.id
		ORDER BY p.archived, p.name COLLATE NOCASE, p.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := []Project{}
	for rows.Next() {
		p, err := scanProject(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}

func (s *Store) GetProject(ctx context.Context, id int64) (Project, error) {
	return getProject(ctx, s.db, id)
}

func getProject(ctx context.Context, q querier, id int64) (Project, error) {
	p, err := scanProject(q.QueryRowContext(ctx, projectSelect+` WHERE p.id = ? GROUP BY p.id`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return Project{}, ErrNotFound
	}
	return p, err
}

func (s *Store) CreateProject(ctx context.Context, name, description, color string, dueDate *string) (Project, error) {
	p := Project{Name: strings.TrimSpace(name), Description: description, Color: color, DueDate: dueDate}
	if p.Color == "" {
		p.Color = "#6366f1"
	}
	if err := validateProject(&p); err != nil {
		return Project{}, err
	}
	now := nowUTC()
	res, err := s.db.ExecContext(ctx,
		`INSERT INTO projects (name, description, color, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
		p.Name, p.Description, p.Color, p.DueDate, now, now)
	if err != nil {
		return Project{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Project{}, err
	}
	return s.GetProject(ctx, id)
}

func (s *Store) UpdateProject(ctx context.Context, id int64, patch ProjectPatch) (Project, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Project{}, err
	}
	defer tx.Rollback()
	p, err := getProject(ctx, tx, id)
	if err != nil {
		return Project{}, err
	}
	if patch.Name != nil {
		p.Name = strings.TrimSpace(*patch.Name)
	}
	if patch.Description != nil {
		p.Description = *patch.Description
	}
	if patch.Color != nil {
		p.Color = *patch.Color
	}
	archiving := patch.Archived != nil && *patch.Archived && !p.Archived
	if patch.Archived != nil {
		p.Archived = *patch.Archived
	}
	if patch.SetDueDate {
		p.DueDate = patch.DueDate
	}
	if err := validateProject(&p); err != nil {
		return Project{}, err
	}
	_, err = tx.ExecContext(ctx,
		`UPDATE projects SET name = ?, description = ?, color = ?, archived = ?, due_date = ?, updated_at = ? WHERE id = ?`,
		p.Name, p.Description, p.Color, p.Archived, p.DueDate, nowUTC(), id)
	if err != nil {
		return Project{}, err
	}
	if archiving {
		if err := pauseSeries(ctx, tx, id, time.Now().Format(DateLayout)); err != nil {
			return Project{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return Project{}, err
	}
	return s.GetProject(ctx, id)
}

// DeleteProject moves the project, with its topics, to the trash and returns the trash item's
// id. Its tasks and notes are kept without a project (ON DELETE SET NULL).
func (s *Store) DeleteProject(ctx context.Context, id int64) (int64, error) {
	return s.trashRow(ctx, TrashProject, "projects", id, func(ctx context.Context, q querier) (any, error) {
		p, err := getProject(ctx, q, id)
		if err != nil {
			return nil, err
		}
		d := DeletedProject{Project: p, Topics: []Topic{}, Memos: []DeletedLink{}}
		topics, err := listTopics(ctx, q)
		if err != nil {
			return nil, err
		}
		for _, t := range topics {
			if t.ProjectID == id {
				d.Topics = append(d.Topics, t)
			}
		}
		memos, err := listMemos(ctx, q)
		if err != nil {
			return nil, err
		}
		for _, m := range memos {
			if m.ProjectID != nil && *m.ProjectID == id {
				d.Memos = append(d.Memos, DeletedLink{m.ID, m.TopicID})
			}
		}
		if d.Tasks, err = idsOfProject(ctx, q, "tasks", id); err != nil {
			return nil, err
		}
		if d.Recurrences, err = idsOfProject(ctx, q, "recurrences", id); err != nil {
			return nil, err
		}
		d.Templates, err = idsOfProject(ctx, q, "templates", id)
		return d, err
	})
}

func idsOfProject(ctx context.Context, q querier, table string, projectID int64) ([]int64, error) {
	rows, err := q.QueryContext(ctx, `SELECT id FROM `+table+` WHERE project_id = ? ORDER BY id`, projectID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

func projectExists(ctx context.Context, q querier, id int64) (bool, error) {
	var n int
	err := q.QueryRowContext(ctx, `SELECT COUNT(*) FROM projects WHERE id = ?`, id).Scan(&n)
	return n > 0, err
}

func validateProject(p *Project) error {
	if p.Name == "" {
		return &ValidationError{"name is required"}
	}
	if len([]rune(p.Name)) > 200 {
		return &ValidationError{"name is too long"}
	}
	if len(p.Description) > maxDescLength {
		return &ValidationError{"description is too long"}
	}
	if !colorRe.MatchString(p.Color) {
		return &ValidationError{"color must look like #rrggbb"}
	}
	if p.DueDate != nil && *p.DueDate == "" {
		p.DueDate = nil
	}
	if p.DueDate != nil {
		return validDate(*p.DueDate)
	}
	return nil
}
