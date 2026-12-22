package store

import (
	"context"
	"time"
)

// Export is everything the app stores, for a portable JSON copy.
type Export struct {
	ExportedAt  time.Time    `json:"exported_at"`
	Projects    []Project    `json:"projects"`
	Tasks       []Task       `json:"tasks"`
	Notes       []DayNote    `json:"notes"`
	Memos       []Memo       `json:"memos"`
	Topics      []Topic      `json:"topics"`
	Recurrences []Recurrence `json:"recurrences"`
	Subtasks    []Subtask    `json:"subtasks"`
	Templates   []Template   `json:"templates"`
	Tags        []TagCount   `json:"tags"`
}

func (s *Store) Export(ctx context.Context) (Export, error) {
	out := Export{ExportedAt: time.Now().UTC()}
	var err error
	if out.Projects, err = s.ListProjects(ctx); err != nil {
		return out, err
	}
	if out.Notes, err = s.ListDayNotes(ctx); err != nil {
		return out, err
	}
	if out.Memos, err = s.ListMemos(ctx); err != nil {
		return out, err
	}
	if out.Topics, err = s.ListTopics(ctx); err != nil {
		return out, err
	}
	if out.Recurrences, err = s.ListRecurrences(ctx); err != nil {
		return out, err
	}
	if out.Subtasks, err = s.AllSubtasks(ctx); err != nil {
		return out, err
	}
	if out.Templates, err = s.ListTemplates(ctx); err != nil {
		return out, err
	}
	if out.Tags, err = s.ListTags(ctx); err != nil {
		return out, err
	}

	rows, err := s.db.QueryContext(ctx, `SELECT `+taskColumns+` FROM tasks
		ORDER BY plan_date IS NULL, plan_date, sort_order, id`)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	out.Tasks = []Task{}
	for rows.Next() {
		t, err := scanTask(rows)
		if err != nil {
			return out, err
		}
		out.Tasks = append(out.Tasks, t)
	}
	return out, rows.Err()
}
