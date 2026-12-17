-- One free-text note per day (local date YYYY-MM-DD). An empty note is deleted.
CREATE TABLE day_notes (
    date       TEXT PRIMARY KEY,
    body       TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
