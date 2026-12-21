-- How many times an open task was moved to a later day (or out of its day).
ALTER TABLE tasks ADD COLUMN postpone_count INTEGER NOT NULL DEFAULT 0;

-- Deleted tasks, kept for 30 days so they can be restored. The task (and its checklist) is a
-- JSON snapshot taken when it was deleted; its row is gone from tasks, so nothing else sees it.
CREATE TABLE trash (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id    INTEGER NOT NULL,
    task       TEXT    NOT NULL,
    subtasks   TEXT    NOT NULL DEFAULT '[]',
    deleted_at TEXT    NOT NULL
);

CREATE INDEX idx_trash_deleted_at ON trash(deleted_at);
