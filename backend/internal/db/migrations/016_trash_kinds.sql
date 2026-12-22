-- The trash also takes notes, projects and templates. For every kind, task_id is the deleted
-- row's id (0 for a day's note, which has none) and task its JSON snapshot.
ALTER TABLE trash ADD COLUMN kind TEXT NOT NULL DEFAULT 'task';
