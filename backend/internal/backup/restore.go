package backup

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"

	"jobplanner/internal/db"
)

// ErrNewer is returned when a backup was made by a newer version of the app than this one.
var ErrNewer = errors.New("backup is from a newer version of jobPlanner")

// ErrNotFound is returned for a name that is not one of the backups.
var ErrNotFound = errors.New("backup not found")

// Restore replaces all data with the contents of the named backup and returns the backup it
// made of the data as it was just before, so the restore itself can be undone.
//
// The backup is copied aside and brought up to the current schema first (an older backup may
// lack newer columns and tables), then every table is replaced in one transaction.
func (m *Manager) Restore(ctx context.Context, name string) (Info, error) {
	src, ok := m.Path(name)
	if !ok {
		return Info{}, ErrNotFound
	}
	if err := os.MkdirAll(m.Dir, 0o755); err != nil { // the backup may be the mirror's
		return Info{}, err
	}
	tmp, err := m.prepare(src)
	if tmp != "" {
		defer removeDB(tmp)
	}
	if err != nil {
		return Info{}, err
	}

	// Taken after the copy: making it prunes old backups, which could include the chosen one.
	safety, err := m.create(ctx, Restore)
	if err != nil {
		return Info{}, fmt.Errorf("backup before restore: %w", err)
	}

	defer m.Sync()
	m.mu.Lock()
	defer m.mu.Unlock()
	if err := replaceAll(ctx, m.db, tmp); err != nil {
		return Info{}, err
	}
	return safety, nil
}

// prepare copies the backup next to the others and migrates the copy; it returns its path.
func (m *Manager) prepare(src string) (string, error) {
	f, err := os.CreateTemp(m.Dir, ".restore-*.db")
	if err != nil {
		return "", err
	}
	tmp := f.Name()
	in, err := os.Open(src)
	if err != nil {
		f.Close()
		return tmp, err
	}
	_, err = io.Copy(f, in)
	in.Close()
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return tmp, err
	}

	conn, err := db.Open(tmp)
	if err != nil {
		return tmp, fmt.Errorf("open backup: %w", err)
	}
	defer conn.Close()
	// A version this app does not know means the backup has a schema it cannot read safely.
	known, err := db.Versions()
	if err != nil {
		return tmp, err
	}
	rows, err := conn.Query(`SELECT version FROM schema_migrations`)
	if err != nil {
		return tmp, err
	}
	defer rows.Close()
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			return tmp, err
		}
		if !known[v] {
			return tmp, ErrNewer
		}
	}
	return tmp, rows.Err()
}

// replaceAll empties every table of conn and fills it from the database file at path.
func replaceAll(ctx context.Context, pool *sql.DB, path string) (err error) {
	conn, err := pool.Conn(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()

	// Foreign keys can only be switched outside a transaction; rows go in table by table.
	if _, err := conn.ExecContext(ctx, `PRAGMA foreign_keys = OFF`); err != nil {
		return err
	}
	defer conn.ExecContext(context.Background(), `PRAGMA foreign_keys = ON`)
	if _, err := conn.ExecContext(ctx, `ATTACH DATABASE ? AS src`, path); err != nil {
		return err
	}
	defer conn.ExecContext(context.Background(), `DETACH DATABASE src`)

	tables, err := tableNames(ctx, conn, "main")
	if err != nil {
		return err
	}
	srcTables, err := tableNames(ctx, conn, "src")
	if err != nil {
		return err
	}
	inSrc := map[string]bool{}
	for _, t := range srcTables {
		inSrc[t] = true
	}

	tx, err := conn.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, t := range tables {
		if t == "schema_migrations" {
			continue
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM main."`+t+`"`); err != nil {
			return err
		}
		if !inSrc[t] {
			continue
		}
		cols, err := sharedColumns(ctx, tx, t)
		if err != nil {
			return err
		}
		list := `"` + strings.Join(cols, `", "`) + `"`
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO main."`+t+`" (`+list+`) SELECT `+list+` FROM src."`+t+`"`); err != nil {
			return fmt.Errorf("restore %s: %w", t, err)
		}
	}
	// AUTOINCREMENT counters, so new ids do not reuse ones the backup knew.
	if _, err := tx.ExecContext(ctx, `DELETE FROM main.sqlite_sequence`); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO main.sqlite_sequence SELECT * FROM src.sqlite_sequence`); err != nil {
		return err
	}
	var bad int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM pragma_foreign_key_check`).Scan(&bad); err != nil {
		return err
	}
	if bad > 0 {
		return fmt.Errorf("restore: backup has %d rows with broken references", bad)
	}
	return tx.Commit()
}

type querier interface {
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

func tableNames(ctx context.Context, q querier, schema string) ([]string, error) {
	rows, err := q.QueryContext(ctx, `SELECT name FROM `+schema+`.sqlite_master
		WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

// sharedColumns lists the columns of table t that both databases have.
func sharedColumns(ctx context.Context, q querier, t string) ([]string, error) {
	rows, err := q.QueryContext(ctx, `SELECT m.name FROM pragma_table_info(?, 'main') m
		JOIN pragma_table_info(?, 'src') s ON s.name = m.name ORDER BY m.cid`, t, t)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			return nil, err
		}
		out = append(out, n)
	}
	return out, rows.Err()
}

func removeDB(path string) {
	for _, suffix := range []string{"", "-wal", "-shm", "-journal"} {
		os.Remove(path + suffix)
	}
}
