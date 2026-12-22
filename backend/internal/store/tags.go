package store

import (
	"context"
	"sort"
	"strings"
	"unicode"
)

const (
	maxTagLen     = 32
	maxTaskTags   = 10
	tagSeparators = ","
)

// NormalizeTag turns typed text into a tag: without a leading @ or #, lowercase (Turkish
// rules), spaces as "-". Letters, digits, "-", "_" and "." are allowed; "" means invalid.
func NormalizeTag(s string) string {
	s = strings.TrimSpace(s)
	s = strings.TrimLeft(s, "@#")
	s = strings.ToLowerSpecial(unicode.TurkishCase, s)
	s = strings.Join(strings.Fields(s), "-")
	if s == "" || len([]rune(s)) > maxTagLen {
		return ""
	}
	for _, r := range s {
		if !unicode.IsLetter(r) && !unicode.IsDigit(r) && r != '-' && r != '_' && r != '.' {
			return ""
		}
	}
	return s
}

// cleanTags normalizes, de-duplicates and sorts tags; an invalid one is an error.
func cleanTags(tags []string) ([]string, error) {
	seen := map[string]bool{}
	out := []string{}
	for _, raw := range tags {
		if strings.TrimSpace(raw) == "" {
			continue
		}
		t := NormalizeTag(raw)
		if t == "" {
			return nil, &ValidationError{"invalid tag: " + raw + " (letters, digits, - _ . up to 32)"}
		}
		if !seen[t] {
			seen[t] = true
			out = append(out, t)
		}
	}
	if len(out) > maxTaskTags {
		return nil, &ValidationError{"at most 10 tags"}
	}
	sort.Strings(out)
	return out, nil
}

// splitTags reads a comma-separated tag list (as stored on series and templates, and as
// GROUP_CONCAT returns them) sorted.
func splitTags(s string) []string {
	out := []string{}
	for _, t := range strings.Split(s, tagSeparators) {
		if t != "" {
			out = append(out, t)
		}
	}
	sort.Strings(out)
	return out
}

func joinTags(tags []string) string { return strings.Join(tags, tagSeparators) }

// setTaskTags replaces a task's tags (already cleaned).
func setTaskTags(ctx context.Context, db execer, taskID int64, tags []string) error {
	if _, err := db.ExecContext(ctx, `DELETE FROM task_tags WHERE task_id = ?`, taskID); err != nil {
		return err
	}
	for _, t := range tags {
		if _, err := db.ExecContext(ctx, `INSERT INTO task_tags (task_id, tag) VALUES (?, ?)`, taskID, t); err != nil {
			return err
		}
	}
	return nil
}

// TagCount is a tag with how many tasks carry it, and how many of those are open.
type TagCount struct {
	Tag   string `json:"tag"`
	Total int    `json:"total"`
	Open  int    `json:"open"`
}

// CreateTag adds a tag that stays listed without any task. An existing one is returned as is.
func (s *Store) CreateTag(ctx context.Context, name string) (TagCount, error) {
	tag := NormalizeTag(name)
	if tag == "" {
		return TagCount{}, &ValidationError{"invalid tag name (letters, digits, - _ . up to 32)"}
	}
	if _, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO tags (tag, created_at) VALUES (?, ?)`, tag, nowUTC()); err != nil {
		return TagCount{}, err
	}
	c := TagCount{Tag: tag}
	err := s.db.QueryRowContext(ctx, `
		SELECT COUNT(*), COALESCE(SUM(t.status IN ('draft', 'approved', 'in_progress')), 0)
		FROM task_tags tt JOIN tasks t ON t.id = tt.task_id WHERE tt.tag = ?`, tag).Scan(&c.Total, &c.Open)
	return c, err
}

// ListTags returns every tag in use or created on its own, by name.
func (s *Store) ListTags(ctx context.Context) ([]TagCount, error) {
	rows, err := s.db.QueryContext(ctx, `
		SELECT n.tag, COUNT(t.id), COALESCE(SUM(t.status IN ('draft', 'approved', 'in_progress')), 0)
		FROM (SELECT tag FROM tags UNION SELECT tag FROM task_tags) n
		LEFT JOIN task_tags tt ON tt.tag = n.tag
		LEFT JOIN tasks t ON t.id = tt.task_id
		GROUP BY n.tag ORDER BY n.tag`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []TagCount{}
	for rows.Next() {
		var c TagCount
		if err := rows.Scan(&c.Tag, &c.Total, &c.Open); err != nil {
			return nil, err
		}
		out = append(out, c)
	}
	return out, rows.Err()
}

// RenameTag renames a tag everywhere (tasks, repeating series, templates); renaming onto an
// existing tag merges the two. to == "" removes the tag everywhere. Returns the tasks changed.
func (s *Store) RenameTag(ctx context.Context, from, to string) (int64, error) {
	from = NormalizeTag(from)
	if from == "" {
		return 0, &ValidationError{"invalid tag"}
	}
	if to != "" {
		if to = NormalizeTag(to); to == "" {
			return 0, &ValidationError{"invalid tag name (letters, digits, - _ . up to 32)"}
		}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	var n int64
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM task_tags WHERE tag = ?`, from).Scan(&n); err != nil {
		return 0, err
	}
	var created bool
	if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM tags WHERE tag = ?)`, from).Scan(&created); err != nil {
		return 0, err
	}
	if n == 0 && !created {
		return 0, ErrNotFound
	}
	if created && to != from {
		if to != "" {
			if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO tags (tag, created_at)
				SELECT ?, created_at FROM tags WHERE tag = ?`, to, from); err != nil {
				return 0, err
			}
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM tags WHERE tag = ?`, from); err != nil {
			return 0, err
		}
	}
	if to != "" && to != from {
		if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO task_tags (task_id, tag)
			SELECT task_id, ? FROM task_tags WHERE tag = ?`, to, from); err != nil {
			return 0, err
		}
	}
	if to != from {
		if _, err := tx.ExecContext(ctx, `DELETE FROM task_tags WHERE tag = ?`, from); err != nil {
			return 0, err
		}
	}
	if _, err := tx.ExecContext(ctx, `UPDATE tasks SET updated_at = ?
		WHERE id IN (SELECT task_id FROM task_tags WHERE tag = ?)`, nowUTC(), to); err != nil {
		return 0, err
	}
	// Series and templates keep tags as text.
	for _, table := range []string{"recurrences", "templates"} {
		rows, err := tx.QueryContext(ctx, `SELECT id, tags FROM `+table+` WHERE tags != ''`)
		if err != nil {
			return 0, err
		}
		type change struct {
			id   int64
			tags string
		}
		var changes []change
		for rows.Next() {
			var id int64
			var tags string
			if err := rows.Scan(&id, &tags); err != nil {
				rows.Close()
				return 0, err
			}
			list := splitTags(tags)
			var next []string
			hit := false
			for _, t := range list {
				if t == from {
					hit = true
					if to != "" {
						next = append(next, to)
					}
				} else {
					next = append(next, t)
				}
			}
			if hit {
				cleaned, _ := cleanTags(next)
				changes = append(changes, change{id, joinTags(cleaned)})
			}
		}
		rows.Close()
		for _, c := range changes {
			if _, err := tx.ExecContext(ctx, `UPDATE `+table+` SET tags = ? WHERE id = ?`, c.tags, c.id); err != nil {
				return 0, err
			}
		}
	}
	return n, tx.Commit()
}
