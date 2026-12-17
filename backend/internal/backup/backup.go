// Package backup writes consistent copies of the SQLite database into a folder:
// one a day automatically, and on demand. Only the newest Keep copies are kept.
package backup

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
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

var nameRe = regexp.MustCompile(`^jobplanner-\d{4}-\d{2}-\d{2}-\d{6}\.db$`)

type Info struct {
	Name      string    `json:"name"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"created_at"`
}

type Manager struct {
	db   *sql.DB
	Dir  string
	Keep int
	now  func() time.Time
	mu   sync.Mutex
}

func New(db *sql.DB, dir string, keep int) (*Manager, error) {
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	if keep < 1 {
		keep = 1
	}
	return &Manager{db: db, Dir: abs, Keep: keep, now: time.Now}, nil
}

// Create writes a backup now (VACUUM INTO gives a consistent, compact copy
// even while the app is running) and prunes old ones.
func (m *Manager) Create(ctx context.Context) (Info, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := os.MkdirAll(m.Dir, 0o755); err != nil {
		return Info{}, err
	}
	t := m.now()
	name := prefix + t.Format(timeLayout) + ".db"
	path := filepath.Join(m.Dir, name)
	// Two backups in the same second would collide; VACUUM INTO refuses to overwrite.
	if _, err := os.Stat(path); err == nil {
		return m.info(name)
	}
	if _, err := m.db.ExecContext(ctx, `VACUUM INTO ?`, path); err != nil {
		return Info{}, fmt.Errorf("backup: %w", err)
	}
	if err := m.prune(); err != nil {
		log.Printf("backup: prune: %v", err)
	}
	return m.info(name)
}

// List returns the backups, newest first.
func (m *Manager) List() ([]Info, error) {
	entries, err := os.ReadDir(m.Dir)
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
		info, err := m.info(e.Name())
		if err != nil {
			continue
		}
		out = append(out, info)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name > out[j].Name })
	return out, nil
}

// Path returns the file of a backup by name, or false if the name is not one of ours.
func (m *Manager) Path(name string) (string, bool) {
	if !nameRe.MatchString(name) {
		return "", false
	}
	p := filepath.Join(m.Dir, name)
	if _, err := os.Stat(p); err != nil {
		return "", false
	}
	return p, true
}

// EnsureRecent makes a backup if there is none newer than Every.
func (m *Manager) EnsureRecent(ctx context.Context) error {
	list, err := m.List()
	if err != nil {
		return err
	}
	if len(list) > 0 && m.now().Sub(list[0].CreatedAt) < Every {
		return nil
	}
	_, err = m.Create(ctx)
	return err
}

// Run checks every hour (and once at start) that a recent backup exists, until ctx ends.
func (m *Manager) Run(ctx context.Context) {
	check := func() {
		if err := m.EnsureRecent(ctx); err != nil {
			log.Printf("backup: %v", err)
		}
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

func (m *Manager) prune() error {
	list, err := m.List()
	if err != nil {
		return err
	}
	for _, b := range list[min(len(list), m.Keep):] {
		if err := os.Remove(filepath.Join(m.Dir, b.Name)); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) info(name string) (Info, error) {
	st, err := os.Stat(filepath.Join(m.Dir, name))
	if err != nil {
		return Info{}, err
	}
	ts := name[len(prefix) : len(name)-len(".db")]
	created, err := time.ParseInLocation(timeLayout, ts, time.Local)
	if err != nil {
		created = st.ModTime()
	}
	return Info{Name: name, Size: st.Size(), CreatedAt: created}, nil
}
