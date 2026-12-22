-- Titles that group a project's notes. Deleting one keeps its notes, without a title.
CREATE TABLE topics (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX topics_project ON topics(project_id);
ALTER TABLE memos ADD COLUMN topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL;
CREATE INDEX memos_topic ON memos(topic_id);
