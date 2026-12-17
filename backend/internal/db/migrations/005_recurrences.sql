-- A repeating task: the template its occurrences are created from.
CREATE TABLE recurrences (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    freq              TEXT    NOT NULL CHECK (freq IN ('daily', 'weekdays', 'weekly', 'monthly')),
    -- first day; weekly repeats on its weekday, monthly on its day of month
    start_date        TEXT    NOT NULL,
    -- occurrences exist up to and including this day
    generated_through TEXT    NOT NULL,
    project_id        INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    title             TEXT    NOT NULL,
    description       TEXT    NOT NULL DEFAULT '',
    priority          INTEGER NOT NULL DEFAULT 0,
    created_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

ALTER TABLE tasks ADD COLUMN recurrence_id INTEGER REFERENCES recurrences(id) ON DELETE SET NULL;
CREATE INDEX idx_tasks_recurrence_id ON tasks(recurrence_id);
