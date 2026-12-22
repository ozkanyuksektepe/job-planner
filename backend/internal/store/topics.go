package store

import (
	"context"
	"database/sql"
	"errors"
	"strings"
)

// Topic is a title inside a project that groups notes (memos).
type Topic struct {
	ID        int64  `json:"id"`
	ProjectID int64  `json:"project_id"`
	Name      string `json:"name"`
	CreatedAt string `json:"created_at"`
}

const maxTopicName = 120

// ListTopics returns the topics of all projects, oldest first.
func (s *Store) ListTopics(ctx context.Context) ([]Topic, error) { return listTopics(ctx, s.db) }

func listTopics(ctx context.Context, q querier) ([]Topic, error) {
	rows, err := q.QueryContext(ctx, `SELECT id, project_id, name, created_at FROM topics ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Topic{}
	for rows.Next() {
		var t Topic
		if err := rows.Scan(&t.ID, &t.ProjectID, &t.Name, &t.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *Store) getTopic(ctx context.Context, id int64) (Topic, error) {
	var t Topic
	err := s.db.QueryRowContext(ctx, `SELECT id, project_id, name, created_at FROM topics WHERE id = ?`, id).
		Scan(&t.ID, &t.ProjectID, &t.Name, &t.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return Topic{}, ErrNotFound
	}
	return t, err
}

// findTopic returns the project's topic with this name (ignoring case and accents), if any.
func (s *Store) findTopic(ctx context.Context, projectID int64, name string) (*Topic, error) {
	topics, err := s.ListTopics(ctx)
	if err != nil {
		return nil, err
	}
	for _, t := range topics {
		if t.ProjectID == projectID && Fold(t.Name) == Fold(name) {
			return &t, nil
		}
	}
	return nil, nil
}

func cleanTopicName(name string) (string, error) {
	name = strings.Join(strings.Fields(name), " ")
	if name == "" {
		return "", &ValidationError{"name is required"}
	}
	if len([]rune(name)) > maxTopicName {
		return "", &ValidationError{"name is too long"}
	}
	return name, nil
}

// CreateTopic adds a topic to a project; a name the project already has returns that topic.
func (s *Store) CreateTopic(ctx context.Context, projectID int64, name string) (Topic, error) {
	name, err := cleanTopicName(name)
	if err != nil {
		return Topic{}, err
	}
	if ok, err := projectExists(ctx, s.db, projectID); err != nil {
		return Topic{}, err
	} else if !ok {
		return Topic{}, &ValidationError{"project does not exist"}
	}
	if t, err := s.findTopic(ctx, projectID, name); err != nil {
		return Topic{}, err
	} else if t != nil {
		return *t, nil
	}
	res, err := s.db.ExecContext(ctx,
		`INSERT INTO topics (project_id, name, created_at) VALUES (?, ?, ?)`, projectID, name, nowUTC())
	if err != nil {
		return Topic{}, err
	}
	id, err := res.LastInsertId()
	if err != nil {
		return Topic{}, err
	}
	return s.getTopic(ctx, id)
}

func (s *Store) RenameTopic(ctx context.Context, id int64, name string) (Topic, error) {
	name, err := cleanTopicName(name)
	if err != nil {
		return Topic{}, err
	}
	t, err := s.getTopic(ctx, id)
	if err != nil {
		return Topic{}, err
	}
	if other, err := s.findTopic(ctx, t.ProjectID, name); err != nil {
		return Topic{}, err
	} else if other != nil && other.ID != id {
		return Topic{}, &ValidationError{"the project already has a topic with this name"}
	}
	if _, err := s.db.ExecContext(ctx, `UPDATE topics SET name = ? WHERE id = ?`, name, id); err != nil {
		return Topic{}, err
	}
	return s.getTopic(ctx, id)
}

// DeleteTopic removes the title; its notes stay in the project without one (ON DELETE SET NULL).
func (s *Store) DeleteTopic(ctx context.Context, id int64) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM topics WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
