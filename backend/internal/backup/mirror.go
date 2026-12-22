package backup

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"strings"
)

// The mirror is a second folder holding a copy of every backup, so losing the disk (or the
// folder) does not lose them all: iCloud Drive, an external drive… It is off until chosen. The
// choice is kept in a file beside the backups, not in the database, so a restore leaves it alone.
const settingsFile = "settings.json"

type settings struct {
	Mirror string `json:"mirror"`
}

// MirrorError is a problem with the mirror folder, worded for the user.
type MirrorError struct{ Msg string }

func (e *MirrorError) Error() string { return e.Msg }

func readMirror(dir string) string {
	var s settings
	b, err := os.ReadFile(filepath.Join(dir, settingsFile))
	if err != nil {
		return ""
	}
	if err := json.Unmarshal(b, &s); err != nil {
		log.Printf("backup: %s: %v", settingsFile, err)
	}
	return s.Mirror
}

// Mirror returns the mirror folder ("" when off) and what went wrong the last time it was written.
func (m *Manager) Mirror() (string, error) {
	m.mirrorMu.Lock()
	defer m.mirrorMu.Unlock()
	return m.mirror, m.mirrorErr
}

// SuggestedMirror is a folder in iCloud Drive, or "" on a computer without it.
func SuggestedMirror() string {
	home, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	drive := filepath.Join(home, "Library", "Mobile Documents", "com~apple~CloudDocs")
	if st, err := os.Stat(drive); err != nil || !st.IsDir() {
		return ""
	}
	return filepath.Join(drive, "jobPlanner Yedekleri")
}

// SetMirror chooses the mirror folder and copies the backups there; "" turns it off (copies
// already made stay). A folder that cannot be written is refused and the choice stays as it was.
func (m *Manager) SetMirror(dir string) error {
	m.syncMu.Lock()
	defer m.syncMu.Unlock()
	dir = strings.TrimSpace(dir)
	if rest, ok := strings.CutPrefix(dir, "~/"); ok {
		home, err := os.UserHomeDir()
		if err != nil {
			return err
		}
		dir = filepath.Join(home, rest)
	}
	if dir != "" {
		if !filepath.IsAbs(dir) {
			return &MirrorError{"Klasörün tam yolunu yazın (/ ya da ~/ ile başlar)."}
		}
		dir = filepath.Clean(dir)
		if err := m.copyTo(dir); err != nil {
			return err
		}
	}
	if err := os.MkdirAll(m.Dir, 0o755); err != nil {
		return err
	}
	b, err := json.Marshal(settings{Mirror: dir})
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(m.Dir, settingsFile), b, 0o644); err != nil {
		return err
	}
	m.mirrorMu.Lock()
	m.mirror, m.mirrorErr = dir, nil
	m.mirrorMu.Unlock()
	return nil
}

// Sync copies backups the mirror lacks and returns (and remembers) what went wrong.
func (m *Manager) Sync() error {
	m.syncMu.Lock()
	defer m.syncMu.Unlock()
	dir, _ := m.Mirror()
	if dir == "" {
		return nil
	}
	err := m.copyTo(dir)
	if err != nil {
		log.Printf("backup: mirror: %v", err)
	}
	m.mirrorMu.Lock()
	m.mirrorErr = err
	m.mirrorMu.Unlock()
	return err
}

func (m *Manager) copyTo(dir string) error {
	// Only the last folder is created: a missing parent means a drive that is not connected.
	if err := os.Mkdir(dir, 0o755); err != nil && !os.IsExist(err) {
		if os.IsNotExist(err) {
			return &MirrorError{"Klasör bulunamadı: " + filepath.Dir(dir) + ". Disk takılı mı?"}
		}
		return &MirrorError{"Klasör oluşturulamadı: " + dir}
	}
	st, err := os.Stat(dir)
	if err != nil || !st.IsDir() {
		return &MirrorError{"Bu bir klasör değil: " + dir}
	}
	if own, err := os.Stat(m.Dir); err == nil && os.SameFile(own, st) {
		return &MirrorError{"İkinci klasör, yedeklerin zaten durduğu klasör olamaz."}
	}
	list, err := listDir(m.Dir)
	if err != nil {
		return err
	}
	for _, b := range list {
		target := filepath.Join(dir, b.Name)
		if _, err := os.Stat(target); err == nil {
			continue
		}
		err := copyFile(filepath.Join(m.Dir, b.Name), target)
		if errors.Is(err, os.ErrNotExist) {
			if _, serr := os.Stat(filepath.Join(m.Dir, b.Name)); os.IsNotExist(serr) {
				continue // pruned meanwhile
			}
		}
		if err != nil {
			log.Printf("backup: mirror: %v", err)
			return &MirrorError{"Klasöre yazılamadı: " + dir}
		}
	}
	// An empty list still checks that the folder can be written.
	probe := filepath.Join(dir, ".jobplanner.tmp")
	if err := os.WriteFile(probe, nil, 0o644); err != nil {
		return &MirrorError{"Klasöre yazılamadı: " + dir}
	}
	os.Remove(probe)
	if err := prune(dir, m.Keep); err != nil {
		return fmt.Errorf("prune mirror: %w", err)
	}
	return nil
}

// copyFile writes under a temporary name first, so an interrupted copy is not taken for a backup.
func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := filepath.Join(filepath.Dir(dst), ".jobplanner.tmp")
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}
	_, err = io.Copy(out, in)
	if err == nil {
		err = out.Sync()
	}
	if cerr := out.Close(); err == nil {
		err = cerr
	}
	if err == nil {
		err = os.Rename(tmp, dst)
	}
	if err != nil {
		os.Remove(tmp)
	}
	return err
}
