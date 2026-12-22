package backup

import (
	"context"
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"jobplanner/internal/db"
)

func count(list []Info) map[string]int {
	out := map[string]int{}
	for _, b := range list {
		out[b.Kind]++
	}
	return out
}

func TestManualBackupsKeepTheDailyOnes(t *testing.T) {
	ctx := context.Background()
	m, _ := setup(t) // keeps 3 of each kind
	clock := time.Date(2026, 12, 1, 9, 0, 0, 0, time.Local)
	m.now = func() time.Time { return clock }
	for range 3 {
		if err := m.EnsureRecent(ctx); err != nil {
			t.Fatal(err)
		}
		clock = clock.Add(Every)
	}
	for range 10 {
		if _, err := m.Create(ctx); err != nil {
			t.Fatal(err)
		}
		clock = clock.Add(time.Second)
	}
	list, err := m.List()
	if err != nil {
		t.Fatal(err)
	}
	if c := count(list); c[Auto] != 3 || c[Manual] != 3 {
		t.Fatalf("kept %v", c)
	}
}

func TestBackupBeforeUpdate(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "app.db")
	calls := 0
	open := func() error {
		conn, err := db.OpenWith(path, func(c *sql.DB) error {
			calls++
			m, err := New(c, filepath.Join(dir, "backups"), 3)
			if err != nil {
				return err
			}
			_, err = m.CreateBeforeUpdate(context.Background())
			return err
		})
		if err == nil {
			conn.Close()
		}
		return err
	}
	if err := open(); err != nil || calls != 0 {
		t.Fatalf("new database: %d calls, %v", calls, err)
	}
	if err := open(); err != nil || calls != 0 {
		t.Fatalf("up to date: %d calls, %v", calls, err)
	}

	// Take the last migration back, as if an older version had made the database.
	raw, err := sql.Open("sqlite", "file:"+path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := raw.Exec(`DROP TABLE postponements; DELETE FROM schema_migrations WHERE version = '015_postponements'`); err != nil {
		t.Fatal(err)
	}
	hasTable := func(c *sql.DB) (n int) {
		c.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE name = 'postponements'`).Scan(&n)
		return n
	}

	// No backup, no update.
	if _, err := db.OpenWith(path, func(*sql.DB) error { return errors.New("disk full") }); err == nil {
		t.Fatal("updated without a backup")
	}
	if hasTable(raw) != 0 {
		t.Fatal("database changed although the backup failed")
	}

	if err := open(); err != nil || calls != 1 {
		t.Fatalf("outdated: %d calls, %v", calls, err)
	}
	if hasTable(raw) != 1 {
		t.Fatal("not updated")
	}
	raw.Close()
	list, err := listDir(filepath.Join(dir, "backups"))
	if err != nil || len(list) != 1 || list[0].Kind != Update {
		t.Fatalf("backups: %+v %v", list, err)
	}
	old, err := sql.Open("sqlite", "file:"+filepath.Join(dir, "backups", list[0].Name)+"?mode=ro")
	if err != nil {
		t.Fatal(err)
	}
	defer old.Close()
	if hasTable(old) != 0 {
		t.Fatal("the backup was taken after the update")
	}
}

func TestMirror(t *testing.T) {
	ctx := context.Background()
	m, conn := setup(t)
	m.Keep = 10
	first, err := m.Create(ctx)
	if err != nil {
		t.Fatal(err)
	}

	var me *MirrorError
	file := filepath.Join(t.TempDir(), "file")
	os.WriteFile(file, nil, 0o644)
	for _, bad := range []string{"relative", m.Dir, file, filepath.Join(t.TempDir(), "unplugged", "backups")} {
		if err := m.SetMirror(bad); !errors.As(err, &me) {
			t.Fatalf("%s: %v", bad, err)
		}
	}
	if dir, _ := m.Mirror(); dir != "" {
		t.Fatalf("a refused folder was kept: %s", dir)
	}

	drive := t.TempDir()
	mirror := filepath.Join(drive, "copies")
	if err := m.SetMirror(mirror); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(mirror, first.Name)); err != nil {
		t.Fatal("existing backup not copied")
	}
	m.now = func() time.Time { return time.Now().Add(time.Hour) }
	second, err := m.Create(ctx)
	if err != nil {
		t.Fatal(err)
	}
	a, _ := os.ReadFile(filepath.Join(m.Dir, second.Name))
	b, _ := os.ReadFile(filepath.Join(mirror, second.Name))
	if len(a) == 0 || string(a) != string(b) {
		t.Fatal("new backup not copied whole")
	}

	// The choice survives a restart.
	if again, err := New(conn, m.Dir, 10); err != nil || again.mirror != mirror {
		t.Fatalf("mirror forgotten: %v", err)
	}

	// The drive is gone: backups still work, the problem is reported, then it recovers.
	away := drive + "-away"
	if err := os.Rename(drive, away); err != nil {
		t.Fatal(err)
	}
	m.now = func() time.Time { return time.Now().Add(2 * time.Hour) }
	third, err := m.Create(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if _, merr := m.Mirror(); merr == nil {
		t.Fatal("missing drive not reported")
	}
	if err := os.Rename(away, drive); err != nil {
		t.Fatal(err)
	}
	if err := m.Sync(); err != nil {
		t.Fatal(err)
	}
	if _, merr := m.Mirror(); merr != nil {
		t.Fatalf("still reported: %v", merr)
	}
	if _, err := os.Stat(filepath.Join(mirror, third.Name)); err != nil {
		t.Fatal("missed backup not caught up")
	}

	// The backup folder is lost: the copies are listed and can be restored.
	if err := os.RemoveAll(m.Dir); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(`DELETE FROM tasks`); err != nil {
		t.Fatal(err)
	}
	if list, err := m.List(); err != nil || len(list) != 3 {
		t.Fatalf("list from the mirror: %d %v", len(list), err)
	}
	if _, err := m.Restore(ctx, first.Name); err != nil {
		t.Fatal(err)
	}
	var n int
	if conn.QueryRow(`SELECT COUNT(*) FROM tasks`).Scan(&n); n != 1 {
		t.Fatalf("restored %d tasks", n)
	}

	// Off: nothing more is copied.
	if err := m.SetMirror(""); err != nil {
		t.Fatal(err)
	}
	m.now = func() time.Time { return time.Now().Add(5 * time.Hour) }
	last, _ := m.Create(ctx)
	if _, err := os.Stat(filepath.Join(mirror, last.Name)); err == nil {
		t.Fatal("copied after being turned off")
	}
}
