package backup

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"
	"time"

	"jobplanner/internal/db"
)

func setup(t *testing.T) (*Manager, *sql.DB) {
	t.Helper()
	dir := t.TempDir()
	conn, err := db.Open(filepath.Join(dir, "app.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { conn.Close() })
	if _, err := conn.Exec(`INSERT INTO tasks (title, status, plan_date, sort_order, created_at, updated_at)
		VALUES ('kept', 'draft', '2026-12-17', 0, '2026-12-17T10:00:00Z', '2026-12-17T10:00:00Z')`); err != nil {
		t.Fatal(err)
	}
	m, err := New(conn, filepath.Join(dir, "backups"), 3)
	if err != nil {
		t.Fatal(err)
	}
	return m, conn
}

func TestCreateIsReadableCopy(t *testing.T) {
	m, _ := setup(t)
	info, err := m.Create(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	p, ok := m.Path(info.Name)
	if !ok || info.Size == 0 {
		t.Fatalf("backup missing: %+v", info)
	}
	copy, err := sql.Open("sqlite", "file:"+p+"?mode=ro")
	if err != nil {
		t.Fatal(err)
	}
	defer copy.Close()
	var title string
	if err := copy.QueryRow(`SELECT title FROM tasks`).Scan(&title); err != nil || title != "kept" {
		t.Fatalf("copy has %q, %v", title, err)
	}
}

func TestPruneAndEnsureRecent(t *testing.T) {
	m, _ := setup(t)
	ctx := context.Background()
	clock := time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	m.now = func() time.Time { return clock }

	for i := 0; i < 5; i++ {
		if _, err := m.create(ctx, Auto); err != nil {
			t.Fatal(err)
		}
		clock = clock.Add(time.Hour)
	}
	list, _ := m.List()
	if len(list) != 3 {
		t.Fatalf("kept %d backups, want 3", len(list))
	}
	if list[0].Name != "jobplanner-2026-12-01-130000.db" {
		t.Fatalf("newest first: got %s", list[0].Name)
	}

	// Fresh enough: nothing new.
	if err := m.EnsureRecent(ctx); err != nil {
		t.Fatal(err)
	}
	if l, _ := m.List(); l[0].Name != list[0].Name {
		t.Fatal("made a backup though the last one is recent")
	}
	// A day later: a new one.
	clock = clock.Add(Every)
	if err := m.EnsureRecent(ctx); err != nil {
		t.Fatal(err)
	}
	if l, _ := m.List(); l[0].Name == list[0].Name {
		t.Fatal("no backup after a day")
	}
}

func TestPathRejectsOtherFiles(t *testing.T) {
	m, _ := setup(t)
	for _, name := range []string{"../app.db", "app.db", "jobplanner-x.db"} {
		if _, ok := m.Path(name); ok {
			t.Fatalf("accepted %q", name)
		}
	}
}
