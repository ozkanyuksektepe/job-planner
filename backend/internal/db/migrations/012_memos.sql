-- Notes written on the notes page: any number per day, optionally belonging to a project.
-- (day_notes stays the single "note of the day" on the day page.)
CREATE TABLE memos (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    date       TEXT NOT NULL,
    project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    body       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX memos_date ON memos(date);
