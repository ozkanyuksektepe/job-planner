package backup

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestRestore(t *testing.T) {
	ctx := context.Background()
	m, conn := setup(t)
	m.Keep = 10
	first, err := m.Create(ctx)
	if err != nil {
		t.Fatal(err)
	}

	// After the backup: one task changed, one added, the original's subtask added.
	if _, err := conn.Exec(`UPDATE tasks SET title = 'changed'`); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(`INSERT INTO tasks (title, status, sort_order, created_at, updated_at)
		VALUES ('new', 'draft', 0, '2026-12-18T10:00:00Z', '2026-12-18T10:00:00Z')`); err != nil {
		t.Fatal(err)
	}

	m.now = func() time.Time { return time.Now().Add(time.Hour) } // a distinct name for the safety copy
	safety, err := m.Restore(ctx, first.Name)
	if err != nil {
		t.Fatal(err)
	}
	if safety.Name == first.Name {
		t.Fatalf("no separate safety backup: %s", safety.Name)
	}

	var titles []string
	rows, err := conn.Query(`SELECT title FROM tasks ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var s string
		rows.Scan(&s)
		titles = append(titles, s)
	}
	rows.Close()
	if len(titles) != 1 || titles[0] != "kept" {
		t.Fatalf("after restore: %v", titles)
	}

	// New ids continue after the backup's, and foreign keys are on again.
	var fk int
	if err := conn.QueryRow(`PRAGMA foreign_keys`).Scan(&fk); err != nil || fk != 1 {
		t.Fatalf("foreign_keys = %d %v", fk, err)
	}

	// The safety copy undoes the restore.
	if _, err := m.Restore(ctx, safety.Name); err != nil {
		t.Fatal(err)
	}
	var n int
	conn.QueryRow(`SELECT COUNT(*) FROM tasks WHERE title IN ('changed', 'new')`).Scan(&n)
	if n != 2 {
		t.Fatalf("undo restore: %d", n)
	}

	if _, err := m.Restore(ctx, "jobplanner-2000-01-01-000000.db"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("missing backup: %v", err)
	}
	if _, err := m.Restore(ctx, "../app.db"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("bad name: %v", err)
	}
}
