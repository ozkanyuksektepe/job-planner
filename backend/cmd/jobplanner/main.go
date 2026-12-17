package main

import (
	"context"
	"flag"
	"log"
	"net/http"
	"os"
	"path/filepath"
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
	backupKeep := flag.Int("backup-keep", 14, "number of backups to keep")
	flag.Parse()
	if *backupDir == "" {
		*backupDir = filepath.Join(filepath.Dir(*dbPath), "backups")
	}

	conn, err := db.Open(*dbPath)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	defer conn.Close()

	backups, err := backup.New(conn, *backupDir, *backupKeep)
	if err != nil {
		log.Fatalf("backups: %v", err)
	}
	// A backup at start if the last one is a day old, then checked hourly.
	go backups.Run(context.Background())

	mux := http.NewServeMux()
	api.New(store.New(conn), backups).Register(mux)
	mux.Handle("/", web.Handler())

	srv := &http.Server{
		Addr:              *addr,
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("jobPlanner: http://%s (db: %s, backups: %s)", *addr, *dbPath, backups.Dir)
	log.Fatal(srv.ListenAndServe())
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
