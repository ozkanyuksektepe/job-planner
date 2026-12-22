// Package backup writes consistent copies of the SQLite database into a folder:
// one a day automatically, on demand, and before an update of the app or a restore. The newest
// Keep of each kind are kept, so many manual ones do not push out the daily ones. The folder can
// be mirrored to a second one (mirror.go).
package backup

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"sync"
	"time"
)

const (
	prefix     = "jobplanner-"
	timeLayout = "2006-01-02-150405"
	// Every is how old the newest backup may get before an automatic one is made.
	Every = 24 * time.Hour
)

// The kinds of backup, as written in the file name ("jobplanner-2026-12-22-140000-manual.db").
// Automatic ones have no mark; neither do any made before kinds existed.
const (
	Auto    = "auto"
	Manual  = "manual"
	Update  = "update"  // before a new version of the app changed the database
	Restore = "restore" // before going back to a backup
)

var nameRe = regexp.MustCompile(`^jobplanner-(\d{4}-\d{2}-\d{2}-\d{6})(?:-(manual|update|restore))?\.db$`)

type Info struct {
	Name      string    `json:"name"`
	Kind      string    `json:"kind"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"created_at"`
}

type Manager struct {
	db   *sql.DB
	Dir  string
	Keep int
	now  func() time.Time
	mu   sync.Mutex

	mirrorMu  sync.Mutex // guards the fields below; never held while waiting for mu's work
	mirror    string
	mirrorErr error
	syncMu    sync.Mutex // one mirroring at a time
}

func New(db *sql.DB, dir string, keep int) (*Manager, error) {
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	if keep < 1 {
		keep = 1
	}
	return &Manager{db: db, Dir: abs, Keep: keep, now: time.Now, mirror: readMirror(abs)}, nil
}

// Create makes a backup asked for by the user and mirrors it. A mirror that cannot be written
// does not fail the backup; see Mirror.
func (m *Manager) Create(ctx context.Context) (Info, error) {
	info, err := m.create(ctx, Manual)
	if err == nil {
		m.Sync()
	}
	return info, err
}

// CreateBeforeUpdate makes the backup taken before migrations change the database.
func (m *Manager) CreateBeforeUpdate(ctx context.Context) (Info, error) { return m.create(ctx, Update) }

// create writes a backup now (VACUUM INTO gives a consistent, compact copy
// even while the app is running) and prunes old ones of its kind.
func (m *Manager) create(ctx context.Context, kind string) (Info, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := os.MkdirAll(m.Dir, 0o755); err != nil {
		return Info{}, err
	}
	t := m.now()
	name := prefix + t.Format(timeLayout)
	if kind != Auto {
		name += "-" + kind
	}
	name += ".db"
	path := filepath.Join(m.Dir, name)
	// Two backups in the same second would collide; VACUUM INTO refuses to overwrite.
	if _, err := os.Stat(path); err == nil {
		return fileInfo(m.Dir, name)
	}
	// Written under another name first, so a backup cut short never looks like a whole one.
	tmp := filepath.Join(m.Dir, ".backup.tmp")
	os.Remove(tmp)
	if _, err := m.db.ExecContext(ctx, `VACUUM INTO ?`, tmp); err != nil {
		os.Remove(tmp)
		return Info{}, fmt.Errorf("backup: %w", err)
	}
	if err := os.Rename(tmp, path); err != nil {
		return Info{}, fmt.Errorf("backup: %w", err)
	}
	if err := prune(m.Dir, m.Keep); err != nil {
		log.Printf("backup: prune: %v", err)
	}
	return fileInfo(m.Dir, name)
}

// List returns the backups, newest first: those in the folder, and any only the mirror has (on
// a new computer, say).
func (m *Manager) List() ([]Info, error) {
	out, err := listDir(m.Dir)
	if err != nil {
		return nil, err
	}
	if mirror, _ := m.Mirror(); mirror != "" {
		if copies, err := listDir(mirror); err == nil {
			for _, c := range copies {
				if !slices.ContainsFunc(out, func(b Info) bool { return b.Name == c.Name }) {
					out = append(out, c)
				}
			}
			sortNewest(out)
		}
	}
	return out, nil
}

func sortNewest(list []Info) {
	sort.Slice(list, func(i, j int) bool { return list[i].Name > list[j].Name })
}

func listDir(dir string) ([]Info, error) {
	entries, err := os.ReadDir(dir)
	if os.IsNotExist(err) {
		return []Info{}, nil
	}
	if err != nil {
		return nil, err
	}
	out := []Info{}
	for _, e := range entries {
		if e.IsDir() || !nameRe.MatchString(e.Name()) {
			continue
		}
		info, err := fileInfo(dir, e.Name())
		if err != nil {
			continue
		}
		out = append(out, info)
	}
	sortNewest(out)
	return out, nil
}

// Path returns the file of a backup by name, or false if the name is not one of ours.
func (m *Manager) Path(name string) (string, bool) {
	if !nameRe.MatchString(name) {
		return "", false
	}
	mirror, _ := m.Mirror()
	for _, dir := range []string{m.Dir, mirror} {
		if dir == "" {
			continue
		}
		p := filepath.Join(dir, name)
		if _, err := os.Stat(p); err == nil {
			return p, true
		}
	}
	return "", false
}

// EnsureRecent makes an automatic backup if there is none newer than Every.
func (m *Manager) EnsureRecent(ctx context.Context) error {
	list, err := listDir(m.Dir)
	if err != nil {
		return err
	}
	for _, b := range list {
		if b.Kind == Auto && m.now().Sub(b.CreatedAt) < Every {
			return nil
		}
	}
	_, err = m.create(ctx, Auto)
	return err
}

// Run checks every hour (and once at start) that a recent backup exists and is mirrored, until ctx ends.
func (m *Manager) Run(ctx context.Context) {
	check := func() {
		if err := m.EnsureRecent(ctx); err != nil {
			log.Printf("backup: %v", err)
		}
		m.Sync()
	}
	check()
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			check()
		}
	}
}

// prune keeps the newest keep backups of each kind in dir.
func prune(dir string, keep int) error {
	list, err := listDir(dir)
	if err != nil {
		return err
	}
	seen := map[string]int{}
	for _, b := range list {
		if seen[b.Kind]++; seen[b.Kind] <= keep {
			continue
		}
		if err := os.Remove(filepath.Join(dir, b.Name)); err != nil {
			return err
		}
	}
	return nil
}

func fileInfo(dir, name string) (Info, error) {
	parts := nameRe.FindStringSubmatch(name)
	if parts == nil {
		return Info{}, fmt.Errorf("not a backup: %s", name)
	}
	st, err := os.Stat(filepath.Join(dir, name))
	if err != nil {
		return Info{}, err
	}
	kind := parts[2]
	if kind == "" {
		kind = Auto
	}
	created, err := time.ParseInLocation(timeLayout, parts[1], time.Local)
	if err != nil {
		created = st.ModTime()
	}
	return Info{Name: name, Kind: kind, Size: st.Size(), CreatedAt: created}, nil
}
