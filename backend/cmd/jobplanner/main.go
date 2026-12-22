package main

import (
	"context"
	"database/sql"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"jobplanner/internal/api"
	"jobplanner/internal/backup"
	"jobplanner/internal/db"
	"jobplanner/internal/store"
	"jobplanner/internal/web"
)

func main() {
	addr := flag.String("addr", envOr("JOBPLANNER_ADDR", "127.0.0.1:8080"), "listen address")
	dbPath := flag.String("db", envOr("JOBPLANNER_DB", "jobplanner.db"), "SQLite database file")
	backupDir := flag.String("backup-dir", os.Getenv("JOBPLANNER_BACKUP_DIR"), "backup folder (default: backups/ next to the database)")
	backupKeep := flag.Int("backup-keep", 14, "number of backups to keep of each kind (automatic, manual, before an update, before a restore)")
	withParent := flag.Bool("with-parent", false, "print \"ready\" once listening and stop when stdin closes (used by the Mac app)")
	flag.Parse()
	if *backupDir == "" {
		*backupDir = filepath.Join(filepath.Dir(*dbPath), "backups")
	}

	// A new version of the app changes the database when it first opens it: keep a copy of the old one.
	conn, err := db.OpenWith(*dbPath, func(conn *sql.DB) error {
		m, err := backup.New(conn, *backupDir, *backupKeep)
		if err != nil {
			return err
		}
		info, err := m.CreateBeforeUpdate(context.Background())
		if err == nil {
			log.Printf("backup before update: %s", info.Name)
		}
		return err
	})
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	defer conn.Close()

	backups, err := backup.New(conn, *backupDir, *backupKeep)
	if err != nil {
		log.Fatalf("backups: %v", err)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	// A backup at start if the last one is a day old, then checked hourly.
	go backups.Run(ctx)

	mux := http.NewServeMux()
	api.New(store.New(conn), backups).Register(mux)
	mux.Handle("/", web.Handler())

	srv := &http.Server{
		Addr:              *addr,
		Handler:           web.Guard(mux),
		ReadHeaderTimeout: 10 * time.Second,
	}
	ln, err := net.Listen("tcp", *addr)
	if err != nil {
		log.Fatal(err)
	}
	log.Printf("jobPlanner: http://%s (db: %s, backups: %s)", *addr, *dbPath, backups.Dir)
	if *withParent {
		fmt.Println("ready")
		// The parent holds the other end of stdin, so this also ends if it crashes.
		go func() {
			io.Copy(io.Discard, os.Stdin)
			stop()
		}()
	}

	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		<-ctx.Done()
		// Let running requests finish so no save is cut off.
		timeout, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		srv.Shutdown(timeout)
	}()
	if err := srv.Serve(ln); !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
	<-stopped
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
