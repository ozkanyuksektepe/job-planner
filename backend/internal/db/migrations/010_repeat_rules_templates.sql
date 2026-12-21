-- Richer repeat rules on the existing frequencies:
--   interval    every N days / weeks / months (monthly with 12 is yearly)
--   weekdays    weekly only: ISO weekdays "1,4" (Mon=1 … Sun=7); '' = the first day's weekday
--   month_week  monthly only: on the first day's weekday of week 1–4 of the month, or -1 for
--               the last; NULL = on the first day's day of the month
ALTER TABLE recurrences ADD COLUMN interval INTEGER NOT NULL DEFAULT 1;
ALTER TABLE recurrences ADD COLUMN weekdays TEXT NOT NULL DEFAULT '';
ALTER TABLE recurrences ADD COLUMN month_week INTEGER;

-- Task templates: a ready task (with its checklist) to add in one step.
CREATE TABLE templates (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    name             TEXT    NOT NULL,
    title            TEXT    NOT NULL,
    description      TEXT    NOT NULL DEFAULT '',
    project_id       INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    priority         INTEGER NOT NULL DEFAULT 0,
    plan_time        TEXT,
    estimate_minutes INTEGER,
    -- checklist titles as a JSON array of strings
    subtasks         TEXT    NOT NULL DEFAULT '[]',
    created_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
