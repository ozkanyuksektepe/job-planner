-- Tags created on the tags page: these stay listed even when no task carries them.
-- Tags typed on a task live only in task_tags.
CREATE TABLE tags (
    tag        TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
) WITHOUT ROWID;
