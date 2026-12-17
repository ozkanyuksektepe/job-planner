package main

import (
	"flag"
	"log"
	"net/http"
	"os"
	"time"

	"jobplanner/internal/api"
	"jobplanner/internal/db"
	"jobplanner/internal/store"
	"jobplanner/internal/web"
)

func main() {
	addr := flag.String("addr", envOr("JOBPLANNER_ADDR", "127.0.0.1:8080"), "listen address")
	dbPath := flag.String("db", envOr("JOBPLANNER_DB", "jobplanner.db"), "SQLite database file")
	flag.Parse()

	conn, err := db.Open(*dbPath)
	if err != nil {
		log.Fatalf("open database: %v", err)
	}
	defer conn.Close()

	mux := http.NewServeMux()
	api.New(store.New(conn)).Register(mux)
	mux.Handle("/", web.Handler())

	srv := &http.Server{
		Addr:              *addr,
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	log.Printf("jobPlanner: http://%s (db: %s)", *addr, *dbPath)
	log.Fatal(srv.ListenAndServe())
}

func envOr(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}
