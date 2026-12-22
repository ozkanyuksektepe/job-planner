-- Tags: short lowercase labels on tasks ("telefon", "bekliyor"), several per task.
CREATE TABLE task_tags (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag     TEXT    NOT NULL,
    PRIMARY KEY (task_id, tag)
) WITHOUT ROWID;
CREATE INDEX idx_task_tags_tag ON task_tags(tag);

-- Repeating series and templates carry their tags along, comma-separated.
ALTER TABLE recurrences ADD COLUMN tags TEXT NOT NULL DEFAULT '';
ALTER TABLE templates ADD COLUMN tags TEXT NOT NULL DEFAULT '';
