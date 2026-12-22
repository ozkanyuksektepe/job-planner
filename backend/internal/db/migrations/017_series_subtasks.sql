-- Checklist titles new occurrences get, as a JSON array of strings.
ALTER TABLE recurrences ADD COLUMN subtasks TEXT NOT NULL DEFAULT '[]';
-- Days (JSON array) that get no occurrence when a paused series goes on: theirs was deleted,
-- moved or changed before its project was archived.
ALTER TABLE recurrences ADD COLUMN skip_days TEXT NOT NULL DEFAULT '[]';
